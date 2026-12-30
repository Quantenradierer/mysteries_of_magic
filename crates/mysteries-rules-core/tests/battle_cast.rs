//! T-600: a battle cast command runs the core cast rule. The caster pays the spell's combat cost
//! in mana, the unit spends its strike, and a rival's Counter Magic on the battle's tile stops the
//! spell (MAG-16). Commands go through `apply_envelope`, as in the other battle tests.
use crate::common::{act, profile, run, spawn, t};

use mysteries_combat::Act;
use mysteries_core::ruleset::Ruleset;
use mysteries_core::state::{
    BattleKind, City, Components, Enchantment, GameState, SeatController, TargetRef, UnitWriter,
    WizardWriter, OWNER,
};
use mysteries_core::tx::transact;
use mysteries_core::units::WALKING;
use mysteries_core::{Command, EventKind, Reject};
use mysteries_map::path::CostTable;
use mysteries_map::MapState;
use mysteries_rules_core::defense::{set_counter_pool, set_ward};
use mysteries_rules_core::setup::FORTRESS;
use mysteries_std::ids::{BattleId, SeatId, WizardId};
use mysteries_std::value::Value;

const PLAIN: u8 = 0;
const SPELL: &str = "test:spell/fire-bolt";
const COUNTER: &str = "test:spell/counter-magic";
const COST: i64 = 10;
const STRONG: i64 = 1_000_000;

/// Two seats with a wizard each (seat 0 attacks, seat 1 defends), the core rules installed, and
/// the test spell's combat cost in the ruleset. Seat 0's wizard has its fortress at (0, 0), five
/// tiles from the battle at (5, 5): the 1 to 5 tile band (MAG-11), so the cost is the combat cost.
fn game() -> GameState {
    game_with(Some((0, 0)))
}

/// As [`game`], with seat 0's fortress at `fortress` (none for a banished wizard).
fn game_with(fortress: Option<(u16, u16)>) -> GameState {
    let mut s = GameState::new_debug(7, 60, 40);
    s.map = MapState::with_seats(s.map.planes.clone(), 2).unwrap();
    let mut costs = CostTable::default();
    costs.set(WALKING, PLAIN, 2);
    *s.ruleset_mut() = Ruleset {
        move_costs: costs,
        max_stack: 9,
        vision_radius: 2,
        move_points: 60,
        battle_width: 21,
        battle_height: 22,
        combat_base_chance: 30,
        combat_min_chance: 10,
        ..Default::default()
    };
    mysteries_rules_core::install(&mut s);
    s.ruleset_mut()
        .combat_spell_costs
        .insert(SPELL.into(), COST);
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
    for seat in 0..2 {
        for spell in [
            SPELL,
            COUNTER,
            "test:spell/bolt",
            "test:spell/field",
            "test:spell/kill",
            "test:spell/life-50",
            "test:spell/skin",
            "test:spell/unknown",
        ] {
            learn(&mut s, seat, spell);
        }
    }
    if let Some((x, y)) = fortress {
        let owner = i64::from(wizard(&s, 0).0);
        let mut c = Components::new();
        c.insert(OWNER.into(), Value::Int(owner));
        c.insert(FORTRESS.into(), Value::Int(1));
        transact(&mut s, |tx| {
            tx.create_city(City { x, y, c });
            Ok::<(), Reject>(())
        })
        .unwrap();
    }
    s
}

fn wizard(s: &GameState, seat: u32) -> WizardId {
    crate::common::wizard_of(s, seat)
}

fn mana(s: &GameState, seat: u32) -> i64 {
    s.wizards.get(&wizard(s, seat)).unwrap().mana
}

fn set_mana(s: &mut GameState, seat: u32, amount: i64) {
    let w = wizard(s, seat);
    transact(s, |tx| {
        WizardWriter::new(tx, w).set_mana(amount);
        Ok::<(), Reject>(())
    })
    .unwrap();
}

/// A battle at (5, 5) with the attacker (seat 0) to act: the defender passes its phase first.
/// Returns the attacker, the battle and the battle's tile.
fn attack(s: &mut GameState) -> (u32, BattleId) {
    let a = spawn(s, 0, 3, 5);
    let d = spawn(s, 1, 5, 5);
    profile(s, a, 1, 10, 1, 1);
    profile(s, d, 1, 10, 1, 1);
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
    act(s, 1, battle, Act::Done { unit: d }).unwrap();
    (a, battle)
}

/// The seat's wizard learns `spell`: a battle cast needs it in the spellbook (T-814).
fn learn(s: &mut GameState, seat: u32, spell: &str) {
    let w = wizard(s, seat);
    let mut known = s.wizards.get(&w).unwrap().known.clone();
    known.insert(spell.into());
    transact(s, |tx| {
        WizardWriter::new(tx, w).set_known(known);
        Ok::<(), Reject>(())
    })
    .unwrap();
}

fn cast(
    s: &mut GameState,
    seat: u32,
    battle: BattleId,
    unit: u32,
    spell: &str,
) -> Result<mysteries_core::Outcome, Reject> {
    learn(s, seat, spell);
    run(
        s,
        seat,
        Command::BattleCast {
            battle: battle.0,
            unit,
            spell: spell.into(),
            target: None,
            extra_mana: 0,
        },
    )
}

#[test]
fn a_cast_pays_the_combat_cost_and_spends_the_strike() {
    let mut s = game();
    set_mana(&mut s, 0, 50);
    let (a, battle) = attack(&mut s);
    let out = cast(&mut s, 0, battle, a, SPELL).unwrap();
    assert_eq!(mana(&s, 0), 50 - COST);
    assert!(out
        .events
        .iter()
        .any(|e| matches!(e.kind, EventKind::BattleActed { unit, .. } if unit == a)));
    assert!(!out
        .events
        .iter()
        .any(|e| matches!(e.kind, EventKind::SpellCountered { .. })));
    let combatant = s.battles.get(&battle).unwrap().combatants[&mysteries_std::ids::UnitId(a)];
    assert!(
        !combatant.struck,
        "a wizard cast through a normal unit does not spend the unit's strike"
    );
    // Casting again this turn is refused as AlreadyCast, and the refusal changes nothing.
    assert_eq!(
        cast(&mut s, 0, battle, a, SPELL).unwrap_err(),
        Reject::AlreadyCast(a)
    );
    assert_eq!(mana(&s, 0), 50 - COST);
}

#[test]
fn a_spell_without_a_combat_cost_is_refused_and_changes_nothing() {
    let mut s = game();
    set_mana(&mut s, 0, 50);
    let (a, battle) = attack(&mut s);
    let before = s.clone();
    assert_eq!(
        cast(&mut s, 0, battle, a, "test:spell/unknown").unwrap_err(),
        Reject::NoCombatSpell("test:spell/unknown".into())
    );
    assert_eq!(s, before);
}

#[test]
fn a_short_caster_cannot_cast_and_nothing_changes() {
    let mut s = game();
    set_mana(&mut s, 0, COST - 1);
    let (a, battle) = attack(&mut s);
    let before = s.clone();
    assert!(matches!(
        cast(&mut s, 0, battle, a, SPELL).unwrap_err(),
        Reject::InsufficientMana { .. }
    ));
    assert_eq!(s, before);
}

#[test]
fn a_rivals_counter_magic_on_the_battle_tile_stops_the_cast() {
    let mut s = game();
    set_mana(&mut s, 0, 50);
    s.ruleset_mut().counter_magic_record = COUNTER.into();
    let (a, battle) = attack(&mut s);
    let site = s.battles.get(&battle).unwrap().site;
    let rival = wizard(&s, 1);
    transact(&mut s, |tx| {
        let id = tx.create_enchantment(Enchantment {
            target: TargetRef::Tile(site),
            caster: rival,
            record: COUNTER.into(),
            upkeep: 0,
            cost: 100,
        });
        set_counter_pool(tx, id, STRONG);
        Ok::<_, Reject>(())
    })
    .unwrap();
    let out = cast(&mut s, 0, battle, a, SPELL).unwrap();
    assert!(out
        .events
        .iter()
        .any(|e| matches!(e.kind, EventKind::SpellCountered { .. })));
    // The mana stays spent even when the spell is countered.
    assert_eq!(mana(&s, 0), 50 - COST);
}

