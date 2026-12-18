# Results (code 2f7f12f4f438defc, 7fce29349b8b884c)

Times in seconds. Percentiles are nearest-rank.

## Propagation: admin API call to the client seeing the new value

| run | interval | mode | clients | flips | samples | missed | per-client p50 | p95 | p99 | max | slowest client per flip p50 | p95 | max | server floor p50 | max | fetches/s | Unleash CPU avg | mode switches |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| prop-15s | 15 s | polling | 100 | 30 | 3000 | 0 | 7.94 | 14.84 | 15.43 | 16.02 | 15.32 | 15.95 | 16.02 | 0.52 | 1.09 | 6.7 | 9.9% | {} |
| prop-streaming | 15 s | streaming | 100 | 10 | 1000 | 0 | 8.04 | 14.84 | 15.55 | 15.94 | 15.21 | 15.94 | 15.94 | 0.45 | 0.98 | 6.7 | 7.8% | {} |
| prop-5s | 5 s | polling | 100 | 40 | 4000 | 0 | 3.06 | 5.31 | 5.66 | 5.98 | 5.45 | 5.87 | 5.98 | 0.58 | 1.06 | 20 | 11.2% | {} |
| prop-1s | 1 s | polling | 100 | 60 | 6000 | 0 | 1.05 | 1.69 | 1.89 | 2.01 | 1.62 | 1.96 | 2.01 | 0.66 | 1.04 | 99.2 | 28.2% | {} |

## Outage: Unleash killed, then started; one flip the moment /health answers

| run | variant | interval | outage | clients on at kill | changed during outage | max poll gap in outage p50 | max | recovery flip lag p50 | p95 | max | missed |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| outage-direct-15s | direct | 15 s | 608.54 | 100/100 | 0 | 18.02 | 19.03 | 5.30 | 15.15 | 15.54 | 0 |
| outage-direct-1s-r1 | direct | 1 s | 71.73 | 100/100 | 0 | 4.04 | 4.39 | 1.60 | 2.11 | 2.18 | 0 |
| outage-direct-1s-r2 | direct | 1 s | 70.62 | 100/100 | 0 | 4.04 | 4.20 | 1.33 | 1.62 | 1.69 | 0 |
| outage-direct-1s-r3 | direct | 1 s | 70.13 | 100/100 | 0 | 4.02 | 4.06 | 1.29 | 1.53 | 1.62 | 0 |
| outage-proxy-15s | proxy | 15 s | 610.01 | 100/100 | 0 | 123.08 | 123.14 | 82.64 | 88.31 | 89.07 | 0 |
| outage-proxy-1s-r1 | proxy | 1 s | 71.79 | 100/100 | 0 | 12.03 | 12.30 | 8.95 | 9.45 | 9.48 | 0 |
| outage-proxy-1s-r2 | proxy | 1 s | 69.88 | 100/100 | 0 | 11.02 | 11.03 | 1.28 | 7.86 | 8.00 | 0 |
| outage-proxy-1s-r3 | proxy | 1 s | 68.85 | 100/100 | 0 | 11.02 | 11.05 | 8.06 | 8.44 | 8.50 | 0 |

## Cold starts (live flag: on, observed for 10 s)

| scenario | reps | value at 0 ms | 1 s | 10 s | ready | synchronized | startUnleash resolved | startUnleash rejected |
| --- | ---: | --- | --- | --- | --- | --- | --- | --- |
| up-empty | 20 | false x20 | true x20 | true x20 | 20 (p50 38 ms) | 20 (p50 38 ms) | 20 (p50 38 ms) | 0 |
| down-empty | 20 | false x20 | false x20 | false x20 | 0 | 0 | 0 | 20 (p50 3032 ms) |
| down-empty-fallback-true | 20 | true x20 | true x20 | true x20 | 0 | 0 | 0 | 20 (p50 3036 ms) |
| down-backup | 20 | false x20 | true x20 | true x20 | 20 (p50 29 ms) | 0 | 0 | 20 (p50 3035 ms) |
| down-bootstrap | 20 | false x20 | true x20 | true x20 | 20 (p50 29 ms) | 20 (p50 29 ms) | 20 (p50 29 ms) | 0 |
| down-stale-bootstrap-fresh-backup | 20 | false x20 | false x20 | false x20 | 20 (p50 28 ms) | 20 (p50 29 ms) | 20 (p50 30 ms) | 0 |
| down-stale-bootstrap-fresh-backup-override-false | 20 | false x20 | true x18, false x2 | true x18, false x2 | 20 (p50 28 ms) | 2 (p50 30 ms) | 2 (p50 30 ms) | 18 (p50 3035 ms) |
