# Zombie Moabit

Moabit 3.0 ist das Hauptspiel (seit 23.12.2026): `index.html`, `sw.js` und die Figurenmodelle in `models/`. `beta/` enthält nur noch eine Weiterleitung für alte Links. Der letzte Stand des alten Spiels ist Commit `66a964d` (vorgesehener Tag `v2-final`).

Auf `develop/live-stabilisierung` liegt der aktuelle Teststand. GitHub Actions prüft bei jedem Push die Funktions- und Chromium-Tests. Sind beide Jobs grün, erzeugt der Workflow das Artefakt `zombie-moabit-preview` mit dem Spiel und dieser Startanleitung.

- [Testläufe und Vorschau-Artefakte](https://github.com/KaelZa1337/zombie-moabit/actions/workflows/live-stability.yml?query=branch%3Adevelop%2Flive-stabilisierung)
- [Projektstatus und offene Abnahmepunkte](https://github.com/KaelZa1337/zombie-moabit/blob/develop/live-stabilisierung/PROJECT_STATUS.md)
- [Testanleitung](https://github.com/KaelZa1337/zombie-moabit/blob/develop/live-stabilisierung/TESTING.md)

## Lokal starten

Öffne ein Terminal im Ordner mit `index.html` und starte einen lokalen HTTP-Server.

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

Öffne in Chromium oder Chrome `http://127.0.0.1:8765/`. Unter Windows kannst du `python3` durch `py` ersetzen. Für einen Offline-Test lade das Spiel zuerst mit bestehender Netzwerkverbindung. Spielstände sind an die jeweilige Browser-Adresse gebunden. Portable Einzelspielerstände kannst du im Slotmenü importieren.