/// A battle at (5, 5) with two attackers (units `a` and `b`, one stack) against the defender `d`.
/// The defender passes its phase first, so the attacker acts. Returns `(a, b, d, battle)`.
fn attack_pair(s: &mut GameState) -> (u32, u32, u32, BattleId) {
    let a = spawn(s, 0, 3, 5);
    let b = spawn(s, 0, 3, 5);
    let d = spawn(s, 1, 5, 5);
    profile(s, a, 1, 10, 1, 1);
    profile(s, b, 1, 10, 1, 1);
    profile(s, d, 1, 10, 1, 1);
    let out = run(
        s,
        0,
        Command::UnitMove {
            units: vec![a, b],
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
    act(s, 1, battle, Act::Done { unit: d }).unwrap();
    (a, b, d, battle)
}

#[test]
fn a_second_wizard_cast_in_one_turn_is_refused_and_changes_nothing() {
    let mut s = game();
    set_mana(&mut s, 0, 50);
    let (a, b, _d, battle) = attack_pair(&mut s);
    cast(&mut s, 0, battle, a, SPELL).unwrap();
    let before = s.clone();
    // Another unit that has not struck yet is refused too: the wizard casts once per turn.
    assert_eq!(
        cast(&mut s, 0, battle, b, SPELL).unwrap_err(),
        Reject::AlreadyCast(b)
    );
    assert_eq!(s, before);
    assert_eq!(mana(&s, 0), 50 - COST);
}

#[test]
fn the_cast_cost_scales_with_the_distance_from_the_fortress() {
    // The fortress at (15, 15) is ten tiles from (5, 5): the 6 to 10 tile band, ×3/2 (MAG-11).
    let mut s = game_with(Some((15, 15)));
    set_mana(&mut s, 0, 50);
    let (a, battle) = attack(&mut s);
    cast(&mut s, 0, battle, a, SPELL).unwrap();
    assert_eq!(mana(&s, 0), 50 - COST * 3 / 2);
}

#[test]
fn a_banished_wizard_cannot_cast_in_battle() {
    let mut s = game_with(None);
    set_mana(&mut s, 0, 50);
    let (a, battle) = attack(&mut s);
    let before = s.clone();
    assert_eq!(
        cast(&mut s, 0, battle, a, SPELL).unwrap_err(),
        Reject::NoFortress
    );
    assert_eq!(s, before);
}

#[test]
fn the_wizard_may_cast_again_on_the_next_combat_turn() {
    let mut s = game();
    set_mana(&mut s, 0, 50);
    let (a, b, d, battle) = attack_pair(&mut s);
    cast(&mut s, 0, battle, a, SPELL).unwrap();
    act(&mut s, 0, battle, Act::Done { unit: a }).unwrap();
    act(&mut s, 0, battle, Act::Done { unit: b }).unwrap();
    // The defender acts in the next round before the attacker's units are ready again.
    act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
    assert_eq!(s.battles.get(&battle).unwrap().turn, 2);
    cast(&mut s, 0, battle, b, SPELL).unwrap();
    assert_eq!(mana(&s, 0), 50 - 2 * COST);
}

/// A city of seat 1 on the battle tile (5, 5), so the attack is a city battle (T-651).
fn rival_city_at_battle(s: &mut GameState) {
    let owner = i64::from(wizard(s, 1).0);
    let mut c = Components::new();
    c.insert(OWNER.into(), Value::Int(owner));
    transact(s, |tx| {
        tx.create_city(City { x: 5, y: 5, c });
        Ok::<(), Reject>(())
    })
    .unwrap();
}

#[test]
fn a_city_battles_spell_ward_refuses_its_realm_before_any_mana_is_paid() {
    let mut s = game();
    set_mana(&mut s, 0, 50);
    s.ruleset_mut().spell_realms.insert(SPELL.into(), 2);
    rival_city_at_battle(&mut s);
    let def_city = mysteries_core::conquest::city_at(&s, t(5, 5)).unwrap();
    transact(&mut s, |tx| {
        mysteries_core::state::CityWriter::new(tx, def_city)
            .set_component(FORTRESS.into(), Value::Int(1));
        Ok::<(), Reject>(())
    })
    .unwrap();
    let city = mysteries_core::conquest::city_at(&s, t(5, 5)).unwrap();
    transact(&mut s, |tx| {
        set_ward(tx, city, Some(2)).unwrap();
        Ok::<(), Reject>(())
    })
    .unwrap();
    let (a, battle) = attack(&mut s);
    assert_eq!(s.battles.get(&battle).unwrap().kind, BattleKind::City);
    let before = s.clone();
    let out = cast(&mut s, 0, battle, a, SPELL).unwrap();
    assert!(
        !out.events
            .iter()
            .any(|e| matches!(e.kind, EventKind::SpellCountered { .. })),
        "a ward refusal is not a counter"
    );
    assert_eq!(mana(&s, 0), 50, "the ward refuses before the cost is paid");
    assert_eq!(s.wizards, before.wizards);
}

#[test]
fn a_ward_of_another_realm_does_not_refuse_the_cast() {
    let mut s = game();
    set_mana(&mut s, 0, 50);
    s.ruleset_mut().spell_realms.insert(SPELL.into(), 2);
    rival_city_at_battle(&mut s);
    let def_city = mysteries_core::conquest::city_at(&s, t(5, 5)).unwrap();
    transact(&mut s, |tx| {
        mysteries_core::state::CityWriter::new(tx, def_city)
            .set_component(FORTRESS.into(), Value::Int(1));
        Ok::<(), Reject>(())
    })
    .unwrap();
    let city = mysteries_core::conquest::city_at(&s, t(5, 5)).unwrap();
    transact(&mut s, |tx| {
        set_ward(tx, city, Some(1)).unwrap();
        Ok::<(), Reject>(())
    })
    .unwrap();
    let (a, battle) = attack(&mut s);
    cast(&mut s, 0, battle, a, SPELL).unwrap();
    assert_eq!(mana(&s, 0), 50 - COST);
}

#[test]
fn a_field_battle_ignores_the_ward_on_a_city_elsewhere() {
    let mut s = game();
    set_mana(&mut s, 0, 50);
    s.ruleset_mut().spell_realms.insert(SPELL.into(), 2);
    rival_city_at_battle(&mut s);
    let def_city = mysteries_core::conquest::city_at(&s, t(5, 5)).unwrap();
    transact(&mut s, |tx| {
        mysteries_core::state::CityWriter::new(tx, def_city)
            .set_component(FORTRESS.into(), Value::Int(1));
        Ok::<(), Reject>(())
    })
    .unwrap();
    let city = mysteries_core::conquest::city_at(&s, t(5, 5)).unwrap();
    transact(&mut s, |tx| {
        set_ward(tx, city, Some(2)).unwrap();
        Ok::<(), Reject>(())
    })
    .unwrap();
    // The city's tile is not the battle tile: the battle is on open ground at (4, 5), next to it.
    let a = spawn(&mut s, 0, 2, 5);
    let d = spawn(&mut s, 1, 4, 5);
    profile(&mut s, a, 1, 10, 1, 1);
    profile(&mut s, d, 1, 10, 1, 1);
    let out = run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(2, 5), t(3, 5), t(4, 5)],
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
        .unwrap();
    act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
    assert_eq!(s.battles.get(&battle).unwrap().kind, BattleKind::Field);
    cast(&mut s, 0, battle, a, SPELL).unwrap();
    assert_eq!(mana(&s, 0), 50 - COST);
}

/// Registers `effects` for the test spell `id` (a combat cost of `COST`), as content does (T-710).
fn effect_spell(s: &mut GameState, id: &str, effects: &[&str]) {
    s.ruleset_mut().combat_spell_costs.insert(id.into(), COST);
    s.ruleset_mut().combat_effects.insert(
        id.into(),
        effects.iter().map(|e| (*e).to_string()).collect(),
    );
}

fn cast_at(
    s: &mut GameState,
    battle: BattleId,
    unit: u32,
    spell: &str,
    target: Option<u32>,
) -> Result<mysteries_core::Outcome, Reject> {
    learn(s, 0, spell);
    run(
        s,
        0,
        Command::BattleCast {
            battle: battle.0,
            unit,
            spell: spell.into(),
            target,
            extra_mana: 0,
        },
    )
}

#[test]
fn direct_damage_wounds_the_target() {
    let mut s = game();
    set_mana(&mut s, 0, 50);
    effect_spell(&mut s, "test:spell/bolt", &["combat:attack=4,fixed"]);
    let (a, d, battle) = {
        let (a, battle) = attack(&mut s);
        let d = s.battles.get(&battle).unwrap().sides[0].units[0].0;
        (a, d, battle)
    };
    cast_at(&mut s, battle, a, "test:spell/bolt", Some(d)).unwrap();
    let c = s.battles.get(&battle).unwrap().combatants[&mysteries_std::ids::UnitId(d)];
    assert_eq!(c.wounds, 4);
    assert_eq!(mana(&s, 0), 50 - COST);
}

#[test]
fn a_damage_spell_aimed_at_an_own_unit_or_nothing_is_refused_and_changes_nothing() {
    let mut s = game();
    set_mana(&mut s, 0, 50);
    effect_spell(&mut s, "test:spell/bolt", &["combat:damage=4"]);
    let (a, battle) = attack(&mut s);
    let before = s.clone();
    assert!(cast_at(&mut s, battle, a, "test:spell/bolt", Some(a)).is_err());
    assert!(cast_at(&mut s, battle, a, "test:spell/bolt", None).is_err());
    assert_eq!(s, before);
}

#[test]
fn a_unit_buff_makes_an_enchantment_on_the_target_once() {
    let mut s = game();
    set_mana(&mut s, 0, 50);
    effect_spell(
        &mut s,
        "test:spell/skin",
        &["combat:modifier=unitDefence,1"],
    );
    let (a, battle) = attack(&mut s);
    cast_at(&mut s, battle, a, "test:spell/skin", Some(a)).unwrap();
    let rows = |s: &GameState| {
        s.enchantments
            .iter()
            .filter(|(_, e)| {
                e.record == "test:spell/skin"
                    && e.target == TargetRef::Unit(mysteries_std::ids::UnitId(a))
            })
            .count()
    };
    assert_eq!(rows(&s), 1);
}

#[test]
fn a_battlefield_enchantment_and_a_summon_are_made_and_cleared_when_the_battle_ends() {
    use mysteries_core::ruleset::UnitProfile;
    let mut s = game();
    set_mana(&mut s, 0, 50);
    s.ruleset_mut().unit_profiles.insert(
        "test:unit/phantom".into(),
        UnitProfile {
            figures: 3,
            hits: 1,
            melee: 2,
            ..Default::default()
        },
    );
    effect_spell(
        &mut s,
        "test:spell/field",
        &["combat:battlefield", "combat:summon=test:unit/phantom"],
    );
    effect_spell(&mut s, "test:spell/kill", &["combat:damage=100"]);
    let (a, battle) = attack(&mut s);
    let d = s.battles.get(&battle).unwrap().sides[0].units[0].0;
    cast_at(&mut s, battle, a, "test:spell/field", None).unwrap();
    {
        let b = s.battles.get(&battle).unwrap();
        assert_eq!(b.sides[1].units.len(), 2, "the summon joins the caster");
        let summon = *b.sides[1].units.last().unwrap();
        assert_eq!(b.combatants[&summon].figures, 3);
    }
    assert!(s
        .enchantments
        .iter()
        .any(|(_, e)| e.record == "test:spell/field"));
    // A second wizard cast in one turn is refused (CMB-15); the next combat turn is needed, so
    // play the turn through: the attacker is done, the defender passes, the attacker acts again.
    let units: Vec<u32> = s.battles.get(&battle).unwrap().sides[1]
        .units
        .iter()
        .map(|u| u.0)
        .collect();
    for u in units {
        act(&mut s, 0, battle, Act::Done { unit: u }).ok();
    }
    act(&mut s, 1, battle, Act::Done { unit: d }).ok();
    cast_at(&mut s, battle, a, "test:spell/kill", Some(d)).unwrap();
    assert!(!s.battles.contains(&battle), "the battle is over");
    assert!(
        !s.enchantments
            .iter()
            .any(|(_, e)| e.record == "test:spell/field"),
        "the battlefield enchantment is gone"
    );
    assert!(
        s.units.iter().all(|(_, u)| !u
            .c
            .contains_key(mysteries_rules_core::combat::BATTLE_SUMMON)),
        "the summon is gone"
    );
}

// T-091b: AT-CMB-14. A node's own square fizzles an off-realm spell like a 50-point dispel.
const LIFE_SPELL: &str = "test:spell/life-50";
const CHAOS: &str = "core:realm/chaos";

/// A battle at (5, 5) on a chaos node's own square, with a Life spell costing 50.
fn node_battle(mastery: bool) -> (GameState, BattleId, u32) {
    node_battle_at(mastery, Some((0, 0)))
}

/// As [`node_battle`], with the caster's fortress at `fortress`.
fn node_battle_at(mastery: bool, fortress: Option<(u16, u16)>) -> (GameState, BattleId, u32) {
    let mut s = game_with(fortress);
    {
        let rules = s.ruleset_mut();
        rules.node_fizzle_strength = 50;
        rules.node_realms.insert(CHAOS.into(), 2);
        rules.combat_spell_costs.insert(LIFE_SPELL.into(), 50);
        rules.spell_realms.insert(LIFE_SPELL.into(), 0);
    }
    let mut c = Components::new();
    c.insert(
        mysteries_rules_core::site_mapgen::KIND_KEY.into(),
        Value::Text(mysteries_rules_core::nodes::NODE_KIND.into()),
    );
    c.insert(
        mysteries_rules_core::site_mapgen::NODE_TYPE_KEY.into(),
        Value::Text(CHAOS.into()),
    );
    transact(&mut s, |tx| {
        let _ = tx.create_site(mysteries_core::state::Site {
            x: 5,
            y: 5,
            plane: 0,
            portal_to: None,
            c,
        });
        Ok::<(), Reject>(())
    })
    .unwrap();
    if mastery {
        let w = wizard(&s, 0);
        transact(&mut s, |tx| {
            WizardWriter::new(tx, w).set_option(
                "core:wizardTrait/nexus-mastery".into(),
                mysteries_core::options::OptionValue::Bool(true),
            );
            Ok::<(), Reject>(())
        })
        .unwrap();
    }
    let (a, battle) = attack(&mut s);
    (s, battle, a)
}

/// Casts the Life spell 1,000 times and counts the fizzles.
fn fizzles(mastery: bool) -> usize {
    let (mut s, battle, a) = node_battle(mastery);
    let mut count = 0;
    for _ in 0..1000 {
        set_mana(&mut s, 0, 1_000);
        let (events, _) = transact(&mut s, |tx| {
            mysteries_rules_core::combat::cast(
                tx,
                battle,
                mysteries_std::ids::UnitId(a),
                LIFE_SPELL,
                None,
            )
        })
        .unwrap();
        assert_eq!(mana(&s, 0), 1_000 - 50, "a fizzle still costs its mana");
        count += events
            .iter()
            .filter(|(e, _)| matches!(e, EventKind::SpellFizzled { .. }))
            .count();
    }
    count
}

#[test]
fn an_off_realm_spell_fizzles_about_half_the_time_on_a_node_square() {
    let n = fizzles(false);
    assert!((430..=570).contains(&n), "fizzled {n} of 1000");
}

/// WLD-14: a fizzle is charged at the priced cost.
#[test]
fn node_fizzle_is_charged_at_the_priced_cost() {
    let (mut s, battle, a) = node_battle_at(false, Some((50, 30)));
    let (mut fizzled_cost, mut resolved_cost) = (None, None);
    for _ in 0..200 {
        set_mana(&mut s, 0, 1_000);
        let (events, _) = transact(&mut s, |tx| {
            mysteries_rules_core::combat::cast(
                tx,
                battle,
                mysteries_std::ids::UnitId(a),
                LIFE_SPELL,
                None,
            )
        })
        .unwrap();
        let paid = 1_000 - mana(&s, 0);
        if events
            .iter()
            .any(|(e, _)| matches!(e, EventKind::SpellFizzled { .. }))
        {
            fizzled_cost = Some(paid);
        } else {
            resolved_cost = Some(paid);
        }
    }
    let priced = resolved_cost.expect("some cast resolves");
    assert!(priced > 50, "a far cast is priced above its base: {priced}");
    let fizzled = fizzled_cost.expect("some cast fizzles");
    assert_eq!(fizzled, priced);
}

#[test]
fn nexus_mastery_never_fizzles_on_a_node_square() {
    assert_eq!(fizzles(true), 0);
}

/// AT-CMB-16 (mechanic form, buff): the enchantment a combat buff makes on the target feeds the
/// battle's effect index, so the target's stat changes (the record's modifier, T-654).
#[test]
fn a_cast_buff_changes_the_targets_battle_stat() {
    use mysteries_core::ruleset::EnchantBonus;
    use mysteries_rules::Holder;
    use mysteries_rules_core::abilities::battle_index;
    use mysteries_rules_core::combat::UNIT_DEFENCE;
    let mut s = game();
    set_mana(&mut s, 0, 50);
    effect_spell(
        &mut s,
        "test:spell/skin",
        &["combat:modifier=unitDefence,2"],
    );
    s.ruleset_mut().enchant_modifiers.insert(
        "test:spell/skin".into(),
        vec![EnchantBonus {
            stat: "unitDefence".into(),
            amount: 2,
        }],
    );
    let (a, battle) = attack(&mut s);
    let subject = Holder::Unit {
        id: mysteries_std::ids::UnitId(a),
        owner: wizard(&s, 0),
    };
    let amount = |s: &GameState| -> i64 {
        battle_index(s, battle)
            .modifiers(UNIT_DEFENCE, subject, &[])
            .unwrap()
            .len() as i64
    };
    assert_eq!(amount(&s), 0);
    cast_at(&mut s, battle, a, "test:spell/skin", Some(a)).unwrap();
    assert_eq!(
        amount(&s),
        1,
        "the cast's enchantment adds a defence modifier"
    );
}

/// AT-CMB-16 (mechanic form, dispel): a combat Dispel with overwhelming strength removes the
/// enchantment a combat buff made.
#[test]
fn a_dispel_removes_the_enchantment_a_combat_buff_made() {
    let mut s = game();
    set_mana(&mut s, 0, 50);
    effect_spell(
        &mut s,
        "test:spell/skin",
        &["combat:modifier=unitDefence,1"],
    );
    let (a, battle) = attack(&mut s);
    cast_at(&mut s, battle, a, "test:spell/skin", Some(a)).unwrap();
    let id = s
        .enchantments
        .iter()
        .find(|(_, e)| e.record == "test:spell/skin")
        .map(|(i, _)| i.0)
        .unwrap();
    // Strength overwhelms the cost: the single d100 roll is within the 100% chance.
    run(
        &mut s,
        0,
        Command::Dispel {
            enchantment: id,
            strength: STRONG,
            factor: 1,
            mana: 1,
        },
    )
    .unwrap();
    assert!(!s
        .enchantments
        .iter()
        .any(|(_, e)| e.record == "test:spell/skin"));
}

// T-091c: hero casters and item charges (HER-07, ITM-06, AT-CMB-15, AT-ITM-06).

const WAND: &str = "test:itemPower/wand";

/// Marks `unit` as a hero, with `pool` mana of its own when given.
fn make_hero(s: &mut GameState, unit: u32, pool: Option<i64>) {
    use mysteries_core::state::UnitWriter;
    use mysteries_rules_core::combat::{HERO, HERO_MANA};
    transact(s, |tx| {
        let mut w = UnitWriter::new(tx, mysteries_std::ids::UnitId(unit));
        w.set_component(HERO.into(), Value::Bool(true));
        if let Some(p) = pool {
            w.set_component(HERO_MANA.into(), Value::Int(p));
        }
        Ok::<(), Reject>(())
    })
    .unwrap();
}

/// Gives `hero` a wand with two charges of the test spell.
fn give_wand(s: &mut GameState, hero: u32) {
    s.ruleset_mut()
        .item_charges
        .insert(WAND.into(), (SPELL.into(), 2));
    transact(s, |tx| {
        tx.create_item(mysteries_core::state::Item {
            value: 0,
            record: String::new(),
            powers: vec![WAND.into()],
            holder: Some(mysteries_std::ids::UnitId(hero)),
            paid: 0,
            owner: None,
            ..Default::default()
        });
        Ok::<(), Reject>(())
    })
    .unwrap();
}

/// Ends the combat turn: both sides pass, and the attacker acts again in the next one.
fn next_turn(s: &mut GameState, battle: BattleId, units: &[u32], d: u32) {
    for u in units {
        act(s, 0, battle, Act::Done { unit: *u }).unwrap();
    }
    act(s, 1, battle, Act::Done { unit: d }).unwrap();
}

#[test]
fn a_caster_hero_may_cast_once_after_the_wizard_from_its_own_pool() {
    let mut s = game();
    set_mana(&mut s, 0, 50);
    let (a, b, _d, battle) = attack_pair(&mut s);
    make_hero(&mut s, b, Some(25));
    cast(&mut s, 0, battle, a, SPELL).unwrap();
    // The hero may cast too, without the wizard's mana (the wizard's own second cast is refused
    // in `a_second_wizard_cast_in_one_turn_is_refused_and_changes_nothing`).
    cast(&mut s, 0, battle, b, SPELL).unwrap();
    assert_eq!(mana(&s, 0), 50 - COST);
    let pool = match s
        .units
        .get(&mysteries_std::ids::UnitId(b))
        .unwrap()
        .c
        .get("core:component/hero-mana")
    {
        Some(Value::Int(n)) => *n,
        other => panic!("no pool: {other:?}"),
    };
    assert_eq!(pool, 25 - COST);
}

#[test]
fn a_hero_without_enough_pool_mana_cannot_cast_and_changes_nothing() {
    let mut s = game();
    set_mana(&mut s, 0, 50);
    let (a, _b, _d, battle) = attack_pair(&mut s);
    make_hero(&mut s, a, Some(COST - 1));
    let before = s.clone();
    assert!(matches!(
        cast(&mut s, 0, battle, a, SPELL).unwrap_err(),
        Reject::InsufficientMana { .. }
    ));
    assert_eq!(s, before);
}

#[test]
fn an_item_with_two_charges_casts_twice_per_battle_without_wizard_mana() {
    let mut s = game();
    set_mana(&mut s, 0, 50);
    let (a, b, d, battle) = attack_pair(&mut s);
    make_hero(&mut s, a, None);
    give_wand(&mut s, a);
    cast(&mut s, 0, battle, a, SPELL).unwrap();
    next_turn(&mut s, battle, &[a, b], d);
    cast(&mut s, 0, battle, a, SPELL).unwrap();
    next_turn(&mut s, battle, &[a, b], d);
    // The third cast has no charge and no pool.
    let before = s.clone();
    assert!(matches!(
        cast(&mut s, 0, battle, a, SPELL).unwrap_err(),
        Reject::InsufficientMana { .. }
    ));
    assert_eq!(s, before);
    assert_eq!(mana(&s, 0), 50, "no wizard mana was used");
}

#[test]
fn a_forged_item_spell_casts_its_charges_per_battle_without_wizard_mana() {
    let mut s = game();
    set_mana(&mut s, 0, 50);
    let (a, b, d, battle) = attack_pair(&mut s);
    make_hero(&mut s, a, None);
    transact(&mut s, |tx| {
        tx.create_item(mysteries_core::state::Item {
            holder: Some(mysteries_std::ids::UnitId(a)),
            spell: Some(SPELL.into()),
            charges: 1,
            ..Default::default()
        });
        Ok::<(), Reject>(())
    })
    .unwrap();
    cast(&mut s, 0, battle, a, SPELL).unwrap();
    next_turn(&mut s, battle, &[a, b], d);
    assert!(matches!(
        cast(&mut s, 0, battle, a, SPELL).unwrap_err(),
        Reject::InsufficientMana { .. }
    ));
    assert_eq!(mana(&s, 0), 50, "no wizard mana was used");
}

#[test]
fn forged_wand_casts_charges_without_spending_hero_mana() {
    let mut s = game();
    set_mana(&mut s, 0, 50);
    let (a, b, d, battle) = attack_pair(&mut s);
    make_hero(&mut s, a, Some(15));
    transact(&mut s, |tx| {
        tx.create_item(mysteries_core::state::Item {
            holder: Some(mysteries_std::ids::UnitId(a)),
            record: "core:itemType/wand".into(),
            spell: Some(SPELL.into()),
            charges: 2,
            ..Default::default()
        });
        Ok::<(), Reject>(())
    })
    .unwrap();
    cast(&mut s, 0, battle, a, SPELL).unwrap();
    assert_eq!(
        s.units
            .get(&mysteries_std::ids::UnitId(a))
            .unwrap()
            .c
            .get("core:component/hero-mana"),
        Some(&Value::Int(15)),
        "first wand charge cast must not spend hero_mana"
    );
    next_turn(&mut s, battle, &[a, b], d);
    cast(&mut s, 0, battle, a, SPELL).unwrap();
    assert_eq!(
        s.units
            .get(&mysteries_std::ids::UnitId(a))
            .unwrap()
            .c
            .get("core:component/hero-mana"),
        Some(&Value::Int(15)),
        "second wand charge cast must not spend hero_mana"
    );
    next_turn(&mut s, battle, &[a, b], d);
    // Charges are now exhausted; 3rd cast uses hero_mana (15 -> 15 - COST).
    cast(&mut s, 0, battle, a, SPELL).unwrap();
    assert_eq!(
        s.units
            .get(&mysteries_std::ids::UnitId(a))
            .unwrap()
            .c
            .get("core:component/hero-mana"),
        Some(&Value::Int(15 - COST)),
        "cast after charges exhausted spends hero_mana"
    );
    assert_eq!(mana(&s, 0), 50, "no wizard mana was used");
}

#[test]
fn an_item_cast_does_not_use_the_wizards_cast_of_the_turn() {
    let mut s = game();
    set_mana(&mut s, 0, 50);
    let (a, b, _d, battle) = attack_pair(&mut s);
    make_hero(&mut s, a, None);
    give_wand(&mut s, a);
    cast(&mut s, 0, battle, a, SPELL).unwrap();
    cast(&mut s, 0, battle, b, SPELL).unwrap();
    assert_eq!(mana(&s, 0), 50 - COST);
}

/// T-200 (MAG-12): Evil Omens' percent on a Life or Nature battle cast. Returns the mana the cast cost.
fn omens_cast_cost(omens: bool, raised_spell: bool) -> i64 {
    let mut s = game();
    s.ruleset_mut().evil_omens_pct = 150;
    if raised_spell {
        s.ruleset_mut().evil_omens_spells.insert(SPELL.into());
    }
    set_mana(&mut s, 0, 50);
    if omens {
        let caster = wizard(&s, 1);
        transact(&mut s, |tx| {
            tx.create_enchantment(Enchantment {
                target: TargetRef::World,
                caster,
                record: mysteries_rules_core::casting::EVIL_OMENS_RECORD.into(),
                upkeep: 0,
                cost: 100,
            });
            Ok::<_, Reject>(())
        })
        .unwrap();
    }
    let (a, battle) = attack(&mut s);
    cast(&mut s, 0, battle, a, SPELL).unwrap();
    50 - mana(&s, 0)
}

#[test]
fn evil_omens_raises_a_life_or_nature_battle_cast() {
    // 10 mana at 150 percent is 15.
    assert_eq!(omens_cast_cost(true, true), 15);
}

#[test]
fn evil_omens_needs_an_active_enchantment_and_a_life_or_nature_spell() {
    assert_eq!(omens_cast_cost(false, true), COST);
    assert_eq!(omens_cast_cost(true, false), COST);
}

#[test]
fn a_rolled_spell_attack_is_blocked_by_defence_and_extra_mana_adds_strength() {
    // Strength 5 at 30% to hit: over many seeds the damage stays within the strength, and a cast
    // with 10 extra mana (Fire Bolt, one strength per mana) deals more on average.
    let total = |extra: u32| {
        let mut sum = 0u32;
        for seed in 1..=40u64 {
            let mut s = game();
            transact(&mut s, |tx| {
                let w = wizard(tx.state(), 0);
                WizardWriter::new(tx, w).set_mana(500);
                Ok::<(), Reject>(())
            })
            .unwrap();
            effect_spell(
                &mut s,
                "test:spell/bolt",
                &["combat:attack=5,single,mana=1"],
            );
            let (a, battle) = attack(&mut s);
            let d = s.battles.get(&battle).unwrap().sides[0].units[0].0;
            // Burn the dice by seed so the runs differ.
            for _ in 0..seed {
                transact(&mut s, |tx| {
                    tx.draw_die("combat", u64::from(battle.0), 10);
                    Ok::<(), Reject>(())
                })
                .unwrap();
            }
            let hp = |s: &GameState| {
                s.battles.get(&battle).unwrap().combatants[&mysteries_std::ids::UnitId(d)].wounds
            };
            let out = run(
                &mut s,
                0,
                Command::BattleCast {
                    battle: battle.0,
                    unit: a,
                    spell: "test:spell/bolt".into(),
                    target: Some(d),
                    extra_mana: extra,
                },
            );
            out.unwrap();
            let wounds = u32::from(hp(&s));
            assert!(wounds <= 5 + extra);
            sum += wounds;
        }
        sum
    };
    assert!(total(10) > total(0));
}

#[test]
fn a_wizard_cannot_cast_a_spell_it_does_not_know() {
    let mut s = game();
    set_mana(&mut s, 0, 50);
    effect_spell(&mut s, "test:spell/forgotten", &["combat:attack=4,fixed"]);
    let (a, battle) = attack(&mut s);
    let before = s.clone();
    assert_eq!(
        cast_at_unlearned(&mut s, battle, a, "test:spell/forgotten").unwrap_err(),
        Reject::SpellNotKnown("test:spell/forgotten".into())
    );
    assert_eq!(s, before);
}

fn cast_at_unlearned(
    s: &mut GameState,
    battle: BattleId,
    unit: u32,
    spell: &str,
) -> Result<mysteries_core::Outcome, Reject> {
    run(
        s,
        0,
        Command::BattleCast {
            battle: battle.0,
            unit,
            spell: spell.into(),
            target: None,
            extra_mana: 0,
        },
    )
}

#[test]
fn a_hero_needs_wizard_knowledge_to_cast_from_its_pool_but_not_from_a_charge() {
    const FORGOTTEN: &str = "test:spell/forgotten";
    let mut s = game();
    effect_spell(&mut s, FORGOTTEN, &["combat:attack=4,fixed"]);
    let (a, b, d, battle) = attack_pair(&mut s);
    let cast_forgotten = |s: &mut GameState| {
        run(
            s,
            0,
            Command::BattleCast {
                battle: battle.0,
                unit: a,
                spell: FORGOTTEN.into(),
                target: Some(d),
                extra_mana: 0,
            },
        )
    };
    make_hero(&mut s, a, Some(25));
    let before = s.clone();
    assert_eq!(
        cast_forgotten(&mut s).unwrap_err(),
        Reject::SpellNotKnown(FORGOTTEN.into())
    );
    assert_eq!(s, before);

    transact(&mut s, |tx| {
        tx.create_item(mysteries_core::state::Item {
            holder: Some(mysteries_std::ids::UnitId(a)),
            spell: Some(FORGOTTEN.into()),
            charges: 1,
            ..Default::default()
        });
        Ok::<(), Reject>(())
    })
    .unwrap();
    cast_forgotten(&mut s).unwrap();
    next_turn(&mut s, battle, &[a, b], d);
    let after_charge = s.clone();
    assert_eq!(
        cast_forgotten(&mut s).unwrap_err(),
        Reject::SpellNotKnown(FORGOTTEN.into())
    );
    assert_eq!(s, after_charge);
}

#[test]
fn wizard_cast_through_normal_unit_does_not_spend_its_turn() {
    let mut s = game();
    set_mana(&mut s, 0, 50);
    let (a, _b, _d, battle) = attack_pair(&mut s);
    let moves_before =
        s.battles.get(&battle).unwrap().combatants[&mysteries_std::ids::UnitId(a)].moves;
    cast(&mut s, 0, battle, a, SPELL).unwrap();
    let after = s.battles.get(&battle).unwrap().combatants[&mysteries_std::ids::UnitId(a)];
    assert!(!after.struck, "wizard cast must not spend unit's strike");
    assert_eq!(
        after.moves, moves_before,
        "wizard cast must not spend unit's movement"
    );
}

#[test]
fn casting_counter_magic_initializes_pool_and_counters_rival_spell() {
    let mut s = game();
    let w1 = wizard(&s, 1);
    transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(OWNER.into(), Value::Int(i64::from(w1.0)));
        c.insert(FORTRESS.into(), Value::Int(1));
        tx.create_city(City { x: 10, y: 10, c });
        Ok::<_, Reject>(())
    })
    .unwrap();
    set_mana(&mut s, 0, STRONG + 100);
    set_mana(&mut s, 1, 100);
    s.ruleset_mut().counter_magic_record = COUNTER.into();
    effect_spell(&mut s, COUNTER, &["combat:battlefield"]);
    s.ruleset_mut()
        .combat_spell_costs
        .insert(COUNTER.into(), STRONG);
    let (a, battle) = attack(&mut s);
    let d = s.battles.get(&battle).unwrap().sides[0].units[0].0;

    cast(&mut s, 0, battle, a, COUNTER).unwrap();
    let site = s.battles.get(&battle).unwrap().site;
    let ench_id = s
        .enchantments
        .iter()
        .find(|(_, e)| e.target == TargetRef::Tile(site) && e.record == COUNTER)
        .map(|(id, _)| *id)
        .expect("counter-magic enchantment created");
    assert_eq!(
        mysteries_rules_core::defense::counter_pool(&s, ench_id),
        STRONG
    );

    act(&mut s, 0, battle, Act::Done { unit: a }).unwrap();
    let out = cast(&mut s, 1, battle, d, SPELL).unwrap();
    assert!(out
        .events
        .iter()
        .any(|e| matches!(e.kind, EventKind::SpellCountered { .. })));
}

