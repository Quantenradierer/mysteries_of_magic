//! Battle end, write-back, experience and results (T-038; CMB-03, CMB-05, CMB-18, CMB-19, CMB-26;
//! design to design). Commands go through `apply_envelope`, so each check is a real command.
//! Where a test needs the exact damage of the killing strike, it replays the battle's combat stream
//! from its seed, as the melee tests do.
use crate::common::{act, profile, run, set, spawn, step_in, t, wizard_of};

use mysteries_combat::{figure_strike, wound, Act};
use mysteries_core::battle::{COMBAT_END, COMBAT_STREAM, FIGURES_KEY, WOUNDS_KEY};

use mysteries_core::ruleset::Ruleset;
use mysteries_core::state::{SeatController, StreamKey};
use mysteries_core::units::WALKING;
use mysteries_core::{Command, EventKind, GameState, Outcome};
use mysteries_map::path::CostTable;
use mysteries_map::MapState;
use mysteries_rules_core::combat::{EXPERIENCE, HERO, SUMMONED};
use mysteries_std::hash::stream_seed;
use mysteries_std::ids::{BattleId, SeatId, UnitId};
use mysteries_std::rng::Rng;
use mysteries_std::value::Value;

const PLAIN: u8 = 0;

/// Plains cost one full point; a unit has enough points to walk its side of the field. Combat
/// experience per enemy unit killed is 2 (`xpPerKill` in the test content).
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

/// Sets one integer component on a unit through the debug command.
/// Sets a combat profile on a unit: figures, hit points, melee and defence.
/// Seat 1 defends a unit at (5, 5) and seat 0 attacks it from (3, 5), with the given profiles
/// (figures, hit points, melee, defence). The defender acts first. Returns the attacker, the
/// defender and the battle.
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
    (a, d, battle_of(&out))
}

fn battle_of(out: &Outcome) -> BattleId {
    out.events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::BattleStarted { battle, .. } => Some(BattleId(battle)),
            _ => None,
        })
        .expect("an attack starts a battle")
}

/// Ends the defender's phase, then walks the attacker up the field to the cell in front of the
/// defender's front slot, (8, 1), so it is adjacent to (8, 0).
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

/// The results of the battle `battle` from the outcome: winner, losses, experience, fame, gold.
/// The results of `battle`: winner (`None` for guardians), losses, experience, fame and gold.
type Results = (Option<u32>, [u32; 2], Vec<(u32, u32)>, u32, u32);

fn results(out: &Outcome, battle: BattleId) -> Results {
    out.events
        .iter()
        .find_map(|e| match &e.kind {
            EventKind::BattleEnded {
                battle: id,
                winner,
                losses,
                experience,
                fame,
                gold,
                ..
            } if *id == battle.0 => Some((*winner, *losses, experience.clone(), *fame, *gold)),
            _ => None,
        })
        .expect("a battle end reports its results")
}

#[test]
fn a_won_battle_is_removed_with_its_stream_and_frees_the_survivor() {
    let mut s = game();
    let (a, d, battle) = duel(&mut s, (1, 1, 90, 0), (1, 1, 0, 0));
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();

    assert!(
        s.battles.get(&battle).is_none(),
        "the battle record is removed"
    );
    assert!(
        s.rng
            .get(&StreamKey {
                name: COMBAT_STREAM.into(),
                key: u64::from(battle.0),
            })
            .is_none(),
        "the battle's combat stream is removed"
    );
    assert!(
        !mysteries_core::battle::engaged(&s, UnitId(a)),
        "the survivor is no longer engaged"
    );
    assert!(
        s.units.get(&UnitId(d)).is_none(),
        "the dead unit leaves the units"
    );
    assert!(s.units.get(&UnitId(a)).is_some(), "the survivor stays");
}

#[test]
fn a_won_battle_reports_losses_fame_gold_and_experience() {
    let mut s = game();
    let (a, d, battle) = duel(&mut s, (1, 1, 90, 0), (1, 1, 0, 0));
    close_in(&mut s, battle, d, a);
    let out = act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();

    assert_eq!(
        results(&out, battle),
        (Some(wizard_of(&s, 0).0), [1, 0], vec![(a, 2)], 0, 0),
        "AT-CMB-05: the winner, one defender lost, the attacker's 2 XP, and fame and gold at zero"
    );
    assert!(out.events.iter().any(|e| e.kind
        == EventKind::HookRaised {
            hook: COMBAT_END.into()
        }));
}

