//! Melee rolls (T-037; CMB-07, CMB-08, CMB-22; design, design). Commands go through
//! `apply_envelope`, so each check is a real command. The dice are checked against the battle's
//! own combat stream, replayed here with the same seed.
use crate::common::{act, profile, run, set, spawn, step_in, t};

use mysteries_combat::{figure_strike, wound, Act};
use mysteries_core::battle::{AMMO_KEY, COMBAT_STREAM, MANA_KEY, RANGED_KEY, SHOT_MANA_KEY};
use mysteries_core::debug::DebugOp;
use mysteries_core::ruleset::{Ruleset, UnitProfile};
use mysteries_core::state::{Enchantment, SeatController, TargetRef, UnitWriter};
use mysteries_core::tx::transact;
use mysteries_core::units::WALKING;
use mysteries_core::{Command, EventKind, GameState, Reject};
use mysteries_map::path::CostTable;
use mysteries_map::MapState;
use mysteries_rules_core::abilities::{
    BREATH_ID, DEATH_GAZE_ID, DEATH_IMMUNITY_ID, DOOM_GAZE_ID, FIRST_STRIKE_ID, LIFE_STEAL_ID,
    LIGHTNING_BREATH_ID, NEGATE_FIRST_STRIKE_ID, POISON_ID, STONING_GAZE_ID, STONING_IMMUNITY_ID,
    THROWN_ID,
};
use mysteries_rules_core::setup::UNIT_TYPE;
use mysteries_std::hash::stream_seed;
use mysteries_std::ids::{BattleId, SeatId, UnitId, WizardId};
use mysteries_std::rng::Rng;
use mysteries_std::value::Value;

const PLAIN: u8 = 0;

/// Plains cost one full point; a unit has enough points to walk its side of the field.
fn ruleset() -> Ruleset {
    let mut costs = CostTable::default();
    costs.set(WALKING, PLAIN, 2);
    Ruleset {
        move_costs: costs,
        max_stack: 9,
        vision_radius: 2,
        move_points: 60,
        battle_width: 21,
        battle_height: 22,
        combat_base_chance: 30,
        combat_min_chance: 10,
        ..Default::default()
    }
}

/// Two seats with a wizard each, the core rules installed, on a 60 × 40 map.
fn game() -> GameState {
    let mut s = GameState::new_debug(7, 60, 40);
    s.map = MapState::with_seats(s.map.planes.clone(), 2).unwrap();
    *s.ruleset_mut() = ruleset();
    mysteries_rules_core::install(&mut s);
    for seat in 0..2u32 {
        run(
            &mut s,
            seat,
            Command::SetSeat {
                seat: SeatId(seat),
                controller: SeatController::LocalHuman,
            },
        )
        .unwrap();
        run(&mut s, seat, Command::CreateWizard { seat: SeatId(seat) }).unwrap();
    }
    s
}

/// Sets a combat profile on a unit: figures, hit points, melee and defence.
/// Seat 1 defends a unit at (5, 5) and seat 0 attacks it from (3, 5), with the given profiles
/// (figures, hit points, melee, defence). A battle copies profiles when it starts, so they are set
/// first. The defender acts first, so the battle starts with the defender's phase. Returns the
/// attacker, the defender and the battle.
fn duel(
    s: &mut GameState,
    attacker: (i64, i64, i64, i64),
    defender: (i64, i64, i64, i64),
) -> (u32, u32, BattleId) {
    let a = spawn(s, 0, 3, 5);
    let d = spawn(s, 1, 5, 5);
    profile(s, a, attacker.0, attacker.1, attacker.2, attacker.3);
    profile(s, d, defender.0, defender.1, defender.2, defender.3);
    let out = run(
        s,
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(3, 5), t(4, 5), t(5, 5)],
        },
    )
    .unwrap();
    let battle = out
        .events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::BattleStarted { battle, .. } => Some(BattleId(battle)),
            _ => None,
        })
        .expect("an attack starts a battle");
    (a, d, battle)
}

/// Ends the defender's phase, so the attacker is the side that acts. The attacker walks up the
/// field to the cell in front of the defender's front slot, (8, 1), so it is adjacent to (8, 0).
fn close_in(s: &mut GameState, battle: BattleId, d: u32, a: u32) {
    act(s, 1, battle, Act::Done { unit: d }).unwrap();
    let path = step_in(s, battle, a, d);
    act(s, 0, battle, Act::Move { unit: a, path }).unwrap();
}

/// The combat stream of `battle`, replayed as the rule draws from it.
fn replay(s: &GameState, battle: BattleId) -> Rng {
    let seed = stream_seed(s.meta().seed, COMBAT_STREAM, u64::from(battle.0));
    Rng::from_seed(seed)
}

#[test]
fn melee_needs_an_enemy_next_to_the_attacker() {
    let mut s = game();
    let (a, d, battle) = duel(&mut s, (6, 2, 3, 0), (6, 2, 0, 2));
    act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
    assert_eq!(
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }),
        Err(Reject::NotAdjacent(d)),
        "the stacks are deployed apart"
    );
}

#[test]
fn melee_on_your_own_unit_is_refused() {
    let mut s = game();
    let (_, d, battle) = duel(&mut s, (6, 2, 3, 0), (6, 2, 0, 2));
    assert_eq!(
        act(&mut s, 1, battle, Act::Melee { unit: d, target: d }),
        Err(Reject::NotAnEnemy(d))
    );
}

#[test]
fn a_melee_rolls_each_figure_on_the_battle_stream_and_wounds_the_front_figure() {
    let mut s = game();
    let (a, d, battle) = duel(&mut s, (6, 2, 3, 0), (6, 2, 0, 2));
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();

    // Six attacking figures, each rolling 3 to-hit and then the front figure's 2 to-block.
    let mut rng = replay(&s, battle);
    let damage: u32 = (0..6)
        .map(|_| figure_strike(3, 2, 30, 30, || rng.die(10)).damage())
        .sum();
    let b = s.battles.get(&battle).unwrap();
    let pool = u32::from(b.combatants[&UnitId(d)].figures) * 2
        + u32::from(b.combatants[&UnitId(d)].wounds);
    assert_eq!(pool, 12 - damage.min(12));
    assert_eq!(
        b.combatants[&UnitId(a)].figures,
        6,
        "defence 0 and no counter lands on the attacker"
    );
}

#[test]
fn a_unit_fights_once_per_phase() {
    let mut s = game();
    let (a, d, battle) = duel(&mut s, (6, 2, 3, 0), (6, 2, 0, 2));
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    assert_eq!(
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }),
        Err(Reject::AlreadyStruck(a))
    );
}

#[test]
fn a_stack_that_loses_its_last_figure_ends_the_battle() {
    let mut s = game();
    let (a, d, battle) = duel(&mut s, (6, 2, 9, 0), (1, 1, 0, 0));
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    // T-038: the defending side has no living unit, so the battle ends (CMB-03) and the attacker
    // is free again instead of waiting on a side that cannot act.
    assert!(s.battles.get(&battle).is_none(), "the battle has ended");
    assert!(!mysteries_core::battle::engaged(&s, UnitId(a)));
    assert!(
        s.units.get(&UnitId(d)).is_none(),
        "the fallen unit is removed"
    );
}

#[test]
fn a_fallen_hero_is_removed_for_good() {
    // HER-06: a dead hero is gone unless resurrected; the hero count drops and its ID stays gone.
    let mut s = game();
    let (a, d, battle) = duel(&mut s, (6, 2, 9, 0), (1, 1, 0, 0));
    s.units
        .get_mut(&UnitId(d))
        .expect("the defender exists")
        .c
        .insert(
            mysteries_rules_core::combat::HERO.to_string(),
            Value::Bool(true),
        );
    let owner = s
        .units
        .get(&UnitId(d))
        .and_then(|u| u.owner)
        .expect("the defender has a wizard");
    assert_eq!(mysteries_rules_core::heroes::held_heroes(&s, owner), 1);
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    assert!(
        s.units.get(&UnitId(d)).is_none(),
        "the dead hero is removed"
    );
    assert_eq!(mysteries_rules_core::heroes::held_heroes(&s, owner), 0);
}

/// A duel whose defender is a hero holding one item (200 value); returns the winner's wizard, the
/// hero's wizard and the game, after the attacker has killed the hero. `tags` are the hero's
/// death tags (what killed it).
fn hero_duel(tags: Option<&str>) -> (GameState, WizardId, WizardId) {
    use mysteries_core::items::ItemRules;
    use mysteries_core::state::Item;
    let mut s = game();
    s.ruleset_mut().items = Some(ItemRules {
        vault_cap: 4,
        anvil_pct: 50,
        ..Default::default()
    });
    let (a, d, battle) = duel(&mut s, (6, 2, 9, 0), (1, 1, 0, 0));
    let winner = s.units.get(&UnitId(a)).and_then(|u| u.owner).unwrap();
    let loser = s.units.get(&UnitId(d)).and_then(|u| u.owner).unwrap();
    transact(&mut s, |tx| {
        let mut writer = UnitWriter::new(tx, UnitId(d));
        writer.set_component(
            mysteries_rules_core::combat::HERO.to_string(),
            Value::Bool(true),
        );
        if let Some(tag) = tags {
            writer.set_component(
                mysteries_rules_core::heroes::DEATH_TAGS.to_string(),
                Value::List(vec![Value::Text(tag.into())]),
            );
        }
        tx.create_item(Item {
            value: 200,
            record: "test:itemType/sword".into(),
            powers: vec![],
            holder: Some(UnitId(d)),
            paid: 200,
            owner: Some(loser),
            ..Default::default()
        });
        Ok(())
    })
    .unwrap();
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    (s, winner, loser)
}

#[test]
fn at_her_07_a_dead_heros_items_go_to_the_winner() {
    let (s, winner, loser) = hero_duel(None);
    let items: Vec<_> = s.items.iter().collect();
    assert_eq!(items.len(), 1, "the item survives its hero");
    assert_eq!(items[0].1.owner, Some(winner), "and changes hands");
    assert_eq!(items[0].1.holder, None, "into the winner's vault");
    assert_eq!(items[0].1.value, 200);
    assert_ne!(winner, loser);
}

#[test]
fn at_her_07_a_hero_killed_by_a_destroying_effect_leaves_no_items() {
    let (s, _, _) = hero_duel(Some("destroys-items"));
    assert!(s.items.is_empty(), "the items are destroyed with the hero");
    // Another effect's tag does not destroy them.
    let (s, winner, _) = hero_duel(Some("core:effect/fireball"));
    assert_eq!(s.items.len(), 1);
    assert_eq!(s.items.iter().next().unwrap().1.owner, Some(winner));
}

#[test]
fn the_same_log_gives_the_same_state_bytes() {
    let play = || {
        let mut s = game();
        let (a, d, battle) = duel(&mut s, (6, 2, 3, 0), (6, 2, 0, 2));
        close_in(&mut s, battle, d, a);
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        s.canonical_bytes()
    };
    assert_eq!(play(), play());
}

#[test]
fn the_hit_chance_stat_starts_from_the_ruleset_base_and_the_floor_clamps_it() {
    use mysteries_rules::{Modifier, Op, Phase, Rules, SourceRank, StatCtx};
    use mysteries_rules_core::combat::{define_combat_stats, CHANCE_BASE, TO_HIT};
    use mysteries_std::fixed::{Fx, Rounding};

    let mut rules = Rules::new();
    define_combat_stats(&mut rules, 10).expect("combat stats define once");
    let chance = |base: i64| {
        let mut ctx = StatCtx::default();
        ctx.modifiers.push(Modifier {
            phase: Phase::Flat,
            priority: 0,
            source: SourceRank(0),
            content: CHANCE_BASE,
            entity: None,
            stat: TO_HIT,
            op: Op::Add,
            operand: Fx::from_int(base),
            round: None,
            group: None,
        });
        rules.stat(TO_HIT, &ctx).to_int(Rounding::Trunc)
    };
    assert_eq!(chance(30), 30);
    assert_eq!(chance(5), 10, "never below the floor (CMB-22)");
    assert_eq!(chance(200), 100);
}

/// Unit records for AT-UNT-06 (combat form): one with First Strike, one with Negate First Strike.
const KNIGHT: &str = "test:unit/knight";
const WARD: &str = "test:unit/ward";
const GAZER: &str = "test:unit/gazer";
const DEATH_GAZER: &str = "test:unit/death-gazer";
const STONING_GAZER: &str = "test:unit/stoning-gazer";
/// A unit with resistance 20: after a gaze's −10 it is 10, which no roll exceeds (T-203).
const TOUGH: &str = "test:unit/tough";
const THROWER: &str = "test:unit/thrower";
/// Fire Breath and Lightning Breath records, each with n = 1 (CMB-10, T-270c).
const BREATHER: &str = "test:unit/breather";
const LIGHTNER: &str = "test:unit/lightner";
/// Targets with a Death Immunity or a Stoning Immunity record (T-270b). Resistance 0, so a gaze
/// would kill them on every roll.
const IMMUNE_DEATH: &str = "test:unit/death-immune";
const IMMUNE_STONE: &str = "test:unit/stoning-immune";

