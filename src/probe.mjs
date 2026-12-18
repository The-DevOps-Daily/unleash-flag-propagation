// The server floor: polls the client features API directly every PROBE_MS (default 50 ms),
// with no SDK and no ETag, and logs when FLAG's enabled state in the response changes.
import { createWriteStream } from 'node:fs';
import { env, FLAG } from './lib.mjs';

const run = env('RUN_ID');
const url = `${env('UNLEASH_URL')}/client/features`;
const every = Number(env('PROBE_MS', '50'));
const out = createWriteStream(`${env('LOG_DIR')}/probe.jsonl`, { flags: 'a' });
const log = (o) => out.write(`${JSON.stringify({ run, t: Date.now(), ...o })}\n`);
const headers = { Authorization: env('UNLEASH_CLIENT_TOKEN') };

let last;
let stopped = false;
let n = 0;
let fails = 0;
let state;
const up = (s) => { if (s !== state) { log({ ev: s ? 'up' : 'down' }); state = s; } };
async function tick() {
  const t0 = Date.now();
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(5000) });
    n++;
    up(res.ok);
    if (res.ok) {
      const body = await res.json();
      const f = body.features.find((x) => x.name === FLAG);
      const v = f ? f.enabled : null;
      if (v !== last) {
        log({ ev: 'value', v, tReq: t0, ms: Date.now() - t0 });
        last = v;
      }
    } else {
      fails++;
    }
  } catch {
    fails++;
    up(false);
  }
  if (!stopped) setTimeout(tick, Math.max(0, every - (Date.now() - t0)));
}
log({ ev: 'start', every });
tick();
const stop = () => {
  stopped = true;
  log({ ev: 'stop', requests: n, fails });
  out.end(() => process.exit(0));
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
