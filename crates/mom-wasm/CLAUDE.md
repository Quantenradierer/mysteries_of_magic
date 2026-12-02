# mom-wasm

wasm-bindgen exports for the browser core Worker (architecture §1).

- Coarse calls only: one crossing per command, MessagePack bytes in and out. No per-entity getters.
- No rule logic here; forward to `mom-core`.
- u64 values (seeds, hashes) cross as strings or BigInt, never JS numbers.
- Build with `pnpm wasm` (writes to `packages/client-web/src/wasm/`, git-ignored).