/// The core game, with the unit records' types read from the unit's type component and two
/// records that carry abilities.
fn abilities_game() -> GameState {
    let mut s = game();
    let r = s.ruleset_mut();
    r.unit_type_key = UNIT_TYPE.into();
    for record in [KNIGHT, WARD, GAZER, DEATH_GAZER, STONING_GAZER] {
        r.unit_profiles.insert(
            record.into(),
            UnitProfile {
                figures: 1,
                hits: 1,
                melee: 1,
                defence: 1,
                ..Default::default()
            },
        );
    }
    r.unit_abilities
        .insert(KNIGHT.into(), vec![FIRST_STRIKE_ID.into()]);
    r.unit_abilities
        .insert(WARD.into(), vec![NEGATE_FIRST_STRIKE_ID.into()]);
    r.unit_abilities
        .insert(GAZER.into(), vec![DOOM_GAZE_ID.into()]);
    r.unit_abilities
        .insert(DEATH_GAZER.into(), vec![DEATH_GAZE_ID.into()]);
    r.unit_abilities
        .insert(STONING_GAZER.into(), vec![STONING_GAZE_ID.into()]);
    for record in [DEATH_GAZER, STONING_GAZER] {
        // The gaze's −n (CMB-10, T-203): n = 10 takes the resistance of 0 below every roll.
        r.unit_ability_values
            .entry(record.into())
            .or_default()
            .insert(
                if record == DEATH_GAZER {
                    DEATH_GAZE_ID
                } else {
                    STONING_GAZE_ID
                }
                .into(),
                10,
            );
    }
    for record in [IMMUNE_DEATH, IMMUNE_STONE] {
        r.unit_profiles.insert(
            record.into(),
            UnitProfile {
                figures: 1,
                hits: 1,
                defence: 1,
                ..Default::default()
            },
        );
    }
    r.unit_abilities
        .insert(IMMUNE_DEATH.into(), vec![DEATH_IMMUNITY_ID.into()]);
    r.unit_abilities
        .insert(IMMUNE_STONE.into(), vec![STONING_IMMUNITY_ID.into()]);
    r.unit_profiles.insert(
        TOUGH.into(),
        UnitProfile {
            figures: 1,
            hits: 1,
            resistance: 20,
            ..Default::default()
        },
    );
    // The gaze's n comes from the record (CMB-10, design): 4 hits, enough to fell the defender.
    r.unit_ability_values
        .entry(GAZER.into())
        .or_default()
        .insert(DOOM_GAZE_ID.into(), 4);
    s
}

fn set_type(s: &mut GameState, unit: u32, record: &str) {
    run(
        s,
        0,
        Command::Debug {
            op: DebugOp::SetUnitType {
                unit,
                record: record.into(),
            },
        },
    )
    .unwrap();
}

/// The figures each side keeps after one melee strike, replayed on the battle's stream. Each is
/// (figures, hit points, melee, defence). Without `first`, both sides roll their pre-strike
/// counts; with it, the defender's survivors of the attacker's strike roll (CMB-08, design).
fn strike_outcome(
    rng: &mut Rng,
    att: (u8, u8, u8, u8),
    def: (u8, u8, u8, u8),
    first: bool,
) -> (u8, u8) {
    let (mut af, mut aw) = (att.0, 0u8);
    let (mut df, mut dw) = (def.0, 0u8);
    let mut onto_target = 0u32;
    {
        let mut die = || rng.die(10);
        for _ in 0..att.0 {
            onto_target += figure_strike(att.2, def.3, 30, 30, &mut die).damage();
        }
    }
    if first {
        wound(&mut df, &mut dw, def.1, onto_target);
    }
    let mut onto_attacker = 0u32;
    {
        let mut die = || rng.die(10);
        for _ in 0..df {
            onto_attacker += figure_strike(def.2, att.3, 30, 30, &mut die).damage();
        }
    }
    wound(&mut af, &mut aw, att.1, onto_attacker);
    if !first {
        wound(&mut df, &mut dw, def.1, onto_target);
    }
    (af, df)
}

/// Both sides' figures after the melee, as the battle records them. A side that fell has left.
fn figures_after(s: &GameState, battle: BattleId, a: u32, d: u32) -> (u8, u8) {
    let b = s.battles.get(&battle).unwrap();
    let figures = |u: u32| b.combatants.get(&UnitId(u)).map_or(0, |c| c.figures);
    (figures(a), figures(d))
}

#[test]
fn first_strike_from_a_unit_record_lets_the_defender_strike_back_with_its_survivors() {
    let mut s = abilities_game();
    let (a, d, battle) = duel(&mut s, (6, 2, 3, 0), (8, 1, 3, 0));
    set_type(&mut s, a, KNIGHT);
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    let mut rng = replay(&s, battle);
    let expected = strike_outcome(&mut rng, (6, 2, 3, 0), (8, 1, 3, 0), true);
    assert_eq!(figures_after(&s, battle, a, d), expected);
}

/// AT-CMB-11 (mechanic form, CMB-10): a Doom Gaze step resolves before melee. The gaze kills a
/// one-figure defender, so no melee follows: the gazer's figures are untouched (no counter-attack).
#[test]
fn doom_gaze_resolves_before_melee_and_a_fallen_target_takes_no_melee() {
    let mut s = abilities_game();
    let (a, d, battle) = duel(&mut s, (6, 2, 3, 0), (1, 1, 3, 0));
    set_type(&mut s, a, GAZER);
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    // The defending side has no living unit, so the battle ends as in the melee case (CMB-03).
    assert!(s.battles.get(&battle).is_none(), "the battle has ended");
    assert!(
        s.units.get(&UnitId(d)).is_none(),
        "the fallen unit is removed"
    );
}

/// CMB-10 (T-270): a Thrown step before melee throws the record value `n` from each attacker figure
/// at the defender, with no counter-attack. The attacker has no melee, so only the throw can kill. With n = 10 and every roll a hit, the two one-hit
/// defenders fall before melee, so no melee follows.
#[test]
fn thrown_resolves_before_melee_from_the_record_value_with_no_counter_attack() {
    let mut s = abilities_game();
    // Every roll hits (base chance 100) and the defender has no defence, so no block is rolled.
    s.ruleset_mut().combat_base_chance = 100;
    s.ruleset_mut()
        .unit_abilities
        .insert(THROWER.into(), vec![THROWN_ID.into()]);
    s.ruleset_mut().unit_profiles.insert(
        THROWER.into(),
        UnitProfile {
            figures: 1,
            hits: 1,
            melee: 1,
            defence: 1,
            ..Default::default()
        },
    );
    s.ruleset_mut()
        .unit_ability_values
        .entry(THROWER.into())
        .or_default()
        .insert(THROWN_ID.into(), 10);
    let (a, d, battle) = duel(&mut s, (3, 3, 0, 0), (2, 1, 3, 0));
    set_type(&mut s, a, THROWER);
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    assert!(s.battles.get(&battle).is_none(), "the battle has ended");
    assert!(
        s.units.get(&UnitId(d)).is_none(),
        "the fallen unit is removed"
    );
}

/// A game where the breath records have one figure, one hit and n = 1 for their breath.
fn breath_game() -> GameState {
    let mut s = abilities_game();
    s.ruleset_mut().combat_base_chance = 100;
    for (record, ability) in [(BREATHER, BREATH_ID), (LIGHTNER, LIGHTNING_BREATH_ID)] {
        let r = s.ruleset_mut();
        r.unit_profiles.insert(
            record.into(),
            UnitProfile {
                figures: 1,
                hits: 1,
                ..Default::default()
            },
        );
        r.unit_abilities.insert(record.into(), vec![ability.into()]);
        r.unit_ability_values
            .entry(record.into())
            .or_default()
            .insert(ability.into(), 1);
    }
    s
}

/// CMB-10 (T-270c): a Breath step before melee fires the record value `n` from each attacker figure
/// at the defender, with no counter-attack. Two breath hits kill the two one-hit defenders, whose
/// defender has melee 5 and would strike back in melee, so the battle ends with the attacker whole.
#[test]
fn breath_resolves_before_melee_with_no_counter_attack() {
    let mut s = breath_game();
    let (a, d, battle) = duel(&mut s, (2, 1, 0, 0), (2, 1, 5, 0));
    set_type(&mut s, a, BREATHER);
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    assert!(
        s.battles.get(&battle).is_none(),
        "the breath ends the battle"
    );
    assert!(
        s.units.get(&UnitId(d)).is_none(),
        "the fallen unit is removed"
    );
    assert!(
        s.units.get(&UnitId(a)).is_some(),
        "the attacker is not struck back"
    );
}

/// CMB-10 (T-270c, design): fire breath rolls the defender's blocks at full defence, so a
/// defence of 1 at a 100% block stops it. Lightning breath is armour piercing: the defence is
/// halved (1 / 2 = 0), so the same hit lands and the defender falls before melee.
#[test]
fn lightning_breath_pierces_armour_that_stops_fire_breath() {
    for (record, pierces) in [(BREATHER, false), (LIGHTNER, true)] {
        let mut s = breath_game();
        let (a, d, battle) = duel(&mut s, (1, 1, 0, 0), (1, 1, 0, 1));
        set_type(&mut s, a, record);
        close_in(&mut s, battle, d, a);
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        assert_eq!(
            s.battles.get(&battle).is_none(),
            pierces,
            "{record}: whether the breath gets past the defence"
        );
    }
}

/// AT-CMB-11 (mechanic form, CMB-10, T-203): a Death Gaze step rolls each figure of the target at
/// −n. With n = 10 every roll fails, so the three one-hit figures all die before melee.
#[test]
fn death_gaze_kills_each_figure_whose_resistance_roll_fails() {
    let mut s = abilities_game();
    let (a, d, battle) = duel(&mut s, (6, 2, 3, 0), (3, 1, 3, 0));
    set_type(&mut s, a, DEATH_GAZER);
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    assert!(s.battles.get(&battle).is_none(), "the battle has ended");
    assert!(
        s.units.get(&UnitId(d)).is_none(),
        "the target fell to the gaze"
    );
}

/// Stoning Gaze works the same way: a failed roll turns a figure to stone (CMB-10, T-203).
#[test]
fn stoning_gaze_kills_each_figure_whose_resistance_roll_fails() {
    let mut s = abilities_game();
    let (a, d, battle) = duel(&mut s, (6, 2, 3, 0), (3, 1, 3, 0));
    set_type(&mut s, a, STONING_GAZER);
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    assert!(s.battles.get(&battle).is_none(), "the battle has ended");
    assert!(
        s.units.get(&UnitId(d)).is_none(),
        "the target fell to the gaze"
    );
}

/// A target whose resistance is above every roll is untouched by the gaze. The attackers and the
/// target deal no melee damage, so the figures stay as they were (CMB-25).
#[test]
fn a_gaze_never_kills_a_target_whose_resistance_no_roll_beats() {
    for gazer in [DEATH_GAZER, STONING_GAZER] {
        let mut s = abilities_game();
        let (a, d, battle) = duel(&mut s, (1, 1, 0, 0), (3, 1, 0, 0));
        set_type(&mut s, a, gazer);
        set_type(&mut s, d, TOUGH);
        close_in(&mut s, battle, d, a);
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        assert_eq!(figures_after(&s, battle, a, d), (1, 3), "{gazer}");
    }
}

/// Death and Stoning Immunity (CMB-10, T-270b): the matching gaze does nothing to an immune
/// target, while the other gaze still kills it. A target with no roll-beating resistance is
/// killed by its gaze only when it lacks the immunity.
#[test]
fn death_and_stoning_immunity_exempt_a_target_from_the_matching_gaze() {
    for (gazer, immune) in [(DEATH_GAZER, IMMUNE_DEATH), (STONING_GAZER, IMMUNE_STONE)] {
        let mut s = abilities_game();
        let (a, d, battle) = duel(&mut s, (1, 1, 0, 0), (3, 1, 0, 0));
        set_type(&mut s, a, gazer);
        set_type(&mut s, d, immune);
        close_in(&mut s, battle, d, a);
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        assert_eq!(
            figures_after(&s, battle, a, d),
            (1, 3),
            "{gazer} vs {immune}"
        );
    }
    for (gazer, immune) in [(DEATH_GAZER, IMMUNE_STONE), (STONING_GAZER, IMMUNE_DEATH)] {
        let mut s = abilities_game();
        let (a, d, battle) = duel(&mut s, (1, 1, 0, 0), (3, 1, 0, 0));
        set_type(&mut s, a, gazer);
        set_type(&mut s, d, immune);
        close_in(&mut s, battle, d, a);
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        assert!(
            s.battles.get(&battle).is_none(),
            "{gazer} vs {immune}: the battle ends"
        );
        assert!(
            s.units.get(&UnitId(d)).is_none(),
            "{gazer} vs {immune}: the target falls"
        );
    }
}

/// Multi-target gazes (CMB-10, design): a Death or Stoning Gaze step rolls every figure of every
/// enemy adjacent to the attacker, not only the melee target. A second enemy is placed next to the
/// attacker by hand. The melee target has a resistance no roll beats, so it survives the gaze and
/// the second enemy, with resistance 0, falls to it.
#[test]
fn resistance_gazes_hit_every_adjacent_enemy() {
    for gazer in [DEATH_GAZER, STONING_GAZER] {
        let mut s = abilities_game();
        let (a, d, battle) = duel(&mut s, (1, 1, 0, 0), (3, 1, 0, 0));
        set_type(&mut s, a, gazer);
        set_type(&mut s, d, TOUGH);
        close_in(&mut s, battle, d, a);
        let e = spawn(&mut s, 1, 9, 9);
        profile(&mut s, e, 1, 1, 0, 0);
        set_type(&mut s, e, KNIGHT);
        let b = s.battles.get_mut(&battle).unwrap();
        let mut cell = b.combatants[&UnitId(a)].at;
        cell.y = if cell.y > 0 { cell.y - 1 } else { cell.y + 1 };
        let mut second = b.combatants[&UnitId(d)];
        second.at = cell;
        second.figures = 1;
        second.wounds = 0;
        b.combatants.insert(UnitId(e), second);
        b.sides[0].units.push(UnitId(e));
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        let alive = s
            .battles
            .get(&battle)
            .is_some_and(|b| b.combatants.contains_key(&UnitId(e)));
        assert!(!alive, "{gazer}: the second enemy falls to the gaze");
        assert_eq!(
            figures_after(&s, battle, a, d),
            (1, 3),
            "{gazer}: the target resists"
        );
    }
}