#[test]
fn a_battle_result_names_the_units_each_side_lost() {
    let mut s = game();
    let (a, d, battle) = duel(&mut s, (1, 1, 90, 0), (1, 1, 0, 0));
    let key = s.ruleset().unit_type_key.clone();
    s.units
        .get_mut(&UnitId(d))
        .expect("the defender")
        .c
        .insert(key, Value::Text("test:unit/spearman".into()));
    close_in(&mut s, battle, d, a);
    let out = act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    let casualties = out
        .events
        .iter()
        .find_map(|e| match &e.kind {
            EventKind::BattleEnded { casualties, .. } => Some(casualties.clone()),
            _ => None,
        })
        .expect("the battle ended");
    assert_eq!(
        casualties,
        [vec!["test:unit/spearman".to_string()], Vec::<String>::new()],
        "T-858: the defender's record is named, the attacker lost nothing"
    );
}

#[test]
fn three_kills_give_each_surviving_normal_unit_six_xp_and_a_summon_none() {
    // AT-CMB-18. The summon, the killer and a normal bystander attack three defenders. The killer
    // stands at (9, 1), next to all three front-row defenders, and kills one a phase.
    let mut s = game();
    let summon = spawn(&mut s, 0, 3, 5);
    let killer = spawn(&mut s, 0, 3, 5);
    let normal = spawn(&mut s, 0, 3, 5);
    set(&mut s, summon, SUMMONED, 1);
    profile(&mut s, summon, 1, 1, 0, 0);
    profile(&mut s, killer, 1, 1, 90, 0);
    profile(&mut s, normal, 1, 1, 0, 0);
    let ds: Vec<u32> = (0..3).map(|_| spawn(&mut s, 1, 5, 5)).collect();
    for d in &ds {
        profile(&mut s, *d, 1, 1, 0, 0);
    }
    let out = run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![summon, killer, normal],
            path: vec![t(3, 5), t(4, 5), t(5, 5)],
        },
    )
    .unwrap();
    let battle = battle_of(&out);
    let [d1, d2, d3] = [ds[0], ds[1], ds[2]];

    // Phase one: the defenders hand over; the killer walks up column 9 and fights d1 at (8, 0).
    for d in [d1, d2, d3] {
        act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
    }
    let up = step_in(&s, battle, killer, d1);
    act(
        &mut s,
        0,
        battle,
        Act::Move {
            unit: killer,
            path: up,
        },
    )
    .unwrap();
    act(
        &mut s,
        0,
        battle,
        Act::Melee {
            unit: killer,
            target: d1,
        },
    )
    .unwrap();
    for u in [summon, normal, killer] {
        act(&mut s, 0, battle, Act::Done { unit: u }).unwrap();
    }
    // Phase two: the killer fights d2 at (9, 0).
    for d in [d2, d3] {
        act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
    }
    act(
        &mut s,
        0,
        battle,
        Act::Melee {
            unit: killer,
            target: d2,
        },
    )
    .unwrap();
    for u in [summon, normal, killer] {
        act(&mut s, 0, battle, Act::Done { unit: u }).unwrap();
    }
    // Phase three: d3 is the last defender, and its death ends the battle.
    act(&mut s, 1, battle, Act::Done { unit: d3 }).unwrap();
    let out = act(
        &mut s,
        0,
        battle,
        Act::Melee {
            unit: killer,
            target: d3,
        },
    )
    .unwrap();

    let (winner, losses, mut experience, fame, gold) = results(&out, battle);
    experience.sort();
    let mut expected = vec![(killer, 6), (normal, 6)];
    expected.sort();
    assert_eq!(winner, Some(wizard_of(&s, 0).0));
    assert_eq!(losses, [3, 0]);
    assert_eq!(
        experience, expected,
        "each surviving normal unit gets 3 kills x 2 XP"
    );
    assert_eq!((fame, gold), (0, 0));
    for (unit, xp) in [(killer, 6), (normal, 6)] {
        assert_eq!(
            s.units.get(&UnitId(unit)).unwrap().c.get(EXPERIENCE),
            Some(&Value::Int(xp))
        );
    }
    assert!(
        !s.units
            .get(&UnitId(summon))
            .unwrap()
            .c
            .contains_key(EXPERIENCE),
        "a summoned unit gets no experience"
    );
}

