/*
 * ESP32-C3 BLE Tracker Firmware
 * Designed for the "Leger" BLE tracking and community application.
 * 
 * Features:
 * - Dynamic BLE Device Name: ESP32_C3_LEGER_[MAC_LAST_2_BYTES]
 * - Custom Service UUID and Control Characteristic (Write)
 * - LED & Buzzer control via Hexadecimal codes:
 *   - 0x01 (or '1'): Turn ON LED and Buzzer
 *   - 0x00 (or '0'): Turn OFF LED and Buzzer
 * - Automatic readvertising on disconnection.
 */

#include <BLEDevice.h>
#include <BLEUtils.h>
#include <BLEServer.h>
#include <esp_system.h>

// Configuration des broches (GPIO) - À adapter selon votre carte ESP32-C3
#define LED_PIN     8   // GPIO 8 est souvent la LED intégrée sur ESP32-C3 (ou GPIO 2)
#define BUZZER_PIN  9   // GPIO 9 pour le buzzer actif/passif

// UUIDs du Service et des Caractéristiques (générés aléatoirement)
#define SERVICE_UUID        "4fafc201-1fb5-459e-8fcc-c5c9c331914b"
#define CHARACTERISTIC_UUID "beb5483e-36e1-4688-b7f5-ea07361b26a8" // Écriture (LED/Buzzer)

BLEServer* pServer = NULL;
BLECharacteristic* pCharacteristic = NULL;
bool deviceConnected = false;
bool oldDeviceConnected = false;

// Callback pour gérer la connexion et la déconnexion
class MyServerCallbacks: public BLEServerCallbacks {
    void onConnect(BLEServer* pServer) {
      deviceConnected = true;
      Serial.println("Appareil connecté !");
    };

    void onDisconnect(BLEServer* pServer) {
      deviceConnected = false;
      Serial.println("Appareil déconnecté. Relance de l'advertising...");
      // Recommencer à diffuser immédiatement pour permettre la reconnexion automatique
      delay(500); // Petit délai de stabilisation
      pServer->startAdvertising();
    }
};

// Callback pour gérer la réception des données (commandes de l'application)
class MyCallbacks: public BLECharacteristicCallbacks {
    void onWrite(BLECharacteristic *pCharacteristic) {
      std::string value = pCharacteristic->getValue();

      if (value.length() > 0) {
        Serial.print("Commande reçue (Taille : ");
        Serial.print(value.length());
        Serial.print(") : ");
        
        // Affichage en hexadécimal
        for (int i = 0; i < value.length(); i++) {
          Serial.printf("0x%02X ", value[i]);
        }
        Serial.println();

        // Récupération de la commande (premier octet)
        uint8_t command = value[0];

        // Vérification de la commande (0x01 / 0x31 pour ON, 0x00 / 0x30 pour OFF)
        if (command == 0x01 || command == 0x31 || command == '1') {
          Serial.println("Action : Allumer LED & Buzzer");
          digitalWrite(LED_PIN, HIGH);
          digitalWrite(BUZZER_PIN, HIGH);
        } 
        else if (command == 0x00 || command == 0x30 || command == '0') {
          Serial.println("Action : Éteindre LED & Buzzer");
          digitalWrite(LED_PIN, LOW);
          digitalWrite(BUZZER_PIN, LOW);
        }
      }
    }
};

void setup() {
  Serial.begin(115200);
  delay(1000);

  // Configuration des broches en sortie
  pinMode(LED_PIN, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  
  // État initial : Éteint
  digitalWrite(LED_PIN, LOW);
  digitalWrite(BUZZER_PIN, LOW);

  // Récupération de l'adresse MAC pour générer un nom unique
  uint8_t mac[6];
  esp_read_mac(mac, ESP_MAC_WIFI_STA);
  
  char deviceName[30];
  snprintf(deviceName, sizeof(deviceName), "ESP32_C3_LEGER_%02X%02X", mac[4], mac[5]);
  Serial.printf("Nom du périphérique BLE : %s\n", deviceName);

  // Initialisation du périphérique BLE
  BLEDevice::init(deviceName);

  // Création du serveur BLE
  pServer = BLEDevice::createServer();
  pServer->setCallbacks(new MyServerCallbacks());

  // Création du service BLE
  BLEService *pService = pServer->createService(SERVICE_UUID);

  // Création de la caractéristique d'écriture pour le contrôle
  pCharacteristic = pService->createCharacteristic(
                      CHARACTERISTIC_UUID,
                      BLECharacteristic::PROPERTY_WRITE | 
                      BLECharacteristic::PROPERTY_WRITE_NR
                    );

  pCharacteristic->setCallbacks(new MyCallbacks());

  // Démarrage du service
  pService->start();

  // Configuration et démarrage de la diffusion (Advertising)
  BLEAdvertising *pAdvertising = BLEDevice::getAdvertising();
  pAdvertising->addServiceUUID(SERVICE_UUID);
  pAdvertising->setScanResponse(true);
  pAdvertising->setMinPreferred(0x06);  // Aide pour les problèmes de connexion iOS/Android
  pAdvertising->setMinPreferred(0x12);
  
  BLEDevice::startAdvertising();
  Serial.println("En attente de connexion BLE...");
}

void loop() {
    // Rien à faire ici, tout est géré par les callbacks BLE de manière asynchrone.
    // Vous pouvez ajouter d'autres fonctionnalités locales ici si nécessaire.
    delay(1000);
}
