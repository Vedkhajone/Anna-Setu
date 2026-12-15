/*
  AnnaSetu Smart Weighing Bin — ESP32 + HX711 load cell
  ------------------------------------------------------
  Hardware:
    - ESP32 DevKit
    - 50 kg load cell (or 4x half-bridge cells) + HX711 amplifier
    - HX711 DOUT -> GPIO 16, SCK -> GPIO 4
    - Optional: HC-SR04 ultrasonic for fill level, buzzer on GPIO 2 for "full" alert

  Library: "HX711" by Bogdan Necula (Arduino Library Manager)

  The bin posts its weight every 10 s to  POST http://<server>:8000/api/iot/reading
  Body: {"bin_id": "BIN-1P", "weight_kg": 12.34}
  Start the server with SIMULATE_BINS=0 when real bins are connected.
*/
#include <WiFi.h>
#include <HTTPClient.h>
#include "HX711.h"

const char* WIFI_SSID = "YOUR_WIFI";
const char* WIFI_PASS = "YOUR_PASSWORD";
const char* SERVER    = "http://192.168.1.10:8000/api/iot/reading";
const char* BIN_ID    = "BIN-1P";          // must match an id in the bins table

const int DOUT_PIN = 16, SCK_PIN = 4, BUZZER_PIN = 2;
const float CALIBRATION = -21500.0;        // tune with a known weight
const float CAPACITY_KG = 120.0;
const unsigned long INTERVAL_MS = 10000;

HX711 scale;
unsigned long lastSend = 0;

void connectWifi() {
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.print("Connecting");
  while (WiFi.status() != WL_CONNECTED) { delay(400); Serial.print("."); }
  Serial.printf("\nConnected: %s\n", WiFi.localIP().toString().c_str());
}

void setup() {
  Serial.begin(115200);
  pinMode(BUZZER_PIN, OUTPUT);
  scale.begin(DOUT_PIN, SCK_PIN);
  scale.set_scale(CALIBRATION);
  scale.tare();                            // empty bin at power-on = 0 kg
  connectWifi();
}

void loop() {
  if (millis() - lastSend < INTERVAL_MS) return;
  lastSend = millis();

  float kg = scale.get_units(10);          // average of 10 samples
  if (kg < 0) kg = 0;
  digitalWrite(BUZZER_PIN, kg > CAPACITY_KG * 0.9 ? HIGH : LOW);

  if (WiFi.status() != WL_CONNECTED) connectWifi();
  HTTPClient http;
  http.begin(SERVER);
  http.addHeader("Content-Type", "application/json");
  String body = String("{\"bin_id\":\"") + BIN_ID + "\",\"weight_kg\":" + String(kg, 2) + "}";
  int code = http.POST(body);
  Serial.printf("%.2f kg -> HTTP %d\n", kg, code);
  http.end();
}
