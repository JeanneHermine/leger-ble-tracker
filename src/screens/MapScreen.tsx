import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, 
  Text, 
  View, 
  TouchableOpacity, 
  SafeAreaView, 
  ActivityIndicator,
  Dimensions,
  Platform
} from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { LocationService, LocationData } from '../services/LocationService';
import { FirebaseService, DeviceData } from '../services/FirebaseService';

interface MapScreenProps {
  connectedDeviceName: string | null;
}

export default function MapScreen({ connectedDeviceName }: MapScreenProps) {
  const [loading, setLoading] = useState(true);
  const [disconnectionLoc, setDisconnectionLoc] = useState<LocationData | null>(null);
  const [communityLoc, setCommunityLoc] = useState<DeviceData | null>(null);
  const [mapRegion, setMapRegion] = useState<any>(null);

  const loadLocations = async () => {
    setLoading(true);
    try {
      // 1. Charger la position de déconnexion locale
      const localLoc = await LocationService.getLastDisconnectionLocation();
      setDisconnectionLoc(localLoc);

      // 2. Si un appareil a été enregistré localement, écouter ses rapports communautaires sur Firebase
      if (localLoc && localLoc.deviceName) {
        // S'abonner aux mises à jour de Firebase pour cet appareil
        FirebaseService.subscribeToDevice(localLoc.deviceName, (device) => {
          if (device && device.lastKnownLatitude && device.lastKnownLongitude) {
            setCommunityLoc(device);
          }
        });
      }

      // Définir la région initiale de la carte
      if (localLoc) {
        setMapRegion({
          latitude: localLoc.latitude,
          longitude: localLoc.longitude,
          latitudeDelta: 0.005,
          longitudeDelta: 0.005,
        });
      } else {
        // Position par défaut (Paris) si aucun historique
        const currentCoords = await LocationService.getCurrentLocation();
        setMapRegion({
          latitude: currentCoords?.latitude || 48.8566,
          longitude: currentCoords?.longitude || 2.3522,
          latitudeDelta: 0.05,
          longitudeDelta: 0.05,
        });
      }
    } catch (error) {
      console.error('Erreur lors du chargement des positions sur la carte :', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLocations();
  }, [connectedDeviceName]);

  const handleOpenGoogleMaps = (lat: number, lon: number) => {
    LocationService.openInGoogleMaps(lat, lon);
  };

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#0A84FF" />
        <Text style={styles.loadingText}>Chargement de la carte...</Text>
      </View>
    );
  }

  const hasAnyMarker = disconnectionLoc || communityLoc;

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Localisation</Text>
        <TouchableOpacity style={styles.refreshButton} onPress={loadLocations}>
          <Ionicons name="refresh" size={22} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {hasAnyMarker ? (
        <View style={styles.mapWrapper}>
          <MapView
            provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
            style={styles.map}
            initialRegion={mapRegion}
            region={mapRegion}
            customMapStyle={darkMapStyle}
          >
            {/* Marqueur de notre déconnexion locale */}
            {disconnectionLoc && (
              <Marker
                coordinate={{
                  latitude: disconnectionLoc.latitude,
                  longitude: disconnectionLoc.longitude
                }}
                title="Lieu de déconnexion"
                description={`Perdu le ${formatDate(disconnectionLoc.timestamp)}`}
                pinColor="#FF3B30" // Rouge
              />
            )}

            {/* Marqueur du signalement communautaire */}
            {communityLoc && communityLoc.lastKnownLatitude && communityLoc.lastKnownLongitude && (
              <Marker
                coordinate={{
                  latitude: communityLoc.lastKnownLatitude,
                  longitude: communityLoc.lastKnownLongitude
                }}
                title="Signalement Communauté"
                description={`Vu par un membre le ${formatDate(communityLoc.lastUpdated || Date.now())}`}
                pinColor="#0A84FF" // Bleu
              />
            )}
          </MapView>

          {/* Info Card flottante */}
          <View style={styles.infoCard}>
            <Text style={styles.cardTitle}>Détails de l'appareil perdu</Text>
            
            {communityLoc ? (
              <View style={styles.reportRow}>
                <Ionicons name="people" size={20} color="#0A84FF" />
                <View style={styles.reportText}>
                  <Text style={styles.reportStatus}>Signalé par la communauté !</Text>
                  <Text style={styles.reportTime}>Vu le {formatDate(communityLoc.lastUpdated || Date.now())}</Text>
                </View>
                <TouchableOpacity 
                  style={styles.actionButton}
                  onPress={() => handleOpenGoogleMaps(communityLoc.lastKnownLatitude!, communityLoc.lastKnownLongitude!)}
                >
                  <Ionicons name="navigate" size={18} color="#FFF" />
                  <Text style={styles.actionText}>Google Maps</Text>
                </TouchableOpacity>
              </View>
            ) : (
              disconnectionLoc && (
                <View style={styles.reportRow}>
                  <Ionicons name="alert-circle" size={20} color="#FF3B30" />
                  <View style={styles.reportText}>
                    <Text style={styles.reportStatus}>Dernière déconnexion locale</Text>
                    <Text style={styles.reportTime}>Le {formatDate(disconnectionLoc.timestamp)}</Text>
                  </View>
                  <TouchableOpacity 
                    style={[styles.actionButton, { backgroundColor: '#FF3B30' }]}
                    onPress={() => handleOpenGoogleMaps(disconnectionLoc.latitude, disconnectionLoc.longitude)}
                  >
                    <Ionicons name="navigate" size={18} color="#FFF" />
                    <Text style={styles.actionText}>Google Maps</Text>
                  </TouchableOpacity>
                </View>
              )
            )}

            <View style={styles.coordsContainer}>
              <Text style={styles.coordsText}>
                Latitude: {communityLoc?.lastKnownLatitude?.toFixed(6) || disconnectionLoc?.latitude.toFixed(6)} | 
                Longitude: {communityLoc?.lastKnownLongitude?.toFixed(6) || disconnectionLoc?.longitude.toFixed(6)}
              </Text>
            </View>
          </View>
        </View>
      ) : (
        <View style={styles.emptyContainer}>
          <Ionicons name="map-outline" size={80} color="#2C2C2E" />
          <Text style={styles.emptyTitle}>Aucun historique de position</Text>
          <Text style={styles.emptySubtitle}>
            Une fois votre ESP32 appairé, si une déconnexion survient, sa position GPS s'affichera ici avec un itinéraire Google Maps.
          </Text>
        </View>
      )}
    </SafeAreaView>
  );
}

