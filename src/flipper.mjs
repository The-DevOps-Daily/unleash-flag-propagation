// Admin side. Subcommands:
//   setup              create FLAG with a 100% flexibleRollout strategy in "development"
//   set <on|off>       set the flag once, log the call to $LOG_DIR/flips.jsonl
//   flips <n> <minS> <maxS> <seed>   n flips with seeded random gaps, logged the same way
import { appendFileSync } from 'node:fs';
import { env, FLAG, adminHeaders, mulberry32 } from './lib.mjs';

const base = env('UNLEASH_URL'); // e.g. http://127.0.0.1:4242/api
const project = 'default';
const envName = 'development';
const h = adminHeaders();

async function api(method, path, body) {
  const res = await fetch(`${base}${path}`, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  return { status: res.status, text };
}

async function setup() {
  const c = await api('POST', `/admin/projects/${project}/features`, { name: FLAG, type: 'release' });
  console.log('create flag', c.status);
  const s = await api('GET', `/admin/projects/${project}/features/${FLAG}/environments/${envName}/strategies`);
  const strategies = s.status === 200 ? JSON.parse(s.text) : [];
  if (!strategies.length) {
    const a = await api('POST', `/admin/projects/${project}/features/${FLAG}/environments/${envName}/strategies`, {
      name: 'flexibleRollout',
      parameters: { rollout: '100', stickiness: 'default', groupId: FLAG },
    });
    console.log('add strategy', a.status);
  }
  console.log('strategies', (await api('GET', `/admin/projects/${project}/features/${FLAG}/environments/${envName}/strategies`)).text);
}

async function set(on, i = 0) {
  const run = env('RUN_ID');
  const tSent = Date.now();
  const r = await api('POST', `/admin/projects/${project}/features/${FLAG}/environments/${envName}/${on ? 'on' : 'off'}`);
  const tAck = Date.now();
  appendFileSync(`${env('LOG_DIR')}/flips.jsonl`, `${JSON.stringify({ run, i, to: on, tSent, tAck, status: r.status })}\n`);
  if (r.status >= 300) throw new Error(`flip failed ${r.status} ${r.text}`);
  return tAck - tSent;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const [cmd, ...args] = process.argv.slice(2);
if (cmd === 'setup') await setup();
else if (cmd === 'set') console.log('set', args[0], await set(args[0] === 'on'), 'ms');
else if (cmd === 'flips') {
  const [n, minS, maxS, seed] = args.map(Number);
  const rnd = mulberry32(seed);
  // Start from a known state: off, then flip on/off alternately.
  let on = true;
  for (let i = 1; i <= n; i++) {
    const gap = (minS + rnd() * (maxS - minS)) * 1000;
    await sleep(gap);
    const ms = await set(on, i);
    console.log(`flip ${i}/${n} -> ${on ? 'on' : 'off'} (${ms} ms), next gap drawn`);
    on = !on;
  }
} else {
  console.error('usage: flipper.mjs setup | set on|off | flips n minS maxS seed');
  process.exit(2);
}