#[test]
fn survivors_keep_their_figures_and_wounds_and_the_dead_leave_the_units() {
    let mut s = game();
    let (a, d, battle) = duel(&mut s, (5, 2, 90, 0), (1, 1, 6, 0));
    close_in(&mut s, battle, d, a);

    // The killing strike is the battle's first, so the stream replayed from its seed gives its
    // exact damage: each attacking figure, then each defending figure.
    let mut rng = replay(&s, battle);
    let mut die = || rng.die(10);
    for _ in 0..5 {
        figure_strike(90, 0, 30, 30, &mut die);
    }
    let onto_attacker: u32 = figure_strike(6, 0, 30, 30, &mut die).damage();
    let (mut figures, mut wounds) = (5u8, 0u8);
    wound(&mut figures, &mut wounds, 2, onto_attacker);
    assert!(figures > 0, "the survivor is alive for this check");

    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();

    assert!(s.battles.get(&battle).is_none());
    let unit = s.units.get(&UnitId(a)).expect("the survivor stays");
    assert_eq!(
        unit.c.get(FIGURES_KEY),
        Some(&Value::Int(i64::from(figures)))
    );
    assert_eq!(unit.c.get(WOUNDS_KEY), Some(&Value::Int(i64::from(wounds))));
    assert!(s.units.get(&UnitId(d)).is_none());
}

#[test]
fn a_battle_where_both_sides_fall_goes_to_the_defender() {
    let mut s = game();
    let (a, d, battle) = duel(&mut s, (1, 1, 90, 0), (1, 1, 90, 0));
    close_in(&mut s, battle, d, a);
    let out = act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();

    assert_eq!(
        results(&out, battle),
        (Some(wizard_of(&s, 1).0), [1, 1], vec![], 0, 0)
    );
    assert!(s.units.get(&UnitId(a)).is_none(), "the attacker fell too");
    assert!(s.units.get(&UnitId(d)).is_none());
    assert!(s.battles.get(&battle).is_none());
}

#[test]
fn a_unit_that_starts_a_battle_wounded_fights_with_its_wounds() {
    let mut s = game();
    let a = spawn(&mut s, 0, 3, 5);
    let d = spawn(&mut s, 1, 5, 5);
    profile(&mut s, a, 2, 3, 0, 0);
    set(&mut s, a, WOUNDS_KEY, 1);
    profile(&mut s, d, 1, 1, 0, 0);
    let out = run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(3, 5), t(4, 5), t(5, 5)],
        },
    )
    .unwrap();
    let battle = battle_of(&out);
    let c = s.battles.get(&battle).unwrap().combatants[&UnitId(a)];
    assert_eq!(
        (c.figures, c.wounds),
        (2, 1),
        "write-back wounds are read at battle start"
    );
}

/// Battle experience is capped as it is awarded, before any turn end (UNT-04, AT-UNT-04; design).
/// The state is read straight after the battle ends, with no phase run.
#[test]
fn a_unit_just_under_the_normal_cap_ends_the_battle_at_the_cap() {
    let mut s = game();
    let (a, d, battle) = duel(&mut s, (1, 1, 90, 0), (1, 1, 0, 0));
    set(&mut s, a, EXPERIENCE, 119);
    close_in(&mut s, battle, d, a);
    let out = act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();

    assert_eq!(
        s.units.get(&UnitId(a)).unwrap().c.get(EXPERIENCE),
        Some(&Value::Int(120)),
        "119 + 2 is held at the normal cap of 120"
    );
    assert_eq!(
        results(&out, battle).2,
        vec![(a, 1)],
        "only the 1 XP granted up to the cap is reported"
    );
}

/// A unit at the normal cap that wins gains nothing and is not written.
#[test]
fn a_unit_at_the_normal_cap_gains_no_battle_experience() {
    let mut s = game();
    let (a, d, battle) = duel(&mut s, (1, 1, 90, 0), (1, 1, 0, 0));
    set(&mut s, a, EXPERIENCE, 120);
    close_in(&mut s, battle, d, a);
    let out = act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();

    assert_eq!(
        s.units.get(&UnitId(a)).unwrap().c.get(EXPERIENCE),
        Some(&Value::Int(120))
    );
    assert_eq!(results(&out, battle).2, vec![]);
}