#[test]
fn negate_first_strike_on_the_defender_gives_the_simultaneous_strike() {
    let mut s = abilities_game();
    let (a, d, battle) = duel(&mut s, (6, 2, 3, 0), (8, 1, 3, 0));
    set_type(&mut s, a, KNIGHT);
    set_type(&mut s, d, WARD);
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    let mut rng = replay(&s, battle);
    let expected = strike_outcome(&mut rng, (6, 2, 3, 0), (8, 1, 3, 0), false);
    assert_eq!(figures_after(&s, battle, a, d), expected);
}

/// The enchantment record that grants First Strike to the unit it is on (CMB-17).
const FIRST_STRIKE_ENCHANT: &str = "test:enchant/first-strike";

/// CMB-17 (mechanic form): an enchantment on a combatant grants the ability its record names, so
/// the duel that the plain strike decides differently resolves with First Strike.
#[test]
fn a_unit_enchantment_grants_first_strike_in_battle() {
    let mut s = abilities_game();
    s.ruleset_mut()
        .enchant_abilities
        .insert(FIRST_STRIKE_ENCHANT.into(), vec![FIRST_STRIKE_ID.into()]);
    let (a, d, battle) = duel(&mut s, (6, 2, 3, 0), (8, 1, 3, 0));
    transact(&mut s, |tx| {
        Ok(tx.create_enchantment(Enchantment {
            target: TargetRef::Unit(UnitId(a)),
            caster: WizardId(0),
            record: FIRST_STRIKE_ENCHANT.into(),
            upkeep: 0,
            cost: 0,
        }))
    })
    .unwrap();
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    let mut rng = replay(&s, battle);
    let expected = strike_outcome(&mut rng, (6, 2, 3, 0), (8, 1, 3, 0), true);
    let mut rng = replay(&s, battle);
    let simultaneous = strike_outcome(&mut rng, (6, 2, 3, 0), (8, 1, 3, 0), false);
    assert_ne!(
        expected, simultaneous,
        "the duel tells first strike from a simultaneous strike"
    );
    assert_eq!(figures_after(&s, battle, a, d), expected);
}

/// The enchantment record whose Modifier effect adds 2 melee to the unit it is on (T-654).
const MELEE_ENCHANT: &str = "test:enchant/melee-bonus";

/// T-654: an enchantment's Modifier effect changes a combatant's battle stat. The attacker's
/// melee goes from 6 to 8 under the enchantment, so the duel resolves as the 8-melee duel does.
#[test]
fn a_unit_enchantment_modifier_changes_a_battle_stat() {
    use mysteries_core::ruleset::EnchantBonus;
    let mut s = abilities_game();
    s.ruleset_mut().enchant_modifiers.insert(
        MELEE_ENCHANT.into(),
        vec![EnchantBonus {
            stat: "unitMelee".into(),
            amount: 2,
        }],
    );
    let (a, d, battle) = duel(&mut s, (6, 2, 3, 0), (12, 3, 3, 0));
    transact(&mut s, |tx| {
        Ok(tx.create_enchantment(Enchantment {
            target: TargetRef::Unit(UnitId(a)),
            caster: WizardId(0),
            record: MELEE_ENCHANT.into(),
            upkeep: 0,
            cost: 0,
        }))
    })
    .unwrap();
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    let mut rng = replay(&s, battle);
    let expected = strike_outcome(&mut rng, (6, 2, 5, 0), (12, 3, 3, 0), false);
    let mut rng = replay(&s, battle);
    let plain = strike_outcome(&mut rng, (6, 2, 3, 0), (12, 3, 3, 0), false);
    assert_ne!(expected, plain, "the bonus changes the duel's numbers");
    assert_eq!(figures_after(&s, battle, a, d), expected);
}

#[test]
fn at_cmb_06_a_melee_attack_uses_half_the_movement_and_a_cast_uses_all_of_it() {
    use mysteries_core::battle::ActionKind;
    use mysteries_rules_core::combat::action_cost;
    // A 2 MP unit has 4 half points: a melee attack spends half of them, a cast spends the rest.
    assert_eq!(action_cost(ActionKind::Melee, 4, 4), 2);
    assert_eq!(action_cost(ActionKind::Cast, 4, 4), 4);
    let mut s = game();
    let (a, d, battle) = duel(&mut s, (6, 2, 3, 0), (6, 2, 0, 2));
    close_in(&mut s, battle, d, a);
    let before = s.battles.get(&battle).unwrap().combatants[&UnitId(a)].moves;
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    let after = s.battles.get(&battle).unwrap().combatants[&UnitId(a)].moves;
    // Full movement is the ruleset's 60 half points, so the attack spends 30.
    assert_eq!(before - after, before.min(30));
}

/// Unit records for T-089e's to-hit and to-block terms: a swordsman with a to-hit bonus of 70,
/// a spearman with none, a shieldbearer with a to-block bonus of 70, and a militia with no melee
/// or defence, so it cannot strike back. The base chance is 30, so a bonus of 70 is 100 percent.
const SWORDSMAN: &str = "test:unit/swordsman";
const SPEARMAN: &str = "test:unit/spearman";
const SHIELDBEARER: &str = "test:unit/shieldbearer";
const MILITIA: &str = "test:unit/militia";
const ARCHER: &str = "test:unit/archer";

fn bonus_game() -> GameState {
    let mut s = abilities_game();
    let r = s.ruleset_mut();
    let profile = |figures, hits, melee, defence, to_hit, to_defend| UnitProfile {
        figures,
        hits,
        melee,
        defence,
        to_hit,
        to_defend,
        ..Default::default()
    };
    r.unit_profiles
        .insert(SWORDSMAN.into(), profile(6, 1, 1, 0, 70, 0));
    r.unit_profiles
        .insert(SPEARMAN.into(), profile(6, 1, 1, 0, 0, 0));
    r.unit_profiles
        .insert(SHIELDBEARER.into(), profile(6, 1, 0, 1, 0, 70));
    r.unit_profiles
        .insert(MILITIA.into(), profile(8, 1, 0, 0, 0, 0));
    // A ranged record: one shot of strength 1 per figure, eight shots a battle (T-197).
    r.unit_profiles.insert(
        ARCHER.into(),
        UnitProfile {
            figures: 6,
            hits: 2,
            melee: 0,
            defence: 0,
            to_hit: 255,
            to_defend: 0,
            ranged: 1,
            ammo: 8,
            ranged_magic: false,
            resistance: 0,
        },
    );
    s
}

/// The same field as `duel`, with the records' types set before the attack starts, so the battle
/// copies the records' combat blocks (the attacker is `attacker`, the defender `defender`).
/// Each record's figures, hit points, melee and defence come from its profile.
fn typed_duel(s: &mut GameState, attacker: &str, defender: Option<&str>) -> (u32, u32, BattleId) {
    let a = spawn(s, 0, 3, 5);
    let d = spawn(s, 1, 5, 5);
    set_type(s, a, attacker);
    if let Some(record) = defender {
        set_type(s, d, record);
    }
    let out = run(
        s,
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(3, 5), t(4, 5), t(5, 5)],
        },
    )
    .unwrap();
    let battle = out
        .events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::BattleStarted { battle, .. } => Some(BattleId(battle)),
            _ => None,
        })
        .expect("an attack starts a battle");
    (a, d, battle)
}

/// T-089e, melee to-hit term (UNIT_TO_HIT): a record to-hit bonus of 70 on top of the base 30
/// makes every attack hit (100 percent), so six one-point figures kill six defenders of one hit
/// each. The defender has no melee and no defence, so nothing else changes the outcome.
#[test]
fn a_record_to_hit_bonus_adds_to_the_melee_hit_chance() {
    let mut s = bonus_game();
    let (a, d, battle) = typed_duel(&mut s, SWORDSMAN, Some(MILITIA));
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    assert_eq!(figures_after(&s, battle, a, d), (6, 2));
}

/// T-089e, melee to-block term (UNIT_TO_BLOCK): a record to-block bonus of 70 on top of the base
/// 30 blocks every hit of the one defence roll each attacker figure gets, so no defender falls.
#[test]
fn a_record_to_block_bonus_adds_to_the_melee_block_chance() {
    let mut s = bonus_game();
    let (a, d, battle) = typed_duel(&mut s, SPEARMAN, Some(SHIELDBEARER));
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    assert_eq!(figures_after(&s, battle, a, d), (6, 6));
}

/// T-197, ranged to-hit term (UNIT_TO_HIT): a record to-hit bonus of 255 on top of the base 30
/// makes every shot hit at any range (the chance is capped at 100 percent, so the distance penalty
/// cannot take it below). Six figures shoot six one-point shots: six militia of eight fall.
#[test]
fn a_record_to_hit_bonus_adds_to_the_ranged_hit_chance() {
    let mut s = bonus_game();
    let (a, d, battle) = typed_duel(&mut s, ARCHER, Some(MILITIA));
    act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
    act(&mut s, 0, battle, Act::Ranged { unit: a, target: d }).unwrap();
    assert_eq!(figures_after(&s, battle, a, d), (6, 2));
}

/// -p2: a core record's to-hit is in points (+1 = +10%), so it scales by 10. A record
/// to-hit of 3 on top of a base chance of 70 reaches the 100 cap, so every attack hits and six of
/// the eight militia fall. Without the ×10 scale the chance would be 73 and attacks would miss.
#[test]
fn a_record_to_hit_point_scales_by_ten_to_percent_in_melee() {
    let mut s = bonus_game();
    s.ruleset_mut().combat_base_chance = 70;
    s.ruleset_mut().unit_profiles.insert(
        "test:unit/to-hit-three".into(),
        UnitProfile {
            figures: 6,
            hits: 1,
            melee: 1,
            defence: 0,
            to_hit: 3,
            ..Default::default()
        },
    );
    let (a, d, battle) = typed_duel(&mut s, "test:unit/to-hit-three", Some(MILITIA));
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    // 70 + 3 × 10 = 100: every one of the six one-point attacks hits, so six militia fall.
    assert_eq!(figures_after(&s, battle, a, d), (6, 2));
}

/// The enchantment record whose `combat:modifier=toHit,1` effect adds one to-hit point (-p2).
const TO_HIT_ENCHANT: &str = "test:enchant/to-hit-point";

/// -p2: a `combat:modifier=toHit` enchantment bonus is in core points (+1 = +10%), so it
/// scales by 10. A base chance of 90 plus one point becomes 100, so every attack hits and six of
/// the eight defenders fall. Without the ×10 scale the chance would be 91 and attacks would miss.
#[test]
fn a_to_hit_enchantment_modifier_scales_by_ten_to_percent() {
    use mysteries_core::ruleset::EnchantBonus;
    let mut s = abilities_game();
    s.ruleset_mut().combat_base_chance = 90;
    s.ruleset_mut().enchant_modifiers.insert(
        TO_HIT_ENCHANT.into(),
        vec![EnchantBonus {
            stat: "toHit".into(),
            amount: 1,
        }],
    );
    let (a, d, battle) = duel(&mut s, (6, 1, 1, 0), (8, 1, 0, 0));
    transact(&mut s, |tx| {
        Ok(tx.create_enchantment(Enchantment {
            target: TargetRef::Unit(UnitId(a)),
            caster: WizardId(0),
            record: TO_HIT_ENCHANT.into(),
            upkeep: 0,
            cost: 0,
        }))
    })
    .unwrap();
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    // 90 + 1 × 10 = 100: every one of the six one-point attacks hits, so six defenders fall.
    assert_eq!(figures_after(&s, battle, a, d), (6, 2));
}

/// T-197, ranged to-block term (UNIT_TO_BLOCK): a record to-block bonus of 70 on top of the base
/// 30 blocks every hit of the one defence roll each defender figure gets, so no shielded figure
/// falls to the shots.
#[test]
fn a_record_to_block_bonus_adds_to_the_ranged_block_chance() {
    let mut s = bonus_game();
    let (a, d, battle) = typed_duel(&mut s, ARCHER, Some(SHIELDBEARER));
    act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
    act(&mut s, 0, battle, Act::Ranged { unit: a, target: d }).unwrap();
    assert_eq!(figures_after(&s, battle, a, d), (6, 6));
}

