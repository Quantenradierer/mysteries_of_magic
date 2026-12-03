# ADR-0480: Save codec in the browser build: separate module or budget

Status: proposed (provisional, agent-written; owner to accept)

## Context
T-025b asks for saves in the browser build, byte-identical to native saves (architecture §12, NFR-03). The core `.wasm` size budget is 365,000 bytes gzip (`packages/client-web/wasm-size-budget.json`, architecture §14), and the ticket says the budget is not raised.

Measured on T-025b (level-9 gzip, as `size:wasm`):

| Build | Raw bytes | Gzip bytes |
| --- | --- | --- |
| Core on main (after T-023, T-020c) | 1,047,654 | 364,475 |
| Core with `SessionHandle` (`mom-persist`, `mom-session`, `mom-modhost`, rmp-serde, miniz_oxide) linked in | 1,808,589 | 539,891 |

The codec adds about 175 KB gzip, which is 175 KB over the budget. Both `rmp-serde` and `miniz_oxide` build for `wasm32-unknown-unknown` without problems, so the blocker is size, not the toolchain.

## Decision
- T-025b keeps the shipped core unchanged. Save and load are behind the `persist` feature of `mom-wasm` (off by default). The feature is built on its own into `packages/client-web/src/wasm-persist` (`pnpm wasm:persist`).
- The byte-identity proof runs against that build: `cargo test -p mom-wasm --features persist` (native, against `fixtures/save-replay.json`) and `packages/client-web/scripts/save-node.mjs` (WASM under Node, both directions: save matches native bytes, native bytes load).
- The budget is not raised.

## Options for the owner
1. Ship the codec in a separate persistence WASM module, which architecture §12 already places in a persistence Worker. The core stays in budget and the module gets its own budget. Recommended: it keeps the rules core small, and the save codec is only needed where saves are written.
2. Raise the core budget to about 540 KB gzip. Simplest, but it spends most of the 2 MB download budget (§14) on code that loads only when saving.
3. Reduce the size of the codec (smaller compressor or serializer). Changes the container's bytes unless the format is re-recorded, and needs its own ADR.

Ticket T-025c carries the chosen option once the owner accepts this ADR.

## Consequences
- Native and WASM save bytes are proven identical in CI, which is the acceptance for T-025b.
- The shipped browser game has no save or load until T-025c lands.
- `pnpm check` builds one more WASM artifact (about 30 s).
