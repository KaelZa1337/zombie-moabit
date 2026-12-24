# Test- und Freigaberegeln
## Bestehende CI
.github/workflows/live-stability.yml: Push auf develop/live-stabilisierung, PR auf main; andere Arbeitsbranches benötigen lokale Tests bzw. geeigneten CI-Trigger. Überholte Runs werden abgebrochen. Preview benötigt test und browser.
## Reproduktion (Linux/Cloud)
Node 22; Browser-Runner Ubuntu 24.04.
```sh
node --check sw.js
node --test tests/live.test.cjs
npm install --no-save --package-lock=false @playwright/test@1.51.1
npx playwright install --with-deps chromium
python3 -m http.server 8765 --bind 127.0.0.1 &
npx playwright test tests/browser.spec.cjs --workers=1 --timeout=180000
```
Serverbereitschaft sicherstellen; nach Tests Prozess beenden. Der Offline-Test nutzt den sicheren Browserkontext auf 127.0.0.1 und wartet vor dem Trennen des Netzwerks auf den Service Worker. Lokaler HTTP-Server ist kein eigener Gameserver.
## Pflichtprüfungen
Bestehende Tests erhalten; bei jeder Änderung passende Regression ergänzen. Desktop und Touch-Smoke, native Spielstände und Import/Export/Reload/Start; fehlerhafte Saves, Quota, Rollback, Migration, Offline, Netzwerkgrenzen und Verbindungsabbrüche. Gameplay-Änderungen mit tatsächlicher Interaktion prüfen; sichtbare Änderungen mit Screenshot und visueller Kontrolle. Browser-Simulation ersetzt keine reale Geräteprüfung. FPS/Framezeiten und Speicher nur bei Grafik- oder Performance-Paketen mit reproduzierbarer Szene messen; keine erfundenen Grenzwerte. Ablauf und Tempo (Schnelltests beim Arbeiten, volle Prüfung einmal vor dem Merge mit `bash tests/full-check.sh`, nach einem Fix nur betroffene Tests) regelt AGENTS.md. Multiplayer mit echten Host/Client-Sitzungen verifizieren, soweit Umgebung erlaubt.
## Mehrtab-Regression
Der Browser-Test verwendet zwei Tabs im selben Browserkontext. Ein belegter Einzelspielerstand lässt sich im zweiten Tab weder starten noch löschen oder durch ein neues Spiel ersetzen. Nach Schließen des ersten Tabs kann der zweite denselben Stand starten. Die Exklusivität verwendet Web Locks und wird über sicheres localhost getestet.
## Freigabe
Live-Stellen (Merge auf main) ist vom Projektinhaber dauerhaft freigegeben (07.12.2026), sobald die lokale volle Prüfung grün ist (alle Browser-Tests, beide Mehrspieler-Tests, Spielstart). Auf die CI wird nicht gewartet; sie läuft nach dem Push als Kontrolle, rote Läufe werden vor neuer Arbeit behoben. Bekannte Grenzen dokumentieren. Keine Fehler durch Entfernen von Tests verstecken.
## Regression aus Run 47571662107
Der Import-Roundtrip mit einem Messer ohne Seltenheitsstufe bleibt als Regressionstest erhalten. Der Browser prüft Start und Lebensanzeige und meldet JavaScript-Fehler. Der Roundtrip prüft auch einen ungültigen Fertigkeitscontainer und vergleicht den Speicherzustand vor und nach einem simulierten Quota-Fehler. Aktuelle Ergebnisse stehen in PROJECT_STATUS.md.
## Ergebnisprotokoll
SHA, Datum, Testbefehle, Run-ID, Ergebnisse, Reproduktion, Änderungen, Vorschau-Link, offene Risiken. Status implementiert != getestet != freigegeben.
## Mehrspieler-Pflicht
Jede sichtbare Änderung muss bei Host und Gästen ankommen. `tests/multiplayer-features.cjs` startet Host und Gast am lokalen MQTT-Broker und prüft: Zuschlag, Trefferreaktion mit Richtung, "!" und "?" beim Gast; Nachladen des Gasts beim Host; Treffer des Gasts beim Host und Kill-Kreuz beim Gast. Neue Funktionen erhalten dort einen eigenen Schritt. Beide Mehrspieler-Skripte laufen im CI-Job `multiplayer`; die Vorschau hängt davon ab. Der Job hat 25 Minuten Zeitbudget, weil die Host/Gast-Schritte in der CI allein über 11 Minuten brauchen.

```sh
node tests/multiplayer-features.cjs
```
## Lokaler Mehrspieler-Smoke

Node 22. In einem Terminal den HTTP-Server auf Port 8765 wie oben starten.
In einem zweiten Terminal im Checkout ausführen.

```sh
npm install --no-save --package-lock=false @playwright/test@1.51.1 aedes@0.51.3 ws@8
node tests/multiplayer-smoke.cjs
```

Der Test verwendet Chromium aus Playwright oder den über
`ZOMBIE_CHROMIUM_PATH` angegebenen Pfad. Er startet einen temporären
lokalen MQTT-Broker, verbindet zwei Chromium-Profile, erzwingt einen
Verbindungsabbruch und prüft nach dem Beenden des Gasts sowohl dessen
gespeicherten Charakter als auch die erhaltene Basisdatei. Er prüft
außerdem den zweiten Gast-Tab mit demselben Charakter, den zweiten
Host-Tab, die Freigabe des Slots und die Übernahme
durch einen Gast nach dem Schließen des Hosts. Die
öffentlichen MQTT-WebSockets und reale Mobilgeräte werden dabei nicht geprüft.

CI: Die Stabilitätsprüfungen (Live Stability Checks) laufen auf develop/live-stabilisierung und main: Schnelltests, acht Browser-Teile, Mehrspieler-Smoke und Mehrspieler-Funktionstest getrennt. Auf der CI gelten längere Obergrenzen (`ZF`), geprüft wird dasselbe. Browser-Test „web font host never answers“ sichert ab, dass externe Schriften den Start nicht blockieren.

## Moabit 3.0: Umzug der Spielstände
`tests/fixtures/alt-live.json` und `alt-beta.json` sind echte Stände aus dem alten Spiel und der alten Beta (Commit 66a964d). Der Browser-Test „umzug 3.0“ lädt beide; die Funktionstests prüfen Vorrang, Sicherung und Rückrollen bei vollem Speicher.
