# Zombie Moabit Backend (Entwicklungsstand)
Node.js 22+, PostgreSQL, HTTPS-Reverse-Proxy auf demselben Origin wie die PWA. API unter /api/; Backend lauscht ausschließlich auf 127.0.0.1:3000.
## Lokale Vorbereitung
- PostgreSQL-Datenbank und eingeschränkten DB-Benutzer anlegen; schema.sql anwenden.
- Im server-Verzeichnis npm install ausführen; npm test für isolierte API-Tests.
- DATABASE_URL, APP_ORIGIN (exakter HTTPS-Origin ohne abschließenden Slash), INVITE_CODE (mindestens 24 zufällige Zeichen) und optional PORT als geschützte Umgebungsvariablen setzen. Keine Geheimnisse committen.
- npm start; Reverse-Proxy mit TLS konfigurieren. API nicht cachen. Backend nicht direkt öffentlich exponieren.
## API
POST /api/register {username,password,invite}; POST /api/login {username,password}; POST /api/logout; GET /api/me.
GET /api/saves; GET /api/saves/:slot; PUT /api/saves/:slot {revision,payload}. Revision 0 erstellt, aktuelle Revision aktualisiert, Konflikt 409. Maximal 10 Slots je Account; JSON-Body maximal 2 MB. Sitzungscookie Secure/HttpOnly/SameSite=Strict; Schreibzugriffe erfordern passenden Origin.
## Vor Freigabe offen
Echte PostgreSQL-/Argon2-Integrationstests, Abhängigkeiten locken und auditieren, Proxy-Rate-Limits pro Client (aktuell socket-IP, hinter Proxy gemeinsames Limit), Lasttests, sichere Passwortwiederherstellung, Einladungscode-Rotation, DB-Backups, UI und Cloud-Konfliktbehandlung. Keine Multiplayer-Autorität: Cloud-Payloads sind lokale Spielstände, nicht vertrauenswürdige kompetitive Daten. Keine Serverinstallation erfolgt.

## Account-UI und soziale Funktionen
account.js ergänzt das Hauptmenü; lokale Modi bleiben unabhängig. Cloud-Upload erfolgt manuell mit Bestätigung bei bestehender Revision; Wiederherstellung nur in freien lokalen Slots.
GET /api/friends, POST /api/friends/request und /accept mit username.
GET/POST /api/lobbies; POST /api/lobbies/:id/invite, /accept, /leave. Einladungen nur durch Eigentümer an bestätigte Freunde. Lobbys verwalten Mitgliedschaft, noch keine Echtzeit-Spielverbindung.
## Deployment-Vorlagen
deploy/Caddyfile und deploy/zombie-moabit.service sind Vorlagen, keine getestete Installation. Separates öffentliches Verzeichnis /srv/zombie-moabit/public mit ausschließlich Spielassets anlegen (nicht Repository oder server-Verzeichnis veröffentlichen). GAME_DOMAIN für Caddy setzen; geschützte server.env und unprivilegierten Systembenutzer anlegen. Schema erneut anwenden, um neue Tabellen anzulegen. Vor Produktivbetrieb echte DB-Integration, Browser-Tests, Proxy-Limits, Lobby-Quotas und Wiederverbindung prüfen.

## Realtime-Prototyp
WSS /api/realtime?lobby=<UUID> mit Sessioncookie, Origin-Prüfung und bestätigter Mitgliedschaft. Caddy leitet WebSocket-Upgrades weiter. realtime.js in öffentliches Asset-Verzeichnis aufnehmen. Client sendet {t:"position",x,y}; Server sendet welcome und snapshot mit Teilnehmerpositionen. 8 Teilnehmer je Raum, 100 aktive Räume, 20 eingehende Positionsupdates/s, 10 Snapshots/s. Heartbeat und erneute DB-Autorisierung alle 15 Sekunden. Reconnect mit Backoff bis 30 Sekunden plus Jitter. Positionen sind clientgemeldet, flüchtig und nicht gegen Bewegungscheats validiert; keine Kampf-, Zombie- oder Ressourcenautorität. Nur Verbindungstest im Account-Menü, keine Integration in Spielsimulation. Bei Wiederverbindung nach vollständigem Disconnect wird Position zurückgesetzt. Upgrade-Ablehnungen können erneute Verbindungsversuche auslösen.
CI nutzt PostgreSQL 16 und echte Argon2id-Hashes; Test prüft Schema, getrennte Saves, Mitgliedschaft und Cascade. Kein vollständiger HTTP-/WebSocket-End-to-End-Test. Lasttests, persistente Weltzustände und Produktionsbetrieb offen.
