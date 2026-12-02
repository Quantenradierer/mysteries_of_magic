# ADR-0010: Rounding ties and the byte encoding of fixed-point values

Status: proposed (provisional, written by T-005)

## Context

Architecture §4 names the rounding modes `Floor`, `Trunc`, `HalfUp` and `Ceil` for `mul_div`, but does not say what `HalfUp` does with an exact half for negative numbers. `-7/2` is either `-3` (ties toward +infinity) or `-4` (ties away from zero). The choice changes rule results, so it must be fixed before rule crates depend on it.

Separately, `crates/mom-core/CLAUDE.md` says anything serialised "must be fixed-width and ordered". `Fx(i64)` is serialised by postcard, which writes integers as zigzag varints: small values take fewer bytes. The encoding is still identical on every platform (no `usize`, no platform-dependent sizes), but it is not fixed-width.

## Decision

1. `Rounding::HalfUp` rounds to nearest, and an exact half goes away from zero. So `-x` rounds to `-round(x)` for every `x`. This is symmetric and matches the everyday reading of "round half up" for magnitudes.
2. `Fx` and the ID newtypes are serialised with postcard's own integer encoding (zigzag varint for `i64`, varint for `u32`). The bytes are deterministic and platform-independent, and they are pinned by golden-byte tests in `crates/mom-std/tests/`. The "fixed-width" rule in `mom-core/CLAUDE.md` is read as "no platform-sized or unordered encodings", not "every integer takes a fixed number of bytes".

Both are provisional: the choice is the most reversible one, and the owner can change it before T-006 relies on the bytes.

## Consequences

- Changing `HalfUp` ties later changes rule outcomes, so the golden tests in `mom-std` (`fixed.rs`) must change with it, and the golden replay hashes would need re-recording.
- Changing the integer encoding of `Fx` or IDs changes every save and hash. Only a migration can do that, per CLAUDE.md ("never rename a stored ID or change the RNG algorithm without a migration").
- If the owner wants fixed-width integers, that is a change to `Fx` and the IDs before any save exists, which is cheap now and expensive later.
