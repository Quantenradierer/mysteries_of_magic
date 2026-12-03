# ADR-0552: The slice map's WASM check runs in its own build, not in the shipped core

Status: proposed (provisional, written by T-029; owner to accept)

## Context
T-029's first criterion is "same seed ⇒ same map hash natively and in WASM". The shipped core is
at about 364 KB gzip against a 365,000-byte budget (`packages/client-web/wasm-size-budget.json`).
Linking the generator into `mom-wasm` would break it. ADR-0480 already solved the same problem for
the save codec: a `persist` feature built on its own into `src/wasm-persist`.

## Decision
- The WASM check for the slice generator is split into T-029a. It follows ADR-0480: a `mapgen`
  feature of `mom-wasm`, built on its own with its own `pnpm` script, never into the core.
- The budget is not raised and `mom-rules-classic` is not a dependency of `mom-wasm` until T-029a.

## Consequences
- T-029 ships native tests only; the native hash is pinned by the golden in T-029a's fixture.
- `pnpm check` gains one more WASM build in T-029a, as it did for persistence.
