# Verbesserungsvorschläge – Ablauf für Claude

Die Vorschläge legt Ralf in der App im Projekt „Verbesserungsvorschläge“ an. Der Server
(`pb_hooks/vorschlag.pb.js`) spiegelt sie alle 10 Minuten als GitHub-Issues mit dem Label `vorschlag`.

## Labels
Vom Server gepflegt (nicht ändern):
- `status:offen | status:arbeit | status:erledigt | status:abgenommen` – Status in der App
- `rueckgaengig` – der Administrator hat „Rückgängig machen“ gesetzt

Von Claude gesetzt (der Server übernimmt sie in die App und entfernt sie danach):
- `set:arbeit` – Umsetzung begonnen, Pull Request angelegt
- `set:erledigt` – Pull Request ist auf `main` eingespielt
- `set:frage` – Vorschlag unklar, Rückfrage steht in der Rückmeldung (Status bleibt)
- `set:zurueckgenommen` – Rücknahme ist auf `main` eingespielt

Zu jedem `set:`-Label gehört ein Kommentar mit einer Zeile `Rückmeldung: …` (kurz, deutsch, für Ralf).
Der neueste Kommentar mit „Rückmeldung:“ erscheint in der App beim Vorschlag.

Von Claude gesetzt und vom Server nicht angefasst:
- `claude:pr-<nummer>` – Pull Request, der den Vorschlag umsetzt
- `claude:revert-<nummer>` – Pull Request, der ihn zurücknimmt

## Regeln
- Nie selbst nach `main` mergen. Ralf gibt jeden Pull Request frei.
- Status `abgenommen` = dauerhaft umgesetzt, nicht mehr anfassen.
- Nur eindeutige Vorschläge umsetzen, sonst `set:frage` mit konkreter Rückfrage.
- Ein Pull Request je Durchlauf, Basis `main`, Branch `vorschlag-<issue>`. Im PR-Text: `Vorschlag #<nr> (Issue #<issue>)`.

## Lokal testen
```
curl -sL -o /tmp/pb.zip https://github.com/pocketbase/pocketbase/releases/download/v0.40.6/pocketbase_0.40.6_linux_amd64.zip
mkdir -p /tmp/pbbin && unzip -o /tmp/pb.zip -d /tmp/pbbin
mkdir -p /tmp/pbt && cd /tmp/pbt && for d in pb_public pb_hooks pb_migrations; do ln -sfn <repo>/$d $d; done
/tmp/pbbin/pocketbase superuser upsert su@test.de Testtest123 --dir=pb_data
/tmp/pbbin/pocketbase serve --http=127.0.0.1:8090 --dir=pb_data --publicDir=pb_public --hooksDir=pb_hooks --migrationsDir=pb_migrations
```
Nutzer (admin/mitarbeiter/nachunternehmer) über die API als Superuser anlegen, Feld `role` setzen.
Oberfläche mit Playwright (Chrome unter /usr/bin/google-chrome) durchklicken, JS-Fehler prüfen.
Syntax: letztes `<script>` aus `pb_public/index.html` extrahieren und `node --check`; Hooks mit `node --check`.
