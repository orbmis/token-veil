#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$PWD/.toolchain/bin:$PATH"
(cd circuits/hello && nargo test && nargo compile)
node scripts/m0-proof.mjs
bb write_solidity_verifier --scheme ultra_honk --zk -k circuits/hello/target/vk -o contracts/src/HelloVerifier.sol
(cd contracts && forge test --match-contract HelloVerifierTest -vv)
