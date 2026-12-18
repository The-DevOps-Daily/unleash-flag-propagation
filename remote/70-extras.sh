#!/usr/bin/env bash
# The two measurements outside the suite, as they were run by hand during the lab:
# what the server answers on the streaming endpoint (before the suite), and Unleash CPU with
# no clients for 2 minutes (after the suite).
. /root/lab/remote/lib.sh
UNLEASH_URL=$DIRECT node src/check-streaming.mjs | tee results/25-streaming-endpoint.txt
curl -fs http://127.0.0.1:4242/health >/dev/null
{ echo "# Unleash and Postgres CPU with no clients, docker stats every 5 s for 2 minutes, $(date -u +%FT%TZ)"
  for i in $(seq 1 24); do docker stats --no-stream --format "{{.Name}} {{.CPUPerc}} {{.MemUsage}}" | grep -E "unleash|db"; sleep 5; done
} > results/70-idle-cpu.txt
awk '/unleash/ {gsub("%","",$2); s+=$2; n++} END {printf "unleash idle avg %.1f%% over %d samples\n", s/n, n}' results/70-idle-cpu.txt
