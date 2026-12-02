//! The one WASM test: `Fx` serialises to the same bytes as the native build (architecture §4).
//! Runs under Node with `wasm-bindgen-test-runner`; see the crate CLAUDE.md.
#![cfg(target_arch = "wasm32")]

use mom_std::fixed::Fx;
use wasm_bindgen_test::wasm_bindgen_test;

// Same pinned bytes as tests/serial.rs.
const GOLDEN_FX_1500: &[u8] = &[0xB8, 0x17];

#[wasm_bindgen_test]
fn fx_bytes_match_native_golden() {
    assert_eq!(postcard::to_allocvec(&Fx(1500)).unwrap(), GOLDEN_FX_1500);
}
