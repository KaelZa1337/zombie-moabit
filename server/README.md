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

## Server-Welt v1 (isolierter Prototyp)
world.mjs simuliert sechs Zombies auf einer 4000x4000 Testfläche. Bewegung maximal 220 Einheiten/s plus Toleranz je akzeptierter Nachricht; Nahkampf 65 Einheiten, 20 Schaden, 600 ms Cooldown. Zombies verfolgen Spieler in 350 Einheiten Entfernung. Keine Kartenkollisionen, Waffen-/Inventarregeln oder vollständige Moabit-Simulation. Client-Positionen bleiben Vorschläge, keine vollständige Cheat-Sicherheit.
lobby_worlds speichert Zombie-Zustand und Kill-Zähler alle fünf Sekunden; bei Prozessabbruch kann Fortschritt seit letztem erfolgreichen Save verloren gehen. Spielerzustand bleibt flüchtig. Nur ein Serverprozess pro Datenbank vorgesehen. Keine garantierte Speicherung bei DB-Ausfall. Alte Spielmodi unverändert. Integration in echte Spielwelt erst nach Abgleich von Koordinaten, Kollisionen, Waffen, Spawn und Rendering; keine automatische Migration bestehender Saves.
Vorheriger PostgreSQL-CI-Lauf 47565567217 erfolgreich. Neue Tests für Bewegung, Kampf, KI und Weltpersistenz ergänzt.

## Moabit-Karte und Charaktere
moabit-map.json wurde aus window.__MAP in index.html mit WSC=1.35 extrahiert: 3548x3569, 404 Gebäudepolygone. map.mjs nutzt 128er Raster und Punkt-in-Polygon, Bewegungsstrecken werden in maximal 2 Einheiten Abstand geprüft. Keine Körperradien, Türen, Innenräume, Untergrund, Wasser oder dynamische Hindernisse; Zombies können an Gebäuden hängen bleiben. Weltformat 2 ersetzt ausschließlich alte experimentelle Serverwelt v1 beim Laden; lokale Saves unverändert. lobby_characters speichert Position und HP je Account/Lobby alle fünf Sekunden und beim Disconnect; keine garantierte Reihenfolge konkurrierender Saves, kein Inventar, keine Respawn-Regel. Spielclient noch nicht mit Simulation verbunden. Schema vor Start erneut anwenden. Tests prüfen Kartenformat, Spawn, Bewegung, Kampf und DB-Charaktertrennung. Keine Produktionsfreigabe.

## Stabilitätsnachprüfung
CI #91 (47566077556) scheiterte am alten Zombie-Verfolgungstest nach Kartenumstellung; #93, #95 und #97 erfolgreich. Bewegungstoleranz pro Nachricht entfernt, Zombie-Schaden erfordert freie Strecke. Respawn-Nachricht {t:"respawn"} nur bei HP=0, Spawn und HP serverseitig. realtime.test.mjs prüft echte lokale WebSocket-Verbindung mit simuliertem DB-Adapter; kein vollständiger Browser-/PostgreSQL-End-to-End-Test. Bestehende Spielwelt noch nicht angebunden.

## Interaktive 2D-Beta
Account > private Lobby > Beta spielen öffnet einen getrennten Canvas-Prototyp mit identischer Gebäudegeometrie, serverseitigen Spieler-/Zombie-Snapshots, WASD/Pfeiltasten, Touch-Tasten, Nahkampf und Respawn. Kein Eingriff in die vorhandene 3D-Simulation oder lokale Saves. beta.js und beta-map.json zusätzlich veröffentlichen. CI prüft Syntax und identische Kartenkopien. Browser-, Touch- und Mehrspieler-Praxistests fehlen; keine Freigabe. Vorheriger WebSocket-Test #105 erfolgreich.

