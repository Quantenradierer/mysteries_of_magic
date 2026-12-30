//! T-120: a hook bound through the manifest changes a declared field, with the API's other calls.

use mysteries_core::mods::HookArgs;
use mysteries_core::state::TargetRef;
use mysteries_core::tx::transact;
use mysteries_core::{Command, EventKind};
use mysteries_script::{LoadError, ScriptHost};
use mysteries_std::ids::WizardId;

use crate::common::{game, host, script_mod};

fn raise(state: &mut mysteries_core::GameState, hook: &str, args: &HookArgs) -> Vec<EventKind> {
    let h = state.mod_rules().host().unwrap();
    let (events, _) = transact(state, |tx| h.raise(tx, hook, args)).unwrap();
    events.into_iter().map(|(e, _)| e).collect()
}

fn field(state: &mysteries_core::GameState, id: &str, f: &str) -> i64 {
    state
        .meta()
        .accumulators
        .get(&format!("mod.{id}.f.{f}"))
        .copied()
        .unwrap_or(0)
}

#[test]
fn a_manifest_bound_hook_changes_a_stat() {
    let m = script_mod(
        "frost",
        r#""hooks": { "unit.stat": "on_stat" }, "fields": ["bonus"]"#,
        "fn on_stat() { set(\"bonus\", stat(\"attack\") * 2 + get(\"bonus\")); }",
    );
    let mut state = game(host(&[m]));
    let args = HookArgs {
        stats: vec![("attack".into(), 5)],
        ..Default::default()
    };
    let before = state.hash();
    raise(&mut state, "unit.stat", &args);
    assert_eq!(field(&state, "frost", "bonus"), 10);
    assert_ne!(state.hash(), before, "the hook changed the state");
    raise(&mut state, "unit.stat", &args);
    assert_eq!(
        field(&state, "frost", "bonus"),
        20,
        "get reads what set wrote"
    );
    // A hook nobody bound runs nothing.
    let hash = state.hash();
    raise(&mut state, "other.hook", &args);
    assert_eq!(state.hash(), hash);
}

#[test]
fn the_end_turn_moment_raises_turn_end() {
    let m = script_mod(
        "clock",
        r#""hooks": { "turn.end": "tick" }, "fields": ["seen"]"#,
        "fn tick() { set(\"seen\", stat(\"turn\")); emit(\"tick\", stat(\"turn\")); }",
    );
    let mut state = game(host(&[m]));
    let out = state.apply(&Command::EndTurn).unwrap();
    assert_eq!(field(&state, "clock", "seen"), 2);
    assert!(out.events.iter().any(|e| matches!(
        &e.kind,
        EventKind::ModEmitted { module, name, value } if module == "clock" && name == "tick" && *value == 2
    )));
}

#[test]
fn tags_rng_and_undeclared_fields() {
    let m = script_mod(
        "api",
        r#""hooks": { "h": "run" }, "fields": ["roll", "tagged"]"#,
        r#"fn run() {
            set("tagged", if has_tag("flying") { 1 } else { 0 });
            set("roll", rng(6));
        }"#,
    );
    let bad = script_mod(
        "bad",
        r#""hooks": { "h": "run" }, "fields": ["ok"]"#,
        r#"fn run() { set("nope", 1); }"#,
    );
    let mut state = game(host(&[m, bad]));
    let args = HookArgs {
        tags: vec!["flying".into()],
        ..Default::default()
    };
    raise(&mut state, "h", &args);
    assert_eq!(field(&state, "api", "tagged"), 1);
    let roll = field(&state, "api", "roll");
    assert!((1..=6).contains(&roll));
    // The mod's own stream advanced; a replay from the same state rolls the same.
    let mut again = game(host(&[script_mod(
        "api",
        r#""hooks": { "h": "run" }, "fields": ["roll", "tagged"]"#,
        r#"fn run() { set("tagged", if has_tag("flying") { 1 } else { 0 }); set("roll", rng(6)); }"#,
    )]));
    raise(&mut again, "h", &args);
    assert_eq!(field(&again, "api", "roll"), roll);
    // The failing mod is switched off with a logged event; the other mod was not affected.
    assert_eq!(state.meta().accumulators.get("mod.bad.disabled"), Some(&1));
}

