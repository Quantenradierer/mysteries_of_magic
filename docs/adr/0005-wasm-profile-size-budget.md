# ADR-0005: Browser WASM profile and size budget

Status: proposed (2026-12-02), provisional, awaiting the owner

## Context

Architecture §14 asks for `panic = "abort"` and `wasm-opt -Oz` in the browser build, and a CI check on the compressed core WASM against a budget kept in a checked-in file. The docs do not say where the panic setting lives. The workspace `release` profile is also what a native server build would use, and an aborting panic would take the whole server process down.

## Decision

- A custom Cargo profile `wasm` (`inherits = "release"`, `panic = "abort"`) in the root `Cargo.toml`. The browser build uses it through `wasm-pack --profile wasm`. Native `release` keeps unwinding.
- `wasm-opt = ["-Oz"]` for that profile in `crates/mom-wasm/Cargo.toml` (wasm-pack metadata).
- The size budget is `packages/client-web/wasm-size-budget.json`: gzip level 9 of `mom_wasm_bg.wasm`, set to the measured size plus 25% (66128 bytes against 52902 measured at this ticket).
- The WASM-under-Node check replays the golden log through the same `--target web` output the browser loads, not a separate Node build.

## Consequences

- Revisit the profile name and the panic setting once the server crate (T-039) exists; if the server wants `panic = "abort"` too, that is a separate decision.
- The budget is a ratchet: raising it needs a reason in the PR.
