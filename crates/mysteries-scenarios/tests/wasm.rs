//! The vertical-slice gate under WASM (T-047): the same gate tests as `gate.rs`, run in the
//! wasm32 build in Node by `wasm-bindgen-test-runner`. Run with:
//! `CARGO_TARGET_WASM32_UNKNOWN_UNKNOWN_RUNNER=wasm-bindgen-test-runner cargo test -p mysteries-scenarios --target wasm32-unknown-unknown --test mysteries_scenarios`
#![cfg(target_arch = "wasm32")]
// Timing only: the clock and float arithmetic report the gate times, never feed a simulation.
#![allow(clippy::disallowed_methods, clippy::float_arithmetic)]

use wasm_bindgen_test::wasm_bindgen_test;

#[wasm_bindgen_test]
fn gate_wld_02() {
    mysteries_scenarios::suite::execute_at("AT-WLD-02");
}

#[wasm_bindgen_test]
fn gate_wld_04() {
    mysteries_scenarios::suite::execute_at("AT-WLD-04");
}

#[wasm_bindgen_test]
fn gate_wld_05() {
    mysteries_scenarios::suite::execute_at("AT-WLD-05");
}

#[wasm_bindgen_test]
fn gate_set_17() {
    mysteries_scenarios::suite::execute_at("AT-SET-17");
}

#[wasm_bindgen_test]
fn gate_trn_01() {
    mysteries_scenarios::suite::execute_at("AT-TRN-01");
}

#[wasm_bindgen_test]
fn gate_eco_01() {
    mysteries_scenarios::suite::execute_at("AT-ECO-01");
}

#[wasm_bindgen_test]
fn gate_eco_05() {
    mysteries_scenarios::suite::execute_at("AT-ECO-05");
}

#[wasm_bindgen_test]
fn gate_cty_04() {
    mysteries_scenarios::suite::execute_at("AT-CTY-04");
}

#[wasm_bindgen_test]
fn gate_cty_09() {
    mysteries_scenarios::suite::execute_at("AT-CTY-09");
}

#[wasm_bindgen_test]
fn gate_unt_07() {
    mysteries_scenarios::suite::execute_at("AT-UNT-07");
}

#[wasm_bindgen_test]
fn gate_unt_08() {
    mysteries_scenarios::suite::execute_at("AT-UNT-08");
}

#[wasm_bindgen_test]
fn gate_cmb_01() {
    mysteries_scenarios::suite::execute_at("AT-CMB-01");
}

#[wasm_bindgen_test]
fn gate_cmb_05() {
    mysteries_scenarios::suite::execute_at("AT-CMB-05");
}

#[wasm_bindgen_test]
fn gate_cmb_07() {
    mysteries_scenarios::suite::execute_at("AT-CMB-07");
}

#[wasm_bindgen_test]
fn gate_cmb_18() {
    mysteries_scenarios::suite::execute_at("AT-CMB-18");
}

#[wasm_bindgen_test]
fn gate_sys_01() {
    mysteries_scenarios::suite::execute_at("AT-SYS-01");
}

#[wasm_bindgen_test]
fn gate_nfr_03() {
    mysteries_scenarios::suite::execute_at("AT-NFR-03");
}

#[wasm_bindgen_test]
fn gate_mp_02() {
    mysteries_scenarios::suite::execute_at("AT-MP-02");
}

#[wasm_bindgen_test]
fn gate_mp_03() {
    mysteries_scenarios::suite::execute_at("AT-MP-03");
}

#[wasm_bindgen_test]
fn gate_mp_10() {
    mysteries_scenarios::suite::execute_at("AT-MP-10");
}

#[wasm_bindgen_test]
fn gate_nfr_02() {
    mysteries_scenarios::suite::execute_at("AT-NFR-02");
}

#[wasm_bindgen_test]
fn every_registered_scenario_passes_in_wasm() {
    use mysteries_scenarios::suite::SCENARIOS;
    assert!(!SCENARIOS.is_empty());
    for def in SCENARIOS {
        def.execute();
    }
}

/// Runs each gate AT once and prints its time in milliseconds (a `Date` clock: WASM has no
/// `Instant`). The timings are in the test log of `wasm-bindgen-test-runner`.
#[wasm_bindgen_test]
fn gate_timings_in_wasm() {
    use mysteries_scenarios::suite::{execute_at, GATE_ATS};
    for at in GATE_ATS {
        let start = js_sys::Date::now();
        execute_at(at);
        let ms = js_sys::Date::now() - start;
        wasm_bindgen_test::console_log!("{at} pass {ms:.0} ms");
    }
}
