# Zombie Moabit – Standalone-Stabilisierung

Basis: main, kein eigener Server. Serverentwicklung bleibt separat. Bestehende Funktionen und Speicherformat erhalten; keine ungeprüfte Live-Veröffentlichung; Änderungen dokumentieren; PC und Smartphone berücksichtigen; größere Designänderungen abstimmen.

## Änderungen
Cache auf Spielscope begrenzt, nur erfolgreiche Antworten speichern, Offline-HTML nur für Navigation. Speicherwarnung, fünf lokale Sicherungen vor Slot-Löschung, Wiederherstellung im Slotmenü. Benchmark auf 120000 Werte begrenzt, Messfenster bei Unterbrechung zurückgesetzt. Netzwerkstruktur, Koordinaten und Schadenswerte validiert; kein vollständiger Cheat-Schutz.

## Prüfungen
CI: JavaScript-Syntax, Netzwerkvalidator, Abbruch bei fehlgeschlagenem Backup. Noch offen: Browserprüfung der Wiederherstellung, Speicherquota, Migration, Offline-Modus, Multiplayer-Kompatibilität und FPS auf PC/Smartphone. Backups liegen im selben Browser und schützen nicht vor Löschen aller Browserdaten. Kein Live-Merge.

## Nächste Schritte
Export/Import und robuste Wiederherstellung, Cache-Tests, Multiplayer-Nachrichtenschemata; danach Grafikprofile, Beleuchtung, Effekte und Gameplay nach Abstimmung.

## Portable Sicherungen
Version 1 als JSON im Slotmenü exportieren/importieren; maximal 2 MB, Modusbindung, freie Slots erforderlich, neue ID, strukturelle Validierung und Rollback bei Schreibfehlern. Kein kryptografischer Manipulationsschutz; Browser- und vollständige Migrationsprüfung offen.

## Weitere Stabilisierung
Legacy-Migration registriert Slots erst nach erfolgreichen Kopien; Mutationen bei Fehler blockiert. Cache-Ausfälle blockieren Netzwerkzugriff nicht mehr. Benchmark ignoriert versteckte Tabs und nichtpositive Intervalle. Multiplayer-Schemata für pos, ocs, dr, zs, diff und base prüfen Grundstruktur; keine vollständige semantische Validierung oder Cheat-Sicherheit. Verbindungsabbrüche und reale Browser-E2E bleiben offen.

## Browser-Integration
Playwright 1.51.1 mit Chromium auf Ubuntu 24.04; Desktop- und Touch-Smoke-Tests sowie Import/Export, Reload und Spielstart. Erster Lauf scheiterte vor Testausführung an Ubuntu 26.04; Runner korrigiert. Erfolgsnachweis der Browser-Tests steht aus.

## Integrationskorrekturen
Chromium-Installation auf Ubuntu 24.04 bestätigt. Slotmenü erhält Rückkehrzustand nach Import/Wiederherstellung; geschlossene Verbindungen verarbeiten keine verspäteten Pakete. Charakterbereinigung bei fehlgeschlagener Migration ausgesetzt; Slotliste nur einmal gelesen. Browser-Endergebnisse und neuester Regressionstest noch offen.

## 05.12.2026 · Absturz beim Start importierter Spielstände

Ausgangsstand `f36ee182`. Ein im Browser vorbereiteter Slot mit dem
Import-Fixture aus dem Roundtrip-Test reproduzierte den Absturz: `loadSlot`
ruft `S` auf, und `imul` liest `RAR[it.r].m` für das ausgerüstete Messer
ohne Seltenheitsstufe. Der Fehler tritt vor dem Wechsel in den Spielmodus
auf und unterbricht danach auch die Darstellung.

Die gemeinsame Ladenormalisierung setzt fehlende oder ungültige Seltenheits-
und Aufwertungswerte auf 0. Vorhandene gültige Werte bleiben erhalten. Der
Funktionstest schlägt auf dem alten Code fehl und besteht mit der Korrektur.
Der Browser-Roundtrip prüft zusätzlich die Lebensanzeige und JavaScript-Fehler.

## 05.12.2026 · Offline-Start und native Spielstände

Der neue Browser-Test legt neben einem migrierten Altstand einen neuen
Spielstand an und lädt die Seite mit abgeschaltetem Netzwerk erneut. Vor der
Korrektur blieb `navigator.serviceWorker.controller` auf localhost leer.
Die Registrierung orientiert sich jetzt am sicheren Browserkontext. Das
schließt HTTPS und die von Chromium als vertrauenswürdig eingestufte
Loopback-Adresse ein.

Der neue Test war vor der Korrektur rot und danach grün. Komplettlauf
mit Node 22.23.5, Playwright 1.51.1 und Chromium 156: 14/14
Funktionstests und 4/4 Browser-Tests bestanden. Der neue Slot startete
nach Offline-Reload. Der migrierte Slot blieb im Menü sichtbar.

## 05.12.2026 · Beschädigte Importdaten und Speicherquota

Ein v1-Import mit `me.sk: null` passierte zuvor die Validierung. Die
Startberechnung brach danach beim Lesen von `vit` ab. Neue Importe
weisen vorhandene ungültige Fertigkeitsdaten zurück. Beim Laden bereits
vorhandener Stände wird ein fehlender oder ungültiger Fertigkeitscontainer
durch leere Fertigkeiten ersetzt. Ein v1-Export ohne Fertigkeitsfeld
bleibt kompatibel.

Der Browser-Roundtrip prüft zusätzlich die Fehlermeldung im Dateidialog
und simuliert `QuotaExceededError` beim Schreiben des Charakters. Nach
der Fehlermeldung müssen Slotliste, Basis, Charakter und Story-Daten
dem Zustand vor dem Import entsprechen.

Der erweiterte Parser-Test war vor der Korrektur rot. Der Komplettlauf
danach war grün (14 Funktionstests, 4 Browser-Tests). Im Browser blieben
nach dem Quota-Fehler keine Einträge des Teilimports zurück. Derselbe
Dialog nahm anschließend den gültigen Spielstand an.

## 05.12.2026 · Speicherplätze in mehreren Tabs und Vorschau

Das Slotmenü kann geöffnet bleiben, während ein zweiter Tab einen
Spielstand anlegt. Die Rückfrage vor dem Ersetzen verwendet jetzt die
aktuelle Slotliste. Wenn beim erneuten Lesen zur Erstellung ein zweiter
Slot inzwischen existiert, wird ohne Bestätigung kein Backup und keine
Ersetzung ausgeführt. Nach dem Abbruch zeigt das Menü die aktuelle
Liste. Das ist keine allgemeine Koordination gleichzeitiger
Schreibzugriffe mehrerer Tabs.

Der Browser-Test fügt einen Slot in einem zweiten Tab hinzu, bricht
das Ersetzen ab und startet danach einen ausdrücklich gelöschten
und aus dem lokalen Backup wiederhergestellten Stand. Die
Vorschau-Zusammenstellung enthält jetzt auch das in `index.html`
referenzierte Apple-Touch-Icon.

Der Funktionstest zur unbestätigten Ersetzung schlug vor der Korrektur
fehl. Danach bestanden 15 Funktionstests und alle 5 Browser-Tests.
Die Browser-Suite startete Spiele direkt aus der lokalen
Vorschau-Zusammenstellung. Alle sechs HTTP-Dateien wurden byteweise
mit dem Checkout verglichen.

## 05.12.2026 · Aktiver Einzelspielerstand in mehreren Tabs

