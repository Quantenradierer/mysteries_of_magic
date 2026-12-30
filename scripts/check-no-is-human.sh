#!/usr/bin/env bash
# Fails when a simulation crate checks who controls a wizard by its kind ("is_human"-style)
# instead of by its rule_profile (architecture §2, "Seats are not wizards"; T-008a).
# Usage: scripts/check-no-is-human.sh [repo-root]
set -euo pipefail

root="${1:-$(cd "$(dirname "$0")/.." && pwd)}"

# Simulation crates. Add a crate here when it joins the simulation (mysteries-rules, T-013).
sim_crates=(mysteries-core mysteries-std mysteries-rules mysteries-rules-core)

pattern='is_human|is_ai\b|IsHuman\b|IsAi\b|isHuman\b'

dirs=()
for c in "${sim_crates[@]}"; do
  [ -d "$root/crates/$c/src" ] && dirs+=("$root/crates/$c/src")
  [ -d "$root/crates/$c/tests" ] && dirs+=("$root/crates/$c/tests")
done

if [ "${#dirs[@]}" -eq 0 ]; then
  echo "check-no-is-human: no simulation crates found under $root" >&2
  exit 1
fi

if hits=$(grep -rnE "$pattern" "${dirs[@]}" --include='*.rs'); then
  echo "$hits" >&2
  echo "check-no-is-human: simulation code must branch on rule_profile, not on the controller kind" >&2
  exit 1
fi
echo "check-no-is-human: ok"
