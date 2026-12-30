#!/usr/bin/env bash
# Fails when a tracked file still holds git merge conflict markers ("<<<<<<<" or ">>>>>>>"
# at the start of a line). The "=======" separator is not checked: it is also a valid
# Markdown setext heading underline. T-160 (one marker slipped into main with T-073c).
# Usage: scripts/check-no-conflict-markers.sh [repo-root]
set -euo pipefail

root="${1:-$(cd "$(dirname "$0")/.." && pwd)}"

pattern='^(<<<<<<<|>>>>>>>)'

# git grep exits 0 on a match, 1 on no match, 2+ on error.
status=0
hits=$(git -C "$root" grep -nE "$pattern" -- .) || status=$?
if [ "$status" -eq 0 ]; then
  echo "$hits" >&2
  echo "check-no-conflict-markers: unresolved merge conflict markers found" >&2
  exit 1
fi
if [ "$status" -ne 1 ]; then
  echo "check-no-conflict-markers: git grep failed (exit $status)" >&2
  exit "$status"
fi
echo "check-no-conflict-markers: ok"