/// T-197, record ranged unit firing: a unit deployed ranged from its record (no `combat.ranged` or
/// `combat.ammo` component) takes its strength and shots from the record, and one shot spends one
/// of them and the unit's struck flag.
#[test]
fn a_unit_deployed_ranged_from_its_record_can_shoot() {
    let mut s = bonus_game();
    let (a, d, battle) = typed_duel(&mut s, ARCHER, Some(MILITIA));
    act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
    let before = s.battles.get(&battle).unwrap().combatants[&UnitId(a)].ammo;
    assert_eq!(before, 8, "the record's shots");
    act(&mut s, 0, battle, Act::Ranged { unit: a, target: d }).unwrap();
    let after = &s.battles.get(&battle).unwrap().combatants[&UnitId(a)];
    assert_eq!(after.ammo, 7);
    assert!(after.struck);
    assert!(
        s.battles.get(&battle).unwrap().combatants[&UnitId(d)].figures < 8,
        "the shots hit the militia"
    );
}

const POISONER: &str = "test:unit/poisoner";
const LEECH: &str = "test:unit/leech";

/// Sets the record an attacker names and the ability value `n` its record carries.
fn ability_record(s: &mut GameState, record: &str, ability: &str, n: u32) {
    s.ruleset_mut().unit_profiles.insert(
        record.into(),
        UnitProfile {
            figures: 1,
            hits: 1,
            ..Default::default()
        },
    );
    s.ruleset_mut()
        .unit_abilities
        .insert(record.into(), vec![ability.into()]);
    s.ruleset_mut()
        .unit_ability_values
        .entry(record.into())
        .or_default()
        .insert(ability.into(), n);
}

/// CMB-10 (T-270a): the Poison step runs after the melee damage write-back. The target has
/// resistance 0, so every one of the n = 2 rolls fails and each deals one hit. The strike itself
/// deals nothing (melee 0), so the two hits are the only damage: 6 one-hit figures keep 4.
#[test]
fn poison_deals_one_hit_per_failed_roll_after_the_strike() {
    let mut s = abilities_game();
    let (a, d, battle) = duel(&mut s, (1, 5, 0, 0), (6, 1, 0, 0));
    ability_record(&mut s, POISONER, POISON_ID, 2);
    set_type(&mut s, a, POISONER);
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    assert_eq!(
        figures_after(&s, battle, a, d).1,
        4,
        "two hits killed two figures"
    );
}

/// CMB-10 (T-270a): Life Steal rolls each living figure of the target at −n, here n = 10 so every
/// roll fails. The target's 6 two-hit figures lose 6 hits (3 figures) and the attacker heals those
/// 6 hits: its 4 wounds fall to 0.
#[test]
fn life_steal_drains_the_target_and_heals_the_attacker_by_what_it_drained() {
    let mut s = abilities_game();
    let (a, d, battle) = duel(&mut s, (1, 5, 0, 0), (6, 2, 0, 0));
    ability_record(&mut s, LEECH, LIFE_STEAL_ID, 10);
    set_type(&mut s, a, LEECH);
    s.battles
        .get_mut(&battle)
        .unwrap()
        .combatants
        .get_mut(&UnitId(a))
        .unwrap()
        .wounds = 4;
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    let b = s.battles.get(&battle).unwrap();
    assert_eq!(figures_after(&s, battle, a, d), (1, 3));
    assert_eq!(
        b.combatants[&UnitId(a)].wounds,
        0,
        "healed by the 6 hits drained"
    );
    assert_eq!(b.combatants[&UnitId(d)].wounds, 0);
}

/// Sets one component of a unit directly, as the unit's record would carry it (T-655).
fn set_component(s: &mut GameState, unit: u32, key: &str, value: i64) {
    transact(s, |tx| {
        UnitWriter::new(tx, UnitId(unit)).set_component(key.into(), Value::Int(value));
        Ok(())
    })
    .unwrap();
}

/// Shoots from `a` at `d` until a shot is refused, passing both sides' turns between shots so
/// each shot is the unit's first of its round. Returns the shots taken and the refusal.
fn shots_until_refused(s: &mut GameState, battle: BattleId, a: u32, d: u32) -> (u32, Reject) {
    // The defender's side acts first, so it passes before the attacker shoots.
    act(s, 1, battle, Act::Done { unit: d }).unwrap();
    let mut shots = 0;
    loop {
        match act(s, 0, battle, Act::Ranged { unit: a, target: d }) {
            Ok(_) => {
                shots += 1;
                act(s, 0, battle, Act::Done { unit: a }).unwrap();
                act(s, 1, battle, Act::Done { unit: d }).unwrap();
            }
            Err(reject) => return (shots, reject),
        }
        assert!(shots < 20, "the shooter never runs out");
    }
}

/// A shooter's duel (T-655): the attacker carries `components` from before the battle opens, since
/// a battle reads its shots and mana when it starts. The defender is a 30-figure stack.
fn shooter_duel(s: &mut GameState, components: &[(&str, i64)]) -> (u32, u32, BattleId) {
    let a = spawn(s, 0, 3, 5);
    let d = spawn(s, 1, 5, 5);
    profile(s, a, 1, 1, 0, 0);
    profile(s, d, 30, 10, 0, 0);
    for (key, value) in components {
        set_component(s, a, key, *value);
    }
    let out = run(
        s,
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(3, 5), t(4, 5), t(5, 5)],
        },
    )
    .unwrap();
    let battle = out
        .events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::BattleStarted { battle, .. } => Some(BattleId(battle)),
            _ => None,
        })
        .expect("an attack starts a battle");
    (a, d, battle)
}

/// AT-CMB-10 (T-655, CMB-24): a normal magic shooter fires its 4 shots and then has none, and a
/// Djinn with 10 mana and a shot cost of 3 fires 3 shots, spending 9 mana, then cannot pay for a
/// fourth.
#[test]
fn at_cmb_10_normal_magic_shooters_get_four_shots_and_a_djinn_fires_on_its_mana() {
    // A normal magic shooter: a ranged strength of 1 and 4 shots, no mana pool.
    let mut s = game();
    let (a, d, battle) = shooter_duel(&mut s, &[(RANGED_KEY, 1), (AMMO_KEY, 4)]);
    let (shots, refusal) = shots_until_refused(&mut s, battle, a, d);
    assert_eq!(shots, 4, "four shots");
    assert_eq!(refusal, Reject::NoAmmo(a));

    // A Djinn: the same strength, a pool of 10 mana and 3 mana a shot, with no shots of its own.
    let mut s = game();
    let (a, d, battle) = shooter_duel(
        &mut s,
        &[(RANGED_KEY, 1), (MANA_KEY, 10), (SHOT_MANA_KEY, 3)],
    );
    let (shots, refusal) = shots_until_refused(&mut s, battle, a, d);
    assert_eq!(shots, 3, "three shots of 3 mana");
    assert_eq!(
        refusal,
        Reject::InsufficientMana { price: 3, mana: 1 },
        "one mana is left, too little for a shot"
    );
    let pool = s.units.get(&UnitId(a)).and_then(|u| u.c.get(MANA_KEY));
    assert_eq!(pool, Some(&Value::Int(1)), "9 of the 10 mana was spent");
}

/// AT-CMB-08 (CMB-08): an attacker with First Strike has its damage applied before the defender's
/// survivors strike back; with Negate First Strike on the defender the strikes are simultaneous.
#[test]
fn at_cmb_08_first_strike_applies_first_and_negate_first_strike_cancels_it() {
    for (negated, first) in [(false, true), (true, false)] {
        let mut s = abilities_game();
        let (a, d, battle) = duel(&mut s, (6, 2, 3, 0), (8, 1, 3, 0));
        set_type(&mut s, a, KNIGHT);
        if negated {
            set_type(&mut s, d, WARD);
        }
        close_in(&mut s, battle, d, a);
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        let mut rng = replay(&s, battle);
        let expected = strike_outcome(&mut rng, (6, 2, 3, 0), (8, 1, 3, 0), first);
        assert_eq!(
            figures_after(&s, battle, a, d),
            expected,
            "negated: {negated}"
        );
    }
}

/// A ranged shot ends the shooter's movement.
#[test]
fn ranged_shot_ends_movement() {
    let mut s = bonus_game();
    let (a, d, battle) = typed_duel(&mut s, ARCHER, Some(MILITIA));
    act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
    let before = s.battles.get(&battle).unwrap().combatants[&UnitId(a)].moves;
    assert!(before > 20);
    act(&mut s, 0, battle, Act::Ranged { unit: a, target: d }).unwrap();
    let after = s.battles.get(&battle).unwrap().combatants[&UnitId(a)].moves;
    assert_eq!(after, 0);
}

const GUARD: &str = "test:unit/guard";
const BLADES: &str = "test:unit/blades";

/// In melee, the defender's to-block bonus does not lower the attacker's to-hit.
#[test]
fn melee_block_does_not_lower_attackers_to_hit() {
    let mut s = bonus_game();
    let r = s.ruleset_mut();
    let profile = |figures, melee, defence, to_hit, to_defend| UnitProfile {
        figures,
        hits: 1,
        melee,
        defence,
        to_hit,
        to_defend,
        ..Default::default()
    };
    r.unit_profiles
        .insert(BLADES.into(), profile(30, 1, 0, 70, 0));
    r.unit_profiles
        .insert(GUARD.into(), profile(30, 0, 1, 0, 40));
    let (a, d, battle) = typed_duel(&mut s, BLADES, Some(GUARD));
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    let mut rng = replay(&s, battle);
    let mut die = || rng.die(10);
    let mut damage = 0u32;
    for _ in 0..30 {
        damage += figure_strike(1, 1, 100, 70, &mut die).damage();
    }
    let (mut figures, mut wounds) = (30u8, 0u8);
    wound(&mut figures, &mut wounds, 1, damage);
    let b = s.battles.get(&battle).unwrap();
    let got = b.combatants.get(&UnitId(d)).map(|c| (c.figures, c.wounds));
    assert_eq!(got, Some((figures, wounds)));
}

/// A breath shot gets its weapon-grade to-hit bonus.
#[test]
fn thrown_breath_gets_weapon_grade_to_hit() {
    use mysteries_core::ruleset::{WeaponBonus, WeaponRules};
    let mut s = bonus_game();
    let r = s.ruleset_mut();
    r.unit_type_key = UNIT_TYPE.into();
    r.weapon = Some(WeaponRules {
        wizard_trait_grade: 1,
        bonuses: [WeaponBonus {
            to_hit: 70,
            attack: 0,
            defence: 0,
        }; 3],
    });
    let profile = |figures| UnitProfile {
        figures,
        hits: 1,
        ..Default::default()
    };
    r.unit_profiles.insert(BREATHER.into(), profile(30));
    r.unit_abilities
        .insert(BREATHER.into(), vec![BREATH_ID.into()]);
    r.unit_ability_values
        .entry(BREATHER.into())
        .or_default()
        .insert(BREATH_ID.into(), 1);
    let (a, d, battle) = duel(&mut s, (30, 1, 0, 0), (30, 1, 0, 0));
    set_type(&mut s, a, BREATHER);
    crate::common::set(&mut s, a, mysteries_rules_core::weapons::WEAPON_GRADE, 1);
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    let mut rng = replay(&s, battle);
    let mut die = || rng.die(10);
    let mut damage = 0u32;
    for _ in 0..30 {
        damage += figure_strike(1, 0, 100, 30, &mut die).damage();
    }
    let (mut figures, mut wounds) = (30u8, 0u8);
    wound(&mut figures, &mut wounds, 1, damage);
    let left = s
        .battles
        .get(&battle)
        .and_then(|b| b.combatants.get(&UnitId(d)))
        .map_or(0, |c| c.figures);
    assert_eq!(left, figures);
}

const SURGER: &str = "test:unit/surger";
const TARGET: &str = "test:unit/surge-target";

/// Chaos Surge cast by an AI wizard gives Chaos creatures +2 melee.
#[test]
fn chaos_surge_applies_for_ai_caster() {
    use mysteries_core::state::{RuleProfile, WizardWriter};
    let mut s = bonus_game();
    let r = s.ruleset_mut();
    let profile = |figures, hits, melee, to_hit| UnitProfile {
        figures,
        hits,
        melee,
        defence: 0,
        to_hit,
        to_defend: 0,
        ..Default::default()
    };
    r.unit_profiles.insert(SURGER.into(), profile(10, 1, 1, 70));
    r.unit_profiles.insert(TARGET.into(), profile(30, 2, 0, 0));
    r.unit_realms.insert(
        SURGER.into(),
        mysteries_rules_core::combat_effects::CHAOS_REALM.into(),
    );
    let caster = s
        .wizards
        .iter()
        .find(|(_, w)| w.seat == SeatId(0))
        .map(|(id, _)| *id)
        .unwrap();
    transact(&mut s, |tx| {
        WizardWriter::new(tx, caster).set_rule_profile(RuleProfile::Ai);
        tx.create_enchantment(Enchantment {
            target: TargetRef::World,
            caster,
            record: mysteries_rules_core::combat_effects::CHAOS_SURGE_SPELL.into(),
            upkeep: 0,
            cost: 0,
        });
        Ok::<(), Reject>(())
    })
    .unwrap();
    let (a, d, battle) = typed_duel(&mut s, SURGER, Some(TARGET));
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    let mut rng = replay(&s, battle);
    let mut die = || rng.die(10);
    let mut damage = 0u32;
    for _ in 0..10 {
        damage += figure_strike(3, 0, 100, 0, &mut die).damage();
    }
    let (mut figures, mut wounds) = (30u8, 0u8);
    wound(&mut figures, &mut wounds, 2, damage);
    let b = s.battles.get(&battle).unwrap();
    let got = b.combatants.get(&UnitId(d)).map(|c| (c.figures, c.wounds));
    assert_eq!(got, Some((figures, wounds)));
}

