#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
# Run anchor test first for IDLs and local validation; build the devnet ELFs here.
# Local Anchor 0.31 tests use their own v0 artifacts under target/deploy.
out_dir="$PWD/target/devnet"
mkdir -p "$out_dir"
for manifest in programs/*/Cargo.toml; do
  cargo-build-sbf --arch v3 --tools-version v1.57 --manifest-path "$manifest" --sbf-out-dir "$out_dir"
done
for program in "$out_dir"/*.so; do
  # ELF64 e_flags is a little-endian u32 at byte 48. readelf's human-readable
  # suffix depends on binutils and can include a CPU version.
  [[ $(od -An -tu4 -j48 -N4 "$program") -eq 3 ]] || { echo "Expected an sBPFv3 ELF: $program" >&2; exit 1; }
done
