//! T-120a1: `Command::Mod` reaches its script; an AI scoring hook is called.

use mysteries_core::state::MetaWriter;
use mysteries_core::tx::transact;
use mysteries_core::{Command, EventKind, Reject};

use crate::common::{game, host, script_mod};

fn mod_cmd(module: &str, name: &str, args: &[i64]) -> Command {
    Command::Mod {
        module: module.into(),
        name: name.into(),
        args: args.to_vec(),
    }
}

fn quest() -> (mysteries_modhost::Manifest, crate::common::Files) {
    script_mod(
        "quests",
        r#""commands": { "pledge": "pledge" }, "fields": ["pledged"], "ai": { "ai.cityScore": "score" }"#,
        r#"
        fn pledge(args) {
            set("pledged", get("pledged") + args[0] + seat());
            emit("pledged", get("pledged"));
        }
        fn score(args) { args[0] * 10 + get("pledged") }
        "#,
    )
}

#[test]
fn a_mod_command_reaches_its_script() {
    let mut state = game(host(&[quest()]));
    let out = state.apply(&mod_cmd("quests", "pledge", &[5])).unwrap();
    assert_eq!(state.meta().accumulators["mod.quests.f.pledged"], 5);
    assert!(out.events.iter().any(|e| matches!(
        &e.kind, EventKind::ModEmitted { name, value, .. } if name == "pledged" && *value == 5
    )));
    state.apply(&mod_cmd("quests", "pledge", &[3])).unwrap();
    assert_eq!(state.meta().accumulators["mod.quests.f.pledged"], 8);
}

#[test]
fn an_unknown_mod_command_is_refused_and_changes_nothing() {
    let mut state = game(host(&[quest()]));
    let hash = state.hash();
    for (m, n) in [("quests", "nope"), ("nobody", "pledge")] {
        let r = state.apply(&mod_cmd(m, n, &[])).unwrap_err();
        assert!(matches!(r, Reject::UnknownModCommand { .. }));
    }
    assert_eq!(state.hash(), hash);
    // With no host installed every mod command is refused.
    let mut bare = mysteries_core::GameState::new(7, 60, 40);
    assert!(bare.apply(&mod_cmd("quests", "pledge", &[])).is_err());
}

#[test]
fn a_script_error_rejects_the_command_and_rolls_back() {
    let m = script_mod(
        "buggy",
        r#""commands": { "go": "run" }, "fields": ["x"]"#,
        "fn run(args) { set(\"x\", 1); set(\"undeclared\", 2); }",
    );
    let mut state = game(host(&[m]));
    let hash = state.hash();
    let r = state.apply(&mod_cmd("buggy", "go", &[])).unwrap_err();
    assert!(matches!(r, Reject::Script(_)));
    assert_eq!(state.hash(), hash);
}

#[test]
fn an_ai_scoring_hook_is_called() {
    let h = host(&[quest()]);
    let mut state = mysteries_core::GameState::new(7, 60, 40);
    assert_eq!(h.ai_score(&state, "ai.cityScore", &[4]), 40);
    assert_eq!(h.ai_score(&state, "ai.unbound", &[4]), 0);
    // The score reads declared fields of the state the AI plans on.
    let mut acc = state.meta().accumulators.clone();
    acc.insert("mod.quests.f.pledged".into(), 7);
    transact(&mut state, |tx| {
        MetaWriter::new(tx, ()).set_accumulators(acc);
        Ok(())
    })
    .unwrap();
    assert_eq!(h.ai_score(&state, "ai.cityScore", &[4]), 47);
}

#[test]
fn an_ai_hook_that_fails_counts_as_zero_and_writes_nothing() {
    let m = script_mod(
        "badai",
        r#""ai": { "s": "s" }, "fields": ["x"]"#,
        "fn s(args) { set(\"x\", 9); loop { } }",
    );
    let h = host(&[m]);
    let state = mysteries_core::GameState::new(7, 60, 40);
    let hash = state.hash();
    assert_eq!(h.ai_score(&state, "s", &[]), 0);
    assert_eq!(state.hash(), hash);
}
