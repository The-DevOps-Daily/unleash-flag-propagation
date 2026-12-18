#!/usr/bin/env bash
# One propagation run: probe + N SDK client processes, then seeded random flips.
# usage: 30-propagation.sh <name> <refresh_ms> <polling|streaming> <flips> <min_gap_s> <max_gap_s> <seed> [clients]
. /root/lab/remote/lib.sh
NAME=$1 REFRESH=$2 MODE=$3 FLIPS=$4 MIN=$5 MAX=$6 SEED=$7 N=${8:-100}
export RUN_ID="$NAME-$(date +%s)"
DIR=$LAB/results/runs/$NAME
[ -e "$DIR" ] && { echo "$DIR exists, refusing to overwrite"; exit 1; }
mkdir -p "$DIR"
RUN_ID=$RUN_ID LOG_DIR=$DIR UNLEASH_URL=$DIRECT node src/flipper.mjs set off >/dev/null
mv "$DIR/flips.jsonl" "$DIR/flip0-reset.jsonl"
sleep 2
meta "$DIR" run="$RUN_ID" kind=propagation refreshMs="$REFRESH" mode="$MODE" clients="$N" flips="$FLIPS" minGapS="$MIN" maxGapS="$MAX" seed="$SEED" url="$DIRECT" started="$(date -u +%FT%TZ)"
start_stats "$DIR"
start_probe "$DIR"
start_clients "$N" "$DIRECT" "$REFRESH" "$MODE" "$DIR" "$SEED"
wait_synced "$N" "$DIR" 120
sleep $(( REFRESH / 1000 + 2 ))
echo "clients with flag off before flips: $(count_value "$DIR" false)"
RUN_ID=$RUN_ID LOG_DIR=$DIR UNLEASH_URL=$DIRECT node src/flipper.mjs flips "$FLIPS" "$MIN" "$MAX" "$SEED"
sleep $(( REFRESH * 2 / 1000 + 3 ))
stop_clients "$DIR"; stop_probe "$DIR"; stop_stats "$DIR"
node -e 'const f=process.argv[1];const m=JSON.parse(require("fs").readFileSync(f));m.ended=new Date().toISOString();require("fs").writeFileSync(f,JSON.stringify(m,null,2)+"\n")' "$DIR/meta.json"
finish "$DIR"
node src/analyze-propagation.mjs "$DIR"
