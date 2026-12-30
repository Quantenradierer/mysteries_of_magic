//! Strategic combat (T-093, T-093b, T-093a; CMB-02, CMB-30; AT-CMB-02 engine part; design). The
//! path comes from state, the formula runs on the battle's `combat` stream, and both paths end
//! through the same `combat.end`.
use crate::common::{act, profile, run, set, spawn, t, wizard_of};

use mysteries_combat::Act;
use mysteries_core::battle::{COMBAT_STREAM, RANGED_KEY};
use mysteries_core::options::{OptionValue, STRATEGIC_ONLY};
use mysteries_core::ruleset::{Ruleset, StrategicRules};
use mysteries_core::state::SeatController;
use mysteries_core::units::WALKING;
use mysteries_core::{Command, EventKind, GameState, Outcome, Reject};
use mysteries_map::path::CostTable;
use mysteries_map::MapState;
use mysteries_std::ids::{BattleId, SeatId, UnitId};

const PLAIN: u8 = 0;

fn strategic_rules() -> StrategicRules {
    StrategicRules {
        hit_scale: 3,
        defence_pct: vec![50, 60, 70, 80],
        defence_offset: 2,
        defence_square_pct: 50,
        low_strength: vec![(40, 7), (40, 3), (80, 3)],
        strength_per_point: 20,
        strength_offset: 2,
        ranged_rounds: 3,
        threshold: 10,
        ai_bonus_pct: 50,
        spell_pct: 100,
        melee_rounds: 200,
        ..Default::default()
    }
}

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
        xp_per_kill: 2,
        xp_normal_cap: Some(120),
        xp_hero_cap: Some(1000),
        strategic: Some(strategic_rules()),
        ..Default::default()
    }
}

/// Two seats, each human or AI, with the core rules installed.
fn game(ai: [bool; 2]) -> GameState {
    let mut s = GameState::new_debug(7, 60, 40);
    s.map = MapState::with_seats(s.map.planes.clone(), 2).unwrap();
    *s.ruleset_mut() = ruleset();
    mysteries_rules_core::install(&mut s);
    for seat in 0..2u32 {
        let controller = if ai[seat as usize] {
            SeatController::AiProfile {
                profile: "p".into(),
            }
        } else {
            SeatController::LocalHuman
        };
        run(
            &mut s,
            seat,
            Command::SetSeat {
                seat: SeatId(seat),
                controller,
            },
        )
        .unwrap();
        run(&mut s, seat, Command::CreateWizard { seat: SeatId(seat) }).unwrap();
    }
    s
}

fn only(s: &mut GameState, seat: u32, on: bool) {
    let wizard = wizard_of(s, seat).0;
    run(
        s,
        seat,
        Command::SetOption {
            wizard,
            option: STRATEGIC_ONLY.into(),
            value: OptionValue::Bool(on),
        },
    )
    .unwrap();
}

/// A stack: figures, hit points, melee, defence, ranged strength.
type Stack = (i64, i64, i64, i64, i64);

