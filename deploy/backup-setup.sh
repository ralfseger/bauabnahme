#!/usr/bin/env bash
# Einrichtung der OneDrive-Sicherung – im Container ausführen (pct enter <ID>)
set -euo pipefail
BASE=/opt/bauabnahme; ETC=/etc/bauabnahme
mkdir -p "$ETC"; chmod 700 "$ETC"; export RCLONE_CONFIG="$ETC/rclone.conf"
echo "==> Installiere Werkzeuge"
apt-get update -qq && apt-get install -y -qq sqlite3 unzip curl >/dev/null
command -v rclone >/dev/null || curl -fsSL https://rclone.org/install.sh | bash >/dev/null
echo
echo "Füge jetzt den Token vom Mac ein (beginnt mit {\"access_token\" und endet mit }) und drücke Enter:"
read -e -r TOKEN
TOKEN="$(printf '%s' "$TOKEN" | tr -d '\r\n' | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')"
[[ "$TOKEN" == \{*\} ]] || { echo "Das sieht nicht nach dem Token aus. Bitte nur die Zeile zwischen den Pfeilen kopieren."; exit 1; }
rclone config delete onedrive >/dev/null 2>&1 || true
rclone config create onedrive onedrive token "$TOKEN" config_type onedrive >/dev/null
rclone about onedrive: >/dev/null || { echo "Verbindung zu OneDrive fehlgeschlagen – Token neu erzeugen und Skript erneut starten."; exit 1; }
echo "==> Verbindung zu OneDrive steht"
read -e -r -p "Zielordner in OneDrive [Backups/Bauabnahme]: " Z
Z="${Z:-Backups/Bauabnahme}"; echo "onedrive:$Z" > "$ETC/backup-ziel"
chmod 600 "$ETC"/*
cat > /etc/systemd/system/bauabnahme-backup.service <<UNIT
[Unit]
Description=Bauabnahme Sicherung nach OneDrive
After=network-online.target
[Service]
Type=oneshot
ExecStart=/bin/bash $BASE/app/deploy/backup.sh
UNIT
cat > /etc/systemd/system/bauabnahme-backup.timer <<UNIT
[Unit]
Description=Bauabnahme Sicherung täglich nachts
[Timer]
OnCalendar=*-*-* 02:30
RandomizedDelaySec=20min
Persistent=true
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable --now bauabnahme-backup.timer >/dev/null
echo "==> Erste Sicherung läuft (kann bei vielen Fotos dauern) …"
if systemctl start bauabnahme-backup.service; then
  echo; echo "Fertig. Sicherung liegt in OneDrive unter: $Z"
  echo "Ab jetzt jede Nacht gegen 02:30 Uhr automatisch."
else
  echo "Die erste Sicherung ist fehlgeschlagen:"; journalctl -u bauabnahme-backup -n 15 --no-pager
fi
