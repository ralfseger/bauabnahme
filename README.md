# Bauabnahme

Mängelerfassung und Abnahmeprotokolle für iPhone, iPad und Rechner – betrieben auf dem eigenen Server (Proxmox) mit [PocketBase](https://pocketbase.io).

- Pläne (PDF/Bild) hochladen, Mängel per Pin verorten, Fotos markieren
- Vorlagen je Gewerk, Fristen mit Kalender-Export (.ics), Diktat über die Tastatur
- Abnahmeprotokoll mit Unterschriften als PDF, auch je Firma
- Übergabeunterlagen je Projekt prüfen: Standardliste (18 Positionen), Status Fehlt/Erhalten/Geprüft/Nicht erforderlich, PDF-Ablage, Fehlliste für den GÜ als PDF
- Mehrere Nutzer arbeiten gleichzeitig auf denselben Daten (Live-Aktualisierung)

## Einrichtung auf Proxmox

In der **Shell des Proxmox-Hosts** (Weboberfläche → Knoten → „Shell“):

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/ralfseger/bauabnahme/main/deploy/proxmox-setup.sh)
```

Das Skript
1. legt einen Debian-Container `bauabnahme` an (1 CPU, 1 GB RAM, 8 GB),
2. installiert PocketBase und die App als Dienst,
3. richtet das automatische Update aus GitHub ein (alle 10 Minuten),
4. installiert Tailscale und gibt die App per **Tailscale Funnel** mit HTTPS ins Internet frei.

Während des Laufs fragt es nach der Admin-E-Mail und zeigt einen Tailscale-Anmeldelink. Am Ende stehen App-Adresse und Admin-Passwort auf dem Bildschirm.

## Testsystem

Zweiter Container `bauabnahme-test` mit eigener Adresse und eigenen Daten. Er folgt dem Branch `test`, der Echtbetrieb folgt `main`.

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/ralfseger/bauabnahme/test/deploy/proxmox-setup.sh) test
```

Ablauf: Änderungen zuerst nach `test`, dort ausprobieren, dann per Pull Request nach `main`. Den Branch `test` dabei nicht löschen. Im Testsystem keinen Mailversand einrichten.

Daten vom Echtsystem ins Testsystem kopieren (ersetzt den Inhalt des Testsystems, schaltet dort den Mailversand ab):

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/ralfseger/bauabnahme/test/deploy/echt-nach-test.sh)
```

Nie in Gegenrichtung kopieren. Die Kopie enthält echte Kontaktdaten und Zugänge, also genauso schützen wie das Echtsystem.

## Nutzer und Rollen

Nutzer legt der Admin direkt in der App an: Startseite → **Nutzer** → **+ Nutzer**. Eine Selbstregistrierung gibt es nicht.

| Rolle | Sieht | Darf |
|---|---|---|
| Admin | alles | alles, inkl. Projekte und Nutzer verwalten |
| Mitarbeiter | freigegebene Projekte komplett (oder „alle Projekte“) | Pläne, Mängel, Protokoll bearbeiten; keine Projekte anlegen/löschen |
| Nachunternehmer | nur Mängel seiner Firma in freigegebenen Projekten | Status „In Bearbeitung/Erledigt“, Fotos, Rückmeldung |

Den Reiter **Unterlagen** sehen und bearbeiten nur Admin und Mitarbeiter (in freigegebenen Projekten).

Die Firma des Nachunternehmers muss genau so geschrieben sein wie im Feld „Verantwortliche Firma“ der Mängel. Die Rechte prüft der Server (`pb_migrations/…_roles.js`, `pb_hooks/rights.pb.js`), nicht nur die App.

Die PocketBase-Verwaltung unter `/_/` ist nur noch für Sonderfälle nötig (Mail-Einstellungen, Sicherungen).

## Updates

Änderungen in diesem Repository landen automatisch innerhalb von 10 Minuten auf dem Server: Branch `main` im Echtbetrieb, Branch `test` im Testsystem. Sofort: `pct exec <ID> -- systemctl start bauabnahme-update`.

## Datensicherung nach OneDrive

1. **Am Mac** (Terminal): rclone installieren und bei Microsoft anmelden
   ```bash
   sudo -v ; curl https://rclone.org/install.sh | sudo bash
   rclone authorize "onedrive"
   ```
   Im Browser anmelden. Im Terminal erscheint danach eine Zeile `{"access_token":…}` – diese kopieren.
2. **In der Proxmox-Shell:** `pct enter <ID>`, dann
   `bash /opt/bauabnahme/app/deploy/backup-setup.sh` – Token einfügen, Zielordner bestätigen, `exit`.

Danach jede Nacht gegen 02:30 Uhr: Datenbank-Schnappschuss (30 Tage aufbewahrt) nach `Backups/Bauabnahme/datenbank`, alle Fotos/Pläne fortlaufend nach `Backups/Bauabnahme/dateien`. Stand siehe App → Verwaltung.

**Wiederherstellen:** `systemctl stop bauabnahme`; gewünschte `data_….db.gz` entpacken nach `/opt/bauabnahme/pb_data/data.db`; `rclone copy onedrive:Backups/Bauabnahme/dateien /opt/bauabnahme/pb_data/storage` (mit `RCLONE_CONFIG=/etc/bauabnahme/rclone.conf`); `chown -R bauabnahme: /opt/bauabnahme/pb_data`; `systemctl start bauabnahme`.

## Proxmox-Sicherung

Alle Daten liegen im Container unter `/opt/bauabnahme/pb_data`. Den Container in die Proxmox-Sicherung aufnehmen (Rechenzentrum → Backup). PocketBase bietet zusätzlich unter `/_/` → Settings → Backups eigene Sicherungen.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `pb_public/` | App (index.html), Anbindung an PocketBase (backend.js), Bibliotheken |
| `pb_migrations/` | Datenstruktur (wird beim Start automatisch angelegt) |
| `pb_hooks/` | Kurz-Adressen für Bilder (`/blob/<id>`) |
| `deploy/` | Einrichtung, Installation, Update, PocketBase-Version |
