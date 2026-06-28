import { initializeApp, getApps, getApp } from 'firebase/app';
import { 
  getFirestore, 
  doc, 
  setDoc, 
  updateDoc, 
  onSnapshot, 
  collection, 
  query, 
  where, 
  getDocs,
  addDoc,
  Timestamp
} from 'firebase/firestore';

// REMPLACEZ CETTE CONFIGURATION PAR LA VÔTRE DEPUIS LA CONSOLE FIREBASE
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID"
};

// Variable pour vérifier si Firebase est correctement configuré par l'utilisateur
const isFirebaseConfigured = firebaseConfig.apiKey !== "YOUR_API_KEY";

let app: any;
let db: any;

if (isFirebaseConfigured) {
  try {
    app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
    db = getFirestore(app);
    console.log('Firebase initialisé avec succès.');
  } catch (error) {
    console.error('Échec de l\'initialisation de Firebase, passage en mode simulé :', error);
  }
} else {
  console.log('Firebase non configuré (Clés par défaut). Utilisation du mode SIMULÉ pour les tests.');
}

// Simulateur local pour tester l'application sans configurer Firebase immédiatement
const mockDb = {
  devices: {} as Record<string, any>,
  lostReports: {} as Record<string, any[]>,
  listeners: [] as Array<() => void>,
  
  triggerListeners() {
    this.listeners.forEach(l => l());
  }
};

export interface DeviceData {
  id: string; // ID basé sur le nom BLE (ex: ESP32_C3_LEGER_E1A2)
  ownerId: string;
  name: string;
  status: 'connected' | 'disconnected' | 'lost';
  lastKnownLatitude?: number;
  lastKnownLongitude?: number;
  lastUpdated?: number;
}

export interface LostReport {
  deviceId: string;
  latitude: number;
  longitude: number;
  reportedBy: string;
  timestamp: number;
}

export const FirebaseService = {
  isMockMode: () => !isFirebaseConfigured || !db,

  /**
   * Enregistre un nouvel ESP32 pour un utilisateur
   */
  registerDevice: async (deviceId: string, ownerId: string, name: string): Promise<void> => {
    if (FirebaseService.isMockMode()) {
      mockDb.devices[deviceId] = {
        id: deviceId,
        ownerId,
        name,
        status: 'connected',
        lastUpdated: Date.now()
      };
      mockDb.triggerListeners();
      return;
    }

    try {
      const deviceRef = doc(db, 'devices', deviceId);
      await setDoc(deviceRef, {
        id: deviceId,
        ownerId,
        name,
        status: 'connected',
        lastUpdated: Timestamp.now()
      }, { merge: true });
    } catch (error) {
      console.error('Erreur registerDevice :', error);
    }
  },

  /**
   * Déclare un appareil comme perdu ou retrouvé
   */
  setDeviceLostStatus: async (deviceId: string, isLost: boolean): Promise<void> => {
    const status = isLost ? 'lost' : 'connected';
    
    if (FirebaseService.isMockMode()) {
      if (mockDb.devices[deviceId]) {
        mockDb.devices[deviceId].status = status;
        mockDb.devices[deviceId].lastUpdated = Date.now();
        mockDb.triggerListeners();
      }
      return;
    }

    try {
      const deviceRef = doc(db, 'devices', deviceId);
      await updateDoc(deviceRef, {
        status: status,
        lastUpdated: Timestamp.now()
      });
    } catch (error) {
      console.error('Erreur setDeviceLostStatus :', error);
    }
  },

  /**
   * Un utilisateur tiers signale avoir trouvé un appareil perdu à une certaine position
   */
  reportFoundLocation: async (deviceId: string, latitude: number, longitude: number, finderId: string): Promise<void> => {
    console.log(`[Mode Communauté] Signalement de l'appareil ${deviceId} aux coordonnées : ${latitude}, ${longitude}`);

    if (FirebaseService.isMockMode()) {
      // Met à jour la position dans l'appareil simulé
      if (mockDb.devices[deviceId]) {
        mockDb.devices[deviceId].lastKnownLatitude = latitude;
        mockDb.devices[deviceId].lastKnownLongitude = longitude;
        mockDb.devices[deviceId].lastUpdated = Date.now();
      }
      
      // Ajoute un rapport
      if (!mockDb.lostReports[deviceId]) {
        mockDb.lostReports[deviceId] = [];
      }
      mockDb.lostReports[deviceId].push({
        deviceId,
        latitude,
        longitude,
        reportedBy: finderId,
        timestamp: Date.now()
      });
      
      mockDb.triggerListeners();
      return;
    }

    try {
      // 1. Mettre à jour la dernière position connue sur l'appareil
      const deviceRef = doc(db, 'devices', deviceId);
      await updateDoc(deviceRef, {
        lastKnownLatitude: latitude,
        lastKnownLongitude: longitude,
        lastUpdated: Timestamp.now()
      });

      // 2. Ajouter un historique des rapports
      const reportsRef = collection(db, 'lost_reports');
      await addDoc(reportsRef, {
        deviceId,
        latitude,
        longitude,
        reportedBy: finderId,
        timestamp: Timestamp.now()
      });
    } catch (error) {
      console.error('Erreur reportFoundLocation :', error);
    }
  },

  /**
   * S'abonne aux détails d'un appareil spécifique (pour le propriétaire)
   */
  subscribeToDevice: (deviceId: string, onUpdate: (device: DeviceData | null) => void): (() => void) => {
    if (FirebaseService.isMockMode()) {
      const checkAndUpdate = () => {
        const dev = mockDb.devices[deviceId];
        onUpdate(dev ? { ...dev } : null);
      };
      
      checkAndUpdate();
      mockDb.listeners.push(checkAndUpdate);
      
      // Retourne une fonction de désabonnement
      return () => {
        mockDb.listeners = mockDb.listeners.filter(l => l !== checkAndUpdate);
      };
    }

    const deviceRef = doc(db, 'devices', deviceId);
    return onSnapshot(deviceRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        onUpdate({
          id: data.id,
          ownerId: data.ownerId,
          name: data.name,
          status: data.status,
          lastKnownLatitude: data.lastKnownLatitude,
          lastKnownLongitude: data.lastKnownLongitude,
          lastUpdated: data.lastUpdated?.toMillis ? data.lastUpdated.toMillis() : data.lastUpdated
        });
      } else {
        onUpdate(null);
      }
    }, (error) => {
      console.error('Erreur abonnement appareil :', error);
    });
  },

  /**
   * Récupère la liste de tous les appareils actuellement déclarés perdus dans la communauté
   * Utile pour configurer le scanner BLE passif
   */
  getLostDevices: async (): Promise<string[]> => {
    if (FirebaseService.isMockMode()) {
      return Object.values(mockDb.devices)
        .filter(d => d.status === 'lost')
        .map(d => d.id);
    }

    try {
      const devicesRef = collection(db, 'devices');
      const q = query(devicesRef, where('status', '==', 'lost'));
      const querySnapshot = await getDocs(q);
      
      const lostIds: string[] = [];
      querySnapshot.forEach((docSnap) => {
        lostIds.push(docSnap.id);
      });
      return lostIds;
    } catch (error) {
      console.error('Erreur getLostDevices :', error);
      return [];
    }
  }
};
