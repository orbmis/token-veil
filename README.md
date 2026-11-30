# Veil — Shielded dUSD

A local, interactive confidential-token proof of concept on a standard EVM. Noir join-splits hide private transfer amounts and parties; issuer eligibility roots control who can spend or receive; an independent X25519 viewing key lets the auditor decrypt note copies.

**Demo mode — not for real funds.** All persona keys are deterministic and publicly derivable. This is unaudited software with no production key management.

## Run

Prerequisites: Docker Engine/Desktop with Compose v2.24+, GNU Make, Bash and curl. Allocate at least 4 CPUs and 6 GB to Docker (8 GB recommended), and allow outbound access to npm, GitHub, container registries and the public Aztec CRS. Containers use native arm64 on Apple Silicon and native amd64 on Intel/AMD; no CPU emulation is required.

```sh
git clone https://github.com/orbmis/second-tokenization-poc.git
cd second-tokenization-poc
make demo
```

The app opens at [localhost:5173](http://localhost:5173). `APP_PORT=5174 make demo` selects another port. Optional ignored `.demo.local.mk` settings can select a non-default Docker client/socket for this checkout. Each launch starts a fresh **project-owned** Compose stack; it does not stop other Compose projects. The chain and relayer have no published ports. First launch downloads/builds the pinned tools and circuits; subsequent builds reuse Docker layers. The verified clean-clone launch took 25.18 seconds on Apple Silicon with a 4-CPU / 6-GB Docker VM and existing build caches; download time depends on the network. Packaging evidence is in [tests/packaging.json](tests/packaging.json).

```sh
make test           # fresh Docker stack; Noir, Forge, SDK/relayer, Playwright, licences
make reset          # revert to the post-deploy snapshot; refresh the app if using this CLI
make stop           # remove only this project's containers and deployment volume
```

The UI's **Reset demo** also clears client query state and returns Alice to $10,000 public / $0 private. It restores minted supply, roots and frozen statuses. Reset exists only with `DEMO_MODE=true`.

Start with **Start guided demo**, then **Run this step** and **Continue**. The seven steps shield $1,000, privately send $400, reject Carol, freeze/test/unfreeze Bob, inspect auditor history, unshield $150, and recap the privacy boundary. The **Reveal private truth** switch in Public explorer is the centrepiece: without it a transfer has only a relayer address and opaque proof artifacts; with it the auditor overlay shows Alice, Bob and $400.

## Architecture

```mermaid
flowchart LR
  User[Persona browser memory] --> Worker[Web Worker: Noir witness + bb.js ZK Keccak proof]
  Events[Pool commitment / nullifier events] --> SDK[Client SDK: scan, decrypt, trees, note selection]
  SDK --> Worker
  Worker --> Local[Local proof verification]
  Local -->|transfer / unshield: proof + public external data only| Relay[Stateless relayer: validate + simulate]
  Local -->|shield: own public wallet| Pool[ShieldedPool]
  Relay --> Pool
  Issuer[Issuer browser] --> Registry[EligibilityRegistry: current root + address allowlist]
  Registry --> Pool
  Pool --> Verifier[bb-generated HonkVerifier]
  Pool --> Token[IERC20: DemoUSD, 6 decimals]
  Pool --> Events
  Events --> Auditor[Auditor browser: decrypt separate note copies]
```

All spending witnesses stay in the client. The relayer receives proofs, public inputs and encrypted note copies, never spending/viewing secrets. Public deposits use the persona's own wallet; private transfers and withdrawals use the funded relayer wallet. COOP/COEP enable shared WebAssembly memory and multiple proving threads without blocking React.

The pool maintains a depth-16 commitment tree, two outputs per transaction, a 64-root history and a spent-nullifier set. The depth-10 eligibility tree is reconstructed by the issuer; only its current root enters proof verification. A freeze invalidates every proof made under an older eligibility root immediately. Nonzero owners must prove inclusion; zero-value dummies still have constrained nullifiers and commitments.

Hashing is BN254 Poseidon2 with the Noir/Barretenberg fixed-length sponge. `H_D(payload) = Poseidon2(domain, Poseidon2(payload))` keeps individual hash invocations at 1–3 fields. Domains and exact tool versions are in [DECISIONS.md](DECISIONS.md) and [TOOLCHAIN.md](TOOLCHAIN.md). M1 checks 24 independent Noir/TS/Solidity vectors, including field boundaries.

## What is private / what leaks

| Data | Public chain / observers | Recipient | Auditor |
|---|---|---|---|
| Private transfer amount | Encrypted; ciphertexts have fixed size | Own received note | Decrypted note copies |
| Private sender / recipient wallet | Relayer wallet only | Demo memo identifies sender | Known demo parties from authenticated memo |
| Shield amount and depositor | Public | Own note | Visible |
| Unshield amount and destination | Public | Public | Visible |
| Commitments, nullifiers, proof, pool TVL | Public | Public | Public |
| Timing, transaction count, gas | Public | Public | Public |
| IP address and request timing | Relayer / hosting operator sees these | Not concealed by note encryption | Not part of viewing-key privacy |
| Deterministic demo keys | Publicly derivable | Demo-only | Demo-only |

The explorer's public table uses only chain transactions/calldata/events. The reveal overlay and auditor screen explicitly use the auditor key. Ciphertexts are independently encrypted to recipient and auditor using ephemeral X25519 plus XChaCha20-Poly1305, with 512-byte padded note plaintexts. The note memo is limited to 64 UTF-8 bytes.

## Stakeholder hosting

Use a VM with Docker (4 CPUs / 8 GB RAM recommended) and put an HTTPS reverse proxy in front of the loopback app port. Preserve these response headers for HTML, workers, scripts and WASM in development **and production**:

```nginx
location / {
    proxy_pass http://127.0.0.1:5173;
    add_header Cross-Origin-Opener-Policy same-origin always;
    add_header Cross-Origin-Embedder-Policy require-corp always;
}
```

Serve `.wasm` with `application/wasm`. Use HTTPS outside localhost so `crossOriginIsolated` and clipboard APIs work. The app logs `crossOriginIsolated === true`; proving refuses to run if isolation is missing. Production nginx already sets the headers and proxies `/rpc` and `/api` internally. Keep its loopback binding and expose only the reverse proxy. Use ordinary access control at that proxy for stakeholder-only access: demo issuer controls and reset are deliberately unauthenticated. Disable reset with `DEMO_MODE=false` when desired. No private notes or secrets require a server database.

## Development and tests

Exact ZK versions are centralized in TOOLCHAIN.md and mirrored in pinned package manifests. Do not upgrade one independently. After any change to the ZK versions, rerun M0 before changing later milestones.

```sh
npm install -g pnpm@9.15.9
pnpm install --frozen-lockfile
bash scripts/install-toolchain.sh
make build-circuits
forge build --root contracts
# Terminal 1:
anvil --host 127.0.0.1 --gas-limit 30000000
# Terminal 2:
node contracts/script/deploy.mjs
DEMO_MODE=true node --import tsx relayer/src/server.ts
# Terminal 3:
pnpm prepare-app
pnpm --dir app dev
# Terminal 4:
pnpm exec playwright install chromium
make test-local
```

Install Foundry 1.5.1 for the native path. macOS build commands run the official native Linux bb CLI in a disposable Docker container through scripts/bb-docker.sh. macOS sandboxed agents may need access to Noir's cache lock and Foundry's system proxy APIs. The Docker workflow avoids host toolchain setup.

`make test` performs the real M0 Solidity-verification check, G1 parity, all ten Noir circuit cases, Forge unit/fuzz/invariant tests with real shield/transfer/unshield proofs, SDK crypto tests, the full Anvil/relayer scenario (including two automatic merges), type checking, headless guided UI steps, and the strict licence gate. The scenario invariant suite randomizes valid/replayed/out-of-order scenario operations and freeze over 32 × 16 calls per invariant; it is not an exhaustive proof of protocol correctness. Lighthouse accessibility evidence is in [tests/accessibility.json](tests/accessibility.json).

For the external Lighthouse audit (not an application dependency), run Lighthouse 12.8.2 with `--only-categories=accessibility` against the app. The verified score is 100. Full generated reports, traces and screenshots are ignored local test artifacts.

## Measurements

On the development Apple Silicon host, the 29,052-gate circuit produces a **8,640-byte ZK Keccak UltraHonk proof**. Pinned stack: Noir/nargo/noir_js 1.0.0-beta.18 and bb/bb.js 2.1.11. Warm Node proof generation plus local verification measured 3.27–3.61 seconds with two WASM threads. Observed browser proving stages were about 1.8–3.0 seconds with up to four threads; full UI confirmation took about 6.8–8.2 seconds, including relay simulation and receipt polling. Cold WASM/CRS fetches and hardware affect these times.

| Operation | Gas (measured Anvil receipt, representative) |
|---|---:|
| Shield 1,000 dUSD | 4,645,474 |
| Transfer 400 dUSD | 4,556,707 |
| Unshield 150 dUSD | 4,581,562 |

Exact latest Node scenario samples are generated in [tests/metrics.json](tests/metrics.json). Ciphertext/proof calldata varies, so gas is approximate; token approval is a separate shield transaction and excluded from transact gas. Generated verifier runtime is 23,724 bytes at Solidity 0.8.27, optimiser runs 1, without via IR; standard EVM contract-size limits remain enabled.

## Licences and Phase 3

[LICENSES.md](LICENSES.md) lists every direct dependency; [licences/npm.json](licences/npm.json) covers every locked package and integrity. `pnpm licences` fails on unknown or non-allowlisted licences. CI refreshes registry metadata and checks the inventory. The bb browser ESM build avoids its upstream prebundle's embedded pako; a small independently written MIT fflate adapter supplies only the compression operations used. Unused CJS tslib is removed. No licence whitelist exceptions are present.

The pool depends only on `IERC20` and `IEligibilityOracle`. Phase 3 deploys an ERC-3643 token and identity-registry-backed oracle, registers the pool as a verified holder, and syncs eligibility-tree leaves from the identity registry. Token transfer checks govern unshielding; the circuit's eight public inputs and dual ciphertext format need no rewrite.

## Known limitations

- **Honest-sender encryption:** the circuit does not prove ciphertext correctness or memo truth. A malicious sender can emit missing/misleading recipient or auditor data. Production must prove encryption/key agreement or otherwise enforce correct ciphertexts.
- Small anonymity set and public deposit/withdraw amounts allow correlation. The relayer sees IP addresses and timing; transport privacy is separate. Browser CRS downloads may reveal IP/timing to the public CRS CDN.
- Deterministic keys, unauthenticated demo administration, and memory-only secrets are unsuitable for real funds. Auditor viewing keys provide broad visibility and are deliberately embedded for this demo.
- Unaudited contracts/circuits/crypto integration. Fixed asset, zero fees, bounded trees, u64 notes, two-input/two-output join-splits. Automatic merges add transactions and timing leakage; consolidation remains subject to u64 limits.
- No force-transfer or recovery of shielded notes. Freezing prevents future spends but does not recover funds. No production key management, upgrade mechanism, mainnet deployment or security audit.
- EVM chain must provide the standard BN254 ecAdd/ecMul/ecPairing **and modexp** precompiles used by the generated verifier. No privacy chain or L2-specific capability is used.
