# T-028: mom-wasm GameHandle, client-sdk CoreClient and core Worker
Status: ready
Epic: Core foundations
Depends on: T-022, T-022b, T-002
Architecture: §1 Layering ("The TypeScript ↔ WebAssembly boundary"), §11 Presentation ("Data flow")
Requirements: LP-03
Tests: Playwright golden replay through `GameHandle`

## Goal
The browser runs the real session host in a Worker, and TypeScript talks to it only through `CoreClient`.

## Scope
- `GameHandle { submit, explain, seat_view }` in `mom-wasm`: MessagePack bytes in, `HostMsg` batch bytes out.
- `packages/client-sdk`: `CoreClient` (submit, explain, seatView) over `postMessage` with transferred buffers; `core.worker.ts` bootstrap; typed command builders from generated types.
- Move `client-web`'s spike Worker onto `client-sdk`; the Playwright golden test goes through `GameHandle`.
- Panic hook that reports the command and hash.

## Out of scope
- The client store (T-042).

## Acceptance criteria
- [ ] Playwright golden replay passes in all three browsers through `CoreClient`.
- [ ] No per-entity calls across the boundary (review checklist item in `packages/client-sdk/CLAUDE.md`).
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Online play reuses the same bytes over WebSocket (T-046).
