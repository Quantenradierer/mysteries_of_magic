# Mysteries of Magic

Browser-first fantasy 4X: a deterministic Rust simulation core compiled to WebAssembly (browser Worker) and native (server), with a TypeScript UI (React + PixiJS). Hobby project built by AI agents; one human owner decides open questions and approves ADRs and phase gates.

## Where the design lives

- `docs/architecture.md` — the architecture (ADRs, crate layout, determinism rules, roadmap). Read the section a task touches, not the whole file.
- `docs/spec/00-requirements.md` — functional requirements (IDs like `CTY-04`, `NFR-03`); `docs/spec/01…11` are its reference tabs; `09-acceptance-tests.md` holds the `AT-xxx` tests.
- Load only the spec tab or requirement IDs your ticket names.
- The live originals are claude.ai Docs (links in `docs/README.md`); the repo copies are exports. If they disagree, ask the owner which wins.

## Current phase and work queue

The toolchain spike is done: the toy core gives the same golden hashes natively and as WASM in Chromium, Firefox and WebKit (`fixtures/golden-replay.json`). Work comes from **`docs/tickets/README.md`**: take the lowest ready ticket whose dependencies are done.

**Content:** until `docs/adr/0004-base-content.md` is accepted, use only neutral test content (`data/test-content`). Never transcribe names or values from the spec's reference tabs into data files.

## Commands

```sh
cargo test --workspace                     # all Rust tests
cargo test -p mom-core -- --nocapture      # prints golden replay hashes
cargo clippy --workspace --all-targets -- -D warnings
pnpm install
pnpm dev                                   # wasm-pack build + Vite dev server (spike page)
pnpm build
pnpm test:e2e                              # browser golden-hash test (Playwright)
pnpm --filter client-web test:node        # WASM replay under Node (after pnpm wasm)
pnpm --filter client-web size:wasm         # core .wasm gzip size budget
pnpm check                                 # everything CI runs except cargo deny
cargo deny check                           # licences and advisories
```

Rust 1.100.1 is pinned in `rust-toolchain.toml`. Browsers for Playwright: `pnpm --filter client-web exec playwright install`. Locally the e2e test runs Chromium and Firefox; CI adds WebKit. To run WebKit on a non-Ubuntu host: `podman run --rm --ipc=host -v "$PWD":/work:Z -w /work/packages/client-web -e CI=1 mcr.microsoft.com/playwright:v1.65.1-noble npx -y pnpm@12.23.0 exec playwright test --project=webkit`.

## Hard rules (simulation crates)

These keep native and WASM builds bit-identical (architecture §4). CI and Clippy enforce most of them.

- Core crates are `no_std` + `alloc`: no I/O, clock, threads or OS randomness. Time enters only as commands.
- No `f32`/`f64` in rule maths. Use integers or fixed-point with explicit rounding.
- No `HashMap`/`HashSet` (they have a random seed). Use `BTreeMap`/`BTreeSet`/`IndexMap`; sorts end in the entity ID.
- No `usize` in state or serialised data.
- Randomness only from `mom_std::rng::Rng` streams stored in state, never `rand`'s distributions.
- State changes only through commands; rejected commands change nothing.
- Never rename a stored ID or change the RNG algorithm without a migration; golden tests guard both.
- `fixtures/golden-replay.json` is the shared golden log for native and browser tests. If a change alters its hashes, re-record them on purpose in the same change and give the reason in the commit message.

## Workflow

- No pull requests. The project is new; the owner reviews the finished work on `main` directly.
- An orchestrator agent runs the queue. Each ticket is built on a local branch `t-NNN-short-name` from the current `main`, checked by a reviewer agent, then merged into `main` by the orchestrator with a merge commit `T-NNN: title` and pushed. Builders commit freely on their branch but never push and never touch `main`.
- A ticket is `done` when it is merged into `main`; the orchestrator's handover file (`.orchestrator/handover.md`, not committed) tracks which tickets are in flight.
- Before merging into `main`, run `pnpm check` and `cargo deny check` on the branch, and again on `main` after the merge. Never leave `main` red.
- A decision the docs don't cover becomes a short proposed ADR in `docs/adr/`. Don't wait for the owner: pick the most reversible option, mark the ADR "provisional", and continue. Only the owner accepts ADRs, lifts `blocked` statuses and passes phase gates.
- Every crate and package has its own short `CLAUDE.md` with its local rules.
- Licence: AGPL-3.0-or-later for code. Never commit, ship or download original game assets or data files.
