#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$PWD/.toolchain/bin:$PATH"
for circuit in hello transact; do (cd "circuits/$circuit" && nargo test); done
bash scripts/build-circuits.sh
forge test --root contracts -vv
node --import tsx tests/crypto.ts
node --import tsx tests/integration.ts
node_modules/.bin/tsc --noEmit
node_modules/.bin/playwright test
node scripts/licences.mjs
