//! postcard round trips and pinned bytes for `Fx`, IDs, `Table` and `Value` (architecture §4, §12).
//!
//! The pinned bytes must match in the WASM build too; `tests/wasm.rs` checks them there (the
//! `pub(crate)` constants are shared with it).

use std::collections::BTreeMap;

use mysteries_std::fixed::Fx;
use mysteries_std::ids::UnitId;
use mysteries_std::table::Table;
use mysteries_std::value::Value;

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

#[test]
fn unit_id_pins_bytes() {
    let bytes = postcard::to_allocvec(&UnitId(300)).unwrap();
    assert_eq!(bytes, GOLDEN_UNIT_ID_300);
    let back: UnitId = postcard::from_bytes(&bytes).unwrap();
    assert_eq!(back, UnitId(300));
}

#[test]
fn value_pins_bytes() {
    assert_eq!(round_trip_value(&Value::Bool(true)), GOLDEN_VALUE_BOOL);
    assert_eq!(round_trip_value(&Value::Int(1500)), GOLDEN_VALUE_INT_1500);
    assert_eq!(
        round_trip_value(&Value::Text("ab".into())),
        GOLDEN_VALUE_TEXT_AB
    );
    assert_eq!(
        round_trip_value(&Value::List(vec![Value::Int(-1), Value::Fx(Fx(1500))])),
        GOLDEN_VALUE_LIST
    );
    let map = BTreeMap::from([("a".to_string(), Value::Int(1))]);
    assert_eq!(round_trip_value(&Value::Map(map)), GOLDEN_VALUE_MAP);
}

fn round_trip_value(v: &Value) -> Vec<u8> {
    let bytes = postcard::to_allocvec(v).unwrap();
    let back: Value = postcard::from_bytes(&bytes).unwrap();
    assert_eq!(&back, v);
    bytes
}

#[test]
fn table_pins_bytes() {
    let mut t = Table::new();
    // Insert out of order: the bytes must still come out ascending.
    t.insert(UnitId(2), Value::Bool(true));
    t.insert(UnitId(1), Value::Int(5));
    let bytes = postcard::to_allocvec(&t).unwrap();
    assert_eq!(bytes, GOLDEN_TABLE);
    let back: Table<UnitId, Value> = postcard::from_bytes(&bytes).unwrap();
    assert_eq!(back, t);
}

// Pinned bytes. Re-derive by hand before changing: a change here breaks every save.
// Fx(1500): zigzag(1500) = 3000 = 0xB8 0x17 as a varint.
pub(crate) const GOLDEN_FX_1500: &[u8] = &[0xB8, 0x17];
// UnitId(300): 300 = 0b10_0101100 -> 0xAC 0x02 (u32 varint).
const GOLDEN_UNIT_ID_300: &[u8] = &[0xAC, 0x02];
// Value variant tags follow declaration order: Bool 0, Int 1, Fx 2, Text 3, List 4, Map 5.
const GOLDEN_VALUE_BOOL: &[u8] = &[0x00, 0x01];
pub(crate) const GOLDEN_VALUE_INT_1500: &[u8] = &[0x01, 0xB8, 0x17];
const GOLDEN_VALUE_TEXT_AB: &[u8] = &[0x03, 0x02, 0x61, 0x62];
// List([Int(-1), Fx(1500)]): tag 4, length 2, Int(-1) = 0x01 0x01, Fx(1500) = 0x02 0xB8 0x17.
pub(crate) const GOLDEN_VALUE_LIST: &[u8] = &[0x04, 0x02, 0x01, 0x01, 0x02, 0xB8, 0x17];
// Map({"a": Int(1)}): tag 5, length 1, key "a" (length 1, 0x61), Int(1) = 0x01 0x02.
const GOLDEN_VALUE_MAP: &[u8] = &[0x05, 0x01, 0x01, 0x61, 0x01, 0x02];
// Table {1: Int(5), 2: Bool(true)}: length 2, then (0x01, Int(5) = 0x01 0x0A), (0x02, 0x00 0x01).
const GOLDEN_TABLE: &[u8] = &[0x02, 0x01, 0x01, 0x0A, 0x02, 0x00, 0x01];
