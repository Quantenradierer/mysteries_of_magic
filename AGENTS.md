# Mysteries of Magic (short rules)

Deterministic Rust simulation core (native and WASM) with a TypeScript UI. Design: `docs/architecture.md`. Work comes from `quest` (`quest list`, `quest show <ID>`); each ticket names its requirement IDs.

## Commands

    cargo test --workspace
    cargo test -p <crate>
    cargo clippy --workspace --all-targets -- -D warnings

## Hard rules (simulation crates)

- `no_std` + `alloc`: no I/O, clock, threads or OS randomness. Time enters only as commands.
- No `f32`/`f64` in rule maths. Use integers or fixed-point with explicit rounding.
- No `HashMap`/`HashSet`. Use `BTreeMap`/`BTreeSet`/`IndexMap`.
- No `usize` in state or serialised data.
- Randomness only from `mysteries_std::rng::Rng` streams stored in state.
- State changes only through commands; a rejected command changes nothing.
- Never rename a stored ID or change the RNG algorithm without a migration.
- If a change alters `fixtures/golden-replay.json` hashes, re-record them and give the reason in the commit message.

## Workflow

- **CREATE A WORKTREE. WORK THERE. COMMIT. AND MERGE ON COMMAND.**
- Before your first edit, run `scripts/new-worktree.sh <branch>` and work in the folder it prints (`../wt/<branch>`). Never edit files or switch branches in the main folder; it stays on `main`. If you are already in a worktree made for your task, use that one.
- Commit your work on the branch in your worktree. Never push, and never touch or merge into `main` unless explicitly commanded by the user.
- Fix every test failure your change causes. A failure that also happens without your change is not yours; say so.
- Each crate may have its own short `CLAUDE.md` or `AGENTS.md` with local rules.
- Code is AGPL-3.0-or-later.
