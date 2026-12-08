# Zombie Moabit
Arbeite auf develop/live-stabilisierung. Automatisches Live-Stellen (Freigabe des Projektinhabers vom 07.12.2026): Nach jeder abgeschlossenen Änderung mit bestandenen Prüfungen (node --check sw.js, node --test tests/live.test.cjs, Browser-Tests) den Cache-Namen in sw.js erhöhen (const C='zombie-moabit-…'), auf develop/live-stabilisierung committen, develop/live-stabilisierung in main mergen und beide Branches pushen. main ist die Live-Seite (GitHub Pages, https://kaelza1337.github.io/zombie-moabit/). Schlagen Prüfungen fehl: nicht mergen, erst beheben. Mehrspieler-Pflicht (Projektinhaber, 07.12.2026): Jede Änderung gilt für das ganze Spiel, also immer auch für Mehrspieler (Host und Gäste, sichtbar bei allen Beteiligten). Vor jedem Merge automatisch mit tests/multiplayer-smoke.cjs und tests/multiplayer-features.cjs prüfen; neue sichtbare Funktionen erhalten dort einen Host/Gast-Prüfschritt. index.html nie komplett lesen, gezielt mit grep/Zeilenbereichen arbeiten. Bestehende Funktionen und Spielstände erhalten. Kein eigener Gameserver.

## Verbindlicher Ablauf
Zuerst aktuellen Git-Stand und CI prüfen (zuletzt bekannter Lauf 47571662107). Fehler vor Features beheben. Tempo-Regel (Projektinhaber, 08.12.2026): Während der Arbeit nur Schnelltests: node --check sw.js, node --test tests/live.test.cjs und gezielt die Browser- oder Mehrspieler-Testfälle, die die Änderung betreffen (z. B. mit --grep). Die volle Prüfung (alle Browser-Tests und beide Mehrspieler-Tests gemäß .github/workflows/live-stability.yml, Desktop, mobile Simulation, tatsächlicher Spielstart) genau einmal unmittelbar vor dem Merge auf main. Schlägt sie fehl: beheben, dann nur die betroffenen Tests und abschließend erneut die volle Prüfung. Fehler eigenständig korrigieren und erneut testen; Tests nicht abschwächen oder deaktivieren. Vorschau erst nach bestandenen Prüfungen. Doku-Regel (Projektinhaber, 08.12.2026): Pro Änderung nur eine Zeile in CHANGELOG.md. PROJECT_STATUS.md, ROADMAP.md und docs/LIVE-STABILISIERUNG.md höchstens einmal pro Tag bzw. am Ende einer Sitzung gesammelt aktualisieren, nicht bei jeder Änderung. Keine gewöhnlichen Zwischenfreigaben; bei größeren Designentscheidungen oder destruktiven Aktionen Rücksprache.

## Fahrplan
1. Stabilisierung (Speicher, Backup, Import/Export, Performance, Multiplayer-Kompatibilität, Browser).
2. Grafik und Atmosphäre (Fassaden, Straßen, Beleuchtung, Effekte).
3. Zombie-KI und Animationen.
4. Waffen, Trefferfeedback und Kampf.
5. Basisbau.
6. Missionen, NPCs und Erkundung.
7. HUD, Inventar und mobile Steuerung.
8. Abschließende Performance- und Integrationstests, separat spielbare Vorschau.

Nach Stabilisierung sichtbare Verbesserungen priorisieren. Eigenständig innerhalb des Auftrags implementieren, testen, korrigieren und weiterarbeiten. Abschlussbericht mit tatsächlichen Änderungen, Testergebnissen, Commit, Vorschau und Blockern. Keine ungeprüfte Spielbarkeit behaupten.

## Pflichtlektüre zu Beginn jeder Sitzung
- ROADMAP.md: Prioritäten und nächste Arbeitspakete.
- GAME_DESIGN.md: Gestaltungsrichtung und offene Designentscheidungen.
- PROJECT_STATUS.md: aktueller Blocker und Übergabe.
- CHANGELOG.md: bisherige Änderungen.
- TESTING.md: Reproduktion und Freigabekriterien.
- docs/LIVE-STABILISIERUNG.md: technische Vorgeschichte.
Status und CI immer gegen aktuellen Git-Stand prüfen. Doku gemäß Doku-Regel pflegen (CHANGELOG je Änderung eine Zeile, Rest gesammelt am Sitzungsende).
