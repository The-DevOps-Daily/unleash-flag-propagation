// Save the current /api/client/features response to a file (used as a bootstrap file).
// usage: snapshot.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { env } from './lib.mjs';
const res = await fetch(`${env('UNLEASH_URL')}/client/features`, { headers: { Authorization: env('UNLEASH_CLIENT_TOKEN') } });
if (!res.ok) throw new Error(`snapshot failed ${res.status}`);
const body = await res.json();
writeFileSync(process.argv[2], JSON.stringify(body));
console.log(process.argv[2], body.features.map((f) => `${f.name}=${f.enabled}`).join(' '));
