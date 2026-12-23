# Moabit 3.0 – Beta-Nacht (23.12.2026)

## Zusammenfassung
- Beta: https://kaelza1337.github.io/zombie-moabit/beta/ · Das Live-Spiel ist unverändert.
- Fertig: Kreislauf & Beute, Viertel, Base, Täglich & langfristig, Spielgefühl, Mehrspieler, Feinschliff, dazu Vereinfachen (Paket 9).
- Teilweise: Modelle & Grafik. Figuren, Zombies und Rex sind neu; die Stadthäuser außerhalb der Base haben noch die alten Fassaden.
- FPS: 40 FPS sind nicht nachgewiesen. Die Testmaschine hat keine Grafikkarte: Live und Beta je rund 6 FPS (Handy-Ansicht), 1–2 FPS (PC). Die Bildzeit der Beta lag beim Vergleich (Stand Paket 4) zwischen 9 % kürzer und 14 % länger als live.
- Wärme: „Akku sparen“ (30 FPS) ist in der Beta am Handy aus, sonst wären 40 FPS unmöglich. Das Handy kann wärmer werden als im Live-Spiel.
- Bekannt: kleine Lücke an der Stützhand bei der Pistole, kein Blinzeln, Musik nicht angehört, Tutorial-Dauer nicht mit Menschen gemessen, „modus=beta“ braucht den SQL-Befehl unten.
- Prüfung Beta: Kerntests 136/136, Browser 41/41 (zwei nach Testkorrektur einzeln wiederholt), Mehrspieler-Kurztest und alle Mehrspieler-Funktionen grün.
- Prüfung Live am Ende: **nicht vollständig grün.** Schnellchecks, Browser-Tests 32/32 (einer erst in der Wiederholung) und Mehrspieler-Kurztest grün. Die Mehrspieler-Funktionen waren in allen 5 Läufen rot, davon 4 allein gelaufen. Details unter „Prüfung des Live-Spiels“.
- Vorschlag: noch nicht live stellen. Erst auf einem echten Handy 20 Minuten spielen (FPS, Wärme, Bedienung), dann entscheiden.

## Technik
- `beta/index.html` ist eine Kopie des Spiels plus die noch nicht veröffentlichten Pakete „Zombies & Gameplay 02“ (Gedränge, Wege durch Türen, Rückzug am Morgen) und „Raumcode & Handel“.
- Eigener Speicher: alle Schlüssel tragen das Präfix `beta:`. Live-Spielstände werden beim ersten Start einmal kopiert und nie verändert. Eigener Raum-Bereich, Beta und Live treffen sich im Mehrspieler nicht.
- Eigener Service-Worker-Cache `zombie-moabit-beta-…`.
- Statistik und „Problem melden“ senden `modus="beta"`. Die Tabelle `meldungen` erlaubt bisher nur `solo`/`mp`. Bis das geändert ist, geht dieselbe Meldung automatisch mit „Beta …“ in der Version hinaus. Zum Freischalten im Supabase-SQL-Editor:
  `alter table public.meldungen drop constraint if exists meldungen_modus_check; alter table public.meldungen add constraint meldungen_modus_check check (modus in ('solo','mp','beta'));`
  (Die Spieler-Statistik kennt nur solo/mp und zählt die Beta als solo, siehe `docs/supabase.sql`.)
- Bekannte Nebenwirkung: Wird das Live-Spiel aktualisiert, räumt sein Service Worker auch den Beta-Cache weg (gleicher Namensanfang). Die Beta lädt sich dann beim nächsten Start neu.

