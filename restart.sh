#!/bin/bash
set -eu
ROOT="$(cd "$(dirname "$0")" && pwd)"
CONFIG="$ROOT/run/server-config.env"
if [ -f "$CONFIG" ]; then
  . "$CONFIG"
  PORT="${PORT:-${SAVED_PORT:-8000}}"
  HOST="${HOST:-${SAVED_HOST:-127.0.0.1}}"
  MAGIC_DB_PATH="${MAGIC_DB_PATH:-${SAVED_DB_PATH:-$ROOT/data/magic-world.sqlite}}"
  export PORT HOST MAGIC_DB_PATH
fi
"$ROOT/stop.sh"
if [ "${1:-}" = "--public" ] || [ "${1:-}" = "--tunnel" ]; then
  "$ROOT/start.sh" --public
else
  "$ROOT/start.sh"
fi
