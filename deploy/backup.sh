#!/usr/bin/env bash
# Nächtliche Sicherung nach OneDrive: Datenbank-Schnappschuss (30 Tage) + alle Fotos/Pläne (fortlaufend ergänzt)
set -euo pipefail
BASE=${BASE:-/opt/bauabnahme}; ETC=${ETC:-/etc/bauabnahme}; DATA="$BASE/pb_data"
export RCLONE_CONFIG="$ETC/rclone.conf"
DEST="$(cat "$ETC/backup-ziel")"
STATUS="$BASE/letztes-backup"
trap 'echo "FEHLER $(date -Iseconds)" > "$STATUS"' ERR
STAMP="$(date +%F_%H%M)"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
sqlite3 "$DATA/data.db" ".backup '$TMP/data.db'"
[ "$(sqlite3 "$TMP/data.db" 'PRAGMA integrity_check;')" = "ok" ]
gzip -9 "$TMP/data.db"
rclone copyto "$TMP/data.db.gz" "$DEST/datenbank/data_$STAMP.db.gz"
[ -d "$DATA/storage" ] && rclone copy "$DATA/storage" "$DEST/dateien" --transfers 4 --checkers 8
rclone delete "$DEST/datenbank" --min-age 30d
echo "OK $(date -Iseconds)" > "$STATUS"
echo "Backup ok: $STAMP"
