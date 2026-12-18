#!/usr/bin/env bash
# Every measured run, in order. One run's failure does not stop the rest; each has its own log.
cd /root/lab
r() { local name=$1; shift; echo "$(date -u +%FT%TZ) start $name"; bash "$@" > "results/$name.log" 2>&1; echo "$(date -u +%FT%TZ) end $name exit $?"; }
r prop-15s          remote/30-propagation.sh prop-15s 15000 polling 30 25 40 101
r prop-5s           remote/30-propagation.sh prop-5s 5000 polling 40 10 16 102
r prop-1s           remote/30-propagation.sh prop-1s 1000 polling 60 4 7 103
r prop-streaming    remote/30-propagation.sh prop-streaming 15000 streaming 10 25 40 104
r outage-direct-15s remote/40-outage.sh outage-direct-15s direct 15000 600 240 201
r outage-proxy-15s  remote/40-outage.sh outage-proxy-15s proxy 15000 600 240 202
for i in 1 2 3; do
  r outage-direct-1s-r$i remote/40-outage.sh outage-direct-1s-r$i direct 1000 60 45 $((210 + i))
  r outage-proxy-1s-r$i  remote/40-outage.sh outage-proxy-1s-r$i proxy 1000 60 45 $((220 + i))
done
r coldstart remote/50-coldstart.sh 20
echo "$(date -u +%FT%TZ) suite done"
