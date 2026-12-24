# Zombie Moabit
Moabit 3.0 ist das Hauptspiel (Projektinhaber, 23.12.2026): ein Spiel in index.html, Modelle in models/, ein Satz Tests in tests/. beta/ ist nur noch eine Weiterleitung. Sichtbare Pakete brauchen Vorher-/Nachher-Bilder (Handy hochkant und Desktop), die den Unterschied deutlich zeigen.
## Arbeitsstil (Projektinhaber, Token sparen)
- Antworten auf Deutsch, maximal 3 Zeilen. Kein Plan vorab, keine Zwischenberichte, keine Zusammenfassungen von Gelesenem.
- Einfach umsetzen. Nur nachfragen bei echten Designentscheidungen oder destruktiven Aktionen.
- Dateien nie komplett lesen: grep und gezielte Zeilenbereiche. Nichts doppelt lesen.
- Pro Auftrag ein Paket: umsetzen, Schnelltests, einmal tests/full-check.sh, CHANGELOG-Zeile, Cache erhöhen, auf main mergen, pushen.
- Abschluss nur: "Live: <Paket> · Tests grün" oder "Blockiert: <Grund in einem Satz>".
- Rote CI oder wackelige Tests: höchstens 2 Reparaturversuche, dann Grund melden und weitermachen. Keine Serien von Diagnose-Commits.
- Kein erneuter Volltest nach kleinen Fixes, nur der betroffene Test.
- Mehrere Wünsche in einer Nachricht: alle nacheinander abarbeiten, am Ende eine gemeinsame Zeile pro Paket.

Arbeite auf develop/live-stabilisierung. Automatisches Live-Stellen (Freigabe des Projektinhabers vom 07.12.2026): Nach jeder abgeschlossenen Änderung mit bestandener voller Prüfung (siehe Tempo-Regel) den Cache-Namen in sw.js erhöhen (const C='zombie-moabit-…'), auf develop/live-stabilisierung committen, develop/live-stabilisierung in main mergen und beide Branches pushen. main ist die Live-Seite (GitHub Pages, https://kaelza1337.github.io/zombie-moabit/). Schlagen Prüfungen fehl: nicht mergen, erst beheben. Mehrspieler-Pflicht (Projektinhaber, 07.12.2026): Jede Änderung gilt für das ganze Spiel, also immer auch für Mehrspieler (Host und Gäste, sichtbar bei allen Beteiligten). Vor jedem Merge automatisch mit tests/multiplayer-smoke.cjs und tests/multiplayer-features.cjs prüfen; neue sichtbare Funktionen erhalten dort einen Host/Gast-Prüfschritt. Geräte-Pflicht (Projektinhaber, 22.12.2026): Jede Änderung gilt für Handy UND PC/Laptop (und Tablet), sofern der Auftrag nicht ausdrücklich „nur Handy“ oder „nur PC“ sagt. Layout darf sich je Gerät anpassen (Hochformat vs. Querformat/Desktop), Funktion und Stil müssen auf allen Geräten ankommen. Vor jedem Merge Screenshots von Handy hochkant UND Desktop (1366×768) prüfen. index.html nie komplett lesen, gezielt mit grep/Zeilenbereichen arbeiten. Bestehende Funktionen und Spielstände erhalten. Kein eigener Gameserver.

Kühl-Regel (Projektinhaber, 24.12.2026): Kein Paket darf CPU-Zeit oder Draw Calls am Handy um mehr als 5 % erhöhen. Vor dem Merge von Paketen mit neuer Grafik, Figuren, KI oder Tönen vorher/nachher messen: `node tests/bench.cjs <Port> tag,nacht 7 1` (Handy-Profil, „Niedrig“). Ausgangswerte: docs/LEISTUNG.md.

## Verbindlicher Ablauf
Zuerst aktuellen Git-Stand und den letzten CI-Lauf auf develop/live-stabilisierung prüfen (gh run list --branch develop/live-stabilisierung --limit 1). Die lokale volle Prüfung genügt für den Merge; auf die CI wird nicht gewartet. Die CI läuft nach dem Push als Kontrolle; ist sie rot, wird das zu Beginn der nächsten Arbeit zuerst behoben. Fehler vor Features beheben. Tempo-Regel (Projektinhaber, 08.12.2026): Während der Arbeit nur Schnelltests: node --check sw.js, node --test tests/live.test.cjs und gezielt die Browser- oder Mehrspieler-Testfälle, die die Änderung betreffen (z. B. mit --grep). Die volle Prüfung genau einmal unmittelbar vor dem Merge auf main mit `bash tests/full-check.sh` (Schnellchecks, dann alle Browser-Tests und beide Mehrspieler-Tests gleichzeitig; Desktop, mobile Simulation, tatsächlicher Spielstart). Das Skript wiederholt einen parallel fehlgeschlagenen Test einmal allein (Rechenlast); nur „FAIL … auch allein“ ist ein echter Fehler. Schlägt dabei ein Test fehl: beheben, dann nur den fehlgeschlagenen Test, die Funktionstests und die Testfälle des geänderten Bereichs erneut ausführen – kein zweiter voller Durchlauf. Ausnahme: Der Fix greift in Speichern/Laden, Netzwerkprotokoll oder Spielstart ein, dann einmal erneut die volle Prüfung. Fehler eigenständig korrigieren und erneut testen; Tests nicht abschwächen oder deaktivieren. Screenshots zur Sichtkontrolle nur bei sichtbaren Änderungen, FPS-/Speichermessungen nur bei Grafik- oder Performance-Paketen. Doku-Regel (Projektinhaber, 08.12.2026): Pro Änderung nur eine Zeile in CHANGELOG.md. PROJECT_STATUS.md, ROADMAP.md und docs/LIVE-STABILISIERUNG.md höchstens einmal pro Tag bzw. am Ende einer Sitzung gesammelt aktualisieren, nicht bei jeder Änderung. Keine gewöhnlichen Zwischenfreigaben; bei größeren Designentscheidungen oder destruktiven Aktionen Rücksprache.

## Fahrplan
Maßgeblich ist ROADMAP.md (P0–P6, P8, danach Abschluss; P7 entfällt). Offene P0-Punkte, die echte Geräte brauchen, laufen nebenher; sichtbare Verbesserungen haben Vorrang. Aufträge des Projektinhabers gehen vor die Reihenfolge. Eigenständig innerhalb des Auftrags implementieren, testen, korrigieren und weiterarbeiten. Abschlussbericht mit tatsächlichen Änderungen, Testergebnissen, Commit, Live-Stand und Blockern. Keine ungeprüfte Spielbarkeit behaupten.

## Pflichtlektüre zu Beginn jeder Sitzung
- ROADMAP.md: Prioritäten und nächste Arbeitspakete.
- GAME_DESIGN.md: Gestaltungsrichtung und offene Designentscheidungen.
- PROJECT_STATUS.md: aktueller Blocker und Übergabe.
- CHANGELOG.md: bisherige Änderungen.
- TESTING.md: Reproduktion und Freigabekriterien.
- docs/LIVE-STABILISIERUNG.md: technische Vorgeschichte.
Status und CI immer gegen aktuellen Git-Stand prüfen. Doku gemäß Doku-Regel pflegen (CHANGELOG je Änderung eine Zeile, Rest gesammelt am Sitzungsende).
