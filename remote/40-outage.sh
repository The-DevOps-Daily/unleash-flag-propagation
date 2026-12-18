#!/usr/bin/env bash
# One outage run: N clients polling Unleash directly (connection refused when it dies) or through
# nginx (502 when it dies). Flag on, kill Unleash for <outage_s>, start it, flip off the moment
# /health answers, and watch for <after_s>.
# usage: 40-outage.sh <name> <direct|proxy> <refresh_ms> <outage_s> <after_s> <seed> [clients]
. /root/lab/remote/lib.sh
NAME=$1 VARIANT=$2 REFRESH=$3 OUTAGE=$4 AFTER=$5 SEED=$6 N=${7:-100}
export RUN_ID="$NAME-$(date +%s)"
DIR=$LAB/results/runs/$NAME
[ -e "$DIR" ] && { echo "$DIR exists, refusing to overwrite"; exit 1; }
mkdir -p "$DIR"
URL=$DIRECT; [ "$VARIANT" = proxy ] && URL=$PROXY
ev() { echo "{\"run\":\"$RUN_ID\",\"t\":$(date +%s%3N),\"ev\":\"$1\"}" >> "$DIR/events.jsonl"; }
RUN_ID=$RUN_ID LOG_DIR=$DIR UNLEASH_URL=$DIRECT node src/flipper.mjs set off >/dev/null
rm -f "$DIR/flips.jsonl"
meta "$DIR" run="$RUN_ID" kind=outage variant="$VARIANT" refreshMs="$REFRESH" outageS="$OUTAGE" afterS="$AFTER" clients="$N" seed="$SEED" url="$URL" started="$(date -u +%FT%TZ)"
start_stats "$DIR"
start_probe "$DIR"
start_clients "$N" "$URL" "$REFRESH" polling "$DIR" "$SEED"
wait_synced "$N" "$DIR" 120
RUN_ID=$RUN_ID LOG_DIR=$DIR UNLEASH_URL=$DIRECT node src/flipper.mjs set on >/dev/null
sed -i 's/"i":0/"i":"pre"/' "$DIR/flips.jsonl"
sleep $(( REFRESH * 2 / 1000 + 3 ))
echo "clients with flag on before the outage: $(count_value "$DIR" true)"
ev kill; docker compose kill unleash >/dev/null 2>&1; ev killed
sleep "$OUTAGE"
echo "clients with flag on at the end of the outage: $(count_value "$DIR" true)"
ev start; docker compose start unleash >/dev/null 2>&1
wait_healthy; ev healthy
RUN_ID=$RUN_ID LOG_DIR=$DIR UNLEASH_URL=$DIRECT node src/flipper.mjs set off >/dev/null
sed -i 's/"i":0/"i":"recovery"/' "$DIR/flips.jsonl"
sleep "$AFTER"
echo "clients with flag off ${AFTER}s after the recovery flip: $(count_value "$DIR" false)"
stop_clients "$DIR"; stop_probe "$DIR"; stop_stats "$DIR"
node -e 'const f=process.argv[1];const m=JSON.parse(require("fs").readFileSync(f));m.ended=new Date().toISOString();require("fs").writeFileSync(f,JSON.stringify(m,null,2)+"\n")' "$DIR/meta.json"
finish "$DIR"
node src/analyze-outage.mjs "$DIR"
