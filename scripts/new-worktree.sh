#!/usr/bin/env bash
# Creates a builder worktree with a warm build cache (perf note: docs/build-speed.md).
#   scripts/new-worktree.sh <branch> [<base>]   (base defaults to main)
# The worktree goes to ../wt/<branch> next to the main checkout. Its target/ starts as a
# copy-on-write copy (cp --reflink, btrfs/XFS) of the seed target dir, so the first cargo and
# wasm-pack builds only recompile the workspace crates, not the ~400 registry dependencies.
# The copy costs no disk space until files change. Without reflink support (or while a build holds
# a build dir's lock) that dir is not seeded and builds cold, as before; a plain copy would cost
# gigabytes. Seed: $MYSTERIES_TARGET_SEED, or the main checkout's target/.
# When the branch tracks target/ as a symlink to the shared cache, nothing is copied.
set -euo pipefail

branch="${1:?usage: scripts/new-worktree.sh <branch> [<base>]}"
base="${2:-main}"
root="$(git -C "$(dirname "$0")/.." rev-parse --path-format=absolute --git-common-dir)"
root="$(dirname "$root")"
dest="$(dirname "$root")/wt/$branch"
seed="${MYSTERIES_TARGET_SEED:-$root/target}"

git -C "$root" worktree add -q "$dest" -b "$branch" "$base"

# A symlinked target/ (tracked in git) already shares the main checkout's cache. Seeding through it
# would copy the cache onto itself, fail, and then delete it in seed_dir's cleanup.
if [ -d "$seed" ] && [ ! -L "$dest/target" ]; then
  mkdir -p "$dest/target"
  # Skip incremental/ (only workspace crates, which rebuild anyway in a new checkout) and tmp/.
  copy() {
    local src="$1" out="$2"
    mkdir -p "$out"
    for entry in "$src"/* "$src"/.[!.]*; do
      [ -e "$entry" ] || continue
      case "$(basename "$entry")" in
        incremental|tmp|.cargo-lock|.cargo-build-lock|.cargo-artifact-lock) continue ;;
      esac
      cp -a --reflink=always "$entry" "$out/" || return 1
    done
  }
  # Copy one build dir under a shared lock on its cargo lock (cargo takes an exclusive lock while
  # writing, so flock -s -n still skips a busy build dir while allowing parallel new-worktree.sh
  # runs to reflink concurrently without blocking each other).
  seed_dir() {
    local src="$1" out="$2" lock="" rc=0 l
    for l in .cargo-lock .cargo-build-lock .cargo-artifact-lock; do
      if [ -e "$src/$l" ]; then lock="$src/$l"; break; fi
    done
    if [ -n "$lock" ]; then
      flock -s -n "$lock" bash -c "$(declare -f copy); copy \"\$1\" \"\$2\"" _ "$src" "$out" || rc=$?
    else
      copy "$src" "$out" || rc=$?
    fi
    if [ "$rc" -ne 0 ]; then
      rm -rf "$out"
      echo "new-worktree: $src not seeded (busy, or no reflink support)" >&2
    fi
  }
  for profile_dir in "$seed"/*/; do
    name="$(basename "$profile_dir")"
    case "$name" in
      tmp|ts-rs*) ;;
      wasm32-unknown-unknown)
        for sub in "$profile_dir"*/; do
          seed_dir "${sub%/}" "$dest/target/$name/$(basename "$sub")"
        done ;;
      *) seed_dir "${profile_dir%/}" "$dest/target/$name" ;;
    esac
  done
  cp -a "$seed/CACHEDIR.TAG" "$dest/target/" 2>/dev/null || true
fi

bash "$root/scripts/seed-worktree-artifacts.sh" "$root" "$dest"

(cd "$dest" && pnpm install --frozen-lockfile >/dev/null)
echo "$dest"
