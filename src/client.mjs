// One Unleash SDK client process. Logs every fetch outcome and every value change of FLAG
// to $LOG_DIR/client-<id>.jsonl with a wall-clock timestamp (all processes share one host clock).
import { initialize } from 'unleash-client';
import { createWriteStream, mkdirSync } from 'node:fs';
import { env, FLAG } from './lib.mjs';

const id = env('CLIENT_ID');
const run = env('RUN_ID');
const logDir = env('LOG_DIR');
const backupDir = env('BACKUP_DIR', `${logDir}/backup-${id}`);
mkdirSync(backupDir, { recursive: true });
const out = createWriteStream(`${logDir}/client-${id}.jsonl`, { flags: 'a' });
const log = (o) => out.write(`${JSON.stringify({ run, id, t: Date.now(), ...o })}\n`);

const mode = env('MODE', 'polling') === 'streaming' ? { type: 'streaming' } : { type: 'polling', format: 'full' };
const unleash = initialize({
  appName: 'propagation-lab',
  instanceId: `client-${id}`,
  url: env('UNLEASH_URL'),
  refreshInterval: Number(env('REFRESH_MS', '15000')),
  customHeaders: { Authorization: env('UNLEASH_CLIENT_TOKEN') },
  backupPath: backupDir,
  experimentalMode: mode,
  disableMetrics: true,
  skipInstanceCountWarning: true,
});

let last;
const check = (why) => {
  const v = unleash.isEnabled(FLAG);
  if (v !== last) {
    log({ ev: 'value', v, why });
    last = v;
  }
};
log({ ev: 'start', mode: mode.type, pid: process.pid });
unleash.on('ready', () => { log({ ev: 'ready' }); check('ready'); });
unleash.on('synchronized', () => log({ ev: 'synchronized' }));
// On the first sync, 'changed' fires before the SDK marks itself ready, so read the value
// one tick later.
unleash.on('changed', () => { log({ ev: 'changed' }); setImmediate(() => check('changed')); });
unleash.on('unchanged', () => log({ ev: 'unchanged' }));
unleash.on('warn', (m) => log({ ev: 'warn', msg: String(m).slice(0, 200) }));
unleash.on('error', (e) => log({ ev: 'error', msg: String(e?.message ?? e).slice(0, 200) }));
unleash.on('mode', (m) => log({ ev: 'mode', ...m }));

// The SDK unrefs its poll timer, so a process with nothing else to do would exit after the
// first fetch. A real service has an HTTP server keeping it alive; this interval stands in for it.
const keepAlive = setInterval(() => {}, 1 << 30);

const stop = () => {
  clearInterval(keepAlive);
  log({ ev: 'stop', v: unleash.isEnabled(FLAG) });
  unleash.destroy();
  out.end(() => process.exit(0));
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