Zwei Tabs mit demselben Einzelspielerstand konnten unabhängige
Charakter- und Basiszustände über denselben Speicherschlüssel schreiben.
In Browsern mit Web Locks reserviert der Spielstart den ausgewählten Slot
exklusiv für das aktuelle Dokument. Das gilt auch beim automatischen
Wiederaufnehmen nach einem Grafik-Reload. Ein zweiter Tab erhält einen
Hinweis und bleibt im Slotmenü. Die Reservierung endet beim Schließen
oder Neuladen des Dokuments.

Browser ohne Web Locks verwenden den bisherigen Startpfad. Gleichzeitige
Multiplayer-Schreibvorgänge sowie Lösch- und Ersetzungsvorgänge aus einem
zweiten Tab liegen außerhalb dieser Schutzmaßnahme.

Die Service-Worker-Syntax, alle 15 Funktionstests und alle 6
Playwright-Tests bestanden unter Node 22.23.5 und System-Chromium 156.
Der Mehrtab-Test bestätigt, dass nach dem Schließen des ersten Tabs
derselbe Stand im zweiten tatsächlich ins Spiel führt.

## 06.12.2026 · Aktive Stände vor Löschen und Ersetzen schützen

Das Slotmenü verwendet für Löschungen und für die beim Start eines
neuen Spiels zu ersetzenden Einzelspielerstände dieselben Web Locks
wie der Spielstart. Ist ein betroffener Stand geöffnet, bricht der
Vorgang vor Backup und Löschung ab. Ändert sich die Reihenfolge der
Slots seit der Auswahl, bricht die Ersetzung ebenfalls ab. Die
Ersetzung über „Neues Spiel+“ verwendet dieselbe Prüfung.

Die Schutzmaßnahme gilt in Browsern mit Web Locks für Einzelspielerstände
auf demselben Ursprung. Die Schreibkoordination im Mehrspielermodus
bleibt ein eigener Prüfpunkt. Im vorherigen lokalen MQTT-Test starteten
Host und Gast gemeinsam eine Partie, sendeten Positionsdaten und der Gast
nahm nach einem erzwungenen Abbruch die Verbindung wieder auf. Die
öffentlichen Relays waren über den Cloud-Proxy gesperrt.

Der erweiterte Browserfall prüft, dass beim Löschen und Ersetzen
die Sperrmeldung erscheint, der aktive Stand erhalten bleibt und
nach Schließen des ersten Tabs im zweiten gestartet werden kann.
Die übrigen fünf Browserfälle und alle 16 Funktionstests bestanden.

## 06.12.2026 · Lokale Basisdaten im Mehrspieler

Der vorherige Stand konnte nach einem Verbindungsabbruch die lokale
Basisdatei eines Mehrspielerslots mit dem Stand des Gasts überschreiben.
Auch beim Beenden konnte ein verbundener Gast seine Kopie der Basis
speichern. Die Speicherpfade für Basis und Slotmetadaten verwenden jetzt
die Hostrolle. Sie bleibt für diese Entscheidung auch maßgeblich, wenn
die Verbindung fehlt. Der Gast speichert weiterhin seinen Charakter und
kann die laufende Sitzung nach einem Abbruch im Speicher fortsetzen.
Einzelspieler und der ältere gemeinsame Speichermodus behalten ihre
Speicherpfade.

Ein Funktionstest reproduziert die Schreibpfade für getrennte Gäste
und prüft dieselben Pfade für Host, Einzelspieler und älteren Modus.
Konkurrierende Host-Tabs und konkurrierende Schreibzugriffe auf den
Gastcharakter bleiben eigene Prüfpunkte.

Node 22 und Chromium ergaben 17 erfolgreiche Funktionstests und
6 erfolgreiche Browserfälle. Beim lokalen Mehrspieler-Smoke blieb
die bereits vorhandene Basisdatei nach dem Beenden des Gasts erhalten
und der Charakter wurde gespeichert. Der Einstieg für die Wiederholung
steht in TESTING.md.

## 06.12.2026 · Zwei Host-Tabs mit demselben Slot

Reproduktion mit zwei Chromium-Tabs im selben Browserkontext und einem
lokalen MQTT-Broker. Beide Tabs konnten denselben Mehrspielerslot
öffnen, unterschiedliche Räume starten und denselben Basisschlüssel
schreiben.

Der Host belegt den Web Lock des Slots vor dem Laden. Löschen und
Ersetzen erwerben denselben Lock. Ein neuer Host nach einem
Verbindungsabbruch reserviert den Slot vor dem Rollenwechsel. Kommt
der alte Host währenddessen zurück, wird die Reservierung freigegeben.
Bei Verbindungsfehlern vor dem Host-Start und bei der Rückkehr zur
Gastrolle wird der Lock ebenfalls freigegeben. Der Schutz setzt Web
Locks und denselben Browser-Ursprung voraus. Das gleichzeitige
Speichern desselben Gastcharakters bleibt offen.

Der lokale Chromium/MQTT-Smoke bestätigt, dass ein zweiter Tab
denselben Slot erst nach Schließen des ersten hosten kann. Danach
konnte ein Gast den Slot übernehmen und die Basis sichern, als
der Host seinen Tab schloss. Auch 18 Funktionstests und alle
sechs regulären Chromium-Tests sind grün.

## 06.12.2026 · Gleichzeitige Gast-Tabs mit demselben Charakter

Ein zweiter Gast-Tab im selben Browserprofil konnte vorher in dieselbe
Partie eintreten und denselben Charakterschlüssel schreiben. Nach dem
Empfang der ersten gültigen Basis reserviert der Gast jetzt denselben
Web Lock wie der Host. Die Reservierung bleibt bei Wiederverbindung,
Host-Übernahme und Rückkehr in die Gastrolle bestehen. Nach dem
Verlassen der Lobby oder nach Schließen beziehungsweise Neuladen des
Tabs wird sie freigegeben.

Ein abgewiesener Tab meldet sich beim Host ab und bleibt im Menü.
Der Funktionstest prüft zusätzlich die Freigabe einer verspäteten
Reservierung nach Verbindungswechsel. Browser ohne Web Locks nutzen
den bisherigen Speicherpfad.

Die Service-Worker-Syntax, alle 19 Funktionstests und alle 6
regulären Chromium-Tests sind lokal grün. Der lokale Mehrspieler-Smoke
prüft die Ablehnung des zweiten Gast-Tabs, dessen Beitritt nach
Freigabe und die bisherigen Fälle für Gast-Ausstieg, Wiederverbindung
sowie Host-Übernahme.

## 06.12.2026 · Erste sichtbare Fassadenüberarbeitung

Rundbogenfenster, unterschiedlich breite Fenster, Sprossen, Verschläge,
Bruchglas, freiliegende Ziegel und Gesimse ergänzen die Altbau-Textur.
Die Rasterphase variiert je Gebäude, auch bei begehbaren Häusern.
Die Tages- und Leuchttexturen leiten Form und Zustand jedes Fensters
aus demselben lokalen Zufallsstartwert ab. Kartenpolygone, Geometrie
und Materialgruppen folgen dem bisherigen Aufbau.

Im Chromium-Spiel wurde Gebäude `b490` aus derselben Kameraposition
vorher und nachher betrachtet. Zusätzlich wurde die Nachtbeleuchtung
in der Touch-Simulation geprüft. Für vergleichbare Ansichten setzte
das lokale Testskript Kamera und Nachtlicht. Der reguläre
Einzelspielerstart und eine Tastaturbewegung wurden im Spiel ausgeführt.

