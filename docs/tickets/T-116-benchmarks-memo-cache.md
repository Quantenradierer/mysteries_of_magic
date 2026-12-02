# T-116: Benchmarks with budgets and the stat memo cache
Status: ready
Epic: Performance
Depends on: T-047
Architecture: §14 Performance targets, §2 Game state model ("Change notification"), §13 Testing (performance row)
Requirements: NFR-04
Tests: new criterion and browser benchmarks

## Goal
Every target in §14 is a benchmark with a threshold, and stats are memoised and invalidated by patches.

## Scope
- `criterion` benches: apply one move command, end-of-turn phases, explain, save load; browser benches for the WASM round trip.
- CI fails when a benchmark regresses by more than 10% against a stored baseline (tolerant runner configuration documented).
- Memo cache for stat queries keyed by stat and context, invalidated through table/field subscriptions from patches; derived caches (stack strength, catchment food) on the same mechanism.

## Acceptance criteria
- [ ] Benchmarks run in CI and a deliberately slowed function fails the check (shown in the PR).
- [ ] Property test: cached and uncached evaluation agree after random command sequences.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