/// Seat 0 attacks seat 1's unit at (5, 5) from (3, 5) with one unit each.
fn duel(s: &mut GameState, attacker: Stack, defender: Stack) -> (u32, u32, Outcome) {
    let a = spawn(s, 0, 3, 5);
    let d = spawn(s, 1, 5, 5);
    for (unit, p) in [(a, attacker), (d, defender)] {
        profile(s, unit, p.0, p.1, p.2, p.3);
        set(s, unit, RANGED_KEY, p.4);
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
    (a, d, out)
}

fn started(out: &Outcome) -> Option<BattleId> {
    out.events.iter().find_map(|e| match e.kind {
        EventKind::BattleStarted { battle, .. } => Some(BattleId(battle)),
        _ => None,
    })
}

/// The results of the one battle in `out`: winner wizard, losses.
fn ended(out: &Outcome) -> (Option<u32>, [u32; 2]) {
    out.events
        .iter()
        .find_map(|e| match &e.kind {
            EventKind::BattleEnded { winner, losses, .. } => Some((*winner, *losses)),
            _ => None,
        })
        .expect("a battle ended")
}

#[test]
fn at_cmb_02_a_human_battle_is_tactical_while_the_setting_is_off() {
    let mut s = game([false, false]);
    let (_, _, out) = duel(&mut s, (1, 1, 5, 0, 0), (1, 1, 0, 0, 0));
    assert!(started(&out).is_some(), "the tactical screen opens");
    assert_eq!(s.battles.len(), 1);
    assert!(!out
        .events
        .iter()
        .any(|e| matches!(e.kind, EventKind::BattleEnded { .. })));
}

#[test]
fn at_cmb_02_with_the_setting_on_the_battle_resolves_strategically() {
    let mut s = game([false, false]);
    only(&mut s, 0, true);
    // One human with it on and the other off: the other still gets the tactical screen.
    let (_, _, out) = duel(&mut s, (1, 1, 5, 0, 0), (1, 1, 0, 0, 0));
    assert!(started(&out).is_some());

    let mut s = game([false, false]);
    only(&mut s, 0, true);
    only(&mut s, 1, true);
    let (a, d, out) = duel(&mut s, (3, 4, 6, 1, 0), (1, 1, 0, 0, 0));
    assert_eq!(started(&out), None, "no battle opens");
    assert!(s.battles.is_empty(), "no battle row survives");
    let (winner, losses) = ended(&out);
    assert_eq!(winner, Some(wizard_of(&s, 0).0));
    assert_eq!(losses, [1, 0]);
    assert!(
        s.units.get(&UnitId(d)).is_none(),
        "the loser's unit is gone"
    );
    assert!(s.units.get(&UnitId(a)).is_some());
    assert!(
        !s.rng.contains(&mysteries_core::state::StreamKey {
            name: COMBAT_STREAM.into(),
            key: 1
        }),
        "the stream is removed"
    );
    assert!(!s
        .meta()
        .accumulators
        .keys()
        .any(|k| k.starts_with("battle.")));
}

#[test]
fn a_battle_with_no_human_side_is_strategic() {
    // AI against AI.
    let mut s = game([true, true]);
    let (_, _, out) = duel(&mut s, (3, 4, 6, 1, 0), (1, 1, 0, 0, 0));
    assert_eq!(started(&out), None);
    assert!(s.battles.is_empty());
    assert_eq!(ended(&out).1, [1, 0]);
    // A human attacking an AI is tactical; an AI attacking a human too.
    let mut s = game([false, true]);
    let (_, _, out) = duel(&mut s, (1, 1, 5, 0, 0), (1, 1, 0, 0, 0));
    assert!(started(&out).is_some());
}

#[test]
fn no_strategic_constants_keep_every_battle_tactical() {
    let mut s = game([true, true]);
    s.ruleset_mut().strategic = None;
    let (_, _, out) = duel(&mut s, (1, 1, 5, 0, 0), (1, 1, 0, 0, 0));
    assert!(started(&out).is_some());
}

/// Runs a strategic duel between two AI stacks and returns the winner seat and the survivors'
/// figures and wounds, as the unit rows hold them after `combat.end`.
fn pinned(attacker: Stack, defender: Stack) -> (u32, Vec<(u32, i64, i64)>) {
    let mut s = game([false, false]);
    only(&mut s, 0, true);
    only(&mut s, 1, true);
    let (a, d, out) = duel(&mut s, attacker, defender);
    let (winner, _) = ended(&out);
    let seat = u32::from(winner != Some(wizard_of(&s, 0).0));
    let rows = [a, d]
        .into_iter()
        .filter_map(|u| {
            let row = s.units.get(&UnitId(u))?;
            let get = |key: &str| match row.c.get(key) {
                Some(mysteries_std::value::Value::Int(n)) => *n,
                _ => 0,
            };
            Some((
                u,
                get(mysteries_core::battle::FIGURES_KEY),
                get(mysteries_core::battle::WOUNDS_KEY),
            ))
        })
        .collect();
    (seat, rows)
}

#[test]
fn at_cmb_30_three_fixed_armies_pin_the_formula() {
    // 1. A strong stack against a weak one. Attacker: 20 hit points, defence 3 (48 effective hits),
    // melee strength 320; defender: 6 effective hits, melee 26. The first melee round kills the
    // defender, and the defender's 0 to 2 damage costs the attacker no hit point.
    assert_eq!(
        pinned((4, 5, 6, 3, 0), (2, 2, 2, 0, 0)),
        (0, vec![(3, 4, 0)])
    );

    // 2. Archers (ranged strength 133, no melee) against a weak melee stack: the ranged rounds
    // decide it and the defender never reaches the archers.
    assert_eq!(
        pinned((5, 1, 0, 0, 3), (2, 1, 1, 0, 0)),
        (0, vec![(3, 5, 0)])
    );

    // 3. Two equal stacks (9 hit points, 27 * 70% = 18 effective hits, melee 120 each): the
    // winner is the one the combat stream favours, and it pays its share of the damage.
    let first = pinned((3, 3, 3, 1, 0), (3, 3, 3, 1, 0));
    assert_eq!(first, (0, vec![(3, 2, 1)]));
    assert_eq!(first, pinned((3, 3, 3, 1, 0), (3, 3, 3, 1, 0)));
}

#[test]
fn quick_combat_is_the_defenders_before_anything_happens() {
    let mut s = game([false, false]);
    let (a, d, out) = duel(&mut s, (3, 4, 6, 1, 0), (1, 1, 0, 0, 0));
    let battle = started(&out).unwrap();
    // The attacker may not take it, and the defender not for the attacker's side.
    assert_eq!(
        act(&mut s, 0, battle, Act::Quick { side: 1 }).unwrap_err(),
        Reject::NotYourTurn
    );
    assert_eq!(
        act(&mut s, 0, battle, Act::Quick { side: 0 }).unwrap_err(),
        Reject::NotYourTurn
    );
    // After the defender has acted it is too late.
    let mut late = s.clone();
    act(&mut late, 1, battle, Act::Wait { unit: d }).unwrap();
    assert_eq!(
        act(&mut late, 1, battle, Act::Quick { side: 0 }).unwrap_err(),
        Reject::BattleUnderway(battle.0)
    );
    let out = act(&mut s, 1, battle, Act::Quick { side: 0 }).unwrap();
    assert!(s.battles.is_empty());
    let (winner, losses) = ended(&out);
    assert_eq!(winner, Some(wizard_of(&s, 0).0));
    assert_eq!(losses, [1, 0]);
    assert!(s.units.get(&UnitId(a)).is_some());
}

#[test]
fn auto_toggles_the_side_and_the_battle_end_clears_it() {
    let mut s = game([false, false]);
    let (_, d, out) = duel(&mut s, (3, 4, 6, 1, 0), (1, 1, 0, 0, 0));
    let battle = started(&out).unwrap();
    assert!(!mysteries_core::battle::is_auto(&s, battle, 0));
    act(&mut s, 1, battle, Act::Auto { side: 0 }).unwrap();
    assert!(mysteries_core::battle::is_auto(&s, battle, 0));
    assert!(!mysteries_core::battle::is_auto(&s, battle, 1));
    // The other seat cannot toggle a side it does not lead.
    assert_eq!(
        act(&mut s, 0, battle, Act::Auto { side: 0 }).unwrap_err(),
        Reject::NotYourTurn
    );
    act(&mut s, 1, battle, Act::Auto { side: 0 }).unwrap();
    assert!(!mysteries_core::battle::is_auto(&s, battle, 0));
    act(&mut s, 1, battle, Act::Auto { side: 0 }).unwrap();
    // Quick combat ends the battle and drops the toggle.
    act(&mut s, 1, battle, Act::Quick { side: 0 }).unwrap();
    assert!(!mysteries_core::battle::is_auto(&s, battle, 0));
    assert!(s.meta().accumulators.is_empty());
    let _ = d;
}

#[test]
fn neither_side_above_the_melee_threshold_resolves_by_hits() {
    // Melee strength 1 is 40/7 = 5 per figure: both sides stay at or below 10.
    let weak = ((1, 3, 1, 0, 0), (1, 3, 1, 0, 0));
    let mut fixed = game([true, true]);
    let (a, d, out) = duel(&mut fixed, weak.0, weak.1);
    assert_eq!(started(&out), None);
    assert_eq!(ended(&out).1.iter().sum::<u32>(), 1, "one side wins");
    assert!(fixed.units.get(&UnitId(a)).is_some() ^ fixed.units.get(&UnitId(d)).is_some());
}

#[test]
fn strong_sides_do_not_mutually_destroy() {
    let strong = ((4, 5, 6, 3, 0), (4, 5, 6, 3, 0));
    let mut s = game([true, true]);
    let (a, d, out) = duel(&mut s, strong.0, strong.1);
    assert_ne!(ended(&out).1, [1, 1]);
    assert!(s.units.get(&UnitId(a)).is_some() || s.units.get(&UnitId(d)).is_some());
}

#[test]
fn wizard_attack_spell_spends_mana_in_strategic_combat() {
    let mut s = game([true, true]);
    s.ruleset_mut().strategic.as_mut().unwrap().spell_pct = 50;
    s.ruleset_mut().strategic.as_mut().unwrap().mana_cap_pct = 100;
    s.ruleset_mut().combat_effects.insert(
        "test:spell/fireball".into(),
        vec!["combat:attack=10,single".into()],
    );
    let w0 = wizard_of(&s, 0);
    s.wizards
        .get_mut(&w0)
        .unwrap()
        .known
        .insert("test:spell/fireball".into());
    s.wizards.get_mut(&w0).unwrap().mana = 100;
    s.wizards.get_mut(&w0).unwrap().skill_points = 100;
    let _ = duel(&mut s, (2, 2, 2, 1, 0), (2, 2, 2, 1, 0));
    assert!(
        s.wizards.get(&w0).unwrap().mana < 100,
        "wizard knowing CombatEffect::Attack spell must spend mana in strategic combat"
    );
}

#[test]
fn weapon_grade_items_and_enchantments_count_and_unwalled_city_gets_no_wall_bonus() {
    let mut s_plain = game([true, true]);
    let (_, _, out_plain) = duel(&mut s_plain, (2, 3, 2, 1, 0), (2, 3, 3, 1, 0));
    let plain_winner = ended(&out_plain).0;

    let mut s_buffed = game([true, true]);
    s_buffed.ruleset_mut().strategic.as_mut().unwrap().grade_pct = 500;
    s_buffed.ruleset_mut().strategic.as_mut().unwrap().item_pct = 500;
    s_buffed
        .ruleset_mut()
        .strategic
        .as_mut()
        .unwrap()
        .enchant_pct = 500;
    // Give seat 0's unit a Mithril weapon grade, a held item, and a unit enchantment.
    let a = spawn(&mut s_buffed, 0, 3, 5);
    profile(&mut s_buffed, a, 2, 3, 2, 1);
    s_buffed.units.get_mut(&UnitId(a)).unwrap().c.insert(
        mysteries_rules_core::weapons::WEAPON_GRADE.into(),
        mysteries_std::value::Value::Int(2),
    );
    s_buffed.items.insert(
        mysteries_std::ids::ItemId(1),
        mysteries_core::state::Item {
            holder: Some(UnitId(a)),
            ..Default::default()
        },
    );
    s_buffed.enchantments.insert(
        mysteries_std::ids::EnchId(1),
        mysteries_core::state::Enchantment {
            target: mysteries_core::state::TargetRef::Unit(UnitId(a)),
            caster: wizard_of(&s_buffed, 0),
            record: "test:ench/holy-weapon".into(),
            upkeep: 0,
            cost: 10,
        },
    );
    let d = spawn(&mut s_buffed, 1, 5, 5);
    profile(&mut s_buffed, d, 2, 3, 3, 1);
    let res = run(
        &mut s_buffed,
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(3, 5), t(4, 5), t(5, 5)],
        },
    )
    .unwrap();
    let _ = d;
    assert_eq!(plain_winner, Some(wizard_of(&s_plain, 1).0));
    assert_eq!(
        ended(&res).0,
        Some(wizard_of(&s_buffed, 0).0),
        "real weapon grade, hero item, and unit enchantment must boost strategic strength"
    );

    // Unwalled city battle must not grant wall_defence.
    let mut s_city = game([true, true]);
    s_city
        .ruleset_mut()
        .strategic
        .as_mut()
        .unwrap()
        .wall_defence = 50;
    let w1 = wizard_of(&s_city, 1);
    let city_id = mysteries_core::tx::transact(&mut s_city, |tx| {
        Ok(tx.create_city(mysteries_core::state::City {
            x: 5,
            y: 5,
            c: Default::default(),
        }))
    })
    .unwrap();
    run(
        &mut s_city,
        1,
        Command::SetCityOwner {
            city: city_id.0,
            wizard: w1.0,
        },
    )
    .unwrap();
    // Strong attacker vs weak defender in unwalled city: attacker must still win even with wall_defence=50.
    let (_, _, out_city) = duel(&mut s_city, (5, 5, 5, 3, 0), (1, 1, 1, 0, 0));
    assert_eq!(
        ended(&out_city).0,
        Some(wizard_of(&s_city, 0).0),
        "unwalled city must not get wall_defence=50"
    );
}
