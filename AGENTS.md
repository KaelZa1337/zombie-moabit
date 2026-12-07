# Zombie Moabit
Arbeite auf develop/live-stabilisierung oder einem davon abgeleiteten Branch. Kein Merge/Deployment auf main ohne ausdrückliche Freigabe. Bestehende Funktionen und Spielstände erhalten. Kein eigener Gameserver.

## Verbindlicher Ablauf
Zuerst aktuellen Git-Stand und CI prüfen (zuletzt bekannter Lauf 47571662107). Fehler vor Features beheben. Nach jeder zusammenhängenden Implementierung node --check sw.js, node --test tests/live.test.cjs und Browser-Tests gemäß .github/workflows/live-stability.yml ausführen. Desktop, mobile Simulation und tatsächlichen Spielstart prüfen. Fehler eigenständig korrigieren und erneut testen; Tests nicht abschwächen oder deaktivieren. Vorschau erst nach bestandenen Prüfungen. Änderungen bündeln, docs/LIVE-STABILISIERUNG.md aktualisieren. Keine gewöhnlichen Zwischenfreigaben; bei größeren Designentscheidungen oder destruktiven Aktionen Rücksprache.

## Dateien
- index.html: Oberfläche und Spielcode.
- map-data.js: Kartendaten, ein Eintrag pro Zeile.
- lib/three-r149.min.js: Three.js, unverändert lassen und nicht durchsuchen.
- Neue Spieldateien auch in die Offline-Liste in sw.js und den Vorschau-Schritt der CI eintragen.
- .claude/: Schnelltest nach jeder Änderung und Ablauf /grafikpaket für Claude Code. .mcp.json bindet Playwright ein.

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
Status und CI immer gegen aktuellen Git-Stand prüfen. ROADMAP, PROJECT_STATUS und CHANGELOG nach jedem Arbeitspaket pflegen.
