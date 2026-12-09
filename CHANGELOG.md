# Entwicklungschronik
Geprüfte Änderungen gehen seit 07.12.2026 automatisch live (main). Auswahl aus bisherigen Projektarbeiten; Git-Historie ist maßgeblich.
## Welt und Begleiter
- 09.12.2026 · Handy 01 / Partikel 02: Weniger Hitze auf dem Handy – auf Niedrig gröbere Büsche und Knospen, etwas kürzere Sichtweite, schlankere Mauerrohre; gemessen (Pixel-7-Simulation, Niedrig, Sparmodus 30 FPS) 627 000 → 355 000–404 000 Dreiecke je Bild, Speicher über 2 Min. Nachtkampf stabil (~212 MB). Staub, Spritzer und Funken sind weiche runde Wölkchen statt Vierecke; Blut- und Schleimpfützen unregelmäßige weiche Flecken mit Tropfen. Mehrspieler-Schritt 3aj.
- 09.12.2026 · Hund 06: Rex hebt herumliegende Rohstoffe auf, die du nicht selbst einsammelst (zu weit weg oder Rucksack voll), und bringt sie wie seine Funde zur Base; gibt Erfahrung. Hinknien 02: Im Stand geht die Figur beim Ducken auf ein Knie (rechtes Knie am Boden, linker Fuß vorn). Fahrrad 02: Barıs’ Fahrrad (und das der Radler-Zombies) ist kürzer und kleiner. Mehrspieler-Schritt 3ah.
- 09.12.2026 · Base 03: Die Base wirkt wie eine bewohnte Siedlung – Lounge unter einer Plane mit Sofas, Sessel, Teppich, Stehlampe und Feuertonne; Esstisch mit Bänken und Laternen; Hochbeete mit Gemüse; Wäscheleine; Lichterketten rund um den Platz und unter den Planen, die nachts warm leuchten. Zelte, sinnlose Fässer, Blut und Leichensäcke innerhalb der Mauern entfernt.
- 09.12.2026 · Stadt 03: Schornsteine, Antennen, Satellitenschüsseln und Luken auf den Dächern; Vorhänge wehen aus kaputten Fenstern; Graffiti und Plakate (u. a. „MOABIT“, „#FreeS“, „Vermisst: Rex“); Müllsäcke, umgekippte Tonnen, Papier und Einkaufswagen auf den Gehwegen; flackernde Leuchtreklamen; Kerzenlicht in einzelnen Fenstern; Glühwürmchen im Park; Regenringe und Spritzer beim Laufen; Fußspuren im Schnee (auch von Mitspielern). Figuren blinzeln, erschrecken bei nahen Zombies und verziehen bei Treffern das Gesicht.
- 09.12.2026 · Häuser 02: echte Proportionen – Stockwerke etwa 1,6× so hoch wie eine Figur, hohes Erdgeschoss mit Läden, Fenster, Gesimse und Balkone passend skaliert; Stadthäuser 3–4 Etagen über dem Erdgeschoss, Wohnhäuser 2–4, Wahrzeichen 2 hohe Etagen. Begehbare Türen 24×42 sitzen im Erdgeschoss statt in den ersten Stock zu schneiden; Ladenschilder und Markisen über den Schaufenstern.
- 09.12.2026 · Messer 03: Kampfstellung mit Messerhand vor der Hüfte und linker Faust als Deckung (keine offene Handfläche mehr nach vorn); Stich jetzt gerade nach vorn zur Körpermitte statt von außen nach innen, rechte Schulter dreht mit, Gegenarm zieht zur Brust; entspannt hängen beide Arme locker; Klinge hochkant. Mehrspieler-Smoke wartet robuster auf das Ende der Lagebesprechung.
- 09.12.2026 · Brand 01: Tagsüber ab Welle 2 brennt alle 6–9 Minuten ein Stadthaus in der Nähe (2:20 Min.) mit Flammen an Dach und Fenstern, Rauch und Markierung auf Minikarte/Karte. Wer im Haus oder an der Wand steht, brennt; Zombies darin verbrennen. Danach liegt eine Kiste im Brandschutt. Host steuert, Gäste sehen und spüren es gleich. Mehrspieler-Schritt 3ag.
- 09.12.2026 · Hund 05: Rex levelt von 1 bis 10 durch Bisse und Funde – stärkerer Biss, schnellere Angriffe, etwas mehr Reichweite und +1 Rucksackplatz pro Level. Entwicklung bei Level 6 (größer, rotes Halstuch, Schutzpolster) und Level 10 (noch größer, Goldhalsband, Weste mit Goldrand, Orden). Level im Hundefenster und in der Hundeleiste; Mitspieler sehen die Entwicklung.
## Stabilität
- Hund 06: holt auch Rohstoffe, die der Spieler frei sieht (bei verdecktem Weg erst zum Spieler), und ein Zombie in Spielernähe unterbricht das Aufsammeln (Kampf geht vor).
- Mehrspieler-Smoke: Gast-Ausstieg schließt vorher Story/„Dein Team“, löst „Beenden“ ab dem zweiten Versuch direkt im DOM aus und protokolliert, was den Knopf verdeckt (CI-Lauf 48410667887: Knopf auf dem CI-Rechner nicht anklickbar).
- Mehrspieler-Test: Packen wird nach dem echten Zugriff für die Sichtprüfung gehalten; Hundeschritt legt das Holz genau an die geprüfte, frei erreichbare Stelle (dropRes schleuderte es teils hinter Hindernisse).
- Mehrspieler-Smoke: Neuladen nach „Beenden“ wird über eine Fenstermarkierung erkannt statt über das teils stark verspätete domcontentloaded-Ereignis (roter CI-Lauf 48332788231).
- Hund 06: Hund holt nur Rohstoffe mit freiem Weg und überspringt ein Ziel, das er in 6 s nicht erreicht (lief vorher endlos gegen Hindernisse); Testschritt legt das Holz außerhalb des Spieler-Magneten ab.
- Mehrspieler-Smoke: „Los geht’s“ der Lagebesprechung wird bei laufend neu aufgebautem Overlay direkt ausgelöst (behebt roten CI-Lauf).
- Mehrspieler-Smoke: Beenden des Gasts robust (Menü erneut öffnen, Dialog sicher bestätigen), behebt den roten CI-Lauf.
- 09.12.2026 · Mehrspieler-Smoke-Test: Das Story-Fenster konnte kurz nach Spielstart aufgehen und „Los geht’s“ verdecken, oder die Besprechung endete schon von selbst. Der Schritt klickt die Story weg, sobald sie erscheint, und erkennt eine beendete Besprechung am laufenden Teamauftrag.
- 09.12.2026 · Mehrspieler-Test 3z (Nebel) lief gelegentlich in eine Zeitüberschreitung: Der Nebelwert wird in der Spielschleife übernommen, die im Hintergrund-Tab gedrosselt läuft. Der Schritt holt jetzt erst den Host, dann den Gast nach vorn.
- 09.12.2026 · Mehrspieler-Test 3b (Kreischer) hing von der Uhrzeit ab: Der Nebel wechselt alle 3,5 Minuten nach der Uhr und verkürzte die Sichtweite. Der Schritt legt jetzt das Wetter auf klar fest.
- 09.12.2026 · Mehrspieler-Test 3l lief im CI gelegentlich in eine Zeitüberschreitung: Die Gast-Seite war im Hintergrund und lief gedrosselt. Der Schritt holt den Gast jetzt nach vorn.
- 09.12.2026 · Spielstand nach dem Schließen eines anderen Tabs sofort spielbar: Die Tab-Sperre wartet bis zu 2 s auf die Freigabe statt sofort „belegt“ zu melden (Solo und Mehrspieler-Host). Behebt die roten CI-Läufe in „only one tab“ und im Mehrspieler-Smoke. Neue volle Prüfung `bash tests/full-check.sh` (Browser-Suite und Mehrspieler-Tests parallel).
## Mehrspieler
- 07.12.2026 · Schüsse anderer Spieler als Leuchtspur mit Einschlag sichtbar (kosmetisch, ohne Schaden).
- 07.12.2026 · Zombie-Zuschlag, Trefferreaktion, "!"/"?", Nachladen und Kill-Kreuz auch für Gäste bzw. andere Spieler. Neuer automatischer Host/Gast-Test und CI-Job `multiplayer`.
## Stabilität
- 08.12.2026 · Menü und Lobby ohne Grafikkarte: Der 3D-Hintergrund wird nur jedes 4. Bild gezeichnet, damit Seite und weitere Tabs nicht hängen (behebt wiederkehrende CI-Zeitüberschreitung beim dritten Tab).
- 07.12.2026 · Spielstart hängt nicht mehr an Google Fonts: Die Schrift lädt nicht mehr blockierend. Antwortete der Schriftserver nicht, startete das Spiel bisher gar nicht. Ursache der gelegentlich fehlgeschlagenen Mehrspieler-CI-Läufe. Neuer Browser-Test.

## Oberfläche
- Packen 01 (P2, Auswahl Projektinhaber): Walker und Polizisten packen beim Zuschlagen mit 30 % zu (je Spieler höchstens alle 7 s); gepackt läuft man mit 40 % Tempo bis zu 1,5 s; jeder Treffer am Zombie oder Abstand befreit. Greifhaltung und Zappeln sehen alle Mitspieler; Host-Nachricht grab, Zombie-Flag 512, Positionsfeld gb.
- Griff 03: Schusswaffen mit beiden Fäusten; Pistole beidhändig (Stützhand umschließt die Schusshand), Gewehre mit linker Faust am Handschutz, Ruhehaltung „Low Ready“ statt seitlich hängender Waffe.
- Treffer 02: Nahkampftreffer mit kurzem Hitstop, Rückstoß für Zombies (Boss/Brute nur leicht) und Funken bzw. Splittern je nach Waffe; Rückstoß von Gast-Treffern kommt beim Host an.
- Griff 02: Pistole und Gewehr werden mit geschlossener Faust am Griff gehalten, Faust entlang des Griffs ausgerichtet.
- Mauer 03: Unter Zwei-Dritteln bzw. einem Drittel brechen sichtbar Bretter/Elemente heraus (Stümpfe, umgefallene Bretter), Ziegel- und Betonmauern bekommen große Löcher und Trümmer.
- Tee 02: Becher in der Faust wird an den Mund geführt und gekippt, Kopf geht beim Trinken zurück, Dampf steigt auf; Waffe wird solange weggesteckt.
- Hund 04: Tippen auf die Hundeleiste öffnet „Dein Hund": Name und sechs Fellfarben; Farbe und Name sehen auch Mitspieler (Name über deren Hund).
- 09.12.2026 · Spielstand-Auswahl aufgeräumt (Wunsch Projektinhaber): Statt bis zu fünf großer „Sicherung wiederherstellen“-Knöpfe erscheinen nur die zwei neuesten Sicherungen als kleine Knöpfe nebeneinander. Die übrigen Sicherungen bleiben gespeichert. Kein seitliches Verrutschen mehr auf dem Handy.
- 09.12.2026 · Animationen 05 (Wunsch Projektinhaber): Die Hand umschließt jetzt Waffe und Messer mit geschlossener Faust (Griff quer durch die Hand statt entlang der Finger). Neuer Messerstich mit Ausholen, Ausfallschritt und Gegenarm, die Klinge zeigt nach vorn. Beim Holzfällen geht die Figur im Schlag in die Knie. Beim Plündern, Ernten und Pflücken geht sie richtig in die Hocke, beim Wiederbeleben auf ein Knie (vorher kippten die Beine nach hinten). Beim Rennen etwas mehr Vorlage und angewinkelte Arme. Mehrspieler-Schritt 3ae.
- 09.12.2026 · Hund 03: Rex hat drei Gangarten je nach Tempo, die weich ineinander übergehen: Schritt (Viertakt, Kopfnicken), Trab (diagonal) und Galopp (Beine paarweise, Körper schaukelt, Kopf vorgestreckt, Rute nach hinten).
- 09.12.2026 · Mauer 02: Alle Mauerstufen sind höher, Stufe 1 ist jetzt eine mannshohe, stabile Bretterwand statt eines Gartenzauns. Die Tore wachsen mit. Fällt die Mauer nachts, bleiben nur Stümpfe stehen, und Trümmer liegen davor und dahinter. So sieht man klar, dass keine Mauer mehr da ist.
- 09.12.2026 · Teamauftrag-Anzeige dezent direkt unter der Minimap statt oben neben „Welle“ (so breit wie die Karte, leichter zu treffen).
- 09.12.2026 · Startbildschirm neu (Wunsch Projektinhaber): Statt der Dankeszeile erscheinen groß der Spieltitel „ZOMBIE APOKALYPSE · Moabit“ und ein Satz zur Story (Patient 0 beschützen, bis das Gegenmittel fertig ist). Er bleibt etwas länger stehen (5,5 s), Tippen überspringt ihn weiterhin.
- 09.12.2026 · Patient 0 (familienfreundlich, Auftrag des Projektinhabers): Statt der Knolle liegt in der Basis-Mitte Patient 0 in einer Isolierkapsel mit Bett, Infusion und EKG-Monitor. Ist Patient 0 nachts schwer angeschlagen, werden der Monitor und das Warnlicht rot und blinken. Beim Versorgen steigen grüne „+“-Zeichen auf. Weed heißt jetzt Heilkräuter (weiße Blüten), der Joint ist jetzt ein Kräutertee (Tasse mit Dampf, gleiche Wirkung). Den Stoned-Farbeffekt gibt es nicht mehr, die Sprüche sind entschärft. Kapitel 3 heißt „Das Gegenmittel“ mit Gegenmittel-Ampullen statt der Blüte. Werte und Spielstände bleiben unverändert. Mehrspieler-Schritt 3ad.
- 09.12.2026 · Nachtlicht 02: Unter Straßenlaternen ist nachts ein Lichtkegel zu sehen, der mit der Laterne flackert; die Taschenlampe zeigt einen Lichtkegel. Die Taschenlampen der Mitspieler sieht man jetzt auch (Kegel und Lichtfleck am Boden). Bei Nebel und Regen leuchten die Kegel stärker. Mehrspieler-Schritt 3ac.
- 09.12.2026 · Hund 02 (Video des Projektinhabers): Rex klebt nicht mehr an einer Stelle neben dir. Er streift in einem kleinen Umkreis um dich herum, beim Laufen mal links, mal rechts, im Stand schnüffelt er herum. Er beschleunigt und bremst weich und dreht sich nicht mehr ruckartig. Mitspieler sehen das Schnüffeln und weiche Drehungen.
- 09.12.2026 · Bodentexturen 01: Manche Nebenstraßen haben jetzt Kopfsteinpflaster. Auf Straßen und Gehwegen stehen Pfützen, die bei Regen wachsen und danach langsam trocknen; im Winter sind sie gefroren. Bei Regen wird der Boden dunkler und nass. Unter Bäumen und am Bordstein liegt Laub, bunt im Herbst, im Winter keins. Im Mehrspieler sehen alle dasselbe (Mehrspieler-Schritt 3ab).
- 08.12.2026 · Hund 01: Jeder Spieler hat jetzt einen Deutschen Schäferhund mit roten Satteltaschen. Ist sein Rucksack voll, bringt er alles selbst zur Base und kommt danach zurück. Er läuft an deiner Seite, folgt durch Tore und kommt nach, wenn er zurückfällt. Kommt ein Zombie nah an dich heran, beißt er einmal zu und läuft zurück. Unterwegs findet er Rohstoffe (bis 12) und bringt sie in der Base ins Lager. Anzeige „Rex (Hund)“ unter dem Rucksack. Im Mehrspieler sieht jeder alle Hunde.
- 08.12.2026 · Wetter 02: Nebel zieht manchmal auf (nicht bei Regen, öfter im Herbst und Winter). Man sieht weniger weit, Zombies aber auch: Sie entdecken Spieler 35 % später. Hinweis beim Aufziehen. Im Mehrspieler bestimmt der Host, Gäste sehen denselben Nebel.
- 08.12.2026 · Leistung: Farbfilter, Vignette und Schatten laufen nur im Spiel und nur mit Grafikkarte; Menü und Lobby rendern ohne Schatten.
- 08.12.2026 · Animationen 04: Schwer verletzte Spieler (unter 35 % Leben) humpeln – rechtes Bein steif, Körper sackt beim Auftreten ein. Auch andere Spieler sehen das. Mehrspieler-Schritt 3y.
- 08.12.2026 · Grafik 02 (Licht und Material): Figuren, Zombies und – ab mittlerer Qualität – Gebäude werfen echte Sonnenschatten. Farben sind gedämpfter, das Bild hat mehr Kontrast und eine leichte Vignette, Kleidung zeigt Stoffstruktur. Nachts und in Gebäuden keine Sonnenschatten. Auf Handys (Qualität Niedrig) nur Figurenschatten mit kleiner Karte. Neue Einstellung „Schatten“; ohne Grafikkarte automatisch aus. Mehrspieler-Schritt 3x.
- 08.12.2026 · Figuren 01: Spieler, Bewohner und Zombies haben realistischere Proportionen (längere Beine, kleinerer Kopf, zulaufende Arme und Beine, Hände mit Fingern, Kragen und Gürtel, kleinere Augen). Zombies haben fahle Leichenhaut statt Knallgrün, Brutes einen Bauch, Läufer sind dürr.
- 08.12.2026 · Animationen 03: Treffer am Kopf reißen den Kopf zurück, Beintreffer lassen einknicken. Sterbende Zombies sacken in die Knie und fallen vornüber, kippen nach hinten mit hochfliegenden Armen oder zur Seite; Leichen bleiben 9 s liegen. Schwer am Bein getroffene Zombies kriechen langsam weiter. Auch bei Gästen.
- 08.12.2026 · Gebäude-Fix 01: Waffenmeister und Händlerin brachten nicht, was ihre Beschreibung versprach. Jetzt bekommt jeder Spieler tagsüber jede Minute +6 Munition (für seine Fernwaffe) bzw. +$10; der Rabatt bleibt. Die Bewohner-Wache ist jetzt eine echte Wache der Kaserne (belegt einen Platz, schießt sichtbar). Alle Wachen stehen nachts auf der Mauer, schießen nur mit freier Sicht und zuerst auf Zombies an der Mauer, in der Base und bei Spielern.
- 07.12.2026 · Bewohner 02: Bewohner arbeiten sichtbar. Mechaniker mit Schraubenschlüssel und Funken, Gärtner mit Gießkanne, Hausmeister mit Besen, Händler und Chef mit Klemmbrett, Waffenwart mit Putzlappen. Tagsüber steht jede Minute über ihnen, was sie einbringen (z. B. „+3 Metall“). Auch bei Gästen.
- 07.12.2026 · Ausbau 01: Base-Gebäude zeigen ihre Stufe. Stufe 1 vernagelt mit Plane, Stufe 2 Regenrinne und Lampen, Stufe 3 Dachgeländer, Stufe 4 Stahlplatten und Flutlicht, Stufe 5 Flagge, Banner und Solarzellen. Gebäude werden mit jeder Stufe höher, das Schild nennt die Stufe. Auch bei Gästen.
- 07.12.2026 · Beute-Markierung 03: Der Kreis liegt eng um die Beute (Auto, Container, Kiste, vor der Ladentür) und ist Teil der 3D-Szene. Gebäude verdecken ihn daher; Kisten in Innenräumen sieht man nur, wenn man drinnen ist.
- 07.12.2026 · Beute-Markierung 02 (Rückmeldung Projektinhaber: „zu viel“): Nur noch ein ruhiger Bodenkreis mit kräftig gelbem Rand. Pfeil, Beschriftung und Pulsieren entfallen. Höchstens 4 Markierungen, erst ab kürzerer Entfernung.
- 07.12.2026 · Schnellzugriffe 01: Neben dem Menüknopf liegen jetzt „Waffe“ (Nah-/Fernkampf wechseln), „Essen“ (satt und Durst weg) und „Heilen“ (Medizin, mit Anzahl). Die Knöpfe sind abgedunkelt, wenn nichts geht, und leuchten orange bei Hunger, Durst, wenig Leben oder Infektion. Am PC über die Tasten 1–3, die sich umbelegen lassen. Auch im Mehrspieler.
- 07.12.2026 · Beute-Markierung 01: Plünderbare Gebäude, Container, Kisten und Autos im Umkreis bekommen beim Annähern einen pulsierenden goldenen Ring und einen Pfeil; das gerade wählbare Ziel ist heller und trägt seinen Namen. Höchstens sechs Markierungen, geplünderte entfallen. Gilt für Host und Gäste.
- 07.12.2026 · Tagesaufgaben: Abgeholte Aufgaben verschwinden aus der Liste; nach dem Tagesbonus bleibt nur der Hinweis „Alle Tagesaufgaben erledigt“.
- 07.12.2026 · Fehler behoben: Ayston und Baris hingen manchmal am Base-Tor. Sie liefen schräg vor der Mauer dem Zombie-Wegfeld nach, das direkt gegen die Mauer zeigte. Besucher nehmen jetzt bei geschlossener Mauer zuerst das nächste Tor.
- 07.12.2026 · Inventar 01: Ersatzteile lassen sich nach Platz filtern (Waffe, Helm, …) und nach Beste, Seltenheit, Stufe oder Neueste sortieren; jedes Teil zeigt seinen Kampfwert im Vergleich zum angelegten (+/− %). Die Auswahl merkt sich das Gerät, Spielstände bleiben unverändert.
- 07.12.2026 · Fehler behoben: Munition klebte am Fuß der Figur, wenn diese Munitionsart voll war (sie wurde angezogen, aber nicht aufgenommen). Volle Munition bleibt jetzt liegen, eine Kiste am Fuß rutscht zur Seite und wird aufgesammelt, sobald wieder Platz ist. Auch für Gäste geprüft.
- 07.12.2026 · Ereignisanzeige 01: Die Minikarte zeigt Pfeile am Rand für ferne Ereignisse und eine Zeile mit dem dringendsten Ereignis samt Entfernung. Die große Karte zeigt Horde, Luftabwurf, besondere Orte mit Namen und Zustand, die Route der Händler und eine Liste „Jetzt los“. Gilt für Host und Gäste. 36 Funktionstests, 7 Browser-Tests, beide Mehrspieler-Tests lokal grün.

## Welt
- 07.12.2026 · Stadtgebäude 01: 280 große, gut sichtbare Türen in der Stadt. Plünderbare Läden bekommen Doppeltüren mit Vordach in Ladenfarbe, Lampen und Stufe; Wohnhäuser eine Altbau-Haustür zur Straße. Normale Häuser sind etwas höher. Bei Host und Gästen gleich.
- 07.12.2026 · U-Bahn 02: Der Tunnel zwischen Birkenstraße und Turmstraße war neben dem Zug so eng, dass man stecken blieb; jetzt 130 statt 84 px breit, beide Stationen sind durchgehend verbunden. Neue, deutlich größere Eingänge mit Treppe, Geländer, Überdachung, Stationsschild und Säule mit leuchtendem U; Busse, Autos und Müllcontainer stehen nicht mehr auf dem Eingang. Auch für Gäste geprüft.
- 07.12.2026 · Händlerkarawane 01: Händler ziehen zur Base und verkaufen seltene Ausrüstung, auch im Mehrspieler (gemeinsamer Vorrat). 35 Funktionstests, 7 Browser-Tests, beide Mehrspieler-Tests lokal grün.
- 07.12.2026 · Besondere Orte und Plünderer 01: Wahrzeichen mit Beutekisten für seltene Ausrüstung; bewaffnete Plünderer besetzen sie zeitweise und schießen auf Abstand; Befreien bringt Bonus-Beute. Auch im Mehrspieler. 34 Funktionstests, 7 Browser-Tests, beide Mehrspieler-Tests lokal grün.
- 07.12.2026 · Wandernde Horde 01: Tagesereignis mit geschlossener Zombiegruppe auf Straßenroute, Kartenmarker und Beutekiste nach dem Zerschlagen, auch im Mehrspieler. 31 Funktionstests, 6 Browser-Tests, beide Mehrspieler-Tests lokal grün.

## Basis
- 07.12.2026 · Base 02: Alle acht Gebäude stehen schräg in den vier Ecken und schauen mit der Tür zum Platz in der Mitte. Gebäude sind höher (zwei Fensterreihen ab Stufe 3) und haben eine deutlich größere Doppeltür mit Vordach, Laternen und Stufe. Rolltore, Verkaufsstand, Sandsäcke und Wäscheleine stehen nicht mehr vor der Tür (sie waren bisher zudem um 90° verdreht). Kollision, Bauplätze, Baustellen und Hervorhebung folgen der Drehung; die Gemüsebeete suchen sich freie Plätze neben dem Gewächshaus, der Rohstoffstapel liegt im Lager. Gleich bei Host und Gästen.
- 07.12.2026 · Neue Fallen 01: Stromfalle mit Blitzbögen und Lähmung, wiederaufladbare Brandfalle mit Bodenfeuer; Sprengfallen-Explosionen jetzt auch beim Gast sichtbar. 30 Funktionstests, 6 Browser-Tests, beide Mehrspieler-Tests lokal grün.
- 07.12.2026 · Verteidigung 01: Türme nehmen Kreischer, Spucker und Zombies an der Mauer zuerst ins Visier; Ziellinie und Vorrang-Ring zeigen das Ziel, auch beim Gast. 29 Funktionstests, 6 Browser-Tests, beide Mehrspieler-Tests lokal grün.
- 07.12.2026 · Mehrspieler-Fix Verteidigung: Türme, Wachen und Kaserne rechnen Schaden nur noch beim Host; Gäste meldeten bisher ihre lokale Turmsimulation zusätzlich, sodass Verteidigungsschaden je Gast doppelt zählte. Neuer Mehrspieler-Prüfschritt.
- 07.12.2026 · Produktion 01: Bewohner liefern Holz und Metall in eine sichtbare Abholkiste, auch im Mehrspieler. 28 Funktionstests, 6 Browser-Tests, beide Mehrspieler-Tests lokal grün.
- 07.12.2026 · Basis 01: Mauer zeigt Schäden in zwei Stufen, auch bei Gästen. 26 Funktionstests, 6 Browser-Tests, Mehrspieler-Smoke und -Features lokal grün.
## Kampf
- 07.12.2026 · Zielvorschau 01: Ein heller Ring am Boden zeigt schon vor dem Angriff, welchen Zombie die automatische Zielhilfe treffen würde – mit Schusswaffe (nur mit Munition) und im Nahkampf. Besonders am Handy weiß man so, wohin der nächste Schuss geht. Zielregeln unverändert.
- 07.12.2026 · Kampf-Feedback 03: Einschläge je Waffe an Wänden und Zombies. 25 Funktionstests, 6 Browser-Tests, Mehrspieler-Smoke und -Features lokal grün.
- 07.12.2026 · Kampf-Feedback 02: Nahkampftreffer mit Funke, Ring, Kamerastoß und Vibration. 23 Funktionstests und 6 Browser-Tests lokal grün.
- 07.12.2026 · Kampf-Feedback 01: Trefferkreuz (weiß/rot beim Kill) und Nachladebewegung mit Magazinwechsel. 23 Funktionstests und 6 Browser-Tests lokal grün.
## Zombies
- 07.12.2026 · Animationen 02: eigene Gangart je Zombietyp (Runner stürmen vorgebeugt mit pumpenden Armen, Brutes und Boss stampfen mit Staub und der Boss lässt den Boden beben, ein Teil der Walker hinkt, jagende Walker greifen mit beiden Armen). Spieler und Mitspieler wirbeln beim Rennen Staub auf und schauen sich im Stand um. Bei Host und Gästen sichtbar.
- 07.12.2026 · Zombies alarmieren sich gegenseitig; neuer Gegner Kreischer ruft per Schrei Zombies herbei und treibt Wellen an. Auch im Mehrspieler. 27 Funktionstests, 6 Browser-Tests, beide Mehrspieler-Tests lokal grün.
- 07.12.2026 · Zombie-Wahrnehmung 01: "!" beim Bemerken des Spielers, "?" beim Anlocken durch Geräusche, kurzes Aufrichten. Spielregeln unverändert. 22 Funktionstests und 6 Browser-Tests lokal grün.
- 07.12.2026 · Zombie-Animation 01: geformter Zuschlag mit wechselndem Arm, richtungsabhängige Trefferreaktion mit Nachfedern, schwächer bei Brute/Boss. Nur Darstellung. 21 Funktionstests und 6 Browser-Tests lokal grün.
## HUD
- 07.12.2026 · Spielhinweise (Toasts) kleiner und dezenter im HUD-Stil mit farbiger Randmarke; Anzeigedauer nach Textlänge 2,8–7 s statt 2 s, weiches Ausblenden, gleiche Meldungen werden verlängert statt doppelt angezeigt, max. 3 gleichzeitig. Gilt für Einzel- und Mehrspieler (auch Host-Meldungen bei Gästen). 20 Funktionstests und 6 Browser-Tests lokal grün.
## Stabilisierung
- 06.12.2026 · Mehrspieler-Gastcharakter vor parallelen Schreibzugriffen geschützt. Die Reservierung bleibt bei Host-Wechsel und Wiederverbindung bestehen.
- 06.12.2026 · Mehrspieler-Host-Slot exklusiv geöffnet und vor Löschung und Ersetzung geschützt. Lokaler Chromium/MQTT-Test für zwei Host-Tabs und Host-Übernahme bestanden.
- 06.12.2026 · Gast- und Host-Speicherung der Mehrspielerbasis abgegrenzt. Lokal Beitritt, Wiederverbindung und Beenden des Gasts mit Chromium geprüft.
- 06.12.2026 · Aktive Einzelspielerstände in Browsern mit Web Locks vor Löschung und Ersetzung durch einen zweiten Tab geschützt.
- 05.12.2026 · Einzelspielerstände werden in Browsern mit Web Locks pro Tab exklusiv geöffnet. Browser-Regression prüft Konflikt und Freigabe.
- 05.12.2026 · Aktuelle Slotzahl vor Ersetzung in mehreren Tabs geprüft, Backup-Wiederherstellung im Browser verifiziert und Apple-Touch-Icon in der CI-Vorschau ergänzt.
- 05.12.2026 · Fehlerhafte Fertigkeitsdaten beim Import zurückgewiesen. Browser-Regression für Quota-Fehler und Rollback ergänzt.
- 05.12.2026 · Service Worker auch im sicheren Loopback-Kontext. Offline-Reload mit neuem und migriertem Slot im Browser geprüft.
- 05.12.2026 · Importstart: Inventargegenstände beim Laden normalisiert. 14 Funktionstests und 3 Browser-Tests lokal grün.
- Cache- und Offline-Schutz, lokale Backups und Speicherwarnungen (docs/LIVE-STABILISIERUNG.md).
- bc79f729: Wiederherstellung mit Rollback; 533ef8be: portable JSON-Saves.
- 236c4531: Legacy-Migration; cdfcbbc1: Cache-Ausfälle; 9dbe6dd2: Benchmark-Intervalle.
- 97500ed8: Netzwerk-Paketschemata; 895ccbb2: Slotmenü-Rückkehr; 513e9625: verspätete Pakete; fb288657: Charakterbereinigung.
## Grafik
- 06.12.2026 · Stadtgrafik 09: unterschiedlich große Schneeflocken mit Böen und Tiefenstaffelung. Die Partikel bewegen sich unabhängig von der Spielfigur.
- 06.12.2026 · Stadtgrafik 08: weiche Schneeflocken und zurückhaltende Interaktionsmarkierungen mit klarer Hervorhebung des aktuellen Ziels.
- 06.12.2026 · Stadtgrafik 07: unterscheidbare Erdgeschosse mit Ladenfronten, Hauseingängen, Rollläden und modellierten Sockeln.
- 06.12.2026 · Stadtgrafik 06: Birkenstraße mit beidseitig lesbaren Straßenschildern und Reparaturen am Gehweg.
- 06.12.2026 · Stadtgrafik 05 mit abgestimmtem Straßenbelag, Altbaufarben, Stadtbäumen und Licht am westlichen Abschnitt der Birkenstraße.
- 06.12.2026 · Stadtgrafik 04 mit vorspringenden Fensterbänken und Gesimsen, ungleich gealtertem Putz und differenziert dargestelltem Fensterglas.
- 06.12.2026 · Stadtgrafik 03 mit schrägen Autoscheiben, Dach, Spiegeln und Bodenschatten unter Fahrzeugen und Müllcontainern.
- 06.12.2026 · Stadtgrafik 02 mit unregelmäßigen, weich schattierten Baumkronen und sichtbaren Astgabeln.
- 06.12.2026 · Stadtgrafik 01 mit Bodenschatten an Fassaden und Bäumen sowie fleckigem Schnee auf Grünflächen. Das Startmenü zeigt den Grafikstand.
- 06.12.2026 · Zusammenhängender Rumpf, schmalere Schulterübergänge und sichtbare Alltagskleidung bei Startfiguren. Aufrechte Zombies koppeln die Schrittbewegung an den zurückgelegten Weg.
- 06.12.2026 · Baumkronen nach Baumart und Jahreszeit abgestuft. Wärmeres Abendlicht, blauere Regennächte und wetterabhängige Fernsicht.
- 06.12.2026 · Dachlüfter mit getrenntem Gehäuse, Deckel und Schlitzen. Geparkte Autos mit Rostspuren, Türfugen, Rissen im Seitenglas und beschädigtem Scheinwerfer.
- 06.12.2026 · Straßen mit einzelnen Bordsteinen, unregelmäßigen Asphaltflicken und feinen Rissen. Vorher und nachher im laufenden Chromium-Spiel verglichen.
- 06.12.2026 · Altbaufassaden mit Rundbogenfenstern, Sprossen, Bruchglas, Holzverschlägen und vereinzelten freiliegenden Ziegeln. Wiederholungen zwischen Gebäuden variiert. Nachtlicht und Fensteröffnungen abgestimmt. Im Desktop-Spiel und in der Touch-Simulation betrachtet.

### Frühere Grafikpakete
- b4c8656d: Licht, Nebel, Taschenlampe.
- 1abbe63b: Zombie-Bewegung, Trefferfarbe, HP-Balken.
- 8c7cc5fd: Basisgebäudedetails, Asphalt, Waffenrückstoß.
## Tests und Übergabe
- Playwright Desktop/Touch und Save-Roundtrip; Ubuntu 24.04; Tutorial im Test schließen.
- be4dfb15: Vorschau abhängig von beiden Testjobs, überholte Runs abbrechen.
- 8e541c4c: AGENTS.md.
- Run 47571662107: Funktionstests bestanden, Browser 2/3 bestanden, Vorschau übersprungen. Kein Freigabestatus.
## Pflege
Neue Einträge mit SHA, tatsächlicher Änderung, Testnachweis und bekannten Einschränkungen ergänzen.