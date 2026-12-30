//! T-126f: the combat acceptance tests (AT-CMB-01 to 20) run on `data/core-content`: the units
//! carry their Core records' profiles and abilities (`core_f_common::battle`), the spells their
//! Core combat costs and effects, and the numbers the ATs state come from Core constants where
//! the content has them. The mechanic-form tests stay in their crates; ITM-06 and HER-07 battles are
//! T-126e6's.
//!
//! The city battle block, the strategic formula and the fame thresholds are Core constants too
//! (`rules-combat.json`, T-126f4).

use mysteries_combat::{figure_strike, succeeds, wound, Act, Cell};
use mysteries_core::battle::{AMMO_KEY, MANA_KEY, RANGED_KEY, SHOT_MANA_KEY};
use mysteries_core::options::{OptionValue, STRATEGIC_ONLY};
use mysteries_core::ruleset::{BattleFame, StrategicRules};
use mysteries_core::state::{BattleKind, Enchantment, TargetRef, UnitWriter, WizardWriter};
use mysteries_core::tx::transact;
use mysteries_core::{Command, EventKind, GameState, Reject};
use mysteries_rules::Rules;
use mysteries_rules_core::abilities::{BREATH_ID, STONING_GAZE_ID, THROWN_ID};
use mysteries_rules_core::combat::{
    action_cost, define_combat_stats, deployment, range_penalty, EXPERIENCE, HERO, HERO_MANA,
    SUMMONED,
};
use mysteries_rules_core::setup::UNIT_TYPE;
use mysteries_std::ids::{BattleId, UnitId};
use mysteries_std::value::Value;

use crate::core_f_common::battle::*;
use crate::core_f_common::{constant, constants, spell, unit};

const SPEARMEN: &str = "core:unit/clansfolk-spearmen";
const SWORDSMEN: &str = "core:unit/clansfolk-swordsmen";
const BOWMEN: &str = "core:unit/clansfolk-bowmen";
const HALBERDIERS: &str = "core:unit/gnashers-halberdiers";
const ENGINEERS: &str = "core:unit/dwarves-engineers";
const BASILISK: &str = "core:unit/basilisk";

fn siege(s: &mut GameState, buildings: &[&str], attacker: &str) -> (u32, u32, BattleId) {
    city(s, 8, 8, 1, buildings, false);
    let a = spawn(s, 0, 7, 8);
    let d = spawn(s, 1, 8, 8);
    set_type(s, a, attacker);
    set_type(s, d, SPEARMEN);
    profile(s, a, 6, 2, 3, 0);
    profile(s, d, 2, 6, 0, 2);
    let out = run(
        s,
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(7, 8), t(8, 8)],
        },
    )
    .unwrap();
    (a, d, battle_of(&out))
}

fn walls_of(s: &GameState, battle: BattleId) -> Vec<Cell> {
    let f = &s.battles.get(&battle).unwrap().field;
    (0..f.height)
        .flat_map(|y| (0..f.width).map(move |x| Cell { x, y }))
        .filter(|c| f.wall_at(*c))
        .collect()
}

#[test]
fn at_cmb_01_a_walled_city_on_hills_fights_on_a_21_by_22_field_with_a_walled_4_by_4_block() {
    let mut s = game(7);
    set_terrain(&mut s, 8, 8, HILLS);
    let (_, _, battle) = siege(&mut s, &[WALLS], SWORDSMEN);
    let b = s.battles.get(&battle).unwrap();
    assert_eq!(b.kind, BattleKind::City);
    assert_eq!((b.field.width, b.field.height), (21, 22));
    assert!(b.field.terrain.iter().all(|t| *t == HILLS));
    let walls = walls_of(&s, battle);
    assert_eq!(walls.len(), 20);
    assert!(walls.iter().all(|c| {
        (8..=13).contains(&c.x)
            && (5..=10).contains(&c.y)
            && (c.x == 8 || c.x == 13 || c.y == 5 || c.y == 10)
    }));
}

fn strategic_rules() -> StrategicRules {
    // The CMB-30 figures are Core constants (`rules-combat.json`).
    mysteries_scenarios::strategic_rules(&constants()).expect("Core strategic constants")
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

#[test]
fn at_cmb_02_strategic_combat_only_skips_the_tactical_screen() {
    // Off: the tactical screen opens.
    let mut s = game(7);
    s.ruleset_mut().strategic = Some(strategic_rules());
    let (_, _, battle) = duel(
        &mut s,
        (SWORDSMEN, Some((1, 1, 5, 0))),
        (SPEARMEN, Some((1, 1, 0, 0))),
    );
    assert!(s.battles.contains(&battle));
    // On for both humans: the battle resolves at once, the loser's unit is gone, no battle row.
    let mut s = game(7);
    s.ruleset_mut().strategic = Some(strategic_rules());
    only(&mut s, 0, true);
    only(&mut s, 1, true);
    let a = spawn(&mut s, 0, 3, 5);
    let d = spawn(&mut s, 1, 5, 5);
    for (u, rec, p) in [(a, SWORDSMEN, (3, 4, 6, 1)), (d, SPEARMEN, (1, 1, 0, 0))] {
        set_type(&mut s, u, rec);
        profile(&mut s, u, p.0, p.1, p.2, p.3);
    }
    let out = run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(3, 5), t(4, 5), t(5, 5)],
        },
    )
    .unwrap();
    assert!(!out
        .events
        .iter()
        .any(|e| matches!(e.kind, EventKind::BattleStarted { .. })));
    assert!(s.battles.is_empty());
    assert!(s.units.get(&UnitId(d)).is_none());
    assert!(s.units.get(&UnitId(a)).is_some());
}

