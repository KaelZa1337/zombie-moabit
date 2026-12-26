# Zombie Moabit 3.0 – Roadmap
Stand 16.12.2026. Reihenfolge als Richtschnur (Details in AGENTS.md: sichtbare Verbesserungen und Aufträge des Projektinhabers gehen vor); Detailvorschläge keine bereits implementierten Features. Siehe PROJECT_STATUS.md und TESTING.md.
## Moabit 3.0 ist das Hauptspiel (23.12.2026)
- [x] Beta-Pakete 1–9 (docs/archiv/BETA-NACHT.md) sind das Hauptspiel, Spielstände ziehen beim ersten Start um.
- [x] Kamera 05: dreht beim Laufen leicht mit.
- [x] Neue Stadt: Fassaden, Boden, Straßenmöbel.
- [x] Dorf wirklich neu: Dorfplatz, Siedlungsstil, gedämpftes Licht.
- [x] Animationen der neuen Modelle, Rex-Laufzyklus.
- [x] HUD 07: Ressourcenblock, Welle neben der Minikarte.
- [x] Fehler & Klarheit, Park 04, Base 08 nach Layout des Projektinhabers.
- [x] Ressourcenanzeige, Animationen 06, Sound 04 + 05 (24.12.2026).
- [x] Prüfung 01: Gesamtprüfung auf Bugs, Glitches und Spiellogik (docs/PRUEFUNG-01.md); offene Punkte und Entscheidungen dort.
- [x] Kühl 01, Sprint 01, CI 01 + 02, Sound 07 + 08 (24.12.2026). Offen: Wärme und Klang auf echten Handys beurteilen (docs/hoerprobe.html).
- [x] Weißbild 01, Entscheidungen 01, Figur 01, Orientierung 01 (Kompass, Karte), Komfort 01, Sound 06, Einstieg 02, Welt 03 (24.12.2026).
- [x] Fehler 04, Kampf 08, Base lebt 01, Karte 04, Figur & Vereinfachen, Mehrspieler 08 (8 Spieler), Neue Orte (Krankenhaus, JVA, Kanalisation), Kühl 02 (25./26.12.2026).
- [ ] CPU-Zeit nachts: über die Pakete 30-119 bis 30-128 zusammen +12 % (je Paket unter 5 %), wieder senken.
- [ ] Zurückgestellt: Sprint am Handy.
- [ ] Test auf echten Handys (FPS, Wärme).
## P0 Stabilisierung – in Arbeit
- [x] Importierten Spielstand nach Reload starten. Absturz aus #47571662107 lokal reproduziert und behoben.
- [x] Nativen Spielstand nach Offline-Reload starten und migrierten Altstand im Slotmenü wiederfinden.
- [x] Fehlerhafte Importdateien im Browser ablehnen und Teilimport bei simulierter Speicherquota vollständig zurückrollen.
- [x] Backup im Browser wiederherstellen und bestätigungspflichtige Ersetzung aus einem veralteten Slotmenü absichern.
- [x] Gleichzeitiges Spielen desselben Einzelspielerstands in Browsern mit Web Locks verhindern und die Freigabe nach dem Schließen des Tabs prüfen.
- [x] Aktive Einzelspielerstände mit Web Locks vor tabübergreifendem Löschen und Ersetzen schützen.
- [x] Mehrspielerbasis vor lokalen Schreibzugriffen verbundener und getrennter Gäste schützen.
- [x] Zwei Host-Tabs mit demselben Slot absichern und Host-Übernahme am lokalen MQTT-Broker prüfen.
- [x] Zwei Gast-Tabs mit demselben Charakter in Browsern mit Web Locks absichern und erneuten Beitritt nach Freigabe prüfen.
- [ ] Multiplayer-Nachrichten und echte Host/Client-Kompatibilität prüfen; keine Servermigration. Seit 07.12.2026 automatischer Host/Gast-Funktionstest im CI (Pflicht für jede Änderung).
- [x] Kurze Cloud-Baseline für Desktop und Touch-Simulation dokumentieren.
- [–] Performance auf echter Mobilhardware prüfen. Handy 01 (09.12.2026) senkt auf Niedrig die Last in der Pixel-7-Simulation von 627 000 auf 355 000–404 000 Dreiecke je Bild; Speicher über 2 Min. Nachtkampf stabil (~212 MB). Erwärmung auf einem echten Gerät steht aus – zurückgestellt (Projektinhaber 13.12.2026).
- [x] Beide CI-Jobs grün, spielbare Vorschau prüfen. 16.12.2026: CI-Lauf 49408442844 und Pages-Deploy grün; main = develop, Spielstart in der vollen Prüfung bestätigt (Live-URL aus der Cloud gesperrt).
## P1 Grafik und Atmosphäre
Fassaden, Straßen, Dachdetails, geparkte Fahrzeuge, Vegetationsfarben und Außenbeleuchtung sind überarbeitet. Der nächste Schwerpunkt ist P2 mit Zombie-Bewegung und -Verhalten. Die bestehende Moabit-Karte bleibt die Grundlage. Für die nächste größere Grafiküberarbeitung dient ein kompletter Straßenabschnitt als Vergleichsszene. Stadtgrafik 01 verbindet Fassaden, Vegetation und Boden mit Kontaktverschattung und einer flächenabhängigen Winterpalette. Stadtgrafik 02 überarbeitet Kronenform und Astgabeln der Stadtbäume. Stadtgrafik 03 verbindet geparkte Autos und Müllcontainer über Bodenschatten mit der Straße. Stadtgrafik 04 ergänzt die Altbauten um modellierte Fensterbänke, Gesimse und gealterten Putz.
Stadtgrafik 05 behandelt den westlichen Abschnitt der Birkenstraße als zusammenhängende Referenz für Straßenbelag, Fassaden, Bäume und Tageslicht. Stadtgrafik 06 setzt den Straßennamen auf Schilder und ergänzt Reparaturstellen am Gehweg. Stadtgrafik 07 unterscheidet dort Ladenfronten, Hauseingänge und geschlossene Werkstätten. Stadtgrafik 08 überarbeitet Schneefall und Bodenmarkierungen. Stadtgrafik 09 verankert die Flocken räumlich und staffelt Größe, Bewegung und Sichtbarkeit.
- [x] Häuser 02 (09.12.2026): echte Stockwerkhöhen (etwa 1,6× Figur), hohes Erdgeschoss mit Läden, Türen 24×42 im Erdgeschoss, Ladenschilder und Markisen.
- [x] Stadt 03 (09.12.2026): Dachdetails, wehende Vorhänge, Graffiti/Plakate, Müll und Einkaufswagen, Leuchtreklamen, Kerzenlicht, Glühwürmchen, Regenringe, Fußspuren im Schnee; Figuren blinzeln und reagieren mit dem Gesicht.
- [x] Straßen 02/03 (12.12.2026): deutlich breitere Fahrbahnen, Häuser zurückgesetzt, durchgehende Gehwege bis an die Fassaden, gepflasterter Streifen um jedes Gebäude; Straßenbäume nur an Haupt- und Sammelstraßen.
- [x] Partikel 02 (09.12.2026): Staub, Spritzer und Funken als weiche runde Punkte; Blut-/Schleimpfützen als weiche Flecken (Mehrspieler-Schritt 3aj).

