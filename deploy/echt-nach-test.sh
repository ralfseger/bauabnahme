#!/usr/bin/env bash
# Kopiert alle Daten vom Echtsystem ins Testsystem (in der Proxmox-Shell ausführen):
# Projekte, Mängel, Stammdaten, Nutzer samt Passwörtern, Pläne, Fotos und Dateien.
# Das Echtsystem wird nur gelesen. Der bisherige Inhalt des Testsystems wird ersetzt.
# Mailversand und SMTP-Zugang werden in der Kopie abgeschaltet bzw. entfernt.
set -Eeuo pipefail
B=/opt/bauabnahme
say(){ printf '\n\033[1;33m==> %s\033[0m\n' "$*"; }
die(){ echo "Abbruch: $*" >&2; exit 1; }
command -v pct >/dev/null || die "Bitte in der Shell des Proxmox-Hosts ausführen."
id(){ pct list | awk -v h="$1" 'NR>1 && $2=="running" && $NF==h{print $1}'; }
ECHT="$(id bauabnahme)"; TEST="$(id bauabnahme-test)"
[[ "$ECHT" =~ ^[0-9]+$ ]] || die "Kein eindeutiger laufender Container 'bauabnahme' gefunden."
[[ "$TEST" =~ ^[0-9]+$ ]] || die "Kein eindeutiger laufender Container 'bauabnahme-test' gefunden."
im(){ local c="$1"; shift; pct exec "$c" -- bash -c "set -euo pipefail; $1" </dev/null; }
[ "$(im "$TEST" 'cat /etc/bauabnahme/branch')" = test ] || die "Container $TEST ist nicht als Testsystem eingerichtet."

echo "Quelle: Container $ECHT (Echtsystem, wird nur gelesen)"
echo "Ziel:   Container $TEST (Testsystem, bisheriger Inhalt wird ersetzt)"
read -rp "Fortfahren? (ja/nein) " A </dev/tty; [ "$A" = ja ] || die "nichts geändert."

TMP="$(mktemp -d /var/tmp/bauabnahme.XXXXXX)"; chmod 700 "$TMP"; GESTOPPT=0
ende(){ local rc=$?; trap - EXIT; rm -rf "$TMP"; im "$ECHT" 'rm -rf /var/tmp/ba-kopie' || true
  if [ "$rc" -ne 0 ]; then
    if [ "$GESTOPPT" = 1 ]; then echo "Fehler – stelle das Testsystem wieder her."
      im "$TEST" "systemctl stop bauabnahme || true; if [ -d $B/pb_data.vorher ]; then rm -rf $B/pb_data; mv $B/pb_data.vorher $B/pb_data; fi; rm -rf $B/pb_data.neu; systemctl start bauabnahme" || true; fi
    echo "Nicht abgeschlossen. Bitte die Ausgabe an Claude schicken."; fi
  exit "$rc"; }
trap ende EXIT

say "Prüfe Werkzeuge und Speicherplatz"
for c in "$ECHT" "$TEST"; do im "$c" 'command -v sqlite3 >/dev/null || { apt-get update -qq; apt-get install -y -qq sqlite3 >/dev/null; }'; done
GROSS="$(im "$ECHT" "du -sm --exclude=backups $B/pb_data | cut -f1" | tr -dc 0-9)"
DBGR="$(im "$ECHT" "du -sm $B/pb_data/data.db | cut -f1" | tr -dc 0-9)"
FREI_E="$(im "$ECHT" "df -BM --output=avail $B | tail -1" | tr -dc 0-9)"
FREI_T="$(im "$TEST" "df -BM --output=avail $B | tail -1" | tr -dc 0-9)"
FREI_H="$(df -BM --output=avail "$TMP" | tail -1 | tr -dc 0-9)"
echo "Daten: $GROSS MB, frei im Testsystem: $FREI_T MB"
[ "$FREI_E" -gt $((DBGR+200)) ] || die "Zu wenig Platz im Echtsystem ($FREI_E MB frei)."
[ "$FREI_T" -gt $((GROSS+500)) ] || die "Zu wenig Platz im Testsystem. Vergrößern: pct resize $TEST rootfs +5G"
[ "$FREI_H" -gt $((GROSS+500)) ] || die "Zu wenig Platz auf dem Proxmox-Host ($FREI_H MB frei)."

