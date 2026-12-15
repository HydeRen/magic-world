#!/bin/bash
set -u
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"
mkdir -p "$ROOT/run" "$ROOT/logs" "$ROOT/data"
CONFIG="$ROOT/run/server-config.env"
[ ! -f "$CONFIG" ] || . "$CONFIG"
PORT="${PORT:-${SAVED_PORT:-8000}}"
HOST="${HOST:-${SAVED_HOST:-127.0.0.1}}"
MAGIC_DB_PATH="${MAGIC_DB_PATH:-${SAVED_DB_PATH:-$ROOT/data/magic-world.sqlite}}"
PROBE_HOST="$HOST"
[ "$PROBE_HOST" != "0.0.0.0" ] || PROBE_HOST="127.0.0.1"
export PORT HOST MAGIC_DB_PATH
PUBLIC=0
if [ "${1:-}" = "--public" ] || [ "${1:-}" = "--tunnel" ]; then PUBLIC=1; fi

rotate_log() {
  local f="$1" size=0
  [ -f "$f" ] || return 0
  size=$(stat -c%s "$f" 2>/dev/null || echo 0)
  if [ "$size" -gt 10485760 ]; then mv -f "$f" "$f.1"; : > "$f"; fi
}
is_running() {
  local pidfile="$1" expected="$2" pid="" args=""
  [ -f "$pidfile" ] || return 1
  pid=$(cat "$pidfile" 2>/dev/null || true)
  [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null || return 1
  args=$(ps -p "$pid" -o args= 2>/dev/null || true)
  [[ "$args" == *"$expected"* ]]
}
find_node() {
  if [ -n "${NODE_BIN:-}" ] && [ -x "${NODE_BIN:-}" ]; then echo "$NODE_BIN"; return; fi
  if command -v node >/dev/null 2>&1; then command -v node; return; fi
  if [ -x /tmp/opencode/node-v20.19.5-linux-x64/bin/node ]; then echo /tmp/opencode/node-v20.19.5-linux-x64/bin/node; return; fi
  return 1
}
wait_health() {
  local i=0 pid="$1" body=""
  for i in $(seq 1 40); do
    if ! kill -0 "$pid" 2>/dev/null; then return 1; fi
    body=$(curl -fsS --max-time 1 "http://${PROBE_HOST}:${PORT}/health" 2>/dev/null || true)
    if [[ "$body" == *"\"pid\":$pid"* ]]; then return 0; fi
    sleep 0.25
  done
  return 1
}

rotate_log "$ROOT/logs/server.log"
rotate_log "$ROOT/logs/tunnel.log"

if is_running "$ROOT/run/server.pid" "$ROOT/server/server.js"; then
  echo "server already running pid=$(cat "$ROOT/run/server.pid")"
else
  NODE="$(find_node || true)"
  if [ -z "$NODE" ]; then
    echo "未找到 Node.js。请先安装 Node.js 20+，或设置 NODE_BIN=/path/to/node" >&2
    exit 1
  fi
  if [ ! -d "$ROOT/node_modules/ws" ] || [ ! -d "$ROOT/node_modules/better-sqlite3" ] || [ ! -f "$ROOT/node_modules/three/build/three.module.js" ]; then
    echo "缺少依赖，请先执行：npm install" >&2
    exit 1
  fi
  rm -f "$ROOT/run/server.pid"
  printf 'SAVED_PORT=%q\nSAVED_HOST=%q\nSAVED_DB_PATH=%q\n' "$PORT" "$HOST" "$MAGIC_DB_PATH" > "$CONFIG"
  setsid "$NODE" "$ROOT/server/server.js" >>"$ROOT/logs/server.log" 2>&1 &
  echo $! > "$ROOT/run/server.pid"
  echo "server starting pid=$(cat "$ROOT/run/server.pid")"
  if ! wait_health "$(cat "$ROOT/run/server.pid")"; then
    echo "服务器启动失败，最近日志：" >&2
    tail -40 "$ROOT/logs/server.log" >&2 || true
    kill -TERM -"$(cat "$ROOT/run/server.pid")" 2>/dev/null || true
    rm -f "$ROOT/run/server.pid"
    exit 1
  fi
  if command -v curl >/dev/null 2>&1; then
    echo "health: $(curl -fsS --max-time 3 "http://${PROBE_HOST}:${PORT}/health" 2>/dev/null || true)"
  fi
fi

if [ "$PUBLIC" = "1" ]; then
  rotate_log "$ROOT/logs/tunnel-script.log"
  if is_running "$ROOT/run/tunnel.pid" "$ROOT/run-tunnel.sh"; then
    echo "tunnel already running pid=$(cat "$ROOT/run/tunnel.pid")"
  else
    rm -f "$ROOT/run/tunnel.pid"
    setsid bash "$ROOT/run-tunnel.sh" >>"$ROOT/logs/tunnel-script.log" 2>&1 &
    echo $! > "$ROOT/run/tunnel.pid"
    echo "tunnel starting pid=$(cat "$ROOT/run/tunnel.pid")"
    for i in $(seq 1 40); do
      segment=$(awk '/^=== attempt/{segment=""; next} {segment=segment $0 "\n"} END{printf "%s",segment}' "$ROOT/logs/tunnel.log" 2>/dev/null || true)
      url=""
      if [[ "$segment" != *"cloudflared exited"* ]]; then
        url=$(printf '%s' "$segment" | grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' | tail -1 || true)
      fi
      if [ -n "$url" ]; then echo "public url: $url"; break; fi
      sleep 1
    done
  fi
fi

echo "local url: http://127.0.0.1:${PORT}/"
