// One cold start: a fresh process starts the SDK with the given backup dir / bootstrap file /
// fallback and prints one JSON line: the flag value at fixed times, when 'ready' and
// 'synchronized' fired, and whether `await startUnleash()` returned within OBSERVE_MS.
import { initialize, startUnleash, isEnabled } from 'unleash-client';
import { env, FLAG } from './lib.mjs';

const observe = Number(env('OBSERVE_MS', '10000'));
const fallbackEnv = env('FALLBACK', '');
const fallback = fallbackEnv === '' ? undefined : fallbackEnv === 'true';
const opts = {
  appName: 'propagation-lab',
  instanceId: `cold-${process.pid}`,
  url: env('UNLEASH_URL'),
  refreshInterval: Number(env('REFRESH_MS', '15000')),
  customHeaders: { Authorization: env('UNLEASH_CLIENT_TOKEN') },
  backupPath: env('BACKUP_DIR'),
  disableMetrics: true,
};
if (env('BOOTSTRAP_FILE', '')) opts.bootstrap = { filePath: env('BOOTSTRAP_FILE') };
if (env('BOOTSTRAP_OVERRIDE', '') !== '') opts.bootstrapOverride = env('BOOTSTRAP_OVERRIDE') === 'true';

const t0 = Date.now();
const r = { scenario: env('SCENARIO'), run: env('RUN_ID'), rep: Number(env('REP', '0')), values: {}, ready: null, synchronized: null, startUnleash: null, startUnleashRejected: null, warns: 0, errors: 0 };
const u = initialize(opts);
u.on('ready', () => { r.ready ??= Date.now() - t0; });
u.on('synchronized', () => { r.synchronized ??= Date.now() - t0; });
u.on('warn', () => r.warns++);
u.on('error', (e) => { r.errors++; r.firstError ??= String(e?.message ?? e).slice(0, 160); });
// startUnleash() waits with events.once(), which rejects if the SDK emits 'error' first.
startUnleash(opts).then(
  () => { r.startUnleash = Date.now() - t0; },
  (e) => { r.startUnleashRejected = Date.now() - t0; r.rejectReason = String(e?.message ?? e).slice(0, 160); },
);
const read = (label) => { r.values[label] = isEnabled(FLAG, {}, fallback); };
read('0ms');
for (const ms of [100, 1000, 5000, observe]) {
  setTimeout(() => {
    read(`${ms}ms`);
    if (ms === observe) {
      console.log(JSON.stringify(r));
      u.destroy();
      process.exit(0);
    }
  }, ms);
}
