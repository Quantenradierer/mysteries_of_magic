//! T-801a acceptance: `install_core_runtime` wires every Core phase and battle rule and the
//! score hook, option defaults seed the game options, and re-installing after a reload plays the
//! same turns.

use std::collections::BTreeMap;
use std::path::PathBuf;

use mysteries_core::GameState;
use mysteries_modhost::{build_content, load_mods, Content, ModSource, Record};
use mysteries_persist::setup::{
    install_core_runtime, turn_pipeline,
};
use mysteries_session::pipeline::TurnPipeline;
use mysteries_session::{ControllerKind, SessionHost};
use mysteries_std::ids::SeatId;
use semver::Version;

use crate::common::read_mod_dir;

fn core() -> Content {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content");
    let source = ModSource {
        label: "data/core-content".into(),
        files: read_mod_dir(&dir),
    };
    let loaded = load_mods(vec![source], &Version::new(1, 0, 0)).expect("loads");
    build_content(&loaded).expect("builds")
}

fn fresh(content: &Content) -> GameState {
    let mut s = GameState::new_debug(7, 20, 20);
    install_core_runtime(&mut s, content).expect("the Core runtime installs");
    s
}

#[test]
fn install_registers_every_core_phase_and_battle_rule() {
    let content = core();
    let s = fresh(&content);
    let phases: Vec<&str> = s.phase_rules().names().collect();
    for name in [
        "core:turnStart",
        "core:gold",
        "core:cities",
        "core:outposts",
        "core:power",
        "core:research",
        "core:spellCasting",
        "core:upkeep",
        "core:caps",
        "core:xp",
        "core:heal",
        "core:offers",
        "core:events",
        "core:diplomacy",
        "core:history",
        "core:neutral",
    ] {
        assert!(phases.contains(&name), "phase rule {name} is registered");
    }
    let b = s.battle_rules();
    for (what, present) in [
        ("combat.act.melee", b.melee("combat.act.melee").is_some()),
        ("combat.end", b.end("combat.end").is_some()),
        (
            "combat.battlefield",
            b.field("combat.battlefield").is_some(),
        ),
        ("combat.deploy", b.deploy("combat.deploy").is_some()),
        ("combat.act.breach", b.breach("combat.act.breach").is_some()),
        ("combat.act.ranged", b.ranged("combat.act.ranged").is_some()),
        ("combat.act.cast", b.cast("combat.act.cast").is_some()),
        (
            "combat.actionCost",
            b.action_cost("combat.actionCost").is_some(),
        ),
        ("combat.resist", b.resist("combat.resist").is_some()),
        (
            "combat.turnLimit",
            b.turn_limit("combat.turnLimit").is_some(),
        ),
        ("combat.retreat", b.retreat("combat.retreat").is_some()),
        ("combat.path", b.path("combat.path").is_some()),
        (
            "combat.strategic",
            b.strategic("combat.strategic").is_some(),
        ),
    ] {
        assert!(present, "battle rule {what} is registered");
    }
    assert!(
        s.score_rule() != &Default::default(),
        "the score hook is installed"
    );
}

#[test]
fn the_core_pipeline_runs_on_the_installed_runtime() {
    let content = core();
    let s = fresh(&content);
    pipeline(&content)
        .check_rules(s.phase_rules())
        .expect("every phase of the Core pipeline has a rule");
}

fn pipeline(content: &Content) -> TurnPipeline {
    turn_pipeline(content).expect("the Core pipeline builds")
}

fn host(state: GameState, content: &Content) -> SessionHost {
    let controllers: BTreeMap<SeatId, ControllerKind> =
        [(SeatId(0), ControllerKind::Local)].into_iter().collect();
    SessionHost::sequential(state, controllers).with_pipeline(pipeline(content))
}

#[test]
fn reinstalling_on_a_deserialised_state_reproduces_the_turn_hashes() {
    let content = core();
    let original = fresh(&content);
    // A save keeps the state, not the wiring: rebuild the state from its bytes, then install again.
    let bytes = mysteries_persist::snapshot_bytes(&original);
    let mut reloaded: GameState = rmp_serde::from_slice(&bytes).expect("the state reads back");
    assert_eq!(reloaded.hash(), original.hash());
    install_core_runtime(&mut reloaded, &content).expect("reinstalls");

    let mut a = host(original, &content);
    let mut b = host(reloaded, &content);
    for turn in 0..3 {
        for h in [&mut a, &mut b] {
            h.turn_ready(SeatId(0)).expect("ready");
            assert!(h.end_of_turn_due());
            h.run_end_of_turn_through_windows().expect("the turn runs");
        }
        assert_eq!(a.state().hash(), b.state().hash(), "turn step {turn}");
        assert_eq!(a.state().meta().turn, b.state().meta().turn);
    }
}

