#!/usr/bin/env bash
# Bauabnahme – Einrichtung auf dem Proxmox-Host (in der Proxmox-Shell ausführen)
#   bash <(curl -fsSL https://raw.githubusercontent.com/ralfseger/bauabnahme/main/deploy/proxmox-setup.sh)
# Testsystem (eigener Container, eigene Daten, Branch test): am Ende das Wort test anhängen
set -euo pipefail
REPO="https://github.com/ralfseger/bauabnahme"
case "${1:-}" in
  "") BRANCH=main; HOST=bauabnahme;;
  test) BRANCH=test; HOST=bauabnahme-test;;
  *) echo "Unbekannte Angabe '$1'. Erlaubt ist nur: test"; exit 1;;
esac
RAW="https://raw.githubusercontent.com/ralfseger/bauabnahme/$BRANCH"
say(){ printf '\n\033[1;33m==> %s\033[0m\n' "$*"; }

command -v pct >/dev/null || { echo "Bitte in der Shell des Proxmox-Hosts ausführen."; exit 1; }
if pct list | awk -v h="$HOST" 'NR>1 && $3==h{f=1} END{exit !f}'; then echo "Es gibt schon einen Container namens $HOST – Abbruch."; exit 1; fi

read -rp "E-Mail-Adresse für den Administrator: " ADMIN_EMAIL </dev/tty
ADMIN_EMAIL="$(printf '%s' "$ADMIN_EMAIL" | tr -d '[:space:][:cntrl:]')"
[[ "$ADMIN_EMAIL" =~ ^[^@\']+@[^@\']+\.[A-Za-z]{2,}$ ]] || { echo "Ungültige E-Mail: '$ADMIN_EMAIL'"; exit 1; }
ADMIN_PASS="$(openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | cut -c1-20)"
[ ${#ADMIN_PASS} -ge 16 ] || { echo "Passwort konnte nicht erzeugt werden."; exit 1; }
trap 'echo; echo "Abbruch in Zeile $LINENO – bitte die Ausgabe an Claude schicken."' ERR

CTID="$(pvesh get /cluster/nextid)"
STORAGE="$(pvesm status -content rootdir | awk 'NR>1 && $3=="active"{print $1}' | grep -x local-lvm || pvesm status -content rootdir | awk 'NR>1 && $3=="active"{print $1}' | head -1)"
say "Lade Debian-Vorlage"
pveam update >/dev/null
TPL="$(pveam available --section system | awk '{print $2}' | grep -E '^debian-1[2-9]-standard' | sort -V | tail -1)"
[ -f "/var/lib/vz/template/cache/$TPL" ] || pveam download local "$TPL"

say "Lege Container $CTID ($HOST) auf $STORAGE an"
pct create "$CTID" "local:vztmpl/$TPL" --hostname "$HOST" --cores 1 --memory 1024 --swap 512 \
  --rootfs "$STORAGE:8" --net0 name=eth0,bridge=vmbr0,ip=dhcp --unprivileged 1 --features nesting=1 --onboot 1
# Tailscale braucht /dev/net/tun im Container
cat >> "/etc/pve/lxc/$CTID.conf" <<CONF
lxc.cgroup2.devices.allow: c 10:200 rwm
lxc.mount.entry: /dev/net/tun dev/net/tun none bind,create=file
CONF
pct start "$CTID"
say "Warte auf Netzwerk"
for i in $(seq 1 30); do pct exec "$CTID" -- getent hosts github.com >/dev/null 2>&1 && break; sleep 2; done

say "Installiere Bauabnahme im Container"
pct exec "$CTID" -- bash -c "apt-get update -qq && apt-get install -y -qq curl ca-certificates >/dev/null && curl -fsSL $RAW/deploy/install.sh -o /root/install.sh && BRANCH='$BRANCH' ADMIN_EMAIL='$ADMIN_EMAIL' ADMIN_PASS='$ADMIN_PASS' bash /root/install.sh"

say "Tailscale anmelden – öffne den angezeigten Link und melde dich an"
pct exec "$CTID" -- tailscale up --hostname "$HOST"
say "Freigabe ins Internet (Tailscale Funnel)"
pct exec "$CTID" -- tailscale funnel --bg 8090 || echo "Falls ein Link zum Aktivieren von Funnel erscheint: öffnen, bestätigen und dieses Skript-Ende erneut ausführen: pct exec $CTID -- tailscale funnel --bg 8090"
URL="$(pct exec "$CTID" -- tailscale funnel status 2>/dev/null | grep -o 'https://[^ ]*' | head -1 || true)"

cat <<DONE

============================================================
 Bauabnahme ist eingerichtet (Container $CTID, $HOST, Branch $BRANCH)

 App-Adresse:     ${URL:-https://$HOST.<dein-tailnet>.ts.net}
 Verwaltung:      ${URL:-https://$HOST.<dein-tailnet>.ts.net}/_/
 Admin-E-Mail:    $ADMIN_EMAIL
 Admin-Passwort:  $ADMIN_PASS

 Passwort jetzt in deinem Passwort-Manager speichern!
 Nutzer legst du in der Verwaltung unter "users" an.
============================================================
DONE