#[test]
fn creature_binding_switches_target_to_casters_side() {
    let mut s = game();
    set_mana(&mut s, 0, 200);
    effect_spell(
        &mut s,
        "core:spell/creature-binding",
        &["combat:curse=-20", "combat:status=bound"],
    );
    let a = spawn(&mut s, 0, 2, 5);
    let d1 = spawn(&mut s, 1, 5, 5);
    let d2 = spawn(&mut s, 1, 5, 5);
    let out = run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(2, 5), t(3, 5), t(4, 5), t(5, 5)],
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
        .unwrap();
    act(&mut s, 1, battle, Act::Done { unit: d1 }).unwrap();
    act(&mut s, 1, battle, Act::Done { unit: d2 }).unwrap();
    cast_at(
        &mut s,
        battle,
        a,
        "core:spell/creature-binding",
        Some(d1),
    )
    .unwrap();
    let b = s.battles.get(&battle).unwrap();
    assert!(
        !b.sides[0].units.contains(&mysteries_std::ids::UnitId(d1)),
        "bound unit must be removed from defender side 0"
    );
    assert!(
        b.sides[1].units.contains(&mysteries_std::ids::UnitId(d1)),
        "bound unit must be added to caster side 1"
    );
}

#[test]
fn possession_on_last_defender_scatters_unit_and_never_colocates_with_winner() {
    let mut s = game();
    set_mana(&mut s, 0, 200);
    effect_spell(
        &mut s,
        "core:spell/possession",
        &["combat:curse=-20", "combat:status=bound"],
    );
    let a1 = spawn(&mut s, 0, 4, 5);
    let a2 = spawn(&mut s, 0, 4, 5);
    let d1 = spawn(&mut s, 1, 5, 5);
    let w0 = wizard(&s, 0);
    let w1 = wizard(&s, 1);

    let out = run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![a1, a2],
            path: vec![t(4, 5), t(5, 5)],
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
        .unwrap();

    act(&mut s, 1, battle, Act::Done { unit: d1 }).unwrap();
    let cast_out = cast_at(&mut s, battle, a1, "core:spell/possession", Some(d1)).unwrap();

    assert!(
        cast_out
            .events
            .iter()
            .any(|e| matches!(e.kind, EventKind::BattleEnded { winner: Some(w), .. } if w == w0.0)),
        "binding the last defender must end the battle with seat 0 as winner"
    );
    assert!(s.battles.is_empty(), "battle must be finished and removed");

    for aid in [a1, a2] {
        let u = s.units.get(&mysteries_std::ids::UnitId(aid)).unwrap();
        assert_eq!(u.owner, Some(w0));
        assert_eq!(
            (u.x, u.y),
            (5, 5),
            "winning attackers must advance onto (5, 5)"
        );
    }

    let bound_unit = s
        .units
        .get(&mysteries_std::ids::UnitId(d1))
        .expect("possessed defender should scatter to a free neighbour");
    assert_eq!(
        bound_unit.owner,
        Some(w1),
        "possessed unit must keep seat 1 ownership"
    );
    assert_ne!(
        (bound_unit.x, bound_unit.y),
        (5, 5),
        "possessed defender must not remain co-located on (5, 5) with seat 0's units"
    );
    assert!(
        (bound_unit.x.abs_diff(5) <= 1) && (bound_unit.y.abs_diff(5) <= 1),
        "possessed defender must scatter to a neighbouring tile, got ({}, {})",
        bound_unit.x,
        bound_unit.y
    );
}

