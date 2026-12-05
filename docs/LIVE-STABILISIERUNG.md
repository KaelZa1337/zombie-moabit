# Zombie Moabit – Standalone-Stabilisierung

Basis: main, kein eigener Server. Serverentwicklung bleibt separat. Bestehende Funktionen und Speicherformat erhalten; keine ungeprüfte Live-Veröffentlichung; Änderungen dokumentieren; PC und Smartphone berücksichtigen; größere Designänderungen abstimmen.

## Änderungen
Cache auf Spielscope begrenzt, nur erfolgreiche Antworten speichern, Offline-HTML nur für Navigation. Speicherwarnung, fünf lokale Sicherungen vor Slot-Löschung, Wiederherstellung im Slotmenü. Benchmark auf 120000 Werte begrenzt, Messfenster bei Unterbrechung zurückgesetzt. Netzwerkstruktur, Koordinaten und Schadenswerte validiert; kein vollständiger Cheat-Schutz.

## Prüfungen
CI: JavaScript-Syntax, Netzwerkvalidator, Abbruch bei fehlgeschlagenem Backup. Noch offen: Browserprüfung der Wiederherstellung, Speicherquota, Migration, Offline-Modus, Multiplayer-Kompatibilität und FPS auf PC/Smartphone. Backups liegen im selben Browser und schützen nicht vor Löschen aller Browserdaten. Kein Live-Merge.

## Nächste Schritte
Export/Import und robuste Wiederherstellung, Cache-Tests, Multiplayer-Nachrichtenschemata; danach Grafikprofile, Beleuchtung, Effekte und Gameplay nach Abstimmung.

## Portable Sicherungen
Version 1 als JSON im Slotmenü exportieren/importieren; maximal 2 MB, Modusbindung, freie Slots erforderlich, neue ID, strukturelle Validierung und Rollback bei Schreibfehlern. Kein kryptografischer Manipulationsschutz; Browser- und vollständige Migrationsprüfung offen.

## Weitere Stabilisierung
Legacy-Migration registriert Slots erst nach erfolgreichen Kopien; Mutationen bei Fehler blockiert. Cache-Ausfälle blockieren Netzwerkzugriff nicht mehr. Benchmark ignoriert versteckte Tabs und nichtpositive Intervalle. Multiplayer-Schemata für pos, ocs, dr, zs, diff und base prüfen Grundstruktur; keine vollständige semantische Validierung oder Cheat-Sicherheit. Verbindungsabbrüche und reale Browser-E2E bleiben offen.

## Browser-Integration
Playwright 1.51.1 mit Chromium auf Ubuntu 24.04; Desktop- und Touch-Smoke-Tests sowie Import/Export, Reload und Spielstart. Erster Lauf scheiterte vor Testausführung an Ubuntu 26.04; Runner korrigiert. Erfolgsnachweis der Browser-Tests steht aus.

## Integrationskorrekturen
Chromium-Installation auf Ubuntu 24.04 bestätigt. Slotmenü erhält Rückkehrzustand nach Import/Wiederherstellung; geschlossene Verbindungen verarbeiten keine verspäteten Pakete. Charakterbereinigung bei fehlgeschlagener Migration ausgesetzt; Slotliste nur einmal gelesen. Browser-Endergebnisse und neuester Regressionstest noch offen.

## 05.12.2026 · Absturz beim Start importierter Spielstände

Ausgangsstand `f36ee182`. Ein im Browser vorbereiteter Slot mit dem
Import-Fixture aus dem Roundtrip-Test reproduzierte den Absturz: `loadSlot`
ruft `S` auf, und `imul` liest `RAR[it.r].m` für das ausgerüstete Messer
ohne Seltenheitsstufe. Der Fehler tritt vor dem Wechsel in den Spielmodus
auf und unterbricht danach auch die Darstellung.

Die gemeinsame Ladenormalisierung setzt fehlende oder ungültige Seltenheits-
und Aufwertungswerte auf 0. Vorhandene gültige Werte bleiben erhalten. Der
Funktionstest schlägt auf dem alten Code fehl und besteht mit der Korrektur.
Der Browser-Roundtrip prüft zusätzlich die Lebensanzeige und JavaScript-Fehler.
