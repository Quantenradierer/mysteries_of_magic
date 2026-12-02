# ADR-0007: Rhai features, limits and fault reporting in the spike

Status: proposed (provisional, 2026-12-02), awaiting the owner

## Context

T-003 puts a Rhai hook into the toolchain spike. Architecture §4 and ADR-02 fix the language and the principles (integer-only, no floats, counted limits) but not the feature flags or the limit values. Three things came up while building it:

- Rhai 1.27 rejects the `wasm-bindgen` feature together with `no_std`, and rejects it on non-WASM targets. The ticket asked for `only_i64`, `no_float` and `wasm-bindgen`. `mom-core` must stay no_std (CLAUDE.md, hard rules).
- The engine adds a large amount to the WASM binary. With the browser `wasm` profile (ADR-0005) the gzip size goes from 52,902 bytes to 282,044 bytes, against a T-004 budget of 66,128 bytes. The budget was set from the pre-Rhai build, so it cannot hold the engine.
- The limit values (operations, call depth, sizes) and the mapping from Rhai errors to a command rejection were not decided.

## Decision

- Workspace dependency `rhai` with `default-features = false` and features `no_std`, `only_i64`, `no_float`. `wasm-bindgen` is left out.
- `Engine::new_raw()` plus only `ArithmeticPackage` and `LogicPackage`. No other packages, no I/O, no `print`.
- Counted limits: 10,000 operations per hook call, call depth 16, strings 256 bytes, arrays and maps 64 entries.
- A hook error becomes `Reject::Script(ScriptFault)` with three deterministic kinds: `Compile`, `Limit` (operations, stack, sizes), `Runtime`, plus `BadResult` for a non-integer return. No messages or positions cross the boundary. A rejected command changes nothing.
- The hook source is part of `GameState`, so it is hashed and saved with the game. The engine is built per call; nothing engine-related is stored in state.
- **Size budget raised** in `packages/client-web/wasm-size-budget.json` from 66,128 to 352,555 bytes gzip level 9. That is the measured 282,044 bytes plus 25%, the same rule as ADR-0005. The raise is for the owner to confirm. The reason is the Rhai engine, not a regression elsewhere; nothing else in the core changed size.

## Consequences

- Rhai's internal hashing (`ahash` with compile-time seeds) is not observable through the hook API in the spike. Before T-120 opens the hook API to mods, confirm that no engine-internal map order can reach the result, or add a test for it.
- The WASM binary grows by about 650 KB raw and 230 KB gzip. The owner must accept this cost, or the engine must shrink, or a different engine is needed (ADR-02's revisit clause).
- The limit values are placeholders. They are rules data in the real game (architecture §5 "Content as data") and will move to a `ruleConstants` table with the mod API in T-120.
- `wasm-bindgen` is not enabled for Rhai; WASM builds need no extra cfg in the spike (checked with `pnpm wasm`, `cargo deny` clean).