#[test]
fn creature_binding_on_last_defender_lost_when_nowhere_to_scatter() {
    let mut s = game();
    set_mana(&mut s, 0, 200);
    effect_spell(
        &mut s,
        "core:spell/creature-binding",
        &["combat:curse=-20", "combat:status=bound"],
    );
    let a1 = spawn(&mut s, 0, 4, 5);
    let d1 = spawn(&mut s, 1, 5, 5);
    let w0 = wizard(&s, 0);
    // Block every neighbouring tile of (5, 5) with seat 0's units so d1 has nowhere to scatter.
    for dx in -1i32..=1 {
        for dy in -1i32..=1 {
            if (dx, dy) == (0, 0) || (dx, dy) == (-1, 0) {
                continue;
            }
            spawn(&mut s, 0, (5 + dx) as u16, (5 + dy) as u16);
        }
    }

    let out = run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![a1],
            path: vec![t(4, 5), t(5, 5)],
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
        .unwrap();

    act(&mut s, 1, battle, Act::Done { unit: d1 }).unwrap();
    let cast_out = cast_at(
        &mut s,
        battle,
        a1,
        "core:spell/creature-binding",
        Some(d1),
    )
    .unwrap();

    assert!(cast_out
        .events
        .iter()
        .any(|e| matches!(e.kind, EventKind::BattleEnded { winner: Some(w), .. } if w == w0.0)));
    let attacker = s.units.get(&mysteries_std::ids::UnitId(a1)).unwrap();
    assert_eq!((attacker.x, attacker.y), (5, 5));
    assert!(
        s.units.get(&mysteries_std::ids::UnitId(d1)).is_none(),
        "bound defender with no free neighbour to scatter to must be lost, never co-located"
    );
}

