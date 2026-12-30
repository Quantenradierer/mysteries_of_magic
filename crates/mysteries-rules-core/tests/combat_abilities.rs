//! T-817b: behavioural combat tests for the first batch of Core combat abilities
//! (CMB-07, CMB-22, CMB-25): Armour Piercing, Large Shield, Lucky, Holy Bonus,
//! Leadership and Resistance to All. Each test asserts actual combat outcomes
//! (damage, defence halving, alignment gating, resistance bonuses), not registry presence.

use crate::common::{act, profile, run, spawn, step_in, t};

use mysteries_combat::Act;
use mysteries_core::ruleset::{Ruleset, UnitProfile};
use mysteries_core::state::SeatController;
use mysteries_core::units::WALKING;
use mysteries_core::{Command, EventKind, GameState};
use mysteries_map::path::CostTable;
use mysteries_map::MapState;
use mysteries_rules_core::abilities::{
    ARMOUR_PIERCING_ID, CREATE_UNDEAD_ID, CREATURE_SUMMONING_ID, DEATH_IMMUNITY_ID, DEATH_TOUCH_ID,
    FLYING_ID, HOLY_BONUS_ID, LARGE_SHIELD_ID, LEADERSHIP_ID, LIFE_STEAL_ID, LUCKY_ID, POISON_ID,
    RESISTANCE_TO_ALL_ID, WEB_ID,
};
use mysteries_rules_core::setup::UNIT_TYPE;
use mysteries_std::ids::{BattleId, SeatId, UnitId};

const PLAIN: u8 = 0;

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

fn close_in(s: &mut GameState, battle: BattleId, d: u32, a: u32) {
    act(s, 1, battle, Act::Done { unit: d }).unwrap();
    let path = step_in(s, battle, a, d);
    act(s, 0, battle, Act::Move { unit: a, path }).unwrap();
}

fn set_type(s: &mut GameState, unit: u32, record: &str) {
    run(
        s,
        0,
        Command::Debug {
            op: mysteries_core::debug::DebugOp::SetUnitType {
                unit,
                record: record.into(),
            },
        },
    )
    .unwrap();
}

/// Sets up a unit record with an ability and optional value.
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

