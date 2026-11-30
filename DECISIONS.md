# Decisions and gate evidence

## Execution policy

Milestones execute in order. A later milestone starts only after the previous gate passes with recorded evidence. Failed or unrun checks are never recorded as passing. Gate commits use the exact specification messages.

## M0 — toolchain (in progress)

- Use repo-local tool binaries; preserve existing global Noir 1.0.0 and pnpm installations.
- Pin Noir/nargo/noir_js 1.0.0-beta.9 and bb/bb.js 0.87.0 as an initial compatibility candidate. M0 determines whether this pair is accepted.
- Use pnpm 9.15.9, compatible with the required Node 20. The globally installed pnpm requires Node 22 and cannot run under the existing Node 20.
- Use the real UltraHonk zero-knowledge Keccak target. No mock verifier or non-ZK substitution is acceptable.
- Apache-2.0 is explicitly permitted by §2; interpret the patent restriction as excluding additional patent terms beyond the expressly allowed licences.
- Repository initially contained only the input specification and no Git metadata. Initialize Git locally to enable required gate commits.

### M0 passed

- `nargo test`: 1/1 passed; Noir witness and bb.js ZK Keccak proof generated and verified locally, 16,224-byte proof, 0.66 seconds warm run (not a transact benchmark).
- `bb write_solidity_verifier --scheme ultra_honk --zk` generated the unedited verifier from the bb.js verification key.
- `forge test --root contracts --match-contract HelloVerifierTest -vv`: 1/1 passed, including rejection of changed public input. Test gas 8,289,676 includes deployment and two verifications; not transact gas.
- Use Solidity 0.8.27, optimiser 200 runs, without via IR. The generated verifier hits a Yul stack error with via IR; normal compilation succeeds unchanged.
- On this macOS host, Noir needs its home cache lock and Forge needs system proxy APIs outside the sandbox. Run those checks with execution escalation; this changes no project security checks.

## M1 — hash parity

- Vendor the MIT `LibPoseidon2Yul.sol` from zemse/poseidon2-evm revision `30c69861b6bf2cb1a93583e05a4713c275f1bc28`, retain its licence in contracts/vendor. No external deployed hasher dependency.
- Fixed-length Poseidon2 sponge: BN254, width 4, rate 3, capacity `arity * 2^64`, one permutation for 1–3 input fields. Noir permutation is the independent reference; TS uses pinned bb.js.
- Resolve §5's 1–3 payload inputs plus domain by nesting: `H_D(x...) = Poseidon2(domain, Poseidon2(x...))`. Every permutation hash takes at most 3 fields. This costs an extra hash and avoids ambiguous sponge padding.
- Domain constants: PK=1, CM=2, NF=3, commitment-tree NODE=4, eligibility-tree NODE=5, ZERO=6. Zero commitment leaf `H_ZERO(0)`; eligibility empty leaf is literal zero. Use the spec depths 16 and 10.

### M1 / G1 passed

24 fixed vectors (8 of each arity, including zero and p-1) match Noir execution, bb.js TypeScript, and Solidity. `HashParityTest.test24NoirVectors` passed (627,023 gas for the entire vector batch). Vectors are checked in at circuits/hash_parity/vectors.json.

## M2 — join-split circuit

- Include private eligibility leaf indices for each input and output. Merkle authentication needs direction bits, omitted from the spec's private input list; indices supply them without adding any public input.
- A circuit cannot observe chain nullifier storage. The circuit's double-spend test rejects duplicate inputs within a join-split; M3 tests replay across transactions against the onchain spent set.
- Zero-value input/output eligibility checks are skipped exactly as specified; nullifiers and output commitments remain constrained for dummies.

### M2 passed

`nargo test`: 9/9 passed (valid shield/transfer/unshield, duplicate spend, wrong nullifier, Carol, frozen sender, inflation, wrong root). `nargo info`: 1,508 ACIR opcodes. `bb gates --scheme ultra_honk`: 30,226 gates (before proving-system padding). Public inputs remain exactly the eight specified fields in the specified order.

## M3 — contracts

