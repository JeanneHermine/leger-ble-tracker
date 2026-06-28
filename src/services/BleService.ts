import { BleManager, Device, State } from 'react-native-ble-plx';
import { LocationService } from './LocationService';
import { NotificationService } from './NotificationService';
import { FirebaseService } from './FirebaseService';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PermissionsAndroid, Platform } from 'react-native';

const STORAGE_KEY_SAVED_DEVICE = '@leger:saved_device_id';
const STORAGE_KEY_SAVED_NAME = '@leger:saved_device_name';

const SERVICE_UUID = '4fafc201-1fb5-459e-8fcc-c5c9c331914b';
const CHARACTERISTIC_UUID = 'beb5483e-36e1-4688-b7f5-ea07361b26a8';

// Commandes Hexadécimales encodées en Base64 pour react-native-ble-plx
// 0x01 (Allumer) -> "AQ==" en Base64
// 0x00 (Éteindre) -> "AA==" en Base64
const CMD_ON_BASE64 = 'AQ==';
const CMD_OFF_BASE64 = 'AA==';

class BleServiceClass {
  private manager: BleManager;
  private connectedDevice: Device | null = null;
  private connectionState: 'disconnected' | 'connecting' | 'connected' | 'reconnecting' = 'disconnected';
  private onStateChangeCallback: ((state: string) => void) | null = null;
  private onDeviceFoundCallback: ((devices: Device[]) => void) | null = null;
  private scannedDevicesMap = new Map<string, Device>();
  private targetDeviceId: string | null = null;
  private targetDeviceName: string | null = null;
  private isReconnecting = false;

  constructor() {
    this.manager = new BleManager();
  }

  /**
   * Demande les permissions Bluetooth pour Android
   */
  requestPermissions = async (): Promise<boolean> => {
    if (Platform.OS === 'ios') return true;
    
    if (Platform.OS === 'android' && Platform.Version >= 31) {
      const scanGranted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
        {
          title: 'Permission de scan Bluetooth',
          message: 'L\'application nécessite l\'accès au scan Bluetooth pour trouver l\'ESP32-C3.',
          buttonNeutral: 'Plus tard',
          buttonNegative: 'Annuler',
          buttonPositive: 'OK',
        }
      );
      const connectGranted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
        {
          title: 'Permission de connexion Bluetooth',
          message: 'L\'application nécessite l\'accès à la connexion Bluetooth pour communiquer avec l\'ESP32-C3.',
          buttonNeutral: 'Plus tard',
          buttonNegative: 'Annuler',
          buttonPositive: 'OK',
        }
      );