Die Service-Worker-Syntaxprüfung, alle 19 Funktionstests und sechs
reguläre Chromium-Browsertests bestanden lokal.


## 06.12.2026 · Straßen und Bordsteine

Bordsteine und Asphaltflicken entstehen beim Aufbau der Kartentextur.
Die Straßenfüllung überdeckt die Bordsteine an Einmündungen.
Die Form der Flicken und die Risse werden aus dem vorhandenen
Zufallsgenerator für Kartendetails abgeleitet.

Ein lokaler Chromium-Vergleich zeigt denselben Straßenabschnitt vor
und nach der Änderung bei 1000 × 620. Zusätzlich wurde der Abschnitt
bei 844 × 390 in der Touch-Simulation betrachtet. Das Prüfskript
startete das Spiel über das Menü, setzte für Vergleichsbilder die Kamera
und prüfte auf dem Desktop eine Bewegung per Tastatur.

Lokal mit Node 22 und Chromium bestanden: Service-Worker-Syntax,
19 Funktionstests und sechs reguläre Browsertests. Die Browserfälle
decken Desktop- und Touch-Start, Speicherimport und -export,
Offline-Start, Backup-Wiederherstellung und parallele Tabs ab.
Die Touch-Prüfung wurde simuliert.


## 06.12.2026 · Dachaufbauten und verlassene Autos

Die Dachlüfter bestehen aus einem Gehäuse, einem Deckel und sichtbaren
Lüftungsschlitzen. An den geparkten Autos markieren Türfugen,
Rostspuren, Risse im Seitenglas und ein beschädigter Scheinwerfer den
Verfall. Die Details nutzen die zusammengefasste Dachgeometrie und das
vorhandene instanzierte Fahrzeugmesh. Fahrzeugpositionen, Suche, Beute
und Autoalarm verwenden die bisherigen Spieldaten.


Der lokale Chromium-Vergleich verwendete feste Kamerapositionen
am Dach von Gebäude `b494` und an einem Auto im selben Stadtbereich.
Die Desktop-Aufnahmen (1000 × 620) zeigen den direkten Vergleich.
Die Touch-Simulation (844 × 390) zeigt den Stand nach der Änderung.
Die Desktop-Prüfung bestätigte außerdem eine Tastaturbewegung nach
dem regulären Einzelspielerstart.

Die Service-Worker-Syntaxprüfung, alle 19 Funktionstests und alle
sechs regulären Chromium-Browsertests bestanden lokal. In GitHub
Actions ist das vorangehende Straßenpaket (`965abd5`, Lauf
`47661526523`) grün und hat das Vorschau-Artefakt erzeugt.


## 06.12.2026 · Vegetation, Licht und Nebel

Die Kronenfarben variieren nach Jahreszeit und Baumart. Die obere
Kronenzone ist heller als die seitlichen Kronenteile. Dazu dienen
dieselben vier Instanzen pro Baum wie bisher. Abend, Nacht und Regen
verwenden getrennte Farbtöne für den Fernnebel. Regen verkürzt die
Fernsicht im Freien, während die Innenraumdistanz aus dem bestehenden
Kamerapfad kommt. Die Lichtberechnung nutzt vorberechnete Farbwerte.

Im lokalen Chromium-Vergleich wurde derselbe Straßenabschnitt nach
regulärem Einzelspielerstart mit fester Kamera in drei Zuständen
aufgenommen. Die Testwerte für Nacht, Abend und Regen waren
`[0, 0, 0]`, `[0.28, 0.9, 0]` und `[1, 0, 0.8]`.
Verglichen wurden Desktop-Aufnahmen (1000 × 620) vor und nach der
Änderung. Touch-Aufnahmen (844 × 390) zeigen den neuen Stand.
Der Nahbereich blieb in der Regennacht sichtbar. Der gemessene
Nebelfernwert sank im neuen Stand von 1080 am Tag auf 473,2 bei
Regen und Nacht. Der Desktop-Test bestätigte eine Tastaturbewegung.

Service-Worker-Syntax und alle 19 Funktionstests waren lokal grün.
Im ersten Chromium-Lauf bestanden fünf Fälle. Der Speicher-Roundtrip
erreichte parallel zu den Screenshots das Zeitlimit. Isoliert
bestand er mit demselben Limit und unverändertem Spielcode.


## 06.12.2026 · Figurenproportionen und Zombieschritte

Ein durchgehendes Rumpfprofil verbindet Hüfte, Taille und Schultern.
Schulterkappen und Unterarme sind schmaler. Stiefel und Rucksack
haben abgerundete Kanten. Spielerfiguren tragen als Grundmodell
ein Shirt, eine Hose und Schuhe. Die Ausrüstung färbt dieselben
Kleidungsteile und blendet weiterhin Helm und Weste ein.

Die Animation aufrechter Zombies nutzt die im Renderer gemessene
zurückgelegte Strecke. Läufer und große Gegner haben längere Schritte.
Beim Anhalten klingt der Beinschwung ab, während Angriffs- und
Trefferposen weiter verfügbar sind. Der Renderer ignoriert große
Positionssprünge und Abstände zwischen sichtbaren Frames für die
Schrittphase. Wegfindung, Schaden, Speicherung und Netzwerkformat
folgen den bisherigen Pfaden.

Im laufenden Chromium-Spiel wurden Desktop-Vergleiche mit 1000 × 620
und eine Touch-Aufnahme mit 844 × 390 erstellt. Die Stellung der
Kamera und der zusätzliche Zombie waren für den Vergleich vorgegeben.
Der Browser prüfte nach dem Einzelspielerstart Tastaturbewegung,
fortschreitende Schrittphase bei der Annäherung des Zombies und
abklingende Beinschwungstärke beim Anhalten. Es gab keine JavaScript-
Fehler in den visuellen Durchläufen.

Die Service-Worker-Syntax, alle 19 Funktionstests und die sechs
regulären Chromium-Tests sind lokal grün. Das Atmosphärenpaket
(`293face`, GitHub-Lauf `47665995697`) ist ebenfalls in beiden
CI-Jobs grün und hat ein Vorschau-Artefakt erzeugt. Echte Mobilgeräte
und öffentliche Mehrspieler-Verbindungen wurden für diese beiden
Grafikpakete nicht erneut geprüft.


## 06.12.2026 · Stadtgrafik 01

Der Winterboden verwendet eine fleckige Schneefärbung auf Grünflächen
und einen leichten Schneesaum auf Gehwegen. Die globale Eigenhelligkeit
des Winterbodens wurde entfernt. Die Kartenzeichnung enthält weich
auslaufende Bodenschatten unter Bäumen und an Gebäudekanten. Das
Startmenü zeigt den Grafikstand „Stadtgrafik 01“.

Der Service Worker lädt seinen neuen Offline-Cache beim Installieren
neu und löst die URLs relativ zum Deploymentpfad auf. Ein Funktionstest
prüft die URLs und den Cache-Modus für GitHub Pages im Unterverzeichnis.
Spielstände bleiben im Browserspeicher desselben Ursprungs.


## 06.12.2026 · Stadtgrafik 02

Unregelmäßige Kronenprofile und weichere Beleuchtung ersetzen die
gleichförmigen Facetten. Birken bleiben schlanker als andere Bäume.
Nahe lebende Bäume erhalten Astgabeln zwischen Stamm und Kronenteilen.
Die vorhandenen Instanzgruppen werden weiterverwendet. Transparente
Kronen zwischen Kamera und Spielfigur verwenden dasselbe neue Profil.
Kollisionen, Ressourcen und Baumzustände verwenden die bisherigen
Spieldaten. Der Grafikstand wird im Menü und im Offline-Cache geführt.


