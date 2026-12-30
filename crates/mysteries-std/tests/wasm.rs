//! The WASM tests: `Fx` and `Value` serialise to the same bytes as the native build (architecture §4).
//! Runs under Node with `wasm-bindgen-test-runner`; see the crate CLAUDE.md.
#![cfg(target_arch = "wasm32")]

use mysteries_std::fixed::Fx;
use mysteries_std::value::Value;
use wasm_bindgen_test::wasm_bindgen_test;

// The pinned bytes of tests/serial.rs.
use crate::serial::{GOLDEN_FX_1500, GOLDEN_VALUE_INT_1500, GOLDEN_VALUE_LIST};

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
