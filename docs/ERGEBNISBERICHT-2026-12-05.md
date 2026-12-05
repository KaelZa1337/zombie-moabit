# Ergebnisbericht vom 05.12.2026

Entwicklungsbranch `develop/live-stabilisierung`, Ausgangsstand `f36ee182`.
Die Arbeit blieb in P0 und folgte den Prüfschritten aus dem Projektfahrplan.

| Arbeitspaket | Ergebnis |
| --- | --- |
| `053cc8a` Importstart | Fehlende Seltenheit und Aufwertung beim Laden ergänzt. Der importierte Stand startet nach dem Reload. |
| `92a9b30` Offline-Start | Registrierung in sicheren Browserkontexten. Ein neuer Stand startet offline und der migrierte Altstand bleibt auswählbar. |
| `64c1f05` Defekter Import und Rollback | Ungültige Fertigkeiten werden zurückgewiesen. Ein simulierter Quota-Fehler lässt keine Teile eines fehlgeschlagenen Imports zurück. |
| Mehrtab- und Backup-Prüfung | Das Slotmenü prüft den aktuellen Speicherstand vor dem Ersetzen. Ein gelöschter Stand lässt sich aus dem Backup starten. Die Vorschau enthält das Apple-Touch-Icon. |

## Prüfungen

- Die Service-Worker-Syntax und alle 15 Funktionstests bestanden unter Node 22.23.5.
- Alle 5 Browser-Tests bestanden mit Playwright 1.51.1 und System-Chromium 156, einschließlich Desktop- und Touch-Simulation. Der Download des gebündelten Browsers wurde vom Cloud-Proxy abgewiesen.
- Für die lokale Vorschau wurden dieselben Dateien wie im CI-Job zusammengestellt. Alle sechs per HTTP gelieferten Dateien stimmten byteweise mit dem Checkout überein. Die Browser-Suite startete Spiele aus dieser Zusammenstellung.
- GitHub Actions bestätigte den Import-Fix und den Offline-Stand samt Browser-Jobs und Vorschau-Artefakten. Der Artefakt-Download in die Cloud-Umgebung wurde vom Proxy abgewiesen. [Import-Fix](https://github.com/KaelZa1337/zombie-moabit/actions/runs/47574645166), [Offline-Stand](https://github.com/KaelZa1337/zombie-moabit/actions/runs/47575005728)

## Leistung in der Cloud

Neuer Einzelspielerstand, Standard-Grafikeinstellungen, stehende Figur am
Startpunkt, Audio aus. Chromium 156 mit SwiftShader und je drei Fenstern
von rund zehn Sekunden. Bildintervalle stammen aus
`requestAnimationFrame`, die Heap-Stichproben aus Chromiums
`Runtime.getHeapUsage`.

| Profil | Bilder je Fenster | Median der Bildintervalle | P95 der Bildintervalle | JS-Heap am Fensterende |
| --- | --- | --- | --- | --- |
| Desktop, 1280 × 720 | 20 / 21 / 20 | 517 / 500 / 500 ms | 550 / 517 / 550 ms | 63 / 63 / 65 MiB |
| Touch-Simulation, 844 × 390 | 38 / 39 / 40 | 267 / 267 / 250 ms | 300 / 317 / 300 ms | 76 / 83 / 63 MiB |

Die Werte beschreiben Software-Rendering in dieser Cloud-Maschine.
Die Stichprobe reicht für eine kurze Vergleichsmessung in derselben
Umgebung. Eine Aussage über reale Geräte oder dauerhaftes
Speicherwachstum erfordert weitere Messungen.

## Offen für P0

Die drei im Spiel konfigurierten MQTT-Relays antworteten beim Verbindungsaufbau über den Cloud-Proxy mit HTTP 403. Für eine reale Host/Client-Partie muss mindestens ein Relay von beiden Spielern erreichbar sein. Eine Messung auf echter Mobilhardware und ein längerer Test auf Speicherwachstum stehen aus. Die Mehrtab-Prüfung deckt das veraltete Slotmenü ab. Gleichzeitige Schreibzugriffe auf denselben aktiven Spielstand sind damit ungeprüft.
