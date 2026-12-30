//! T-120a: `around` and `replace` of named rule functions.

use mysteries_core::tx::transact;
use mysteries_core::EventKind;

use crate::common::script_mod;
use mysteries_script::ScriptHost;

const RULE: &str = "core:combat.rangePenalty";

fn range_penalty(args: &[i64]) -> i64 {
    // The native rule: one point of penalty per two squares.
    args[0] / 2
}

fn host_with(mods: &[(mysteries_modhost::Manifest, crate::common::Files)]) -> ScriptHost {
    let refs: Vec<_> = mods.iter().map(|(m, f)| (m, f)).collect();
    let mut host = ScriptHost::load(&refs).unwrap();
    assert!(host.register_rule(RULE, range_penalty));
    host
}

#[test]
fn the_native_rule_runs_with_no_mods() {
    let host = host_with(&[]);
    let mut state = mysteries_core::GameState::new(1, 60, 40);
    let ((v, e), _) = transact(&mut state, |tx| host.call_rule(tx, RULE, &[10])).unwrap();
    assert_eq!((v, e.len()), (5, 0));
}

#[test]
fn a_script_replace_changes_the_result() {
    let m = script_mod(
        "flat",
        &format!(r#""replace": {{ "{RULE}": "flat" }}"#),
        "fn flat(args) { args[0] * 3 }",
    );
    let host = host_with(&[m]);
    let mut state = mysteries_core::GameState::new(1, 60, 40);
    let ((v, _), _) = transact(&mut state, |tx| host.call_rule(tx, RULE, &[10])).unwrap();
    assert_eq!(v, 30);
}

#[test]
fn a_script_around_sees_the_result_so_far_and_the_arguments() {
    let m = script_mod(
        "plus",
        &format!(r#""around": {{ "{RULE}": "plus" }}"#),
        "fn plus(base, args) { base + args[0] + 1 }",
    );
    let host = host_with(&[m]);
    let mut state = mysteries_core::GameState::new(1, 60, 40);
    let ((v, _), _) = transact(&mut state, |tx| host.call_rule(tx, RULE, &[10])).unwrap();
    assert_eq!(v, 5 + 10 + 1);
}

#[test]
fn wraps_run_in_load_order() {
    let a = script_mod(
        "a-mod",
        &format!(r#""replace": {{ "{RULE}": "f" }}"#),
        "fn f(args) { 100 }",
    );
    let b = script_mod(
        "b-mod",
        &format!(r#""around": {{ "{RULE}": "g" }}"#),
        "fn g(base, args) { base * 2 }",
    );
    let host = host_with(&[a, b]);
    let mut state = mysteries_core::GameState::new(1, 60, 40);
    let ((v, _), _) = transact(&mut state, |tx| host.call_rule(tx, RULE, &[10])).unwrap();
    assert_eq!(v, 200);
}

#[test]
fn a_wrap_that_returns_no_integer_is_switched_off() {
    let m = script_mod(
        "odd",
        &format!(r#""replace": {{ "{RULE}": "f" }}"#),
        "fn f(args) { \"x\" }",
    );
    let host = host_with(&[m]);
    let mut state = mysteries_core::GameState::new(1, 60, 40);
    let ((v, e), _) = transact(&mut state, |tx| host.call_rule(tx, RULE, &[10])).unwrap();
    assert_eq!(v, 5, "the native result stands");
    assert!(matches!(e[0].0, EventKind::ModDisabled { .. }));
    let ((v, e), _) = transact(&mut state, |tx| host.call_rule(tx, RULE, &[10])).unwrap();
    assert_eq!((v, e.len()), (5, 0), "a disabled mod no longer runs");
}

#[test]
fn an_unregistered_rule_is_refused() {
    let host = host_with(&[]);
    let mut state = mysteries_core::GameState::new(1, 60, 40);
    assert!(transact(&mut state, |tx| host.call_rule(tx, "nope", &[])).is_err());
}