#[test]
fn an_enchantment_needs_a_caster_and_a_target() {
    let src = r#"fn run() { add_enchantment("test:ward"); }"#;
    let m = script_mod("ench", r#""hooks": { "h": "run" }"#, src);
    let mut state = game(host(&[m]));
    let args = HookArgs {
        caster: Some(WizardId(1)),
        target: Some(TargetRef::World),
        ..Default::default()
    };
    raise(&mut state, "h", &args);
    assert_eq!(state.enchantments.iter().count(), 1);
    let none = HookArgs::default();
    let events = raise(&mut state, "h", &none);
    assert!(matches!(events[0], EventKind::ModDisabled { .. }));
}

#[test]
fn a_bad_mod_does_not_load() {
    let (manifest, mut files) = script_mod("x", r#""hooks": { "h": "missing" }"#, "fn run() {}");
    let r = ScriptHost::load(&[(&manifest, &files)]);
    assert!(
        matches!(r, Err(LoadError::NoFunction { .. })),
        "{:?}",
        r.err()
    );
    files.insert("scripts/main.rhai".into(), b"fn run( {".to_vec());
    let r = ScriptHost::load(&[(&manifest, &files)]);
    assert!(matches!(r, Err(LoadError::Compile { .. })));
    files.clear();
    let r = ScriptHost::load(&[(&manifest, &files)]);
    assert!(matches!(r, Err(LoadError::MissingFile { .. })));
    // A float literal does not parse: scripts are integer-only.
    files.insert("scripts/main.rhai".into(), b"fn missing() { 1.5 }".to_vec());
    assert!(matches!(
        ScriptHost::load(&[(&manifest, &files)]),
        Err(LoadError::Compile { .. })
    ));
}

#[test]
fn mods_can_query_time_of_day_per_plane() {
    let src = r#"
        fn check() {
            set("turn", turn());
            set("tod", time_of_day());
            set("arc_day", if is_day() { 1 } else { 0 });
            set("myr_day", if is_day("lunarius") { 1 } else { 0 });
            set("arc_night", if is_night(0) { 1 } else { 0 });
            set("myr_night", if is_night(1) { 1 } else { 0 });
        }
    "#;
    let m = script_mod(
        "clock",
        r#""fields": ["turn", "tod", "arc_day", "myr_day", "arc_night", "myr_night"], "hooks": { "h": "check" }"#,
        src,
    );
    let mut state = game(host(&[m]));
    // Turn 1: phase 0 -> Solarius day (0..18), Lunarius day (0..6).
    raise(&mut state, "h", &HookArgs::default());
    assert_eq!(field(&state, "clock", "turn"), 1);
    assert_eq!(field(&state, "clock", "tod"), 0);
    assert_eq!(field(&state, "clock", "arc_day"), 1);
    assert_eq!(field(&state, "clock", "myr_day"), 1);
    assert_eq!(field(&state, "clock", "arc_night"), 0);
    assert_eq!(field(&state, "clock", "myr_night"), 0);

    // Advance to turn 7: phase 6 -> Solarius still day, Lunarius now night.
    for _ in 0..6 {
        state.apply(&mysteries_core::Command::EndTurn).unwrap();
    }
    raise(&mut state, "h", &HookArgs::default());
    assert_eq!(field(&state, "clock", "turn"), 7);
    assert_eq!(field(&state, "clock", "tod"), 6);
    assert_eq!(field(&state, "clock", "arc_day"), 1);
    assert_eq!(field(&state, "clock", "myr_day"), 0);
    assert_eq!(field(&state, "clock", "arc_night"), 0);
    assert_eq!(field(&state, "clock", "myr_night"), 1);

    // Advance to turn 19: phase 18 -> Solarius now night, Lunarius still night.
    for _ in 0..12 {
        state.apply(&mysteries_core::Command::EndTurn).unwrap();
    }
    raise(&mut state, "h", &HookArgs::default());
    assert_eq!(field(&state, "clock", "turn"), 19);
    assert_eq!(field(&state, "clock", "tod"), 18);
    assert_eq!(field(&state, "clock", "arc_day"), 0);
    assert_eq!(field(&state, "clock", "myr_day"), 0);
    assert_eq!(field(&state, "clock", "arc_night"), 1);
    assert_eq!(field(&state, "clock", "myr_night"), 1);
}

#[test]
fn day_night_influence_mod_loads_and_has_no_dwarf_night_penalty() {
    let manifest_raw = include_str!("../../../mods/samples/day-night-influence/mod.json");
    let script_raw =
        include_str!("../../../mods/samples/day-night-influence/scripts/day_night.rhai");
    let manifest = mysteries_modhost::parse_manifest(manifest_raw.as_bytes()).unwrap();
    let mut files = std::collections::BTreeMap::new();
    files.insert("scripts/day_night.rhai".to_string(), script_raw.as_bytes().to_vec());
    let host = ScriptHost::load(&[(&manifest, &files)]).unwrap();
    let mut state = game(host);

    // Turn 1: both planes in day -> astral_bloom = 2 on Lunarius day.
    raise(&mut state, "turn.end", &HookArgs::default());
    assert_eq!(field(&state, "day-night-influence", "astral_bloom"), 2);

    // Advance 6 turns to Turn 7: Lunarius is now night.
    for _ in 0..6 {
        state.apply(&mysteries_core::Command::EndTurn).unwrap();
    }
    assert_eq!(field(&state, "day-night-influence", "astral_bloom"), 0);
    assert_eq!(field(&state, "day-night-influence", "night_surge"), 1);

    // AI score for neutral/Dwarves (affinity 0) on Lunarius at night has 0 penalty.
    let loaded = ScriptHost::load(&[(&manifest, &files)]).unwrap();
    assert_eq!(loaded.ai_score(&state, "day_night.score", &[1, 0]), 0);
    assert_eq!(loaded.ai_score(&state, "day_night.score", &[1, 2]), 10);

    // Check race_bonus, unit_favor, and spell_favor commands on Lunarius night (Turn 7).
    state
        .apply(&mysteries_core::Command::Mod {
            module: "day-night-influence".into(),
            name: "race_bonus".into(),
            args: vec![1, 1], // Lunarius night, Dwarves -> +1 (no weakness)
        })
        .unwrap();
    assert_eq!(field(&state, "day-night-influence", "last_favor"), 1);

    state
        .apply(&mysteries_core::Command::Mod {
            module: "day-night-influence".into(),
            name: "spell_favor".into(),
            args: vec![1, 2], // Lunarius night, Shadow/Death spell -> +2
        })
        .unwrap();
    assert_eq!(field(&state, "day-night-influence", "last_favor"), 2);

    // Mechanical rule wraps: eval_rule for combatBonus and cityPower.
    use mysteries_core::mods::ModHost;
    // Lunarius night (Turn 7): Dwarves (race=1) get +1 combat & +1 cityPower (no weakness!).
    assert_eq!(
        loaded.eval_rule(&state, "day_night.combatBonus", 0, &[1, 0, 1]),
        1
    );
    assert_eq!(
        loaded.eval_rule(&state, "day_night.cityPower", 0, &[1, 1]),
        1
    );
    // Solarius day (Turn 7): Life creature (realm=1) gets +1 combat; Death (realm=2) gets 0.
    assert_eq!(
        loaded.eval_rule(&state, "day_night.combatBonus", 0, &[0, 1, 0]),
        1
    );
    assert_eq!(
        loaded.eval_rule(&state, "day_night.combatBonus", 0, &[0, 2, 0]),
        0
    );
}