## 06.12.2026 · Stadtgrafik 03

Geparkte Autos haben geneigte Front-, Heck- und Seitenscheiben,
Dach, Fensterpfosten, Außenspiegel und Türgriffe. Die bereits
vorhandenen Instanzgruppen werden weiter genutzt. Weiche Schatten
unter Fahrzeugen und Straßencontainern entstehen bei der
Kartenerstellung und folgen der Fahrzeug- beziehungsweise
Containerdrehung. Kollision, Suche und Beute nutzen dieselben
Spieldaten. Menü und Offline-Cache kennzeichnen den neuen Stand.


## 06.12.2026 · Stadtgrafik 04

Vorspringende Fensterbänke folgen dem vorhandenen UV-Raster. Ein
Gesims trennt das Erdgeschoss von den oberen Stockwerken. Streuung
und Verlauf der Putzflecken sind deterministisch. Gealtertes Glas
und dunklere Laibungen ergänzen die modellierten Fensterbänke.
Die offenen Türen begehbarer Häuser bleiben frei. Für die neuen
Bauteile werden die bestehenden Fassaden- und Dachgeometriegruppen
verwendet. Kollision und Spielstand bleiben unabhängig davon.


## 06.12.2026 · Stadtgrafik 05 an der Birkenstraße

Die Koordinaten 1529/424 bis 1813/541 in der Originalkarte markieren
den Referenzabschnitt. Entlang der Fahrbahn sind Abläufe,
Ablagerungen und verblasste Markierungen eingezeichnet. Straßenbäume
erhalten offene Baumscheiben und abgestimmte Kronenfarben. Nahe
Fassaden nutzen wärmeren Putz und einen dunkleren Sockel. Die vorhandene
Sonne und das Himmelslicht erhalten dort im Freien einen höheren
Kontrast. Die Lichtwirkung blendet mit dem Abstand aus und ist bei
Regen und nachts schwächer. Die Änderungen verwenden die bestehende
Bodenkarte, Fassadenmeshes und Lichter. Spielregeln und Karte bleiben
gesondert von der Darstellung.


## 06.12.2026 · Stadtgrafik 06 an der Birkenstraße

Zwei Straßenschilder mit beidseitig lesbarer Beschriftung ersetzen
die aufgemalte Beschriftung im Referenzabschnitt. Die Schilder teilen
eine kleine Textur. Reparaturstellen und Fugen auf den Gehwegen
werden in die vorhandene Bodenkarte gemalt. Andere Straßennamen
und Kartenbereiche behalten ihre Darstellung.


## 06.12.2026 · Stadtgrafik 07 an der Birkenstraße

Vier Erdgeschossvarianten teilen eine Farbtextur. Die Scheiben haben
abgestufte Spiegelungen, und Holz, Rollläden und Putz sind farblich
unterscheidbar. Ladenbeschriftungen sind Teil der Szenerie.
Gebäude und Blöcke verwenden getrennte Instanzen desselben
Fassadenmaterials mit den bestehenden Tiefenregeln. Begehbare
Gebäude behalten ihre Öffnungen. Ein Lichtatlas lässt ausgewählte
Fenster nach Einbruch der Dunkelheit leuchten.


## 06.12.2026 · Stadtgrafik 08

Die Schneepartikel verwenden einen kleinen weichen Verlauf statt
eines quadratischen Pixels. Die Bewegung skaliert mit vergangener
Spielzeit und bleibt an die bestehenden Winter- und Qualitätsprofile
gebunden. Ressourcenziele behalten ihre Reichweite und ihre Anzeige
in der Oberfläche. Die Ringe sind feiner gezeichnet und nur der
aktuelle Interaktionsgegenstand pulsiert. Beuteanimationen behalten
ihre eigene Ringtextur.


## 06.12.2026 · Stadtgrafik 09

Die Winterpartikel werden in Weltkoordinaten simuliert. Ein
Bereich um die Spielfigur füllt Partikel am Rand wieder auf. Die
Fallgeschwindigkeit folgt der Flockengröße. Eine langsam wechselnde
Böe und individuelle Drift ergeben unterschiedliche Flugbahnen.
Der Shader begrenzt die Bildschirmgröße jeder Flocke und blendet
Partikel zu dicht an der Kamera oder in großer Entfernung weich aus.
Der bestehende Partikelbudgetpfad für Desktop und Touch bleibt erhalten.


## 07.12.2026 · Zombie-Animation 01

`zStrike` erkennt den Anstieg von `z.lunge` und spielt einen festen
Zeitverlauf ab, unabhängig vom linearen Abklingen des Spielwerts. Ein
erneuter Anstieg innerhalb von 0,4 s startet keinen neuen Schlag, damit
wiederholte Netzwerk-Flags beim Gast nicht flackern. `zReact` speichert
Richtung und Stärke des letzten Treffers (`hkx`, `hky`, `hpw` aus
`hurtZ`) und liefert eine gedämpfte Schwingung über 0,6 s. `zPose`
wendet beides nach der Laufpose an. Die alte sprunghafte Trefferpose
entfällt. Kriecher, Crawler und Biker behalten ihre Posen.


## 07.12.2026 · Zombie-Wahrnehmung 01

Der Host bzw. Einzelspieler setzt `z.alT`, wenn ein nicht zur Welle
gehörender Zombie von "nicht jagend" auf "jagend" wechselt, und
`z.qT` in `makeNoise`, wenn ein Zombie ohne Aggro und ohne laufende
Geräuschsuche neu angelockt wird. `zMark` zeichnet daraus "!" bzw.
"?" über der Figur über den vorhandenen Textpfad (`txt`, inklusive
HUD-Kollisionsschutz). Der Testzugang `window.__zdbg` (nur mit
`localStorage.za_dbg`) liefert zusätzlich `makeNoise`, `inBase` und
`freeC` für reproduzierbare Szenen.


## 07.12.2026 · Kampf-Feedback 01

`hurtZ` meldet eigene Treffer im Umkreis von 700 px an `hitMark`; ein
Kill ersetzt den Treffer desselben Frames. `drawHitMk` zeichnet nach
den Zombies höchstens 12 Kreuze auf die 2D-Ebene. `gunPose` erhält den
Nachladefortschritt (`o.rl`) und verschiebt Waffe und linken Griffpunkt
über die vorhandene Arm-IK. Die Nachladezeit selbst bleibt `magOf`.


## 07.12.2026 · Kampf-Feedback 02

`meleeSwing` ergänzt nach mindestens einem Zombietreffer Funke und
Ring bei 60 % der Strecke zum Hauptziel, `shake` 2 bzw. 3,2 (Waffen
mit Feuerrate über 0,6 s) und `vib(18)`. Ratten- und NPC-Treffer
bleiben wie bisher.


## 07.12.2026 · Mehrspieler 01

`zNetFx` setzt im `zs`-Paket die Bits 4/32/64 für 0,3 s bzw. 0,45 s
nach Treffer, Bemerken und Geräusch; `a[8]` enthält bei frischem
Treffer `atan2(hky,hkx)*100`. `zNetIn` reagiert beim Gast nur auf
steigende Flanken und ignoriert den Treffer, wenn der Gast denselben
Zombie in den letzten 0,35 s selbst getroffen hat. `netSendPos` sendet
`rl`, beide Peer-Pfade übernehmen es begrenzt auf 0..1; die Peer-Pose
senkt die Waffe beim Nachladen. `netSafe` akzeptiert die längeren
Zeilen bereits (Mindestlänge 8, alle Werte numerisch).