## Prüfung des Live-Spiels
- Anfang der Nacht: Browser-Tests 32/32, Mehrspieler-Kurztest und Mehrspieler-Funktionen grün. Die Mehrspieler-Funktionen waren zuerst dreimal rot (Zeitlimit, während andere Tests liefen) und allein gelaufen grün.
- Ende der Nacht: `tests/multiplayer-features.cjs` brach in 5 Läufen an vier Stellen ab: Zeile 132 (zweimal), 919, 880 und 944. Auch die CI (Lauf 51255922033) brach bei 919 ab („guest attacks by itself while walking“). `index.html`, `sw.js` und `tests/` sind seit Beginn der Nacht unverändert (Commit 387de5a), die Beta-Arbeit hat das Live-Spiel also nicht verändert. Die wechselnden Stellen sprechen für Zeitprobleme im Test. Die Ursache ist nicht geklärt, ein echter Fehler im Live-Spiel ist besonders bei 919 nicht ausgeschlossen. Nächster Schritt: zuerst 919 untersuchen.
- `tests/full-check.sh` nimmt mit seinem Suchmuster auch die Beta-Browser-Tests mit. Dort war „hud 06“ einmal rot (Alarm-Anzeige bei 390 px nicht erfasst) und danach zweimal einzeln grün.

## Pakete
### 1. Kreislauf & Beute – fertig
- Fünf Seltenheiten Grau/Grün/Blau/Lila/Gold mit 0–4 zufälligen Zusatzwerten (Schaden, Feuerrate, Kritisch, Nachladen, Leben je Kill, Geldfund, Finderglück, Leben, Schutz, Tempo, Rucksack, Heilung, XP), Gold mit eigenem Namen. Alte Teile behalten Farbe und Wert.
- Ausrüstung liegt sichtbar auf dem Boden: Lichtstrahl in Seltenheitsfarbe, fünf Fund-Töne, Gold mit goldenem Bildrand. Jeder Mitspieler findet eigene Beute; Lila und Gold werden der Gruppe gemeldet.
- Grüner Punkt am Rucksack bei besserem Teil, „schwächere Teile zerlegen“ mit einem Tipp.
- Tour-Ende nach der Rückkehr: Rang D–SS, Kills, XP, Geldbonus, Funde, Level-Balken. Jede heile Rückkehr erhöht das Finderglück bis zum nächsten Tod.
- Bilder: `beta/shots/p1-beute.jpg`. Tests: Kerntests, Browser „kreislauf 01“, Host/Gast „Kreislauf 01“ grün.

### 2. Viertel befreien – fertig
- Acht Viertel (Bremer Kiez Stufe 1 bis Schultheiss-Quartier Stufe 8) mit Gefahr, eigenem Boss am Funkmast und Belohnung. Boss besiegen, dann Generator einschalten: Viertel wird grün, Laternen an, weniger und schwächere Zombies, Bewohner ziehen ein, Markt mit täglich neuer Ware öffnet.
- Karte im Hochformat: Viertelgrenzen, Stufe, Belohnung; Tippen setzt den Wegpunkt. Bosse erscheinen nur tagsüber und nicht im Tutorial.
- Bilder: `beta/shots/p2-viertel-*.jpg`. Tests: Browser „viertel 01“, Host/Gast „Viertel 01“ (Gast schaltet den Strom ein) grün.

### 3. Neue Base – fertig
- Gebäude als Dorfhäuser mit drei Ausbaustufen: Bretterbude (Stufe 1), Fachwerk- und Ziegelhaus (2–3), Berliner Altbau mit Leuchtschrift, Mansarddach und Solarzellen (4–5). Kleine Gebäude wechseln je Stufe. Leere Bauplätze sind mit Baumaterial und Schild markiert, dazu Laternen und Blumenkübel.
- Berufe Sammler, Koch, Schmied, Wache, Arzt (dazu Händlerin und Waffenmeister). Der Arzt stellt Medizin her.
- „Während du weg warst …“: Ertrag nach Beruf, höchstens 8 Stunden, befreite Viertel erhöhen ihn; ab 2 Stunden liegt ein Ausrüstungsteil dabei. Im Mehrspieler rechnet und sammelt der Host.
- Bilder: `beta/shots/p3-dorf-*.jpg`. Tests: Browser „dorf 01“, Host/Gast „Dorf 01“ grün.
- Review-Runde zu 1–3: 14 Funde, alle bis auf einen Textpunkt sofort behoben, dieser mit Paket 5 (u. a. alte Ausrüstung verlor beim Übernehmen eine Farbstufe, Gast ohne Verbindung konnte Viertel allein befreien, Speicherleck beim Umbau der Base).

