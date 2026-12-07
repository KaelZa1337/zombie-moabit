# Projektstatus / Codex-Übergabe
Stand 06.12.2026. Repository KaelZa1337/zombie-moabit, Entwicklungsbranch develop/live-stabilisierung; main wird nach bestandenen Prüfungen automatisch nachgezogen (Live-Seite).
## Verifizierter historischer CI-Stand
[Run 47571662107](https://github.com/KaelZa1337/zombie-moabit/actions/runs/47571662107): Funktionstest und SW-Syntax erfolgreich, Browser 2 bestanden / 1 fehlgeschlagen, Vorschau übersprungen. Desktop- und mobile Menü-Smokes bestanden. Portable-save-Test erreicht Import, Export und Reload, scheitert nach Auswahl des importierten Slots an body-Klasse /ingame/ (Zeile 44, 30 Sekunden, tatsächliche Klasse leer). Ursache noch nicht nachgewiesen. Neuere Runs vor Arbeitsbeginn abrufen.
## P0 · Importstart lokal korrigiert
Auf Ausgangsstand `f36ee182` im Browser reproduziert. Ein ausgerüstetes Messer ohne Seltenheitsstufe brachte die Schadensberechnung vor dem Spielstart zum Absturz. Beim Laden werden fehlende bzw. ungültige Seltenheits- und Aufwertungswerte ergänzt.
Node 22.23.5: Service-Worker-Syntax und 14 Funktionstests bestanden. Playwright 1.51.1 mit System-Chromium 156: 3/3 bestanden, einschließlich Import, Export, Reload und Spielstart. Der Playwright-Browserdownload war durch den Cloud-Proxy gesperrt. [Run 47573714286](https://github.com/KaelZa1337/zombie-moabit/actions/runs/47573714286) prüft den Ausgangsstand. Nächstes Paket: native und alte Spielstände sowie Offline-Neustart im Browser.
## P0 · Offline-Start lokal verifiziert
Die Registrierung auf sicherem localhost wurde korrigiert. Der zusätzliche Browser-Test startet einen nativen Spielstand nach Offline-Reload und findet den migrierten Altstand weiterhin im Slotmenü. Service-Worker-Syntax und 14 Funktionstests bestanden, ebenso alle 4 Browser-Tests mit System-Chromium. Nächstes Paket: beschädigte Importdaten und Schreibfehler im tatsächlichen Dateidialog prüfen.
## P0 · Importfehler und Rollback lokal verifiziert
Ein alter beschädigter Fertigkeitscontainer wird beim Laden abgefangen. Neue Importe mit ungültigen Fertigkeiten werden abgelehnt. Die Browser-Suite bestand mit 4/4 Tests und zeigte, dass ein simulierter Schreibfehler keinen Teilstand übrig lässt. Alle 14 Funktionstests und die Service-Worker-Syntax bestanden. Nächstes Paket: Mehrtab-Slotmenü und Backup-Wiederherstellung.
## P0 · Mehrtab-Slotmenü, Backup und Vorschau lokal verifiziert
Die Rückfrage vor dem Ersetzen verwendet die aktuelle Slotliste. Im Browser blieben beim Abbruch beide Stände erhalten. Ein ausdrücklich gelöschter Stand wurde aus dem Backup wiederhergestellt und gestartet. Alle 15 Funktionstests und 5 Browser-Tests bestanden. Die Browser-Suite lief gegen die lokal nach CI-Rezept zusammengestellten Vorschaudateien. Alle sechs ausgelieferten Dateien stimmten byteweise mit dem Checkout überein.
## P0 · Messstand und offene Prüfpunkte
Die Cloud-Baseline erfasst Bildintervalle und JS-Heap im Desktop- und Touch-Profil mit Software-Rendering. Messwerte und Reproduktion stehen im [Ergebnisbericht](docs/ERGEBNISBERICHT-2026-12-05.md). P0 bleibt offen, bis reale Host/Client-Partien, längere Speichertests und Messungen auf echter Mobilhardware möglich sind. Die genannten Prüfungen bleiben Abnahmepunkte.
## Implementiert laut bisheriger Entwicklungsdokumentation und Übergabe
Cache-Scope/Offline-Fallback; Speicherwarnung, fünf lokale Backups, Rollback, JSON-Import/Export v1, Legacy-Migration, Slotmenü-Rückkehr, Schutz vor verspäteten Netzwerkpaketen, grundlegende Paketvalidierung, begrenzte Benchmark-Daten. Grafik: Licht/Nebel/Taschenlampe, Zombie-Sway/Trefferfarbe/HP-Balken, Basisgebäudedetails, Asphalttextur und Waffenrückstoß. Letztere visuell nicht verifiziert. Siehe CHANGELOG.md und docs/LIVE-STABILISIERUNG.md.
## P0 · Einzelspielerstand exklusiv öffnen
Auf Basis von `e7878c6` erhält in Browsern mit Web Locks nur ein Tab Zugriff auf einen laufenden Einzelspielerstand. Der neue Browser-Test prüft die Ablehnung im zweiten Tab und den erfolgreichen Start nach Schließen des ersten. Service-Worker-Syntax, 15 Funktionstests und 6 Browser-Tests bestanden lokal.
## P0 · Aktive Einzelspielerstände beim Löschen und Ersetzen geschützt
Auch Löschung und Ersetzung erwerben den Web Lock des betroffenen Slots. Die Ersetzung gleicht danach den vorgesehenen mit dem aktuellen Löschkandidaten ab. Alle 16 Funktionstests bestanden. Fünf Browserfälle bestanden im Gesamtlauf. Der erweiterte Mehrtab-Fall bestand in der gezielten Wiederholung nach Anpassung der Wartezeit und Rendergröße.
## P0 · Lokale Mehrspielerbasis geschützt
Ein Gast kann seine Kopie beim Beenden, Grafik-Reload oder Weiterlaufen nach einem Abbruch nicht mehr über die lokale Basis schreiben. Die Slotdaten bleiben ebenfalls beim Host. Der Gast speichert weiterhin seinen Charakter. Service-Worker-Syntax, 17 Funktionstests und 6 Chromium-Tests sind lokal grün. Zwei Chromium-Profile am lokalen MQTT-Testbroker bestätigten Beitritt, Positionsdaten, Wiederverbindung und die getrennte Speicherung beim Verlassen.
## P0 · Host-Spielstand und Übergabe im Browser bestätigt
Zwei Host-Tabs im selben Profil konnten vor dem Fix denselben mehrspielerspezifischen Basisschlüssel beschreiben. Der Slot wird jetzt vor Host-Start und Übernahme reserviert. Der lokale Chromium/MQTT-Smoke prüft die Ablehnung im zweiten Tab, die Freigabe nach Schließen des ersten und die tatsächliche Übernahme durch einen Gast. Die Syntaxprüfung, 18 Funktionstests und 6 reguläre Chromium-Fälle bestanden.
## P0 · Gastcharakter beim Beitritt reserviert
Reproduziert mit zwei Gast-Tabs im selben Chromium-Profil. Beide konnten zuvor denselben Schlüssel `za_me_<gid>` schreiben. Gäste reservieren den Slot jetzt, bevor sie den Charakter laden und die Lobby betreten. Im lokalen MQTT-Smoke blieb der zweite Gast draußen und konnte nach dem Verlassen des ersten beitreten. Wiederverbindung, Schutz der Basis beim Gast-Ausstieg, zweiter Host-Tab und Host-Übernahme bleiben geprüft.
Die nächsten Abnahmepunkte benötigen erreichbare öffentliche MQTT-WebSockets, ein echtes Mobilgerät und längere Laufzeitmessungen. Auf ausdrücklichen Wunsch begann das erste sichtbare Fassadenpaket parallel zu den verbleibenden P0-Abnahmeprüfungen.
## P1 · Fassaden im laufenden Spiel
Die Altbau-Texturen zeigen unterschiedlich breite Fenster mit Rundbögen, Sprossen, gebrochenem Glas und Verschlägen. Gesimse, freiliegende Ziegel und gedeckte Putzfarben brechen die gleichförmigen Fronten auf. Der Fensterzustand ist für Tag- und Leuchttextur derselbe. Das Paket nutzt weiterhin vier gemeinsam verwendete Fassadentexturen und das vorhandene Mesh-Batching.
Lokaler Vergleich im laufenden Chromium-Spiel am Gebäude `b490`: Tagesansicht vorher und nachher bei 1000 × 620, Nachtansicht mit Touch-Simulation bei 844 × 390. Die Spielfigur wurde auf dem Desktop per Tastatur bewegt. Der Vergleich nutzt feste Kamerapositionen und einen vorgegebenen Nachtlichtwert für reproduzierbare Bilder.
## P1 · Straßen im laufenden Spiel
Die vorberechnete Kartentextur zeigt einzelne Bordsteine, unregelmäßige Asphaltflicken und Risse. Straßenflächen überdecken die Bordsteine an Einmündungen. Der Desktop-Vergleich wurde bei 1000 × 620 aufgenommen, die Touch-Ansicht bei 844 × 390. Browser und Tastaturbewegung wurden im laufenden Spiel geprüft.
## P1 · Dachaufbauten und verlassene Autos
Dachlüfter haben Gehäuse, Deckel und Schlitze. Geparkte Autos zeigen Rost, Risse im Seitenglas und verschlissene Leuchten. Ein Dach und ein Auto wurden während des laufenden Spiels bei 1000 × 620 und in der Touch-Simulation bei 844 × 390 betrachtet.
## P1 · Vegetationsfarben und Atmosphäre
Die Kronen unterscheiden sich nach Jahreszeit, Baumart und Kronenteil. Die Außenbeleuchtung trennt Tageslicht, Abend und Regennacht klarer. Regen verändert die Fernsicht vor allem draußen. Das nächste Paket beginnt bei Zombie-Bewegung und -Verhalten.
## P2 · Figuren und erster Bewegungsschritt
Die Figuren haben einen zusammenhängenden Oberkörper statt separater Brust- und Bauchformen. Freizeitkleidung ist als Ausgangsmodell sichtbar. Ausgerüstete Schutzkleidung bleibt erkennbar. Aufrecht gehende Zombies setzen ihre Schritte nach zurückgelegter Strecke und lassen die Beinbewegung im Stand abklingen.
## P1 · Stadtgrafik 01
Das Startmenü zeigt den Grafikstand. Im Winter bleibt Asphalt dunkel, und Schnee liegt ungleichmäßig auf Grünflächen. Gebäudekanten und Bäume erhalten Schatten direkt auf der Bodenkarte. Der Service Worker lädt bei der Installation die Dateien aus dem aktuellen Deploymentscope neu.
## P1 · Stadtgrafik 02
Die Stadtbäume haben unregelmäßige, weich schattierte Kronen und sichtbare Verbindungen zum Stamm. Die vier Kronenteile nutzen weiter ein gemeinsames Instanzmesh. Tote und gefällte Bäume verwenden ihre bisherigen Zustände.
## P1 · Stadtgrafik 03
Die Fahrzeugkabine hat geneigte Scheiben, einen eigenen Dachabschluss und sichtbare Türdetails. Autos und Müllcontainer werfen einen an ihrer Stellung ausgerichteten Bodenschatten. Die Fußabdrücke sind Teil der vorberechneten Bodenkarte.
## P1 · Stadtgrafik 04
Altbauten erhalten modellierte Fensterbänke und Gesimse. Putzstruktur, Feuchtigkeitsflecken und dunkle Fensterlaibungen erhöhen die Tiefenwirkung. Die Fensterbänke richten sich nach dem Raster der Fassadentextur.
## P1 · Stadtgrafik 05
Der westliche Abschnitt der Birkenstraße hat Abläufe, Ablagerungen am Bordstein, verblasste Fahrbahnmarkierungen und offene Baumscheiben. Straßenseitige Fassaden, Kronenfarben und Tageslicht nutzen eine aufeinander abgestimmte Palette mit weichem Übergang zur Umgebung.
## P1 · Stadtgrafik 06
Der Referenzabschnitt der Birkenstraße trägt seinen Namen auf zwei Straßenplatten. Die Beschriftung auf der Fahrbahn entfällt an diesem Abschnitt. Ausgebesserte Platten und dunklere Fugen ergänzen die Gehwege.
## P1 · Stadtgrafik 07
Vier neue Erdgeschossvarianten geben der Birkenstraße Glasfronten, Holztüren, Rollläden und Steinsockel. Die Varianten teilen eine Textur; vorhandene Eingänge bleiben im bestehenden Geometriepfad.
## P1 · Stadtgrafik 08
Schnee ist weicher und treibt mit einer zeitbasierten Bewegung durch die Szene. Verfügbare Ressourcen behalten eine schmale Bodenmarkierung. Nur das ausgewählte Objekt hebt sich mit hellerem Ton und Puls hervor.
## P1 · Stadtgrafik 09
Schneeflocken bewegen sich in Weltkoordinaten. Kleine Flocken überwiegen. Fallgeschwindigkeit und seitlicher Drift variieren, während Windböen die gemeinsame Richtung ändern. Nahe und entfernte Flocken werden weich ausgeblendet.
## Risiken/offen
Lokale Backups schützen nicht vor Löschung sämtlicher Browserdaten. Importvalidierung und Migration haben gezielte Regressionstests. Offen sind längere Speichermessungen, echte Mobilgeräte, eine reale Multiplayer-Sitzung sowie Mehrtab-Tests auf Browsern ohne Web Locks. Der Lösch- und Ersetzungsschutz sowie die Mehrtab-Exklusivität setzen Web Locks voraus. Die Proxy-Verbindungen zu allen drei MQTT-Relays scheiterten mit HTTP 403. GitHub Actions erzeugt ein ZIP-Artefakt. Eine spielbare Online-Vorschau setzt eine gesonderte Bereitstellung voraus.
## Orientierung
index.html: Spiel; sw.js: Service Worker; tests/live.test.cjs: Funktionstests; tests/browser.spec.cjs: Playwright; .github/workflows/live-stability.yml: CI. Keine umfassende Architekturprüfung in dieser Übergabe. Nach jedem Arbeitspaket Status, SHA, Testlauf und nächste Aufgabe aktualisieren.
## HUD · Toasts überarbeitet (07.12.2026)
Kleinere, länger lesbare Spielhinweise auf develop/live-stabilisierung. Lokal: node --check sw.js, 20 Funktionstests, 6 Browser-Tests grün. Auf main übernommen (Cache zombie-moabit-hud-01).
## P2 · Zombie-Animation 01 (07.12.2026)
Aufrechte Zombies schlagen mit einem kurzen, geformten Zuschlag (Einziehen ca. 0,07 s, Halten, Zurückfedern bis 0,5 s) und wechselndem Führungsarm zu. Treffer drücken Oberkörper und Kopf in Schussrichtung und federn mit leichtem Überschwingen zurück; Brute und Boss reagieren schwächer, starke Treffer stärker. Spielwerte, Trefferzeitpunkt und Netzwerkdaten sind unverändert. Mehrfach empfangene Netz-Lunge-Flags starten den Zuschlag nicht neu. Testzugang `window.__zdbg` nur bei gesetztem `za_dbg`. Lokal: node --check sw.js, 21 Funktionstests, 6 Browser-Tests grün; Seiten- und Draufsicht im laufenden Spiel bei 1000 × 620 und 844 × 390 (Touch) betrachtet. Cache zombie-moabit-zanim-01. Nächstes Paket: Sicht- und Geräuschreaktionen.
## P2 · Zombie-Wahrnehmung 01 (07.12.2026)
Umherstreifende Zombies zeigen beim Übergang in die Jagd kurz ein rotes "!" und richten sich auf; wer durch ein Geräusch neu angelockt wird, zeigt ein gelbes "?". Marker nur bis 520 px Abstand, nicht über HUD-Flächen, blenden nach etwa 1 s aus. Bestehende Sicht- und Geräuschregeln (Sichtkegel, Sichtlinie, Ducken, Regen) sind unverändert. Gäste im Mehrspieler sehen die Marker nicht, da Aggro nicht übertragen wird. Lokal: 22 Funktionstests, 6 Browser-Tests, Spielansicht Desktop und Touch ohne Fehler. Cache zombie-moabit-zsense-01. Nächstes Paket: P3 Kampf-Trefferfeedback, danach P2-Gruppenverhalten.
## P3 · Kampf-Feedback 01 (07.12.2026)
Eigene Treffer zeigen 0,26 s ein weißes Kreuz am Zombie, Kills 0,38 s ein größeres rotes. Beim Nachladen kippt die Waffe, die linke Hand zieht das Magazin nach unten und setzt es wieder ein (Pistole, Gewehre, MP, Schrotflinte; RPG unverändert). Schaden, Feuerrate, Nachladezeit und Netzwerk unverändert; andere Spieler sehen die Nachladebewegung noch nicht. Lokal: 23 Funktionstests, 6 Browser-Tests, Desktop und Touch im Spiel ohne Fehler. Cache zombie-moabit-combat-01.
## P3 · Kampf-Feedback 02 (07.12.2026)
Ein Nahkampftreffer erzeugt einen Funken und Ring an der Kontaktstelle, einen kurzen Kamerastoß (stärker bei langsamen Waffen) und eine 18-ms-Vibration (Option „Vibration“). Schaden und Trefferzeitpunkt unverändert. Im Desktop-Spiel mit dem Angriff-Button geprüft (Messer, Treffer 9 Schaden). Lokal: 23 Funktionstests, 6 Browser-Tests grün. Cache zombie-moabit-combat-02. Hinweis: Ein synthetischer Touch-Tap ohne Haltedauer löst keinen Angriff aus (Eingabe wird pro Frame gelesen); auf echtem Gerät nicht geprüft.
