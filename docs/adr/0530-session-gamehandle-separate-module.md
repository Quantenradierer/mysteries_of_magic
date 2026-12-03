# ADR-0530: Session-host GameHandle in its own WASM module

Status: proposed (provisional, written by T-028; owner to accept)

## Context
T-028 puts the session host (`mom-session`, with setup and controllers) behind the browser Worker's `GameHandle` (architecture §1). The shipped core is at its budget: 364,455 bytes gzip against 365,000 (`packages/client-web/wasm-size-budget.json`). ADR-0480 already decided that save code (`persist`) does not fit the shipped core and goes into its own module. The session host has the same problem.

Measured on T-028 (level-9 gzip, `--profile wasm`):

| Build | Raw bytes | Gzip bytes |
| --- | --- | --- |
| Shipped core on main (`pnpm wasm`) | 1,047,600 | 364,455 |
| Session module (`pnpm wasm:session`, `session` feature: `mom-session` + `GameHandle`) | 1,114,038 | 386,397 |
| Persist module (`pnpm wasm:persist`, for reference) | — | 539,584 |

The session module alone is 21 KB over the shipped budget, so it cannot go into the shipped core without a budget change, and the budget is not raised.

## Decision
- Cargo feature `session` on `mom-wasm` (off by default) builds the session-host `GameHandle` (`submit`, `seat_view`, `hash`) and the shared `SessionReply`. With it on, the spike `GameHandle` (the `GameState` toy) is not compiled.
- `pnpm wasm:session` builds the feature into `packages/client-web/src/wasm-session/` (git-ignored). `core.worker.ts` loads that module.
- The shipped core (`pnpm wasm`, `size:wasm`) is unchanged: same code, same bytes (364,455), budget unchanged. It is still used by `golden-node.mjs`.
- The session module has no size budget yet, the same as the persist module. Its size is recorded here and in the T-028 report.

## Options for the owner
1. Keep the session host in its own module. The browser Worker loads two modules (session for play, persist for saves when T-025c lands). Recommended: the shipped core stays small, and rules that need no session stay out of the download.
2. Make the session module the shipped core. Needs a budget of about 390 KB gzip (raise by 25 KB), or a smaller `mom-session` (for example dropping `postcard` view code from the boundary).
3. Shrink `mom-session` and the shipped core together, then ship one module. Needs its own ADR and re-measurement.

## Consequences
- `pnpm build` and `pnpm test:e2e` build two modules (about 30 s more). `pnpm check` runs the session feature's clippy and tests.
- The shipped `GameHandle` of the spike is no longer used by the browser, only by `golden-node.mjs`. Removing it waits for the owner's choice above.
- Save and load (T-025c) will need the same decision as this ADR: a third module or the shipped core.