// T-809c: equipped item powers change a hero's combat stats (ITM-02); items in the vault or on
// another unit change nothing.

const MIGHT: &str = "test:itemPower/might";

/// An item carrying `MIGHT`, which gives `bonus` on the stat named `stat`, held by `holder`.
fn give_item(s: &mut GameState, holder: Option<u32>, stat: &str, bonus: i64) {
    s.ruleset_mut()
        .item_stats
        .insert(MIGHT.into(), vec![(stat.into(), bonus)]);
    transact(s, |tx| {
        tx.create_item(mysteries_core::state::Item {
            value: 10,
            record: String::new(),
            powers: vec![MIGHT.into()],
            holder: holder.map(UnitId),
            paid: 10,
            owner: None,
            ..Default::default()
        });
        Ok::<(), Reject>(())
    })
    .unwrap();
}

/// The target's pool of hit points after one melee of `a` on `d` with the given item.
fn melee_pool(holder: impl Fn(u32, u32) -> Option<u32>, stat: &str, bonus: i64) -> (u32, u32) {
    let mut s = game();
    let (a, d, battle) = duel(&mut s, (6, 2, 3, 0), (6, 2, 0, 2));
    give_item(&mut s, holder(a, d), stat, bonus);
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    let c = &s.battles.get(&battle).unwrap().combatants[&UnitId(d)];
    let pool = u32::from(c.figures) * 2 - u32::from(c.wounds);
    // The expected pool is replayed by the caller's formula; return what the dice give for 3 melee
    // against 2 defence as the reference.
    let mut rng = replay(&s, battle);
    let plain: u32 = (0..6)
        .map(|_| figure_strike(3, 2, 30, 30, || rng.die(10)).damage())
        .sum();
    (pool, 12 - plain.min(12))
}

#[test]
fn an_equipped_item_with_melee_hits_harder_than_the_same_item_in_the_vault() {
    let (held, _) = melee_pool(|a, _| Some(a), "unitMelee", 3);
    let mut s = game();
    let (a, d, battle) = duel(&mut s, (6, 2, 3, 0), (6, 2, 0, 2));
    give_item(&mut s, Some(a), "unitMelee", 3);
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    let mut rng = replay(&s, battle);
    let damage: u32 = (0..6)
        .map(|_| figure_strike(6, 2, 30, 30, || rng.die(10)).damage())
        .sum();
    assert_eq!(held, 12 - damage.min(12), "melee 3 + 3 against defence 2");
    let (vault, vault_plain) = melee_pool(|_, _| None, "unitMelee", 3);
    assert_eq!(vault, vault_plain, "a vault item gives nothing");
    let (other, other_plain) = melee_pool(|_, d| Some(d), "unitMelee", 3);
    assert_eq!(
        other, other_plain,
        "the defender's item does not help the attacker"
    );
}

#[test]
fn an_equipped_item_with_defence_blocks_more_of_the_hits() {
    let mut s = game();
    let (a, d, battle) = duel(&mut s, (6, 2, 3, 0), (6, 2, 0, 2));
    give_item(&mut s, Some(d), "unitDefence", 3);
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    let mut rng = replay(&s, battle);
    let damage: u32 = (0..6)
        .map(|_| figure_strike(3, 5, 30, 30, || rng.die(10)).damage())
        .sum();
    let b = s.battles.get(&battle).unwrap();
    let c = &b.combatants[&UnitId(d)];
    assert_eq!(
        u32::from(c.figures) * 2 - u32::from(c.wounds),
        12 - damage.min(12),
        "defence 2 + 3"
    );
}

#[test]
fn an_equipped_item_with_to_hit_raises_the_melee_hit_chance() {
    let mut s = game();
    let (a, d, battle) = duel(&mut s, (6, 2, 3, 0), (6, 2, 0, 2));
    give_item(&mut s, Some(a), "toHit", 40);
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    let mut rng = replay(&s, battle);
    let damage: u32 = (0..6)
        .map(|_| figure_strike(3, 2, 70, 30, || rng.die(10)).damage())
        .sum();
    let c = &s.battles.get(&battle).unwrap().combatants[&UnitId(d)];
    assert_eq!(
        u32::from(c.figures) * 2 - u32::from(c.wounds),
        12 - damage.min(12),
        "30 + 40 percent to hit"
    );
}

#[test]
fn an_equipped_item_with_ranged_adds_to_the_shot_strength() {
    // Six archers shoot strength 1 at 100% to hit: six militia fall. With +1 ranged held: all eight.
    for (holder_is_attacker, expected) in [(true, (6, 0)), (false, (6, 2))] {
        let mut s = bonus_game();
        let (a, d, battle) = typed_duel(&mut s, ARCHER, Some(MILITIA));
        give_item(&mut s, holder_is_attacker.then_some(a), "unitRanged", 1);
        act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
        act(&mut s, 0, battle, Act::Ranged { unit: a, target: d }).unwrap();
        match s.battles.get(&battle) {
            None => assert!(holder_is_attacker, "the held item finishes the militia"),
            Some(_) => assert_eq!(figures_after(&s, battle, a, d), expected),
        }
    }
}

// ---- design tags and ranged/special modifier parity (T-816) ----

const WEAPON_IMMUNE: &str = "test:unit/weapon-immune";
const MISSILE_IMMUNE: &str = "test:unit/missile-immune";
const GHOST: &str = "test:unit/non-corporeal";
const TROLL: &str = "test:unit/regenerator";
const DEFENCE_ENCHANT: &str = "test:enchant/defence-bonus";
const RESISTANCE_ENCHANT: &str = "test:enchant/resistance-bonus";

/// The immunity records, 8 one-hit figures with no melee, and the immunity constants (T-816).
/// Every attack hits and every block succeeds (base chance 100), so a shield stops a hit.
fn immunity_game() -> GameState {
    use mysteries_rules_core::abilities::{
        MISSILE_IMMUNITY_ID, NON_CORPOREAL_ID, REGENERATION_ID, WEAPON_IMMUNITY_ID,
    };
    let mut s = bonus_game();
    s.ruleset_mut().combat_base_chance = 100;
    let c = &mut s.ruleset_mut().cast_constants;
    c.insert("weaponImmunityMinShields".into(), 10);
    c.insert("missileImmunityShields".into(), 50);
    for (record, ability) in [
        (WEAPON_IMMUNE, WEAPON_IMMUNITY_ID),
        (MISSILE_IMMUNE, MISSILE_IMMUNITY_ID),
        (GHOST, NON_CORPOREAL_ID),
        (TROLL, REGENERATION_ID),
    ] {
        let r = s.ruleset_mut();
        r.unit_profiles.insert(
            record.into(),
            UnitProfile {
                figures: 8,
                hits: 1,
                ..Default::default()
            },
        );
        r.unit_abilities.insert(record.into(), vec![ability.into()]);
    }
    s
}

/// Weapon Immunity and Non-corporeal: a normal weapon meets at least 10 shields in melee, so three
/// hits of melee 3 are all blocked; a unit with a magical weapon (grade 1) is not stopped
/// (CMB-10, T-816).
#[test]
fn weapon_immunity_and_non_corporeal_stop_normal_melee_but_not_magical_weapons() {
    for (record, grade, falls) in [
        (None, 0, true),
        (Some(WEAPON_IMMUNE), 0, false),
        (Some(GHOST), 0, false),
        (Some(WEAPON_IMMUNE), 1, true),
        (Some(GHOST), 1, true),
    ] {
        let mut s = immunity_game();
        let (a, d, battle) = duel(&mut s, (1, 1, 3, 0), (3, 1, 0, 0));
        if let Some(record) = record {
            set_type(&mut s, d, record);
        }
        set(&mut s, a, "core:component/weapon-grade", grade);
        close_in(&mut s, battle, d, a);
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        assert_eq!(
            s.units.get(&UnitId(d)).is_none(),
            falls,
            "{record:?} at grade {grade}"
        );
    }
}

/// The immune unit's own counter-attack is not made safer: a weapon-immune attacker is struck back
/// at its raised defence too (the attacker's defence is raised against a normal weapon).
#[test]
fn weapon_immunity_also_protects_the_attacker_from_the_counter_attack() {
    let mut s = immunity_game();
    let (a, d, battle) = duel(&mut s, (1, 1, 0, 0), (3, 1, 3, 0));
    set_type(&mut s, a, WEAPON_IMMUNE);
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    assert!(
        s.units.get(&UnitId(a)).is_some(),
        "the counter-attack of three hits is blocked"
    );
}

/// Missile Immunity counts 50 shields against a normal missile, Weapon Immunity 10, and a magic
/// shot is stopped by neither (CMB-09, CMB-10, T-816).
#[test]
fn missile_immunity_stops_normal_missiles_but_not_magic_shots() {
    for (record, magic, expected) in [
        (None, false, (6, 2)),
        (Some(MISSILE_IMMUNE), false, (6, 8)),
        (Some(WEAPON_IMMUNE), false, (6, 8)),
        (Some(MISSILE_IMMUNE), true, (6, 2)),
        (Some(WEAPON_IMMUNE), true, (6, 2)),
    ] {
        let mut s = immunity_game();
        let (a, d, battle) = typed_duel(&mut s, ARCHER, Some(record.unwrap_or(MILITIA)));
        if magic {
            transact(&mut s, |tx| {
                UnitWriter::new(tx, UnitId(a))
                    .set_component("combat.rangedMagic".into(), Value::Bool(true));
                Ok(())
            })
            .unwrap();
        }
        act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
        act(&mut s, 0, battle, Act::Ranged { unit: a, target: d }).unwrap();
        assert_eq!(
            figures_after(&s, battle, a, d),
            expected,
            "{record:?} magic {magic}"
        );
    }
}

/// A ranged shot meets the defender's enchantment defence and experience level (T-816): without
/// them six militia fall, with +10 defence at a 100% block none does.
#[test]
fn ranged_attacks_use_the_defenders_battle_modifiers_and_level() {
    use mysteries_core::battle::CombatLevels;
    use mysteries_core::ruleset::EnchantBonus;
    for variant in ["plain", "enchant", "level"] {
        let mut s = immunity_game();
        s.ruleset_mut().enchant_modifiers.insert(
            DEFENCE_ENCHANT.into(),
            vec![EnchantBonus {
                stat: "unitDefence".into(),
                amount: 10,
            }],
        );
        let levels: CombatLevels = mysteries_rules_core::combat::combat_levels_from_values(
            &[
                ("xpRegular", 20),
                ("xpVeteran", 60),
                ("xpElite", 120),
                ("level1Defence", 10),
            ]
            .into_iter()
            .map(|(k, v)| (k.to_string(), v))
            .collect(),
        )
        .unwrap();
        mysteries_rules_core::combat::install_combat_levels(&mut s, levels);
        let (a, d, battle) = typed_duel(&mut s, ARCHER, Some(MILITIA));
        match variant {
            "enchant" => {
                transact(&mut s, |tx| {
                    Ok(tx.create_enchantment(Enchantment {
                        target: TargetRef::Unit(UnitId(d)),
                        caster: WizardId(0),
                        record: DEFENCE_ENCHANT.into(),
                        upkeep: 0,
                        cost: 0,
                    }))
                })
                .unwrap();
            }
            "level" => set(&mut s, d, "core:component/experience", 20),
            _ => {}
        }
        act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
        act(&mut s, 0, battle, Act::Ranged { unit: a, target: d }).unwrap();
        let expected = if variant == "plain" { (6, 2) } else { (6, 8) };
        assert_eq!(figures_after(&s, battle, a, d), expected, "{variant}");
    }
}

/// A thrown shot meets a defender's enchantment defence, and a weapon-immune target's shields;
/// the same shot from a unit with a magical weapon grade passes the immunity (T-816).
#[test]
fn thrown_attacks_use_defender_modifiers_and_immunities() {
    use mysteries_core::ruleset::EnchantBonus;
    for (record, enchant, grade, falls) in [
        (MILITIA, false, 0, true),
        (MILITIA, true, 0, false),
        (WEAPON_IMMUNE, false, 0, false),
        (WEAPON_IMMUNE, false, 1, true),
    ] {
        let mut s = immunity_game();
        s.ruleset_mut().enchant_modifiers.insert(
            DEFENCE_ENCHANT.into(),
            vec![EnchantBonus {
                stat: "unitDefence".into(),
                amount: 10,
            }],
        );
        s.ruleset_mut()
            .unit_abilities
            .insert(THROWER.into(), vec![THROWN_ID.into()]);
        s.ruleset_mut().unit_profiles.insert(
            THROWER.into(),
            UnitProfile {
                figures: 3,
                hits: 3,
                ..Default::default()
            },
        );
        s.ruleset_mut()
            .unit_ability_values
            .entry(THROWER.into())
            .or_default()
            .insert(THROWN_ID.into(), 10);
        let (a, d, battle) = typed_duel(&mut s, THROWER, Some(record));
        set(&mut s, a, "core:component/weapon-grade", grade);
        if enchant {
            transact(&mut s, |tx| {
                Ok(tx.create_enchantment(Enchantment {
                    target: TargetRef::Unit(UnitId(d)),
                    caster: WizardId(0),
                    record: DEFENCE_ENCHANT.into(),
                    upkeep: 0,
                    cost: 0,
                }))
            })
            .unwrap();
        }
        // A one-figure defender of one hit: the first thrown hit fells it.
        set(&mut s, d, "combat.figures", 1);
        close_in(&mut s, battle, d, a);
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        assert_eq!(
            s.units.get(&UnitId(d)).is_none(),
            falls,
            "{record} enchant {enchant} grade {grade}"
        );
    }
}