## Ausrüstung und KI
Server vergibt Messer und Schläger als feste Starterausrüstung; Auswahl wird mit Charakter gespeichert. Messer 20 Schaden/600 ms/65 Reichweite, Schläger 30/850 ms/80. Keine frei übermittelten Items, kein Loot oder vollständiges Inventar. Zombie-Spieleriterator wird einmal materialisiert, damit alle Zombies Ziele prüfen; lokale Ausweichwinkel bei Hindernissen, kein globales A*. 2D-Beta erhält Waffenauswahl. 3D-Integration weiterhin offen. CI #116 erfolgreich vor diesen Änderungen.

## Private 3D-Beta
Account > Lobby > 3D-Beta spielen verwendet die vorhandene Three.js-Szene und mkFig-Modelle. Separater Frame-Zweig umgeht update() und lokale Saves; Server-Snapshots steuern interpolierte Figuren. WASD/Pfeile/Touch, Angriff, Starterwaffen, Respawn, Verlassen. Kamera vorläufig fest, keine ursprünglichen Animationen, Innenräume, Basis- oder Questlogik; Browser/WebGL und Mehrspieler-Praxistests fehlen. Figuren werden aus Szene entfernt, GPU-Ressourcenfreigabe noch zu prüfen. CI parst Inline-Skripte und prüft Isolation statisch. Keine Freigabe für Produktion.

## Loot-Prototyp
Besiegte Zombies erzeugen maximal 100 Schrott-Drops pro Welt. Server prüft Reichweite 35, freie Strecke, HP und einmalige Abholung. Schrottzähler wird mit Charakter gespeichert (maximal 100000). 3D-Menü enthält Loot sammeln; sichtbare Drop-Modelle und atomare gemeinsame Welt-/Charakterpersistenz fehlen. CI #133 erfolgreich; neuer Loot-Test prüft Reichweite und Wiederholung.

## Gemeinsame Checkpoints und Loot-Anzeige
saveLobby schreibt Welt und aktive/abgemeldete Charaktere in einer PostgreSQL-Transaktion; getrennte Charaktere bleiben bis zum erfolgreichen Checkpoint im RAM. Snapshot wird vor await kopiert. Einzelserverbetrieb vorausgesetzt; Absturz kann Änderungen seit letztem Checkpoint verlieren, Reconnect-/Checkpoint-Rennen und DB-Rollback müssen noch praktisch getestet werden. 3D-Loot als animierte goldene Würfel mit geteilter Geometrie/Material und Dispose beim Verlassen. CI #141 erfolgreich. Globale Wegfindung, ursprüngliche Kamera und Figurenanimationen noch offen.

## Navigation, Kamera und Animation
Navigation nutzt 24er Raster, maximal 6000 BFS-Knoten pro Suche, geprüfte Kanten, Cache pro Zombie (2 Sekunden/48 Einheiten Zielbewegung). Keine Garantie für schmale Durchgänge oder alle Ziele. Private 3D nutzt animHum für Lauf-/Zombieanimationen und lokalen Angriffseffekt, camS und camMove für Kameraperspektive und relative Bewegung, Q/E Rotation. Kein synchronisierter Angriffseffekt für andere Spieler, keine vollständige Waffenanimation. PostgreSQL-Test erzwingt FK-Fehler und Rollback zum Savepoint; testet nicht den produktiven saveLobby-Aufruf direkt. CI #149 erfolgreich; neue Tests ausstehend.

## Kooperatives Gameplay
Private Welt erhält persistente Basisstufe (max 5, Kosten 3+2*Stufe Schrott), gemeinsame Kill-Mission (6 Kills, einmalig 3 Schrott pro Abgabe), Sanitäteraktion (2 Schrott, 35 HP), jeweils nur lebend innerhalb 45 Einheiten vom Spawn und mit freier Sicht. Nach 15 Simulationssekunden ohne lebende Zombies startet nächste Welle mit maximal 24 Gegnern. Kein physischer Basisbau, keine NPC-Figur oder ursprüngliche Questlogik. Bestätigte Angriffszeit wird im Snapshot übertragen und löst Animation aus. Tests prüfen Kosten, Reichweite, Wiederholung und Spawn-Limit; kein Lastbenchmark oder Browsernachweis. CI #160 erfolgreich vor Änderungen.
