# T-028a: GameHandle explain and CoreClient.explain
Status: blocked (owner decision: explain query shape and the rules a session carries; see ADR-0531)
Epic: Core foundations
Depends on: T-028, T-015
Architecture: §5 Rules engine ("Explanation traces"), §1 Layering ("The TypeScript ↔ WebAssembly boundary")
Requirements: LP-05, UI-03
Tests: `cargo test -p mom-wasm --features session` (explain round trip); Playwright explain check

## Goal
Every stat can be asked "why" from the browser, through the session host's `GameHandle`, one crossing per query.

## Scope
- `GameHandle.explain(query)` in the `session` feature: MessagePack `ExplainQuery` in, MessagePack `Explanation` out (architecture §5 types, T-015).
- `CoreClient.explain(query)` in `packages/client-sdk`, typed from the generated `Explanation`.

## Out of scope
- Stats themselves (T-032, T-033).

## Acceptance criteria
- [ ] `GameHandle.explain` returns the same `Explanation` bytes as the native `mom-rules` explain for the same state.
- [ ] `CoreClient.explain` round trip is covered by the browser test.
- [ ] Golden hashes unchanged; `pnpm check` and `cargo deny check` pass

## Notes
Blocked because `mom-core`'s `Simulation::explain` is a stub (`ExplainQuery` is empty) and no stat is reachable from a session state yet. Owner to decide the query shape (stat id plus seat plus context) and how the session carries `Rules`. Once decided, this ticket is small.
