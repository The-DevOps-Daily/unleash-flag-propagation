#!/usr/bin/env bash
# Copy the results back from the droplet.
. "$(dirname "$0")/lib.sh"
rm -rf "$ROOT/results/runs"  # a clean copy, so files from a pull taken mid-run cannot linger
ssh_to "tar -C /root/lab -czf - results" | tar -C "$ROOT" -xzf -
echo pulled
