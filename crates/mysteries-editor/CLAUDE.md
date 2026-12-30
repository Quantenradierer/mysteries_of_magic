# mysteries-editor

The Rust side of the in-browser data editor (T-123, architecture §6 "Editor", §15). The forms are `packages/editor` (T-123a); `mysteries-wasm`'s `editor` feature wraps these functions for the page.

- Three operations, all pure over in-memory file maps (`BTreeMap<path, bytes>` per mod, as the loader takes them): `validate` (the loader `mysteries-mod validate` runs, with the error's mod, file and JSON path), `preview_unit` (a unit's final melee and defence from the merged records, each with the explain trace from `mysteries-rules`), `export_zip` (a stored, deterministic zip).
- No rule logic here: stats come from `mysteries-rules-core` (`melee_attack_ctx`, `defence_ctx`) and `Rules::explain`; validation is `mysteries-modhost`.
- The engine version mirrors `mysteries-mod` and `mysteries-wasm` (`ENGINE`).
- `export_zip` writes stored (uncompressed) entries in path order with a fixed timestamp, so the same files give the same bytes. It has its own CRC-32 so the WASM module links no zip crate.
- Hashes and other u64 values cross as decimal strings; stat values are fixed-point raw units at `scale` 3, as `Explanation`.
- WASM: `pnpm wasm:editor` builds `mysteries-wasm --features editor` into `packages/client-web/src/wasm-editor` (git-ignored). Its gzip size is named in `docs/tickets/T-123-data-editor.md`; it has no ceiling in `wasm-size-budget.json` yet.
