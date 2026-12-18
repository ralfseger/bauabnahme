# Bauabnahme

Mängelerfassung und Abnahmeprotokolle für iPhone, iPad und Rechner – betrieben auf dem eigenen Server (Proxmox) mit [PocketBase](https://pocketbase.io).

- Pläne (PDF/Bild) hochladen, Mängel per Pin verorten, Fotos markieren
- Vorlagen je Gewerk, Fristen mit Kalender-Export (.ics), Diktat über die Tastatur
- Abnahmeprotokoll mit Unterschriften als PDF, auch je Firma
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

## Nutzer anlegen

`https://<app-adresse>/_/` → Sammlung **users** → **New record** → E-Mail und Passwort eintragen. Eine Selbstregistrierung gibt es nicht.

## Updates

Änderungen in diesem Repository landen automatisch innerhalb von 10 Minuten auf dem Server. Sofort: `pct exec <ID> -- systemctl start bauabnahme-update`.

## Datensicherung

Alle Daten liegen im Container unter `/opt/bauabnahme/pb_data`. Den Container in die Proxmox-Sicherung aufnehmen (Rechenzentrum → Backup). PocketBase bietet zusätzlich unter `/_/` → Settings → Backups eigene Sicherungen.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `pb_public/` | App (index.html), Anbindung an PocketBase (backend.js), Bibliotheken |
| `pb_migrations/` | Datenstruktur (wird beim Start automatisch angelegt) |
| `pb_hooks/` | Kurz-Adressen für Bilder (`/blob/<id>`) |
| `deploy/` | Einrichtung, Installation, Update, PocketBase-Version |
