# Prüfung 01 – ganzes Spiel auf Bugs, Glitches und Spiellogik (24.12.2026)

Schwere: **A** Absturz/Datenverlust/nicht weiterspielbar · **B** stört beim Spielen · **C** Optik/Text.
Nachstellbar: **ja (Skript)** = im Browser am alten Stand nachgestellt, am neuen Stand weg · **ja (Test)** = durch neuen automatischen Test belegt · **Code** = nur aus dem Quelltext belegt.

## Quellen und Durchläufe
- Code-Durchsicht in fünf Bereichen (Mehrspieler, Nacht/Aufträge/Bauen, Wirtschaft/Speichern, Kampf/Beute, Menüs/HUD/Speicher).
- Nachstell-Skripte im Browser, jeweils alter Stand gegen neuen Stand (Solo und Host + 2 Gäste).
- Zeitraffer: 6 Durchläufe mit je 5 Tagen/Nächten (Bauen, Tod und Aufwachen in Nacht 2, verlorene Nacht 4, Speichern/Laden nach Nacht 3): PC Normal neu, Handy Leicht neu, Handy Schwer neu, PC Schwer alter Stand, Handy Normal alter Stand, PC Leicht alter Stand. Ergebnis: keine Konsolenfehler, keine negativen Werte, Welle zählt richtig, Mauer morgens repariert, keine Wellen-Zombies am Tag.
- Speichern/Laden: gleicher Zustand. Einziger Unterschied ist gewollt: Beute, die noch am Boden lag, wird beim Laden ins Inventar gelegt (zählt wie Aufheben).
- Mehrspieler: Host (PC) + Gast (Handy hochkant) + zweiter Gast in tests/multiplayer-features.cjs, dazu ein eigener Lauf Host + 2 Gäste für Punkt 0.
- Festhängen/Wände: 90 Zombies (5 Arten) an zufälligen Stellen 50 s im Zeitraffer auf den Spieler angesetzt, dazu Wachen und Rex in der Base. Ergebnis: niemand steht in einer Wand; scheinbar stehende Zombies waren Spucker auf Schussabstand oder dösende/abgehängte Streuner (gewollt).
- Volle Prüfung (Block 1 und 2 zusammen, Stand 5c31c36): Browser-Suite 57/57, Mehrspieler-Smoke und Mehrspieler-Funktionstest im ersten Durchlauf grün. Vorher fiel der Mehrspieler-Funktionstest mehrfach an wechselnden Stellen aus; Ursachen waren ein echter Fehler (M13, behoben) und drei Schwächen des Tests selbst (Streuner und Auto-Angriff zählten im Kill-Schritt mit, das Tagesbonus-Fenster deckte den Stick ab, die Alarmzeile wurde zu kurz gemessen). Die Prüfbedingungen sind unverändert.
- Live: main = develop/live-stabilisierung `5c31c36`, Cache `zombie-moabit-30-109`.

## Punkt 0 – Auswertung nach der Nacht im Mehrspieler
| Fehler | Schwere | Nachstellbar | Status |
|---|---|---|---|
| Morgenbericht ohne Summe, eigene Zeile nicht erkennbar, Kills von Wachen/Geschützen/Rex beim Host mitgezählt (Host 2 + Wache 1 = „3“) | B | ja (Skript, Bilder) | behoben: Liste je Spieler, eigene Zeile „(du)“, Summe „Gruppe“, eigene Zeile „Base“ |
| Gleicher Name („Spieler“) = ein Eintrag; dritter Spieler mit gleichem Namen flog aus der Lobby | B | ja (Skript) | behoben: Zählung je Gerät, gleicher Name auf anderem Gerät bleibt eigener Spieler |
| Zähler überlebte Beitritt mitten in der Nacht, Verbindungsverlust und Host-Wechsel nicht | B | ja (Test) | behoben: Host führt die Liste, Gast bringt sie beim Wiederverbinden/Host-Wechsel mit |
| Kill-Serie, Tagesauftrag „Kills“ und Statistik des Hosts zählten Base-Kills mit | C | ja (Test) | behoben (nur Mehrspieler; Solo unverändert) |
| Bericht konnte doppelt verschickt werden | C | Code | behoben |
| Nachzügler, den der Host per Nachfrage hereinlässt, wurde nicht je Gerät gezählt | C | ja (Test) | behoben |
| Auszeichnungen mit langen Namen überlappten, Bericht mit 8 Spielern war auf kleinen Handys abgeschnitten | C | ja (Skript, Bilder) | behoben |

Bilder: docs/bilder/pruefung-01/ (vorher/nachher, Handy hochkant und PC, dazu 8 Spieler).