#[test]
fn casting_counter_magic_sets_pool_and_counters_rival_spell() {
    use mysteries_rules_core::defense::counter_pool;
    let mut s = game();
    let w1 = wizard(&s, 1);
    s.ruleset_mut().counter_magic_record = COUNTER.into();
    effect_spell(&mut s, COUNTER, &["combat:battlefield"]);
    transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(OWNER.into(), Value::Int(i64::from(w1.0)));
        c.insert(FORTRESS.into(), Value::Int(1));
        tx.create_city(City { x: 10, y: 10, c });
        for wiz in [WizardId(1), WizardId(2)] {
            let mut known = tx.state().wizards.get(&wiz).unwrap().known.clone();
            known.insert(COUNTER.into());
            WizardWriter::new(tx, wiz).set_known(known);
        }
        Ok::<(), Reject>(())
    })
    .unwrap();
    set_mana(&mut s, 0, 2000);
    set_mana(&mut s, 1, 2000);
    let (a, _b, d, battle) = attack_pair(&mut s);

    // Seat 0 casts Counter Magic with 990 extra mana (pool = 1000).
    run(
        &mut s,
        0,
        Command::BattleCast {
            battle: battle.0,
            unit: a,
            spell: COUNTER.into(),
            target: None,
            extra_mana: 990,
        },
    )
    .unwrap();
    let ench_id = s
        .enchantments
        .iter()
        .find(|(_, e)| e.record == COUNTER && e.caster == WizardId(1))
        .map(|(id, _)| *id)
        .expect("Counter Magic enchantment created");
    assert_eq!(counter_pool(&s, ench_id), 1000);

    // End attacker's turn so defender (seat 1) can cast.
    act(&mut s, 0, battle, Act::Done { unit: a }).unwrap();
    act(&mut s, 0, battle, Act::Done { unit: _b }).unwrap();

    // Seat 1 casts Counter Magic too; seat 0's Counter Magic (pool 1000 vs cost 10 -> ~99%) counters it.
    let outcome = run(
        &mut s,
        1,
        Command::BattleCast {
            battle: battle.0,
            unit: d,
            spell: COUNTER.into(),
            target: None,
            extra_mana: 0,
        },
    )
    .unwrap();
    assert!(
        outcome.events.iter().any(|ev| matches!(
            ev.kind,
            EventKind::SpellCountered { wizard: 2, by, .. } if by == ench_id.0
        )),
        "expected seat 0's Counter Magic to counter seat 1's spell, got {:?}",
        outcome.events
    );
    assert_eq!(
        counter_pool(&s, ench_id),
        1000 - COST,
        "Counter Magic pool shrinks by the countered spell's cost"
    );
}

