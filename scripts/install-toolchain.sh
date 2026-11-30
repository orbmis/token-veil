#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .toolchain/bin
version_of(){ awk -F'|' -v name="$1" '$2 ~ "^ " name " $" {gsub(/ /,"",$3);print $3}' TOOLCHAIN.md; }
noir_version="$(version_of nargo)"; bb_version="$(version_of 'bb CLI')"
case "$(uname -s)-$(uname -m)" in
 Linux-x86_64) noir_target=x86_64-unknown-linux-gnu; bb_target=amd64-linux;;
 Darwin-arm64) noir_target=aarch64-apple-darwin; bb_target=arm64-darwin;;
 Darwin-x86_64) noir_target=x86_64-apple-darwin; bb_target=amd64-darwin;;
 *) echo 'Use the amd64 Docker image for this platform.' >&2; exit 1;;
esac
if ! test -x .toolchain/bin/nargo; then curl -fLsS --retry 3 "https://github.com/noir-lang/noir/releases/download/v${noir_version}/nargo-${noir_target}.tar.gz" | tar -xz -C .toolchain/bin; fi
if ! test -x .toolchain/bin/bb; then curl -fLsS --retry 3 "https://github.com/AztecProtocol/aztec-packages/releases/download/v${bb_version}/barretenberg-${bb_target}.tar.gz" | tar -xz -C .toolchain/bin; fi
.toolchain/bin/nargo --version | head -1 | grep -F "$noir_version"
.toolchain/bin/bb --version | grep -F "$bb_version"
