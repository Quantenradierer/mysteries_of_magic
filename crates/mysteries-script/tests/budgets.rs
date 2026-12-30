//! T-120b: per-call and per-turn operation budgets, and the same disabling on every run.

use mysteries_core::{Command, EventKind, GameState, Reject};

use crate::common::{game, host, script_mod};

fn cmd(name: &str, args: &[i64]) -> Command {
    Command::Mod {
        module: "m".into(),
        name: name.into(),
        args: args.to_vec(),
    }
}

fn runaway() -> (mysteries_modhost::Manifest, crate::common::Files) {
    script_mod(
        "m",
        r#""commands": { "spin": "spin", "work": "work" }, "fields": ["n"]"#,
        r#"
        fn spin(args) { set("n", 99); loop { } }
        fn work(args) { let i = 0; while i < args[0] { i += 1; } set("n", get("n") + 1); }
        "#,
    )
}

fn disabled(state: &GameState) -> bool {
    state.meta().accumulators.get("mod.m.disabled") == Some(&1)
}

#[test]
fn a_runaway_script_disables_the_mod_and_drops_its_writes() {
    let mut state = game(host(&[runaway()]));
    let out = state.apply(&cmd("spin", &[])).unwrap();
    assert!(disabled(&state));
    assert!(out.events.iter().any(|e| matches!(
        &e.kind,
        EventKind::ModDisabled { module, fault } if module == "m" && *fault == mysteries_core::script::ScriptFault::Limit
    )));
    assert!(
        !state.meta().accumulators.contains_key("mod.m.f.n"),
        "its writes were dropped"
    );
    // The mod no longer answers.
    let r = state.apply(&cmd("work", &[1])).unwrap_err();
    assert!(matches!(r, Reject::UnknownModCommand { .. }));
}

/// The log's hashes and the index of the command that disabled the mod.
fn run() -> (Vec<u64>, Option<usize>) {
    let mut state = game(host(&[runaway()]));
    let log = [
        cmd("work", &[10]),
        cmd("work", &[20]),
        cmd("spin", &[]),
        cmd("work", &[1]),
        Command::EndTurn,
    ];
    let mut hashes = Vec::new();
    let mut at = None;
    for (i, c) in log.iter().enumerate() {
        match state.apply(c) {
            Ok(_) => hashes.push(state.hash()),
            Err(_) => hashes.push(state.hash()),
        }
        if at.is_none() && disabled(&state) {
            at = Some(i);
        }
    }
    (hashes, at)
}

#[test]
fn the_same_command_disables_it_every_time() {
    let (a, at) = run();
    let (b, _) = run();
    assert_eq!(a, b, "identical hashes on every run");
    assert_eq!(at, Some(2));
}

#[test]
fn the_per_turn_budget_is_shared_between_calls_and_resets_each_turn() {
    let m = script_mod(
        "m",
        r#""commands": { "work": "work" }, "fields": ["n"], "budget": { "perCall": 1000, "perTurn": 1500 }"#,
        "fn work(args) { let i = 0; while i < args[0] { i += 1; } set(\"n\", get(\"n\") + 1); }",
    );
    let mut state = game(host(&[m]));
    state.apply(&cmd("work", &[60])).unwrap();
    let used = state.meta().accumulators["mod.m.ops"];
    assert!(used > 100 && used < 500, "{used}");
    // The calls of one turn add up until the turn budget is gone: no single call overran 1000.
    let mut calls = 1;
    while !disabled(&state) {
        state.apply(&cmd("work", &[60])).unwrap();
        calls += 1;
        assert!(calls < 20, "the per-turn budget must stop the mod");
    }
    assert!(calls >= 3, "three calls fit in one turn: {calls}");
    assert_eq!(state.meta().accumulators["mod.m.opsTurn"], 1);
    // Disabling is for the game: the next turn the mod stays off.
    state.apply(&Command::EndTurn).unwrap();
    assert!(state.apply(&cmd("work", &[1])).is_err());
}

#[test]
fn a_new_turn_starts_the_count_again() {
    let m = script_mod(
        "m",
        r#""commands": { "work": "work" }, "budget": { "perTurn": 1000 }"#,
        "fn work(args) { let i = 0; while i < args[0] { i += 1; } }",
    );
    let mut state = game(host(&[m]));
    for turn in 0..5 {
        for _ in 0..2 {
            state.apply(&cmd("work", &[60])).unwrap();
        }
        assert!(!disabled(&state), "turn {turn}");
        state.apply(&Command::EndTurn).unwrap();
    }
}

#[test]
fn the_per_call_budget_comes_from_the_manifest_and_cannot_exceed_the_engine_limit() {
    let m = script_mod(
        "m",
        r#""commands": { "work": "work" }, "budget": { "perCall": 200 }"#,
        "fn work(args) { let i = 0; while i < args[0] { i += 1; } }",
    );
    let mut state = game(host(&[m]));
    state.apply(&cmd("work", &[5])).unwrap();
    assert!(!disabled(&state));
    state.apply(&cmd("work", &[500])).unwrap();
    assert!(disabled(&state));
    // Asking for more than the engine allows is clamped to the engine limit.
    let m = script_mod(
        "m",
        r#""commands": { "work": "work" }, "budget": { "perCall": 4000000000, "perTurn": 4000000000 }"#,
        "fn work(args) { let i = 0; while i < args[0] { i += 1; } }",
    );
    let mut state = game(host(&[m]));
    state.apply(&cmd("work", &[100_000])).unwrap();
    assert!(disabled(&state));
}

#[test]
fn disabling_is_saved_with_the_state() {
    let mut state = game(host(&[runaway()]));
    state.apply(&cmd("spin", &[])).unwrap();
    // The flag is an accumulator, so a copy of the state (a load) is still off.
    let copy = state.clone();
    assert!(disabled(&copy));
}