/// Star Fires, Banish, Creature Binding and Possession are refused, before any mana is paid, on an
/// enemy they do nothing to; Dispel Evil has no such check.
#[test]
fn a_spell_is_refused_on_a_target_it_cannot_touch() {
    const ONLY: &str = "only=core:realm/death|core:realm/chaos";
    let star_fires = format!("combat:attack=15,single,fantastic,{ONLY}");
    let dispel_evil = format!("combat:resist=kill,-4,fantastic,undead=-5,{ONLY}");
    let spells: [(&str, Vec<&str>, [bool; 3]); 5] = [
        // Allowed on: a normal unit, a Life creature, a Chaos creature.
        (
            "test:spell/star-fires",
            vec![&star_fires],
            [false, false, true],
        ),
        (
            "test:spell/dispel-evil",
            vec![&dispel_evil],
            [true, true, true],
        ),
        (
            "test:spell/banish",
            vec!["combat:resist=kill,-3,fantastic,mana=15"],
            [false, true, true],
        ),
        (
            "test:spell/creature-binding",
            vec![
                "combat:curse=-2",
                "combat:status=bound",
                "combat:target=fantastic",
            ],
            [false, true, true],
        ),
        (
            "test:spell/possession",
            vec![
                "combat:curse=-1",
                "combat:status=bound",
                "combat:target=normal",
            ],
            [true, false, false],
        ),
    ];
    for (spell, effects, allowed) in spells {
        for (realm, allowed) in [
            None,
            Some("core:realm/life"),
            Some("core:realm/chaos"),
        ]
        .into_iter()
        .zip(allowed)
        {
            let mut s = game();
            set_mana(&mut s, 0, 200);
            effect_spell(&mut s, spell, &effects);
            let (a, battle) = attack(&mut s);
            let d = s.battles.get(&battle).unwrap().sides[0].units[0];
            if let Some(realm) = realm {
                s.ruleset_mut().unit_type_key = "test:unit/type".into();
                s.ruleset_mut()
                    .unit_realms
                    .insert("test:unit/creature".into(), realm.into());
                transact(&mut s, |tx| {
                    UnitWriter::new(tx, d).set_component(
                        "test:unit/type".into(),
                        Value::Text("test:unit/creature".into()),
                    );
                    Ok::<(), Reject>(())
                })
                .unwrap();
            }
            let got = cast_at(&mut s, battle, a, spell, Some(d.0));
            if allowed {
                assert!(got.is_ok(), "{spell} on {realm:?}: {got:?}");
            } else {
                assert_eq!(
                    got.unwrap_err(),
                    Reject::NotAnEnemy(d.0),
                    "{spell} on {realm:?}"
                );
                assert_eq!(mana(&s, 0), 200, "{spell} on {realm:?} is not paid");
            }
        }
    }
}

