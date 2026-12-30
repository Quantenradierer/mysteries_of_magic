//! T-027 acceptance: the example scenario, which uses test content, passes.

use mysteries_scenarios::suite::SCENARIOS;

#[test]
fn every_registered_scenario_passes() {
    assert!(!SCENARIOS.is_empty());
    for def in SCENARIOS {
        def.execute();
    }
}
