//! T-111: the UI's dialog registry (`packages/ui/src/decision-kinds.json`) lists every decision
//! kind the core registers, in the map demo and in the core rules alone. A rule crate that
//! registers a new kind fails this test until the list, and with it the dialog registry test in
//! `packages/ui`, covers the kind.

use mysteries_core::decision::core_kinds;
use mysteries_core::GameState;
use mysteries_persist::{initial_state, GameSetup};

fn listed() -> Vec<String> {
    let json: serde_json::Value =
        serde_json::from_str(include_str!("../../../packages/ui/src/decision-kinds.json"))
            .expect("the kind list parses");
    json["kinds"]
        .as_array()
        .expect("kinds is a list")
        .iter()
        .map(|k| k.as_str().expect("a kind is text").to_string())
        .collect()
}

fn registered(state: &GameState) -> Vec<String> {
    let mut kinds: Vec<String> = core_kinds().into_iter().map(String::from).collect();
    kinds.extend(state.phase_rules().decision_kinds());
    kinds.sort();
    kinds.dedup();
    kinds
}

fn setup(map_demo: bool) -> GameSetup {
    GameSetup {
        seed: 1,
        width: 60,
        height: 40,
        debug: map_demo,
        new_game: None,
        online: false,
        turn: Default::default(),
        map_demo,
        script_mods: Vec::new(),
    }
}

#[test]
fn the_ui_registry_lists_every_registered_decision_kind() {
    let demo = initial_state(&setup(true)).expect("the demo state builds");
    let mut expected = listed();
    expected.sort();
    assert_eq!(registered(&demo), expected);
}

#[test]
fn research_pick_is_a_command_not_a_decision_kind() {
    // design: ResearchPick is Command::ResearchPick + EventKind::ResearchPickRequired.
    // A future rules change registering a "research" decision kind must fail here.
    for map_demo in [true, false] {
        let state = initial_state(&setup(map_demo)).expect("state builds");
        for kind in registered(&state) {
            assert!(
                !kind.contains("research"),
                "design: research pick is a command, not a decision kind; got {kind}"
            );
        }
    }
}

#[test]
fn the_core_rules_alone_register_no_kind_outside_the_list() {
    let plain = initial_state(&setup(false)).expect("the core state builds");
    let listed = listed();
    for kind in registered(&plain) {
        assert!(listed.contains(&kind), "the UI has no dialog for {kind}");
    }
}
