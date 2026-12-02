//! postcard round trips and pinned bytes for `Fx` (architecture §4, §12).
//!
//! The pinned bytes must match in the WASM build too; `tests/wasm.rs` checks them there.

use mom_std::fixed::Fx;

fn round_trip(v: Fx) -> Vec<u8> {
    let bytes = postcard::to_allocvec(&v).unwrap();
    let back: Fx = postcard::from_bytes(&bytes).unwrap();
    assert_eq!(back, v);
    bytes
}

#[test]
fn fx_round_trips_and_pins_bytes() {
    assert_eq!(round_trip(Fx(1500)), GOLDEN_FX_1500);
    round_trip(Fx(-1));
    round_trip(Fx(i64::MIN));
}

// Pinned bytes. Re-derive by hand before changing: a change here breaks every save.
// Fx(1500): zigzag(1500) = 3000 = 0xB8 0x17 as a varint.
const GOLDEN_FX_1500: &[u8] = &[0xB8, 0x17];
