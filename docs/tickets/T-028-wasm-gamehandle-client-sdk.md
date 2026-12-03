# T-028: mom-wasm GameHandle, client-sdk CoreClient and core Worker
Status: done
Epic: Core foundations
Depends on: T-022, T-022b, T-002
Architecture: §1 Layering ("The TypeScript ↔ WebAssembly boundary"), §11 Presentation ("Data flow")
Requirements: LP-03
Tests: Playwright golden replay through `CoreClient`; `cargo test -p mom-wasm --features session`

## Goal
The browser runs the real session host in a Worker, and TypeScript talks to it only through `CoreClient`.

## Scope (as delivered; the rest is split out)
- `GameHandle { submit, seat_view, hash }` in `mom-wasm` behind the `session` feature, built on its own into `src/wasm-session` (`pnpm wasm:session`, ADR-0530). MessagePack bytes in; `SessionReply` (carrying `HostMsg`) and `SeatViewWire` bytes out.
- `packages/client-sdk`: `CoreClient` (init, submit, seatView, hash) over `postMessage` with transferred buffers; `serveCore` as the `core.worker.ts` bootstrap.
- `client-web`'s spike Worker moved onto `client-sdk`; the Playwright golden test goes through `CoreClient` and the session host, on `fixtures/save-replay.json` (ADR-0531).
- Split to T-028a (explain) and T-028b (typed command builders, panic hook).

## Out of scope
- The client store (T-042).

## Acceptance criteria
- [x] Playwright golden replay passes in all three browsers through `CoreClient` (Chromium and Firefox locally, WebKit in the Playwright container).
- [x] No per-entity calls across the boundary (review checklist item in `packages/client-sdk/CLAUDE.md`).
- [x] Golden hashes unchanged: no fixture changed; the shipped core is still 364,455 bytes gzip (ADR-0530).
- [x] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Online play reuses the same bytes over WebSocket (T-046).
The session module is 386,397 bytes gzip, outside the shipped budget by design (ADR-0530). The owner decides whether it ships (ADR-0530, options 1 to 3).
The browser golden covers the session host for the recorded game; the toy core's per-step hashes stay native and under Node (ADR-0531).