/// A marked hero stops at the hero cap, and is not held to the normal cap (UNT-04; design).
#[test]
fn a_marked_hero_stops_at_the_hero_cap() {
    let mut s = game();
    let (a, d, battle) = duel(&mut s, (1, 1, 90, 0), (1, 1, 0, 0));
    set(&mut s, a, HERO, 1);
    set(&mut s, a, EXPERIENCE, 999);
    close_in(&mut s, battle, d, a);
    let out = act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();

    assert_eq!(
        s.units.get(&UnitId(a)).unwrap().c.get(EXPERIENCE),
        Some(&Value::Int(1000)),
        "999 + 2 is held at the hero cap of 1000"
    );
    assert_eq!(results(&out, battle).2, vec![(a, 1)]);
}

#[test]
fn a_marked_hero_below_the_hero_cap_passes_the_normal_cap() {
    let mut s = game();
    let (a, d, battle) = duel(&mut s, (1, 1, 90, 0), (1, 1, 0, 0));
    set(&mut s, a, HERO, 1);
    set(&mut s, a, EXPERIENCE, 119);
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();

    assert_eq!(
        s.units.get(&UnitId(a)).unwrap().c.get(EXPERIENCE),
        Some(&Value::Int(121)),
        "a hero is not held at the normal cap"
    );
}

/// AT-CMB-03 (CMB-28, T-092): two sides that never fight pass 50 combat turns; the battle ends as
/// the turn would become 51, and the defender wins.
#[test]
fn a_battle_still_running_after_turn_fifty_ends_as_a_defender_win() {
    let mut s = game();
    s.ruleset_mut().combat_turn_limit = 50;
    let (a, d, battle) = duel(&mut s, (1, 10, 1, 1), (1, 10, 1, 1));
    let mut last = None;
    for round in 1..=50 {
        assert!(
            s.battles.get(&battle).is_some(),
            "still on in round {round}"
        );
        assert_eq!(s.battles.get(&battle).unwrap().turn, round);
        act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
        last = Some(act(&mut s, 0, battle, Act::Done { unit: a }).unwrap());
    }
    assert!(
        s.battles.get(&battle).is_none(),
        "the limit ends the battle"
    );
    let (winner, losses, ..) = results(&last.unwrap(), battle);
    assert_eq!(winner, Some(wizard_of(&s, 1).0), "the defender wins");
    assert_eq!(losses, [0, 0]);
}

#[test]
fn without_a_turn_limit_a_battle_goes_on() {
    let mut s = game();
    let (a, d, battle) = duel(&mut s, (1, 10, 1, 1), (1, 10, 1, 1));
    for _ in 0..52 {
        act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
        act(&mut s, 0, battle, Act::Done { unit: a }).unwrap();
    }
    assert!(s.battles.get(&battle).is_some());
}

const MASTERY: &str = "test:spell/zombie-mastery";
const ZOMBIE: &str = "test:unit/zombie";

/// The winner (seat 0) holds an active raise-undead enchantment.
fn with_raise(s: &mut GameState) {
    s.ruleset_mut()
        .raise_undead
        .insert(MASTERY.into(), ZOMBIE.into());
    let w = wizard_of(s, 0);
    mysteries_core::tx::transact(s, |tx| {
        tx.create_enchantment(mysteries_core::state::Enchantment {
            target: mysteries_core::state::TargetRef::Wizard(w),
            caster: w,
            record: MASTERY.into(),
            upkeep: 0,
            cost: 0,
        });
        Ok::<(), mysteries_core::Reject>(())
    })
    .unwrap();
}

fn zombies(s: &GameState, owner: u32) -> usize {
    let w = wizard_of(s, owner);
    s.units
        .iter()
        .filter(|(_, u)| {
            u.owner == Some(w)
                && matches!(
                    u.c.get(mysteries_rules_core::setup::UNIT_TYPE),
                    Some(Value::Text(t)) if t == ZOMBIE
                )
        })
        .count()
}

