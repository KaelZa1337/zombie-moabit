# Privater Zombie-Moabit-Server
## Ziel
PWA über HTTPS, private Einladungen, persönliche Konten, persistente Spielstände, authentifizierte WebSocket-Verbindungen. Solo bleibt lokal spielbar.
## Migration
1. Separates Backend mit Node.js LTS, PostgreSQL, HTTPS-Reverse-Proxy.
2. Einladungscodes, Passwort-Hashing mit Argon2id, sichere HttpOnly-SameSite-Cookies, Rate Limits, Session-Widerruf.
3. Versionierte Save-API mit Besitzprüfung, Größenlimits, Revisionen und Konflikterkennung. Lokale Daten erst nach bestätigter Sicherung übernehmen.
4. Authentifizierte Lobbys, Mitgliedschaftsprüfung und Wiederverbindung.
5. Host-Protokoll schrittweise durch serverseitige Simulation ersetzen; Schaden, Ressourcen und Inventar nur serverseitig autorisieren.
6. Lasttests, Backups mit Wiederherstellungstest, private Beta, erst dann Freigabe.
## Betrieb
Keine Geheimnisse im Repository. Datenbank nicht öffentlich exponieren. TLS, Firewall, Sicherheitsupdates, externe verschlüsselte Backups und minimale Logs. Keine öffentlichen MQTT-Relais für den neuen Modus. Alte Verbindungen bleiben bis zur geprüften Migration unverändert.
## Status
Architekturentwurf, kein bereitgestelltes Backend. Serverwahl und Kapazität erst nach Messung. Keine kostenpflichtigen Ressourcen bestellt.