/// T-812: every city, node and global enchantment record of the Core data carries effect
/// strings the catalogue knows, except the globals bound by record ID elsewhere; the runtime
/// installs them as the ruleset's enchantment rules.
#[test]
fn the_enchantment_catalogue_builds_from_the_core_records() {
    let content = core();
    let rules =
        mysteries_persist::setup::enchant_rules(&content).expect("no unknown effect string");
    let bound_by_id = [
        "detect-magic",
        "all-seeing",
        "evil-omens",
        "time-stop",
        "suppress-magic",
        "crusade",
        "zombie-mastery",
        "spell-ward",
        "wall-of-stone",
        // standard gives Doom Mastery no rule but diplomacy (design verification).
        "doom-mastery",
    ];
    for entry in content.entries() {
        let Record::Spell(s) = &entry.record else {
            continue;
        };
        let kind = s.category.as_str();
        if !matches!(
            kind,
            "city enchantment" | "city curse" | "node curse" | "global enchantment"
        ) || bound_by_id.iter().any(|b| s.id.ends_with(b))
        {
            continue;
        }
        let tagged = s
            .effects
            .iter()
            .any(|e| e.starts_with("city:") || e.starts_with("node:") || e.starts_with("global:"));
        assert!(tagged, "{} carries an overland rule", s.id);
        assert!(rules.contains_key(&s.id), "{} is in the catalogue", s.id);
    }
    let s = fresh(&content);
    assert_eq!(s.ruleset().enchant_rules, rules);
}

#[test]
fn install_core_runtime_installs_city_battles() {
    let content = core();
    let s = fresh(&content);
    let city = s
        .battle_rules()
        .city()
        .expect("core runtime installs city battle constants");
    assert_eq!(city.walls, "core:building/city-walls");
    assert!(city.block_size > 0);
    assert!(city.wall_defence > 0);
}

fn fresh_with_wizard(content: &Content) -> (GameState, mysteries_std::ids::WizardId) {
    let mut s = fresh(content);
    *s.ruleset_mut() = mysteries_persist::setup::ruleset_from_content(content).expect("ruleset");
    s.seats.insert(
        SeatId(0),
        mysteries_core::state::Seat {
            controller: mysteries_core::state::SeatController::LocalHuman,
        },
    );
    s.apply(&mysteries_core::Command::CreateWizard { seat: SeatId(0) })
        .expect("wizard created");
    let wiz = *s.wizards.iter().next().expect("wizard exists").0;
    (s, wiz)
}

#[test]
fn ships_are_not_disbanded_when_gold_runs_out() {
    let content = core();
    let (mut s, wiz) = fresh_with_wizard(&content);
    let (ship_id, _) = mysteries_core::tx::transact(&mut s, |tx| {
        mysteries_core::state::WizardWriter::new(tx, wiz).set_gold(0);
        let mut c = mysteries_core::state::Components::new();
        c.insert(
            mysteries_rules_core::setup::UNIT_TYPE.into(),
            mysteries_std::value::Value::Text("core:unit/warship".into()),
        );
        Ok(tx.create_unit(mysteries_core::state::Unit {
            x: 1,
            y: 1,
            c,
            owner: Some(wiz),
            moves_left: 6,
        }))
    })
    .expect("setup succeeds");

    let phase = s
        .phase_rules()
        .get(mysteries_rules_core::upkeep::UPKEEP)
        .expect("upkeep phase registered");
    let (events, _) =
        mysteries_core::tx::transact(&mut s, |tx| phase(tx)).expect("upkeep phase runs");
    assert!(
        s.units.get(&ship_id).is_some(),
        "ships must not be disbanded on gold shortfall"
    );
    assert!(
        !events
            .iter()
            .any(|(e, _)| matches!(e, mysteries_core::EventKind::UnitDisbanded { .. })),
        "no UnitDisbanded event should fire for ships"
    );
}

