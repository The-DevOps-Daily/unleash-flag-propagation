#!/usr/bin/env bash
# Cold starts: a fresh SDK process per repetition, with the server up (control) and with the
# server killed, for each combination of backup file, bootstrap file and fallback.
# The live flag is ON. bootstrap-off.json is a stale snapshot taken while it was OFF.
# usage: 50-coldstart.sh <reps>
. /root/lab/remote/lib.sh
REPS=${1:-20}
export RUN_ID="coldstart-$(date +%s)"
DIR=$LAB/results/runs/coldstart
[ -e "$DIR" ] && { echo "$DIR exists, refusing to overwrite"; exit 1; }
mkdir -p "$DIR"; T=$LAB/tmp/coldstart; rm -rf "$T"; mkdir -p "$T"
export UNLEASH_URL=$DIRECT LOG_DIR=$DIR
node src/flipper.mjs set off >/dev/null; sleep 2
node src/snapshot.mjs "$T/bootstrap-off.json"
node src/flipper.mjs set on >/dev/null; sleep 2
node src/snapshot.mjs "$T/bootstrap-on.json"
# The SDK does not create backupPath. Show it: a connected client with a missing directory.
SCENARIO=prep-missing-dir BACKUP_DIR=$T/missing-dir OBSERVE_MS=3000 node src/coldstart.mjs > "$DIR/prep-missing-dir.json"
cat "$DIR/prep-missing-dir.json"; ls -l "$T/missing-dir" 2>&1 || true
# A backup file written by a client that was connected while the flag was ON.
mkdir -p "$T/backup-on"
SCENARIO=prep BACKUP_DIR=$T/backup-on OBSERVE_MS=3000 node src/coldstart.mjs > "$DIR/prep.json"
ls -l "$T/backup-on"
meta "$DIR" run="$RUN_ID" kind=coldstart reps="$REPS" observeMs=10000 liveFlag=on started="$(date -u +%FT%TZ)"
one() { # one <scenario> <rep> [env...]
  local s=$1 r=$2; shift 2
  local b=$T/run-$s-$r; mkdir -p "$b"
  env SCENARIO="$s" REP="$r" BACKUP_DIR="$b" "$@" node src/coldstart.mjs >> "$DIR/coldstart.jsonl"
}
for r in $(seq 1 "$REPS"); do one up-empty "$r"; done
docker compose kill unleash >/dev/null 2>&1; sleep 2
curl -fs -m 2 http://127.0.0.1:4242/health && { echo "server still up"; exit 1; } || echo "server down"
for r in $(seq 1 "$REPS"); do
  one down-empty "$r"
  one down-empty-fallback-true "$r" FALLBACK=true
  mkdir -p "$T/run-down-backup-$r"; cp -r "$T/backup-on/." "$T/run-down-backup-$r/"
  one down-backup "$r"
  one down-bootstrap "$r" BOOTSTRAP_FILE="$T/bootstrap-on.json"
  mkdir -p "$T/run-down-stale-bootstrap-fresh-backup-$r"; cp -r "$T/backup-on/." "$T/run-down-stale-bootstrap-fresh-backup-$r/"
  one down-stale-bootstrap-fresh-backup "$r" BOOTSTRAP_FILE="$T/bootstrap-off.json"
  mkdir -p "$T/run-down-stale-bootstrap-fresh-backup-override-false-$r"; cp -r "$T/backup-on/." "$T/run-down-stale-bootstrap-fresh-backup-override-false-$r/"
  one down-stale-bootstrap-fresh-backup-override-false "$r" BOOTSTRAP_FILE="$T/bootstrap-off.json" BOOTSTRAP_OVERRIDE=false
done
docker compose start unleash >/dev/null 2>&1; wait_healthy && echo "server back"
node -e 'const f=process.argv[1];const m=JSON.parse(require("fs").readFileSync(f));m.ended=new Date().toISOString();require("fs").writeFileSync(f,JSON.stringify(m,null,2)+"\n")' "$DIR/meta.json"
node src/analyze-coldstart.mjs "$DIR"
