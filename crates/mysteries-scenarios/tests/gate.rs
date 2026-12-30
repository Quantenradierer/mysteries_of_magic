//! The vertical-slice gate (architecture §16, T-047): one test per gate AT, native.
#![cfg(not(target_arch = "wasm32"))]

#[test]
fn gate_wld_02() {
    mysteries_scenarios::suite::execute_at("AT-WLD-02");
}

#[test]
fn gate_wld_04() {
    mysteries_scenarios::suite::execute_at("AT-WLD-04");
}

#[test]
fn gate_wld_05() {
    mysteries_scenarios::suite::execute_at("AT-WLD-05");
}

#[test]
fn gate_set_17() {
    mysteries_scenarios::suite::execute_at("AT-SET-17");
}

#[test]
fn gate_trn_01() {
    mysteries_scenarios::suite::execute_at("AT-TRN-01");
}

#[test]
fn gate_eco_01() {
    mysteries_scenarios::suite::execute_at("AT-ECO-01");
}

#[test]
fn gate_eco_05() {
    mysteries_scenarios::suite::execute_at("AT-ECO-05");
}

#[test]
fn gate_cty_04() {
    mysteries_scenarios::suite::execute_at("AT-CTY-04");
}

#[test]
fn gate_cty_09() {
    mysteries_scenarios::suite::execute_at("AT-CTY-09");
}

#[test]
fn gate_unt_07() {
    mysteries_scenarios::suite::execute_at("AT-UNT-07");
}

#[test]
fn gate_unt_08() {
    mysteries_scenarios::suite::execute_at("AT-UNT-08");
}

#[test]
fn gate_cmb_01() {
    mysteries_scenarios::suite::execute_at("AT-CMB-01");
}

#[test]
fn gate_cmb_05() {
    mysteries_scenarios::suite::execute_at("AT-CMB-05");
}

#[test]
fn gate_cmb_07() {
    mysteries_scenarios::suite::execute_at("AT-CMB-07");
}

#[test]
fn gate_cmb_18() {
    mysteries_scenarios::suite::execute_at("AT-CMB-18");
}

#[test]
fn gate_sys_01() {
    mysteries_scenarios::suite::execute_at("AT-SYS-01");
}

#[test]
fn gate_mag_07() {
    mysteries_scenarios::suite::execute_at("AT-MAG-07");
}

#[test]
fn gate_nfr_03() {
    mysteries_scenarios::suite::execute_at("AT-NFR-03");
}

#[test]
fn gate_mp_02() {
    mysteries_scenarios::suite::execute_at("AT-MP-02");
}

#[test]
fn gate_mp_03() {
    mysteries_scenarios::suite::execute_at("AT-MP-03");
}

#[test]
fn gate_mp_10() {
    mysteries_scenarios::suite::execute_at("AT-MP-10");
}

#[test]
fn gate_nfr_02() {
    mysteries_scenarios::suite::execute_at("AT-NFR-02");
}