/// AT-CMB-17 mechanic (CMB-18, T-092a): with the effect active, a dead enemy normal unit returns
/// as the configured undead unit for the winner.
#[test]
fn a_dead_enemy_normal_unit_returns_as_undead_while_the_effect_is_active() {
    let mut s = game();
    with_raise(&mut s);
    let (a, d, battle) = duel(&mut s, (1, 1, 90, 0), (1, 1, 0, 0));
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    assert!(s.battles.get(&battle).is_none());
    assert_eq!(zombies(&s, 0), 1);
    assert_eq!(zombies(&s, 1), 0);
}

#[test]
fn world_enchantment_zombie_mastery_raises_zombies_on_slain_normal_unit() {
    let mut s = game();
    s.ruleset_mut().raise_undead.insert(
        "core:spell/zombie-mastery".into(),
        "core:unit/zombies".into(),
    );
    let w = wizard_of(&s, 0);
    mysteries_core::tx::transact(&mut s, |tx| {
        tx.create_enchantment(mysteries_core::state::Enchantment {
            target: mysteries_core::state::TargetRef::World,
            caster: w,
            record: "core:spell/zombie-mastery".into(),
            upkeep: 8,
            cost: 150,
        });
        Ok::<(), mysteries_core::Reject>(())
    })
    .unwrap();
    let (a, d, battle) = duel(&mut s, (1, 1, 90, 0), (1, 1, 0, 0));
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    assert!(s.battles.get(&battle).is_none());
    let raised = s
        .units
        .iter()
        .filter(|(_, u)| {
            u.owner == Some(w)
                && matches!(
                    u.c.get(mysteries_rules_core::setup::UNIT_TYPE),
                    Some(Value::Text(t)) if t == "core:unit/zombies"
                )
        })
        .count();
    assert_eq!(raised, 1);
}

/// standard: Zombie Mastery takes only units that fell to normal damage; a drained unit rises
/// as itself instead.
#[test]
fn a_drained_unit_rises_as_itself_and_not_as_a_zombie() {
    let mut s = game();
    with_raise(&mut s);
    let (a, d, battle) = duel(&mut s, (1, 1, 90, 0), (1, 1, 0, 0));
    set(&mut s, d, "core:component/drain-damage", 1);
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    assert!(s.battles.get(&battle).is_none());
    assert_eq!(zombies(&s, 0), 0);
    assert_eq!(
        s.units.get(&UnitId(d)).unwrap().owner,
        Some(wizard_of(&s, 0))
    );
}

#[test]
fn nothing_is_raised_without_the_effect_or_from_a_hero() {
    let mut s = game();
    let (a, d, battle) = duel(&mut s, (1, 1, 90, 0), (1, 1, 0, 0));
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    assert_eq!(zombies(&s, 0), 0);

    let mut s = game();
    with_raise(&mut s);
    let (a, d, battle) = duel(&mut s, (1, 1, 90, 0), (1, 1, 0, 0));
    set(&mut s, d, HERO, 1);
    close_in(&mut s, battle, d, a);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    assert_eq!(zombies(&s, 0), 0, "a fallen hero is not raised");
}

/// A battle of the attacker's `a` and a hero `h` against four defenders, one of them of an
/// expensive record, with the battle fame rules on. Returns `(a, h, defenders, battle)`.
fn fame_battle(s: &mut GameState) -> (u32, u32, Vec<u32>, BattleId) {
    use mysteries_core::state::UnitWriter;
    s.ruleset_mut().battle_fame = Some(mysteries_core::ruleset::BattleFame {
        kills: 4,
        loser_above: 20,
        expensive_cost: 600,
        hero_levels: vec![10, 20, 30, 40],
    });
    s.ruleset_mut()
        .unit_costs
        .insert("test:unit/elder-wyrm".into(), 700);
    let a = spawn(s, 0, 3, 5);
    let h = spawn(s, 0, 3, 5);
    let ds: Vec<u32> = (0..4).map(|_| spawn(s, 1, 5, 5)).collect();
    for u in [a, h].into_iter().chain(ds.iter().copied()) {
        profile(s, u, 1, 10, 1, 1);
    }
    mysteries_core::tx::transact(s, |tx| {
        let mut w = UnitWriter::new(tx, UnitId(ds[0]));
        w.set_component(
            mysteries_rules_core::setup::UNIT_TYPE.into(),
            Value::Text("test:unit/elder-wyrm".into()),
        );
        let mut w = UnitWriter::new(tx, UnitId(h));
        w.set_component(HERO.into(), Value::Bool(true));
        // 30 XP reaches hero level index 3.
        w.set_component(EXPERIENCE.into(), Value::Int(30));
        Ok::<(), mysteries_core::Reject>(())
    })
    .unwrap();
    let out = run(
        s,
        0,
        Command::UnitMove {
            units: vec![a, h],
            path: vec![t(3, 5), t(4, 5), t(5, 5)],
        },
    )
    .unwrap();
    (a, h, ds, battle_of(&out))
}

