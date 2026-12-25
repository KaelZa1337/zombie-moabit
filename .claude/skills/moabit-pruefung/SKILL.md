---
name: moabit-pruefung
description: Pflichtprüfung für Zombie Moabit vor jedem Merge auf main. Prüft echten Spielstart, kurzes Spielen, Anzeige, Leistung, Ton, Mehrspieler, volle Prüfung und den Live-Stand. Anwenden, bevor etwas auf main gemergt oder live gestellt wird.
---
# Moabit-Prüfung vor dem Merge auf main

Grundsätze: vorhandene Tests nutzen, nichts doppelt bauen. Nicht geprüft heißt „nicht geprüft“, nie „ok“. Ein roter Punkt = kein Merge.
Einzelne Tests: `ZPORT=<Port> npx playwright test tests/browser.spec.cjs -g "<Name>" --output=<Ordner>` bei laufendem
`python3 -m http.server <Port> --bind 127.0.0.1`. Bilder landen im angegebenen Ordner. Alle genannten Browser-Tests laufen auch in Punkt 7;
vorab einzeln nur, was die Änderung betrifft. Die Bilder und Messwerte trotzdem immer ansehen.

## 1. Echter Spielstart
- `-g "weissbild 01 (phone|PC)"`: leerer Speicher, OHNE `za_dbg` (schaltet Intro und Einführung ab), Intro → Überspringen → Einführung, Bild nicht weiß/schwarz.
- `-g "legacy migration"`: alter Spielstand steht nach Offline-Neuladen noch in der Liste (geladen wird er dort nicht).
- Von Hand dazu, weil die Tests es nicht prüfen: in den Bildern `intro.png` und `einfuehrung.png` ist die Figur sichtbar; alten
  Spielstand laden und weiterspielen, auf Handy hochkant (390×844) und PC (1366×768); keine `console.error`-Meldung (der Test meldet nur Seiten- und Grafikfehler).

## 2. Kurz spielen
- Laufen, schießen, looten am Handy: `-g "one thumb"`; am PC: `-g "desktop 01"`; Treffer: `-g "sound 04"`; Beute und Heimkehr: `-g "kreislauf 01"`.
- Base: `-g "komfort 01"`. Nacht: `-g "a night wave"`. Speichern/Laden: `-g "portable save"`.

## 3. Anzeige
- `-g "hud 06: no overlap"` und `-g "desktop 01"` nutzen `tests/hud6-check.cjs`: drei Handys, Tablet, drei PC-Größen, keine Überschneidung.
- Beide Steuerungen (Ein-Daumen und zweihändig, `setOptDev('hand',1)`) auf jeder Größe; fehlt eine Kombination, als „nicht geprüft“ nennen.
- Sichtbare Änderung: Vorher-/Nachher-Bilder von Handy hochkant und PC (1366×768) mit Read öffnen und wirklich ansehen.

## 4. Leistung vorher/nachher
- Vorher = `origin/main` in einem eigenen Worktree auf einem zweiten Port, nachher = Arbeitsstand. Nacheinander messen, nicht gleichzeitig:
  `node tests/bench.cjs <Port> tag,nacht 7 1` (Handy, „Niedrig“).
- Vergleichen: `cpu` (ms je Sekunde), `dc`/`dcS` (Draw Calls je Bild/Sekunde), `tri`/`triS` (Dreiecke), `heap` (Speicher, MB).
- Über 5 % schlechter am Handy = kein Merge. Bei knappem Ergebnis dreimal messen, Mittelwert nehmen. Richtwerte: `docs/LEISTUNG.md`.

## 5. Ton beim Spielen
- Stillstand: `-g "sound 05"` (Pegel in dB, kein Dauerrauschen).
- Beim Spielen gibt es noch keinen fertigen Test: Messung `__lvl` aus „sound 05“ übernehmen und den Pegel beim Laufen, Schießen und in der Nacht nehmen.
- Danach stehen bleiben: Der Pegel muss auf den Ruhewert zurückfallen. Bleibt er oben, rauscht eine Quelle dauerhaft = kein Merge.

## 6. Mehrspieler
- `node tests/multiplayer-smoke.cjs` und `node tests/multiplayer-features.cjs`: Host und Gast sehen dasselbe.
- Gast-Werte zählen: Zeile „Pruefung 01: host 2, guest A 3, guest B 1 kills“ muss im Protokoll stehen.
- Neue sichtbare Funktion ohne eigenen Host/Gast-Schritt = kein Merge.

## 7. Volle Prüfung und Live-Stand
- Einmal `bash tests/full-check.sh`. Nur „FAIL … auch allein“ ist ein echter Fehler; „WARN“ im Ergebnis nennen.
- Nach dem Push: `curl -s https://kaelza1337.github.io/zombie-moabit/sw.js | head -1` mit `head -1 sw.js` vergleichen (gleicher Cache-Name).
  Ist die Seite nicht erreichbar, „Live-Cache nicht geprüft“ melden.
- Ergebnis von „pages build and deployment“ und der CI für diesen Commit nennen: `gh api repos/KaelZa1337/zombie-moabit/actions/runs`. Läuft sie noch, das so sagen.

## Ergebnis
Höchstens 10 Zeilen: je Punkt 1–7 eine Zeile mit `ok`, `Fehler: <Grund>` oder `nicht geprüft: <Grund>` und dem Messwert, dann „Merge ja/nein“.