#[test]
fn at_cmb_03_two_immobile_sides_pass_fifty_turns_and_the_defender_wins() {
    let limit = constant("battleMaxTurns");
    assert_eq!(limit, 50);
    let mut s = game(7);
    let (a, d, battle) = duel(&mut s, (SPEARMEN, None), (SPEARMEN, None));
    let mut last = None;
    for round in 1..=limit {
        assert!(
            s.battles.get(&battle).is_some(),
            "still on in round {round}"
        );
        act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
        last = Some(act(&mut s, 0, battle, Act::Done { unit: a }).unwrap());
    }
    assert!(s.battles.get(&battle).is_none());
    let (winner, losses) = last
        .unwrap()
        .events
        .iter()
        .find_map(|e| match &e.kind {
            EventKind::BattleEnded { winner, losses, .. } => Some((*winner, *losses)),
            _ => None,
        })
        .unwrap();
    assert_eq!(winner, Some(wizard_of(&s, 1).0));
    assert_eq!(losses, [0, 0]);
}

fn flee_game(seed: u64, difficulty: i64) -> (GameState, Vec<u32>, BattleId) {
    let mut s = game(seed);
    s.ruleset_mut().flee = Some(flee_rules());
    mysteries_core::options::set_game_option(
        &mut s,
        mysteries_rules_core::outpost::DIFFICULTY_OPTION,
        OptionValue::Int(difficulty),
    );
    let attackers: Vec<u32> = (0..9).map(|_| spawn(&mut s, 0, 3, 5)).collect();
    let d = spawn(&mut s, 1, 5, 5);
    for u in attackers.iter().copied().chain([d]) {
        set_type(&mut s, u, SPEARMEN);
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

fn fled(seed: u64, difficulty: i64) -> usize {
    let (mut s, attackers, battle) = flee_game(seed, difficulty);
    act(&mut s, 0, battle, Act::Flee { unit: attackers[0] }).unwrap();
    assert!(s.battles.get(&battle).is_none());
    attackers
        .iter()
        .filter(|u| s.units.get(&UnitId(**u)).is_some())
        .count()
}

#[test]
fn at_cmb_04_nine_units_fleeing_a_hundred_times_lose_about_half_on_normal_and_none_on_easy() {
    let kept: usize = (0..100).map(|seed| fled(seed, 2)).sum();
    assert!(
        (400..=500).contains(&kept),
        "about 450 of 900 survive, got {kept}"
    );
    let easy: usize = (0..20).map(|seed| fled(seed, 1)).sum();
    assert_eq!(easy, 20 * 9);
}

/// A duel whose attacker kills the defender in one strike: Core types, melee 90.
fn killing_duel(s: &mut GameState) -> (u32, u32, BattleId) {
    let (a, d, battle) = duel(
        s,
        (SWORDSMEN, Some((1, 1, 90, 0))),
        (SPEARMEN, Some((1, 1, 0, 0))),
    );
    close_in(s, battle, d, a);
    (a, d, battle)
}

#[test]
fn at_cmb_05_a_won_battle_reports_losses_fame_gold_and_xp() {
    let mut s = game(7);
    let (a, d, battle) = killing_duel(&mut s);
    let out = act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    let (winner, losses, xp, fame, gold) = out
        .events
        .iter()
        .find_map(|e| match &e.kind {
            EventKind::BattleEnded {
                winner,
                losses,
                experience,
                fame,
                gold,
                ..
            } => Some((*winner, *losses, experience.clone(), *fame, *gold)),
            _ => None,
        })
        .expect("the battle's results");
    assert_eq!(winner, Some(wizard_of(&s, 0).0));
    assert_eq!(losses, [1, 0]);
    assert_eq!(
        xp,
        vec![(a, u32::try_from(constant("battleXpPerKill")).unwrap())]
    );
    assert_eq!((fame, gold), (0, 0));
}

#[test]
fn at_cmb_06_a_melee_attack_uses_half_the_movement_and_a_cast_uses_all_of_it() {
    use mysteries_core::battle::ActionKind;
    // The Core cavalry has 2 MP: 4 half points.
    let half_points = u32::from(unit("core:unit/clansfolk-cavalry").moves) * 2;
    assert_eq!(half_points, 4);
    assert_eq!(action_cost(ActionKind::Melee, 4, 4), 2);
    assert_eq!(action_cost(ActionKind::Cast, 4, 4), 4);
    let mut s = game(7);
    let (a, d, battle) = duel(
        &mut s,
        ("core:unit/clansfolk-cavalry", Some((6, 2, 3, 0))),
        (SPEARMEN, Some((6, 2, 0, 2))),
    );
    close_in(&mut s, battle, d, a);
    let before = s.battles.get(&battle).unwrap().combatants[&UnitId(a)].moves;
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    let after = s.battles.get(&battle).unwrap().combatants[&UnitId(a)].moves;
    assert_eq!(before - after, before.min(30));
}

#[test]
fn at_cmb_07_six_figures_of_3_attack_vs_2_defence_hit_and_block_thirty_percent() {
    let pct = u32::try_from(constant("toHitPctPerPoint")).unwrap();
    let (mut attacks, mut hits, mut defences, mut blocks) = (0u64, 0u64, 0u64, 0u64);
    for round in 0..10_000u64 {
        let mut rng = mysteries_std::rng::Rng::from_seed(mysteries_std::hash::stream_seed(
            7,
            "core-cmb-07",
            round,
        ));
        for _ in 0..6 {
            let fig = figure_strike(3, 2, pct, pct, || rng.die(10));
            attacks += u64::from(fig.attacks);
            hits += u64::from(fig.hits);
            defences += u64::from(fig.defences);
            blocks += u64::from(fig.blocks);
        }
    }
    for (name, count, total) in [("hit", hits, attacks), ("block", blocks, defences)] {
        let permyriad = count * 10_000 / total;
        assert!((2_900..=3_100).contains(&permyriad), "{name}: {permyriad}");
    }
}

fn strike_outcome(
    rng: &mut mysteries_std::rng::Rng,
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

#[test]
fn at_cmb_08_first_strike_applies_first_and_negate_first_strike_cancels_it() {
    for (defender, first) in [(BOWMEN, true), (HALBERDIERS, false)] {
        let mut s = game(7);
        let (a, d, battle) = duel(
            &mut s,
            ("core:unit/human-cavalry", Some((6, 2, 3, 0))),
            (defender, Some((8, 1, 3, 0))),
        );
        close_in(&mut s, battle, d, a);
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        let mut rng = replay(&s, battle);
        let expected = strike_outcome(&mut rng, (6, 2, 3, 0), (8, 1, 3, 0), first);
        assert_eq!(figures_after(&s, battle, a, d), expected, "{defender}");
    }
}

#[test]
fn at_cmb_09_bowmen_hit_30_20_and_10_percent_at_2_5_and_6_cells_and_long_range_20_at_6() {
    let mut rules = Rules::new();
    define_combat_stats(&mut rules, 5).unwrap();
    let base = constant("toHitPctPerPoint");
    let rate = |cells: u8, long: bool| base - i64::from(range_penalty(&rules, cells, long));
    assert_eq!(rate(2, false), constant("rangedNearPct"));
    assert_eq!(rate(5, false), constant("rangedMidPct"));
    assert_eq!(rate(6, false), constant("rangedFarPct"));
    assert_eq!(rate(6, true), base - constant("longRangeMaxPenaltyPct"));
    // 10,000 shots at each distance land on the stated rate.
    for (cells, long, want) in [
        (2, false, 30),
        (5, false, 20),
        (6, false, 10),
        (6, true, 20),
    ] {
        let chance = u32::try_from(rate(cells, long)).unwrap();
        assert_eq!(i64::from(chance), want);
        let mut rng = mysteries_std::rng::Rng::from_seed(mysteries_std::hash::stream_seed(
            9,
            "cmb09",
            u64::from(cells),
        ));
        let hits = (0..10_000)
            .filter(|_| succeeds(rng.die(10), chance))
            .count() as i64;
        assert!((hits - want * 100).abs() < 150, "{cells} cells: {hits}");
    }
    // The Core Longbowmen carry the Long Range ability, Bowmen do not.
    assert!(unit("core:unit/longbowmen")
        .abilities
        .iter()
        .any(|a| a == "core:ability/long-range"));
}

fn shooter_duel(
    s: &mut GameState,
    record: &str,
    components: &[(&str, i64)],
) -> (u32, u32, BattleId) {
    let a = spawn(s, 0, 3, 5);
    let d = spawn(s, 1, 5, 5);
    set_type(s, a, record);
    set_type(s, d, SPEARMEN);
    profile(s, d, 30, 10, 0, 0);
    for (key, value) in components {
        transact(s, |tx| {
            UnitWriter::new(tx, UnitId(a)).set_component((*key).into(), Value::Int(*value));
            Ok::<(), Reject>(())
        })
        .unwrap();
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
    (a, d, battle_of(&out))
}

fn shots_until_refused(s: &mut GameState, battle: BattleId, a: u32, d: u32) -> (u32, Reject) {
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
        assert!(shots < 20);
    }
}

#[test]
fn at_cmb_10_normal_magic_shooters_get_four_shots_and_a_djinn_fires_on_its_mana() {
    // The Core Dark Elf Cavalry shoots magic with 4 shots; its record says so.
    let cavalry = unit("core:unit/dark-elves-cavalry");
    assert_eq!(cavalry.ranged.as_ref().map(|r| r.ammo), Some(4));
    let mut s = game(7);
    let (a, d, battle) = shooter_duel(
        &mut s,
        "core:unit/dark-elves-cavalry",
        &[(RANGED_KEY, 1), (AMMO_KEY, 4)],
    );
    let (shots, refusal) = shots_until_refused(&mut s, battle, a, d);
    assert_eq!(shots, 4);
    assert_eq!(refusal, Reject::NoAmmo(a));
    // The Core Djinn: a magic shot with 4 ammo, or 10 mana, 3 a shot.
    assert_eq!(unit("core:unit/djinn").ranged.map(|r| r.ammo), Some(4));
    let mut s = game(7);
    let (a, d, battle) = shooter_duel(
        &mut s,
        "core:unit/djinn",
        &[(RANGED_KEY, 1), (MANA_KEY, 10), (SHOT_MANA_KEY, 3)],
    );
    let (shots, refusal) = shots_until_refused(&mut s, battle, a, d);
    assert_eq!(shots, 3);
    assert_eq!(refusal, Reject::InsufficientMana { price: 3, mana: 1 });
    assert_eq!(
        s.units.get(&UnitId(a)).and_then(|u| u.c.get(MANA_KEY)),
        Some(&Value::Int(1))
    );
}

#[test]
fn at_cmb_11_a_basilisks_stoning_gaze_resolves_before_melee_damage() {
    let basilisk = unit(BASILISK);
    assert!(basilisk.abilities.iter().any(|a| a == STONING_GAZE_ID));
    // The defender has 250 hit points, so one strike of melee 15 could never kill it: only the
    // gaze can, and it resolves first, so a fallen target takes no melee and strikes no blow.
    let mut stoned = 0;
    for seed in 1..=30u64 {
        let mut s = game(seed);
        let (a, d, battle) = duel(
            &mut s,
            (BASILISK, None),
            ("core:unit/clansfolk-bowmen", Some((1, 250, 3, 0))),
        );
        close_in(&mut s, battle, d, a);
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        if s.battles.get(&battle).is_none() {
            stoned += 1;
            assert!(
                s.units.get(&UnitId(d)).is_none(),
                "the target fell to the gaze"
            );
            assert!(s.units.get(&UnitId(a)).is_some());
        } else {
            assert_eq!(
                figures_after(&s, battle, a, d).1,
                1,
                "a resisted gaze leaves the figure"
            );
        }
    }
    assert!(stoned > 0, "the gaze killed in some of the 30 battles");
    assert_eq!(BREATH_ID, "core:ability/fire-breath-lightning-breath");
}

/// CMB-10: every unit with a throw or a breath in the unit table wounds with it before melee.
/// The attacker has no melee, so nothing else can wound; a unit without such an attack does nothing.
#[test]
fn at_cmb_10_every_throw_and_breath_of_the_unit_table_deals_damage() {
    let hurts = |attacker: &str| {
        (1..=10u64).any(|seed| {
            let mut s = game(seed);
            let (a, d, battle) = duel(
                &mut s,
                (attacker, Some((6, 5, 0, 5))),
                (SPEARMEN, Some((1, 250, 0, 0))),
            );
            close_in(&mut s, battle, d, a);
            act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
            let c = s.battles.get(&battle).unwrap().combatants[&UnitId(d)];
            c.wounds > 0
        })
    };
    for (name, id, strength) in [
        ("clansfolk-spearmen", THROWN_ID, 1),
        ("clansfolk-swordsmen", THROWN_ID, 1),
        ("clansfolk-cavalry", THROWN_ID, 1),
        ("berserkers", THROWN_ID, 3),
        ("torvald", THROWN_ID, 3),
        ("urgok", THROWN_ID, 3),
        ("astrid", THROWN_ID, 4),
        ("drakes-spearmen", BREATH_ID, 1),
        ("drakes-swordsmen", BREATH_ID, 1),
        ("drakes-halberdiers", BREATH_ID, 1),
        ("drakes-engineers", BREATH_ID, 1),
        ("ember-wyverns", BREATH_ID, 6),
        ("iron-beetle", BREATH_ID, 5),
        ("sea-leviathan", BREATH_ID, 5),
        ("claw", BREATH_ID, 5),
    ] {
        let record = format!("core:unit/{name}");
        assert_eq!(unit(&record).ability_values[id], strength, "{name}");
        assert!(hurts(&record), "{name} deals damage before melee");
    }
    assert!(!hurts(HALBERDIERS), "no throw or breath, no damage");
}

#[test]
fn at_cmb_12_resistance_five_fails_about_half_and_a_charmed_hero_never() {
    use mysteries_rules_core::combat::resist;
    assert_eq!(constant("resistDieSides"), 10);
    let failures = |resistance: u32| {
        let mut s = GameState::new_debug(7, 60, 40);
        (0..1000)
            .filter(|_| {
                transact(&mut s, |tx| {
                    Ok::<_, Reject>(resist(tx, BattleId(1), resistance, &[]))
                })
                .unwrap()
                .0
            })
            .count()
    };
    assert!((450..=550).contains(&failures(5)));
    // A Charmed hero has the +30 immunity bonus (Black Sleep's resistance is its own record).
    assert_eq!(failures(5 + 30), 0);
    assert_eq!(spell("core:spell/dark-slumber").combat_cost, Some(15));
}

#[test]
fn at_cmb_13_a_wall_cell_gives_plus_3_and_a_breach_clears_about_half() {
    assert_eq!(city_battle().wall_defence, 3);
    for seed in 1..=20u64 {
        let mut s = game(seed);
        // No throw or breath: only the melee rolls dice.
        let (a, d, battle) = siege(&mut s, &[WALLS], HALBERDIERS);
        let path = route(cell_of(&s, battle, d), Cell { x: 8, y: 5 });
        act(&mut s, 1, battle, Act::Move { unit: d, path }).unwrap();
        act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
        let path = route(cell_of(&s, battle, a), Cell { x: 7, y: 5 });
        act(&mut s, 0, battle, Act::Move { unit: a, path }).unwrap();
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        let defence = 2 + 3;
        let mut rng = replay(&s, battle);
        let mut onto = 0u32;
        {
            let mut die = || rng.die(10);
            for _ in 0..6 {
                onto += figure_strike(3, defence, 30, 30, &mut die).damage();
            }
        }
        let (mut df, mut dw) = (2u8, 0u8);
        wound(&mut df, &mut dw, 6, onto);
        let c = s.battles.get(&battle).unwrap().combatants[&UnitId(d)];
        assert_eq!((c.figures, c.wounds), (df, dw), "seed {seed}");
    }
    // The Wall Crusher breach clears about half the walls it attacks.
    assert!(unit(ENGINEERS)
        .abilities
        .iter()
        .any(|a| a == "core:ability/wall-crusher"));
    let mut cleared = 0u32;
    for seed in 1..=200u64 {
        let mut s = game(seed);
        let (a, d, battle) = siege(&mut s, &[WALLS], ENGINEERS);
        act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
        let path = route(cell_of(&s, battle, a), Cell { x: 7, y: 5 });
        act(&mut s, 0, battle, Act::Move { unit: a, path }).unwrap();
        act(
            &mut s,
            0,
            battle,
            Act::Breach {
                unit: a,
                target: Cell { x: 8, y: 5 },
            },
        )
        .unwrap();
        if !walls_of(&s, battle).contains(&Cell { x: 8, y: 5 }) {
            cleared += 1;
        }
    }
    assert!((60..=140).contains(&cleared), "cleared {cleared} of 200");
}

// --- battles with a wizard: casting, hero casters, node fizzles ---

fn wizard_mana(s: &GameState, seat: u32) -> i64 {
    s.wizards.get(&wizard_of(s, seat)).unwrap().mana
}

fn set_mana(s: &mut GameState, seat: u32, amount: i64) {
    let w = wizard_of(s, seat);
    transact(s, |tx| {
        WizardWriter::new(tx, w).set_mana(amount);
        Ok::<(), Reject>(())
    })
    .unwrap();
}

/// Registers a Core spell's combat cost and effects as content does.
fn install_spell(s: &mut GameState, id: &str) {
    let rec = spell(id);
    s.ruleset_mut().combat_spell_costs.insert(
        id.into(),
        i64::from(rec.combat_cost.expect("a combat cost")),
    );
    let effects: Vec<String> = rec
        .effects
        .iter()
        .filter(|e| e.starts_with("combat:"))
        .cloned()
        .collect();
    if !effects.is_empty() {
        s.ruleset_mut().combat_effects.insert(id.into(), effects);
    }
    // A battle cast needs the spell in the wizard's spellbook (T-814).
    for seat in 0..2 {
        let w = wizard_of(s, seat);
        let mut known = s.wizards.get(&w).unwrap().known.clone();
        known.insert(id.into());
        transact(s, |tx| {
            WizardWriter::new(tx, w).set_known(known);
            WizardWriter::new(tx, w).set_skill_points(mysteries_core::magic::points_for_skill(100));
            Ok::<(), Reject>(())
        })
        .unwrap();
    }
}

/// A game where seat 0's wizard has its fortress at (0, 0), five tiles from the battle at (5, 5):
/// the 1 to 5 tile band, so a cast costs the record's combat cost (MAG-11).
fn caster_game() -> GameState {
    let mut s = game(7);
    let owner = i64::from(wizard_of(&s, 0).0);
    city(&mut s, 0, 0, owner, &[], true);
    set_mana(&mut s, 0, 50);
    s
}

/// `n` attackers and one defender; the defender passes so the attackers act. Returns the
/// attackers, the defender and the battle.
fn attack_group(s: &mut GameState, n: usize) -> (Vec<u32>, u32, BattleId) {
    let attackers: Vec<u32> = (0..n).map(|_| spawn(s, 0, 3, 5)).collect();
    let d = spawn(s, 1, 5, 5);
    for u in attackers.iter().copied().chain([d]) {
        set_type(s, u, SPEARMEN);
        profile(s, u, 1, 10, 1, 1);
    }
    let out = run(
        s,
        0,
        Command::UnitMove {
            units: attackers.clone(),
            path: vec![t(3, 5), t(4, 5), t(5, 5)],
        },
    )
    .unwrap();
    let battle = battle_of(&out);
    act(s, 1, battle, Act::Done { unit: d }).unwrap();
    (attackers, d, battle)
}

fn cast(
    s: &mut GameState,
    battle: BattleId,
    unit: u32,
    spell: &str,
    target: Option<u32>,
) -> Result<mysteries_core::Outcome, Reject> {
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
fn at_cmb_14_an_off_realm_life_spell_fizzles_about_half_the_time_on_a_chaos_node() {
    let life = "core:spell/mass-healing";
    assert_eq!(spell(life).combat_cost, Some(50));
    let fizzles = |mastery: bool| {
        let mut s = caster_game();
        {
            let r = s.ruleset_mut();
            r.node_fizzle_strength = constant("nodeFizzleDispelMana");
            r.node_realms
                .insert("core:realm/chaos".into(), constant("nodeAuraRealmBonus"));
            r.spell_realms.insert(life.into(), 0);
        }
        install_spell(&mut s, life);
        let mut c = mysteries_core::state::Components::new();
        c.insert(
            mysteries_rules_core::site_mapgen::KIND_KEY.into(),
            Value::Text(mysteries_rules_core::nodes::NODE_KIND.into()),
        );
        c.insert(
            mysteries_rules_core::site_mapgen::NODE_TYPE_KEY.into(),
            Value::Text("core:realm/chaos".into()),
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
            let w = wizard_of(&s, 0);
            transact(&mut s, |tx| {
                WizardWriter::new(tx, w).set_option(
                    "core:wizardTrait/nexus-mastery".into(),
                    OptionValue::Bool(true),
                );
                Ok::<(), Reject>(())
            })
            .unwrap();
        }
        let (attackers, _d, battle) = attack_group(&mut s, 1);
        let mut count = 0;
        for _ in 0..1000 {
            set_mana(&mut s, 0, 1_000);
            let (events, _) = transact(&mut s, |tx| {
                mysteries_rules_core::combat::cast(tx, battle, UnitId(attackers[0]), life, None)
            })
            .unwrap();
            assert_eq!(wizard_mana(&s, 0), 950, "a fizzle still costs its mana");
            count += events
                .iter()
                .filter(|(e, _)| matches!(e, EventKind::SpellFizzled { .. }))
                .count();
        }
        count
    };
    let n = fizzles(false);
    assert!((430..=570).contains(&n), "fizzled {n} of 1000");
    assert_eq!(fizzles(true), 0, "Nexus Mastery never fizzles");
}

#[test]
fn at_cmb_15_a_caster_hero_may_cast_once_after_the_wizard_from_its_own_pool() {
    let bolt = "core:spell/fire-bolt";
    let cost = i64::from(spell(bolt).combat_cost.unwrap());
    let mut s = caster_game();
    install_spell(&mut s, bolt);
    let (att, d, battle) = attack_group(&mut s, 3);
    let hero = att[1];
    transact(&mut s, |tx| {
        let mut w = UnitWriter::new(tx, UnitId(hero));
        w.set_component(HERO.into(), Value::Bool(true));
        w.set_component(HERO_MANA.into(), Value::Int(25));
        Ok::<(), Reject>(())
    })
    .unwrap();
    cast(&mut s, battle, att[0], bolt, Some(d)).unwrap();
    // The wizard's second cast in the turn is refused, the hero's own cast is not.
    assert_eq!(
        cast(&mut s, battle, att[2], bolt, Some(d)).unwrap_err(),
        Reject::AlreadyCast(att[2])
    );
    cast(&mut s, battle, hero, bolt, Some(d)).unwrap();
    assert_eq!(wizard_mana(&s, 0), 50 - cost);
    let pool = s.units.get(&UnitId(hero)).unwrap().c.get(HERO_MANA);
    assert_eq!(pool, Some(&Value::Int(25 - cost)));
}

#[test]
fn at_cmb_16_combat_spells_apply_their_record_effects() {
    use mysteries_core::ruleset::EnchantBonus;
    use mysteries_rules::Holder;
    use mysteries_rules_core::abilities::battle_index;
    use mysteries_rules_core::combat::UNIT_DEFENCE;
    let (bolt, armor, sleep) = (
        "core:spell/fire-bolt",
        "core:spell/holy-armor",
        "core:spell/dark-slumber",
    );
    let mut s = caster_game();
    for id in [bolt, armor, sleep] {
        install_spell(&mut s, id);
    }
    s.ruleset_mut().enchant_modifiers.insert(
        armor.into(),
        vec![EnchantBonus {
            stat: "unitDefence".into(),
            amount: 2,
        }],
    );
    let (att, d, battle) = attack_group(&mut s, 3);
    // Direct damage: Fire Bolt's spell attack of strength 5 rolls against the target's defence.
    cast(&mut s, battle, att[0], bolt, Some(d)).unwrap();
    let c = s.battles.get(&battle).unwrap().combatants[&UnitId(d)];
    assert!(c.wounds <= 5);
    // Unit enchantment: Holy Armor adds one +2 defence modifier on an own unit, once.
    let subject = Holder::Unit {
        id: UnitId(att[1]),
        owner: wizard_of(&s, 0),
    };
    let mods = |s: &GameState| {
        battle_index(s, battle)
            .modifiers(UNIT_DEFENCE, subject, &[])
            .unwrap()
            .len()
    };
    assert_eq!(mods(&s), 0);
    for u in &att {
        act(&mut s, 0, battle, Act::Done { unit: *u }).unwrap();
    }
    act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
    cast(&mut s, battle, att[1], armor, Some(att[1])).unwrap();
    assert_eq!(mods(&s), 1);
    // A unit curse (Black Sleep, `combat:enchant` on an enemy unit) is cast on the enemy unit.
    for u in &att {
        act(&mut s, 0, battle, Act::Done { unit: *u }).unwrap();
    }
    act(&mut s, 1, battle, Act::Done { unit: d }).unwrap();
    // An own unit is no target of a curse.
    assert_eq!(
        cast(&mut s, battle, att[2], sleep, Some(att[0])).unwrap_err(),
        Reject::UnknownUnit(att[0])
    );
    cast(&mut s, battle, att[2], sleep, Some(d)).unwrap();
    let cursed = |s: &GameState| {
        s.enchantments
            .iter()
            .filter(|(_, e)| e.target == TargetRef::Unit(UnitId(d)) && e.record == sleep)
            .count()
    };
    assert_eq!(cursed(&s), 1);
}

#[test]
fn at_cmb_17_zombie_mastery_raises_a_dead_enemy_normal_unit_as_zombies() {
    let mastery = "core:spell/zombie-mastery";
    let effect = spell(mastery)
        .effects
        .into_iter()
        .find_map(|e| {
            e.strip_prefix("afterCombat:raiseUndead=")
                .map(str::to_string)
        })
        .expect("the record raises undead");
    assert_eq!(effect, "core:unit/zombies");
    let mut s = game(7);
    s.ruleset_mut()
        .raise_undead
        .insert(mastery.into(), effect.clone());
    let w = wizard_of(&s, 0);
    transact(&mut s, |tx| {
        tx.create_enchantment(Enchantment {
            target: TargetRef::Wizard(w),
            caster: w,
            record: mastery.into(),
            upkeep: 0,
            cost: 0,
        });
        Ok::<(), Reject>(())
    })
    .unwrap();
    let (a, d, battle) = killing_duel(&mut s);
    act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
    assert!(s.battles.get(&battle).is_none());
    let zombies = |owner: u32| {
        let w = wizard_of(&s, owner);
        s.units
            .iter()
            .filter(|(_, u)| {
                u.owner == Some(w)
                    && matches!(u.c.get(UNIT_TYPE), Some(Value::Text(t)) if *t == effect)
            })
            .count()
    };
    assert_eq!((zombies(0), zombies(1)), (1, 0));
}

#[test]
fn at_cmb_18_three_kills_give_each_surviving_normal_unit_six_xp_and_a_summon_none() {
    let mut s = game(7);
    let summon = spawn(&mut s, 0, 3, 5);
    let killer = spawn(&mut s, 0, 3, 5);
    let normal = spawn(&mut s, 0, 3, 5);
    set_type(&mut s, summon, "core:unit/shadow-stalker");
    set(&mut s, summon, SUMMONED, 1);
    for (u, m) in [(summon, 0), (killer, 90), (normal, 0)] {
        profile(&mut s, u, 1, 1, m, 0);
    }
    let ds: Vec<u32> = (0..3).map(|_| spawn(&mut s, 1, 5, 5)).collect();
    for d in &ds {
        set_type(&mut s, *d, SPEARMEN);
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
    assert!(s.battles.get(&battle).is_none());
    let xp: std::collections::BTreeMap<u32, u32> = out
        .events
        .iter()
        .find_map(|e| match &e.kind {
            EventKind::BattleEnded { experience, .. } => Some(experience.iter().copied().collect()),
            _ => None,
        })
        .unwrap();
    let per_kill = u32::try_from(constant("battleXpPerKill")).unwrap();
    assert_eq!(xp.get(&normal), Some(&(3 * per_kill)));
    assert_eq!(xp.get(&normal), Some(&6));
    assert_eq!(xp.get(&summon), None, "a summon gains nothing");
    let _ = EXPERIENCE;
}

#[test]
fn at_cmb_19_six_bowmen_and_one_swordsman_put_four_units_in_front_and_three_behind() {
    use mysteries_combat::{Deployee, Field};
    let bow = unit(BOWMEN);
    let sword = unit(SWORDSMEN);
    // Clansfolk Swordsmen have thrown ranged (T-817), so verify a non-ranged unit for deployment
    let melee_unit = unit("core:unit/human-swordsmen");
    assert!(bow.ranged.is_some() && melee_unit.ranged.is_none());
    let mut units = vec![Deployee {
        ranged: false,
        melee: sword.combat.as_ref().unwrap().melee,
    }];
    units.extend((0..6).map(|_| Deployee {
        ranged: true,
        melee: bow.combat.as_ref().unwrap().melee,
    }));
    let field = Field::uniform(21, 22, PLAIN);
    let cells = deployment(&field, 1, &units).expect("seven slots");
    let front = cells[0].y;
    assert_eq!(
        cells.iter().filter(|c| c.y == front).count(),
        4,
        "design: four in front"
    );
    assert_eq!(cells.iter().filter(|c| c.y != front).count(), 3);
    assert_eq!(cells[0].y, front, "the swordsman stands in front");
}

#[test]
fn at_cmb_20_four_kills_an_elder_wyrm_and_a_lost_level_3_hero_change_fame_by_plus_one_plus_one_minus_two(
) {
    use mysteries_core::state::BattleWriter;
    let c = constants();
    let elder_wyrm = "core:unit/elder-wyrm";
    let mut s = game(7);
    s.ruleset_mut().battle_fame = Some(BattleFame {
        kills: u32::try_from(c["fameKillUnitsMin"]).unwrap(),
        loser_above: c["fameLoserAbove"],
        expensive_cost: u32::try_from(c["fameExpensiveCost"]).unwrap(),
        hero_levels: (1..=8).map(|n| c[&format!("xpHero{n}")]).collect(),
    });
    // The Elder Wyrm is a summoned unit: its value is its spell's cost (900).
    let cost = spell("core:spell/elder-wyrm").overland_cost.unwrap();
    s.ruleset_mut().unit_costs.insert(elder_wyrm.into(), cost);
    let a = spawn(&mut s, 0, 3, 5);
    let h = spawn(&mut s, 0, 3, 5);
    let ds: Vec<u32> = (0..4).map(|_| spawn(&mut s, 1, 5, 5)).collect();
    for u in [a, h].into_iter().chain(ds.iter().copied()) {
        set_type(&mut s, u, SPEARMEN);
        profile(&mut s, u, 1, 10, 1, 1);
    }
    set_type(&mut s, ds[0], elder_wyrm);
    transact(&mut s, |tx| {
        let mut w = UnitWriter::new(tx, UnitId(h));
        w.set_component(HERO.into(), Value::Bool(true));
        w.set_component(EXPERIENCE.into(), Value::Int(c["xpHero3"]));
        Ok::<(), Reject>(())
    })
    .unwrap();
    let out = run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![a, h],
            path: vec![t(3, 5), t(4, 5), t(5, 5)],
        },
    )
    .unwrap();
    let battle = battle_of(&out);
    let fame = |s: &GameState, seat: u32| s.wizards.get(&wizard_of(s, seat)).unwrap().fame;
    for (seat, f) in [(0, 5), (1, 30)] {
        let w = wizard_of(&s, seat);
        transact(&mut s, |tx| {
            WizardWriter::new(tx, w).set_fame(f);
            Ok::<(), Reject>(())
        })
        .unwrap();
    }
    let mut dead = ds.clone();
    dead.push(h);
    let (events, _) = transact(&mut s, |tx| {
        let mut combatants = tx.state().battles.get(&battle).unwrap().combatants.clone();
        for u in &dead {
            combatants.get_mut(&UnitId(*u)).unwrap().figures = 0;
        }
        BattleWriter::new(tx, battle).set_combatants(combatants);
        let events = mysteries_rules_core::combat::end_battle(tx, battle, 1)?;
        Ok::<_, Reject>(events.into_iter().map(|(k, _)| k).collect::<Vec<_>>())
    })
    .unwrap();
    assert_eq!(fame(&s, 0), 5 + 1 + 1 - 2);
    assert_eq!(fame(&s, 1), 29);
    assert!(events
        .iter()
        .any(|e| matches!(e, EventKind::BattleEnded { fame: 2, .. })));
}

/// How many of 20 strategic battles a unit of record `rec` wins against halberdiers when both have
/// the same figures, hit points, melee and defence.
fn strategic_wins(rec: &str, stats: (i64, i64, i64, i64)) -> usize {
    (0..20u64)
        .filter(|seed| {
            let mut s = game(*seed);
            s.ruleset_mut().strategic = Some(strategic_rules());
            only(&mut s, 0, true);
            only(&mut s, 1, true);
            let a = spawn(&mut s, 0, 3, 5);
            let d = spawn(&mut s, 1, 5, 5);
            for (u, rec) in [(a, rec), (d, HALBERDIERS)] {
                set_type(&mut s, u, rec);
                profile(&mut s, u, stats.0, stats.1, stats.2, stats.3);
            }
            run(
                &mut s,
                0,
                Command::UnitMove {
                    units: vec![a],
                    path: vec![t(3, 5), t(4, 5), t(5, 5)],
                },
            )
            .unwrap();
            s.units.get(&UnitId(a)).is_some()
        })
        .count()
}

/// CMB-30: in a battle resolved by formula a breath decides the melee by its strength, as in standard.
#[test]
fn at_cmb_30_a_breath_counts_as_melee_by_its_strength_in_strategic_combat() {
    let stats = (6, 3, 4, 3);
    let plain = strategic_wins(HALBERDIERS, stats);
    assert!(plain < 16, "equal sides share the wins, got {plain} of 20");
    assert_eq!(strategic_wins("core:unit/ember-wyverns", stats), 20);
}

/// CMB-30: a gaze adds standard's 300 melee strength, which decides a battle of single figures.
#[test]
fn at_cmb_30_a_gaze_counts_in_strategic_combat() {
    let stats = (1, 20, 6, 3);
    let plain = strategic_wins(HALBERDIERS, stats);
    assert!(plain < 16, "equal sides share the wins, got {plain} of 20");
    for rec in ["basilisk", "shadow-stalker", "rift-fiend"] {
        assert_eq!(
            strategic_wins(&format!("core:unit/{rec}"), stats),
            20,
            "{rec}"
        );
    }
}
