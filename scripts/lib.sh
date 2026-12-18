# Shared settings for the workstation scripts.
set -euo pipefail
NAME=${NAME:-unleash-prop-lab}
REGION=${REGION:-fra1}
SIZE=${SIZE:-s-4vcpu-8gb}
IMAGE=ubuntu-24-04-x64
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RESULTS="$ROOT/results"
host() { cat "$ROOT/.host"; }
ssh_to() { ssh -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile="$ROOT/.known_hosts" -o ConnectTimeout=10 -o ServerAliveInterval=30 "root@$(host)" "$@"; }
scp_to() { scp -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile="$ROOT/.known_hosts" "$@"; }
# Replace public IPv4 addresses with a placeholder before a log goes into results/.
redact() { sed -E 's/\b0\.0\.0\.0\b/ANYADDR/g; s/\b127\.0\.0\.1\b/LOOPBACK/g; s/\b([0-9]{1,3}\.){3}[0-9]{1,3}\b/<ip>/g; s/ANYADDR/0.0.0.0/g; s/LOOPBACK/127.0.0.1/g'; }
