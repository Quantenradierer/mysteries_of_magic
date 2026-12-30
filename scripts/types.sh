#!/usr/bin/env bash
# Regenerates the TypeScript bindings in packages/client-sdk/generated (`pnpm types`).
#
# ts-rs merges several types into one file (e.g. SeatSummary.d.ts) with read-modify-write steps
# that are locked only inside one test process. Two processes writing the same directory at once
# (a second `pnpm types`, or any `cargo test` with the `ts` features) interleave and leave
# duplicated or truncated declarations (T-182, design). So each run exports into its own fresh
# directory under target/ and only then swaps it in for the committed one.
# Usage: scripts/types.sh
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

dest="packages/client-sdk/generated"
mkdir -p target
tmp="$(mktemp -d "$root/target/ts-rs.XXXXXX")"
trap 'rm -rf "$tmp"' EXIT

# All #[derive(TS)] export_bindings tests live in the library targets (`--lib`); skipping
# integration tests and binary targets avoids compiling/linking 6 unneeded binaries with `ts`.
TS_RS_EXPORT_DIR="$tmp/out" cargo test \
  --lib \
  -p mysteries-core -p mysteries-wasm -p mysteries-rules -p mysteries-session -p mysteries-server \
  --features mysteries-core/ts,mysteries-wasm/ts,mysteries-wasm/session,mysteries-rules/ts,mysteries-session/ts,mysteries-server/ts \
  export_bindings

if [ ! -d "$tmp/out" ]; then
  echo "types.sh: no bindings were exported" >&2
  exit 1
fi

# Swap by rename (same file system), so the directory is never seen half written. `mv -T` never
# nests into a directory another run swapped in meanwhile; it fails instead and we try again.
old="$tmp/old"
mkdir "$old"
for try in 1 2 3 4 5; do
  if [ -e "$dest" ]; then
    mv -T "$dest" "$old/$try" 2>/dev/null || continue
  fi
  if mv -T "$tmp/out" "$dest" 2>/dev/null; then
    exit 0
  fi
done
echo "types.sh: could not swap the new bindings into $dest" >&2
exit 1
