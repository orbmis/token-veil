# Pinned ZK toolchain

| Component | Exact version |
|---|---|
| nargo | 1.0.0-beta.18 |
| bb CLI | 2.1.11 |
| @noir-lang/noir_js | 1.0.0-beta.18 |
| @aztec/bb.js | 2.1.11 |
| pnpm | 9.15.9 |

Target: UltraHonk, zero knowledge enabled, Keccak transcript. Compatibility verified by the M0 real Node proof and Foundry verification test. Tools are installed under `.toolchain/bin` rather than replacing user installations.

Official archive SHA-256 digests are pinned in scripts/toolchain-checksums.txt. The installer verifies the bytes before extracting. Linux bb release version-text output is not used as a compatibility oracle: the real M0 Node proof and generated Solidity-verifier test are mandatory.

Current pair revalidated at M0 using the official native ARM Linux CLI and Node 20: 5,184-byte ZK Keccak proof accepted by the generated Solidity verifier. Native CLI assets support Linux amd64/arm64; Docker is the supported cross-platform workflow.
