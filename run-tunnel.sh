#!/bin/bash
ROOT="$(cd "$(dirname "$0")" && pwd)"
LOG="$ROOT/logs/tunnel.log"
mkdir -p "$ROOT/logs"
PORT="${PORT:-8000}"

BIN="${CLOUDFLARED_BIN:-}"
if [ -z "$BIN" ]; then
  if [ -x /tmp/opencode/cloudflared ]; then
    BIN=/tmp/opencode/cloudflared
  elif command -v cloudflared >/dev/null 2>&1; then
    BIN="$(command -v cloudflared)"
  else
    echo "cloudflared not found; set CLOUDFLARED_BIN=/path/to/cloudflared" >> "$LOG"
    exit 1
  fi
fi

while true; do
  echo "=== attempt $(date -u +%H:%M:%S) ===" >> "$LOG"
  "$BIN" tunnel --url "http://127.0.0.1:${PORT}" --no-autoupdate >> "$LOG" 2>&1
  echo "cloudflared exited ($?), retry in 45s" >> "$LOG"
  sleep 45
done
