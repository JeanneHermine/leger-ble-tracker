import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, 
  Text, 
  View, 
  TouchableOpacity, 
  FlatList, 
  ActivityIndicator, 
  SafeAreaView,
  ScrollView,
  Platform,
  Alert
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BleService, Device } from '../services/BleService';

interface HomeScreenProps {
  connectionState: string;
  connectedDevice: Device | null;
  onNavigateToMap: () => void;
}

export default function HomeScreen({ connectionState, connectedDevice, onNavigateToMap }: HomeScreenProps) {
  const [isScanning, setIsScanning] = useState(false);
  const [scannedDevices, setScannedDevices] = useState<Device[]>([]);

  useEffect(() => {
    // Enregistrer le callback de détection d'appareils
    BleService.setDeviceFoundCallback((devices) => {
      setScannedDevices(devices);
    });
  }, []);

  const toggleScan = async () => {
    if (isScanning) {
      BleService.stopScanning();
      setIsScanning(false);
    } else {
      setScannedDevices([]);
      setIsScanning(true);
      await BleService.startScanning();
      
      // Arrêter le scan automatiquement après 15 secondes pour économiser la batterie
      setTimeout(() => {
        setIsScanning((currentlyScanning) => {
          if (currentlyScanning) {
            BleService.stopScanning();
            return false;
          }
          return false;
        });
      }, 15000);
    }
  };

  const handleConnect = async (device: Device) => {
    setIsScanning(false);
    BleService.stopScanning();
    await BleService.connectToDevice(device);
  };

  const handleDisconnect = async () => {
    Alert.alert(
      "Déconnexion",
      "Voulez-vous vraiment vous déconnecter de l'ESP32 ?",
      [
        { text: "Annuler", style: "cancel" },
        { text: "Oui, Déconnecter", onPress: () => BleService.disconnectDevice(), style: "destructive" }
      ]
    );
  };

  const handleTurnOn = async () => {
    const success = await BleService.turnOnBuzzerAndLed();
    if (success) {
      // Optionnel : petit feedback tactile ou visuel
    } else {
      Alert.alert("Erreur", "Impossible d'envoyer la commande. Vérifiez la connexion.");
    }
  };

  const handleTurnOff = async () => {
    const success = await BleService.turnOffBuzzerAndLed();
    if (success) {
      // Optionnel
    } else {
      Alert.alert("Erreur", "Impossible d'envoyer la commande. Vérifiez la connexion.");
    }
  };

  // Rendu de l'état de connexion avec style
  const renderStatusCard = () => {
    let statusColor = '#FF3B30'; // Rouge (Déconnecté)
    let statusText = 'Déconnecté';
    let iconName: any = 'bluetooth-outline';
    let pulseColor = 'rgba(255, 59, 48, 0.2)';

    if (connectionState === 'connected') {
      statusColor = '#34C759'; // Vert
      statusText = 'Connecté';
      iconName = 'bluetooth';
      pulseColor = 'rgba(52, 199, 89, 0.2)';
    } else if (connectionState === 'connecting') {
      statusColor = '#FF9500'; // Orange
      statusText = 'Connexion...';
      iconName = 'sync-outline';
      pulseColor = 'rgba(255, 149, 0, 0.2)';
    } else if (connectionState === 'reconnecting') {
      statusColor = '#FF9500'; // Orange
      statusText = 'Reconnexion auto...';
      iconName = 'refresh-circle-outline';
      pulseColor = 'rgba(255, 149, 0, 0.3)';
    }

    return (
      <View style={styles.statusCard}>
        <View style={[styles.statusIndicatorContainer, { backgroundColor: pulseColor }]}>
          <View style={[styles.statusIndicator, { backgroundColor: statusColor }]} />
        </View>
        
        <View style={styles.statusDetails}>
          <Text style={styles.statusLabel}>Statut ESP32-C3</Text>
          <Text style={[styles.statusValue, { color: statusColor }]}>{statusText}</Text>
          {connectedDevice && (
            <Text style={styles.deviceName}>{connectedDevice.name || 'Appareil appairé'}</Text>
          )}
        </View>

        <Ionicons name={iconName} size={32} color={statusColor} style={styles.statusIcon} />
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.headerTitle}>LÉGER</Text>
            <Text style={styles.headerSubtitle}>Système de Suivi BLE & Sécurité</Text>
          </View>
          <TouchableOpacity style={styles.mapShortcut} onPress={onNavigateToMap}>
            <Ionicons name="map-outline" size={24} color="#0A84FF" />
          </TouchableOpacity>
        </View>

        {/* Status */}
        {renderStatusCard()}

        {/* Contrôles Buzzer & LED (Actifs si connecté) */}
        <View style={[styles.card, connectionState !== 'connected' && styles.cardDisabled]}>
          <Text style={styles.cardTitle}>Actionneurs ESP32-C3</Text>
          <Text style={styles.cardDescription}>
            Contrôlez le buzzer et la LED physique de votre module en envoyant des codes hexadécimaux.
          </Text>
          
          <View style={styles.controlButtonsRow}>
            <TouchableOpacity 
              style={[styles.actionButton, styles.btnOn, connectionState !== 'connected' && styles.btnDisabled]} 
              onPress={handleTurnOn}
              disabled={connectionState !== 'connected'}
            >
              <Ionicons name="volume-high-outline" size={24} color="#FFF" />
              <Text style={styles.actionButtonText}>ALLUMER (0x01)</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.actionButton, styles.btnOff, connectionState !== 'connected' && styles.btnDisabled]} 
              onPress={handleTurnOff}
              disabled={connectionState !== 'connected'}
            >
              <Ionicons name="volume-mute-outline" size={24} color="#FFF" />
              <Text style={styles.actionButtonText}>ÉTEINDRE (0x00)</Text>
            </TouchableOpacity>
          </View>
          
          {connectionState === 'connected' && (
            <TouchableOpacity style={styles.disconnectBtn} onPress={handleDisconnect}>
              <Text style={styles.disconnectBtnText}>Déconnecter l'appareil</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Scan & Appairage */}
        {connectionState !== 'connected' && (
          <View style={styles.card}>
            <View style={styles.scanHeader}>
              <Text style={styles.cardTitle}>Recherche de périphériques</Text>
              {isScanning && <ActivityIndicator color="#0A84FF" size="small" />}
            </View>
            
            <Text style={styles.cardDescription}>
              Recherchez les modules à proximité. L'application se connectera automatiquement après le premier appairage.
            </Text>

            <TouchableOpacity 
              style={[styles.scanButton, isScanning ? styles.scanButtonActive : {}]} 
              onPress={toggleScan}
            >
              <Ionicons name={isScanning ? "stop-outline" : "search-outline"} size={20} color="#FFF" />
              <Text style={styles.scanButtonText}>
                {isScanning ? "Arrêter la recherche" : "Lancer le scan BLE"}
              </Text>
            </TouchableOpacity>

            {scannedDevices.length > 0 ? (
              <FlatList
                data={scannedDevices}
                keyExtractor={(item) => item.id}
                scrollEnabled={false}
                renderItem={({ item }) => (
                  <View style={styles.deviceItem}>
                    <View style={styles.deviceInfo}>
                      <Ionicons name="hardware-chip-outline" size={20} color="#8E8E93" />
                      <View style={styles.deviceTextContainer}>
                        <Text style={styles.deviceItemName}>{item.name}</Text>
                        <Text style={styles.deviceItemAddress}>{item.id}</Text>
                      </View>
                    </View>
                    <TouchableOpacity 
                      style={styles.connectBtnTextContainer}
                      onPress={() => handleConnect(item)}
                    >
                      <Text style={styles.connectBtnText}>Appairer</Text>
                      <Ionicons name="chevron-forward" size={16} color="#0A84FF" />
                    </TouchableOpacity>
                  </View>
                )}
                style={styles.deviceList}
              />
            ) : (
              !isScanning && (
                <View style={styles.emptyContainer}>
                  <Ionicons name="radio-outline" size={48} color="#48484A" />
                  <Text style={styles.emptyText}>Aucun module ESP32 détecté.</Text>
                </View>
              )
            )}
          </View>
        )}

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 25,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 2,
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#8E8E93',
    marginTop: 2,
  },
  mapShortcut: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1C1C1E',
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1C1C1E',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#2C2C2E',
  },
  statusIndicatorContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusIndicator: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  statusDetails: {
    flex: 1,
    marginLeft: 16,
  },
  statusLabel: {
    fontSize: 12,
    color: '#8E8E93',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  statusValue: {
    fontSize: 20,
    fontWeight: 'bold',
    marginTop: 2,
  },
  deviceName: {
    fontSize: 14,
    color: '#AEAEB2',
    marginTop: 4,
  },
  statusIcon: {
    marginLeft: 10,
  },
  card: {
    backgroundColor: '#1C1C1E',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#2C2C2E',
  },
  cardDisabled: {
    opacity: 0.6,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 8,
  },
  cardDescription: {
    fontSize: 14,
    color: '#8E8E93',
    lineHeight: 20,
    marginBottom: 20,
  },
  controlButtonsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 15,
  },
  actionButton: {
    flex: 1,
    height: 60,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  actionButtonText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: 'bold',
  },
  btnOn: {
    backgroundColor: '#34C759', // Vert
  },
  btnOff: {
    backgroundColor: '#FF3B30', // Rouge
  },
  btnDisabled: {
    backgroundColor: '#2C2C2E',
  },
  disconnectBtn: {
    alignItems: 'center',
    paddingVertical: 10,
    marginTop: 5,
  },
  disconnectBtnText: {
    color: '#FF453A',
    fontSize: 14,
    fontWeight: '600',
  },
  scanHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  scanButton: {
    backgroundColor: '#0A84FF',
    borderRadius: 12,
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 15,
  },
  scanButtonActive: {
    backgroundColor: '#FF453A',
  },
  scanButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: 'bold',
  },
  deviceList: {
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#2C2C2E',
  },
  deviceItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#2C2C2E',
  },
  deviceInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  deviceTextContainer: {
    marginLeft: 12,
  },
  deviceItemName: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  deviceItemAddress: {
    color: '#8E8E93',
    fontSize: 12,
    marginTop: 2,
  },
  connectBtnTextContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  connectBtnText: {
    color: '#0A84FF',
    fontSize: 14,
    fontWeight: '600',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 30,
    gap: 12,
  },
  emptyText: {
    color: '#8E8E93',
    fontSize: 14,
  },
});
