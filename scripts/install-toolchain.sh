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
mkdir -p .toolchain/downloads
fetch_tool(){
 local file="$1" url="$2"
 local expected actual
 expected=$(awk -v file="$file" '$2==file {print $1}' scripts/toolchain-checksums.txt)
 test -n "$expected" || { echo "No pinned checksum for $file. Use Docker." >&2; exit 1; }
 if ! test -f ".toolchain/downloads/$file"; then curl -fLsS --retry 3 "$url" -o ".toolchain/downloads/$file"; fi
 actual=$(openssl dgst -sha256 ".toolchain/downloads/$file" | awk '{print $NF}')
 test "$actual" = "$expected" || { echo "Checksum mismatch: $file" >&2; exit 1; }
 tar -xzf ".toolchain/downloads/$file" -C .toolchain/bin
 echo "Verified archive: $file ($actual)"
}
fetch_tool "nargo-${noir_target}.tar.gz" "https://github.com/noir-lang/noir/releases/download/v${noir_version}/nargo-${noir_target}.tar.gz"
fetch_tool "barretenberg-${bb_target}.tar.gz" "https://github.com/AztecProtocol/aztec-packages/releases/download/v${bb_version}/barretenberg-${bb_target}.tar.gz"
.toolchain/bin/nargo --version | head -1 | grep -F "$noir_version"
# Probe the actual pinned native CLI. Older Apple Silicon Rosetta cannot execute
# some x86 instructions used by this upstream binary; QEMU supplies those CPU
# instructions without changing the CLI or cryptographic implementation.
ulimit -c 0
if .toolchain/bin/bb --version; then
 :
else
 status=$?
 if [[ "$status" != 132 ]] || ! command -v qemu-x86_64-static >/dev/null; then exit "$status"; fi
 mv .toolchain/bin/bb .toolchain/bin/bb-native
 cat > .toolchain/bin/bb <<'WRAPPER'
#!/usr/bin/env bash
export QEMU_CPU=max
exec qemu-x86_64-static "$(dirname "$0")/bb-native" "$@"
WRAPPER
 chmod +x .toolchain/bin/bb
 .toolchain/bin/bb --version
 echo 'Pinned bb CLI uses QEMU CPU-instruction compatibility mode.'
fi