#[test]
fn tactical_wall_spells_require_friendly_city_and_wall_of_darkness_blocks_ranged() {
    use mysteries_rules_core::combat_effects::{WALL_OF_DARKNESS_SPELL, WALL_OF_FIRE_SPELL};

    // 1. City battle: attacker cannot cast wall-of-fire or wall-of-darkness; defender can cast
    // wall-of-darkness, which creates the tile enchantment and activates dark_wall_blocks.
    let mut s = game();
    set_mana(&mut s, 0, 200);
    set_mana(&mut s, 1, 200);
    s.ruleset_mut()
        .combat_spell_costs
        .insert(WALL_OF_FIRE_SPELL.into(), 30);
    s.ruleset_mut()
        .combat_spell_costs
        .insert(WALL_OF_DARKNESS_SPELL.into(), 40);
    rival_city_at_battle(&mut s);
    let def_city = mysteries_core::conquest::city_at(&s, t(5, 5)).unwrap();
    transact(&mut s, |tx| {
        mysteries_core::state::CityWriter::new(tx, def_city)
            .set_component(FORTRESS.into(), Value::Int(1));
        Ok::<(), Reject>(())
    })
    .unwrap();
    let (a, battle) = attack(&mut s);
    let d = s.battles.get(&battle).unwrap().sides[0].units[0];

    // Attacker (seat 0) is active first: both wall spells are rejected on defender's city.
    for wall in [WALL_OF_FIRE_SPELL, WALL_OF_DARKNESS_SPELL] {
        learn(&mut s, 0, wall);
        let res = cast(&mut s, 0, battle, a, wall);
        assert_eq!(
            res.unwrap_err(),
            Reject::Unsupported,
            "attacker cannot cast {wall} on defender's city"
        );
    }
    assert_eq!(mana(&s, 0), 200, "rejected wall casts spend no mana");

    // End attacker's turn so defender (seat 1) is active, then cast Wall of Darkness.
    act(&mut s, 0, battle, Act::Done { unit: a }).unwrap();
    learn(&mut s, 1, WALL_OF_DARKNESS_SPELL);
    cast(&mut s, 1, battle, d.0, WALL_OF_DARKNESS_SPELL).unwrap();
    assert_eq!(mana(&s, 1), 180);
    assert!(
        s.enchantments.iter().any(|(_, e)| {
            e.target == TargetRef::Tile(t(5, 5))
                && e.record == WALL_OF_DARKNESS_SPELL
                && e.upkeep == 0
        }),
        "wall-of-darkness creates a battle tile enchantment"
    );
    assert!(
        mysteries_rules_core::battle_enchant::dark_wall_blocks(
            &s,
            battle,
            mysteries_std::ids::UnitId(a),
            d
        ),
        "battle-cast wall-of-darkness blocks ranged shots from outside the city block"
    );

    // 2. Field battle: neither side can cast wall-of-fire or wall-of-darkness.
    let mut field = game();
    set_mana(&mut field, 0, 200);
    set_mana(&mut field, 1, 200);
    field
        .ruleset_mut()
        .combat_spell_costs
        .insert(WALL_OF_FIRE_SPELL.into(), 30);
    field
        .ruleset_mut()
        .combat_spell_costs
        .insert(WALL_OF_DARKNESS_SPELL.into(), 40);
    let (fa, fb) = attack(&mut field);
    assert_eq!(field.battles.get(&fb).unwrap().kind, BattleKind::Field);
    let fd = field.battles.get(&fb).unwrap().sides[0].units[0];
    for wall in [WALL_OF_FIRE_SPELL, WALL_OF_DARKNESS_SPELL] {
        learn(&mut field, 0, wall);
        let res = cast(&mut field, 0, fb, fa, wall);
        assert_eq!(
            res.unwrap_err(),
            Reject::Unsupported,
            "attacker cannot cast {wall} in a field battle"
        );
    }
    assert_eq!(mana(&field, 0), 200);
    act(&mut field, 0, fb, Act::Done { unit: fa }).unwrap();
    for wall in [WALL_OF_FIRE_SPELL, WALL_OF_DARKNESS_SPELL] {
        learn(&mut field, 1, wall);
        let res = cast(&mut field, 1, fb, fd.0, wall);
        assert_eq!(
            res.unwrap_err(),
            Reject::Unsupported,
            "defender cannot cast {wall} in a field battle"
        );
    }
    assert_eq!(mana(&field, 1), 200);
}