/// Breath is magical: it ignores Weapon Immunity (T-816).
#[test]
fn breath_ignores_weapon_immunity() {
    let mut s = breath_game();
    s.ruleset_mut()
        .cast_constants
        .insert("weaponImmunityMinShields".into(), 10);
    s.ruleset_mut().unit_profiles.insert(
        WEAPON_IMMUNE.into(),
        UnitProfile {
            figures: 1,
            hits: 1,
            ..Default::default()
        },
    );
    s.ruleset_mut().unit_abilities.insert(
        WEAPON_IMMUNE.into(),
        vec![mysteries_rules_core::abilities::WEAPON_IMMUNITY_ID.into()],
    );
    let (a, d, battle) = duel(&mut s, (1, 1, 0, 0), (1, 1, 0, 0));
    set_type(&mut s, a, BREATHER);
    set_type(&mut s, d, WEAPON_IMMUNE);
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    assert!(s.units.get(&UnitId(d)).is_none(), "the breath lands");
}

/// A gaze rolls against the target's resistance with its enchantments (T-816): +20 resistance
/// puts the roll out of reach of a gaze at −10, where a plain target falls.
#[test]
fn gaze_resistance_counts_enchantments() {
    use mysteries_core::ruleset::EnchantBonus;
    for (enchanted, falls) in [(false, true), (true, false)] {
        let mut s = abilities_game();
        s.ruleset_mut().enchant_modifiers.insert(
            RESISTANCE_ENCHANT.into(),
            vec![EnchantBonus {
                stat: "resistance".into(),
                amount: 20,
            }],
        );
        let (a, d, battle) = duel(&mut s, (1, 1, 0, 0), (3, 1, 0, 0));
        set_type(&mut s, a, DEATH_GAZER);
        if enchanted {
            transact(&mut s, |tx| {
                Ok(tx.create_enchantment(Enchantment {
                    target: TargetRef::Unit(UnitId(d)),
                    caster: WizardId(0),
                    record: RESISTANCE_ENCHANT.into(),
                    upkeep: 0,
                    cost: 0,
                }))
            })
            .unwrap();
        }
        close_in(&mut s, battle, d, a);
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        assert_eq!(
            s.units.get(&UnitId(d)).is_none(),
            falls,
            "enchanted {enchanted}"
        );
    }
}

/// A gaze also reads the target's experience level resistance (T-816).
#[test]
fn gaze_resistance_counts_the_experience_level() {
    for (xp, falls) in [(0, true), (20, false)] {
        let mut s = abilities_game();
        let levels = mysteries_rules_core::combat::combat_levels_from_values(
            &[
                ("xpRegular", 20),
                ("xpVeteran", 60),
                ("xpElite", 120),
                ("level1Resistance", 20),
            ]
            .into_iter()
            .map(|(k, v)| (k.to_string(), v))
            .collect(),
        )
        .unwrap();
        mysteries_rules_core::combat::install_combat_levels(&mut s, levels);
        let (a, d, battle) = duel(&mut s, (1, 1, 0, 0), (3, 1, 0, 0));
        set_type(&mut s, a, DEATH_GAZER);
        set(&mut s, d, "core:component/experience", xp);
        // The level bonus is wiring from content, so the battle's combatant carries the record's
        // hits; the level's hits bonus is added on top when the strike lands (T-818).
        close_in(&mut s, battle, d, a);
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        assert_eq!(s.units.get(&UnitId(d)).is_none(), falls, "xp {xp}");
    }
}

/// A hero's level bonus adds hit points per figure in battle (UNT-04, HER-05, T-818): the level
/// table's `hits` bonus is wiring from content, so the combatant carries the record's hits and the
/// level's bonus is added when the strike lands.
#[test]
fn hero_level_hits_bonus_survives_a_melee_strike() {
    let mut s = abilities_game();
    let levels = mysteries_rules_core::combat::combat_levels_from_values(
        &[
            ("xpRegular", 20),
            ("xpVeteran", 60),
            ("xpElite", 120),
            ("level1Hits", 1),
        ]
        .into_iter()
        .map(|(k, v)| (k.to_string(), v))
        .collect(),
    )
    .unwrap();
    mysteries_rules_core::combat::install_combat_levels(&mut s, levels);
    let (a, d, battle) = duel(&mut s, (1, 1, 0, 0), (3, 1, 0, 0));
    set(&mut s, d, "core:component/experience", 20);
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    // The defender's level-1 hits bonus (+1) keeps it alive where a 1-hit record would fall.
    assert!(
        s.units.get(&UnitId(d)).is_some(),
        "the level hits bonus saves the defender"
    );
}

/// Regeneration heals one hit at the start of the unit's combat turn, and no lower than none
/// (CMB-10, T-816).
#[test]
fn regeneration_heals_one_hit_each_combat_turn() {
    let mut s = immunity_game();
    let (_a, d, battle) = duel(&mut s, (6, 2, 3, 0), (4, 3, 1, 0));
    set_type(&mut s, d, TROLL);
    // The defender's side acts first; it carries 2 wounds.
    s.battles
        .get_mut(&battle)
        .unwrap()
        .combatants
        .get_mut(&UnitId(d))
        .unwrap()
        .wounds = 2;
    // standard: with the front figure whole, the hit brings a lost figure back
    // (the record has 8) with all its hits but one.
    for expected in [(4, 1), (4, 0), (5, 2)] {
        transact(&mut s, |tx| {
            mysteries_rules_core::combat_spells::turn_start(tx, battle)
        })
        .unwrap();
        let c = s.battles.get(&battle).unwrap().combatants[&UnitId(d)];
        assert_eq!((c.figures, c.wounds), expected);
    }
}

/// After a battle a regenerating survivor is fully healed, and a regenerating unit of the winner
/// that fell stands up with its wounds healed; other units keep their wounds or are lost
/// (CMB-26, T-816).
#[test]
fn regeneration_heals_survivors_in_full_and_revives_the_fallen_of_a_won_battle() {
    use mysteries_core::battle::WOUNDS_KEY;
    for (record, wounded_kept, revived) in [(None, true, false), (Some(TROLL), false, true)] {
        // A wounded survivor.
        let mut s = immunity_game();
        let (a, d, battle) = duel(&mut s, (2, 3, 3, 0), (1, 1, 0, 0));
        if let Some(r) = record {
            set_type(&mut s, a, r);
        }
        let b = s.battles.get_mut(&battle).unwrap();
        b.combatants.get_mut(&UnitId(a)).unwrap().wounds = 2;
        b.combatants.remove(&UnitId(d));
        transact(&mut s, |tx| {
            mysteries_rules_core::combat::end_battle(tx, battle, 1)
        })
        .unwrap();
        let wounds = match s.units.get(&UnitId(a)).and_then(|u| u.c.get(WOUNDS_KEY)) {
            Some(Value::Int(n)) => *n,
            _ => 0,
        };
        assert_eq!(wounds == 2, wounded_kept, "survivor {record:?}");
        // A fallen unit of the winner.
        let mut s = immunity_game();
        let (a, d, battle) = duel(&mut s, (2, 3, 3, 0), (1, 1, 0, 0));
        if let Some(r) = record {
            set_type(&mut s, a, r);
        }
        let b = s.battles.get_mut(&battle).unwrap();
        b.combatants.remove(&UnitId(a));
        b.combatants.remove(&UnitId(d));
        transact(&mut s, |tx| {
            mysteries_rules_core::combat::end_battle(tx, battle, 1)
        })
        .unwrap();
        assert_eq!(
            s.units.get(&UnitId(a)).is_some(),
            revived,
            "fallen {record:?}"
        );
    }
}

