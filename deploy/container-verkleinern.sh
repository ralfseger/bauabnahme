#!/usr/bin/env bash
# Verkleinert die Festplatte des Bauabnahme-Containers (in der Proxmox-Shell ausführen).
#   Aufruf: container-verkleinern.sh [Container-ID] [neue Größe in GB]   Vorgabe: 101 10
# Proxmox kann Container nicht direkt verkleinern. Deshalb: sichern, als neuen Container kleiner
# wiederherstellen, prüfen. Der alte Container bleibt gestoppt erhalten und wird nie gelöscht.
set -Eeuo pipefail
CT="${1:-101}"; GB="${2:-10}"; DUMP=/var/lib/vz/dump
say(){ printf '\n\033[1;33m==> %s\033[0m\n' "$*"; }
die(){ echo "Abbruch: $*" >&2; exit 1; }
[[ "$CT" =~ ^[0-9]+$ && "$GB" =~ ^[1-9][0-9]*$ ]] || die "Container-ID und Größe bitte als ganze Zahlen."
command -v pct >/dev/null || die "Bitte in der Shell des Proxmox-Hosts ausführen."
CFG="$(pct config "$CT")" || die "Container $CT nicht gefunden."
wert(){ sed -n "s/^$1: //p" <<<"$CFG" | head -1; }
NAME="$(wert hostname)"; ROOT="$(wert rootfs)"; STORAGE="${ROOT%%:*}"; UNPRIV="$(wert unprivileged)"; BOOT="$(wert onboot)"
[ "$NAME" = "bauabnahme" ] || die "Container $CT heißt '$NAME', nicht 'bauabnahme'."
if grep -qE '^mp[0-9]+:' <<<"$CFG"; then die "Der Container hat zusätzliche Laufwerke (mp…). Bitte die Ausgabe von 'pct config $CT' an Claude schicken."; fi
SIZE="$(grep -oE 'size=[0-9]+[GT]' <<<"$ROOT" | cut -d= -f2 || true)"
[ -n "$SIZE" ] || die "Aktuelle Größe nicht erkannt: $ROOT"
IST="${SIZE%[GT]}"; [ "${SIZE: -1}" = T ] && IST=$((IST*1024))
if [ "$IST" -le "$GB" ]; then echo "Container $CT hat nur $IST GB. Verkleinern auf $GB GB ist nicht nötig, es wurde nichts geändert."; exit 0; fi
[ "$(pct status "$CT")" = "status: running" ] || die "Container $CT läuft nicht. Bitte zuerst starten: pct start $CT"
USED="$(pct exec "$CT" -- df -BM --output=used / | tail -1 | tr -dc 0-9)"
[ "$USED" -lt $((GB*1024*7/10)) ] || die "$USED MB sind belegt. Das ist für $GB GB zu knapp."
mkdir -p "$DUMP"; FREI="$(df -BM --output=avail "$DUMP" | tail -1 | tr -dc 0-9)"
[ "$FREI" -gt $((USED+1024)) ] || die "Zu wenig Platz für die Sicherung in $DUMP ($FREI MB frei)."

echo "Container $CT ($NAME): $IST GB, davon $USED MB belegt. Neue Größe: $GB GB auf $STORAGE."
echo "Die App ist dabei einige Minuten nicht erreichbar."
read -rp "Fortfahren? (ja/nein) " A </dev/tty; [ "$A" = ja ] || die "nichts geändert."

NEU=""
zurueck(){ trap - ERR INT TERM; echo; echo "Fehler – der bisherige Container $CT wird wieder gestartet."
  if [ -n "$NEU" ] && pct status "$NEU" >/dev/null 2>&1; then pct stop "$NEU" >/dev/null 2>&1 || true; pct set "$NEU" --onboot 0 >/dev/null 2>&1 || true; echo "Der unfertige neue Container ist $NEU."; fi
  pct set "$CT" --onboot "${BOOT:-0}" || true; [ "$(pct status "$CT")" = "status: running" ] || pct start "$CT" || true
  echo "Bitte die Ausgabe an Claude schicken."; exit 1; }
trap zurueck ERR INT TERM

say "Stoppe und sichere Container $CT"
pct shutdown "$CT" --timeout 90 --forceStop 1
MARKE="$(mktemp)"
vzdump "$CT" --dumpdir "$DUMP" --mode stop --compress zstd --remove 0
DATEI="$(find "$DUMP" -maxdepth 1 -name "vzdump-lxc-$CT-*.tar.zst" -newer "$MARKE" | sort | tail -1)"; rm -f "$MARKE"
[ -s "$DATEI" ]

NEU="$(pvesh get /cluster/nextid | tr -dc 0-9)"
say "Stelle die Sicherung als Container $NEU mit $GB GB wieder her"
pct restore "$NEU" "$DATEI" --rootfs "$STORAGE:$GB" --unprivileged "${UNPRIV:-0}"
if ! grep -q '/dev/net/tun' "/etc/pve/lxc/$NEU.conf"; then
  printf '%s\n' 'lxc.cgroup2.devices.allow: c 10:200 rwm' 'lxc.mount.entry: /dev/net/tun dev/net/tun none bind,create=file' >> "/etc/pve/lxc/$NEU.conf"
fi
# Nie beide gleichzeitig starten: gleiche Netzwerk- und Tailscale-Kennung
pct set "$CT" --onboot 0
pct start "$NEU"
say "Prüfe die App"
OK=0; for _ in $(seq 1 45); do if pct exec "$NEU" -- curl -fs http://127.0.0.1:8090/api/health >/dev/null 2>&1; then OK=1; break; fi; sleep 2; done
[ "$OK" = 1 ]
trap - ERR INT TERM
pct set "$NEU" --onboot 1
pct set "$CT" --hostname bauabnahme-alt
pct exec "$NEU" -- df -h / || true
pct exec "$NEU" -- tailscale funnel status || true
cat <<DONE

============================================================
 Fertig. Bauabnahme läuft jetzt in Container $NEU mit $GB GB.

 Der alte Container $CT ist gestoppt und heißt "bauabnahme-alt".
 Bitte NICHT starten, solange $NEU läuft.
 Sicherung: $DATEI

 Wenn ein paar Tage alles läuft, alten Container löschen:
   pct destroy $CT
============================================================
DONE
