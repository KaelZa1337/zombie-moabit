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