/// Ends `battle` as an attacker win with the units `dead` fallen, through the end rule.
fn end_with(s: &mut GameState, battle: BattleId, dead: &[u32]) -> Vec<EventKind> {
    use mysteries_core::state::BattleWriter;
    mysteries_core::tx::transact(s, |tx| {
        let mut combatants = tx.state().battles.get(&battle).unwrap().combatants.clone();
        for u in dead {
            combatants.get_mut(&UnitId(*u)).unwrap().figures = 0;
        }
        BattleWriter::new(tx, battle).set_combatants(combatants);
        let events = mysteries_rules_core::combat::end_battle(tx, battle, 1)?;
        Ok::<_, mysteries_core::Reject>(events.into_iter().map(|(k, _)| k).collect())
    })
    .unwrap()
    .0
}

fn fame_of(s: &GameState, seat: u32) -> i64 {
    s.wizards.get(&wizard_of(s, seat)).unwrap().fame
}

fn set_fame(s: &mut GameState, seat: u32, fame: i64) {
    let w = wizard_of(s, seat);
    mysteries_core::tx::transact(s, |tx| {
        mysteries_core::state::WizardWriter::new(tx, w).set_fame(fame);
        Ok::<(), mysteries_core::Reject>(())
    })
    .unwrap();
}

/// AT-CMB-20 mechanic (CMB-27, T-092a1): 4 kills including an expensive unit, and a lost level 3
/// hero: fame +1 +1 - 2. The loser, above 20 fame, loses 1.
#[test]
fn four_kills_an_expensive_one_and_a_lost_hero_change_fame_by_plus_one_plus_one_minus_two() {
    let mut s = game();
    let (_a, h, ds, battle) = fame_battle(&mut s);
    set_fame(&mut s, 0, 5);
    set_fame(&mut s, 1, 30);
    let mut dead = ds.clone();
    dead.push(h);
    let events = end_with(&mut s, battle, &dead);
    assert_eq!(fame_of(&s, 0), 5 + 1 + 1 - 2);
    assert_eq!(fame_of(&s, 1), 29);
    let reported = events.iter().find_map(|e| match e {
        EventKind::BattleEnded { fame, .. } => Some(*fame),
        _ => None,
    });
    assert_eq!(reported, Some(2));
}

#[test]
fn fewer_than_four_kills_give_no_fame_and_fame_never_goes_below_zero() {
    let mut s = game();
    let (_a, h, ds, battle) = fame_battle(&mut s);
    set_fame(&mut s, 0, 1);
    set_fame(&mut s, 1, 30);
    // Three kills (not the expensive one) and the hero lost: -2 floors at 0.
    end_with(&mut s, battle, &[ds[1], ds[2], ds[3], h]);
    assert_eq!(fame_of(&s, 0), 0);
    assert_eq!(
        fame_of(&s, 1),
        30,
        "the loser keeps its fame below four kills"
    );
}

// T-092b: flee and retreat (CMB-04, AT-CMB-04).

fn flee_rules() -> mysteries_core::ruleset::FleeRules {
    mysteries_core::ruleset::FleeRules {
        normal_pct: 50,
        hero_pct: 25,
        protected_up_to: 1,
    }
}

