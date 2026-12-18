// Per flip and per client: time from the admin API call (tSent) to the client's first
// 'value' event with the new value. Refuses files from another run.
// usage: analyze-propagation.mjs <run dir>
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pct, readJsonl } from './lib.mjs';

const dir = process.argv[2];
const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'));
const same = (rows, what) => {
  const bad = rows.filter((r) => r.run !== meta.run);
  if (bad.length) throw new Error(`${what}: ${bad.length} rows from another run (${bad[0].run}), refusing`);
  return rows;
};
const flips = same(readJsonl(join(dir, 'flips.jsonl')), 'flips').filter((f) => typeof f.i === 'number' && f.i > 0);
const files = readdirSync(dir).filter((f) => /^client-\d+\.jsonl(\.gz)?$/.test(f));
const clients = files.map((f) => same(readJsonl(join(dir, f)), f));
const probe = same(readJsonl(join(dir, 'probe.jsonl')), 'probe');

const lags = flips.map(() => []);
let missed = 0;
let fetches = 0;
const modes = {};
const warns = {};
let errors = 0;
const tFirst = flips[0].tSent;
const tLast = flips.at(-1).tSent;
for (const rows of clients) {
  const values = rows.filter((r) => r.ev === 'value');
  for (const r of rows) {
    if (['changed', 'unchanged', 'warn', 'error'].includes(r.ev) && r.t >= tFirst && r.t <= tLast) fetches++;
    if (r.ev === 'mode') modes[`${r.from}->${r.to}`] = (modes[`${r.from}->${r.to}`] ?? 0) + 1;
    if (r.ev === 'warn') warns[r.msg] = (warns[r.msg] ?? 0) + 1;
    if (r.ev === 'error') errors++;
  }
  flips.forEach((f, k) => {
    const end = flips[k + 1]?.tSent ?? Infinity;
    const hit = values.find((v) => v.v === f.to && v.t >= f.tSent && v.t < end);
    if (hit) lags[k].push(hit.t - f.tSent);
    else missed++;
  });
}
const probeVals = probe.filter((r) => r.ev === 'value');
const floor = flips.map((f, k) => {
  const end = flips[k + 1]?.tSent ?? Infinity;
  const hit = probeVals.find((v) => v.v === f.to && v.t >= f.tSent && v.t < end);
  return hit ? hit.t - f.tSent : null;
});
const all = lags.flat();
const slowest = lags.map((l) => (l.length ? Math.max(...l) : null)).filter((x) => x !== null);
const median = lags.map((l) => pct(l, 50)).filter((x) => x !== null);
const stats = readFileSync(join(dir, 'stats.txt'), 'utf8').split('\n').filter(Boolean).map((l) => l.split(' '));
// CPU only between the first and the last flip, so the burst of 100 clients starting up and
// registering does not count.
const cpu = (name) => stats.filter((s) => s[1].includes(name) && Number(s[0]) >= tFirst && Number(s[0]) <= tLast).map((s) => parseFloat(s[2]));
const rss = stats.filter((s) => s[1] === 'clients_rss_kb').map((s) => Number(s[2]));
const s5 = (a) => ({ n: a.length, p50: pct(a, 50), p95: pct(a, 95), p99: pct(a, 99), max: a.length ? Math.max(...a) : null });
const summary = {
  run: meta.run, codeHash: meta.codeHash, kind: meta.kind, refreshMs: Number(meta.refreshMs), mode: meta.mode,
  clients: clients.length, flips: flips.length, samples: all.length, missed,
  perClientLagMs: s5(all),
  slowestClientPerFlipMs: s5(slowest),
  medianClientPerFlipMs: s5(median),
  serverFloorMs: s5(floor.filter((x) => x !== null)),
  probeMissed: floor.filter((x) => x === null).length,
  adminApiMs: s5(flips.map((f) => f.tAck - f.tSent)),
  fetchesPerSecond: +(fetches / ((tLast - tFirst) / 1000)).toFixed(1),
  modeSwitches: modes, warnings: warns, errors,
  unleashCpuPct: { avg: +(cpu('unleash').reduce((a, b) => a + b, 0) / cpu('unleash').length).toFixed(1), max: Math.max(...cpu('unleash')) },
  postgresCpuPct: { avg: +(cpu('db').reduce((a, b) => a + b, 0) / cpu('db').length).toFixed(1), max: Math.max(...cpu('db')) },
  clientsRssMbMax: Math.round(Math.max(...rss) / 1024),
};
writeFileSync(join(dir, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`);
writeFileSync(join(dir, 'lags.json'), `${JSON.stringify({ run: meta.run, flips: flips.map((f, k) => ({ i: f.i, to: f.to, floorMs: floor[k], lagsMs: lags[k] })) })}\n`);
console.log(JSON.stringify(summary, null, 2));
