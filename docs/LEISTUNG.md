# Leistung am Handy
Gemessen mit `node tests/bench.cjs <Port> <Szenen> 7 1` im Container: Handy-Profil 390×844, Stufe „Niedrig“, 60-Hz-Anzeige, echte Schleife mit 26 Zombies in Bewegung. Zeichenbefehle werden gezählt und nicht ausgeführt (keine Grafikkarte im Container); auf echten Handys kommt die Zeit der Grafikeinheit dazu. Werte schwanken um etwa ±5 %, deshalb alt und neu immer direkt nacheinander messen.

## Kühl 01 (24.12.2026, vorher = Welt 03, Cache 30-111)
| Szene | CPU ms je s vorher → nachher | Bilder/s | Zeichenaufrufe je Bild | Zeichenaufrufe je s | Dreiecke je s |
|---|---|---|---|---|---|
| Straße, Tag | 914 → 461 | 58 → 30 | 220 → 120 | 13 300 → 3 600 | 16,6 → 7,6 Mio. |
| Straße, Nacht | 881 → 455 | 59 → 30 | 225 → 120 | 13 900 → 3 600 | 16,7 → 7,1 Mio. |

Halb so schnelle CPU (Drosselung 2): Karte 995 → 641, Menü 616 → 231, Hintergrund 994 → 207 (kein Bild mehr). Bei Drosselung 2 und mehr ist die alte Fassung am Anschlag (rund 1000 ms/s), dort zeigt sich der Gewinn als ruhigere Bildrate statt als CPU-Zeit. An 120-Hz-Handys zeichnete die alte Fassung 99 Bilder/s, jetzt 30.

Speicher nach 10 Minuten Laufen: 203 → 199 MB, beide ohne Anstieg; Zeichenflächen im Grafikspeicher 1626 → 836 (danach Leck bei Blutflecken behoben).

Grenze für neue Pakete (Kühl-Regel): höchstens +5 % auf CPU-Zeit und Zeichenaufrufe der Spalten „nachher“.
