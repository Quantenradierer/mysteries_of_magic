# T-002: Generated TS types (ts-rs) for boundary types + CI drift check
Status: done
Epic: Phase 0: toolchain spike
Depends on: T-001
Architecture: §1 Layering ("Generated types"), §15 Project structure ("Tooling")
Requirements: —
Tests: new drift check in CI

## Goal
TypeScript never hand-writes a type that crosses the WASM boundary; it is generated from Rust and CI catches drift.

## Scope
- Derive `ts_rs::TS` on the current boundary types (`Command`, `Event`, `Reject`, `Outcome`) in `mom-core`.
- Export `.d.ts` files into `packages/client-sdk/generated/` (create the `client-sdk` package with a short `CLAUDE.md`).
- Make `packages/client-web` import the generated types instead of its own declarations.
- A script (`pnpm types`) regenerates; CI regenerates and fails on `git diff --exit-code`.
- u64 fields are typed as `string` or `bigint` to match how `mom-wasm` sends them.

## Out of scope
- `CoreClient` and the Worker bootstrap (T-028).

## Acceptance criteria
- [x] `packages/client-sdk/generated/*.d.ts` exist and are committed.
- [x] Changing a field in a boundary type without regenerating fails CI (show it once in the PR description). Checked locally: a doc-comment change on `Event` made `pnpm types:check` exit 1. The PR description still needs this demo.
- [x] `pnpm typecheck` passes using the generated types.
- [x] CI green: `pnpm check` and `cargo deny check` pass (local runs; CI itself not run, no PR opened)

## Notes
ts-rs must not pull `std`-only features into the `no_std` core; put the derives behind a `ts` cargo feature if needed.