#[test]
fn magic_vortex_spawns_moves_damages_units_and_cleans_up_on_battle_end() {
    use mysteries_rules_core::combat_spells::{vortex_cell, MAGIC_VORTEX_SPELL};

    let mut s = game();
    set_mana(&mut s, 0, 200);
    s.ruleset_mut()
        .combat_spell_costs
        .insert(MAGIC_VORTEX_SPELL.into(), 50);
    s.ruleset_mut().combat_effects.insert(
        MAGIC_VORTEX_SPELL.into(),
        vec![
            "combat:battlefield".into(),
            "combat:special=magic-vortex".into(),
        ],
    );
    learn(&mut s, 0, MAGIC_VORTEX_SPELL);

    let (attacker, battle) = attack(&mut s);
    let site = s.battles.get(&battle).unwrap().site;
    let defender = s.battles.get(&battle).unwrap().sides[0].units[0];

    // Cast Magic Vortex on the battlefield.
    cast(&mut s, 0, battle, attacker, MAGIC_VORTEX_SPELL).unwrap();
    let ench_id = s
        .enchantments
        .iter()
        .find(|(_, e)| e.target == TargetRef::Tile(site) && e.record == MAGIC_VORTEX_SPELL)
        .map(|(id, _)| *id)
        .expect("Magic Vortex creates a battlefield enchantment");
    let start_cell = vortex_cell(&s, ench_id).expect("Magic Vortex tracks its cell");

    // Spawn fragile units (0 defence, 1 hit, 10 figures) on every free neighbour of `start_cell`
    // so whichever direction the vortex moves first, it hits a unit and deals 5-strength magic
    // damage.
    let mut fragile_units = Vec::new();
    for dy in -1i16..=1 {
        for dx in -1i16..=1 {
            if dx == 0 && dy == 0 {
                continue;
            }
            let nx = i16::from(start_cell.x) + dx;
            let ny = i16::from(start_cell.y) + dy;
            if nx >= 0 && ny >= 0 {
                let c = mysteries_combat::Cell {
                    x: nx as u8,
                    y: ny as u8,
                };
                if s.battles.get(&battle).unwrap().field.contains(c)
                    && !s
                        .battles
                        .get(&battle)
                        .unwrap()
                        .combatants
                        .values()
                        .any(|t| t.at == c)
                {
                    let u_id = spawn(&mut s, 1, 5, 5);
                    profile(&mut s, u_id, 10, 1, 0, 0);
                    let u = mysteries_std::ids::UnitId(u_id);
                    transact(&mut s, |tx| {
                        let mut b = tx.state().battles.get(&battle).unwrap().clone();
                        b.sides[0].units.push(u);
                        b.combatants.insert(
                            u,
                            mysteries_combat::Combatant {
                                at: c,
                                moves: 2,
                                waiting: false,
                                done: false,
                                figures: 10,
                                wounds: 0,
                                hits: 1,
                                melee: 0,
                                defence: 0,
                                struck: false,
                                ammo: 0,
                                to_hit: 0,
                                to_block: 0,
                            },
                        );
                        let mut bw = mysteries_core::state::BattleWriter::new(tx, battle);
                        bw.set_sides(b.sides);
                        bw.set_combatants(b.combatants);
                        Ok::<(), Reject>(())
                    })
                    .unwrap();
                    fragile_units.push(u);
                }
            }
        }
    }
    assert!(!fragile_units.is_empty());

    // End attacker's turn, then end defender's turn so attacker's next turn starts and advances
    // the Magic Vortex.
    act(&mut s, 0, battle, Act::Done { unit: attacker }).unwrap();
    let d_units = s.battles.get(&battle).unwrap().sides[0].units.clone();
    for du in d_units {
        if s.battles
            .get(&battle)
            .unwrap()
            .combatants
            .get(&du)
            .is_some_and(|c| !c.done)
        {
            act(&mut s, 1, battle, Act::Done { unit: du.0 }).unwrap();
        }
    }
    let _ = defender;

    let moved_cell = vortex_cell(&s, ench_id).expect("vortex still tracked");
    assert_ne!(moved_cell, start_cell, "Magic Vortex moved on turn advance");
    let any_damaged = fragile_units.iter().any(|u| {
        s.battles
            .get(&battle)
            .and_then(|b| b.combatants.get(u))
            .is_none_or(|c| c.figures < 10 || c.wounds > 0)
    });
    assert!(
        any_damaged,
        "Magic Vortex must deal 5-strength magic damage to units in its path"
    );

    // End the battle by fleeing and verify the enchantment and vortex position are cleaned up.
    act(&mut s, 0, battle, Act::Flee { unit: attacker }).unwrap();
    assert!(!s.battles.contains(&battle));
    assert!(
        !s.enchantments.contains(&ench_id),
        "Magic Vortex enchantment must be removed when battle ends"
    );
    assert_eq!(
        vortex_cell(&s, ench_id),
        None,
        "Magic Vortex accumulator state must be cleaned up when battle ends"
    );
}

#[test]
fn combat_summoning_enforces_max_side_units_of_18() {
    let mut s = game();
    let (attacker, battle) = attack(&mut s);
    set_mana(&mut s, 0, 1000);
    s.ruleset_mut().unit_profiles.insert(
        "test:unit/phantom".into(),
        mysteries_core::ruleset::UnitProfile {
            figures: 1,
            hits: 1,
            melee: 2,
            defence: 1,
            to_hit: 30,
            to_defend: 30,
            ..Default::default()
        },
    );
    let summon_spell = "test:spell/phantom-warriors";
    let animate_spell = "test:spell/animate-dead";
    s.ruleset_mut()
        .combat_spell_costs
        .insert(summon_spell.into(), 10);
    s.ruleset_mut().combat_effects.insert(
        summon_spell.into(),
        vec!["combat:summon=test:unit/phantom".into()],
    );
    s.ruleset_mut()
        .combat_spell_costs
        .insert(animate_spell.into(), 10);
    s.ruleset_mut()
        .combat_effects
        .insert(animate_spell.into(), vec!["combat:animateDead".into()]);
    learn(&mut s, 0, summon_spell);
    learn(&mut s, 0, animate_spell);

    // Fill attacker's side to 18 units (1 existing + 17 additional, plus 1 fallen defender for
    // Animate Dead to target).
    let active = usize::from(s.battles.get(&battle).unwrap().active);
    let fallen_id = spawn(&mut s, 1, 5, 5);
    profile(&mut s, fallen_id, 1, 2, 1, 1);
    transact(&mut s, |tx| {
        let mut b = tx.state().battles.get(&battle).unwrap().clone();
        b.sides[1 - active]
            .units
            .push(mysteries_std::ids::UnitId(fallen_id));
        tx.state();
        for _ in 1..18 {
            let u = tx.create_unit(mysteries_core::state::Unit {
                x: 5,
                y: 5,
                c: Default::default(),
                owner: b.sides[active].wizard,
                moves_left: 0,
            });
            b.sides[active].units.push(u);
        }
        let mut bw = mysteries_core::state::BattleWriter::new(tx, battle);
        bw.set_sides(b.sides);
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert_eq!(
        s.battles.get(&battle).unwrap().sides[active].units.len(),
        18
    );

    // Summon spell at cap must not exceed 18 units.
    cast(&mut s, 0, battle, attacker, summon_spell).unwrap();
    assert_eq!(
        s.battles.get(&battle).unwrap().sides[active].units.len(),
        18,
        "combat summon must not exceed MAX_SIDE_UNITS = 18"
    );

    // Advance to next turn so wizard can cast Animate Dead at cap; it also must not exceed 18.
    act(&mut s, 0, battle, Act::Done { unit: attacker }).unwrap();
    let other = s.battles.get(&battle).unwrap().sides[1 - active]
        .units
        .clone();
    for u in other {
        if s.battles
            .get(&battle)
            .unwrap()
            .combatants
            .get(&u)
            .is_some_and(|c| !c.done)
        {
            act(&mut s, 1, battle, Act::Done { unit: u.0 }).unwrap();
        }
    }
    cast(&mut s, 0, battle, attacker, animate_spell).unwrap();
    assert_eq!(
        s.battles.get(&battle).unwrap().sides[active].units.len(),
        18,
        "Animate Dead must not exceed MAX_SIDE_UNITS = 18"
    );
}