- Pool accepts only IERC20 and IEligibilityOracle; no identity/token implementation knowledge. Phase 3 registers the pool as a verified ERC-3643 holder, syncs this eligibility tree from Identity Registry state, and uses the token's own transfer checks when unshielding. The circuit/public inputs and auditor ciphertext copies stay unchanged.
- Signed external amounts are limited to +/-u64 before field conversion; fees are zero and relay submissions bind the relayer to msg.sender. Deposits require an eligible caller and a zero relayer address.
- Use SafeERC20, an entry guard, checks/effects before token interaction, field validation, and a 64-slot commitment root ring.
- Deployment script is Node/viem in contracts/script/deploy.mjs; it writes deployments/31337.json and takes the post-deploy snapshot. This avoids adding forge-std solely for script utilities.
- Optimiser runs changed from 200 to 1: generated verifier runtime is now 24,040 bytes (below EIP-170's 24,576 limit). Pool runtime 16,426 bytes. No contract-size bypass or generated-source edits.
- M3 invariant suite randomizes ordering/replay/freeze of the real-proof scenario using ghost unspent-note values; 32 runs x 16 calls for each invariant. It is a bounded scenario invariant rather than arbitrary freshly proven values; fuzz tests separately mutate amounts and commitments.

### M3 passed

Forge: 12 tests pass, including 64-run public-data fuzz cases, two 512-call invariants, and real shield -> transfer -> unshield. Standard-limit Anvil deployment succeeded. Real proof generation warm times: shield 5.05s, transfer 2.98s, unshield 3.02s (Node, two WASM threads). Transaction gas is measured in M4 rather than inferred from aggregate Forge test gas.

## M4 — SDK and relayer

- Use deterministic demo seed `shielded-dusd-demo-v1` for spending/viewing keys and Anvil's standard test mnemonic for public wallets. Derive only in client memory. Public deployment metadata contains addresses and public keys, never spending/viewing secrets.
- Versioned ciphertext envelope: version byte 1, ephemeral X25519 public key (32B), random XChaCha nonce (24B), AEAD ciphertext with 512-byte space-padded JSON plaintext and 16-byte tag. Constant 585-byte ciphertexts hide JSON/memo length. Bind ephemeral key as associated data; derive encryption key with SHA-256(shared secret || ephemeral public || recipient viewing public). All components are fixed width. Sender encrypts independently to recipient and auditor.
- Memo defaults to a <=64-byte `sender>recipient:action` label so auditor can explain parties, including change and withdrawals. Encryption correctness and memo honesty remain the explicit honest-sender gap.
- Tree scanning reconstructs from all chain events, checks commitment hashes after trial decryption, and computes owned-note nullifiers to mark spends. No private-note storage service.
- Note selection minimizes input count, then covering value; if no pair covers, merge two smallest notes and rescan until a pair covers. Consolidated output remains constrained to u64.
- Relayer uses Node HTTP instead of an additional web framework, serializes submissions/reset, enforces 16,224-byte proof size, eight canonical public fields, bounded ciphertext/body sizes, zero fees, nonpositive external amount, and simulation before broadcast. It has no request-body logs or persistent request storage.
- Reset snapshots are single-use in Anvil, so immediately replace the snapshot after each successful revert. DEMO_MODE must explicitly be true for reset.

### M4 passed

`node --import tsx tests/integration.ts` passed after padding: complete guided scenario against Anvil through relayer, direct circuit rejection for ineligible recipient/current frozen root, onchain stale-root rejection, auditor decryptions, conservation, two automatic merges, and repeated reset. `tests/crypto.ts` and TypeScript compilation passed. Measured transaction metrics are in tests/metrics.json; around 4.9–5.0M gas per transact (exact values vary with calldata). End-to-end Node actions include proving, simulation, token approval where needed, and receipt polling (~8s warm).

## M5 — app

- Brand the local demo “Veil / dUSD”: neutral financial workspace with a teal accent, locally bundled Inter, light/dark themes, React 19 + Vite 6 + Tailwind 3, shadcn-style MIT Button built on Radix Slot, and TanStack Query for event-derived state.
- Execute the full transaction SDK inside a module Web Worker; progress messages expose stage/timing only. Enforce cross-origin isolation in the worker and configure COOP/COEP in Vite and production nginx.
- Explicitly initialize pinned Noir ACVM/ABI WASM from same-origin public assets. Vite dependency prebundling otherwise resolves their relative WASM URLs to an HTML fallback; no dependency source edits are needed.
- Desktop navigation remains available on tablets, with scrollable tables and a collapsible guided drawer. Guided actions switch persona and validate expected failures; public explorer rows obtain chain calldata only. Auditor overlay is explicitly marked as separately decrypted information.
- Public recipients can be any eligible address; pasted shielded addresses must match a currently enrolled key in this demo's issuer tree. Full arbitrary investor onboarding is beyond the fixed-persona POC.

### M5 passed

Manual browser walkthrough completed all seven guided steps with real Web Worker proofs. Browser log: `crossOriginIsolated === true`. Observed warm worker proof stages: ~1.8–3.0s; full confirmation ~6.8–8.2s. Verified explorer hides the private amount and parties, reveal shows `Alice -> Bob / $400`, auditor decrypts all six note copies, minting, CSV download, dark mode, and reset back to Alice $10,000 public / $0 private. No browser console warnings/errors. TypeScript compilation passes. Production header configuration is checked in; container validation follows M7.

## M6 — polish and E2E

- Use Playwright 1.56.1 / bundled Chromium for repeatable headless UI verification. Tests assert the public transfer row contains neither amount nor persona identity, auditor reveal restores both, relay payloads contain no plaintext notes, CSV contains decrypted history, mint/Add work, and reset restores balances.
- Fixed custom switch hit testing after headless automation exposed a decorative span intercepting checkbox clicks. No forced click workaround.
- Recap is a comparison table. Fixed admin action timers so they do not retain prior proof timings.
- Lighthouse is an external audit CLI (12.8.2), invoked from /tmp, not bundled or entered in the project dependency lockfile. System browsers, Docker/OS tooling and external auditors are not redistributed project libraries.

### M6 passed

Fresh headless Playwright run: 1/1 passed in 30.8s, all guided steps 1–6 plus step-7 recap, zero page/console errors, issuer mint/Add, auditor CSV, light/dark modes, tablet viewport, and reset. Lighthouse accessibility: 100 (required >=90), compact evidence at tests/accessibility.json; complete report and tablet screenshot are generated under tests/artifacts. TypeScript and production Vite build pass.

## M7 — packaging and licence enforcement (in progress)

- System font stack replaces bundled Inter: Inter's OFL-1.1 is outside the explicit allowlist. Removed Autoprefixer and the Babel React plugin because their browser-data chain introduces CC-BY-4.0. Vite's built-in esbuild JSX transform is sufficient for this app.
- Strict transitive audit also found upstream `pako` (MIT AND Zlib) and `tslib` (0BSD), both outside the exact allowlist. No licence exceptions were added. Replace the two compression functions used by Noir/bb.js with an independent local MIT adapter over fflate. Remove the unused CJS-only tslib dependency; all project code uses ESM.
- Upstream bb.js's prebuilt browser bundle embeds pako, so do not use it. Build the exact pinned ESM implementation with its upstream browser platform variants, MIT buffer/idb-keyval and the compression adapter. The build fails if pako/tslib enter its input graph. The proof algorithm, WASM binary, target and generated verifier are unchanged. M0 rerun after overrides: real Node proof and generated Solidity verification pass.
- Audit all 191 npm lockfile packages, including optional platform packages and dev dependencies, against explicit SPDX names. Unknown/non-allowlisted expressions fail closed; for OR expressions choose a permitted branch; every AND component must be allowed. Inventory records package integrity and lockfile hash. CI refreshes metadata and rejects stale inventory. All direct dependencies are in LICENSES.md.
- Docker uses pinned Node/Foundry/nginx images, a shared build/deployer/relayer image, standard-limit Anvil, a read-only deployment volume for app/relayer, and nginx's same-origin RPC/API proxy. Only the app port is bound on loopback. Default amd64 containers provide the available pinned native bb CLI on both Intel and Apple Silicon Docker.
- `make demo` starts a fresh project-owned Compose stack and opens the browser. `make test` builds a separate Playwright-enabled test image; `make test-local` targets an already-running native dev stack. Neither demo nor container tests require host Node.
- Docker Desktop 4.4.2 on this host has an unresponsive daemon/socket. Preserve that VM and its existing workloads. Install and use a separate non-default Colima profile for packaging verification; do not switch the user's active Docker context.

- Linux bb 0.87.0 requires GLIBC >=2.38 and GLIBCXX >=3.4.32. The first clean container build exposed this on Debian bookworm; use Ubuntu 24.04 runtime with the pinned official Node 20.18.1 binaries copied in. No ZK version change or verifier edit.

- Apple Silicon validation exposed SIGILL in the official x86 bb CLI under Rosetta. The container includes QEMU as a build execution tool. If the exact checksum-verified binary exits with SIGILL on its version probe, a thin wrapper executes the same binary with QEMU's full CPU instruction emulation. Any other failure is fatal. Node/browser proving and generated verifier algorithms are unchanged.
- Tree depths are compile-time circuit/pool parameters (16/10 in this POC); changing them requires rebuilding the circuit/verifier and SDK configuration. Root history is fixed at 64 as specified.
- Generated verifier also calls the standard modexp precompile; document this additional EVM prerequisite explicitly alongside BN254 precompiles.
- Auditor withdrawal memos identify the actual eligible destination (including a destination other than the sender); regression coverage inspects its authenticated auditor copy.

## Toolchain portability correction — gates revalidated in order

The 0.87.0 Linux binary proved unsuitable for standard Apple Silicon Docker: native Rosetta raised SIGILL and both generic/native QEMU attempts failed. Those attempted emulation approaches are abandoned and are **not** part of the final Dockerfile. This supersedes the earlier M7 emulation decisions.

Current pins: nargo/noir_js **1.0.0-beta.18**, bb/bb.js **2.1.11**. Official native Linux amd64 and arm64 assets are checksum-pinned. Compose builds for the host architecture; Ubuntu 24.04 remains the native runtime. macOS native-development commands transport public circuit/VK artifacts to the official Linux CLI in a disposable Docker container; application proof generation remains inside the browser worker. No proof mode was weakened: `keccakZK: true`; CLI 2.1.11 is ZK by default, with no `--disable_zk` flag.

### M0 revalidation passed

Installed-toolchain `scripts/gate-m0.sh` passed: Noir test, real Node 20 proof, local proof verification, official native ARM CLI-generated unedited Solidity verifier, and Forge acceptance plus changed-public-input rejection. Proof size is now 5,184 bytes; warm hello proof/verification 0.31s. Earlier 0.87.0 measurements remain historical until subsequent gates are remeasured. Proceed to M1 only after this gate.

### M1 revalidation passed

All 24 pinned vectors remain bit-for-bit identical with Noir beta.18, bb.js 2.1.11 and Solidity. The independent Solidity parity test passed unchanged (627,167 gas for the vector batch).

### M2 revalidation passed

All 9 circuit tests passed under Noir beta.18. This compiler requires shift operands to share a width; use u32 shift counts rather than beta.9's required u8 counts. No constraint was removed. Current ACIR opcode count is 1,504; pinned bb API reports **29,040 gates**, padded subgroup 32,768 (`scripts/circuit-info.mjs`). Native bb's optional JSON circuit-info path shells out to jq, so the API counter is used for this measurement.

### M3 revalidation passed

All 13 Forge tests passed: real shield/transfer/unshield, 64-run fuzz cases, two 512-call invariants, frozen/stale roots, replay, ineligible withdrawals and rebinding both external data and its public hash. Real join-split proofs are **8,640 bytes** (270 fields), warm Node proving + local verification 3.27–3.61s. Generated verifier runtime is **23,724 bytes**; pool 16,379 bytes, under standard EIP-170 limits. New verifier uses generated `ZKTranscriptLib`: deploy libraries from compiler link references and link bytecode by declared offsets; do not edit generated Solidity. Fresh standard-limit Anvil deployment succeeded with linked library metadata recorded publicly. Proceed to M4 only after this gate.

### M4 revalidation passed

The complete fresh-Anvil SDK/relayer scenario passed with 8,640-byte proofs: guided transfers, circuit rejection for Carol/frozen root, onchain stale-root rejection, auditor copies, eligible third-party withdrawal memo, conservation, two automatic merges and repeated reset. Crypto tests and TypeScript pass. Deployer now reads checked-in **public-only** persona constants, verified against client-derived identities; it does not derive spending/viewing secrets even transiently. Only issuer/relayer demo EVM signing keys are used by their respective services. Proceed to M5 only after this gate.

### M5 revalidation passed

Complete manual browser scenario passed on the fresh 2.1.11 contracts/relayer. Real worker proofs, relayer privacy row, auditor reveal, Carol/freeze blocks, auditor history, Bob $150 unshield and reset all work. Observed Bob ends $2,650 public / $250 private; reset restores Alice $10,000 / $0. Browser logs isolation true. The bb.js source bundle additionally selects the upstream `log/browser` variant; this removes Node-only `process`/transport initialization without changing crypto.

### M6 revalidation passed

Fresh headless Playwright passed all seven guided steps plus privacy assertions, auditor CSV, issuer mint/Add, reset, theme and tablet checks in 28.8s, with zero page/console errors. Current relay payload assertion is 8,640 bytes. Lighthouse accessibility remains **100** after the toolchain/browser-bundle update. Proceed to M7 only after this gate.

## M7 resumed after ordered revalidation

- Current strict licence inventory covers 202 locked npm packages, all allowed; root/SDK ZK pins are 2.1.11 / beta.18. Earlier 191-package counts and 0.87.0 proof/gas figures are historical.
- Build native Linux arm64/amd64 containers and run the matching official bb CLI. No QEMU/CPU-emulation dependency remains in the final Dockerfile.
- Optional ignored `.demo.local.mk` selects the isolated local engine for this checkout, without changing the user's active Docker context. It is excluded from clean clones/build contexts. Make's standard default remains `docker`.

- Native clean-checkout container build/start reached service health in 154 seconds (measured process start to log completion). Production inspection then exposed nginx forwarding `/rpc` to Anvil unchanged, which returns 404. Normalize the upstream URI to `/` and add an actual JSON-RPC response to the readiness gate; service health alone is insufficient. The working-app timing is measured again after this fix.

## Empty-leaf compliance correction — ordered revalidation

Final review reproduced a valid witness that assigned a nonzero output to pk=0 using an empty eligibility leaf. Zero denotes empty/frozen, so membership alone is insufficient. Add explicit nonzero-owner checks for every non-dummy input/output; dummy behavior and all other constraints remain unchanged. The regression failed against the previous circuit because the forbidden witness was accepted, then passed after the added constraints.

### M2 compliance revalidation passed

10/10 Noir cases pass, including the new empty-leaf rejection. Current circuit: **1,520 ACIR opcodes, 29,052 gates, subgroup 32,768**. No public inputs, note formats or tree hashes changed. Regenerate the verifier and revalidate downstream gates in order.

### M3 compliance revalidation passed

Regenerated the unedited 2.1.11 verifier for the strengthened circuit. All 13 Forge tests pass with fresh real 8,640-byte proofs, and fresh standard-limit Anvil deployment succeeds. The public ABI, note format and hash vectors remain unchanged. Proceed to M4.

### M4 compliance revalidation passed

Full real-proof Anvil/relayer scenario, crypto/public-fixture checks and TypeScript pass with the strengthened circuit. Auto-merges, auditor decryption, root-change rejection, conservation and repeated reset remain correct.

### M5 compliance revalidation passed

Fresh Playwright browser smoke passes with the strengthened circuit: isolation true, real Web Worker proof accepted onchain, expected $1,000 private balance, reset back to zero, and no console/page errors. The visual screens and theme implementation are unchanged.

### M6 compliance revalidation passed

Full fresh headless guided UI test passes with the strengthened circuit in 29.8s, zero browser errors; all seven steps, issuer actions, CSV, reveal privacy assertions and reset pass. The unchanged layout retains its measured Lighthouse accessibility score of 100.

### Container browser origin

The test browser shares the app container's network namespace and visits `http://127.0.0.1:5173`. Loopback is a secure context, so the production COOP/COEP headers enable SharedArrayBuffer and threaded proving. An internal `http://app` hostname is not a secure context. No browser security flags or proving checks are disabled.

## M7 final acceptance evidence

- A separate clean local Git clone (`/tmp/shielded-dusd-clean`) has no host dependencies, toolchain, circuit targets or local Docker overrides. `make test` completed with exit 0 using native ARM Linux containers on the isolated 4-CPU / 6-GB Docker VM. All ten Noir cases, 24 hash vectors, 13 Forge tests (including 64-run fuzz tests and 32 × 16 invariant calls), SDK crypto, real-proof SDK/relayer integration, TypeScript, Playwright and licence checks pass.
- Production Playwright passed in 32.7 seconds with `crossOriginIsolated === true`, all seven guided steps, private explorer/reveal assertions, issuer mint/Add, auditor CSV, themes/tablet, reset, and zero console/page errors.
- Production nginx app Lighthouse 12.8.2 accessibility score: **100**, recorded in `tests/accessibility.json`.
- Clean-clone `make demo` opened `http://localhost:5173` and exited 0 in **25.18 seconds**, with existing Docker build caches. The earlier initial build reached service health in 154 seconds; that measurement preceded the RPC readiness fix and is not claimed as a working-app measurement. Network downloads affect first-build timing. Exact final environment/timing is recorded in `tests/packaging.json`.
- The strict licence gate passes for **202 locked packages / 30 direct dependencies**. No allowlist exception was added. Generated verifier, browser bundle and production deployment use the final nonzero-owner circuit and pinned beta.18 / 2.1.11 stack. Earlier entries are chronological history; this section and the ordered revalidation entries describe the delivered configuration.

| §13 criterion | Passing evidence |
|---|---|
| 1: clean clone + one-command launch, under ten minutes | Successful timed clean-clone launch above; production app at default port 5173 |
| 2: seven guided steps + reset | Production-container Playwright guided scenario and final default-port smoke |
| 3: public transfer hides amount/parties; auditor sees them | Playwright raw row and reveal assertions; auditor CSV/decryption tests |
| 4: Carol/frozen Bob blocked in UI, circuit and onchain | Noir negative cases, SDK scenario, stale-current-root rejection, Forge freeze/recipient tests, guided UI |
| 5: pool balance equals unspent value | Forge conservation invariant and real shield/transfer/unshield scenario |
| 6: make test runs every required layer | Complete clean-clone Docker make test exit 0 |
| 7: strict dependency licences + inventory | Licence checker and negative policy checks; LICENSES.md and full lock inventory |
| 8: architecture, run/host, privacy, limits, measurements | README Mermaid, Docker/HTTPS instructions, privacy table, limitations and measured proof/gas table |
| 9: decisions and deviations | Chronological decisions, exact hash domains/depths, tool pins, interoperability fixes, encryption limits and Phase 3 seams above |

### M7 passed

Final default-port browser smoke passed: threaded Web Worker proof accepted onchain, expected private balance, reset to clean state, and zero console/page errors. All §13 acceptance criteria pass. Leave the Docker app running at localhost:5173, with clean demo state. Temporary native test servers and the obsolete emulation diagnostic container have been stopped.

## Public source repository

At the user's explicit request, publish the existing commit history to the public GitHub repository `orbmis/second-tokenization-poc`. Keep generated artifacts, installed dependencies, tool caches and machine-specific Docker settings ignored. The credential-pattern history scan found no provider credentials or private-key files; the deterministic Anvil mnemonic and demo persona seed are intentional public demo fixtures. README now contains the actual clone URL.

## Repository rename

At the user's request, rename the public GitHub repository to `orbmis/token-veil`. Update the local origin and README clone instructions to the new name; preserve the existing commit history and public visibility.