## P2 Zombie-KI und Animation
- [x] Zusammenhängendes Figurenmodell und Laufbewegung anhand des tatsächlich zurückgelegten Wegs.
- [x] Zombie-Animation 01: geformter Zuschlag mit wechselndem Arm und richtungsabhängige, nachfedernde Trefferreaktion (nur Darstellung).
- [x] Zombie-Wahrnehmung 01: Bemerken ("!" und Aufrichten) und Hören ("?") werden sichtbar; Sicht-/Geräuschregeln unverändert.
- [x] Zombie-Alarm 01 (Freigabe 07.12.2026): Wer den Spieler bemerkt, ruft nicht jagende Zombies im Umkreis von 200 px herbei (keine Kettenreaktion).
- [x] Neuer Gegner Kreischer: hält Abstand, schreit alle 7–9 s und alarmiert alle Zombies im Umkreis von 650 px; Wellenzombies werden 4 s um 35 % schneller. Ab Welle 4, selten auch tagsüber.
- [x] Animationen 02: Gangart je Zombietyp (Runner, Brute/Boss mit Staub und Beben, hinkende und greifende Walker), Schrittstaub und Umschauen für Spieler und Mitspieler.
- [x] Packen 01 (Auswahl Projektinhaber 09.12.2026): Walker und Polizisten können zupacken (30 %, je Spieler alle 7 s), gepackt 40 % Tempo bis 1,5 s, Treffer oder Abstand befreit; Mehrspieler-Schritt 3ai.
- [–] Hindernisse und weitere Angriffsmuster (zur Auswahl standen noch: Sprung-Angriff der Runner, Klettern über Hindernisse, Barrikaden einschlagen) – zurückgestellt (Projektinhaber 13.12.2026).
Geräusch/Sicht, Hindernisse, Gruppenverhalten, unterschiedliche Gegner und Angriffsmuster; Lauf- und Trefferanimationen prüfen.
## P3 Kampf
- [x] Kampf 06 (17.12.2026): Nahkampf dreht immer weich zum nächsten Zombie; Schusswaffen-Trefferchance nach Entfernung, Laufen und Feuertempo, sichtbare Fehlschüsse.
- [x] Sound & HUD 02 (17.12.2026): Knurren beim Bemerken je Typ; schmale Balken unten mittig, Geld nur in der Ressourcenleiste.
- [x] Base 06 (17.12.2026): Rex-Hütte ohne Parcours, Training im Hütten-Menü; gefallene Mauer als Ruine.
- [x] Kampf-Feedback 01: Trefferkreuz am getroffenen Zombie (weiß, beim Kill rot) und sichtbare Nachladebewegung für Schusswaffen außer RPG. Balance unverändert.
- [x] Kampf-Feedback 02: Nahkampftreffer mit Kamerastoß (stärker bei langsamen Waffen), Aufprallfunke, Ring und kurzer Vibration.
- [x] Kampf-Feedback 03: Einschläge je Waffe (Staub/Funken an Wänden, Austrittsspritzer am Zombie); Schüsse anderer Spieler als schadlose Leuchtspuren mit Einschlag sichtbar. Nachladen anderer Spieler seit Mehrspieler 01 sichtbar.
Mündungsfeuer, Einschläge, Rückstoß, Nachladen, Nahkampf, Waffenunterschiede und Trefferfeedback. Bestehende Balance nicht ungeprüft verändern.
## P4 Basisbau
- [x] Produktion 01 (Priorität Projektinhaber: Produktion, Verteidigung, Fallen): Bewohner der Unterkünfte füllen eine Abholkiste mit Holz und Metall (2/1 je Minute und Stufe, Kiste fasst 10/5 je Stufe, Werkstatt +15 % Metall je Stufe); sichtbarer Füllstand, Abholen per Aktion, auch für Gäste.
- [x] Verteidigung 01: Türme wählen Ziele nach Gefahr (Kreischer, Spucker, Brenner, Boss, Biker; Zombies an der Mauer ×1,4; aktuelles Ziel bleibt bevorzugt) und zeigen ihr Ziel mit einer gestrichelten Ziellinie, Vorrangziele zusätzlich mit orangem Bodenring; bei Host und Gästen gleich. Mehrspieler-Fix: Verteidigungsschaden zählt nur beim Host.
- [x] Neue Fallen 01: Stromfalle (bis zu 3 Zombies im Umkreis, 22 Schaden, 0,7 s Lähmung, alle 1,4 s, 40 Entladungen) und Brandfalle (Bodenfeuer 5 s, 14 Schaden je 0,5 s, 14 s Nachladen, 4 Zündungen). Effekte inkl. Sprengfalle laufen über die Host-Nachricht `tfx` und sind bei Gästen sichtbar.
- [x] Basis 01: sichtbare Mauerschäden in zwei Stufen (fehlende Elemente, Schutt, Bruchstellen) bei Host und Gästen; Mauerwerte unverändert.
Platzierung, Verteidigung, Fallen, Ressourcenproduktion und Gebäudeschäden; Speicherkompatibilität und Multiplayer prüfen.
- [x] Base 02: Gebäude gedreht zur Mitte, höher, große Türen mit Vordach, Ausstattung neben statt vor der Tür (auch im Mehrspieler).
- [x] Ausbau 01 (Vorschlag 8, Wunsch Projektinhaber): Jede Gebäudestufe sieht man am Gebäude. Stufe 1 notdürftig (vernagelt, Plane mit Reifen, Schutt), 2 instand gesetzt (Regenrinne, Wandlampen), 3 Dachgeländer, 4 gepanzert (Stahlplatten, Flutlichter), 5 voll ausgebaut (Flagge, Banner, Solarzellen, Zierleiste). Gebäude wachsen mit jeder Stufe, das Schild nennt die Stufe. Bei Host und Gästen gleich.
- [x] Base 03 (09.12.2026): bewohnte Siedlung mit Lounge, Esstisch, Hochbeeten, Wäscheleine und Lichterketten; Zelte, Fässer, Blut und Leichensäcke innerhalb der Mauern entfernt.
- [x] Base 04 (12.12.2026): gepflasterter Vorplatz rund um die Mauer, asphaltierte Zufahrt je Tor zur nächsten Straße.
- [x] Bewohner 02 (Vorschlag 7, Wunsch Projektinhaber): Bewohner arbeiten sichtbar mit Werkzeug (Schraubenschlüssel mit Funken, Gießkanne mit Wasser, Besen mit Staub, Klemmbrett, Putzlappen an der Waffe; Lagerist mit Kiste, Wache mit Gewehr wie bisher). Tagsüber zeigt jede Minute eine Ertragsanzeige über den Arbeitenden, was ihr Beruf bringt. Reine Darstellung auf jedem Client, Erträge unverändert.
## P5 Welt
- [x] Wandernde Horde 01: Ab Welle 2 zieht tagsüber alle 8–12 Minuten eine Gruppe aus 8–16 Zombies (ab Welle 4 mit Kreischer, ab Welle 5 mit Brute) geschlossen über verbundene Straßen durch den Kiez, rot umrandet auf der Karte. Wer sie komplett erledigt, bekommt eine Beutekiste; am Routenende zerstreut sie sich. Host steuert, Gäste sehen Marker und Kiste.
- [x] Besondere Orte und Plünderer 01 (Freigabe Projektinhaber: beides): Vier Wahrzeichen (Tresorraum der Bank, Baumarkt-Lager, Apotheken-Depot, Lager im Einkaufszentrum) mit Beutekiste für seltene Ausrüstung und Rohstoffe; gemeinsamer Zustand, 25 min bis zur nächsten Füllung. Ab Welle 2 besetzen alle 7–11 Minuten Plünderer (3–4 Bewaffnete, ab Welle 4 mit Anführer und Schrotflinte) einen Ort; wer sie vertreibt, bekommt die Kiste mit Bonus-Beute. Kartenrauten (gold/grau/rot), Schilder und Sandsäcke, bei Host und Gästen.
- [x] Händlerkarawane 01 (NPC-Gruppe): Ab Welle 2 kommt tagsüber alle 10–15 Minuten eine Karawane (Händler, Handkarren, bewaffnete Wache) über die Straßen zur Base, bleibt 3 Minuten und bietet drei Ausrüstungsteile (Episch oder Legendär, bis Waffenkammer-Stufe +2) gegen Geld an; jedes Angebot nur einmal. Position aus Route und Uhrzeit, daher bei allen Spielern gleich.
- [x] Stadtgebäude 01: große Türen an allen von außen plünderbaren Gebäuden (Laden-Doppeltür mit Vordach) und straßenseitige Haustüren an Wohnhäusern; Wohnhäuser etwas höher. Begehbar bleiben die 16 Innenraum-Gebäude, weitere geben die Kartendaten nicht her.
- [x] Brand 01 (09.12.2026): ab Welle 2 brennt tagsüber alle 6–9 Minuten ein Stadthaus (2:20 Min.), Feuer schadet Spielern und Zombies, Kiste im Brandschutt; Mehrspieler-Schritt 3ag.
- [–] Weitere Ereignisse – zurückgestellt (Projektinhaber 13.12.2026).
Zufallsereignisse, Überlebende, NPC-Gruppen, Missionen, seltene Beute und besondere Orte.
## P6 UI
Inventar, Karte, HUD, Schnellzugriffe und Touch-Steuerung.
- [x] Ereignisanzeige 01: Horde, Plünderer, Luftabwurf, Händler und Überlebende als Randpfeile und Zeile auf der Minikarte, mit Namen und Liste auf der großen Karte (auch im Mehrspieler).
- [x] Inventar 01: Ersatzteile nach Platz filtern, nach Beste/Seltenheit/Stufe/Neueste sortieren, Prozentvergleich mit dem angelegten Teil (auch beim Gast).
- [x] Beute-Markierung 01: plünderbare Gebäude, Container, Kisten und Autos leuchten beim Annähern mit Ring und Pfeil auf.
- [x] Tagesaufgaben: abgeholte Aufgaben verschwinden aus der Liste.
- [x] Beute-Markierung 03: enger 3D-Bodenkreis, von Gebäuden verdeckt.
- [x] Beute-Markierung 02: nur Bodenkreis mit kräftig gelbem Rand (Rückmeldung Projektinhaber).
- [x] Schnellzugriffe 01: Waffe wechseln, Essen & Trinken und Heilen als HUD-Knöpfe neben dem Menü (Touch) und Tasten 1–3 (PC), mit Zustandsanzeige; Host/Gast-Test 3r.
- [x] Zielvorschau 01: Ring zeigt vor dem Angriff das Ziel der vorhandenen Zielhilfe (Schuss und Nahkampf), Host/Gast-Test 3s.
- [–] Touch-Steuerung: Knopfgrößen und weitere Anpassungen nach Rückmeldung vom echten Gerät – zurückgestellt (Projektinhaber 13.12.2026).
## P8 Optik, Animation und Begleiter (Auswahl Projektinhaber 08.12.2026)
Ziel: realistischer wirken, ohne das Spiel komplizierter zu machen. Eigene Modelle (Weg A), keine externen 3D-Dateien. Alles gilt für Host und Gäste.
- [x] Figuren 01: neue Proportionen und Formen für Spieler, Bewohner und Zombies (kleinerer Kopf, längere Beine, zulaufende Glieder, Hände mit Fingern, Kleidung mit Kragen/Taschen, Gesicht); Zombies mit zerrissener Kleidung und fahler Haut, Typen klar unterscheidbar (Läufer dürr, Brute massig, Kreischer mit offenem Kiefer).
- [x] Treffer-Reaktionen (1): Zombies taumeln in Trefferrichtung, Kopftreffer reißt den Kopf zurück, Beintreffer lässt einknicken.
- [x] Tode (2): verschiedene Sterbeanimationen (vornüber, auf die Knie, zur Seite), Leiche bleibt kurz liegen.
- [x] Kriechende Zombies (3): stark am Bein getroffene Zombies kriechen weiter.
- [x] Spieler-Animationen (4) Teil 1: Nachladen und Ausholen im Nahkampf waren schon vorhanden; Animationen 04 ergänzt Humpeln bei wenig Leben (unter 35 %, auch beim Gast sichtbar).
- [–] Spieler-Animationen (4) Teil 2: Ausweichrolle – entfällt (Entscheidung Projektinhaber 09.12.2026).
- [x] Grafik 02 · Schatten (6): echte Sonnenschatten um den Spieler, Schattenfänger über allen Bodenbelägen; Qualität Niedrig nur Figuren (1024er Karte), Mittel/Hoch auch Gebäude (2048er Karte). Keine Schatten bei Nacht und in Innenräumen.
- [x] Bodentexturen (7): Kopfsteinpflaster auf festen Nebenstraßen, Pfützen (wachsen bei Regen, trocknen langsam, im Winter Eis), nasser Boden bei Regen, Laub unter Bäumen und am Bordstein (Herbst bunt, Winter keins); Risse und Flicken waren schon vorhanden. Mehrspieler-Schritt 3ab.
- [x] Nachtlicht (8): sichtbare Lichtkegel unter Laternen (flackern mit), Taschenlampenkegel für alle Spieler, bei Mitspielern mit Lichtfleck; stärker bei Nebel/Regen. Mehrspieler-Schritt 3ac.
- [x] Hund 02 (Video Projektinhaber): Rex streift im kleinen Umkreis um den Spieler, schnüffelt im Stand, bewegt und dreht sich weich; Schnüffeln wird übertragen.
- [x] Patient 0 (Auftrag Projektinhaber, familienfreundlich): Isolierkapsel statt Knolle (Monitor und Warnlicht blinken rot bei wenig Leben, grüne „+“ beim Versorgen), Heilkräuter statt Weed, Kräutertee statt Joint, Kapitel 3 „Das Gegenmittel“; Werte und Spielstände unverändert. Mehrspieler-Schritt 3ad.
- [x] Startbildschirm: Spieltitel „ZOMBIE APOKALYPSE · Moabit“ und Patient-0-Story statt Dankeszeile (5,5 s, überspringbar).
- [x] Animationen 05 (Wunsch Projektinhaber): Faust umschließt Waffe und Messer, neuer Messerstich (Ausholen, Ausfallschritt, Gegenarm), Holzfällen mit Kniebeuge, echte Hocke bzw. Knien beim Plündern/Ernten/Pflücken/Wiederbeleben, Rennen mit mehr Vorlage. Mehrspieler-Schritt 3ae.
- [x] Slotmenü: nur die zwei neuesten Sicherungen als kleine Wiederherstellen-Knöpfe.
- [x] Treffer 02, Griff 02, Mauer 03, Tee 02, Hund 04 (Wunsch Projektinhaber): Hitstop/Rückstoß/Funken, Faustgriff an Schusswaffen, herausbrechende Mauerteile, Teebecher zum Mund, Hundename und Fellfarbe. Mehrspieler-Schritt 3af.
- [x] Griff 03 (Wunsch Projektinhaber): Schusswaffen beidhändig mit Fäusten, Pistole mit Stützhand, Gewehre mit linker Faust am Handschutz, Low-Ready-Ruhehaltung. Mehrspieler-Schritt 3ag.
- [x] Hund 05 (09.12.2026): Rex levelt 1–10 (Biss, Tempo, Reichweite, Rucksack), Entwicklung bei Level 6 und 10, für Mitspieler sichtbar.
- [x] Hund 06 (09.12.2026): Rex hebt liegengebliebene Rohstoffe auf und bringt sie zur Base; nur erreichbare Ziele, Kampf geht vor Aufsammeln; Mehrspieler-Schritt 3ah.
- [x] Messer 03 (09.12.2026): Kampfstellung mit Deckungsfaust, gerader Stich zur Körpermitte, Klinge hochkant.
- [x] Hinknien 02 und Fahrrad 02 (09.12.2026): Ducken im Stand auf ein Knie; kürzeres, kleineres Fahrrad.
- [x] Hund 03: Gangarten Schritt, Trab und Galopp je nach Tempo.
- [x] Mauer 02: höhere, stabilere Mauer auf allen Stufen; gefallene Mauer als Trümmerreihe klar erkennbar.
- [x] Teamauftrag-Anzeige dezent unter der Minimap.
- [x] Grafik 02 · Farbstimmung (9): gedämpfte Farben, mehr Kontrast, leichte Vignette (HUD bleibt farbtreu); Tageslicht mit stärkerer Sonne und weniger Umgebungslicht, Nacht unverändert. Kleidung mit Stoffstruktur (Webmuster, Jeans, Schmutz).
- [x] Hund 01 (10): Jeder Spieler hat einen Hund (Rex). Er bleibt an der Seite (Wegsuche mit Toren), wird bei über 320 px Abstand, beim Festhängen (1,6 s) oder beim Betreten von Gebäuden/U-Bahn zum Spieler gebracht, beißt einen Zombie in Spielernähe (unter 110 px) einmal schwach (4–10 Schaden, alle 3,5 s) und kehrt zurück. Sieht aus wie ein Deutscher Schäferhund (schwarzer Sattel, Stehohren, Satteltaschen). Findet unterwegs alle 45–80 s Rohstoffe (Rucksack 12); ist der Rucksack voll, läuft er los, bringt alles ins Lager (8–40 s je nach Entfernung) und kommt von hinten zurück (Wunsch Projektinhaber). Zombies greifen ihn nicht an. Mehrspieler: alle sehen alle Hunde, Bisse des Gast-Hundes rechnet der Host (Schritt 3aa).
- [x] Wetter mit Wirkung (13): Regen dämpfte Geräusche bereits (−30 % Lärmradius). Wetter 02 ergänzt Nebel (nur ohne Regen, häufiger im Herbst/Winter): Sicht im Bild deutlich kürzer, Zombies sehen 35 % weniger weit; Host bestimmt, Gäste übernehmen (Mehrspieler-Schritt 3z).
- [x] Gebäude-Fix 01 (Entscheidung Projektinhaber): Waffenmeister zahlt wirklich +6 Munition, Händlerin +$10 pro Minute an jeden Spieler (Rabatt bleibt). Bewohner-Wache und Kasernen-Wachen zusammengelegt: der Beruf Wache belegt einen Kasernenposten und kämpft wie eine Wache. Wachen 02: nachts Posten auf der Mauer, Ziele nur mit freier Sicht, Vorrang für Zombies an der Mauer, in der Base und an Spielern, Laufen mit Kollision.
## P9 Auswahl Projektinhaber 13.12.2026 (aus je 20 Vorschlägen)
Zuerst erledigt: Westhafen 01 (Container, Einfahrt, Großmarkthalle mit freier Sicht) und Base-Mauer 04 / Base-Tor 02 (Schrottwall aus Bus und Blech, höher, Tore öffnen beim Annähern – nur Optik).
- Grafik: [x] G5 Rauchsäulen in der Ferne · [x] G7 Wind bewegt Bäume, Büsche, Wäsche, Papier · [x] G8 ausgebrannte Autos und Polizeisperren · [x] G10 Gewitter mit Blitzen · [x] G12 abgestorbene Pflanzen und Moos an verlassenen Häusern · [x] G13 kaputte Laternen flackern oder bleiben dunkel · [x] G20 sanfter Lichtübergang beim Betreten von Gebäuden
- Zombies: [x] Z2 fressen an Leichen (abgelenkt) · [x] Z4 in Autos und an Fenstern · [x] Z5 Gruppen folgen Lärmquellen (Autoalarm, Schüsse) · [x] Z6 Varianten nach Ort · [x] Z7 stolpern und fallen · [x] Z10 wittern Blut bei wenig Leben · [x] Z11 tagsüber träge, nachts schneller · [x] Z17 gruselige Stöhnlaute je Typ und Abstand · [x] Z19 Leichen stehen selten wieder auf
- Kampf: [x] K9 kritische Treffer mit Anzeige · [x] K10 Hülsen · [x] K13 Axt, Schaufel, Brecheisen · [x] K19 Zielhilfe: nicht jeder Schuss trifft automatisch · [x] K20 Leer-Klick und automatisches Nachladen (Option). K12 gibt es schon.
- Basisbau: [x] B7 Krankenstation · [x] B8 Hundehütte und Trainingsplatz · [x] B9 Stacheldraht vor der Mauer · [x] B10 Tore schließen automatisch (Base-Tor 02) · [x] B11 Bewohner reparieren die Mauer · [x] B15 Lager zum Lagerhaus mit sichtbaren Stapeln umbauen · [x] B18 Bewohner feiern nach überstandenen Nächten · [x] B19 Fallen-Vorschau mit Reichweitenkreis
- Welt: [x] W7 Dachwege über Bretter · [x] W10 Geheimverstecke · [x] W12 Nebenaufgaben von Überlebenden · [x] W17 Schnellreise zwischen gesicherten Orten
- UI: [x] U1 Kompass · [x] U2 Wegpunkt auf der Karte · [x] U5 Tipps beim Laden · [x] U6 Erfolge und Abzeichen · [x] U9 Herstellungsmenü mit „was kann ich bauen“ · [x] U12 Minikarte drehbar oder genordet · [x] U13 Meldungen bündeln · [x] U15 Hilfeseite · [x] U17 Lebensbalken über Mitspielern und Hund (Rex mit Name und Level) · [x] U18 Rucksack-Füllstand im HUD
- Figuren: [x] F1 Charakter-Editor · [x] F3 sichtbare Rüstung · [x] F5 Atemwolken bei Kälte · [x] F9 Sitzen auf Bänken und Sofas · [x] F13 Rex bellt warnend · [x] F14 Rex mit sichtbarer Ausrüstung · [x] F16 Kopf schaut zu Zombies und Mitspielern
## P10 Nachträge Projektinhaber 14.–16.12.2026
- [x] Aufräumen 01 · [x] Technik 01 (Ladezeit) · [x] Balance 01 · [x] Welt 06 (G7/G25/G22/H21) · [x] Zusammenlegen 01 (R2/R7/R8/R27) · [x] Base-Deko 02 · [x] Base 06 (Base wächst mit dem HQ) · [x] Base 07 (Gebäude rücken mit, Alleen)
## P11 Auftrag Projektinhaber 19.12.2026
- [x] Schwierigkeit 01 · [x] Bewegung & Kampf 07 (N2/N3/E1) · [x] Ausrüstung 02 (E3) · [x] Oberfläche 05 (E6/E7/E8/E9/E13/E15/V3/V4) · [x] Base 07 (V5/E12/E11/E4)

## P12 Aufträge Projektinhaber 22.12.2026
[x] Kamera 03 (Third-Person) · [x] Deckung 01 · [x] Rückmeldung 01 · [x] Treffer 03 · [x] Innenräume 01 (3 Gebäude) · [x] HUD 06 · [x] Grafik 09 · [x] Desktop 01. Offen: Messung und Rückmeldung vom echten Handy.

## Abschluss (zuletzt): Performance und Integration
Performance auf echten Geräten, Regression, reale Multiplayer-Prüfung. Live-Stellen läuft laufend nach jeder geprüften Änderung (siehe AGENTS.md).
## Arbeitsweise
Je Paket implementieren, testen, korrigieren, erneut testen, dokumentieren und erst dann weiter. Kein eigener Gameserver bis zu gesonderter Entscheidung. Doku gemäß Doku-Regel in AGENTS.md.