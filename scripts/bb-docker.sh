#!/usr/bin/env bash
# macOS development adapter for the official Linux bb CLI. The demo containers
# execute bb natively; this adapter transports only public build artifacts.
set -euo pipefail
repo="$(cd "$(dirname "$0")/.." && pwd)"
cd "$repo"
case "$(uname -m)" in arm64) arch=arm64;; x86_64) arch=amd64;; *) exit 1;; esac
archive=".toolchain/downloads/barretenberg-${arch}-linux.tar.gz"
command_name="${1:---version}"
output=''
inputs=("$archive")
args=("$@")
for ((i=0;i<${#args[@]};i++)); do
 case "${args[i]}" in
 -k|--vk_path|-b|--bytecode_path) inputs+=("${args[i+1]}");;
 -o|--output_path) output="${args[i+1]}";;
 esac
done
run(){
 COPYFILE_DISABLE=1 tar -cf - "${inputs[@]}" | "${DOCKER:-docker}" run --rm -i --platform "linux/$arch" -w /work ubuntu:24.04 bash -c '
  set -euo pipefail
  archive="$1";output="$2";shift 2
  tar -xf - -C /work
  tar -xzf "$archive" -C /usr/local/bin
  if [[ -n "$output" ]]; then mkdir -p "$(dirname "$output")";fi
  if [[ "${1:-}" == write_solidity_verifier ]]; then bb "$@" >&2;cat "$output";else bb "$@";fi
 ' -- "$archive" "$output" "$@"
}
if [[ "$command_name" == write_solidity_verifier ]]; then
 temp=$(mktemp);trap 'rm -f "$temp"' EXIT
 run "$@" > "$temp"
 test -s "$temp"
 mkdir -p "$(dirname "$output")"
 mv "$temp" "$output"
else run "$@";fi