// Style de carte sombre personnalisé pour aller avec l'esthétique premium de l'application
const darkMapStyle = [
  { "elementType": "geometry", "stylers": [{ "color": "#212121" }] },
  { "elementType": "labels.icon", "stylers": [{ "visibility": "off" }] },
  { "elementType": "labels.text.fill", "stylers": [{ "color": "#757575" }] },
  { "elementType": "labels.text.stroke", "stylers": [{ "color": "#212121" }] },
  { "featureType": "administrative", "elementType": "geometry", "stylers": [{ "color": "#757575" }] },
  { "featureType": "administrative.country", "elementType": "labels.text.fill", "stylers": [{ "color": "#9e9e9e" }] },
  { "featureType": "administrative.land_parcel", "stylers": [{ "visibility": "off" }] },
  { "featureType": "administrative.locality", "elementType": "labels.text.fill", "stylers": [{ "color": "#bdbdbd" }] },
  { "featureType": "poi", "elementType": "labels.text.fill", "stylers": [{ "color": "#757575" }] },
  { "featureType": "poi.park", "elementType": "geometry", "stylers": [{ "color": "#181818" }] },
  { "featureType": "poi.park", "elementType": "labels.text.fill", "stylers": [{ "color": "#616161" }] },
  { "featureType": "road", "elementType": "geometry.fill", "stylers": [{ "color": "#2c2c2c" }] },
  { "featureType": "road", "elementType": "labels.text.fill", "stylers": [{ "color": "#8a8a8a" }] },
  { "featureType": "road.arterial", "elementType": "geometry", "stylers": [{ "color": "#373737" }] },
  { "featureType": "road.highway", "elementType": "geometry", "stylers": [{ "color": "#3c3c3c" }] },
  { "featureType": "road.highway.controlled_access", "elementType": "geometry", "stylers": [{ "color": "#4e4e4e" }] },
  { "featureType": "road.local", "elementType": "labels.text.fill", "stylers": [{ "color": "#616161" }] },
  { "featureType": "water", "elementType": "geometry", "stylers": [{ "color": "#000000" }] },
  { "featureType": "water", "elementType": "labels.text.fill", "stylers": [{ "color": "#3d3d3d" }] }
];

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginTop: 20,
    marginBottom: 15,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  refreshButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#1C1C1E',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#8E8E93',
    marginTop: 12,
    fontSize: 14,
  },
  mapWrapper: {
    flex: 1,
    position: 'relative',
  },
  map: {
    width: Dimensions.get('window').width,
    height: '100%',
  },
  infoCard: {
    position: 'absolute',
    bottom: 20,
    left: 20,
    right: 20,
    backgroundColor: 'rgba(28, 28, 30, 0.9)',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#2C2C2E',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  cardTitle: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  reportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  reportText: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  reportStatus: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  reportTime: {
    color: '#8E8E93',
    fontSize: 12,
    marginTop: 2,
  },
  actionButton: {
    backgroundColor: '#0A84FF',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: 'bold',
  },
  coordsContainer: {
    borderTopWidth: 1,
    borderTopColor: '#2C2C2E',
    paddingTop: 8,
    alignItems: 'center',
  },
  coordsText: {
    color: '#8E8E93',
    fontSize: 10,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
    gap: 16,
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: 'bold',
  },
  emptySubtitle: {
    color: '#8E8E93',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 22,
  },
});
