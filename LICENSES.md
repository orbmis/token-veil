# Dependency licences

Every npm package in the pnpm lockfile, including optional platform packages and development dependencies, is checked against the explicit §2 allowlist. Unknown licences fail closed. The complete version/integrity inventory is [licences/npm.json](licences/npm.json). CI refreshes it from registry metadata and compares it with the checked-in inventory.

## Direct npm dependencies

| Dependency | Version | Licence | Workspace(s) |
|---|---|---|---|
| @aztec/bb.js | 2.1.11 | MIT | shielded-dusd, @shielded/sdk |
| @noble/ciphers | 1.3.0 | MIT | @shielded/sdk |
| @noble/curves | 1.9.7 | MIT | @shielded/sdk |
| @noble/hashes | 1.8.0 | MIT | @shielded/sdk |
| @noir-lang/noir_js | 1.0.0-beta.18 | (MIT OR Apache-2.0) | shielded-dusd, @shielded/sdk |
| @openzeppelin/contracts | 5.4.0 | MIT | shielded-dusd |
| @playwright/test | 1.56.1 | Apache-2.0 | shielded-dusd |
| @radix-ui/react-slot | 1.2.4 | MIT | @shielded/app |
| @scure/base | 1.2.6 | MIT | @shielded/sdk |
| @tanstack/react-query | 5.90.10 | MIT | @shielded/app |
| @types/node | 22.19.1 | MIT | shielded-dusd |
| @types/react | 19.2.7 | MIT | @shielded/app |
| @types/react-dom | 19.2.3 | MIT | @shielded/app |
| buffer | 6.0.3 | MIT | shielded-dusd |
| class-variance-authority | 0.7.1 | Apache-2.0 | @shielded/app |
| clsx | 2.1.1 | MIT | @shielded/app |
| esbuild | 0.25.12 | MIT | shielded-dusd |
| fflate | 0.8.3 | MIT | @shielded/compression |
| idb-keyval | 6.2.2 | Apache-2.0 | shielded-dusd |
| lucide-react | 0.555.0 | ISC | @shielded/app |
| postcss | 8.5.6 | MIT | @shielded/app |
| react | 19.2.0 | MIT | @shielded/app |
| react-dom | 19.2.0 | MIT | @shielded/app |
| tailwind-merge | 3.4.0 | MIT | @shielded/app |
| tailwindcss | 3.4.18 | MIT | @shielded/app |
| tsx | 4.20.6 | MIT | shielded-dusd |
| typescript | 5.9.3 | Apache-2.0 | shielded-dusd |
| viem | 2.38.5 | MIT | shielded-dusd, @shielded/sdk, @shielded/relayer, @shielded/app |
| vite | 6.4.1 | MIT | @shielded/app |
| yaml | 2.8.1 | ISC | shielded-dusd |

## Other direct source dependencies

| Dependency | Revision | Licence | Location |
|---|---|---|---|
| Poseidon2 Yul / Soham Zemse | 30c69861b6bf2cb1a93583e05a4713c275f1bc28 | MIT | contracts/src/LibPoseidon2Yul.sol; notice in contracts/vendor/POSEIDON2-LICENSE |
| Generated Barretenberg Solidity verifier | bb 2.1.11 | Apache-2.0 | contracts/src/*Verifier.sol (SPDX retained) |
| Adapted shadcn/ui Button pattern | local adaptation | MIT | app/src/components/ui/button.tsx |

No Rust project dependencies, Circom, snarkjs, or excluded contract stacks are used. Inter/OFL was removed; system fonts are selected without redistributing font files. Toolchain binaries, system browsers, Docker base operating systems, and the external Lighthouse audit installation are execution tools, not shipped application libraries.
