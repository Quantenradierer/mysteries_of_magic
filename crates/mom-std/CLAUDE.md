# mom-std

Deterministic foundations: RNG streams (`rng.rs`), hashing (`hash.rs`), fixed-point maths (`fixed.rs`). Later: IDs and ordered tables, `Value` (T-005a; architecture §2, §4, §15).

- `no_std`, no dependencies that use floats, clocks or hash-seeded maps.
- `Rng` is xoshiro128** with our own distributions. `golden_sequence` pins its output; changing it breaks every save and replay.
- Each subsystem gets its own stream, seeded by `hash::stream_seed(game_seed, name, key)`.
- `Fx(i64)` is in milli-units. Add and subtract are exact; multiply and divide take a `Rounding` and never round by default. There is no `Default` for `Rounding` on purpose.
- `mul_div` computes in `i128` and panics on a zero divisor or a result outside `i64`. Overflow is a bug, not a rule outcome.
- `HalfUp` ties go away from zero (ADR-0010, provisional).
- Content rationals come from `Ratio::parse("3/2")`. Decimals are refused: content never carries floats.
- `wrap_i16`, `wrap_u8` and `trunc_div` are for named quirk flags only.
- Serialised values are postcard integers (varints), pinned by `tests/serial.rs`. Re-derive the bytes by hand before changing a pin.
- WASM: `tests/wasm.rs` runs under Node. Install the CLI once (`cargo install wasm-bindgen-cli --version 0.2.130 --locked`), then run `CARGO_TARGET_WASM32_UNKNOWN_UNKNOWN_RUNNER=wasm-bindgen-test-runner cargo test -p mom-std --target wasm32-unknown-unknown`.
