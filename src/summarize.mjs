// Collect every run's summary.json into results/summary.md (tables) and results/charts.json
// (the raw samples the post's charts use). Refuses a run whose codeHash differs from the others.
// usage: summarize.mjs
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib.mjs';

const runsDir = join(ROOT, 'results', 'runs');
const runs = readdirSync(runsDir)
  .filter((d) => !d.startsWith('trial') && existsSync(join(runsDir, d, 'summary.json')))
  .map((d) => ({ dir: d, ...JSON.parse(readFileSync(join(runsDir, d, 'summary.json'), 'utf8')) }));
// Runs of one kind must come from the same code. The cold-start script was fixed and re-run
// after the other runs, so its stamp differs from theirs; both are printed.
const hashes = new Set(runs.map((r) => r.codeHash));
for (const kind of new Set(runs.map((r) => r.kind ?? 'coldstart'))) {
  const h = new Set(runs.filter((r) => (r.kind ?? 'coldstart') === kind).map((r) => r.codeHash));
  if (h.size !== 1) throw new Error(`mixed code hashes in ${kind}: ${[...h].join(', ')}`);
}
// Integer milliseconds to seconds with two decimals, rounding half up (toFixed on a float
// rounds 15.315 down to 15.31).
const sec = (ms) => Math.round(ms / 10) / 100;
const s = (ms) => (ms === null || ms === undefined ? 'n/a' : sec(ms).toFixed(2));
const lines = [`# Results (code ${[...hashes].join(', ')})`, '', 'Times in seconds. Percentiles are nearest-rank.', ''];

const prop = runs.filter((r) => r.kind === 'propagation').sort((a, b) => b.refreshMs - a.refreshMs);
lines.push('## Propagation: admin API call to the client seeing the new value', '',
  '| run | interval | mode | clients | flips | samples | missed | per-client p50 | p95 | p99 | max | slowest client per flip p50 | p95 | max | server floor p50 | max | fetches/s | Unleash CPU avg | mode switches |',
  '| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |');
for (const r of prop) {
  const c = r.perClientLagMs, w = r.slowestClientPerFlipMs, f = r.serverFloorMs;
  lines.push(`| ${r.dir} | ${r.refreshMs / 1000} s | ${r.mode} | ${r.clients} | ${r.flips} | ${r.samples} | ${r.missed} | ${s(c.p50)} | ${s(c.p95)} | ${s(c.p99)} | ${s(c.max)} | ${s(w.p50)} | ${s(w.p95)} | ${s(w.max)} | ${s(f.p50)} | ${s(f.max)} | ${r.fetchesPerSecond} | ${r.unleashCpuPct.avg}% | ${JSON.stringify(r.modeSwitches)} |`);
}
const out = runs.filter((r) => r.kind === 'outage').sort((a, b) => a.dir.localeCompare(b.dir));
lines.push('', '## Outage: Unleash killed, then started; one flip the moment /health answers', '',
  '| run | variant | interval | outage | clients on at kill | changed during outage | max poll gap in outage p50 | max | recovery flip lag p50 | p95 | max | missed |',
  '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
for (const r of out) {
  const g = r.maxPollGapDuringOutageMs, l = r.recoveryFlipLagMs;
  lines.push(`| ${r.dir} | ${r.variant} | ${r.refreshMs / 1000} s | ${s(r.serverDownMs)} | ${r.onAtKill}/${r.clients} | ${r.changedDuringOutage} | ${s(g.p50)} | ${s(g.max)} | ${s(l.p50)} | ${s(l.p95)} | ${s(l.max)} | ${r.missedWithinWindow} |`);
}
const cold = runs.find((r) => r.scenarios);
if (cold) {
  lines.push('', `## Cold starts (live flag: ${cold.liveFlag}, observed for ${cold.observeMs / 1000} s)`, '',
    '| scenario | reps | value at 0 ms | 1 s | 10 s | ready | synchronized | startUnleash resolved | startUnleash rejected |',
    '| --- | ---: | --- | --- | --- | --- | --- | --- | --- |');
  const v = (o) => Object.entries(o).map(([k, n]) => `${k} x${n}`).join(', ');
  const t = (o) => `${o.count}${o.count ? ` (p50 ${o.p50} ms)` : ''}`;
  for (const [name, c] of Object.entries(cold.scenarios)) {
    const last = `${cold.observeMs}ms`;
    lines.push(`| ${name} | ${c.reps} | ${v(c.values['0ms'])} | ${v(c.values['1000ms'])} | ${v(c.values[last])} | ${t(c.ready)} | ${t(c.synchronized)} | ${t(c.startUnleash)} | ${t(c.startUnleashRejected)} |`);
  }
}
writeFileSync(join(ROOT, 'results', 'summary.md'), `${lines.join('\n')}\n`);

const charts = { slowestPerFlipS: {}, perClientLagS: {} };
for (const r of prop) {
  const lags = JSON.parse(readFileSync(join(runsDir, r.dir, 'lags.json'), 'utf8'));
  charts.slowestPerFlipS[r.dir] = lags.flips.map((f) => sec(Math.max(...f.lagsMs)));
  // Every client sample, sorted, then every 10th, for a CDF that stays small enough to embed.
  const all = lags.flips.flatMap((f) => f.lagsMs).sort((a, b) => a - b);
  charts.perClientLagS[r.dir] = all.filter((_, i) => i % 10 === 0 || i === all.length - 1).map(sec);
}
writeFileSync(join(ROOT, 'results', 'charts.json'), `${JSON.stringify(charts)}\n`);
console.log(lines.join('\n'));