## Behoben
| Nr. | Fehler | Schwere | Nachstellbar | Status |
|---|---|---|---|---|
| M1 | Gast ohne Verbindung spielte die Nacht allein zu Ende und schob dem Host danach Welle +1 und doppelte Erträge unter | A | ja (Skript, Test) | behoben |
| W2 | Host-Übernahme konnte einen eigenen alten Spielstand gleicher Kennung überschreiben | A | Code | behoben: Sicherung vor dem ersten Schreiben |
| – | Unlesbarer Spielstand wurde beim Laden ersatzlos durch einen neuen ersetzt | A | ja (Test) | behoben: Rohdaten bleiben erhalten |
| – | Ein einzelner Fehler in einem Bild fror das ganze Spiel ein | A | Code | behoben: nächstes Bild wird zuerst angefordert |
| Q1 | Spieler am Boden/tot: Baustellen, Bewohner, Lager, Uhr standen still | B | ja (Skript) | behoben |
| N1 | Zombies mit 0 Leben liefen im Stacheldraht/Graben weiter | B | ja (Skript) | behoben |
| M3 | Gast am Boden galt beim Host als lebendig (Zombies griffen weiter an) | B | ja (Test) | behoben |
| M4 | Gast verpasste das Nachtende ohne Abrechnung, wenn die Meldung verloren ging | B | Code | behoben |
| M5 | Tagesauftrag „Bauen“/Erfolg Baumeister zählte nur beim Host | B | ja (Test) | behoben: zählt beim Besteller |
| M6/K4 | Gast bekam bei jedem Rückentreffer „Lautlos!“ | B | Code | behoben |
| M8 | Host-Wechsel: gefallene Mauer war sofort wieder voll | C | Code | behoben |
| M11 | Bewohner-Auftrag: Abgaben zweier Spieler gingen teils verloren | C | ja (Test) | behoben |
| M12 | Geschenk ohne Verbindung war weg | C | Code | behoben |
| Q2 | Bewohner-Auftrag „Bring N“ unerfüllbar (Rucksack wird in der Base geleert) und blockierte weitere Aufträge | B | ja (Skript) | behoben: Abladen am Lager zählt |
| Q4 | Mehrere Geschütze gleichzeitig zum Preis des ersten und über dem Limit | B | ja (Skript) | behoben |
| Q5 | Wache rekrutieren kostete, ohne dass eine Wache kam | B | ja (Skript) | behoben |
| Q6 | Begleiter der Viertel-Bosse kamen bei jedem Annähern neu dazu | B | ja (Skript) | behoben |
| Q7 | Doppelgebäude (Unterkünfte/Kaserne, Markt/Waffenkammer) doppelt bestell- und bezahlbar | B | ja (Skript) | behoben |
| Q8 | Base-Alarm lief doppelt so schnell | C | Code | behoben |
| Q9 | „Welle jetzt starten“ in der Ruhephase war ein toter Knopf | C | Code | behoben: Hinweis |
| Q10 | Falsche Texte im Endlos-Modus („Noch 2 Leben“, „Welle 25“) | C | Code | behoben |
| Q11 | Zähler-Lücken (Fund nach Neuladen, Schenken) | C | Code | behoben |
| W3 | Neue Fallen nordwestlich der Base sprangen in die Base | B | ja (Skript) | behoben |
| W6 | Händlerin/Waffenmeister zahlten tagsüber doppelt | B | ja (Skript) | behoben |
| W9 | Ruhm-Belohnung „Wasser“ ging ins Leere | C | Code | behoben (Text) |
| W10 | Werkzeug-Knöpfe im Inventar zeigten falschen Preis, Klick ohne Geld tat nichts | C | Code | behoben |
| K1 | Zombies bissen durch Hauswände | B | ja (Skript) | behoben |
| K2 | Sichtlinie ging durch dünne Wände (Zombies, Spucker, Plünderer, Rex) | B | ja (Skript) | behoben |
| K3 | „Schwächere Teile zerlegen“ warf starke Schusswaffen ohne Munition weg | B | ja (Skript) | behoben |
| K5 | Brenner zündete nur den Host an, auch durch Schild/Ausweichen; Brand lief nach dem Aufwachen weiter | B | ja (Test) | behoben |
| K6 | Plünderer-Kugeln flogen durch dünne Wände | B | Code | behoben (Raketen offen) |
| K7 | Krit des Spielers galt auch für Fallen, Wachen und Rex | C | ja (Skript) | behoben |
| K9 | Doppelte Kill-Belohnung möglich | C | Code | behoben |
| K10 | „Wache ist jetzt Stufe N“ eine zu hoch | C | ja (Skript) | behoben |
| K11 | Geschütz-Anzeige zeigte weniger Schaden als echt | C | Code | behoben |
| U1 | Pause-Banner reagierte nicht auf Tippen | B | ja (Skript) | behoben |
| U2 | Tasten blieben nach Fensterwechsel gedrückt (Figur lief weiter) | B | ja (Skript) | behoben |
| U3 | Tastenbelegung blieb nach Schließen des Menüs scharf | B | ja (Skript) | behoben |
| U4 | Taste M öffnete die zuletzt besuchte Station statt des Menüs | B | ja (Skript) | behoben |
| U6 | Tod auf dem Dachweg machte das Aufwachen in der Base rückgängig | C | ja (Skript) | behoben |
| U9 | Neues Spiel ließ Daten des verdrängten Stands liegen | C | Code | behoben |
| U8 | Bodentextur der Base wurde bei jedem Umbau neu angelegt und nie freigegeben (Speicher wuchs) | B | ja (Skript: Texturen 53→63 nach 12 Umbauten, jetzt gleichbleibend) | behoben |
| M9 | Meldungen, die ein Gast auslöst (Funkteil gefunden, Funkmast steht), sah nur dieser Gast; die Blutmond-Warnung sah nur der Host | C | ja (Test) | behoben (Block 2) |
| K12 | Zwei Funde in derselben Millisekunde konnten dieselbe Kennung bekommen, der zweite ging verloren | C | ja (Test) | behoben (Block 2) |
| – | Wiederholte Welle nach verlorener Nacht: Gast konnte das alte Nachtende noch einmal abrechnen | C | Code | behoben (Block 2) |
| M13 | Besucher (Shemmo, Herr S. …) fragt einen Gast; läuft der Gast weg oder ist die Wartezeit um, blieb die Nachfrage beim Gast offen – am Handy über dem Stick; war der Besucher schon verschwunden, schloss kein Knopf sie mehr | B | ja (Skript, alter Stand: bleibt offen; neu: geht zu) | behoben (Block 2) |

