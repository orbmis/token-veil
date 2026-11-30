#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$PWD/.toolchain/bin:$PATH"
for circuit in hello hash_parity transact; do (cd "circuits/$circuit" && nargo compile); done
node scripts/m0-proof.mjs
bb write_solidity_verifier --scheme ultra_honk --zk -k circuits/hello/target/vk -o contracts/src/HelloVerifier.sol
node scripts/hash-parity.mjs
node scripts/m3-proofs.mjs
bb write_solidity_verifier --scheme ultra_honk --zk -k circuits/transact/target/vk -o contracts/src/TransactVerifier.sol
