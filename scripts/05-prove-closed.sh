#!/usr/bin/env bash
# Before anything is installed: host firewall (ufw, default deny, SSH from this machine only),
# a test listener on 0.0.0.0:4242 and 0.0.0.0:8080, and proof from OUTSIDE that both time out.
# Destroys the lab if the check fails. Unleash, Postgres and nginx later bind to 127.0.0.1 only.
. "$(dirname "$0")/lib.sh"
MYIP=$(curl -fsS -4 https://ifconfig.me)
for i in $(seq 1 30); do ssh_to true 2>/dev/null && break; sleep 5; done
out="$RESULTS/05-firewall.txt"
{
  echo "# DigitalOcean firewall (attached by droplet ID)"
  doctl compute firewall list --format Name,InboundRules --no-header | grep "^$NAME "
  echo "# host firewall"
  ssh_to "ufw default deny incoming >/dev/null && ufw allow from $MYIP to any port 22 proto tcp >/dev/null && ufw --force enable >/dev/null && ufw status verbose"
  ssh_to 'for p in 4242 8080; do nohup python3 -c "import socket,time;s=socket.socket();s.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1);s.bind((\"0.0.0.0\",$p));s.listen();time.sleep(120)" >/dev/null 2>&1 & done; sleep 1; ss -ltn | grep -E ":(4242|8080) "'
  echo "# from outside (this machine)"
  fail=0
  for p in 4242 8080; do
    if timeout 8 bash -c "exec 3<>/dev/tcp/$(host)/$p" 2>/dev/null; then echo "port $p: OPEN (bad)"; fail=1; else echo "port $p: no answer within 8 s (closed)"; fi
  done
  if timeout 8 bash -c "exec 3<>/dev/tcp/$(host)/22" 2>/dev/null; then echo "port 22: open (expected)"; else echo "port 22: no answer"; fail=1; fi
  ssh_to 'pkill -f "[s][.]bind" || true'
  echo "result: $([ $fail = 0 ] && echo PASS || echo FAIL)"
} 2>&1 | redact | tee "$out"
grep -q '^result: PASS' "$out" || { echo "firewall check failed, destroying"; "$(dirname "$0")/90-destroy.sh"; exit 1; }
