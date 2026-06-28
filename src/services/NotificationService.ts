import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

// Configure le comportement des notifications lorsque l'application est au premier plan
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldVibrate: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export const NotificationService = {
  /**
   * Demande les permissions de notification
   */
  requestPermissions: async (): Promise<boolean> => {
    if (Platform.OS === 'web') return false;
    
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    
    if (finalStatus !== 'granted') {
      console.warn('Permission de notification refusée !');
      return false;
    }

    // Configurer le canal sur Android pour avoir une importance MAX (nécessaire pour la montre)
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('esp32-alerts', {
        name: 'Alertes ESP32',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250, 250, 250],
        lightColor: '#FF3B30',
        sound: 'default',
      });
    }

    return true;
  },

  /**
   * Envoie une notification locale immédiate (sera répliquée sur la montre connectée)
   */
  sendDisconnectNotification: async (deviceName: string) => {
    try {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: '🚨 ESP32 Déconnecté !',
          body: `L'appareil "${deviceName}" a été perdu. La position de déconnexion a été enregistrée.`,
          sound: true,
          vibrate: [0, 500, 200, 500],
          priority: Notifications.AndroidNotificationPriority.MAX,
        },
        trigger: {
          channelId: 'esp32-alerts',
        },
      });
      console.log('Notification de déconnexion envoyée.');
    } catch (error) {
      console.error('Erreur lors de l\'envoi de la notification :', error);
    }
  }
};
