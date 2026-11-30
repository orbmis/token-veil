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
