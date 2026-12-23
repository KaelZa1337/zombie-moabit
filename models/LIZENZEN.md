# Lizenzen der 3D-Modelle (Beta)

Alle Ausgangsmodelle: **Quaternius** (https://quaternius.com), Lizenz **CC0 1.0** (gemeinfrei, https://creativecommons.org/publicdomain/zero/1.0/). Namensnennung ist nicht nötig, wir nennen trotzdem.

Bezug: Archive `quaternius-quaternius-modular-men.zip`, `…-modular-women.zip` und `…-animated-animals.zip` aus dem öffentlichen GitHub-Spiegel
https://github.com/Noisemaker111/jgengine/releases/tag/packs (geladen am 23.12.2026). Jedes Archiv enthält eine `LICENSE.txt` mit der Lizenz **je Modell**, wie auf Poly Pizza angegeben. Aus dem Frauen-Paket wurde nur das unten genannte Modell verwendet; die dort als CC-BY gelisteten Modelle (Sci Fi Character, Witch, Worker, Suit, Soldier) sind **nicht** enthalten.

| Datei | Original (Autor Quaternius) | Quelle (dort: CC0) |
|---|---|---|
| `mann.bin` | Casual Character (Körper, Kopf), Worker (Beine, Stiefel) | https://poly.pizza/m/kZ3DmIoGip · https://poly.pizza/m/Yg2bQZO6Hj |
| `mann2.bin` | Hoodie Character (Körper, Kopf), Casual Character (Beine, Schuhe) | https://poly.pizza/m/gKLBoRsyKe · https://poly.pizza/m/kZ3DmIoGip |
| `frau.bin` | Animated Woman | https://poly.pizza/m/qJ2gsTUBHL |
| `zwalk.bin` | Casual Character (Körper, Kopf), Punk (Beine, Schuhe) | https://poly.pizza/m/kZ3DmIoGip · https://poly.pizza/m/BTALZymknF |
| `zrun.bin` | Beach Character | https://poly.pizza/m/DojKLcO34E |
| `zbrute.bin` | Farmer (Körper, Beine, Schuhe), Casual Character (Kopf) | https://poly.pizza/m/7pn3R6hPvE · https://poly.pizza/m/kZ3DmIoGip |
| `rex.bin` | Husky (Körper), Wolf (Rute) | https://poly.pizza/m/wcWiuEqwzq · https://poly.pizza/m/P1gU3Qkr9r |
| `weste.bin` | SWAT (Schutzweste) | https://poly.pizza/m/Btfn3G5Xv4 |

Pakete: Ultimate Modular Men (https://poly.pizza/bundle/Ultimate-Modular-Men-Pack-ZiH8muWqwQ), Ultimate Modular Women (https://poly.pizza/bundle/Ultimate-Modular-Women-Pack-aCBDXDdTNN), Animated Animal Pack (https://poly.pizza/bundle/Animated-Animal-Pack-ILAPXeUYiS).

## Änderungen
- Proportionen und Skelett auf das Gelenkgerüst des Spiels umgerechnet; Original-Animationen entfernt, die Posen kommen aus dem Spiel.
- Dreiecke reduziert (meshoptimizer), Materialien durch 8 Farbgruppen je Eckpunkt ersetzt, eigenes kleines Binärformat (`RIG3`).
- Zombies: Haarreste, offener Mund mit Zähnen, freiliegende Rippen, Blutflecken, ausgefranste Kleidung, Bauch beim Brute (eigene Ergänzungen).
- Rex: Schäferhund-Färbung, abgesenkte Rute.
- `rig.js` ist eigener Code des Projekts.
