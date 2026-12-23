#!/usr/bin/env bash
# Bauabnahme – Installation im Container (wird von proxmox-setup.sh aufgerufen)
set -euo pipefail
BASE=/opt/bauabnahme
REPO="https://github.com/ralfseger/bauabnahme"
BRANCH="${BRANCH:-main}"
apt-get install -y -qq git unzip >/dev/null
id bauabnahme >/dev/null 2>&1 || useradd --system --home "$BASE" --shell /usr/sbin/nologin bauabnahme
mkdir -p "$BASE" /etc/bauabnahme; echo "$BRANCH" > /etc/bauabnahme/branch
[ -d "$BASE/app/.git" ] || git clone -q --depth 1 --branch "$BRANCH" "$REPO" "$BASE/app"
bash "$BASE/app/deploy/update.sh" --install-binary
mkdir -p "$BASE/pb_data"; chown -R bauabnahme:bauabnahme "$BASE"

cat > /etc/systemd/system/bauabnahme.service <<UNIT
[Unit]
Description=Bauabnahme (PocketBase)
After=network-online.target
Wants=network-online.target
[Service]
User=bauabnahme
WorkingDirectory=$BASE
ExecStart=$BASE/pocketbase serve --http=0.0.0.0:8090 --dir=$BASE/pb_data --hooksDir=$BASE/app/pb_hooks --migrationsDir=$BASE/app/pb_migrations --publicDir=$BASE/app/pb_public
Restart=always
RestartSec=5
LimitNOFILE=4096
[Install]
WantedBy=multi-user.target
UNIT
cat > /etc/systemd/system/bauabnahme-update.service <<UNIT
[Unit]
Description=Bauabnahme Update aus GitHub
[Service]
Type=oneshot
ExecStart=/bin/bash $BASE/app/deploy/update.sh
UNIT
cat > /etc/systemd/system/bauabnahme-update.timer <<UNIT
[Unit]
Description=Bauabnahme alle 10 Minuten auf Updates prüfen
[Timer]
OnBootSec=2min
OnUnitActiveSec=10min
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
if [ -n "${ADMIN_EMAIL:-}" ] && [ -n "${ADMIN_PASS:-}" ]; then
  sudo_pb(){ runuser -u bauabnahme -- "$BASE/pocketbase" "$@" --dir="$BASE/pb_data" --migrationsDir="$BASE/app/pb_migrations" --hooksDir="$BASE/app/pb_hooks"; }
  sudo_pb migrate up >/dev/null
  sudo_pb superuser upsert "$ADMIN_EMAIL" "$ADMIN_PASS" >/dev/null
fi
systemctl enable --now bauabnahme.service bauabnahme-update.timer
command -v tailscale >/dev/null || curl -fsSL https://tailscale.com/install.sh | sh
systemctl enable --now tailscaled
echo "Bauabnahme läuft auf Port 8090."
