# mom-wasm

wasm-bindgen exports for the browser core Worker (architecture §1).

- Coarse calls only: one crossing per command, MessagePack bytes in and out. No per-entity getters.
- No rule logic here; forward to `mom-core`.
- u64 values (seeds, hashes) cross as strings or BigInt, never JS numbers.
- Build with `pnpm wasm` (writes to `packages/client-web/src/wasm/`, git-ignored).
- `persist` feature (off by default): `SessionHandle` with save and load (T-025b). Built on its own with `pnpm wasm:persist` into `src/wasm-persist/`, never into the shipped core: it does not fit the size budget (ADR-0480). Its tests need the feature (`cargo test -p mom-wasm --features persist`).
- `session` feature: a panic goes to the browser console with the last submitted command bytes and the state hash it was applied to (`panic_report.rs`, ADR-0560). Under `panic = "abort"` no reply follows the panic.