### 4. Neue Modelle & Grafik – fertig (Gebäude teilweise)
- Spieler, Bewohner (Männer und Frauen), Zombies (Schlurfer, Renner, Brute/Boss) und Rex sind 3D-Modelle mit Skelett (Quaternius, CC0, zusammen rund 280 KB). Sie hängen am bisherigen Gelenkgerüst, deshalb gelten alle Posen und das Ragdoll weiter. Lizenzen: `beta/models/LIZENZEN.md`. Ohne Netz erscheinen die alten Figuren.
- Läden mit Neonschrift und Nasenschildern, nachts farbige Lichtpfützen davor; über 15 Hinterhöfe mit Wäscheleinen, Fahrrädern, Tonnen, Beeten; hellere Tage, kräftigere Dämmerung, blauere Nächte. Gelb blinkende Ampeln, Efeu und Unkraut gab es bereits und wurden übernommen.
- Offen: Die Stadthäuser außerhalb der Base sind weiterhin die bisherigen Altbau-Fassaden, keine neuen Modelle. Kleine Lücke an der linken Stützhand bei der Pistole, kein Blinzeln bei den neuen Gesichtern.
- Leistung: Die Testmaschine hat keine Grafikkarte, echte FPS sind hier nicht messbar (Live und Beta je etwa 6 FPS in Software-Darstellung). Vergleich Beta zu Live, Pixel-7-Ansicht, Stufe Niedrig: Bildzeit −9 bis +14 % je nach Ort und Lauf, rund 17 % mehr Dreiecke. Die 40 FPS müssen auf einem echten Handy geprüft werden.
- Bilder: `beta/shots/p4-*.jpg`. Test: Browser „modelle 01“ grün.

### 5. Täglich & langfristig – fertig
- Tagesbonus mit 7-Tage-Serie (Tag 7: goldenes Teil und $400), drei Tagesaufträge (vorher zwei) mit blauem Teil als Abschluss.
- Wochenboss ab Welle 3: jede Woche anderer Ort und Name, mit Krone, auf der Karte markiert. Lila oder goldenes Teil für jeden in der Nähe, einmal pro Woche.
- Talentbaum mit den Zweigen Kampf, Überleben, Base. Neu: Baumeister, Organisation, Ausbilder. Bisherige Punkte bleiben erhalten; ein Punkt je Level, jedes fünfte Level zwei.
- Sammelbuch (8 Waffen, 13 Zombiearten, 12 Fundstücke) mit Belohnung und zwölf Titeln, die Mitspieler über dem Namen sehen.
- Bilder: `beta/shots/p5-*.jpg`. Tests: Browser „langfristig 01“, Host/Gast „Langfristig 01“ grün.

### 6. Spielgefühl – fertig
- Kurzer Trefferstopp und Kamerastoß bei Kills, stärker bei großen Gegnern; Zeitlupe beim Boss-Kill. Beides bremst nur im Solo-Spiel, im Mehrspieler läuft die Welt für alle gleich weiter.
- Kill-Serien ab 3 mit großer Anzeige und ablaufendem Balken.
- Musik in vier Schichten (Ruhe, Gefahr, Kampf, Boss), im Browser erzeugt, ohne Dateien. Klang nur technisch geprüft, nicht angehört.
- Intro beim ersten Start: 10 Sekunden Kameraflug, überspringbar. Bei „Bewegung reduzieren“ entfällt es.
- Tutorial führt weiter in den Kreislauf: Fund aufheben, Tour abschließen, erstes Viertel befreien. Nach dem ersten Kampf liegt sicher ein blaues Teil da.
- Bilder: `beta/shots/p6-*.jpg`. Tests: Browser „spielgefuehl 01“, Host/Gast „Spielgefühl 01“ grün.

