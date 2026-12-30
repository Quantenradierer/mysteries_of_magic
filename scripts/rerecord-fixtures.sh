#!/usr/bin/env bash
# Re-records the replay fixtures on purpose (T-158). Run it after a fixture conflict or a change
# that moves the golden hashes, then commit the fixtures with the reason in the commit message.
# Never hand-merge a fixture: re-record it.
#
# Writes (skipping unchanged files so file mtimes stay intact):
#   fixtures/golden-replay.json                        mysteries-core golden::record_fixture
#   fixtures/script-mod-replay.json                    mysteries-script replay::record_fixture
#   fixtures/online-replay.myst + online-replay.json   mysteries-server online::a_finished_online_game_saves_to_the_golden_fixture (AT-MP-10, T-041)
#   fixtures/classic-start.json                        mysteries-wasm start_game::core_start_matches_the_fixture (persist)
#   fixtures/save-replay.json                          mysteries-wasm save_bytes::record_fixture (persist)
#   fixtures/view-replay.json                          mysteries-wasm view_patches::record_fixture (session via persist)
#   fixtures/slice-map.json                            mysteries-wasm slice_map::record_slice_map_fixture (mapgen)
#
# Usage: scripts/rerecord-fixtures.sh
# Set MYSTERIES_NO_NEXTEST=1 to force sequential cargo test invocations.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

echo "rerecord-fixtures: recording golden fixtures"
if [ -z "${MYSTERIES_NO_NEXTEST:-}" ] && cargo nextest --version >/dev/null 2>&1; then
  # One workspace build graph across all four crates (persist implies session, so mysteries-wasm
  # compiles once with persist,mapgen) and parallel execution of only the seven recording tests.
  MYSTERIES_RECORD_GOLDEN=1 cargo nextest run \
    --no-tests=fail \
    -p mysteries-core \
    -p mysteries-script \
    -p mysteries-server \
    -p mysteries-wasm \
    --features mysteries-wasm/persist,mysteries-wasm/mapgen \
    --tests \
    --run-ignored all \
    -E '(package(mysteries-core) & test(=golden::record_fixture)) | (package(mysteries-script) & test(=replay::record_fixture)) | (package(mysteries-server) & test(=online::a_finished_online_game_saves_to_the_golden_fixture)) | (package(mysteries-wasm) & (test(=save_bytes::record_fixture) | test(=view_patches::record_fixture) | test(=start_game::core_start_matches_the_fixture) | test(=slice_map::record_slice_map_fixture)))'
else
  [ -n "${MYSTERIES_NO_NEXTEST:-}" ] || echo "rerecord-fixtures: cargo-nextest is not installed; running cargo test" >&2
  MYSTERIES_RECORD_GOLDEN=1 cargo test -p mysteries-core --test mysteries_core -- --ignored --exact golden::record_fixture
  MYSTERIES_RECORD_GOLDEN=1 cargo test -p mysteries-script --test mysteries_script -- --ignored --exact replay::record_fixture
  MYSTERIES_RECORD_GOLDEN=1 cargo test -p mysteries-server --test mysteries_server -- --exact online::a_finished_online_game_saves_to_the_golden_fixture
  MYSTERIES_RECORD_GOLDEN=1 cargo test -p mysteries-wasm --features persist,mapgen --test mysteries_wasm -- --exact start_game::core_start_matches_the_fixture
  cargo test -p mysteries-wasm --features persist,mapgen --test mysteries_wasm -- --ignored record_
fi

echo "rerecord-fixtures: done. Review 'git diff -- fixtures' and give the reason in the commit message."
