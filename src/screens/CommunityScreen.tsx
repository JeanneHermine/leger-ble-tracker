import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, 
  Text, 
  View, 
  TouchableOpacity, 
  SafeAreaView, 
  ScrollView,
  Alert,
  Switch
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FirebaseService, DeviceData } from '../services/FirebaseService';

interface CommunityScreenProps {
  connectedDeviceName: string | null;
}

export default function CommunityScreen({ connectedDeviceName }: CommunityScreenProps) {
  const [deviceStatus, setDeviceStatus] = useState<DeviceData | null>(null);
  const [lostDevices, setLostDevices] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  
  const myDeviceId = connectedDeviceName || 'ESP32_C3_LEGER_E1A2'; // Fallback pour démo/test

  useEffect(() => {
    // 1. S'abonner au statut de notre propre appareil sur Firebase
    const unsubscribe = FirebaseService.subscribeToDevice(myDeviceId, (device) => {
      setDeviceStatus(device);
    });

    // 2. Charger les autres appareils perdus
    loadLostDevices();

    return () => unsubscribe();
  }, [connectedDeviceName]);

  const loadLostDevices = async () => {
    try {
      const list = await FirebaseService.getLostDevices();
      // Filtrer notre propre appareil pour n'afficher que ceux des autres
      setLostDevices(list.filter(id => id !== myDeviceId));
    } catch (error) {
      console.error('Erreur lors du chargement de la communauté :', error);
    }
  };

  const handleToggleLost = async (value: boolean) => {
    setLoading(true);
    try {
      if (value) {
        // Enregistrer l'appareil s'il n'existe pas encore sur Firebase
        await FirebaseService.registerDevice(myDeviceId, 'owner_user_id', myDeviceId);
      }
      await FirebaseService.setDeviceLostStatus(myDeviceId, value);
      
      Alert.alert(
        value ? "Appareil déclaré PERDU" : "Appareil retrouvé !",
        value 
          ? "La communauté recherche désormais votre ESP32-C3. Si un membre passe à côté, sa position GPS sera mise à jour."
          : "Félicitations ! Votre appareil est de nouveau marqué comme en sécurité."
      );
      
      loadLostDevices();
    } catch (error) {
      console.error('Erreur lors du changement de statut :', error);
    } finally {
      setLoading(false);
    }
  };

  const isLost = deviceStatus?.status === 'lost';

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Mode Communauté</Text>
          <Text style={styles.headerSubtitle}>Entraide et recherche participative</Text>
        </View>

        {/* Info Box */}
        <View style={styles.infoBox}>
          <Ionicons name="people-circle-outline" size={36} color="#0A84FF" />
          <View style={styles.infoTextContainer}>
            <Text style={styles.infoTitle}>Comment ça marche ?</Text>
            <Text style={styles.infoDesc}>
              Si vous perdez votre ESP32, déclarez-le comme perdu. Dès qu'un autre utilisateur de l'application passe à portée de son signal Bluetooth, son téléphone relève discrètement sa position GPS et met à jour votre carte en temps réel. Tout est anonyme et sécurisé.
            </Text>
          </View>
        </View>

        {/* Mon ESP32 Status Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Mon Appareil</Text>
          <View style={styles.deviceRow}>
            <View style={styles.deviceMeta}>
              <Text style={styles.deviceName}>{myDeviceId}</Text>
              <Text style={styles.deviceStatusText}>
                Statut serveur : {isLost ? (
                  <Text style={{ color: '#FF3B30', fontWeight: 'bold' }}>Perdu (Recherche active)</Text>
                ) : (
                  <Text style={{ color: '#34C759', fontWeight: 'bold' }}>En sécurité</Text>
                )}
              </Text>
            </View>
            <Switch
              trackColor={{ false: '#2C2C2E', true: 'rgba(255, 59, 48, 0.4)' }}
              thumbColor={isLost ? '#FF3B30' : '#8E8E93'}
              ios_backgroundColor="#3e3e3e"
              onValueChange={handleToggleLost}
              value={isLost}
              disabled={loading}
            />
          </View>

          {isLost && (
            <View style={styles.lostAlertBox}>
              <Ionicons name="megaphone-outline" size={20} color="#FF3B30" />
              <Text style={styles.lostAlertText}>
                Diffusion du signalement en cours. Laissez l'application active pour recevoir les rapports.
              </Text>
            </View>
          )}
        </View>

        {/* Communauté Lost List */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Text style={styles.cardTitle}>Recherches de la communauté ({lostDevices.length})</Text>
            <TouchableOpacity onPress={loadLostDevices}>
              <Ionicons name="sync" size={18} color="#0A84FF" />
            </TouchableOpacity>
          </View>
          <Text style={styles.cardDescription}>
            Votre application scanne automatiquement en arrière-plan pour détecter ces appareils égarés.
          </Text>

          {lostDevices.length > 0 ? (
            <View style={styles.lostList}>
              {lostDevices.map((id, index) => (
                <View key={id} style={[styles.lostItem, index === lostDevices.length - 1 ? { borderBottomWidth: 0 } : {}]}>
                  <View style={styles.lostItemInfo}>
                    <Ionicons name="radio-outline" size={18} color="#FF9500" style={styles.pulseIcon} />
                    <Text style={styles.lostItemId}>{id}</Text>
                  </View>
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>Recherche...</Text>
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.emptyCommunity}>
              <Ionicons name="checkmark-circle-outline" size={44} color="#34C759" />
              <Text style={styles.emptyCommunityText}>Aucun autre appareil n'est actuellement perdu !</Text>
            </View>
          )}
        </View>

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
    marginTop: 20,
    marginBottom: 25,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#8E8E93',
    marginTop: 4,
  },
  infoBox: {
    flexDirection: 'row',
    backgroundColor: '#1C1C1E',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(10, 132, 255, 0.2)',
    gap: 12,
  },
  infoTextContainer: {
    flex: 1,
  },
  infoTitle: {
    color: '#0A84FF',
    fontSize: 15,
    fontWeight: 'bold',
    marginBottom: 6,
  },
  infoDesc: {
    color: '#AEAEB2',
    fontSize: 13,
    lineHeight: 18,
  },
  card: {
    backgroundColor: '#1C1C1E',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#2C2C2E',
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 12,
  },
  cardDescription: {
    fontSize: 13,
    color: '#8E8E93',
    lineHeight: 18,
    marginBottom: 15,
  },
  deviceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#2C2C2E',
    padding: 16,
    borderRadius: 12,
  },
  deviceMeta: {
    flex: 1,
  },
  deviceName: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  deviceStatusText: {
    color: '#8E8E93',
    fontSize: 13,
    marginTop: 4,
  },
  lostAlertBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 59, 48, 0.1)',
    borderRadius: 8,
    padding: 12,
    marginTop: 15,
    gap: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 59, 48, 0.2)',
  },
  lostAlertText: {
    color: '#FF453A',
    fontSize: 12,
    flex: 1,
    lineHeight: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  lostList: {
    backgroundColor: '#2C2C2E',
    borderRadius: 12,
    paddingHorizontal: 16,
  },
  lostItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#3A3A3C',
  },
  lostItemInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pulseIcon: {
    opacity: 0.8,
  },
  lostItemId: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '600',
  },
  badge: {
    backgroundColor: 'rgba(255, 149, 0, 0.15)',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 149, 0, 0.3)',
  },
  badgeText: {
    color: '#FF9500',
    fontSize: 10,
    fontWeight: 'bold',
  },
  emptyCommunity: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
    gap: 10,
  },
  emptyCommunityText: {
    color: '#8E8E93',
    fontSize: 13,
  },
});
