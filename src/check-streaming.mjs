// What the open-source server answers on the SSE endpoint the SDK's streaming mode uses,
// next to the polling endpoint.
import { env } from './lib.mjs';
const base = env('UNLEASH_URL');
for (const path of ['/client/streaming', '/client/features']) {
  const res = await fetch(`${base}${path}`, {
    headers: { Authorization: env('UNLEASH_CLIENT_TOKEN'), Accept: path.endsWith('streaming') ? 'text/event-stream' : 'application/json' },
    signal: AbortSignal.timeout(5000),
  });
  const body = (await res.text()).slice(0, 160).replace(/\s+/g, ' ');
  console.log(`GET /api${path} -> ${res.status} ${res.headers.get('content-type')} | ${body}`);
}