### 7. Mehrspieler – fertig
- Raumcode direkt im Startmenü eingeben, dazu „Link teilen“ im Raum. Der Link öffnet die Beta mit eingetragenem Code.
- Gruppenbonus: in der Nähe von 1, 2 oder 3 Mitspielern +25, +40 oder +50 % Chance auf Ausrüstung und entsprechend mehr Vorräte. Er steht unter der Teamanzeige.
- Viertel gemeinsam befreien: jeder, der dabei ist, bekommt zusätzlich Geld und ein sicheres Teil.
- Schon aus dem Live-Spiel vorhanden und in der Beta übernommen: Handelsfenster mit beidseitiger Bestätigung, Beitritt laufender Räume, Wiederverbindung ohne Beuteverlust.
- Bilder: `beta/shots/p7-menue.jpg`. Tests: Browser „mehrspieler 03“, Host/Gast „Viertel 01“ mit Bonusprüfung grün.

### 8. Feinschliff
- Durchlauf per Testskript: neues Spiel, 20 Spielminuten, Handy und PC. Der Bot läuft, plündert, kämpft, baut, rüstet sich aus und verteidigt nachts die Base. Kein Skriptfehler, kein ungültiger Wert. Die Spielzeit läuft dabei schneller als echt.
- Stand nach 20 Minuten: Welle 3 bis 4, Level 6 bis 8, 6 bis 12 Teile, 1 bis 4 Tode. Der Bot weicht nicht aus, ein Mensch stirbt seltener.
- Beute war zu großzügig (die Hälfte Lila oder Gold): Mindeststufen gesenkt. Dafür spätestens nach 30 Kills ein sicheres Teil.
- Tutorial war im Live-Spiel fest abgeschaltet, dort bleibt das so. In der Beta läuft es für neue Spielstände, mit kurzen Sätzen; schon Erledigtes zählt. Die Ruhe vor der ersten Nacht ist auf 5 Minuten begrenzt.
- Grafik nur noch Niedrig und Hoch, am Handy ist Niedrig Standard.
- Viertel-Bosse laufen nicht mehr quer durch die Stadt hinterher; ihr Lebensbalken erscheint nur in ihrer Nähe.
- Review der Pakete 5 bis 7: neun Funde behoben, darunter der Wochenboss beim Host-Wechsel.
- Bilder: `beta/shots/p8-durchlauf-handy.jpg`.

### 9. Vereinfachen (aus dem 4-Pakete-Auftrag)
- Menü ist auf der Testmaschine nach rund 0,2 s sichtbar, vorher (und im Live-Spiel) nach 7 bis 9 s. Karte und 3D-Welt laden danach im Hintergrund; bis zum startbaren Spiel dauert es weiterhin 7 bis 9 s. Echte Geräte sind nicht gemessen.
- Dateigröße: Live 1,91 MB (gepackt 0,63 MB), Beta 2,02 MB (gepackt 0,68 MB) plus 0,28 MB Figurenmodelle.
- Zwei Kameras: Schräg (Standard) und Nah. Am PC schaltet das Mausrad um; alte Zoom-Werte werden zugeordnet.
- Wachen-Befehle heißen Posten, Patrouille, Folgen (es waren schon drei, bestehende Wachen behalten ihren Befehl).
- Mitspieler: Name nur noch über der Figur, im HUD Farbpunkt und Lebensbalken.
- Erste Schritte: ein gemeinsamer Text für Tutorial und Hilfe.
- „Akku sparen“ (30 Bilder pro Sekunde) ist in der Beta am Handy aus, weil sonst 40 FPS unmöglich sind. Das Handy kann dadurch wärmer werden als im Live-Spiel; im Menü lässt es sich einschalten.
- Kleinere Funde aus der Durchsicht: Beute-Garantie, Speicherlecks bei Beute und Markt, Tutorial-Stand zwischen Solo und Mehrspieler.
- Bilder: `beta/shots/p9-kamera.jpg`.
- Schon vorher vorhanden: Welt & Sound 02 (live), Gedränge und Rückzug am Morgen, Raumcode, Handel, Wiederverbindung (Beta), Rucksack nach Wert.
