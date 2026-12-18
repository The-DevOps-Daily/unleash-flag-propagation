#!/usr/bin/env bash
# Copy the lab files to the droplet.
. "$(dirname "$0")/lib.sh"
ssh_to mkdir -p /root/lab/results
tar -C "$ROOT" -czf - package.json package-lock.json docker-compose.yml nginx.conf src remote | ssh_to 'tar -C /root/lab -xzf -'
echo pushed