      return (
        scanGranted === PermissionsAndroid.RESULTS.GRANTED &&
        connectGranted === PermissionsAndroid.RESULTS.GRANTED
      );
    } else {
      // Pour les anciennes versions d'Android, la localisation fine suffit
      const locationGranted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION
      );
      return locationGranted === PermissionsAndroid.RESULTS.GRANTED;
    }
  };

  initialize = async (onStateChange: (state: string) => void) => {
    this.onStateChangeCallback = onStateChange;
    
    // Charger l'appareil sauvegardé pour tenter une reconnexion automatique au démarrage
    this.targetDeviceId = await AsyncStorage.getItem(STORAGE_KEY_SAVED_DEVICE);
    this.targetDeviceName = await AsyncStorage.getItem(STORAGE_KEY_SAVED_NAME);

    // Écouter le statut Bluetooth du téléphone
    this.manager.onStateChange((state) => {
      if (state === State.PoweredOn) {
        console.log('Bluetooth activé.');
        if (this.targetDeviceId) {
          this.startAutoReconnection();
        }
      }
    }, true);
  };

  setDeviceFoundCallback = (callback: (devices: Device[]) => void) => {
    this.onDeviceFoundCallback = callback;
  };

  getConnectionState = () => this.connectionState;
  getConnectedDevice = () => this.connectedDevice;

  private updateConnectionState = (state: typeof this.connectionState) => {
    this.connectionState = state;
    if (this.onStateChangeCallback) {
      this.onStateChangeCallback(state);
    }
  };

  /**
   * Lance le scan pour trouver les modules ESP32_C3_LEGER_*
   */
  startScanning = async () => {
    const hasPermissions = await this.requestPermissions();
    if (!hasPermissions) {
      console.warn('Permissions Bluetooth non accordées.');
      return;
    }

    const state = await this.manager.state();
    if (state !== State.PoweredOn) {
      console.warn('Le Bluetooth n\'est pas activé.');
      return;
    }

    this.scannedDevicesMap.clear();
    if (this.onDeviceFoundCallback) {
      this.onDeviceFoundCallback([]);
    }

    console.log('Démarrage du scan BLE...');
    
    // Récupérer la liste des appareils perdus de la communauté pour le scan communautaire
    const lostDevices = await FirebaseService.getLostDevices();

    this.manager.startDeviceScan(null, null, async (error, device) => {
      if (error) {
        console.error('Erreur lors du scan BLE :', error);
        return;
      }

      if (device && device.name) {
        // Ajouter à la liste des appareils scannés si c'est un appareil du projet
        if (device.name.startsWith('ESP32_C3_LEGER_')) {
          this.scannedDevicesMap.set(device.id, device);
          if (this.onDeviceFoundCallback) {
            this.onDeviceFoundCallback(Array.from(this.scannedDevicesMap.values()));
          }

          // --- MODE COMMUNAUTÉ ---
          // Si cet appareil est marqué comme perdu dans la base communautaire,
          // et qu'il n'est pas le nôtre (ou même si c'est le nôtre perdu), on signale sa position
          const deviceId = device.name; // ESP32_C3_LEGER_XXXX
          if (lostDevices.includes(deviceId)) {
            const coords = await LocationService.getCurrentLocation();
            if (coords) {
              await FirebaseService.reportFoundLocation(
                deviceId,
                coords.latitude,
                coords.longitude,
                'community_member_anonymous'
              );
            }
          }
        }
      }
    });
  };

  stopScanning = () => {
    console.log('Arrêt du scan BLE.');
    this.manager.stopDeviceScan();
  };

  /**
   * Connecte l'application à un ESP32 spécifique
   */
  connectToDevice = async (device: Device) => {
    this.stopScanning();
    this.updateConnectionState('connecting');

    try {
      console.log(`Connexion à ${device.name} (${device.id})...`);
      const connected = await this.manager.connectToDevice(device.id);
      
      // Découvrir les services et caractéristiques obligatoires
      await connected.discoverAllServicesAndCharacteristics();
      
      this.connectedDevice = connected;
      this.targetDeviceId = device.id;
      this.targetDeviceName = device.name || 'ESP32-C3';
      
      // Sauvegarder localement pour la reconnexion automatique
      await AsyncStorage.setItem(STORAGE_KEY_SAVED_DEVICE, device.id);
      if (device.name) {
        await AsyncStorage.setItem(STORAGE_KEY_SAVED_NAME, device.name);
      }

      // Enregistrer l'appareil sur Firebase (pour le lier au propriétaire)
      await FirebaseService.registerDevice(this.targetDeviceName, 'owner_user_id', this.targetDeviceName);

      this.updateConnectionState('connected');
      this.isReconnecting = false;
      console.log('Connecté et configuré !');

      // Écouter la déconnexion inattendue
      this.monitorDisconnection(connected);

    } catch (error) {
      console.error('Erreur lors de la connexion :', error);
      this.updateConnectionState('disconnected');
    }
  };

  /**
   * Déconnexion manuelle par l'utilisateur
   */
  disconnectDevice = async () => {
    if (this.connectedDevice) {
      console.log('Déconnexion manuelle...');
      try {
        await this.manager.cancelDeviceConnection(this.connectedDevice.id);
      } catch (e) {
        console.error(e);
      }
    }
    
    // Nettoyer les clés de sauvegarde pour éviter la reconnexion automatique après un choix volontaire
    await AsyncStorage.removeItem(STORAGE_KEY_SAVED_DEVICE);
    await AsyncStorage.removeItem(STORAGE_KEY_SAVED_NAME);
    this.targetDeviceId = null;
    this.targetDeviceName = null;
    this.connectedDevice = null;
    this.isReconnecting = false;
    this.updateConnectionState('disconnected');
  };

  /**
   * Surveille les déconnexions réseau BLE
   */
  private monitorDisconnection = (device: Device) => {
    this.manager.onDeviceDisconnected(device.id, async (error, disconnectedDevice) => {
      if (this.connectionState === 'disconnected') {
        // Déconnexion manuelle déjà gérée
        return;
      }

      console.log(`Déconnexion inattendue détectée pour ${device.name}`);
      
      // 1. Déclencher l'enregistrement GPS immédiat du lieu de déconnexion
      const deviceName = device.name || 'ESP32-C3';
      await LocationService.saveDisconnectionLocation(deviceName);

      // 2. Envoyer une notification vers le téléphone (et la montre)
      await NotificationService.sendDisconnectNotification(deviceName);

      // 3. Passer en mode reconnexion automatique
      this.connectedDevice = null;
      this.startAutoReconnection();
    });
  };

  /**
   * Lance la boucle de reconnexion automatique
   */
  private startAutoReconnection = async () => {
    if (this.isReconnecting || !this.targetDeviceId) return;
    
    this.isReconnecting = true;
    this.updateConnectionState('reconnecting');
    console.log(`Lancement de la reconnexion automatique vers ${this.targetDeviceName}...`);

    // Boucle de scan spécifique pour l'appareil cible
    this.manager.startDeviceScan(null, null, async (error, device) => {
      if (error) {
        console.error('Erreur lors du scan de reconnexion :', error);
        this.isReconnecting = false;
        return;
      }

      if (device && device.id === this.targetDeviceId) {
        console.log('Appareil cible retrouvé ! Tentative de connexion...');
        this.manager.stopDeviceScan();
        
        try {
          const connected = await this.manager.connectToDevice(device.id);
          await connected.discoverAllServicesAndCharacteristics();
          
          this.connectedDevice = connected;
          this.updateConnectionState('connected');
          this.isReconnecting = false;
          console.log('Reconnexion automatique réussie !');
          
          this.monitorDisconnection(connected);
        } catch (connError) {
          console.error('Échec de la reconnexion, nouvel essai...', connError);
          // Relancer le scan après un court délai
          setTimeout(() => {
            this.isReconnecting = false;
            this.startAutoReconnection();
          }, 2000);
        }
      }
    });
  };

  /**
   * Envoie la commande ON (0x01) pour le buzzer et la LED
   */
  turnOnBuzzerAndLed = async (): Promise<boolean> => {
    if (!this.connectedDevice) {
      console.warn('Aucun appareil connecté.');
      return false;
    }

    try {
      console.log('Envoi commande : Allumer (0x01)');
      await this.connectedDevice.writeCharacteristicWithResponseForService(
        SERVICE_UUID,
        CHARACTERISTIC_UUID,
        CMD_ON_BASE64
      );
      return true;
    } catch (error) {
      console.error('Erreur lors de l\'envoi de la commande ON :', error);
      return false;
    }
  };

  /**
   * Envoie la commande OFF (0x00) pour le buzzer et la LED
   */
  turnOffBuzzerAndLed = async (): Promise<boolean> => {
    if (!this.connectedDevice) {
      console.warn('Aucun appareil connecté.');
      return false;
    }

    try {
      console.log('Envoi commande : Éteindre (0x00)');
      await this.connectedDevice.writeCharacteristicWithResponseForService(
        SERVICE_UUID,
        CHARACTERISTIC_UUID,
        CMD_OFF_BASE64
      );
      return true;
    } catch (error) {
      console.error('Erreur lors de l\'envoi de la commande OFF :', error);
      return false;
    }
  };
}

export const BleService = new BleServiceClass();
export { Device };