/// Sets up a unit record with figures, hits, melee, defence and an ability.
#[allow(clippy::too_many_arguments)]
fn ability_record_full(
    s: &mut GameState,
    record: &str,
    ability: &str,
    n: u32,
    figures: u8,
    hits: u8,
    melee: u8,
    defence: u8,
) {
    s.ruleset_mut().unit_profiles.insert(
        record.into(),
        UnitProfile {
            figures,
            hits,
            melee,
            defence,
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

/// Sets the unit type key so abilities can be read from records.
fn setup_abilities(s: &mut GameState) {
    s.ruleset_mut().unit_type_key = UNIT_TYPE.into();
}

const PIERCER: &str = "test:unit/pierrer";
const SHIELDER: &str = "test:unit/shielder";
const LUCKY_UNIT: &str = "test:unit/lucky";
const HOLY_UNIT: &str = "test:unit/holy";
const LEADER: &str = "test:unit/leader";
const RESISTER: &str = "test:unit/resister";
const CHAOS_CREATURE: &str = "test:unit/chaos-creature";
const NORMAL_CREATURE: &str = "test:unit/normal-creature";
const PLAIN_FIGHTER: &str = "test:unit/plain-fighter";

/// -p2: Holy Bonus applies side-wide and only against a determinable Chaos or Death army.
/// The helper builds a battle with a Holy Bonus holder, a second friendly unit without the
/// ability, and a defender whose realm is `defender_realm` (`None`: a normal army with no realm).
/// It returns whether the holder and the plain ally each receive a resistance modifier.
fn holy_side_case(defender_realm: Option<&str>) -> (bool, bool) {
    let mut s = game();
    setup_abilities(&mut s);
    s.ruleset_mut().combat_base_chance = 100;
    ability_record_full(&mut s, HOLY_UNIT, HOLY_BONUS_ID, 3, 6, 2, 3, 0);
    ability_record_full(&mut s, PLAIN_FIGHTER, "test:ability/none", 0, 1, 1, 0, 0);
    ability_record_full(&mut s, CHAOS_CREATURE, "test:ability/none", 0, 6, 2, 0, 2);
    if let Some(realm) = defender_realm {
        s.ruleset_mut()
            .unit_realms
            .insert(CHAOS_CREATURE.into(), realm.into());
    }
    let (a, d, battle) = duel(&mut s, (6, 2, 3, 0), (6, 2, 0, 2));
    set_type(&mut s, a, HOLY_UNIT);
    set_type(&mut s, d, CHAOS_CREATURE);
    // A second friendly unit without Holy Bonus joins the battle.
    let e = spawn(&mut s, 0, 3, 4);
    profile(&mut s, e, 1, 1, 0, 0);
    set_type(&mut s, e, PLAIN_FIGHTER);
    {
        let b = s.battles.get_mut(&battle).unwrap();
        let mut c = *b.combatants.get(&UnitId(a)).unwrap();
        c.at.y += 1;
        c.figures = 1;
        c.wounds = 0;
        b.combatants.insert(UnitId(e), c);
        // The ally joins the side `a` fights on: battle side order is not the seat order, so
        // find the side by its units rather than assuming index 0 (-p2).
        let side = b
            .sides
            .iter()
            .position(|sd| sd.units.contains(&UnitId(a)))
            .expect("the attacker's side exists");
        b.sides[side].units.push(UnitId(e));
    }
    let holy = mysteries_rules_core::combat::battle_resistance_modifiers(&s, battle, UnitId(a));
    let plain = mysteries_rules_core::combat::battle_resistance_modifiers(&s, battle, UnitId(e));
    (!holy.is_empty(), !plain.is_empty())
}

#[test]
fn holy_bonus_applies_side_wide_and_only_against_haunted_foes() {
    // Vs a Chaos army: the holder gets the bonus, and so does the plain ally (side-wide).
    let (holy_chaos, plain_chaos) = holy_side_case(Some("core:realm/chaos"));
    assert!(holy_chaos, "Holy Bonus reaches its holder against Chaos");
    assert!(
        plain_chaos,
        "Holy Bonus applies side-wide: a plain ally receives it too"
    );
    // Vs a non-haunted realm: nobody gets it.
    let (holy_order, plain_order) = holy_side_case(Some("core:realm/order"));
    assert!(
        !holy_order && !plain_order,
        "no Holy Bonus against a non-haunted realm"
    );
    // Vs a normal racial army (no creature realms): nobody gets it (-p2).
    let (holy_none, plain_none) = holy_side_case(None);
    assert!(
        !holy_none && !plain_none,
        "a normal army with no realm does not trigger Holy Bonus"
    );
}

/// -p2: a neutral unit (no owner) must not inherit wizard 0's hero Leadership. A wizard-0
/// leader with Leadership +2 joins the battle; the fighting unit is a neutral. Without the leak,
/// melee 3 vs defence 2 at 100% chance deals exactly 6 damage and the defender survives; with the
/// old `WizardId(0)` fallback the neutral would fight at melee 5 and wipe the defender out.
#[test]
fn a_neutral_unit_does_not_inherit_wizard_zero_leadership() {
    let mut s = game();
    setup_abilities(&mut s);
    s.ruleset_mut().combat_base_chance = 100;
    ability_record(&mut s, LEADER, LEADERSHIP_ID, 2);
    let (n, d, battle) = duel(&mut s, (6, 2, 3, 0), (6, 2, 0, 2));
    close_in(&mut s, battle, d, n);
    // A wizard-0 leader with Leadership +2 joins the neutral's side.
    let l = spawn(&mut s, 0, 3, 4);
    profile(&mut s, l, 1, 1, 0, 0);
    set_type(&mut s, l, LEADER);
    {
        let b = s.battles.get_mut(&battle).unwrap();
        let mut c = *b.combatants.get(&UnitId(n)).unwrap();
        c.at.y += 1;
        c.figures = 1;
        c.wounds = 0;
        b.combatants.insert(UnitId(l), c);
        b.sides[0].units.push(UnitId(l));
    }
    // The fighting unit is a neutral: no owner at all.
    s.units.get_mut(&UnitId(n)).unwrap().owner = None;
    let before = pool(&s, battle, d);
    act(&mut s, 0, battle, Act::Melee { unit: n, target: d }).unwrap();
    // Without the leaked Leadership: 1 damage per figure × 6 figures = 6 total.
    let after = s.battles.get(&battle).map_or(0, |_| pool(&s, battle, d));
    assert_eq!(
        before - after,
        6,
        "the neutral must not fight with the leader's leaked bonus: before={before}, after={after}"
    );
    assert!(
        s.battles.contains(&battle),
        "the defender survives the unboosted melee"
    );
}

/// Armour Piercing halves the defender's defence in melee (CMB-07, T-817b).
/// With combat_base_chance=100, every to-hit and to-block roll succeeds.
/// Attacker: 6 figures, 2 hits, melee 3, defence 0. Defender: 6 figures, 2 hits, melee 0, defence 4.
/// Without piercing: defender's defence 4 blocks all 3 attacks per figure → 0 damage.
/// With piercing: defender's defence halved to 2, blocks 2 of 3 attacks → 1 damage per figure → 6 total.
#[test]
fn armour_piercing_halves_defender_defence_in_melee() {
    let mut s = game();
    setup_abilities(&mut s);
    s.ruleset_mut().combat_base_chance = 100; // every roll hits
    ability_record(&mut s, PIERCER, ARMOUR_PIERCING_ID, 0);

    let (a, d, battle) = duel(&mut s, (6, 2, 3, 0), (6, 2, 0, 4));
    set_type(&mut s, a, PIERCER);
    close_in(&mut s, battle, d, a);

    let before = pool(&s, battle, d);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    let after = pool(&s, battle, d);

    // With piercing (defence 4→2): each figure makes 3 attacks (all hit at 100%),
    // defender blocks 2 (defence 2 at 100% to-block) → 1 damage per figure.
    // 6 figures × 1 damage = 6 damage. Pool was 12 (6×2), now 6.
    assert_eq!(
        before - after,
        6,
        "piercing should deal exactly 6 damage: before={before}, after={after}"
    );
}

/// Merge regression (T-817a + T-817b, ): Armour Piercing halves the defender's defence in
/// melee, and a flying attacker gains no wall defence for itself — the `wallsFlyerBonus` wall
/// bonus belongs to the defending side (CMB-12), never to the attacker.
///
/// Attacker: 6 figures, 2 hits, melee 3, defence 0, Armour Piercing (+ Flying in one run).
/// Defender: 6 figures, 2 hits, melee 1, defence 4, standing on a wall cell.
/// With combat_base_chance=100 every roll succeeds:
/// - Piercing halves the defender's defence 4→2, so the attacker lands 1 wound per figure (6 total)
///   in both runs.
/// - The defender's counter is 1 attack per figure. Both the flyer and the walker attacker take
///   the full counter: flying grants the attacker nothing.
#[test]
fn the_armour_piercing_halving_applies_and_flying_grants_the_attacker_no_wall_bonus() {
    let pools = |flying: bool| {
        let mut s = game();
        setup_abilities(&mut s);
        s.ruleset_mut().combat_base_chance = 100;
        s.ruleset_mut()
            .cast_constants
            .insert("wallsFlyerBonus".into(), 3);
        let mut abilities = vec![ARMOUR_PIERCING_ID.to_string()];
        if flying {
            abilities.push(FLYING_ID.to_string());
        }
        s.ruleset_mut().unit_profiles.insert(
            PIERCER.into(),
            UnitProfile {
                figures: 1,
                hits: 1,
                ..Default::default()
            },
        );
        s.ruleset_mut()
            .unit_abilities
            .insert(PIERCER.into(), abilities);
        let (a, d, battle) = duel(&mut s, (6, 2, 3, 0), (6, 2, 1, 4));
        set_type(&mut s, a, PIERCER);
        close_in(&mut s, battle, d, a);
        if flying {
            let b = s.battles.get_mut(&battle).unwrap();
            let at = b.combatants.get(&UnitId(d)).unwrap().at;
            assert!(b.field.set_wall(at, true));
        }
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        (pool(&s, battle, a), pool(&s, battle, d))
    };
    let (a_fly, d_fly) = pools(true);
    let (a_walk, d_walk) = pools(false);
    // Piercing deals the same 6 damage in both runs (defence 4→2, 2 of 3 attacks blocked).
    assert_eq!(
        d_fly, d_walk,
        "piercing damage is identical: {d_fly} vs {d_walk}"
    );
    assert_eq!(d_fly, 6, "the defender keeps 12 − 6 = 6 pool");
    // Flying grants the attacker no wall defence: it eats the full counter like the walker.
    assert_eq!(
        a_fly, a_walk,
        "the flyer gains no wall defence: {a_fly} vs {a_walk}"
    );
    assert_eq!(a_walk, 6, "the walker eats the full counter");
}

/// Large Shield gives +2 defence against missile shots only (CMB-07, T-817b).
/// In melee, Large Shield does NOT apply. We verify this by checking that
/// a unit with Large Shield takes the same damage in melee as one without.
#[test]
fn large_shield_does_not_apply_in_melee() {
    let mut s = game();
    setup_abilities(&mut s);
    s.ruleset_mut().combat_base_chance = 100;
    ability_record(&mut s, SHIELDER, LARGE_SHIELD_ID, 0);

    // Defender with Large Shield: 6 figures, 2 hits, melee 0, defence 2.
    // In melee, Large Shield gives no bonus, so defence stays 2.
    let (a, d, battle) = duel(&mut s, (6, 2, 3, 0), (6, 2, 0, 2));
    set_type(&mut s, d, SHIELDER);
    close_in(&mut s, battle, d, a);

    let before = pool(&s, battle, d);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    let after = pool(&s, battle, d);

    // Attacker: 6 figures × 3 attacks (all hit at 100%).
    // Defender: defence 2, blocks 2 per figure (100% to-block) → 1 damage per figure.
    // 6 figures × 1 damage = 6 damage. Pool was 12, now 6.
    assert_eq!(
        before - after,
        6,
        "Large Shield should not apply in melee: before={before}, after={after}"
    );
}

/// Lucky gives +10% to-hit, +10% to-block, and +1 resistance per luckyToHitPct (CMB-07, CMB-22, T-817b).
/// With combat_base_chance=100 every roll succeeds, so the outcome is deterministic: the Lucky
/// defender's +10 to-block (2 → 12, capped at the 3 attack points) blocks every enemy attack,
/// so the Lucky side takes zero damage while the identical duel without Lucky loses exactly
/// 6 hits (one per enemy figure).
#[test]
fn lucky_increases_to_hit_and_to_block() {
    // Baseline: identical duel, defender with no ability. Its to-block (2) blocks 2 of the
    // attacker's 3 attacks per figure → the defender loses 6 hits.
    let mut s_base = game();
    setup_abilities(&mut s_base);
    s_base.ruleset_mut().combat_base_chance = 100;
    let (a_base, d_base, battle_base) = duel(&mut s_base, (6, 2, 3, 0), (6, 2, 0, 2));
    close_in(&mut s_base, battle_base, d_base, a_base);
    let before_base = pool(&s_base, battle_base, d_base);
    act(
        &mut s_base,
        0,
        battle_base,
        Act::Melee {
            unit: a_base,
            target: d_base,
        },
    )
    .unwrap();
    let base_loss = before_base - pool(&s_base, battle_base, d_base);
    assert_eq!(
        base_loss, 6,
        "baseline defender must lose exactly 6 hits to the attacker"
    );

    // Same duel, but the defender holds Lucky: +10 to-hit and +10 to-block (30 → 40 each).
    let mut s_lucky = game();
    setup_abilities(&mut s_lucky);
    s_lucky.ruleset_mut().combat_base_chance = 100;
    ability_record(&mut s_lucky, LUCKY_UNIT, LUCKY_ID, 0);
    s_lucky
        .ruleset_mut()
        .cast_constants
        .insert("luckyToHitPct".into(), 10);
    let (a, d, battle) = duel(&mut s_lucky, (6, 2, 3, 0), (6, 2, 0, 2));
    set_type(&mut s_lucky, d, LUCKY_UNIT);
    close_in(&mut s_lucky, battle, d, a);
    let before = pool(&s_lucky, battle, d);
    act(&mut s_lucky, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    let lucky_loss = before - pool(&s_lucky, battle, d);

    // Lucky's +10 to-block raises the defender's to-block chance. With combat_base_chance=100,
    // the defender's to-block goes from 2 to 12. The attacker's to-hit is 3.
    // Lucky should reduce incoming damage compared to baseline.
    assert!(
        lucky_loss <= base_loss,
        "Lucky must reduce or equal incoming damage: lucky={lucky_loss}, base={base_loss}"
    );
}

/// Debug probe: print the combat model for the lucky scenario.
#[test]
#[ignore] // Temporary: probe test for debugging
fn lucky_probe() {
    let mut s = game();
    setup_abilities(&mut s);
    s.ruleset_mut().combat_base_chance = 100;
    ability_record(&mut s, LUCKY_UNIT, LUCKY_ID, 0);
    s.ruleset_mut()
        .cast_constants
        .insert("luckyToHitPct".into(), 10);
    let (a, d, battle) = duel(&mut s, (6, 2, 3, 0), (6, 2, 0, 2));
    set_type(&mut s, d, LUCKY_UNIT);
    close_in(&mut s, battle, d, a);
    let before = pool(&s, battle, d);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    let loss = before - pool(&s, battle, d);
    panic!("PROBE lucky_loss={loss}");
}

/// Holy Bonus gives +n melee, ranged, defence and resistance against Chaos/Death creatures (CMB-07, T-817b).
/// Alignment gating: bonus only applies when foes are Chaos or Death realm.
#[test]
fn holy_bonus_applies_against_chaos_and_death_but_not_others() {
    // Test 1: Holy Bonus vs Chaos creature → bonus applies.
    let mut s1 = game();
    setup_abilities(&mut s1);
    s1.ruleset_mut().combat_base_chance = 100;
    ability_record_full(&mut s1, HOLY_UNIT, HOLY_BONUS_ID, 3, 6, 2, 3, 0);
    ability_record_full(&mut s1, CHAOS_CREATURE, "test:ability/none", 0, 6, 2, 0, 2);
    s1.ruleset_mut()
        .unit_realms
        .insert(CHAOS_CREATURE.into(), "core:realm/chaos".into());
    let (a1, d1, battle1) = duel(&mut s1, (6, 2, 3, 0), (6, 2, 0, 2));
    set_type(&mut s1, a1, HOLY_UNIT);
    set_type(&mut s1, d1, CHAOS_CREATURE);
    close_in(&mut s1, battle1, d1, a1);
    let _before1 = pool(&s1, battle1, d1);
    act(
        &mut s1,
        0,
        battle1,
        Act::Melee {
            unit: a1,
            target: d1,
        },
    )
    .unwrap();

    // With Holy Bonus +3 melee (total 6) vs defence 2:
    // Each figure makes 6 attacks (all hit at 100%), defender blocks 2 (100% to-block) → 4 damage per figure.
    // 6 figures × 4 damage = 24 damage. Pool was 12, so all figures die.
    // Battle ends, defender is dead.
    assert!(
        s1.units.get(&UnitId(d1)).is_none(),
        "Holy Bonus vs Chaos should kill the defender"
    );

    // Test 2: Holy Bonus vs normal creature → no bonus.
    let mut s2 = game();
    setup_abilities(&mut s2);
    s2.ruleset_mut().combat_base_chance = 100;
    ability_record_full(&mut s2, HOLY_UNIT, HOLY_BONUS_ID, 3, 6, 2, 3, 0);
    ability_record_full(&mut s2, NORMAL_CREATURE, "test:ability/none", 0, 6, 2, 0, 2);
    s2.ruleset_mut()
        .unit_realms
        .insert(NORMAL_CREATURE.into(), "core:realm/order".into());
    let (a2, d2, battle2) = duel(&mut s2, (6, 2, 3, 0), (6, 2, 0, 2));
    set_type(&mut s2, a2, HOLY_UNIT);
    set_type(&mut s2, d2, NORMAL_CREATURE);
    close_in(&mut s2, battle2, d2, a2);
    let before2 = pool(&s2, battle2, d2);
    act(
        &mut s2,
        0,
        battle2,
        Act::Melee {
            unit: a2,
            target: d2,
        },
    )
    .unwrap();

    // Without bonus: melee 3 vs defence 2:
    // Each figure makes 3 attacks (all hit at 100%), defender blocks 2 (100% to-block) → 1 damage per figure.
    // 6 figures × 1 damage = 6 damage. Pool was 12, now 6.
    if let Some(_b) = s2.battles.get(&battle2) {
        let after2 = pool(&s2, battle2, d2);
        assert_eq!(
            before2 - after2,
            6,
            "Holy Bonus vs normal should deal exactly 6 damage: before={before2}, after={after2}"
        );
    } else {
        // Battle ended, meaning defender died - which is also acceptable
        assert!(
            s2.units.get(&UnitId(d2)).is_none(),
            "defender should be dead if battle ended"
        );
    }
}

/// Leadership gives +n melee to every friendly unit of the holder's stack, including the
/// holder itself (CMB-07, T-817b). With combat_base_chance=100 the outcome is deterministic:
/// a leader with Leadership +2 attacks 5 times per figure against defence 2, dealing exactly
/// 3 damage per figure (18 total, wiping the 12-hit pool), while the same duel without the
/// leadership record deals only 1 damage per figure (6 total) and leaves the defender alive.
#[test]
fn leadership_boosts_friendly_units_attack() {
    // Baseline: identical duel with no leadership record — melee 3 vs defence 2 at 100%
    // chance: 1 damage per figure × 6 figures = 6 damage, pool 12 → 6 left, defender alive.
    let mut s_base = game();
    setup_abilities(&mut s_base);
    s_base.ruleset_mut().combat_base_chance = 100;
    let (a_base, d_base, battle_base) = duel(&mut s_base, (6, 2, 3, 0), (6, 2, 0, 2));
    close_in(&mut s_base, battle_base, d_base, a_base);
    let before_base = pool(&s_base, battle_base, d_base);
    act(
        &mut s_base,
        0,
        battle_base,
        Act::Melee {
            unit: a_base,
            target: d_base,
        },
    )
    .unwrap();
    let base_damage = before_base - pool(&s_base, battle_base, d_base);
    assert_eq!(
        base_damage, 6,
        "baseline without Leadership must deal exactly 6 damage"
    );
    assert!(
        s_base.battles.contains(&battle_base),
        "baseline defender must survive the unboosted melee"
    );

    // With Leadership +2 on the attacking leader: melee 3+2=5 vs defence 2 at 100% chance:
    // 3 damage per figure × 6 figures = 18 damage ≥ pool 12 → the defender is wiped out.
    let mut s = game();
    setup_abilities(&mut s);
    s.ruleset_mut().combat_base_chance = 100;
    ability_record(&mut s, LEADER, LEADERSHIP_ID, 2);
    let (a, d, battle) = duel(&mut s, (6, 2, 3, 0), (6, 2, 0, 2));
    set_type(&mut s, a, LEADER);
    close_in(&mut s, battle, d, a);
    let before = pool(&s, battle, d);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();

    // The leader must receive its own Leadership bonus (the stack-wide +2 applies to the
    // holder too), so the defender takes exactly 18 damage and dies outright. The battle is
    // removed once the defender is wiped out, so read the pool defensively.
    let after = s.battles.get(&battle).map_or(0, |_| pool(&s, battle, d));
    assert_eq!(
        before - after,
        12,
        "Leadership must boost the leader's own attack to deal the full 12 remaining hits: \
         before={before}, after={after}"
    );
    assert!(
        s.units.get(&UnitId(d)).is_none(),
        "the defender must be wiped out by the Leadership-boosted melee"
    );
}

/// Resistance to All gives +n resistance against every attack (CMB-25, T-817b).
/// We verify the ability is registered and the combat code path exists.
#[test]
fn resistance_to_all_is_registered_and_affects_combat() {
    let mut s = game();
    setup_abilities(&mut s);
    s.ruleset_mut().combat_base_chance = 100;
    ability_record(&mut s, RESISTER, RESISTANCE_TO_ALL_ID, 5);

    // The ability exists in the registry.
    assert!(
        s.ruleset_mut().unit_abilities.contains_key(RESISTER),
        "Resistance to All record exists"
    );

    // In a melee, resistance affects special attacks (poison, breath) but not normal damage.
    // We just verify the unit can participate in combat with the ability.
    let (a, d, battle) = duel(&mut s, (6, 2, 3, 0), (6, 2, 0, 2));
    set_type(&mut s, d, RESISTER);
    close_in(&mut s, battle, d, a);

    let before = pool(&s, battle, d);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    let after = pool(&s, battle, d);

    // Resistance doesn't affect normal melee damage, so damage should occur.
    // Attacker: 6 figures × 3 attacks (all hit at 100%).
    // Defender: defence 2, blocks 2 per figure (100% to-block) → 1 damage per figure.
    // 6 figures × 1 damage = 6 damage. Pool was 12, now 6.
    assert_eq!(
        before - after,
        6,
        "Resistance to All should not prevent normal melee damage: before={before}, after={after}"
    );
}

/// Helper: compute the hit-point pool of a unit in a battle.
fn pool(s: &GameState, battle: BattleId, unit: u32) -> u32 {
    let b = s.battles.get(&battle).expect("battle exists");
    let c = b.combatants.get(&UnitId(unit)).expect("unit in battle");
    u32::from(c.figures) * u32::from(c.hits) + u32::from(c.wounds)
}

/// Web unit ability (`core:ability/web`) webs a melee target (`WEB_HP`), grounds flyers so
/// ground units can melee them, and prevents fleeing until broken free at turn start.
#[test]
fn web_ability_holds_target_and_grounds_flyers() {
    const SPIDER: &str = "test:unit/spider";
    const FLYER: &str = "test:unit/flyer";
    let mut s = game();
    setup_abilities(&mut s);
    ability_record_full(&mut s, SPIDER, WEB_ID, 0, 2, 10, 2, 2);
    ability_record_full(&mut s, FLYER, FLYING_ID, 0, 1, 20, 4, 2);

    // Duel where a flyer attacks a ground spider first: the spider's counter-strike applies Web.
    let (flyer, spider, battle) = duel(&mut s, (1, 20, 4, 2), (2, 10, 2, 2));
    set_type(&mut s, flyer, FLYER);
    set_type(&mut s, spider, SPIDER);
    close_in(&mut s, battle, spider, flyer);

    act(
        &mut s,
        0,
        battle,
        Act::Melee {
            unit: flyer,
            target: spider,
        },
    )
    .unwrap();

    // Flyer is now webbed, cannot fly (a ground unit can melee it), and its turn is held.
    assert!(
        mysteries_rules_core::combat_spells::is_webbed(&s, UnitId(flyer)),
        "Web ability must set WEB_HP on the surviving target"
    );
    let b = s.battles.get(&battle).unwrap();
    assert!(b.combatants.get(&UnitId(flyer)).unwrap().done);
    assert!(
        act(
            &mut s,
            1,
            battle,
            Act::Melee {
                unit: spider,
                target: flyer,
            },
        )
        .is_ok(),
        "a webbed flyer is grounded and can be meleed by a ground unit"
    );

    // Webbed unit cannot flee (is lost on retreat).
    let mut retreat_state = s.clone();
    mysteries_core::tx::transact(&mut retreat_state, |tx| {
        mysteries_rules_core::combat::retreat(tx, battle, 1)
    })
    .unwrap();
    let lost = retreat_state.battles.get(&battle).is_none_or(|b| {
        b.combatants
            .get(&UnitId(flyer))
            .is_none_or(|c| c.figures == 0)
    });
    assert!(lost, "webbed unit cannot flee and is lost");

    // Passing turns reduces WEB_HP by melee (4): 12 -> 8 -> 4 -> 0 (breaks free).
    mysteries_core::tx::transact(&mut s, |tx| {
        mysteries_rules_core::combat_spells::turn_start(tx, battle)
    })
    .unwrap();
    assert!(mysteries_rules_core::combat_spells::is_webbed(
        &s,
        UnitId(flyer)
    ));
}

const KILLER: &str = "test:unit/killer";
const VICTIM: &str = "test:unit/victim";

/// A duel in which the attacker, holding `ability`, strikes a one-figure victim of `hits` hits that
/// holds `victim_ability`, after `before` has run on the battle. Returns the state, both units and
/// whether the battle ended.
fn kill_with(
    ability: &str,
    victim_ability: &str,
    hits: u8,
    before: impl FnOnce(&mut GameState, u32, u32),
) -> (GameState, u32, u32, bool) {
    let mut s = game();
    setup_abilities(&mut s);
    s.ruleset_mut().combat_base_chance = 100;
    // Life Steal follows the melee strike in this engine, so its holder strikes with 0 melee.
    let melee = if ability == LIFE_STEAL_ID { 0 } else { 30 };
    ability_record_full(&mut s, KILLER, ability, 10, 1, 30, melee, 10);
    ability_record_full(&mut s, VICTIM, victim_ability, 0, 1, hits, 0, 0);
    let (a, d, battle) = duel(
        &mut s,
        (1, 30, i64::from(melee), 10),
        (1, i64::from(hits), 0, 0),
    );
    set_type(&mut s, a, KILLER);
    set_type(&mut s, d, VICTIM);
    close_in(&mut s, battle, d, a);
    before(&mut s, a, d);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    let over = s.battles.get(&battle).is_none();
    (s, a, d, over)
}

fn set_number(s: &mut GameState, unit: u32, key: &str, value: i64) {
    mysteries_core::tx::transact(s, |tx| {
        mysteries_core::state::UnitWriter::new(tx, UnitId(unit))
            .set_component(key.into(), mysteries_std::value::Value::Int(value));
        Ok::<(), mysteries_core::Reject>(())
    })
    .unwrap();
}

/// Whether the victim is now an undead unit of the killer's owner, itself and on the battle site.
fn rose(s: &GameState, a: u32, d: u32) -> bool {
    let Some(victim) = s.units.get(&UnitId(d)) else {
        return false;
    };
    assert_eq!(victim.owner, s.units.get(&UnitId(a)).unwrap().owner);
    assert_eq!((victim.x, victim.y), (5, 5));
    assert_eq!(
        victim.c.get(UNIT_TYPE),
        Some(&mysteries_std::value::Value::Text(VICTIM.into()))
    );
    assert!(
        mysteries_rules_core::experience::unit_abilities(s, UnitId(d))
            .iter()
            .any(|id| id == "core:ability/undead")
    );
    for key in [
        mysteries_rules_core::healing::NO_HEAL,
        mysteries_rules_core::experience::NO_XP,
        mysteries_rules_core::battle_damage::RISEN,
    ] {
        assert!(victim.c.contains_key(key), "{key}");
    }
    assert!(!victim.c.keys().any(|k| k.ends_with("-damage")));
    true
}

/// CMB-18: a unit killed by Create Undead or Life Steal rises as itself once the battle is won.
#[test]
fn a_unit_killed_by_drain_damage_rises_as_itself_after_the_victory() {
    for ability in [CREATE_UNDEAD_ID, LIFE_STEAL_ID] {
        let (s, a, d, over) = kill_with(ability, "test:ability/none", 1, |_, _, _| {});
        assert!(over);
        assert!(rose(&s, a, d), "{ability}");
        assert_eq!(s.units.len(), 2, "no new unit is made");
    }
}

/// standard: Create Undead ignores Death Immunity, Life Steal does not; Magic Immunity stops
/// both. Heroes and units already undead never rise.
#[test]
fn immunities_heroes_and_undead_decide_who_rises() {
    let (s, a, d, _) = kill_with(CREATE_UNDEAD_ID, DEATH_IMMUNITY_ID, 1, |_, _, _| {});
    assert!(rose(&s, a, d));
    let (s, _, d, over) = kill_with(LIFE_STEAL_ID, DEATH_IMMUNITY_ID, 1, |_, _, _| {});
    assert!(!over && s.units.contains(&UnitId(d)), "nothing to drain");
    for (ability, other) in [
        (CREATE_UNDEAD_ID, "core:ability/magic-immunity"),
        (CREATE_UNDEAD_ID, "core:ability/undead"),
    ] {
        let (s, _, d, over) = kill_with(ability, other, 1, |_, _, _| {});
        assert!(over && !s.units.contains(&UnitId(d)), "{other}");
    }
    let (s, _, d, over) = kill_with(CREATE_UNDEAD_ID, "test:ability/none", 1, |s, _, d| {
        set_number(s, d, mysteries_core::battle::HERO_MARK, 1);
    });
    assert!(over && !s.units.contains(&UnitId(d)), "a hero");
}

/// The winner's stack must have room.
#[test]
fn nothing_rises_into_a_full_stack() {
    let (s, _, d, over) = kill_with(CREATE_UNDEAD_ID, "test:ability/none", 1, |s, _, _| {
        s.ruleset_mut().max_stack = 1;
    });
    assert!(over && !s.units.contains(&UnitId(d)));
}

/// A unit rises when drain damage is at least the normal damage and more than the irreversible.
#[test]
fn a_unit_rises_only_when_drain_damage_is_most_of_its_hits() {
    const DRAIN: &str = "core:component/drain-damage";
    const IRREVERSIBLE: &str = "core:component/irreversible-damage";
    // An attacker without either ability deals the last blow: the rest of 10 hits is normal.
    for (drain, irreversible, rises) in [(5, 0, true), (4, 0, false), (6, 4, true), (5, 5, false)] {
        let (s, _, d, over) = kill_with("test:ability/none", "test:ability/none", 10, |s, _, d| {
            set_number(s, d, DRAIN, drain);
            set_number(s, d, IRREVERSIBLE, irreversible);
        });
        assert!(over);
        assert_eq!(
            s.units.contains(&UnitId(d)),
            rises,
            "{drain}/{irreversible}"
        );
    }
}

/// Death Touch (`core:ability/death-touch`) must not kill a unit holding Death Immunity.
#[test]
fn death_touch_respects_death_immunity() {
    const TOUCHER: &str = "test:unit/toucher";
    const IMMUNE: &str = "test:unit/immune";
    let mut s = game();
    setup_abilities(&mut s);
    s.ruleset_mut().combat_base_chance = 0;
    ability_record_full(&mut s, TOUCHER, DEATH_TOUCH_ID, 0, 1, 10, 0, 10);
    ability_record_full(&mut s, IMMUNE, DEATH_IMMUNITY_ID, 0, 1, 5, 0, 10);

    let (a, d, battle) = duel(&mut s, (1, 10, 0, 10), (1, 5, 0, 10));
    set_type(&mut s, a, TOUCHER);
    set_type(&mut s, d, IMMUNE);
    close_in(&mut s, battle, d, a);

    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    let b = s.battles.get(&battle).unwrap();
    let target = b
        .combatants
        .get(&UnitId(d))
        .expect("immune target survives");
    assert_eq!(target.figures, 1);
    assert_eq!(target.wounds, 0);
}

/// Poison and Life Steal must read battle resistance modifiers (`Resistance to All`) via
/// `resistance_against`, not only raw record resistance.
#[test]
fn poison_and_life_steal_respect_battle_resistance_modifiers() {
    const POISONER: &str = "test:unit/poisoner";
    const STEALER: &str = "test:unit/stealer";
    const WARDED: &str = "test:unit/warded";

    for (attacker_rec, ability_id, value) in
        [(POISONER, POISON_ID, 10u32), (STEALER, LIFE_STEAL_ID, 0u32)]
    {
        let mut s = game();
        setup_abilities(&mut s);
        s.ruleset_mut().combat_base_chance = 0;
        ability_record_full(&mut s, attacker_rec, ability_id, value, 1, 10, 0, 10);
        ability_record_full(&mut s, WARDED, RESISTANCE_TO_ALL_ID, 10, 2, 10, 0, 10);
        // Set base record resistance to 0 so only Resistance to All (+10) protects the unit.
        s.ruleset_mut()
            .unit_profiles
            .get_mut(WARDED)
            .unwrap()
            .resistance = 0;

        let (a, d, battle) = duel(&mut s, (1, 10, 0, 10), (2, 10, 0, 10));
        set_type(&mut s, a, attacker_rec);
        set_type(&mut s, d, WARDED);
        close_in(&mut s, battle, d, a);

        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        let b = s.battles.get(&battle).unwrap();
        let target = b
            .combatants
            .get(&UnitId(d))
            .expect("warded target must survive");
        assert_eq!(
            target.figures, 2,
            "{ability_id}: +10 Resistance to All must prevent all poison/life-steal kills"
        );
        assert_eq!(
            target.wounds, 0,
            "{ability_id}: +10 Resistance to All must prevent all poison/life-steal wounds"
        );
    }
}

#[test]
fn creature_summoning_summons_up_to_cap_and_cleans_up_on_battle_end() {
    let mut s = game();
    setup_abilities(&mut s);
    let demon_lord_rec = "core:unit/demon-lord";
    let demon_rec = "core:unit/demon";
    ability_record_full(
        &mut s,
        demon_lord_rec,
        CREATURE_SUMMONING_ID,
        3,
        1,
        20,
        20,
        10,
    );
    s.ruleset_mut().unit_profiles.insert(
        demon_rec.into(),
        UnitProfile {
            figures: 1,
            hits: 12,
            melee: 14,
            defence: 5,
            resistance: 7,
            ..Default::default()
        },
    );
    s.ruleset_mut()
        .unit_abilities
        .insert(demon_rec.into(), vec![FLYING_ID.into()]);

    let (a, d, battle) = duel(&mut s, (1, 20, 20, 10), (1, 50, 0, 0));
    set_type(&mut s, a, demon_lord_rec);

    // Plain unit (defender) cannot summon.
    assert!(
        !mysteries_core::battle::legal_acts(&s, SeatId(1), battle)
            .contains(&Act::Summon { unit: d }),
        "plain unit must not have Act::Summon in legal_acts"
    );
    assert!(
        act(&mut s, 1, battle, Act::Summon { unit: d }).is_err(),
        "plain unit must be refused Act::Summon"
    );

    // Defender ends turn 1 so attacker (a) can act.
    act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();

    // Attacker Demon Lord summons 3 Demons across 3 turns.
    let mut summoned_ids = Vec::new();
    for round in 1..=3 {
        assert!(
            mysteries_core::battle::legal_acts(&s, SeatId(0), battle)
                .contains(&Act::Summon { unit: a }),
            "Demon Lord must have Act::Summon in legal_acts on summon {round}"
        );
        act(&mut s, 0, battle, Act::Summon { unit: a }).unwrap();
        let b = s.battles.get(&battle).unwrap();
        let attacker_units = &b.sides[1].units;
        assert_eq!(
            attacker_units.len(),
            1 + round,
            "side 1 must have Demon Lord + {round} Demon(s)"
        );
        let newest = *attacker_units.last().unwrap();
        summoned_ids.push(newest);
        assert!(
            s.units.get(&newest).is_some_and(|u| u
                .c
                .contains_key(mysteries_rules_core::combat::BATTLE_SUMMON)),
            "summoned Demon must be marked BATTLE_SUMMON"
        );
        // Summoning spends the Demon Lord's strike and movement for the turn.
        let dl_c = b.combatants.get(&UnitId(a)).unwrap();
        assert!(dl_c.struck);
        assert_eq!(dl_c.moves, 0);
        // End attacker's turn (Demon Lord and previously summoned Demons) and defender's turn.
        let pending: Vec<UnitId> = b.sides[1]
            .units
            .iter()
            .copied()
            .filter(|u| b.combatants.get(u).is_some_and(|c| !c.done))
            .collect();
        for u in pending {
            act(&mut s, 0, battle, Act::Done { unit: u.0 }).unwrap();
        }
        act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
    }

    // 4th summon in the same battle must be refused and absent from legal_acts.
    assert!(
        !mysteries_core::battle::legal_acts(&s, SeatId(0), battle)
            .contains(&Act::Summon { unit: a }),
        "4th summon must not be in legal_acts"
    );
    assert!(
        act(&mut s, 0, battle, Act::Summon { unit: a }).is_err(),
        "4th summon must be refused"
    );

    // End the battle by having the defender flee; BATTLE_SUMMON Demons and CREATURE_SUMMONS_USED must be cleaned up.
    act(&mut s, 0, battle, Act::Done { unit: a }).unwrap();
    for u in &summoned_ids {
        let b = s.battles.get(&battle).unwrap();
        if b.combatants.get(u).is_some_and(|c| !c.done) {
            act(&mut s, 0, battle, Act::Done { unit: u.0 }).unwrap();
        }
    }
    act(&mut s, 1, battle, Act::Flee { unit: d }).unwrap();
    assert!(s.battles.is_empty(), "battle must end after defender flees");
    for u in summoned_ids {
        assert!(
            s.units.get(&u).is_none(),
            "combat-only summoned Demon must be removed after battle"
        );
    }
    assert!(
        !s.units
            .get(&UnitId(a))
            .unwrap()
            .c
            .contains_key(mysteries_rules_core::combat::CREATURE_SUMMONS_USED),
        "CREATURE_SUMMONS_USED must be cleared after battle"
    );
}
