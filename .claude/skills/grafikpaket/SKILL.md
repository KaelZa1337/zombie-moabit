---
name: grafikpaket
description: Setzt ein neues Stadtgrafik-Paket um, von der Versionsnummer über Tests und Screenshots bis zur Doku.
disable-model-invocation: true
argument-hint: "[was sich sichtbar ändern soll]"
---

# Neues Grafikpaket

Auftrag: $ARGUMENTS

Ist der Auftrag leer, frage nach dem gewünschten sichtbaren Ergebnis. Es gelten die Regeln aus AGENTS.md.

## 1. Ausgangslage
- `git status`, aktueller Branch und letzter CI-Lauf. Nie direkt auf `main` arbeiten.
- ROADMAP.md, GAME_DESIGN.md und das Ende von PROJECT_STATUS.md lesen.
- Aktuelle Nummer aus „Stadtgrafik NN“ in `index.html` lesen. Das neue Paket bekommt NN+1, zweistellig.
- Spiel lokal starten (siehe TESTING.md) und Vorher-Screenshots der betroffenen Stelle machen: Desktop 1000 × 620, Touch 844 × 390. Kameraposition notieren.

## 2. Umsetzen
- Vorhandene Meshes, Instanzgruppen und Texturen weiterverwenden. Kollision, Beute, Spielstand und Netzwerkformat nicht ändern.
- Kartendaten liegen in `map-data.js`, Three.js r149 unverändert in `lib/`.

## 3. Nummer erhöhen
Beide Stellen müssen übereinstimmen, ein Funktionstest prüft das:
- `index.html`: `Stadtgrafik NN` im Startmenü
- `sw.js`: Cache-Name `zombie-moabit-stadtgrafik-NN`. Ein Zusatz wie `-1` entfällt beim neuen Paket.

Neue Spieldateien zusätzlich in die Offline-Liste in `sw.js` und in den Vorschau-Schritt der CI eintragen.

## 4. Prüfen
1. `node --check sw.js` und `node --test tests/live.test.cjs`
2. Browser-Tests nach TESTING.md
3. Nachher-Screenshots aus derselben Kameraposition, Desktop und Touch. Ansehen und mit vorher vergleichen.
4. Spielfigur im laufenden Spiel bewegen, Konsole auf JavaScript-Fehler prüfen.

Fehler beheben und erneut testen. Tests nicht abschwächen.

## 5. Dokumentieren
- CHANGELOG.md: eine Zeile oben unter „Grafik“ mit Datum
- PROJECT_STATUS.md: Abschnitt „P1 · Stadtgrafik NN“ vor „Risiken/offen“, Datum bei „Stand“ anpassen
- ROADMAP.md: Satz im Abschnitt P1
- docs/LIVE-STABILISIERUNG.md: technischer Abschnitt am Ende mit den tatsächlichen Testergebnissen

Nur eintragen, was wirklich geprüft wurde.

## 6. Abschluss
Änderungen zusammenfassen, Screenshots und Testergebnisse nennen. Commit und Push nur, wenn der Auftrag das umfasst. Kein Merge auf `main` ohne ausdrückliche Freigabe, denn `main` wird über GitHub Pages sofort veröffentlicht.