/// T-812c: Chaos Surge's bonus is the `global:chaosSurge` tag of the enchantment's record.
#[test]
fn chaos_surge_reads_its_bonus_from_the_record_tag() {
    use mysteries_rules_core::combat_effects::chaos_surge_bonus;
    let mut s = abilities_game();
    s.ruleset_mut()
        .unit_realms
        .insert(KNIGHT.into(), "core:realm/chaos".into());
    s.ruleset_mut().enchant_rules.insert(
        "test:enchant/surge".into(),
        vec![("global:chaosSurge".into(), 3)],
    );
    let (a, _d, _battle) = duel(&mut s, (6, 2, 3, 0), (6, 2, 3, 0));
    set_type(&mut s, a, KNIGHT);
    assert_eq!(chaos_surge_bonus(&s, UnitId(a)), 0);
    let row = transact(&mut s, |tx| {
        Ok(tx.create_enchantment(Enchantment {
            target: TargetRef::World,
            caster: WizardId(0),
            record: "test:enchant/surge".into(),
            upkeep: 0,
            cost: 0,
        }))
    })
    .unwrap()
    .0;
    assert_eq!(chaos_surge_bonus(&s, UnitId(a)), 3, "the tagged amount");
    transact(&mut s, |tx| {
        mysteries_core::enchant::remove(tx, row, false);
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert_eq!(chaos_surge_bonus(&s, UnitId(a)), 0);
}

/// A game with a record per T-817a ability, each with the ability alone (resistance 0 or 10 for
/// the resistance-checked ones), and the immunity and Immolation constants.
fn t817a_game() -> GameState {
    use mysteries_rules_core::abilities as ab;
    let mut s = immunity_game();
    s.ruleset_mut()
        .cast_constants
        .insert("magicImmunityShields".into(), 50);
    s.ruleset_mut()
        .cast_constants
        .insert("fireImmunityShields".into(), 50);
    s.ruleset_mut()
        .cast_constants
        .insert("coldImmunityShields".into(), 50);
    s.ruleset_mut()
        .cast_constants
        .insert("poisonImmunityShields".into(), 50);
    s.ruleset_mut()
        .cast_constants
        .insert("illusionImmunityShields".into(), 50);
    s.ruleset_mut()
        .cast_constants
        .insert("immolationDamage".into(), 4);
    for (record, ability, resistance) in [
        ("t:magic-immune", ab::MAGIC_IMMUNITY_ID, 0),
        ("t:illusion", ab::ILLUSION_ID, 0),
        ("t:illusion-immune", ab::ILLUSION_IMMUNITY_ID, 0),
        ("t:true-sight", ab::TRUE_SIGHT_ID, 0),
        ("t:invisible", ab::INVISIBILITY_ID, 0),
        ("t:fear", ab::CAUSE_FEAR_ID, 0),
        ("t:immolation", ab::IMMOLATION_ID, 0),
        ("t:fire-immune", ab::FIRE_IMMUNITY_ID, 0),
        ("t:cold-immune", ab::COLD_IMMUNITY_ID, 0),
        ("t:touch", ab::DEATH_TOUCH_ID, 0),
        ("t:flyer", ab::FLYING_ID, 0),
        ("t:brave", ab::MAGIC_IMMUNITY_ID, 10),
        ("t:weak", "t:none", 0),
        ("t:poison-immune", ab::POISON_IMMUNITY_ID, 0),
        ("t:seer", ab::TRUE_SIGHT_ID, 0),
    ] {
        let r = s.ruleset_mut();
        r.unit_profiles.insert(
            record.into(),
            UnitProfile {
                figures: 8,
                hits: 1,
                resistance,
                ..Default::default()
            },
        );
        r.unit_abilities.insert(record.into(), vec![ability.into()]);
    }
    let r = s.ruleset_mut();
    r.unit_abilities.insert("t:weak".into(), vec![]);
    r.unit_abilities.insert("t:brave".into(), vec![]);
    s
}

fn magic_shot(s: &mut GameState, unit: u32) {
    transact(s, |tx| {
        UnitWriter::new(tx, UnitId(unit))
            .set_component("combat.rangedMagic".into(), Value::Bool(true));
        Ok(())
    })
    .unwrap();
}

/// Magic Immunity: 50 shields against a magic shot, none against a normal missile (CMB-25, T-817a).
#[test]
fn magic_immunity_blocks_magic_shots_only() {
    for (record, magic, expected) in [
        ("t:weak", true, (6, 2)),
        ("t:magic-immune", true, (6, 8)),
        ("t:magic-immune", false, (6, 2)),
    ] {
        let mut s = t817a_game();
        let (a, d, battle) = typed_duel(&mut s, ARCHER, Some(record));
        if magic {
            magic_shot(&mut s, a);
        }
        act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
        act(&mut s, 0, battle, Act::Ranged { unit: a, target: d }).unwrap();
        assert_eq!(
            figures_after(&s, battle, a, d),
            expected,
            "{record} {magic}"
        );
    }
}

/// Elemental and Illusion immunity apply only to their matching attack element (-p3): a
/// magic shot carries no element, so Fire / Cold / Poison / Illusion Immunity grant no shields
/// against it, and only Magic Immunity (magicImmunityShields) guards a magic shot (CMB-10, CMB-25).
#[test]
fn elemental_and_illusion_immunities_do_not_guard_elementless_magic() {
    for record in [
        "t:fire-immune",
        "t:cold-immune",
        "t:poison-immune",
        "t:illusion-immune",
    ] {
        let mut s = t817a_game();
        let (a, d, battle) = typed_duel(&mut s, ARCHER, Some(record));
        magic_shot(&mut s, a);
        act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
        act(&mut s, 0, battle, Act::Ranged { unit: a, target: d }).unwrap();
        assert_eq!(
            figures_after(&s, battle, a, d),
            (6, 2),
            "{record} must not shield an elementless magic shot"
        );
    }
    // Magic Immunity still guards the magic shot.
    let mut s = t817a_game();
    let (a, d, battle) = typed_duel(&mut s, ARCHER, Some("t:magic-immune"));
    magic_shot(&mut s, a);
    act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
    act(&mut s, 0, battle, Act::Ranged { unit: a, target: d }).unwrap();
    assert_eq!(
        figures_after(&s, battle, a, d),
        (6, 8),
        "magic immunity still blocks the magic shot"
    );
}

/// A game with the breath records of `breath_game` on top of `t817a_game` (fire immunity and its
/// 50 shields included).
fn breath_immunity_game() -> GameState {
    let mut s = t817a_game();
    for (record, ability) in [(BREATHER, BREATH_ID), (LIGHTNER, LIGHTNING_BREATH_ID)] {
        let r = s.ruleset_mut();
        r.unit_profiles.insert(
            record.into(),
            UnitProfile {
                figures: 1,
                hits: 1,
                ..Default::default()
            },
        );
        r.unit_abilities.insert(record.into(), vec![ability.into()]);
        r.unit_ability_values
            .entry(record.into())
            .or_default()
            .insert(ability.into(), 1);
    }
    s
}

/// Fire immunity guards the matching element only (-p3, CMB-10): a fire breath meets its
/// 50 shields and is fully blocked, while an elementless lightning breath lands on the same
/// fire-immune defender.
#[test]
fn fire_immunity_blocks_fire_breath_but_not_lightning_breath() {
    for (record, blocked) in [(BREATHER, true), (LIGHTNER, false)] {
        let mut s = breath_immunity_game();
        let (a, d, battle) = duel(&mut s, (1, 1, 0, 0), (8, 1, 0, 0));
        set_type(&mut s, a, record);
        set_type(&mut s, d, "t:fire-immune");
        close_in(&mut s, battle, d, a);
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        let after = figures_after(&s, battle, a, d).1;
        assert_eq!(
            after,
            if blocked { 8 } else { 7 },
            "{record}: the fire immunity shields the matching element only"
        );
    }
}

/// A swimming unit is not a flyer (-p3, CMB-07): it carries the shared
/// swimming-sailing-flying record like the Reptilians, but ground melee reaches it. A genuine
/// flyer (flying movement profile) is still untargetable by ground melee.
#[test]
fn swimming_units_are_fightable_in_ground_melee_but_flyers_are_not() {
    const SWIMMER: &str = "test:unit/swimmer";
    const FLYER: &str = "test:unit/flier";
    for (record, meleeable) in [(SWIMMER, true), (FLYER, false)] {
        let mut s = t817a_game();
        for (rec, profile, ability) in [
            (
                SWIMMER,
                "swimming",
                Some(mysteries_rules_core::abilities::FLYING_ID),
            ),
            (FLYER, "flying", None),
        ] {
            let r = s.ruleset_mut();
            r.unit_profiles.insert(
                rec.into(),
                UnitProfile {
                    figures: 8,
                    hits: 1,
                    ..Default::default()
                },
            );
            r.unit_movement.insert(
                rec.into(),
                mysteries_core::ruleset::UnitMovement {
                    profile: profile.into(),
                    capacity: 0,
                    moves: None,
                },
            );
            r.unit_abilities
                .insert(rec.into(), vec![ability.unwrap_or("test:unit/none").into()]);
        }
        let (a, d, battle) = duel(&mut s, (8, 1, 3, 0), (8, 1, 3, 0));
        set_type(&mut s, d, record);
        close_in(&mut s, battle, d, a);
        let strike = act(&mut s, 0, battle, Act::Melee { unit: a, target: d });
        assert_eq!(
            strike.is_ok(),
            meleeable,
            "{record}: ground melee reach follows the flyer rules"
        );
    }
}

/// The defender's counter-strike carries its melee specials (-p3, CMB-10): its Poison
/// wounds the attacker, its Death Touch kills a hit of the attacker that fails its resistance,
/// its Armour Piercing halves the attacker's defence and its Cause Fear costs the attacker its
/// strike — each with the same immunities as the attacker's own steps.
#[test]
fn counter_attacks_apply_the_defenders_melee_specials() {
    use mysteries_rules_core::abilities as ab;
    const POISONER: &str = "t:counter-poisoner";
    const TOUCHER: &str = "t:counter-touch";
    const PIERCER: &str = "t:counter-piercer";
    let setup = |s: &mut GameState, record: &str, ability: &str, n: u32| {
        let r = s.ruleset_mut();
        r.unit_profiles.insert(
            record.into(),
            UnitProfile {
                figures: 8,
                hits: 1,
                ..Default::default()
            },
        );
        r.unit_abilities.insert(record.into(), vec![ability.into()]);
        r.unit_ability_values
            .entry(record.into())
            .or_default()
            .insert(ability.into(), n);
    };

    // Poison on the defender: the attacker that has no Poison Immunity takes n wounds from the
    // failed resistance rolls (its resistance is 0, so all n rolls fail). With Poison Immunity
    // the counter poison is stopped. The attacker strikes with two figures of melee 3; the
    // defender (8 figures, 1 hit, no melee) survives with two.
    for (attacker_record, wounds) in [(None, 3u8), (Some("t:poison-immune"), 0u8)] {
        let mut s = t817a_game();
        setup(&mut s, POISONER, ab::POISON_ID, 3);
        let (a, d, battle) = duel(&mut s, (2, 4, 3, 0), (8, 1, 0, 0));
        if let Some(rec) = attacker_record {
            set_type(&mut s, a, rec);
        }
        set_type(&mut s, d, POISONER);
        close_in(&mut s, battle, d, a);
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        let attacker = s.battles.get(&battle).unwrap().combatants[&UnitId(a)];
        assert_eq!(
            attacker.wounds, wounds,
            "{attacker_record:?}: the defender's counter poison wounds the attacker"
        );
    }

    // Death Touch on the defender: the attacker (resistance 0) fails the resistance and loses a
    // hit of the counter (the defender stands with one hit per figure).
    {
        let mut s = t817a_game();
        setup(&mut s, TOUCHER, ab::DEATH_TOUCH_ID, 0);
        let (a, d, battle) = duel(&mut s, (2, 4, 3, 0), (8, 1, 0, 0));
        set_type(&mut s, d, TOUCHER);
        close_in(&mut s, battle, d, a);
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        // The touch takes one figure's full hits (four) from the attacker: one of its two figures
        // falls to the counter.
        assert_eq!(
            figures_after(&s, battle, a, d).0,
            1,
            "the defender's Death Touch fells a figure of the attacker"
        );
    }

    // Armour Piercing on the defender: the counter strike meets half the attacker's defence.
    // At 100% chances every point rolls through, so the wounds differ exactly by the halving.
    for (record, wounds) in [(PIERCER, 5u8), ("t:weak", 3u8)] {
        let mut s = t817a_game();
        setup(&mut s, PIERCER, ab::ARMOUR_PIERCING_ID, 0);
        let (a, d, battle) = duel(&mut s, (1, 10, 0, 4), (1, 1, 7, 0));
        set_type(&mut s, d, record);
        close_in(&mut s, battle, d, a);
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        let attacker = s.battles.get(&battle).unwrap().combatants[&UnitId(a)];
        assert_eq!(
            attacker.wounds, wounds,
            "{record}: the defender's Armour Piercing halves the attacker's defence"
        );
    }

    // Cause Fear on the defender: the attacker fails its resistance and loses its whole strike,
    // so the defender takes no wounds; without the fear the attacker's six hits land.
    for (record, defender_figures) in [("t:fear", 8u8), ("t:weak", 2u8)] {
        let mut s = t817a_game();
        let (a, d, battle) = duel(&mut s, (2, 4, 3, 0), (8, 1, 0, 0));
        set_type(&mut s, d, record);
        close_in(&mut s, battle, d, a);
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        assert_eq!(
            figures_after(&s, battle, a, d).1,
            defender_figures,
            "{record}: the defender's Cause Fear costs the attacker its strike"
        );
    }
}

/// Illusion ignores armour unless the target holds Illusion Immunity or True Sight (CMB-10, T-817a).
#[test]
fn illusion_ignores_armour_unless_the_target_sees_through_it() {
    for (attacker, defender, falls) in [
        ("t:weak", "t:weak", false),
        ("t:illusion", "t:weak", true),
        ("t:illusion", "t:illusion-immune", false),
        ("t:illusion", "t:true-sight", false),
    ] {
        let mut s = t817a_game();
        let (a, d, battle) = duel(&mut s, (1, 1, 3, 0), (3, 1, 0, 3));
        set_type(&mut s, a, attacker);
        set_type(&mut s, d, defender);
        close_in(&mut s, battle, d, a);
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        assert_eq!(
            s.units.get(&UnitId(d)).is_none(),
            falls,
            "{attacker} vs {defender}"
        );
    }
}

/// An invisible target cannot be shot unless the shooter has True Sight or Illusion Immunity (CMB-11).
#[test]
fn invisibility_hides_a_target_from_ranged_attacks() {
    for (extra, shoots) in [
        (None, false),
        (
            Some(mysteries_rules_core::abilities::TRUE_SIGHT_ID),
            true,
        ),
        (
            Some(mysteries_rules_core::abilities::ILLUSION_IMMUNITY_ID),
            true,
        ),
    ] {
        let mut s = t817a_game();
        if let Some(id) = extra {
            s.ruleset_mut()
                .unit_abilities
                .insert(ARCHER.into(), vec![id.into()]);
        }
        let (a, d, battle) = typed_duel(&mut s, ARCHER, Some("t:invisible"));
        act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
        let r = act(&mut s, 0, battle, Act::Ranged { unit: a, target: d });
        if shoots {
            r.unwrap();
            assert_eq!(figures_after(&s, battle, a, d), (6, 2), "{extra:?}");
        } else {
            assert_eq!(r, Err(Reject::NotAnEnemy(d)), "{extra:?}");
            assert_eq!(figures_after(&s, battle, a, d), (6, 8));
        }
    }
}

/// Cause Fear: a target whose resistance roll fails loses its melee strike; one that cannot fail
/// strikes back and fells the 1-figure attacker (CMB-10, CMB-25, T-817a).
#[test]
fn cause_fear_takes_the_counter_strike_from_a_target_that_fails_its_roll() {
    for (defender, attacker_survives) in [("t:weak", true), ("t:brave", false)] {
        let mut s = t817a_game();
        let (a, d, battle) = duel(&mut s, (1, 1, 0, 0), (3, 1, 3, 0));
        set_type(&mut s, a, "t:fear");
        set_type(&mut s, d, defender);
        close_in(&mut s, battle, d, a);
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        assert_eq!(
            s.units.get(&UnitId(a)).is_some(),
            attacker_survives,
            "{defender}"
        );
    }
}

/// Immolation burns the fighter for 4 hits on melee engagement, Fire Immunity prevents it (CMB-10).
#[test]
fn immolation_burns_the_enemy_in_melee_unless_it_is_fire_immune() {
    for (enemy, figures) in [("t:weak", 2), ("t:fire-immune", 6)] {
        let mut s = t817a_game();
        let (a, d, battle) = duel(&mut s, (6, 1, 0, 0), (3, 1, 0, 0));
        set_type(&mut s, a, enemy);
        set_type(&mut s, d, "t:immolation");
        close_in(&mut s, battle, d, a);
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        assert_eq!(figures_after(&s, battle, a, d).0, figures, "{enemy}");
    }
}

/// Death Touch: a target failing its resistance roll loses one figure's hits (CMB-10, CMB-25).
#[test]
fn death_touch_kills_a_figure_when_the_resistance_roll_fails() {
    for (defender, left) in [("t:weak", 3), ("t:brave", 4)] {
        let mut s = t817a_game();
        let (a, d, battle) = duel(&mut s, (1, 1, 0, 0), (4, 2, 0, 0));
        set_type(&mut s, a, "t:touch");
        set_type(&mut s, d, defender);
        close_in(&mut s, battle, d, a);
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        assert_eq!(figures_after(&s, battle, a, d).1, left, "{defender}");
    }
}

/// A flyer cannot be struck in melee by a ground-only unit, but a flyer can strike it (CMB-07).
#[test]
fn ground_units_cannot_melee_a_flyer() {
    for (attacker, ok) in [("t:weak", false), ("t:flyer", true)] {
        let mut s = t817a_game();
        let (a, d, battle) = duel(&mut s, (1, 1, 3, 0), (3, 1, 0, 0));
        set_type(&mut s, a, attacker);
        set_type(&mut s, d, "t:flyer");
        close_in(&mut s, battle, d, a);
        let r = act(&mut s, 0, battle, Act::Melee { unit: a, target: d });
        assert_eq!(r.is_ok(), ok, "{attacker}");
        if !ok {
            assert_eq!(r, Err(Reject::NotAnEnemy(d)));
        }
    }
}

/// (CMB-12): a flying attacker gains no defence from the walls — the wall bonus belongs
/// to the defending side (see the battlefields tests), so a flyer striking a walled defender
/// fares exactly like one striking in the open, and the `wallsFlyerBonus` constant never leaks
/// to the attacker.
#[test]
fn a_flying_attacker_gains_no_defence_from_the_walls() {
    let lost = |attacker: &str, wall: bool| {
        let mut s = t817a_game();
        s.ruleset_mut()
            .cast_constants
            .insert("wallsFlyerBonus".into(), 3);
        let (a, d, battle) = duel(&mut s, (8, 6, 4, 0), (8, 6, 4, 0));
        set_type(&mut s, a, attacker);
        set_type(&mut s, d, "t:weak");
        close_in(&mut s, battle, d, a);
        if wall {
            let b = s.battles.get_mut(&battle).unwrap();
            let at = b.combatants.get(&UnitId(d)).unwrap().at;
            assert!(b.field.set_wall(at, true));
        }
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        figures_after(&s, battle, a, d)
    };
    // Same dice each run: the wall gives the flyer nothing.
    let (fly_open, _) = lost("t:flyer", false);
    let (fly_wall, _) = lost("t:flyer", true);
    assert_eq!(fly_wall, fly_open, "{fly_wall} vs {fly_open}");
    // A walker is untouched either way.
    assert_eq!(lost("t:weak", false), lost("t:weak", true));
}

/// A hostile spell cannot target an invisible unit unless the caster's unit has True Sight or
/// Illusion Immunity (CMB-11, T-817a).
#[test]
fn invisibility_hides_a_target_from_hostile_spells() {
    use mysteries_rules_core::abilities::{ILLUSION_IMMUNITY_ID, TRUE_SIGHT_ID};
    use mysteries_rules_core::combat_spell::CombatEffect;
    use mysteries_rules_core::combat_spells::{apply, Cast};
    for (target, caster_sees, hit) in [
        ("t:weak", false, true),
        ("t:invisible", false, false),
        ("t:invisible", true, true),
    ] {
        let mut s = t817a_game();
        let (a, d, battle) = duel(&mut s, (4, 1, 3, 0), (4, 1, 3, 0));
        set_type(&mut s, d, target);
        if caster_sees {
            for ability in [TRUE_SIGHT_ID, ILLUSION_IMMUNITY_ID] {
                s.ruleset_mut()
                    .unit_abilities
                    .insert("t:seer".into(), vec![ability.into()]);
                set_type(&mut s, a, "t:seer");
                let r = cast_at(&mut s, battle, a, d);
                assert!(r.is_ok(), "{ability}");
            }
            continue;
        }
        let r = cast_at(&mut s, battle, a, d);
        assert_eq!(r.is_ok(), hit, "{target}");
        if !hit {
            assert_eq!(r, Err(Reject::NotAnEnemy(d)));
        }
    }

    fn cast_at(s: &mut GameState, battle: BattleId, a: u32, d: u32) -> Result<(), Reject> {
        transact(s, |tx| {
            let c = Cast {
                battle,
                caster: WizardId(1),
                unit: UnitId(a),
                spell: "t:spell",
                base: 5,
                extra: 0,
                target: Some(UnitId(d)),
            };
            apply(tx, &c, &CombatEffect::Damage(5)).map(|_| ())
        })
        .map(|_| ())
    }
}

/// `legal_acts` never lists a ground melee against a flyer — the act the core rules
/// would refuse at apply time — while a flyer may still melee a ground unit.
#[test]
fn legal_acts_gate_melee_on_flying() {
    let mut s = t817a_game();
    let (a, d, battle) = typed_duel(&mut s, "t:weak", Some("t:flyer"));
    close_in(&mut s, battle, d, a);
    let acts = mysteries_core::battle::legal_acts(&s, SeatId(0), battle);
    assert!(
        !acts.contains(&Act::Melee { unit: a, target: d }),
        "ground attacker lists a melee against a flyer: {acts:?}"
    );
    let mut s = t817a_game();
    let (a, d, battle) = typed_duel(&mut s, "t:flyer", Some("t:weak"));
    close_in(&mut s, battle, d, a);
    let acts = mysteries_core::battle::legal_acts(&s, SeatId(0), battle);
    assert!(
        acts.contains(&Act::Melee { unit: a, target: d }),
        "a flyer may melee a ground unit: {acts:?}"
    );
}

/// `legal_acts` never lists a ranged shot at an invisible target (CMB-11), while a
/// visible foe is still shot.
#[test]
fn legal_acts_gate_ranged_on_invisibility() {
    let mut s = t817a_game();
    let (a, d, battle) = typed_duel(&mut s, ARCHER, Some("t:invisible"));
    act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
    let acts = mysteries_core::battle::legal_acts(&s, SeatId(0), battle);
    assert!(
        !acts.contains(&Act::Ranged { unit: a, target: d }),
        "a shot at an invisible target is listed: {acts:?}"
    );
    let mut s = t817a_game();
    let (a, d, battle) = typed_duel(&mut s, ARCHER, Some("t:weak"));
    act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
    let acts = mysteries_core::battle::legal_acts(&s, SeatId(0), battle);
    assert!(
        acts.contains(&Act::Ranged { unit: a, target: d }),
        "a shot at a visible target is missing: {acts:?}"
    );
}

#[test]
fn neutral_ground_guardian_skips_flying_player_unit_on_done() {
    let mut s = t817a_game();
    let a = spawn(&mut s, 0, 3, 5);
    let d = spawn(&mut s, 1, 5, 5);
    set_type(&mut s, a, "t:flyer");
    set_type(&mut s, d, "t:weak");
    let wiz = s.units.get(&UnitId(a)).unwrap().owner;
    let (events, _) = mysteries_core::tx::transact(&mut s, |tx| {
        mysteries_core::state::UnitWriter::new(tx, UnitId(d)).set_owner(None);
        mysteries_core::battle::start(
            tx,
            t(5, 5),
            mysteries_core::state::BattleKind::Field,
            (wiz, vec![UnitId(a)]),
            (None, vec![UnitId(d)]),
        )
    })
    .unwrap();
    let battle = events
        .iter()
        .find_map(|(k, _)| match k {
            EventKind::BattleStarted { battle, .. } => Some(BattleId(*battle)),
            _ => None,
        })
        .expect("battle started");
    // Player ends turn with Done; neutral ground guardian cannot attack flyer and must skip cleanly.
    act(&mut s, 0, battle, Act::Done { unit: a }).unwrap();
    let b = s.battles.get(&battle).expect("battle continues");
    assert!(b.combatants.contains_key(&UnitId(a)));
    assert!(b.combatants.contains_key(&UnitId(d)));
}

#[test]
fn neutral_ranged_guardian_shoots_on_its_turn() {
    let mut s = t817a_game();
    let a = spawn(&mut s, 0, 3, 5);
    let d = spawn(&mut s, 1, 5, 5);
    set_type(&mut s, a, "t:weak");
    set_type(&mut s, d, ARCHER);
    let wiz = s.units.get(&UnitId(a)).unwrap().owner;
    let (events, _) = mysteries_core::tx::transact(&mut s, |tx| {
        mysteries_core::state::UnitWriter::new(tx, UnitId(d)).set_owner(None);
        mysteries_core::battle::start(
            tx,
            t(5, 5),
            mysteries_core::state::BattleKind::Field,
            (wiz, vec![UnitId(a)]),
            (None, vec![UnitId(d)]),
        )
    })
    .unwrap();
    let battle = events
        .iter()
        .find_map(|(k, _)| match k {
            EventKind::BattleStarted { battle, .. } => Some(BattleId(*battle)),
            _ => None,
        })
        .expect("battle started");
    let ammo_before = s.battles.get(&battle).unwrap().combatants[&UnitId(d)].ammo;
    assert!(ammo_before > 0);
    act(&mut s, 0, battle, Act::Done { unit: a }).unwrap();
    let ammo_after = s
        .battles
        .get(&battle)
        .and_then(|b| b.combatants.get(&UnitId(d)))
        .map(|c| c.ammo);
    assert_eq!(ammo_after, Some(ammo_before - 1));
}

#[test]
fn winning_ship_advances_its_embarked_passengers_to_target_tile() {
    let mut s = t817a_game();
    let ship_type = "t:ship";
    let land_type = "t:passenger";
    let att_ship = spawn(&mut s, 0, 4, 5);
    let passenger = spawn(&mut s, 0, 4, 5);
    let def_ship = spawn(&mut s, 1, 5, 5);
    s.ruleset_mut()
        .unit_profiles
        .insert(ship_type.into(), UnitProfile::default());
    s.ruleset_mut()
        .unit_profiles
        .insert(land_type.into(), UnitProfile::default());
    set_type(&mut s, att_ship, ship_type);
    set_type(&mut s, passenger, land_type);
    set_type(&mut s, def_ship, ship_type);
    profile(&mut s, att_ship, 1, 20, 10, 10);
    profile(&mut s, passenger, 1, 2, 1, 1);
    profile(&mut s, def_ship, 1, 20, 10, 10);
    s.ruleset_mut().unit_movement.insert(
        ship_type.into(),
        mysteries_core::ruleset::UnitMovement {
            profile: mysteries_core::transport::SAILING.into(),
            capacity: 4,
            moves: Some(8),
        },
    );

    let att_wiz = s.units.get(&UnitId(att_ship)).unwrap().owner;
    let def_wiz = s.units.get(&UnitId(def_ship)).unwrap().owner;
    let (events, _) = transact(&mut s, |tx| {
        UnitWriter::new(tx, UnitId(passenger)).set_component(
            mysteries_core::transport::TRANSPORT.into(),
            Value::Int(i64::from(att_ship)),
        );
        mysteries_core::battle::start(
            tx,
            t(5, 5),
            mysteries_core::state::BattleKind::Field,
            (def_wiz, vec![UnitId(def_ship)]),
            (att_wiz, vec![UnitId(att_ship)]),
        )
    })
    .unwrap();
    let battle = events
        .iter()
        .find_map(|(k, _)| match k {
            EventKind::BattleStarted { battle, .. } => Some(BattleId(*battle)),
            _ => None,
        })
        .unwrap();
    // Defender flees so attacker wins and advances to (5, 5).
    act(&mut s, 1, battle, Act::Flee { unit: def_ship }).unwrap();
    assert!(s.battles.get(&battle).is_none());
    assert_eq!(
        mysteries_core::units::tile_of(s.units.get(&UnitId(att_ship)).unwrap()),
        t(5, 5)
    );
    assert_eq!(
        mysteries_core::units::tile_of(s.units.get(&UnitId(passenger)).unwrap()),
        t(5, 5),
        "embarked passenger advances with winning ship"
    );
}

#[test]
fn sinking_ship_drowns_its_embarked_passengers_instead_of_boarding_enemy_ship() {
    let mut s = t817a_game();
    let ship_type = "t:ship";
    let land_type = "t:passenger";
    let att_ship = spawn(&mut s, 0, 4, 5);
    let passenger = spawn(&mut s, 0, 4, 5);
    let def_ship = spawn(&mut s, 1, 5, 5);
    s.ruleset_mut()
        .unit_profiles
        .insert(ship_type.into(), UnitProfile::default());
    s.ruleset_mut()
        .unit_profiles
        .insert(land_type.into(), UnitProfile::default());
    set_type(&mut s, att_ship, ship_type);
    set_type(&mut s, passenger, land_type);
    set_type(&mut s, def_ship, ship_type);
    profile(&mut s, att_ship, 1, 20, 10, 10);
    profile(&mut s, passenger, 1, 2, 1, 1);
    profile(&mut s, def_ship, 1, 20, 10, 10);
    s.ruleset_mut().unit_movement.insert(
        ship_type.into(),
        mysteries_core::ruleset::UnitMovement {
            profile: mysteries_core::transport::SAILING.into(),
            capacity: 4,
            moves: Some(8),
        },
    );

    let att_wiz = s.units.get(&UnitId(att_ship)).unwrap().owner;
    let def_wiz = s.units.get(&UnitId(def_ship)).unwrap().owner;
    let (events, _) = transact(&mut s, |tx| {
        UnitWriter::new(tx, UnitId(passenger)).set_component(
            mysteries_core::transport::TRANSPORT.into(),
            Value::Int(i64::from(att_ship)),
        );
        mysteries_core::battle::start(
            tx,
            t(5, 5),
            mysteries_core::state::BattleKind::Field,
            (def_wiz, vec![UnitId(def_ship)]),
            (att_wiz, vec![UnitId(att_ship)]),
        )
    })
    .unwrap();
    let battle = events
        .iter()
        .find_map(|(k, _)| match k {
            EventKind::BattleStarted { battle, .. } => Some(BattleId(*battle)),
            _ => None,
        })
        .unwrap();
    // Attacker (side 1) flees / loses: set att_ship dead via flee on side 1? Wait: flee kills or retreats!
    // Use DebugOp or 1-HP ship: let's have att_ship die by setting its HP to 1 and letting def_ship strike it.
    let mut c = s.battles.get(&battle).unwrap().combatants[&UnitId(att_ship)];
    c.figures = 0;
    transact(&mut s, |tx| {
        tx.update::<mysteries_core::state::Battle, _>(&battle, |b| {
            b.combatants.insert(UnitId(att_ship), c);
        });
        Ok(((), Vec::<()>::new()))
    })
    .unwrap();
    // End turn so battle end check triggers defender win with att_ship dead.
    act(&mut s, 1, battle, Act::Done { unit: def_ship }).unwrap();
    assert!(s.battles.get(&battle).is_none(), "battle ended");
    assert!(
        s.units.get(&UnitId(att_ship)).is_none(),
        "attacking ship sank"
    );
    assert!(
        s.units.get(&UnitId(passenger)).is_none(),
        "embarked passenger drowned with its sinking ship"
    );
}
