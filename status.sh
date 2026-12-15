#!/bin/bash
set -u
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"
CONFIG="$ROOT/run/server-config.env"
[ ! -f "$CONFIG" ] || . "$CONFIG"
PORT="${PORT:-${SAVED_PORT:-8000}}"
HOST="${HOST:-${SAVED_HOST:-127.0.0.1}}"
MAGIC_DB_PATH="${MAGIC_DB_PATH:-${SAVED_DB_PATH:-$ROOT/data/magic-world.sqlite}}"
PROBE_HOST="$HOST"
[ "$PROBE_HOST" != "0.0.0.0" ] || PROBE_HOST="127.0.0.1"
status=0

show_pid() {
  local name="$1" pidfile="$2" expected="$3" pid="" args=""
  if [ ! -f "$pidfile" ]; then
    echo "$name: stopped (no pid file)"
    return 1
  fi
  pid=$(cat "$pidfile" 2>/dev/null || true)
  if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
    args=$(ps -p "$pid" -o args= 2>/dev/null || true)
    if [[ "$args" != *"$expected"* ]]; then
      echo "$name: stopped (stale or unrelated pid=${pid})"
      return 1
    fi
    echo "$name: running pid=$pid"
    ps -p "$pid" -o pid=,etime=,cmd= 2>/dev/null || true
    return 0
  fi
  echo "$name: stopped (stale pid=${pid:-})"
  return 1
}

show_pid server "$ROOT/run/server.pid" "$ROOT/server/server.js" || status=3
show_pid tunnel "$ROOT/run/tunnel.pid" "$ROOT/run-tunnel.sh" || true

echo -n "health: "
health_body=$(curl -fsS --max-time 3 "http://${PROBE_HOST}:${PORT}/health" 2>/dev/null || true)
if [ -n "$health_body" ]; then
  printf '%s' "$health_body"
  echo
  actual_db=$(printf '%s' "$health_body" | sed -n 's/.*"dbPath":"\([^"]*\)".*/\1/p')
else
  echo "unreachable"
  status=3
fi

if [ -f "$ROOT/logs/tunnel.log" ] && [ -f "$ROOT/run/tunnel.pid" ] && kill -0 "$(cat "$ROOT/run/tunnel.pid")" 2>/dev/null \
  && [[ "$(ps -p "$(cat "$ROOT/run/tunnel.pid")" -o args= 2>/dev/null || true)" == *"$ROOT/run-tunnel.sh"* ]]; then
  segment=$(awk '/^=== attempt/{segment=""; next} {segment=segment $0 "\n"} END{printf "%s",segment}' "$ROOT/logs/tunnel.log")
  url=""
  if [[ "$segment" != *"cloudflared exited"* ]]; then
    url=$(printf '%s' "$segment" | grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' | tail -1 || true)
  fi
  [ -n "$url" ] && echo "public url: $url"
fi
MAGIC_DB_PATH="${actual_db:-$MAGIC_DB_PATH}"
if [ -f "$MAGIC_DB_PATH" ]; then
  echo "database: $MAGIC_DB_PATH ($(stat -c%s "$MAGIC_DB_PATH" 2>/dev/null || echo '?') bytes)"
else
  echo "database: $MAGIC_DB_PATH (not created yet)"
fi
exit "$status"
