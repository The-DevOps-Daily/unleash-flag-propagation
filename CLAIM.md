# Claim

Written on 2026-12-18, after reading the Unleash 8.4.0 server source, the Unleash API docs and
the source of `unleash-client` 6.12.2 (the Node SDK), and before any measured run.

## What the reader should believe afterwards

Open-source Unleash has no push to backend SDKs. The SSE endpoint the Node SDK uses in
`experimentalMode: { type: 'streaming' }` (`/api/client/streaming`) is marked "Enterprise
feature" in the API docs, and the open-source server has only a CORS rule for that path, no
route. So on open source, a flag flip reaches every SDK client in about one polling interval:
at the default 15 s, the last of 100 clients gets it roughly 15 s after the flip, and the only
way to make that faster is a shorter interval, which costs requests.

When the server dies, clients that are already running keep serving the last values they
fetched for as long as the outage lasts. A client that starts during the outage serves its
backup file if it can find one, a bootstrap file if you gave it one, and otherwise the
hardcoded fallback (`false` unless you pass one). `await startUnleash()` waits for a
successful fetch or a bootstrap, so with only a backup file it does not return while the
server is down. If a proxy in front of Unleash answers 502 during the outage, the SDK backs
off to up to 11 times the interval and steps back down one interval per successful poll, so
the first flip after the server recovers takes much longer than one interval. With a closed
port (connection refused) there is no backoff.

## Predictions

| Experiment | Prediction | What would prove it wrong |
| --- | --- | --- |
| Streaming mode against the OSS server | `/api/client/streaming` answers 404 and every client switches to polling at once | the stream connects, or clients stay in streaming mode |
| Server floor (probe polling the client API every 50 ms) | under 1.5 s from the admin API call to a changed response (the server refreshes its revision id every 1 s) | a floor above 2 s |
| Propagation, 100 clients, 15 s interval | per-client lag roughly uniform 0 to 16 s; the slowest client per flip between 14 and 17 s | p95 per-client lag above 20 s, or a flip that reaches all clients in under 10 s |
| Propagation, 5 s and 1 s interval | the same shape, scaled to the interval plus the server floor | lag that does not scale with the interval |
| Running clients, 10-minute outage | 0 of 100 clients change value during the outage | any client flipping to the fallback |
| Recovery, direct (connection refused) | first flip after recovery reaches all clients within about one interval | a lag above 2 intervals |
| Recovery, behind nginx (502) | first flip after recovery takes several intervals (7 to 8 at 15 s after 10 minutes, about 10 at 1 s after 60 s) | a lag within one interval |
| Cold start, server down, no backup, no bootstrap | `isEnabled` returns the fallback; `startUnleash` does not resolve within 10 s | a value other than the fallback |
| Cold start, server down, backup file | serves the backed-up value; `startUnleash` does not resolve | `startUnleash` resolves |
| Cold start, server down, bootstrap file | serves the bootstrapped value; `startUnleash` resolves | `startUnleash` hangs |
| Stale bootstrap plus fresh backup | with the default `bootstrapOverride: true` the stale bootstrap wins | the backup wins |
