// Cold starts grouped by scenario: the value served at each time, and how often 'ready',
// 'synchronized' and `await startUnleash()` happened within the observation window.
// usage: analyze-coldstart.mjs <run dir>
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pct, readJsonl } from './lib.mjs';

const dir = process.argv[2];
const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'));
const rows = readJsonl(join(dir, 'coldstart.jsonl'));
const bad = rows.filter((r) => r.run !== meta.run);
if (bad.length) throw new Error(`${bad.length} rows from another run, refusing`);
const out = {};
for (const r of rows) (out[r.scenario] ??= []).push(r);
const summary = { run: meta.run, codeHash: meta.codeHash, liveFlag: meta.liveFlag, observeMs: Number(meta.observeMs), scenarios: {} };
for (const [s, list] of Object.entries(out)) {
  const values = {};
  for (const label of Object.keys(list[0].values)) {
    values[label] = {};
    for (const r of list) values[label][r.values[label]] = (values[label][r.values[label]] ?? 0) + 1;
  }
  const t = (k) => { const a = list.map((r) => r[k]).filter((x) => x !== null); return { count: a.length, p50: pct(a, 50), max: a.length ? Math.max(...a) : null }; };
  summary.scenarios[s] = { reps: list.length, values, ready: t('ready'), synchronized: t('synchronized'), startUnleash: t('startUnleash'), startUnleashRejected: t('startUnleashRejected'), rejectReasons: [...new Set(list.map((r) => r.rejectReason).filter(Boolean))] };
}
writeFileSync(join(dir, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify(summary, null, 2));
