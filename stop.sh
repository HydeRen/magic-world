#!/bin/bash
set -u
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"
CONFIG="$ROOT/run/server-config.env"
[ ! -f "$CONFIG" ] || . "$CONFIG"
PORT="${PORT:-${SAVED_PORT:-8000}}"
HOST="${HOST:-${SAVED_HOST:-127.0.0.1}}"
PROBE_HOST="$HOST"
[ "$PROBE_HOST" != "0.0.0.0" ] || PROBE_HOST="127.0.0.1"

stop_pidfile() {
  local name="$1" pidfile="$2" expected="$3" pid="" i="" args=""
  [ -f "$pidfile" ] || return 0
  pid=$(cat "$pidfile" 2>/dev/null || true)
  if [ -n "$pid" ]; then
    if kill -0 "$pid" 2>/dev/null; then
      args=$(ps -p "$pid" -o args= 2>/dev/null || true)
      if [[ "$args" != *"$expected"* ]]; then
        echo "$name pid=$pid no longer belongs to this project; leaving it untouched" >&2
        rm -f "$pidfile"
        return 0
      fi
      echo "stopping $name pid=$pid"
      # start.sh 用 setsid 启动，pid 即进程组长；优先整组终止，避免隧道脚本的子进程残留。
      kill -TERM -"$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
      for i in $(seq 1 12); do
        kill -0 "$pid" 2>/dev/null || break
        sleep 0.25
      done
      if kill -0 "$pid" 2>/dev/null; then
        kill -KILL -"$pid" 2>/dev/null || kill -KILL "$pid" 2>/dev/null || true
      fi
    else
      echo "$name pid=$pid already stopped"
    fi
  fi
  rm -f "$pidfile"
}

stop_pidfile tunnel "$ROOT/run/tunnel.pid" "$ROOT/run-tunnel.sh"
stop_pidfile server "$ROOT/run/server.pid" "$ROOT/server/server.js"

# 兜底清理：只匹配本项目命令特征，并排除 stop.sh 自身及其祖先 shell。
fallback_kill_project() {
  local signal="$1" expected="$2" pid="" args="" pgid="" ppid="" cur="$$" exclude=" $$ "
  while [ "$cur" -gt 1 ] 2>/dev/null; do
    ppid=$(ps -o ppid= -p "$cur" 2>/dev/null | tr -d ' ')
    [ -n "$ppid" ] && [ "$ppid" != "$cur" ] || break
    exclude="$exclude$ppid "
    cur="$ppid"
  done
  while read -r pid args; do
    [ -n "$pid" ] || continue
    case " $exclude " in
      *" $pid "*) continue ;;
    esac
    [[ "$args" == *"$expected"* ]] || continue
    pgid=$(ps -o pgid= -p "$pid" 2>/dev/null | tr -d ' ')
    if [ -n "$pgid" ] && [ "$pgid" != "$$" ]; then
      kill -"$signal" -- "-$pgid" 2>/dev/null || kill -"$signal" "$pid" 2>/dev/null || true
    else
      kill -"$signal" "$pid" 2>/dev/null || true
    fi
  done < <(ps -eo pid=,args=)
}
fallback_kill_project TERM "$ROOT/run-tunnel.sh"
fallback_kill_project TERM "$ROOT/server/server.js"
sleep 0.5
fallback_kill_project KILL "$ROOT/run-tunnel.sh"
fallback_kill_project KILL "$ROOT/server/server.js"

if curl -fsS --max-time 2 "http://${PROBE_HOST}:${PORT}/health" >/dev/null 2>&1; then
  echo "server still responding on port $PORT" >&2
  exit 1
fi
echo "stopped"