## Offen
| Nr. | Fehler | Schwere | Nachstellbar | Status |
|---|---|---|---|---|
| M2 | Gast-Änderungen können bei längerem Host-Aussetzer verloren gehen (20-s-Fenster) | B | Code | behoben (30-119, Fehler 04): gepuffert bis zur Bestätigung, auch über 60 s und Host-Wechsel; Test tests/multiplayer-outage.cjs |
| K6b | Raketen fliegen durch dünne Wände | C | Code | behoben (30-119) |
| K8 | Lautlos-Kill aus dem Ducken wirkt nie | C | Code | offen (Absicht unklar) |
| W8 | Lagergrenze gilt auf einigen Wegen nicht (Händler, Zerlegen, Tagesbonus) | C | Code | offen, siehe Entscheidungen |
| H1 | HUD: Trefferbogen berührt bei 1280×720 die Infektionszeile um 2 px (nur CI gesehen) | C | nein | behoben (30-119) |
| CI | CI rot durch langsame Rechner (ragdoll PC, Welt/Sound 02 PC, Mehrspieler an wechselnden Stellen); lokal grün | – | – | Wartegrenzen angehoben, wird beobachtet |

## Entscheidungen (Projektinhaber, 24.12.2026) → Paket „Entscheidungen 01“
| Nr. | Frage | Entscheidung |
|---|---|---|
| 1 | Erfahrung für Base-Kills (Wachen, Geschütze, Rex) im Mehrspieler nur beim Host | an alle Spieler gleich verteilen |
| 2 | Solo: Base-Kills zählen als eigene Kills | so lassen |
| 3 | Beitritt mitten in der Nacht: volle Wellenbelohnung | so lassen |
| 4 | Neuladen: Welle startet neu / am Boden kein Rucksackverlust / heilt voll | Welle läuft weiter, Leben bleibt gespeichert; Rucksack-Schlupfloch bleibt |
| 5 | Autoalarm beim Ausschlachten ohne Wirkung | aus lassen, toten Code entfernen |
| 6 | Lagergrenze gilt nicht bei Händler, Zerlegen, Tagesbonus, Viertel-Bonus | Kauf und Zerlegen bei vollem Lager vorher ablehnen (Warnung); Boni dürfen drüber |
| 7 | Solo-Pause nur im großen Menü | Solo: bei jedem offenen Menü pausieren |
| 8 | Sieg-Bildschirm / Neues Spiel+ nur einmal erreichbar | jederzeit wieder erreichbar |
| 9 | Verlorene Nacht wiederholt Welle und Blutmond | Welle wiederholen, aber als normale Nacht |
| 10 | Zombies laufen in der Base durch Gebäude; Explosionen durch Wände; Raketen ohne Eigenschaden | Gebäude blockieren Zombies; Rest bleibt |
| 11 | Geschütze/Fallen ohne Baumeister-Rabatt; Polizist −40 % auch gegen Kugeln; Magazin weg beim Zerlegen | Rabatt auch für Geschütze/Fallen; Magazin kommt zurück; Polizist bleibt |
| 12 | Alter Host behält nach Host-Wechsel den alten Stand | beim Wiederbeitritt neuen Stand übernehmen, alten als Sicherung behalten |

Stand: alle zwölf umgesetzt im Paket „Entscheidungen 01“ (Cache zombie-moabit-30-110). Zu 7: Pause gilt für Menüs, die der Spieler selbst öffnet; Einblendungen, die von selbst kommen (Besucher-Nachfrage, Tagesbonus), halten das Spiel nicht an. Bilder: `docs/bilder/entscheidungen-01/`.

Reihenfolge danach: Einstieg & Erklärung neu.

## Nicht prüfbar
Echte Handys: Wärme, Akku, echte Touch-Gesten (einhändig/zweihändig nur simuliert), Ton auf Gerätelautsprechern, echtes Mobilfunknetz (Verbindungsabbrüche nur simuliert), Speicherwachstum über Stunden.