/// Nine attackers on (3, 5) attack one defender on (5, 5) in a game seeded with `seed` on the given
/// difficulty; the defender passes. Returns the state, the attackers and the battle.
fn flee_game(seed: u64, difficulty: i64) -> (GameState, Vec<u32>, BattleId) {
    let mut s = GameState::new_debug(seed, 60, 40);
    s.map = MapState::with_seats(s.map.planes.clone(), 2).unwrap();
    *s.ruleset_mut() = ruleset();
    s.ruleset_mut().flee = Some(flee_rules());
    mysteries_rules_core::install(&mut s);
    mysteries_core::options::set_game_option(
        &mut s,
        mysteries_rules_core::outpost::DIFFICULTY_OPTION,
        mysteries_core::options::OptionValue::Int(difficulty),
    );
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
    let attackers: Vec<u32> = (0..9).map(|_| spawn(&mut s, 0, 3, 5)).collect();
    let d = spawn(&mut s, 1, 5, 5);
    for u in attackers.iter().copied().chain([d]) {
        profile(&mut s, u, 1, 10, 1, 1);
    }
    let out = run(
        &mut s,
        0,
        Command::UnitMove {
            units: attackers.clone(),
            path: vec![t(3, 5), t(4, 5), t(5, 5)],
        },
    )
    .unwrap();
    let battle = battle_of(&out);
    act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
    (s, attackers, battle)
}

/// How many of the nine attackers survive a flight.
fn fled(seed: u64, difficulty: i64) -> usize {
    let (mut s, attackers, battle) = flee_game(seed, difficulty);
    act(&mut s, 0, battle, Act::Flee { unit: attackers[0] }).unwrap();
    assert!(
        s.battles.get(&battle).is_none(),
        "the flight ends the battle"
    );
    attackers
        .iter()
        .filter(|u| s.units.get(&UnitId(**u)).is_some())
        .count()
}

/// AT-CMB-04: 9 normal units flee 100 seeded times: about half are lost on Normal (difficulty 2),
/// none on Easy (the protected difficulty).
#[test]
fn nine_units_fleeing_a_hundred_times_lose_about_half_on_normal_and_none_on_easy() {
    let kept: usize = (0..100).map(|seed| fled(seed, 2)).sum();
    assert!(
        (400..=500).contains(&kept),
        "about 450 of 900 units survive, got {kept}"
    );
    let easy: usize = (0..20).map(|seed| fled(seed, 1)).sum();
    assert_eq!(easy, 20 * 9, "none are lost on Easy");
}

#[test]
fn surviving_attackers_stay_on_their_square_and_the_defender_wins() {
    let (mut s, attackers, battle) = flee_game(3, 2);
    let out = act(&mut s, 0, battle, Act::Flee { unit: attackers[0] }).unwrap();
    let (winner, losses, ..) = results(&out, battle);
    assert_eq!(winner, Some(wizard_of(&s, 1).0));
    assert_eq!(losses[1] as usize, 9 - fled(3, 2));
    for u in &attackers {
        if let Some(row) = s.units.get(&UnitId(*u)) {
            assert_eq!((row.x, row.y), (4, 5), "the square they attacked from");
        }
    }
}

#[test]
fn fleeing_defenders_scatter_to_free_neighbouring_tiles() {
    let (mut s, attackers, battle) = flee_game(3, 1);
    // The attacker passes, so the defender acts, then flees.
    for u in &attackers {
        act(&mut s, 0, battle, Act::Done { unit: *u }).unwrap();
    }
    let d = s.battles.get(&battle).unwrap().sides[0].units[0];
    act(&mut s, 1, battle, Act::Flee { unit: d.0 }).unwrap();
    assert!(s.battles.get(&battle).is_none());
    let row = s.units.get(&d).expect("a shielded defender survives");
    assert_ne!((row.x, row.y), (5, 5), "it left the battle square");
    assert!(row.x.abs_diff(5) <= 1 && row.y.abs_diff(5) <= 1);
}