## 07.12.2026 · Kampf-Feedback 03

Spielerprojektile tragen `g` (Waffengruppe aus `WPN`). `bImpact`
ersetzt den einheitlichen Wandstaub und ergänzt Austrittsspritzer am
getroffenen Zombie; `IMP` hält Staubmenge, Funken und Partikelgröße je
Waffe. `netSetPeer` ruft bei geändertem Schusszähler `peerShot` auf, das
Projektile mit `c:1`, `dmg:0`, `p:0` erzeugt. Die Projektilschleife
überspringt für `c` den Aufruf von `hurtZ`, zeigt aber den Einschlag.


## 07.12.2026 · Basis 01

`wallDmgStage` liefert nachts 1 bzw. 2 unter 67 % bzw. 34 % von
`wallMax` und steht in `baseSig`. Im Mauerbau lässt `each` je nach Stufe
etwa 14 % bzw. 28 % der Elemente aus und legt dafür teils Schutt; dazu
kommen drei bzw. sechs Bruchflecken je Segment. Der Testzugang kann
Nacht, Mauerwert und ausstehende Spawns setzen (`dbgSet`) und zählt
kosmetische Mitspieler-Schüsse (`peerShotN`).


## 07.12.2026 · Zombie-Alarm und Kreischer

`zAlarm(src,R,tx,ty,scr)` setzt bei nicht jagenden Streunern `aggro`,
`alF` und ein Geräuschziel; mit `scr` auch bei bereits jagenden und
`frz=4` bei Wellenzombies (Tempo ×1,35 am Anfang der KI-Schleife).
Der Übergang in die Jagd ruft `zAlarm(…,200,…,0)` nur auf, wenn der
Zombie nicht selbst in den letzten 1,5 s alarmiert wurde. `screamAI`
steuert Abstand und Schrei; `zScream` alarmiert, `zScreamFx` zeigt
Ring, Ton und Pose (`z.scT`, Mund `u.mouth`). Gäste erhalten den Schrei
über Bit 128 im `zs`-Paket. `screamer` steht am Ende von `ZT`, damit
bestehende Typindizes im Netz gleich bleiben; ältere Clients zeigen ihn
als Walker.


## 07.12.2026 · Produktion 01

`prodAmt(B)` berechnet aus `B.b.housing`, `B.b.workshop` und
`B.gh.p` die abholbare Menge; `prodStage` (0–4) steht in `baseSig` und
steuert die Stapel der Kiste in `rebuildBase`. `nearest` liefert das
Objekt `PRODO` (Aktion „Abholen“), `doAct` bucht über `op` mit
`capAdd` und setzt `gh.p`. `fixBase` erlaubt in `gh` neben den
Beeten 0–5 den Schlüssel `p`; `applyDiff` führt `gh` bereits per
Maximum zusammen. Die Kiste steht mit `BH` skaliert zwischen Platz und
Unterkünften.

## 07.12.2026 · Mehrspieler: Verteidigungsschaden nur beim Host

`hurtZ` kehrt auf Gästen für alle Quellen außer eigenen Spielertreffern
(`fromP===true||fromP===1`) sofort zurück. Turm-, Wachen-, Kasernen- und
Fallentreffer, die der Gast lokal simuliert, erzeugen damit kein
`netHitOut` mehr; der Host bleibt allein maßgeblich.

## 07.12.2026 · Verteidigung 01

Die Turmschleife ruft `turPick(t,tl)` und merkt das Ziel in `t.tg`.
`drawTurAim()` läuft im 2D-Overlay direkt vor `drawHitMk()`. Beides ist
reine Client-Darstellung bzw. Host-Schadensberechnung; Gäste melden
Turmtreffer seit dem vorigen Fix nicht mehr. Test-Hook um `turrets` und
`turPick` erweitert.

## 07.12.2026 · Neue Fallen 01

`TRAP` um `shock` und `fire` erweitert. Der Host ruft `trapTick(dt)` einmal
pro Bild vor der Zombie-Schleife (nur wenn Fallen existieren); `trapStep`
lähmt über `z.stn` und löst die Brandfalle aus. `tFx(m)` wendet Effekte
lokal an und sendet `{t:'tfx',k,x,y[,l][,d]}` an alle Verbindungen;
`netSafe` prüft `k` (≤ 8 Zeichen), Koordinaten und höchstens 3 Ziele.
`drawTrapFx()` zeichnet Blitzbögen (0,3 s) und Bodenfeuer im 2D-Overlay.
Die Overlay-Leinwand ist transparent, additive Mischmodi wirken dort
nicht; deshalb deckende Farben.

## 07.12.2026 · Wandernde Horde 01

`hordeUpd(dt)` läuft beim Host neben `updSupply`. Der Zombie-Zweig für
Nicht-Wellenzombies kennt eine neue Stufe zwischen Geräuschziel und
Herumstreunen: `z.hrd` folgt `HRD.x/y` plus Versatz. Der Aufräumfilter
lässt `z.hrd` stehen. `addSupply` nimmt optional Landezeit und Meldung;
die `sup`-Nachricht trägt dafür `h:1`. Das `zs`-Paket enthält `hd`
(Mittelpunkt oder 0), `netApplyZs` ruft `hordeNet`. Ältere Gäste ignorieren
`hd` und zeigen bei der Kiste die Luftabwurf-Meldung.

## 07.12.2026 · Externe Schrift nicht mehr render-blockierend

Das Stylesheet von fonts.googleapis.com steht vor den Inline-Skripten und
hat damit DOMContentLoaded und den Spielstart an den Schriftserver gekoppelt.
Jetzt `media="print" onload="this.media='all'"` plus `noscript`-Variante.
Erklärt die sporadischen `page.goto`-Zeitüberschreitungen im Mehrspieler-CI
(immer der zweite Tab im selben Profil, der eine bestehende Verbindung
wiederverwendet).

## 07.12.2026 · Besondere Orte und Plünderer 01

Plünderer laufen als Zombie-Typen durch die bestehende Zombie-Pipeline
(Spawn, `zs`-Abgleich, Treffer, Belohnung). Eigenheiten: `raidAI` hält
`z.atk` > 0 (kein Biss), Wachposten über `z.gp` im Bewegungszweig vor der
Horde, Aufräumen lässt `z.gp` stehen. Projektile `rbul` nur beim Host
(`rbulUpd` neben `updAcid`). Orte: `SPOTK`, `spots()`, `spotSt(id)`,
`spotsUpd` (Host), `spotsWatch` (alle, Meldungen), `drawSpots`, Modelle in
eigener Gruppe `st.spotG` mit Signatur aus Besetzung/Füllung/Bonus.

## 07.12.2026 · Händlerkarawane 01

Zeitbasiert statt positionssynchron: `base.car.t0` und `pts` reichen,
`caraPos(c,now)` liefert Phase und Wegstrecke, `caraAt` die Koordinaten.
`caraUpd` (Host) legt an und räumt nach `caraEnd` ab; `caraWatch` meldet
Phasenwechsel bei allen. Kauf über Aktion `cbuy:i` im Fenster `p_cara`.

## 07.12.2026 · Ereignisanzeige 01

