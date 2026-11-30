#!/usr/bin/env bash
set -euo pipefail
url="http://localhost:${APP_PORT:-5173}"
start=$(date +%s)
while ! curl --fail --silent --max-time 5 "$url/api/health" >/dev/null || ! curl --fail --silent --max-time 5 "$url/deployment.json" >/dev/null || ! curl --fail --silent --max-time 5 -H 'Content-Type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}' "$url/rpc" | grep -q '"result"'; do
 if (( $(date +%s) - start > 600 )); then echo 'Demo readiness timed out. Run docker compose logs.' >&2; exit 1; fi
 sleep 1
done
echo "Shielded dUSD ready: $url"
if [[ "${1:-}" == --open ]]; then
 if command -v open >/dev/null; then open "$url"; elif command -v xdg-open >/dev/null; then xdg-open "$url" >/dev/null 2>&1 || true; fi
fi
