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
