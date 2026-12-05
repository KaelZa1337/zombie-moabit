# Zombie Moabit – Entwicklungsstandard

## Verbindliche Regeln
1. Bestehende Spielfunktionen nicht unbeabsichtigt entfernen.
2. Vorhandene Spielstände kompatibel halten.
3. Neue Funktionen auf separaten GitHub-Branches entwickeln.
4. Keine ungeprüften Änderungen an der Live-Version.
5. Jede Änderung nachvollziehbar dokumentieren.
6. Performance auf Smartphones und PCs berücksichtigen.
7. Größere Designänderungen vorher gemeinsam abstimmen.

## Phase 1 – Stabilisierung
### Schritt 1: Service Worker
- Nur erfolgreiche vollständige Same-Origin-Antworten im App-Scope speichern.
- Cache-Bereinigung auf Zombie-Moabit-Caches beschränken.
- Offline-HTML-Fallback nur für Navigation; fehlende Assets liefern 503.
- Cache-Schreibvorgang über waitUntil absichern.
- Keine Änderung an index.html, Spielständen oder Gameplay.

### Freigabetests (noch offen)
- Online-Start und Update von v74; bestehende Spielstände öffnen.
- Offline-Neustart nach erfolgreicher Installation.
- Fehlende Assets offline: 503 statt HTML; HTTP-Fehler nicht cachen.
- Fremde Caches erhalten; Cache-Schreibfehler darf Online-Antwort nicht verhindern.
- PC und Smartphone (Android/iOS), Solo und Koop prüfen.
- Erst nach Prüfung und Freigabe nach main übernehmen.

### Weitere Schritte (offen)
- Spielstandexport/import mit Validierung und Rückfallstrategie.
- Multiplayer-Nachrichtenvalidierung und Host-Autorität.
- Performance-Baseline und Regressionstests.

### Schritt 2: Lokale Spielstand-Sicherung
Implementiert: versioniertes JSON, Export/Import im Slot-Menü, maximal fünf automatische Sicherungen vor Löschung, Import nur in freie Slots, Rücknahme unvollständiger Schreibvorgänge. Keine Änderung des bestehenden Speicherformats. Multiplayer-Sicherung umfasst lokale Host-Slots, nicht sämtliche entfernten Charaktere. Keine Cloud-Synchronisation.
Offene Tests: alte Spielstände, Export/Import-Rundlauf, beschädigte JSON-Dateien, volle Slots, Speicherquota, mobile Dateiauswahl, Koop und Wiederherstellung. Importvalidierung ist strukturell, keine vollständige semantische Prüfung.

## Zielarchitektur für privaten Betrieb
Installierbare PWA über HTTPS, eigener authentifizierter Backend-Dienst, private Lobbys, serverseitig validierte Spielaktionen, persistente Datenbank und externe Backups. Migration schrittweise; bestehender Solo-Modus bleibt verfügbar. Keine öffentliche Store-Veröffentlichung erforderlich. Server, Domain, Zugangsdaten und laufende Kosten sind noch nicht eingerichtet. Keine Zugangsdaten in Git speichern.

### Schritt 3: Multiplayer-Eingabevalidierung
Netzwerkpakete werden auf Typ, Tiefe, Anzahl der Elemente, Stringlänge, endliche Zahlen und gefährliche Objektschlüssel geprüft. Positions- und Schadensnachrichten erhalten zusätzliche Prüfungen. Protokoll und öffentliche MQTT-Relais bleiben unverändert. Kein vollständiger Cheat-Schutz: Client-Schaden und Base-Diffs bleiben grundsätzlich manipulierbar; serverseitige Autorität und Authentifizierung sind offen. Laufzeit-, Last- und Kompatibilitätstests mit alten Clients stehen aus.

### Schritt 4: Regressionstests und Performance
GitHub Actions Lauf 47564931918 erfolgreich (5 Node-Tests und Service-Worker-Syntaxprüfung). Danach Frame-Messung bei Unterbrechungen zurückgesetzt und Benchmark-Samples auf 120000 begrenzt. Keine gemessenen FPS-Gewinne; Browser- und Gerätetests offen. Serverarchitektur siehe SERVER-ARCHITEKTUR.md; noch kein Backend implementiert.
