//! The WASM tests: `Fx` and `Value` serialise to the same bytes as the native build (architecture §4).
//! Runs under Node with `wasm-bindgen-test-runner`; see the crate CLAUDE.md.
#![cfg(target_arch = "wasm32")]

use mom_std::fixed::Fx;
use mom_std::value::Value;
use wasm_bindgen_test::wasm_bindgen_test;

// Same pinned bytes as tests/serial.rs.
const GOLDEN_FX_1500: &[u8] = &[0xB8, 0x17];
const GOLDEN_VALUE_INT_1500: &[u8] = &[0x01, 0xB8, 0x17];
const GOLDEN_VALUE_LIST: &[u8] = &[0x04, 0x02, 0x01, 0x01, 0x02, 0xB8, 0x17];

#[wasm_bindgen_test]
fn fx_bytes_match_native_golden() {
    assert_eq!(postcard::to_allocvec(&Fx(1500)).unwrap(), GOLDEN_FX_1500);
}

#[wasm_bindgen_test]
fn value_bytes_match_native_golden() {
    assert_eq!(
        postcard::to_allocvec(&Value::Int(1500)).unwrap(),
        GOLDEN_VALUE_INT_1500
    );
    assert_eq!(
        postcard::to_allocvec(&Value::List(vec![Value::Int(-1), Value::Fx(Fx(1500))])).unwrap(),
        GOLDEN_VALUE_LIST
    );
}
