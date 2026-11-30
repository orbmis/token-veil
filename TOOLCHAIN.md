# Pinned ZK toolchain

| Component | Exact version |
|---|---|
| nargo | 1.0.0-beta.9 |
| bb CLI | 0.87.0 |
| @noir-lang/noir_js | 1.0.0-beta.9 |
| @aztec/bb.js | 0.87.0 |
| pnpm | 9.15.9 |

Target: UltraHonk, zero knowledge enabled, Keccak transcript. Compatibility verified by the M0 real Node proof and Foundry verification test. Tools are installed under `.toolchain/bin` rather than replacing user installations.

Official archive SHA-256 digests are pinned in scripts/toolchain-checksums.txt. The installer verifies the bytes before extracting. Linux bb release version-text output is not used as a compatibility oracle: the real M0 Node proof and generated Solidity-verifier test are mandatory.