say "Lese Daten aus dem Echtsystem"
im "$ECHT" "umask 077; rm -rf /var/tmp/ba-kopie; mkdir /var/tmp/ba-kopie; sqlite3 $B/pb_data/data.db \".backup '/var/tmp/ba-kopie/data.db'\"; [ \"\$(sqlite3 /var/tmp/ba-kopie/data.db 'PRAGMA integrity_check;')\" = ok ]; mkdir -p $B/pb_data/storage"
# Ein- und Ausgaben umleiten, damit pct exec kein Terminal dazwischenschaltet
pct exec "$ECHT" -- tar -cf - -C /var/tmp/ba-kopie data.db -C "$B/pb_data" storage </dev/null >"$TMP/daten.tar" 2>"$TMP/fehler" || { cat "$TMP/fehler"; exit 1; }
tar -tf "$TMP/daten.tar" >"$TMP/liste"
ANZ="$(grep -c '^storage/.*[^/]$' "$TMP/liste" || true)"

say "Übertrage ins Testsystem"
im "$TEST" "rm -rf $B/pb_data.neu; mkdir $B/pb_data.neu"
pct exec "$TEST" -- tar -xf - -C "$B/pb_data.neu" <"$TMP/daten.tar" >"$TMP/aus" 2>"$TMP/fehler" || { cat "$TMP/fehler"; exit 1; }
[ "$(im "$TEST" "find $B/pb_data.neu/storage -type f | wc -l" | tr -dc 0-9)" = "$ANZ" ] || die "Anzahl der Dateien stimmt nicht überein."
URL="$( (im "$TEST" 'tailscale funnel status' 2>/dev/null || true) | grep -oE 'https://[A-Za-z0-9.-]+' | head -1 || true)"
cat >"$TMP/test.sql" <<SQL
UPDATE _params SET value=json_set(value,'\$.smtp.enabled',json('false'),'\$.smtp.host','','\$.smtp.username','','\$.smtp.password','','\$.backups.cron','','\$.meta.appURL','${URL:-http://localhost}') WHERE id='settings';
UPDATE users SET tokenKey=lower(hex(randomblob(25)));
UPDATE _superusers SET tokenKey=lower(hex(randomblob(25)));
SQL
pct exec "$TEST" -- sqlite3 -bail "$B/pb_data.neu/data.db" <"$TMP/test.sql" >"$TMP/aus" 2>"$TMP/fehler" || { cat "$TMP/fehler"; exit 1; }
[ "$(im "$TEST" "sqlite3 $B/pb_data.neu/data.db \"SELECT json_extract(value,'\\\$.smtp.enabled') FROM _params WHERE id='settings';\"" | tr -dc 0-9)" = 0 ] || die "Mailversand ließ sich in der Kopie nicht abschalten."

GESTOPPT=1
im "$TEST" "systemctl stop bauabnahme; rm -rf $B/pb_data.vorher; mv $B/pb_data $B/pb_data.vorher; mv $B/pb_data.neu $B/pb_data; chown -R bauabnahme:bauabnahme $B/pb_data; systemctl start bauabnahme"
OK=0; for _ in $(seq 1 45); do if im "$TEST" 'curl -fs http://127.0.0.1:8090/api/health' >/dev/null 2>&1; then OK=1; break; fi; sleep 2; done
[ "$OK" = 1 ] || die "Das Testsystem startet mit den kopierten Daten nicht."
GESTOPPT=0
im "$TEST" "rm -rf $B/pb_data.vorher"
NUTZER="$(im "$TEST" "sqlite3 $B/pb_data/data.db 'SELECT count(*) FROM users;'" | tr -dc 0-9)"
cat <<DONE

============================================================
 Fertig. $NUTZER Nutzer und $ANZ Dateien sind im Testsystem.

 Adresse:    ${URL:-siehe tailscale funnel status}
 Anmeldung:  E-Mail und Passwort wie im Echtsystem
 Mailversand im Testsystem: aus
============================================================
DONE
