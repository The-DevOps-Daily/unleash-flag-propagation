// Shared helpers. Tokens are read from the environment, never from argv.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const FLAG = process.env.FLAG || 'demo-flag';

export function env(name, fallback) {
  const v = process.env[name];
  if (v === undefined || v === '') {
    if (fallback !== undefined) return fallback;
    throw new Error(`missing env ${name}`);
  }
  return v;
}

// mulberry32: small seeded generator that stays in 32-bit integer math.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Hash of every file that decides what a run measures. Stamped into each run's meta.json.
export function codeHash() {
  const h = createHash('sha256');
  const files = [
    ...readdirSync(join(ROOT, 'src')).filter((f) => f.endsWith('.mjs')).sort().map((f) => join('src', f)),
    ...readdirSync(join(ROOT, 'remote')).sort().map((f) => join('remote', f)),
    'docker-compose.yml', 'nginx.conf', 'package-lock.json',
  ];
  for (const f of files) {
    h.update(f);
    h.update(readFileSync(join(ROOT, f)));
  }
  return h.digest('hex').slice(0, 16);
}

// Nearest-rank percentile on a sorted copy.
export function pct(values, p) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil((p / 100) * s.length));
  return s[rank - 1];
}

export function readJsonl(path) {
  const gz = path.endsWith('.gz') ? path : `${path}.gz`;
  let text;
  if (existsSync(path) && !path.endsWith('.gz')) text = readFileSync(path, 'utf8');
  else if (existsSync(gz)) text = gunzipSync(readFileSync(gz)).toString('utf8');
  else return [];
  return text.split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

export function adminHeaders() {
  return { Authorization: env('UNLEASH_ADMIN_TOKEN'), 'Content-Type': 'application/json' };
}
