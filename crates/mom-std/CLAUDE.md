# mom-std

Deterministic foundations: RNG streams (`rng.rs`), hashing (`hash.rs`). Later: `Fx` fixed-point and `mul_div` with named rounding, IDs, ordered tables (architecture §4, §15).

- `no_std`, no dependencies that use floats, clocks or hash-seeded maps.
- `Rng` is xoshiro128** with our own distributions. `golden_sequence` pins its output; changing it breaks every save and replay.
- Each subsystem gets its own stream, seeded by `hash::stream_seed(game_seed, name, key)`.
