#!/usr/bin/env bash
# The nightly AI soak (T-118b, architecture §14): 50 AI-only games of 300 turns, natively, in release
# mode. No panic, no stuck turn, budgets kept. Exits non-zero on the first failing game and prints its
# seed. Schedule it from the machine that runs the nightly jobs (cron or a CI schedule), e.g.
#   0 3 * * *  cd /path/to/repo && bash scripts/nightly-soak.sh >> soak.log 2>&1
# Env: MYSTERIES_SOAK_GAMES (50), MYSTERIES_SOAK_TURNS (300), MYSTERIES_SOAK_FIRST_SEED (1).
set -euo pipefail
cd "$(dirname "$0")/.."
export MYSTERIES_SOAK_GAMES="${MYSTERIES_SOAK_GAMES:-50}"
export MYSTERIES_SOAK_TURNS="${MYSTERIES_SOAK_TURNS:-300}"
exec cargo test -p mysteries-ai --release --test soak -- --ignored --nocapture the_nightly_soak
