# mom-core

Simulation core: state, commands, events, canonical bytes and hash (architecture §1–§3).

- Currently the toolchain-spike toy (spawn, move with east–west wrap, roll, end turn). It is replaced by the real entity tables, `Tx` and patch log in the vertical slice.
- `apply` validates first; a rejected command must leave the hash unchanged.
- Canonical bytes are postcard over the state; anything serialised must be fixed-width and ordered.
- Boundary types derive `ts_rs::TS` behind the export-only `ts` feature (`pnpm types`). That feature drops `no_std`; the shipped and WASM builds never enable it. u64 fields on the boundary cross as decimal strings (ADR-0006).
- `tests/golden.rs` replays a fixed log; the browser spike (`packages/client-web`) runs the same log and the hashes must match.
