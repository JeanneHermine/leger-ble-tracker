import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking } from 'react-native';

const STORAGE_KEY_LAST_LOCATION = '@leger:last_location';

export interface LocationData {
  latitude: number;
  longitude: number;
  timestamp: number;
  deviceName: string;
}

export const LocationService = {
  /**
   * Demande les permissions de localisation (premier plan et arrière-plan si possible)
   */
  requestPermissions: async (): Promise<boolean> => {
    try {
      const { status: foregroundStatus } = await Location.requestForegroundPermissionsAsync();
      if (foregroundStatus !== 'granted') {
        console.warn('Permission de localisation au premier plan refusée');
        return false;
      }

      // Optionnel : Demande de localisation en arrière-plan pour le mode communauté passif
      const { status: backgroundStatus } = await Location.requestBackgroundPermissionsAsync();
      if (backgroundStatus !== 'granted') {
        console.log('Permission de localisation en arrière-plan refusée (le mode communauté passif sera limité)');
      }

      return true;
    } catch (error) {
      console.error('Erreur lors de la demande de permissions GPS :', error);
      return false;
    }
  },

  /**
   * Récupère la position GPS actuelle
   */
  getCurrentLocation: async (): Promise<{ latitude: number; longitude: number } | null> => {
    try {
      const hasPermission = await LocationService.requestPermissions();
      if (!hasPermission) return null;

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      return {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
      };
    } catch (error) {
      console.error('Erreur lors de la récupération du GPS :', error);
      return null;
    }
  },

  /**
   * Enregistre localement la position de déconnexion
   */
  saveDisconnectionLocation: async (deviceName: string): Promise<LocationData | null> => {
    try {
      const coords = await LocationService.getCurrentLocation();
      if (!coords) return null;

      const locationData: LocationData = {
        latitude: coords.latitude,
        longitude: coords.longitude,
        timestamp: Date.now(),
        deviceName,
      };

      await AsyncStorage.setItem(STORAGE_KEY_LAST_LOCATION, JSON.stringify(locationData));
      console.log('Position de déconnexion enregistrée :', locationData);
      return locationData;
    } catch (error) {
      console.error('Erreur lors de l\'enregistrement de la position :', error);
      return null;
    }
  },

  /**
   * Récupère la dernière position de déconnexion enregistrée
   */
  getLastDisconnectionLocation: async (): Promise<LocationData | null> => {
    try {
      const data = await AsyncStorage.getItem(STORAGE_KEY_LAST_LOCATION);
      return data ? JSON.parse(data) : null;
    } catch (error) {
      console.error('Erreur lors de la lecture de la dernière position :', error);
      return null;
    }
  },

  /**
   * Supprime la dernière position enregistrée
   */
  clearLastLocation: async () => {
    try {
      await AsyncStorage.removeItem(STORAGE_KEY_LAST_LOCATION);
    } catch (error) {
      console.error('Erreur lors de la suppression de la position :', error);
    }
  },

  /**
   * Ouvre la position GPS dans l'application Google Maps
   */
  openInGoogleMaps: (latitude: number, longitude: number) => {
    const url = `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
    Linking.openURL(url).catch((err) => {
      console.error('Impossible d\'ouvrir Google Maps :', err);
    });
  }
};
