#!/usr/bin/env bash
# Volle Prüfung vor dem Merge auf main: Schnellchecks, dann Browser-Suite und
# beide Mehrspieler-Tests parallel (je nach Speicher in zwei oder drei Spuren, Browser-Suite dabei in zwei Hälften). Jeder Mehrspieler-Test startet seinen
# eigenen MQTT-Broker auf einem freien Port; alle teilen den HTTP-Server 8765.
# Aufruf: bash tests/full-check.sh   (Logs in ${FULL_CHECK_LOGS:-/tmp/zombie-full-check}/)
set -u
cd "$(dirname "$0")/.."
OUT=${FULL_CHECK_LOGS:-/tmp/zombie-full-check}; rm -rf "$OUT"; mkdir -p "$OUT"
t0=$(date +%s)
ZP=${ZPORT:-8765}; export ZPORT=$ZP
node --check sw.js || exit 1
node --test tests/live.test.cjs > "$OUT/live.log" 2>&1 || { tail -30 "$OUT/live.log"; echo "FAIL live.test"; exit 1; }
started=0
if ! curl -sf http://127.0.0.1:$ZP/ >/dev/null 2>&1; then
  python3 -m http.server $ZP --bind 127.0.0.1 > "$OUT/http.log" 2>&1 & srv=$!; started=1
  for i in $(seq 1 30); do curl -sf http://127.0.0.1:$ZP/ >/dev/null && break; sleep 1; done
fi
AWKI=; awk -W version 2>&1 | grep -q mawk && AWKI='-W interactive' # mawk hielte die Logs sonst bis zum Ende zurück
run(){ local n=$1; shift; local s=$(date +%s); { "$@" 2>&1; echo "rc=$?" >&2; } 2>"$OUT/$n.rcraw" | awk $AWKI -v s="$s" '{printf "[%4ds] %s\n", systime()-s, $0; fflush()}' > "$OUT/$n.log"; local rc=$(grep -o '[0-9]*$' "$OUT/$n.rcraw" | tail -1); echo "$rc $(( $(date +%s)-s ))" > "$OUT/$n.rc"; }
# Jede Chromium-Seite mit Software-WebGL braucht ~1 GB. Bei wenig Speicher zwei
# Spuren (Browser-Suite, dann Smoke | Feature-Test), sonst alle drei gleichzeitig.
memgb=$(( $(awk '/MemAvailable/{print $2}' /proc/meminfo) / 1048576 ))
cg=$(cat /sys/fs/cgroup/memory.max 2>/dev/null); [[ "$cg" =~ ^[0-9]+$ ]] && (( cg/1073741824 < memgb )) && memgb=$(( cg/1073741824 ))
if (( memgb >= 12 )); then
  # Browser-Suite in zwei unabhängigen Hälften (jeder Test startet eigene Browser-Kontexte), der kurze Smoke-Test nach der ersten Hälfte.
  echo "Speicher ${memgb} GB: drei Spuren"
  ( run mp-smoke node tests/multiplayer-smoke.cjs; run mp-outage node tests/multiplayer-outage.cjs; run browser1 npx playwright test tests/browser.spec.cjs --workers=1 --timeout=180000 --fully-parallel --shard=1/2 --output="$OUT/pw1" ) & j1=$!
  run browser2 npx playwright test tests/browser.spec.cjs --workers=1 --timeout=180000 --fully-parallel --shard=2/2 --output="$OUT/pw2" & j2=$!
  run mp-features node tests/multiplayer-features.cjs & j3=$!
  B="browser1 browser2"
else
  echo "Speicher ${memgb} GB: zwei Spuren"
  ( run browser npx playwright test tests/browser.spec.cjs --workers=1 --timeout=180000; run mp-smoke node tests/multiplayer-smoke.cjs; run mp-outage node tests/multiplayer-outage.cjs ) & j1=$!
  run mp-features node tests/multiplayer-features.cjs & j3=$!
fi
# Nur auf die Testspuren warten – ein vom Skript gestarteter HTTP-Server läuft weiter, bis er unten beendet wird.
wait $j1 ${j2:-} $j3
# Acht Spieler in einem Raum: allein, weil acht Spielseiten den ganzen Rechner brauchen
if (( memgb >= 12 )); then run mp-8 node tests/multiplayer-8.cjs; M8=mp-8; fi
fail=0
# Eine leere Hälfte wäre „grün“, ohne etwas geprüft zu haben
for n in ${B:-browser}; do grep -q ' passed' "$OUT/$n.log" || { echo "WARN $n hat keinen Test ausgeführt"; echo "1 0" > "$OUT/$n.rc"; }; done
# Parallel laufen die Browser auf kleinen Rechnern (2 Kerne) am Limit. Ein Fehlschlag wird deshalb einmal allein wiederholt;
# beide Ergebnisse stehen im Bericht, damit echte Fehler sichtbar bleiben.
for n in ${B:-browser} mp-smoke mp-outage mp-features ${M8:-}; do
  read rc sec < "$OUT/$n.rc"
  if [ "$rc" = 0 ]; then echo "OK   $n (${sec}s)"; continue; fi
  echo "WARN $n parallel fehlgeschlagen (${sec}s) – wiederhole allein. Log: $OUT/$n.log"; tail -8 "$OUT/$n.log"
  mv "$OUT/$n.log" "$OUT/$n.parallel.log"
  # Browser-Suite: nur die fehlgeschlagenen Tests noch einmal (Liste steht am Ende des Protokolls), nicht die ganze Hälfte
  case $n in browser*) lines=$(sed -n 's/.*tests\/browser\.spec\.cjs:\([0-9]*\):.*›.*/\1/p' <(sed -n '/ [0-9]* failed/,$p' "$OUT/$n.parallel.log") | sort -un | sed 's/^/tests\/browser.spec.cjs:/'); run $n npx playwright test ${lines:-tests/browser.spec.cjs} --workers=1 --timeout=180000 --output="$OUT/pw1";; mp-smoke) run $n node tests/multiplayer-smoke.cjs;; mp-outage) run $n node tests/multiplayer-outage.cjs;; mp-8) run $n node tests/multiplayer-8.cjs;; mp-features) run $n node tests/multiplayer-features.cjs;; esac
  read rc sec < "$OUT/$n.rc"
  if [ "$rc" = 0 ]; then echo "OK   $n allein (${sec}s) – parallel war es zu eng"; else echo "FAIL $n auch allein (${sec}s) – Log: $OUT/$n.log"; tail -25 "$OUT/$n.log"; fail=1; fi
done
[ $started = 1 ] && kill $srv 2>/dev/null
echo "Gesamt: $(( $(date +%s)-t0 ))s"
exit $fail