#[test]
fn battle_ended_reports_zero_fame_when_neutral_defenders_win() {
    let mut s = game();
    s.ruleset_mut().battle_fame = Some(mysteries_core::ruleset::BattleFame {
        kills: 4,
        loser_above: 20,
        expensive_cost: 600,
        hero_levels: vec![10, 20, 30, 40],
    });
    let attackers: Vec<u32> = (0..4).map(|_| spawn(&mut s, 0, 3, 5)).collect();
    let guardian = spawn(&mut s, 1, 5, 5);
    for u in attackers.iter().copied().chain([guardian]) {
        profile(&mut s, u, 1, 10, 1, 1);
    }
    let out = run(
        &mut s,
        0,
        Command::UnitMove {
            units: attackers.clone(),
            path: vec![t(3, 5), t(4, 5), t(5, 5)],
        },
    )
    .unwrap();
    let battle = battle_of(&out);
    let events = mysteries_core::tx::transact(&mut s, |tx| {
        let b = tx.state().battles.get(&battle).unwrap().clone();
        let mut sides = b.sides;
        sides[0].wizard = None;
        let mut combatants = b.combatants;
        for u in &attackers {
            combatants.get_mut(&UnitId(*u)).unwrap().figures = 0;
        }
        let mut writer = mysteries_core::state::BattleWriter::new(tx, battle);
        writer.set_sides(sides);
        writer.set_combatants(combatants);
        let events = mysteries_rules_core::combat::end_battle(tx, battle, 0)?;
        Ok::<_, mysteries_core::Reject>(events.into_iter().map(|(k, _)| k).collect::<Vec<_>>())
    })
    .unwrap()
    .0;
    let ended = events.iter().find_map(|e| match e {
        EventKind::BattleEnded { winner, fame, .. } => Some((*winner, *fame)),
        _ => None,
    });
    assert_eq!(ended, Some((None, 0)));
}

#[test]
fn fleeing_from_neutral_encounter_keeps_surviving_attackers_on_origin_tile() {
    let mut s = GameState::new_debug(42, 60, 40);
    s.map = MapState::with_seats(s.map.planes.clone(), 1).unwrap();
    *s.ruleset_mut() = ruleset();
    s.ruleset_mut().flee = Some(flee_rules());
    mysteries_rules_core::install(&mut s);
    mysteries_core::options::set_game_option(
        &mut s,
        mysteries_rules_core::outpost::DIFFICULTY_OPTION,
        mysteries_core::options::OptionValue::Int(2),
    );
    run(
        &mut s,
        0,
        Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        },
    )
    .unwrap();
    run(&mut s, 0, Command::CreateWizard { seat: SeatId(0) }).unwrap();

    // Neutral guardians on (5, 5) and attacking stack on (4, 5).
    let guardian = mysteries_core::tx::transact(&mut s, |tx| {
        Ok::<_, mysteries_core::Reject>(tx.create_unit(mysteries_core::state::Unit {
            owner: None,
            x: 5,
            y: 5,
            moves_left: 0,
            c: Default::default(),
        }))
    })
    .unwrap()
    .0
     .0;
    let attackers: Vec<u32> = (0..6).map(|_| spawn(&mut s, 0, 4, 5)).collect();
    for u in attackers.iter().copied().chain([guardian]) {
        profile(&mut s, u, 1, 10, 1, 1);
    }

    let battle = mysteries_core::tx::transact(&mut s, |tx| {
        mysteries_core::battle::start(
            tx,
            t(5, 5),
            mysteries_core::state::BattleKind::Field,
            (None, vec![UnitId(guardian)]),
            (
                Some(wizard_of(tx.state(), 0)),
                attackers.iter().copied().map(UnitId).collect(),
            ),
        )
    })
    .unwrap()
    .0
    .into_iter()
    .find_map(|(k, _)| match k {
        EventKind::BattleStarted { battle, .. } => Some(BattleId(battle)),
        _ => None,
    })
    .unwrap();

    // Neutral defender finishes its turn, then the attacker flees.
    act(&mut s, 0, battle, Act::Done { unit: guardian }).ok();
    let out = act(&mut s, 0, battle, Act::Flee { unit: attackers[0] }).unwrap();
    let (winner, losses, ..) = results(&out, battle);
    assert_eq!(winner, None, "neutral guardians win when attacker flees");
    let survivors: Vec<u32> = attackers
        .iter()
        .copied()
        .filter(|u| s.units.get(&UnitId(*u)).is_some())
        .collect();
    assert!(
        !survivors.is_empty(),
        "some attackers survive the 50% flee roll"
    );
    assert_eq!(losses[1] as usize, attackers.len() - survivors.len());
    for u in survivors {
        let row = s.units.get(&UnitId(u)).unwrap();
        assert_eq!(
            (row.x, row.y),
            (4, 5),
            "surviving attackers remain at origin tile"
        );
    }
}