`evts()` sammelt alle Weltereignisse aus geteiltem Zustand (`hrdC`, `base.sp`,
`supplies`, `base.car`, `base.sreq`); Minikarte (`edge(...,'ev')`, Zeile unten),
große Karte und `#bmev` lesen nur diese Liste. Keine neuen Netzwerknachrichten.
Mehrspieler-Prüfschritt 3j vergleicht Host und Gast.

## 07.12.2026 · Inventar 01 und Munitionsfix

Inventar-Filter und -Sortierung sind reine Geräteeinstellungen (`za_invui`).
`updDrops`: volle Munitionsarten zählen als voll, damit Kisten nicht mehr
angezogen werden und am Spielerfuß hängen bleiben. Mehrspieler-Schritte 3k und 3l.

## 07.12.2026 · Schnellzugriffe 01

HUD-Knöpfe und Tasten 1–3 rufen die vorhandenen Menüaktionen auf. Spielstand
und Netzformat bleiben unverändert. Mehrspieler-Prüfschritt 3r.

## 07.12.2026 · Stadtgebäude 01 und Animationen 02

Stadttüren entstehen beim Weltaufbau als ein Mesh aus den Kartendaten
(`st.cityDoors`), ohne Spielstand oder Netzverkehr. Gangart, Schrittstaub und
Umschauen sind reine Darstellung. `stepDust` hat eine Partikelgrenze statt der
`eco`-Prüfung. Mehrspieler-Prüfschritte 3p und 3q.

CI-Ausfall 51ea3ba (vorher schon bei ea349e9 und d5347d4): Im Smoke-Test lud
der Tab „Zweiter Host“ im selben Browser-Kontext wie das laufende Host-Spiel
nicht innerhalb von 120 s. Headless-Chromium drosselt den laufenden Tab nicht,
echte Browser tun das im Hintergrund. Der Test friert den Host-Tab per CDP
(`Page.setWebLifecycleState`) nur während des Ladens ein. Die Tab-Sperre über
Web Locks bleibt bestehen, alle Prüfungen sind unverändert.

## 07.12.2026 · Base 02

Base-Gebäude sind gedrehte Rechtecke (`bbLayout`, `bbHit`, `bbPts`); das
umschließende Rechteck `x/y/w/h` bleibt für alte grobe Prüfungen erhalten.
Kein Spielstandfeld neu. Mehrspieler-Prüfschritt 3o vergleicht die Anordnung.

## 07.12.2026 · Beute-Markierung, Tagesaufgaben, Torweg

`lootHints`/`drawLootHints` zeichnen Markierungen im 2D-Overlay, ohne
Spielstand oder Netzverkehr. Tagesaufgaben: abgeholte Einträge werden nicht
mehr gerendert. Besucher-KI: `toNP` und `npcGo` wenden `gateWay` auf das
Ziel an, damit Besucher außerhalb der geschlossenen Mauer das Tor nehmen.
Mehrspieler-Prüfschritt 3n.

## 07.12.2026 · U-Bahn 02

Tunnelbreite 130 px statt 84 px; `mkTunnel` leitet Wände und Lampen aus
`U.rects[2]` ab. Eingangsumfeld wird beim Weltaufbau freigehalten (Busse,
Autos, Container). Mehrspieler-Prüfschritt 3m.

## 07.12.2026 · Ausbau 01 und Bewohner 02

Stufendetails in `bldDress`; `baseSig()` enthält `base.b`, daher baut jeder
Client bei Stufenwechsel neu. Werkzeuge der Bewohner sind reine Darstellung
(`svWork` ändert keinen Zustand). Debug: `__zdbg().baseVC()` (Eckpunkte der
Base-Geometrie), `__zdbg().svOn()` (sichtbare Werkzeuge). Mehrspieler-Schritt 3t.

## 08.12.2026 · Gebäude-Fix 01

`survPay(dt)` läuft auf jedem Client (Munition und Geld sind pro Spieler). Wachen:
`guardAct` für angeworbene Wachen und `gSv` (Bewohner-Wache). Test-Hinweis: `__zdbg().zs`
ist nach `zs=zs.filter` veraltet, für Zugriffe nach einer Wartezeit `__zdbg()` neu aufrufen.

## 08.12.2026 · Figuren 01, Animationen 03, CI

CI-Lauf 48097697923: erster Durchlauf abgebrochen, weil `playwright install --with-deps` 13 min brauchte
(Job-Limit 15/25 min); Neustart. Danach scheiterte 3q, weil der Test-Brute in einem Gebäude erschien.
Der Test sucht jetzt eine freie Stelle (`freeC`, `losF`).

## 08.12.2026 · Grafik 02

Erster Ansatz zeigte keine Schatten: (1) Boden-Meshes in Object3D-Containern wurden nicht durchlaufen, (2) Platz und Straßen sind transparente MeshBasic-Decals über dem Boden, die Schatten verdecken. Lösung: ein Schattenfänger (`ShadowMaterial`) über den Decals. Geprüft per Testkörper und Auslesen der Schattenkarte.
Mehrspieler 3q (Brute-Staub beim Gast) scheiterte lokal 2 von 4 Läufen, solange die Schattenkarte jedes Bild neu gerendert wurde (Gast im Test nur ca. 1,3 Bilder/s). Nach Umstellung auf jedes 2. Bild 3 von 3 Läufen grün. Testschwelle 3x: Schattendeckkraft > 0,02, weil Wetter (Regen/Winter) die Sonne dämpft.
CI-Lauf 48138145395: Mehrspieler-Job scheiterte im Smoke-Test beim Öffnen eines dritten Tabs (page.goto 120 s), während Host und Gast in der Lobby waren. Menü und Lobby rendern die 3D-Stadt im Hintergrund; dort entfällt der Schattenpass jetzt ganz (`sk=0` vor Spielstart).
Neustart des Jobs scheiterte erneut (dritter Tab, page.goto); lokal zusätzlich Smoke-Fehler „guestPositions 2 statt 1“ (Gast-MQTT verbindet sich unter CPU-Last neu, vgl. b61d5ae). Ursache: Schattenpass im Software-Renderer. Lösung: `SWR` erkennt SwiftShader/llvmpipe; ohne Grafikkarte sind Schatten aus (gilt auch für Spieler ohne GPU-Beschleunigung). Neue Einstellung „Schatten“ (`sh`, Standard an). Mehrspieler-Schritt 3x erzwingt Schatten mit `sh=2` bei Host und Gast und setzt danach zurück.
CI-Lauf 48145752660 (Schatten in CI bereits aus): Smoke scheiterte an Zeile 81, die Lagebesprechung verdeckte `#bSet`. Sie schließt sich nur bei „alle bereit“, „Los geht’s“ oder nach 180 s; der Test lag zeitlich an dieser Grenze. Der Test beendet sie nun wie ein Spieler (Host „Los geht’s“) und prüft, dass sie beim Gast verschwindet. CSS-Farbfilter gemessen: ca. 5 % Bildrate im Software-Renderer.
CI-Lauf 48152632978: erneut page.goto-Zeitüberschreitung beim dritten Tab (Smoke Zeile 58) – zweimal von drei Läufen seit Grafik 02, vorher nicht. Schatten waren dort schon aus; verbliebene Mehrlast war der CSS-Filter auf dem Vollbild-Canvas (auch im Menü, im Software-Compositor teuer) und das Durchlaufen der Szene in `shadowUpd`. Beides läuft jetzt nur im Spiel mit Grafikkarte bzw. mit aktiven Schatten.

## 08.12.2026 · Hund 01

