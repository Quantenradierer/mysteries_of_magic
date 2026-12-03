# mom-rules-classic

Base ruleset: the rule functions and map generators that do not decompose into content (architecture §5, §9). `no_std` + `alloc`. Depends on `mom-core` (for `Tx`), so it sits above the core and is never linked into the shipped browser build (ADR-0550, ADR-0552).

- Numbers are content (`data/`). Do not put rule data in Rust; the slice generator's defaults are the one exception, recorded in ADR-0551.
- Generators write only through `Tx`, from inside `mom_core::tx::transact`, so a refusal rolls back and a success is one patch (ADR-0550).
- Randomness only from the `mapgen` stream through `Tx::draw_die`. No other stream, no `rand`, no clock.
- `SliceGenerator` is the test-only slice generator (T-029). It takes terrain codes from its caller; it does not read content.
- `map_hash` is the hash the determinism tests compare: postcard of `MapState`, hashed with xxh3.
- Rule functions and phase bodies are not registered yet. `mom-core`'s phase table is a fixed list (`phase.rs`); registration is a later ticket.
