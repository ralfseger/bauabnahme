#!/usr/bin/env bash
# Holt neue Versionen aus GitHub und startet bei Änderungen neu.
set -euo pipefail
BASE=/opt/bauabnahme; APP="$BASE/app"
# Echtbetrieb folgt main, Testsystem folgt test (steht je Server in /etc/bauabnahme/branch)
BRANCH="$(cat /etc/bauabnahme/branch 2>/dev/null || true)"; BRANCH="${BRANCH:-main}"
G(){ git -c safe.directory="$APP" -C "$APP" "$@"; }
changed=0
if [ "${1:-}" != "--install-binary" ]; then
  G fetch -q --depth 1 origin "refs/heads/$BRANCH"
  if [ "$(G rev-parse HEAD)" != "$(G rev-parse FETCH_HEAD)" ]; then
    G reset -q --hard FETCH_HEAD; changed=1
  fi
fi
WANT="$(cat "$APP/deploy/pocketbase-version")"
HAVE="$("$BASE/pocketbase" --version 2>/dev/null | awk '{print $3}' || true)"
if [ "$WANT" != "$HAVE" ]; then
  case "$(uname -m)" in x86_64) ARCH=amd64;; aarch64) ARCH=arm64;; *) echo "Unbekannte Architektur"; exit 1;; esac
  TMP="$(mktemp -d)"
  curl -fsSL -o "$TMP/pb.zip" "https://github.com/pocketbase/pocketbase/releases/download/v$WANT/pocketbase_${WANT}_linux_${ARCH}.zip"
  unzip -oq "$TMP/pb.zip" pocketbase -d "$TMP" && install -m 755 "$TMP/pocketbase" "$BASE/pocketbase"; rm -rf "$TMP"; changed=1
fi
chown -R bauabnahme:bauabnahme "$APP" "$BASE/pocketbase" 2>/dev/null || true
if [ "$changed" = 1 ] && systemctl is-active -q bauabnahme; then systemctl restart bauabnahme; echo "Aktualisiert."; fi