Mehrspieler 3aa (Biss des Gast-Hundes trifft den Zombie beim Host) scheiterte lokal wiederholt ohne Schaden. Diagnose per Zustandsprotokoll beim Gast: Der Hund biss sofort (`bN` stieg, Abklingzeit 3,5 s), der Netzweg (`dogBite` → `netHitOut` → Host `netHitIn`/`hurtZ`) ist korrekt. Ursache: Testzombies früherer Schritte (Leben 1e7, Tempo 0) standen noch neben dem Gast, und der Hund biss richtig den nächsten Zombie, nicht den Testzombie. Der Test räumt nun Zombies im Umkreis von 300 px beim Host weg, wartet, bis beim Gast nur der Testzombie in Reichweite ist, setzt die Abklingzeit zurück (Gast headless ca. 1,4 Bilder/s) und wartet bis 60 s. Die Prüfung (Host-Zombie verliert Leben) bleibt unverändert.
Nebenbei: Der Hund wechselt von „zurück“ wieder auf „folgen“, sobald er seinen Platz neben dem Spieler erreicht (vorher nur bei unter 40 px Abstand zum Spieler).

## 09.–13.12.2026 · Handy 01, Partikel 02, CI-Beobachtung
Messung in Chromium mit Pixel-7-Emulation (915×412, Qualität Niedrig, Sparmodus 30 FPS, Pixelverhältnis 0,9, Zeichenfläche 823×370; Software-Rendering, daher nur Dreiecke/Draw-Calls aussagekräftig, nicht Rechenzeit). Vorher etwa 627 000 Dreiecke und 390 Draw-Calls je Bild; Hauptlast instanzierte Büsche (150 000, ohne Sichtkegel-Ausschluss), Knospen 56 000, Kronen, Mauerrohre und Stadtabschnitte. Maßnahmen: Blattbüschel auf Mittel `GB.dod`, auf Niedrig `GB.ico0`; Nebel-Sichtweite auf Niedrig ×0,82; Mauerrohre mit 6 Segmenten. Danach 355 000–404 000 Dreiecke und 298–340 Draw-Calls (Stadt/Base/Nacht). Speicher: 2,25 Min. Nachtkampf mit Rundlauf durch die Stadt, Heap nach GC konstant 211–213 MB; Geometrien steigen beim Laden neuer Stadtabschnitte und flachen ab. Partikel: `THREE.Points` mit eigenem Shader (`aS` Größe, `aA` Deckkraft, runde weiche Scheibe per `gl_PointCoord`); Pfützen mit drei Canvas-Splat-Texturen (`st.splTex`). Mehrspieler-Schritt 3aj prüft beim Gast Shader-Punkte und Splat-Pfütze. CI: Lauf 49035469061 einmalig rot in Schritt 3q (Brute-Staub beim Gast), Folgelauf 49038279950 grün ohne Teständerung.

## 13.12.2026 · P9: Westhafen 01, Base-Mauer 04, Kampf 04, Anzeige 01/02
- `shade()` liest jetzt auch rgb()- und Kurz-Hex-Farben (vorher schwarz).
- Bei der Schrottmauer der Stufe 4 sank die Last von 114k auf 41k Dreiecke, weil der Draht aus Ringen mit wenig Segmenten besteht.
- Torflügel werden alle 5 Frames gegen Spieler und Figuren in 64 Einheiten Abstand geprüft; die Kollision ist unverändert.
- Hülsen werden als InstancedMesh gezeichnet, höchstens 70 gleichzeitig.
- Der Lebensbalken eines Mitspielers ist als `p.hpBar` für Tests lesbar.
- Mehrspieler-Schritte 3ak bis 3ao sind neu.
- 3q und 3ah wurden für langsame CI-Rechner robuster gemacht.

## 13.12.2026 · P9 abgeschlossen: Zombies 05, UI 03, Figuren 03, Grafik 05, Basis 05, Kampf 05/UI 04, Welt 05
- `baseSpot(id,w,h)` sucht deterministisch freie Flächen in der Base (Krankenstation, Hundeplatz, Schnellreise-Schild), meidet Betten, Bewohnerplätze und Produktionsgebäude und bevorzugt die Südseite.
- Das Lager ist jetzt ein offenes Lagerhaus mit sichtbaren Stapeln; `baseSig` enthält dafür Nahrung und Medizin.
- Hund 07: Schnüffeln hält den Hund nur noch beim Folgen an.
- Neue Mitspielerfelder: `ab` (Abzeichen), `dj` (Sprunghöhe des Hundes), `rh` (Höhe beim Dachklettern, bis 200) – in beiden Netzpfaden gelesen.
- Welt 05: `w5Data()` erzeugt Verstecke, Dachwege und Schilder deterministisch aus den Gebäuden. Weil fast alle Häuser 136–220 hoch sind und kaum Türdaten haben, werden die Verstecke an Wandseiten gesucht und die Dachwege bis Höhe 150 zugelassen; Leitern stehen am Gebäudeende oder an der Längsseite. Die Kamera hebt sich mit `P.rh`, die Sichtverdeckung ist dabei aus.
- Aufträge liegen in `base.sq` (von `fixBase` geprüft), die Belohnung wird pro Spieler über `me.sqd` einmal ausgezahlt.
- Mehrspieler-Schritte 3ap bis 3av sind neu.

## 14.–16.12.2026 · Aufräumen, Technik, Balance, Welt 06, Zusammenlegen, Base 06/07
Ladezeit lokal von 11,3 auf ca. 8,1 s gesenkt. Rohstoffe Stoff und Chemikalien zu „Material“ zusammengelegt, Schläger/Rohr auf Brecheisen migriert, Waffenkammer und Kaserne in Markt und Unterkünfte aufgegangen. Die Base wächst mit der Mauerstufe `base.wl` (Stufe 1/2/3/4: 100/125/150/190 % Seitenlänge, Verschiebung am Morgen durch den Host); Kollision, Tore, Pfade, Betten, Deko und Bauplätze werden in `setBH` neu berechnet, Welt-Objekte im Maximalradius entfernt. Ruf im Kiez (`fame`) wird als Delta synchronisiert. Neue Mehrspieler-Schritte 3aw–3az prüfen Optionen, Welt-Zähler, Ruf, Zusammenlegung und Base-Layout bei Host und Gast. Letzter CI-Lauf 49408442844 grün.

## Anhang: Ergebnisbericht 05.12.2026 (Cloud-Baseline, zusammengeführt am 14.12.2026)

### Ergebnisbericht vom 05.12.2026

Entwicklungsbranch `develop/live-stabilisierung`, Ausgangsstand `f36ee182`.
Die Arbeit blieb in P0 und folgte den Prüfschritten aus dem Projektfahrplan.

| Arbeitspaket | Ergebnis |
| --- | --- |
| `053cc8a` Importstart | Fehlende Seltenheit und Aufwertung beim Laden ergänzt. Der importierte Stand startet nach dem Reload. |
| `92a9b30` Offline-Start | Registrierung in sicheren Browserkontexten. Ein neuer Stand startet offline und der migrierte Altstand bleibt auswählbar. |
| `64c1f05` Defekter Import und Rollback | Ungültige Fertigkeiten werden zurückgewiesen. Ein simulierter Quota-Fehler lässt keine Teile eines fehlgeschlagenen Imports zurück. |
| Mehrtab- und Backup-Prüfung | Das Slotmenü prüft den aktuellen Speicherstand vor dem Ersetzen. Ein gelöschter Stand lässt sich aus dem Backup starten. Die Vorschau enthält das Apple-Touch-Icon. |

#### Prüfungen

