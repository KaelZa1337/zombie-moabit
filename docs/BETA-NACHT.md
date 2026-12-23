# Moabit 3.0 – Beta-Nacht (23.12.2026)

Beta: https://kaelza1337.github.io/zombie-moabit/beta/ · Das Live-Spiel bleibt unverändert.

## Technik
- `beta/index.html` ist eine Kopie des Spiels plus die noch nicht veröffentlichten Pakete „Zombies & Gameplay 02“ (Gedränge, Wege durch Türen, Rückzug am Morgen) und „Raumcode & Handel“.
- Eigener Speicher: alle Schlüssel tragen das Präfix `beta:`. Live-Spielstände werden beim ersten Start einmal kopiert und nie verändert. Eigener Raum-Bereich, Beta und Live treffen sich im Mehrspieler nicht.
- Eigener Service-Worker-Cache `zombie-moabit-beta-…`.
- Statistik und „Problem melden“ senden `modus="beta"`. Die Tabelle `meldungen` erlaubt bisher nur `solo`/`mp`. Bis das geändert ist, geht dieselbe Meldung automatisch mit „Beta …“ in der Version hinaus. Zum Freischalten im Supabase-SQL-Editor:
  `alter table public.meldungen drop constraint if exists meldungen_modus_check; alter table public.meldungen add constraint meldungen_modus_check check (modus in ('solo','mp','beta'));`
  (Die Spieler-Statistik kennt nur solo/mp und zählt die Beta als solo, siehe `docs/supabase.sql`.)
- Bekannte Nebenwirkung: Wird das Live-Spiel aktualisiert, räumt sein Service Worker auch den Beta-Cache weg (gleicher Namensanfang). Die Beta lädt sich dann beim nächsten Start neu.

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