#[test]
fn veteran_paladins_receive_experience_level_bonuses() {
    let content = core();
    let (mut s, wiz) = fresh_with_wizard(&content);
    let (paladin, _) = mysteries_core::tx::transact(&mut s, |tx| {
        let mut c = mysteries_core::state::Components::new();
        c.insert(
            mysteries_rules_core::setup::UNIT_TYPE.into(),
            mysteries_std::value::Value::Text("core:unit/paladin".into()),
        );
        c.insert(
            mysteries_rules_core::combat::EXPERIENCE.into(),
            mysteries_std::value::Value::Int(61),
        );
        Ok(tx.create_unit(mysteries_core::state::Unit {
            x: 1,
            y: 1,
            c,
            owner: Some(wiz),
            moves_left: 4,
        }))
    })
    .expect("paladin created");

    let level = mysteries_rules_core::combat::level_of(&s, paladin)
        .expect("veteran paladin has a combat level bonus");
    assert_eq!(level.1.melee, 1, "Veteran grants +1 melee");
    assert_eq!(level.1.defence, 1, "Veteran grants +1 defence");
    let (attack, guard, _) =
        mysteries_rules_core::combat::strike_contexts((6, 5), None, 0, Vec::new(), Some(level));
    let mut rules = mysteries_rules::Rules::new();
    mysteries_rules_core::combat::define_combat_stats(&mut rules, 10)
        .expect("combat stats define");
    assert_eq!(
        rules
            .stat(mysteries_rules_core::combat::UNIT_MELEE, &attack)
            .to_int(mysteries_std::fixed::Rounding::Trunc),
        7
    );
    assert_eq!(
        rules
            .stat(mysteries_rules_core::combat::UNIT_DEFENCE, &guard)
            .to_int(mysteries_std::fixed::Rounding::Trunc),
        6
    );
}

#[test]
fn prefab_items_and_endurance_grant_stats_and_moves() {
    let content = core();
    let (mut s, wiz) = fresh_with_wizard(&content);
    let item_rules = s.ruleset().items.as_ref().expect("item rules installed");
    assert!(
        item_rules
            .prefabs
            .iter()
            .any(|p| p.record == "core:itemType/bow"
                && p.bonuses.get("unitRanged") == Some(&1)
                && p.bonuses.get("unitDefence") == Some(&2)
                && p.bonuses.get("toHit") == Some(&1)),
        "Bow prefab should carry parsed stat bonuses"
    );

    let (hero, _) = mysteries_core::tx::transact(&mut s, |tx| {
        let mut c = mysteries_core::state::Components::new();
        c.insert(
            mysteries_rules_core::setup::UNIT_TYPE.into(),
            mysteries_std::value::Value::Text("core:unit/gabriel".into()),
        );
        c.insert(
            mysteries_rules_core::combat::HERO.into(),
            mysteries_std::value::Value::Bool(true),
        );
        let hero = tx.create_unit(mysteries_core::state::Unit {
            x: 1,
            y: 1,
            c,
            owner: Some(wiz),
            moves_left: 2,
        });
        let mut bonuses = BTreeMap::new();
        bonuses.insert("unitDefence".to_string(), 2);
        tx.create_item(mysteries_core::state::Item {
            value: 650,
            record: "core:itemType/jewelry".into(),
            powers: vec![
                "core:itemPower/endurance".into(),
                "core:itemPower/lion-heart".into(),
            ],
            holder: Some(hero),
            owner: Some(wiz),
            name: Some("Test Ring".into()),
            bonuses,
            ..Default::default()
        });
        Ok(hero)
    })
    .expect("hero and item created");

    let mods = mysteries_rules_core::combat::unit_enchant_modifiers(&s, hero);
    assert!(
        mods.iter().any(|m| {
            m.stat == mysteries_rules_core::combat::UNIT_MELEE
                && m.operand.to_int(mysteries_std::fixed::Rounding::Trunc) == 3
        }),
        "lion-heart should grant +3 melee"
    );
    assert!(
        mods.iter().any(|m| {
            m.stat == mysteries_rules_core::combat::UNIT_DEFENCE
                && m.operand.to_int(mysteries_std::fixed::Rounding::Trunc) == 2
        }),
        "item bonuses should grant +2 defence"
    );
    assert!(
        mods.iter().any(|m| {
            m.stat == mysteries_rules_core::combat::RESISTANCE_VS
                && m.operand.to_int(mysteries_std::fixed::Rounding::Trunc) == 3
        }),
        "lion-heart should grant +3 resistance"
    );
    let base_moves = mysteries_core::units::record_move_points(&s, &s.units.get(&hero).unwrap().c);
    mysteries_core::tx::transact(&mut s, |tx| {
        mysteries_core::units::turn_start_skipping(tx, None)
    })
    .expect("turn start runs");
    assert_eq!(
        s.units.get(&hero).unwrap().moves_left,
        base_moves + 2,
        "endurance item power should add +2 half-points (+1 MP) to moves_left"
    );
}