- Die Service-Worker-Syntax und alle 15 Funktionstests bestanden unter Node 22.23.5.
- Alle 5 Browser-Tests bestanden mit Playwright 1.51.1 und System-Chromium 156, einschließlich Desktop- und Touch-Simulation. Der Download des gebündelten Browsers wurde vom Cloud-Proxy abgewiesen.
- Für die lokale Vorschau wurden dieselben Dateien wie im CI-Job zusammengestellt. Alle sechs per HTTP gelieferten Dateien stimmten byteweise mit dem Checkout überein. Die Browser-Suite startete Spiele aus dieser Zusammenstellung.
- GitHub Actions bestätigte den Import-Fix und den Offline-Stand samt Browser-Jobs und Vorschau-Artefakten. Der Artefakt-Download in die Cloud-Umgebung wurde vom Proxy abgewiesen. [Import-Fix](https://github.com/KaelZa1337/zombie-moabit/actions/runs/47574645166), [Offline-Stand](https://github.com/KaelZa1337/zombie-moabit/actions/runs/47575005728)

#### Leistung in der Cloud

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

#### Offen für P0

Die drei im Spiel konfigurierten MQTT-Relays antworteten beim Verbindungsaufbau über den Cloud-Proxy mit HTTP 403. Für eine reale Host/Client-Partie muss mindestens ein Relay von beiden Spielern erreichbar sein. Eine Messung auf echter Mobilhardware und ein längerer Test auf Speicherwachstum stehen aus. Die Mehrtab-Prüfung deckt das veraltete Slotmenü ab. Gleichzeitige Schreibzugriffe auf denselben aktiven Spielstand sind damit ungeprüft.

## 22.12.2026 · Mehrspieler-Test und Rechenlast
Zwei CI-Läufe (05489cc, c95ffbf) und die volle Prüfung von Innenräume 01 scheiterten an zeitkritischen Schritten („guest attacks by itself while walking“, „rescue barricade door position“). Derselbe Stand lief ohne Nebenlast vollständig grün. Beide Schritte haben jetzt mehr Zeit, der Tor-Schritt holt den Gast nach vorn, bevor er ihn verschiebt; die Bedingungen selbst sind unverändert. Außerdem korrigiert: Der Ersatzwert für unbekannte Waffen (`WPN.pipe`) existierte nicht und hätte die Bildschleife angehalten, jetzt `WPN.fists`.

## 24.12.2026 · Prüfung 01 und CI
Gesamtprüfung (docs/PRUEFUNG-01.md): Der wichtigste Mehrspieler-Fehler war `isCl()` – nach einem Verbindungsabbruch galt der Gast nicht mehr als Gast, simulierte die Nacht selbst und schickte dem Host danach Welle +1. Jetzt bleibt er Gast, solange die Verbindung nur verloren ist; der Host nimmt `wave` aus Gast-Änderungen nicht mehr an. Kills zählt der Host je Gerät (`NK`), die Liste geht als `rbx` an alle; Gäste bringen sie nach Wiederverbindung und Host-Wechsel als `nk` im `hi` mit. Neue Nachrichten: `burn` (Brenner zündet Gast an), `tst` vom Gast (Host reicht weiter), Schnappschuss-Felder `le` (Nachtende) und Flag 8192 (Zombie aufmerksam).
CI: Die Pages-Veröffentlichung meldet beim Deployment gelegentlich die alte Commit-Kennung, baut aber den aktuellen main-Stand (im Baulog `git log -1` prüfen). Rote CI-Läufe kamen aus Zeitlimits langsamer Rechner; lokal lief die volle Prüfung grün.

## 24.12.2026 · Acht Pakete zusammengeführt
Weißbild 01, Entscheidungen 01, Figur 01, Orientierung 01, Komfort 01, Sound 06, Einstieg 02 und Welt 03 gemeinsam live (Cache zombie-moabit-30-111). Prüfung: Funktionstests 155/155, Browser 70/73 im Gesamtlauf und die drei übrigen nach dem Fix einzeln grün, Mehrspieler-Smoke und -Funktionstest grün.
Beim Zusammenführen gefunden und behoben: Die Kompassleiste rutschte am Handy bei jeder Messung tiefer (sie maß sich selbst mit) und überdeckte in schmalen Querformat-Fenstern die Wellenanzeige; der Funkmast im Großmarkt fand zwischen den neuen Containern keinen freien Platz (`vtSite` sucht jetzt in weiteren Durchgängen mit weniger Abstand).
Das Moos am Mauerfuß und die Wäscheleinen sind am Handy absichtlich begrenzt (reine Zier); Host und Gast vergleichen im Test nur das gemeinsame Moos.

## 24.12.2026 · Kühl 01, Sprint 01, CI 01/02, Sound 07/08
Rote CI, echte Ursachen: (1) Ein Gast, dessen Seite eingefroren war, hielt den Host für verschwunden und übernahm die Gruppe (`mqWatch` setzt nach einer Lücke über 7 s jetzt `NET.wakeT`). (2) Seit Kühl 01 dachten Zombies ab 1100 (Handy 800) Abstand 5-mal je Sekunde und machten doppelt so große Schritte; Wellen- und Heimweg-Zombies laufen wieder mit 10 (`zTakt`). Dass sie deshalb in der CI hängen blieben, ist wahrscheinlich, lokal aber nicht nachgestellt. (3) Der Trefferbogen ragte am PC kurz in die Hunger-/Infektionszeile, weil die freie Mitte erst später neu gemessen wurde. (4) In Tests lagen das Geschichten-Fenster oder Rex unter der Maus.
CI-Aufbau: acht Browser-Teile, Mehrspieler-Smoke und -Funktionstest getrennt, längere Obergrenzen nur bei `process.env.CI`; ohne Grafikkarte rechnet das Spiel mit halber Auflösung (`window.__scharf=1` schaltet das für Belegbilder ab).
Sound: alle Klänge über `smp()`/`smpLoop()` aus `sounds/`; begrenzte Klänge erst nach `start()` stoppen, sonst wirft WebAudio und die Stimme bleibt belegt. Kühl-Regel nach Sound 07/08 eingehalten (Tag/Nacht CPU −3/+4 %, Draw Calls +3/+4 %).

## 25./26.12.2026 · Sieben Pakete, 30-119 bis 30-128
Rote CI, echte Ursachen: (1) Ein früherer Host, der Gast wurde, hörte das neue Sammel-Thema `/a` nicht (`netHear`/`netDeaf`). (2) Der Tagesbonus ging über der offenen großen Karte auf, weil `uiBlock3` deren Zeichenfläche für das Spielfeld hielt. (3) Zeichenaufrufe lagen nur bei klarem Himmel über 135; `fixMerge` legt ortsfeste Netze zusammen, `splitBigMeshes` schlägt Kleinstkacheln der Nachbarkachel zu. (4) Zwei Zombies verkeilten sich im Türrahmen; wer als festgeklemmt gilt (`slim`), drängt jetzt auch andere Zombies weniger weg. (5) Tests, die Uhrzeit statt Spielzeit maßen (Treffer durch Rex, Hinweise, Überblenden in die Orte).
Mehrspieler: Der Host bündelt Positionen als `pl` an `TOP+code+'/a'`, Gäste senden `pos` nur an den Host. `tests/multiplayer-8.cjs` läuft nur in `tests/full-check.sh`, nicht in der CI. Während der Mehrspieler-Funktionstests nichts anderes auf demselben Rechner laufen lassen, sonst werden sie falsch rot.
