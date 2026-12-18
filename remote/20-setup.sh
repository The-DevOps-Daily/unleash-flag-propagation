#!/usr/bin/env bash
# Install Docker and Node.js 22, write random tokens to .env (mode 600), start Unleash 8.4.0 OSS,
# Postgres and nginx, and create the demo flag.
set -euo pipefail
cd /root/lab
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq docker.io docker-compose-v2 jq >/dev/null
NODE=v22.21.1
curl -fsSL https://nodejs.org/dist/$NODE/node-$NODE-linux-x64.tar.xz | tar -xJ -C /usr/local --strip-components=1
if [ ! -f .env ]; then
  umask 077
  { echo "UNLEASH_ADMIN_TOKEN=*:*.$(openssl rand -hex 24)"
    echo "UNLEASH_CLIENT_TOKEN=default:development.$(openssl rand -hex 24)"; } > .env
fi
npm ci --no-audit --no-fund --silent
docker compose --env-file .env up -d
for _ in $(seq 1 120); do curl -fs http://127.0.0.1:4242/health >/dev/null && break; sleep 1; done
set -a; . ./.env; set +a
RUN_ID=setup LOG_DIR=/tmp UNLEASH_URL=http://127.0.0.1:4242/api node src/flipper.mjs setup
{
  echo "date: $(date -u +%FT%TZ)"
  echo "kernel: $(uname -r)"; nproc; free -m | head -2
  echo "docker: $(docker --version)"
  echo "node: $(node --version)"
  echo "unleash-client: $(node -p 'require("unleash-client/package.json").version')"
  echo "unleash server: $(curl -fs http://127.0.0.1:4242/api/admin/instance-admin/statistics -H "Authorization: $UNLEASH_ADMIN_TOKEN" | jq -r '.versionOSS // .version // empty' || true)"
  curl -fs http://127.0.0.1:4242/health
  echo; docker compose images
} | tee results/20-setup.txt
