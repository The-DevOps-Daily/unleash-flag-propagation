// Outage run: did any client change value while Unleash was down, how far apart were its poll
// attempts, and how long did the first flip after recovery take to reach each client.
// usage: analyze-outage.mjs <run dir>
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pct, readJsonl } from './lib.mjs';

const dir = process.argv[2];
const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'));
const same = (rows, what) => {
  const bad = rows.filter((r) => r.run !== meta.run);
  if (bad.length) throw new Error(`${what}: ${bad.length} rows from another run, refusing`);
  return rows;
};
const ev = Object.fromEntries(same(readJsonl(join(dir, 'events.jsonl')), 'events').map((e) => [e.ev, e.t]));
const flips = same(readJsonl(join(dir, 'flips.jsonl')), 'flips');
const rec = flips.find((f) => f.i === 'recovery');
const files = readdirSync(dir).filter((f) => /^client-\d+\.jsonl(\.gz)?$/.test(f));
const clients = files.map((f) => same(readJsonl(join(dir, f)), f));
const probe = same(readJsonl(join(dir, 'probe.jsonl')), 'probe');
const attempt = (r) => ['changed', 'unchanged', 'warn', 'error'].includes(r.ev);

let changedDuringOutage = 0;
let onAtKill = 0;
const lagFromFlip = [];
const lagFromHealthy = [];
const maxGapDuringOutage = [];
const gapAcrossRecovery = [];
const attemptsDuringOutage = [];
let missed = 0;
const msgs = {};
for (const rows of clients) {
  const values = rows.filter((r) => r.ev === 'value');
  const before = values.filter((v) => v.t < ev.killed).at(-1);
  if (before?.v === true) onAtKill++;
  if (values.some((v) => v.t >= ev.killed && v.t < rec.tSent)) changedDuringOutage++;
  const att = rows.filter(attempt).map((r) => r.t);
  const during = att.filter((t) => t >= ev.killed && t < ev.healthy);
  attemptsDuringOutage.push(during.length);
  let g = 0;
  for (let i = 1; i < during.length; i++) g = Math.max(g, during[i] - during[i - 1]);
  maxGapDuringOutage.push(g);
  // Time from the client's last failed attempt in the outage to its next attempt.
  const lastFail = during.at(-1);
  const next = att.find((t) => t > (lastFail ?? Infinity));
  if (lastFail && next) gapAcrossRecovery.push(next - lastFail);
  for (const r of rows) if ((r.ev === 'warn' || r.ev === 'error') && r.t >= ev.killed && r.t < ev.healthy) {
    const k = r.msg.replace(/client-\d+/g, 'client-N').slice(0, 120);
    msgs[k] = (msgs[k] ?? 0) + 1;
  }
  const hit = values.find((v) => v.v === rec.to && v.t >= rec.tSent);
  if (hit) { lagFromFlip.push(hit.t - rec.tSent); lagFromHealthy.push(hit.t - ev.healthy); } else missed++;
}
const firstUp = probe.find((r) => r.ev === 'up' && r.t > ev.killed);
const probeHit = probe.find((r) => r.ev === 'value' && r.v === rec.to && r.t >= rec.tSent);
const s5 = (a) => ({ n: a.length, p50: pct(a, 50), p95: pct(a, 95), max: a.length ? Math.max(...a) : null });
const summary = {
  run: meta.run, codeHash: meta.codeHash, kind: 'outage', variant: meta.variant, refreshMs: Number(meta.refreshMs),
  outageS: Number(meta.outageS), clients: clients.length,
  serverDownMs: ev.healthy - ev.killed, startToHealthyMs: ev.healthy - ev.start,
  probeUpAfterHealthyMs: firstUp ? firstUp.t - ev.healthy : null,
  probeSawRecoveryFlipMs: probeHit ? probeHit.t - rec.tSent : null,
  onAtKill, changedDuringOutage,
  attemptsDuringOutage: s5(attemptsDuringOutage),
  maxPollGapDuringOutageMs: s5(maxGapDuringOutage),
  lastFailToNextAttemptMs: s5(gapAcrossRecovery),
  recoveryFlipLagMs: s5(lagFromFlip),
  recoveryLagFromHealthyMs: s5(lagFromHealthy),
  missedWithinWindow: missed,
  outageMessages: msgs,
};
writeFileSync(join(dir, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify(summary, null, 2));
