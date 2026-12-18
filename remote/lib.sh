# Shared helpers for the scripts that run on the droplet.
set -euo pipefail
LAB=/root/lab
cd "$LAB"
set -a; . "$LAB/.env"; set +a
DIRECT=http://127.0.0.1:4242/api
PROXY=http://127.0.0.1:8080/api
export FLAG=demo-flag

meta() { # meta <dir> key=value...
  local dir=$1; shift
  node -e '
    const [dir, ...kv] = process.argv.slice(1);
    import(process.cwd() + "/src/lib.mjs").then(({ codeHash }) => {
      const m = { codeHash: codeHash(), node: process.version };
      for (const p of kv) { const i = p.indexOf("="); m[p.slice(0, i)] = p.slice(i + 1); }
      require("fs").writeFileSync(dir + "/meta.json", JSON.stringify(m, null, 2) + "\n");
    });' "$dir" "$@"
}

start_clients() { # start_clients <n> <url> <refresh_ms> <mode> <logdir> <seed>
  local n=$1 url=$2 refresh=$3 mode=$4 dir=$5 seed=$6
  local tmp=$LAB/tmp/$RUN_ID; rm -rf "$tmp"; mkdir -p "$tmp"
  RANDOM=$seed
  : > "$dir/pids"
  for i in $(seq 1 "$n"); do
    # Random start offset inside one interval, so poll phases are spread like real pods.
    local delay; delay=$(awk -v r=$RANDOM -v ms="$refresh" 'BEGIN{printf "%.3f", (r/32768)*ms/1000}')
    ( sleep "$delay"; exec env CLIENT_ID=$i RUN_ID=$RUN_ID LOG_DIR=$dir BACKUP_DIR=$tmp/backup-$i \
        UNLEASH_URL=$url REFRESH_MS=$refresh MODE=$mode node src/client.mjs ) >> "$dir/clients.log" 2>&1 &
    echo $! >> "$dir/pids"
  done
}

wait_synced() { # wait_synced <n> <dir> <timeout_s>
  local n=$1 dir=$2 to=$3 c=0
  for _ in $(seq 1 "$to"); do
    c=$( (grep -l '"ev":"synchronized"' "$dir"/client-*.jsonl 2>/dev/null || true) | wc -l)
    [ "$c" -ge "$n" ] && { echo "all $n clients synchronized"; return 0; }
    sleep 1
  done
  echo "only $c of $n synchronized after ${to}s"; return 1
}

count_value() { # count_value <dir> <true|false>: clients whose last logged value is $2
  local dir=$1 want=$2 c=0
  for f in "$dir"/client-*.jsonl; do
    last=$(grep '"ev":"value"' "$f" | tail -1 | grep -o '"v":[a-z]*' | cut -d: -f2 || true)
    if [ "$last" = "$want" ]; then c=$((c+1)); fi
  done
  echo "$c"
}

stop_clients() { # stop_clients <dir>
  local dir=$1
  pkill -TERM -f 'node src/client.mjs' || true
  for _ in $(seq 1 30); do pgrep -f 'node src/client.mjs' >/dev/null || break; sleep 1; done
}

start_probe() { RUN_ID=$RUN_ID LOG_DIR=$1 UNLEASH_URL=$DIRECT node src/probe.mjs >> "$1/probe.log" 2>&1 & echo $! > "$1/probe.pid"; }
stop_probe() { kill -TERM "$(cat "$1/probe.pid")" 2>/dev/null || true; sleep 1; rm -f "$1/probe.pid"; }

start_stats() { # docker stats + client RSS every 5 s
  ( while true; do
      ts=$(date +%s%3N)
      docker stats --no-stream --format '{{.Name}} {{.CPUPerc}} {{.MemUsage}}' | sed "s/^/$ts /"
      pids=$(pgrep -d, -f 'node src/client.mjs' || true)
      echo "$ts clients_rss_kb $( [ -n "$pids" ] && ps -o rss= -p "$pids" | awk '{s+=$1} END{print s+0}' || echo 0) clients $(echo "$pids" | tr , '\n' | grep -c . || true)"
      sleep 5
    done ) > "$1/stats.txt" 2>&1 & echo $! > "$1/stats.pid"
}
stop_stats() { kill "$(cat "$1/stats.pid")" 2>/dev/null || true; rm -f "$1/stats.pid"; }

wait_healthy() { for _ in $(seq 1 120); do curl -fs http://127.0.0.1:4242/health >/dev/null && return 0; sleep 0.25; done; return 1; }

finish() { # gzip the big logs
  gzip -f "$1"/client-*.jsonl "$1"/probe.jsonl 2>/dev/null || true
  rm -f "$1/pids"
}

cleanup() { # stop every background process this run started, also when a step fails
  pkill -TERM -f 'node src/client.mjs' 2>/dev/null || true
  pkill -TERM -f 'node src/probe.mjs' 2>/dev/null || true
  [ -n "${DIR:-}" ] && [ -f "$DIR/stats.pid" ] && kill "$(cat "$DIR/stats.pid")" 2>/dev/null || true
}
trap cleanup EXIT
