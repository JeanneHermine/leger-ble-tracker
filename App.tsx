import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, 
  View, 
  TouchableOpacity, 
  Text, 
  SafeAreaView, 
  StatusBar,
  Platform
} from 'react-native';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';

// Services
import { BleService, Device } from './src/services/BleService';
import { LocationService } from './src/services/LocationService';
import { NotificationService } from './src/services/NotificationService';

// Screens
import HomeScreen from './src/screens/HomeScreen';
import MapScreen from './src/screens/MapScreen';
import CommunityScreen from './src/screens/CommunityScreen';

type ScreenType = 'home' | 'map' | 'community';

export default function App() {
  const [currentScreen, setCurrentScreen] = useState<ScreenType>('home');
  const [connectionState, setConnectionState] = useState<string>('disconnected');
  const [connectedDevice, setConnectedDevice] = useState<Device | null>(null);

  useEffect(() => {
    const setupApp = async () => {
      // 1. Initialiser le service BLE et écouter les changements d'état
      await BleService.initialize((state) => {
        setConnectionState(state);
        setConnectedDevice(BleService.getConnectedDevice());
      });

      // 2. Demander les permissions de notification
      await NotificationService.requestPermissions();

      // 3. Demander les permissions GPS
      await LocationService.requestPermissions();
    };

    setupApp();

    // Nettoyage lors de la fermeture
    return () => {
      BleService.stopScanning();
    };
  }, []);

  const renderScreen = () => {
    switch (currentScreen) {
      case 'home':
        return (
          <HomeScreen 
            connectionState={connectionState} 
            connectedDevice={connectedDevice} 
            onNavigateToMap={() => setCurrentScreen('map')}
          />
        );
      case 'map':
        return (
          <MapScreen 
            connectedDeviceName={connectedDevice ? connectedDevice.name : null} 
          />
        );
      case 'community':
        return (
          <CommunityScreen 
            connectedDeviceName={connectedDevice ? connectedDevice.name : null} 
          />
        );
      default:
        return <HomeScreen connectionState={connectionState} connectedDevice={connectedDevice} onNavigateToMap={() => setCurrentScreen('map')} />;
    }
  };

  return (
    <View style={styles.container}>
      <ExpoStatusBar style="light" />
      <StatusBar barStyle="light-content" backgroundColor="#000000" />
      
      {/* Contenu de l'écran actif */}
      <View style={styles.screenContainer}>
        {renderScreen()}
      </View>

      {/* Barre de navigation personnalisée Premium */}
      <SafeAreaView style={styles.tabBarContainer}>
        <View style={styles.tabBar}>
          {/* Tab Home */}
          <TouchableOpacity 
            style={styles.tabItem} 
            onPress={() => setCurrentScreen('home')}
            activeOpacity={0.8}
          >
            <Ionicons 
              name={currentScreen === 'home' ? "bluetooth" : "bluetooth-outline"} 
              size={24} 
              color={currentScreen === 'home' ? "#0A84FF" : "#8E8E93"} 
            />
            <Text style={[styles.tabLabel, { color: currentScreen === 'home' ? "#0A84FF" : "#8E8E93" }]}>
              Appareil
            </Text>
          </TouchableOpacity>

          {/* Tab Map */}
          <TouchableOpacity 
            style={styles.tabItem} 
            onPress={() => setCurrentScreen('map')}
            activeOpacity={0.8}
          >
            <Ionicons 
              name={currentScreen === 'map' ? "map" : "map-outline"} 
              size={24} 
              color={currentScreen === 'map' ? "#0A84FF" : "#8E8E93"} 
            />
            <Text style={[styles.tabLabel, { color: currentScreen === 'map' ? "#0A84FF" : "#8E8E93" }]}>
              Carte
            </Text>
          </TouchableOpacity>

          {/* Tab Community */}
          <TouchableOpacity 
            style={styles.tabItem} 
            onPress={() => setCurrentScreen('community')}
            activeOpacity={0.8}
          >
            <Ionicons 
              name={currentScreen === 'community' ? "people" : "people-outline"} 
              size={24} 
              color={currentScreen === 'community' ? "#0A84FF" : "#8E8E93"} 
            />
            <Text style={[styles.tabLabel, { color: currentScreen === 'community' ? "#0A84FF" : "#8E8E93" }]}>
              Communauté
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  screenContainer: {
    flex: 1,
  },
  tabBarContainer: {
    backgroundColor: '#1C1C1E',
    borderTopWidth: 1,
    borderTopColor: '#2C2C2E',
  },
  tabBar: {
    flexDirection: 'row',
    height: 60,
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingBottom: Platform.OS === 'ios' ? 0 : 4,
  },
  tabItem: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    height: '100%',
  },
  tabLabel: {
    fontSize: 10,
    marginTop: 4,
    fontWeight: '600',
  },
});
