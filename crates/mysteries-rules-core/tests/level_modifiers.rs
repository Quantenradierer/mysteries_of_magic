//! Experience level modifiers on combat stats, and the Armsmaster XP bonus (T-172; UNT-04,
//! AT-UNT-04; design). Each modified stat is checked at two levels, and its explain trace names
//! the level. Armsmaster gives a stack's normal units (level + 1) × 2 XP per turn, × 3 for Super.

use std::collections::BTreeMap;

use mysteries_core::battle::CombatLevels;
use mysteries_core::state::Unit;
use mysteries_core::tx::transact;
use mysteries_core::{GameState, Reject};
use mysteries_rules::{ContentId, Explanation, Rules, StatCtx};
use mysteries_rules_core::combat::{
    combat_levels_from_values, define_combat_stats, install_combat_levels, strike_contexts,
    EXPERIENCE, HERO, TO_HIT, UNIT_DEFENCE, UNIT_MELEE,
};
use mysteries_rules_core::experience::{
    self, XpConstants, XpContent, ABILITIES, MARSHAL2_ID, MARSHAL_ID, XP_PHASE,
};
use mysteries_std::ids::{UnitId, WizardId};
use mysteries_std::value::Value;

const WIZARD: WizardId = WizardId(1);
/// Level labels as the combat module defines them: Veteran, Elite, Champion (ids 1041, 1042, 1044).
const VETERAN: ContentId = ContentId(1041);
const ELITE: ContentId = ContentId(1042);

/// The level table as `ruleConstants` carries it: the thresholds and the level bonuses. Veteran
/// gives +1 melee and +1 defence; Elite gives +2 melee, +10% to-hit and +1 defence.
fn level_values() -> BTreeMap<String, i64> {
    [
        ("xpRegular", 20),
        ("xpVeteran", 60),
        ("xpElite", 120),
        ("xpNormalCap", 120),
        // The hero table (HER-05, T-818): the same first three thresholds as the normal table, so
        // a hero at 60 XP is hero level 2 and the Armsmaster gain is (2 + 1) × 2.
        ("xpHero1", 20),
        ("xpHero2", 60),
        ("xpHero3", 120),
        ("level2Melee", 1),
        ("level2Defence", 1),
        ("level3Melee", 2),
        ("level3ToHit", 10),
        ("level3Defence", 1),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v))
    .collect()
}

fn levels() -> CombatLevels {
    combat_levels_from_values(&level_values()).expect("the level table reads")
}

fn has_label(e: &Explanation, label: &str) -> bool {
    e.steps.iter().any(|s| s.label.0 == label) || e.parts.iter().any(|p| has_label(p, label))
}

fn explain(stat: mysteries_rules::StatId, ctx: &StatCtx) -> Explanation {
    let mut rules = Rules::new();
    define_combat_stats(&mut rules, 10).expect("combat stats define once");
    rules.explain(stat, ctx)
}

/// A unit's melee and defence points at a level, from `strike_contexts`, with the level's label.
fn points_at(level: Option<(ContentId, i64)>, melee: u8, defence: u8) -> (i64, i64) {
    let table = levels();
    let bonus = level.map(|(label, index)| (label, table.bonus_of(index as usize)));
    let (attack, guard, _) = strike_contexts((melee, defence), None, 0, Vec::new(), bonus);
    let rules = {
        let mut r = Rules::new();
        define_combat_stats(&mut r, 10).expect("combat stats define once");
        r
    };
    (
        rules
            .stat(UNIT_MELEE, &attack)
            .to_int(mysteries_std::fixed::Rounding::Trunc),
        rules
            .stat(UNIT_DEFENCE, &guard)
            .to_int(mysteries_std::fixed::Rounding::Trunc),
    )
}

#[test]
fn the_level_table_reads_from_data_and_a_missing_threshold_is_refused() {
    let t = levels();
    assert_eq!(t.thresholds, [20, 60, 120]);
    assert_eq!(t.bonus_of(0).melee, 0, "Recruit has no bonus");
    assert_eq!(t.bonus_of(2).melee, 1);
    assert_eq!(t.bonus_of(3).to_hit, 10);
    assert_eq!(
        t.bonus_of(9),
        Default::default(),
        "past the table, no bonus"
    );
    let mut missing = level_values();
    missing.remove("xpElite");
    assert!(combat_levels_from_values(&missing).is_err());
}

#[test]
fn melee_gains_the_level_bonus_at_two_levels_and_names_the_level() {
    // Veteran (level 2): +1 melee on a base of 3.
    let (melee, _) = points_at(Some((VETERAN, 2)), 3, 2);
    assert_eq!(melee, 4);
    // Elite (level 3): +2 melee.
    let (melee, _) = points_at(Some((ELITE, 3)), 3, 2);
    assert_eq!(melee, 5);

    let table = levels();
    let (attack, _, _) = strike_contexts(
        (3, 2),
        None,
        0,
        Vec::new(),
        Some((ELITE, table.bonus_of(3))),
    );
    let e = explain(UNIT_MELEE, &attack);
    assert!(
        has_label(&e, "core:experience.elite"),
        "the explanation names Elite"
    );
}

#[test]
fn defence_gains_the_level_bonus_at_two_levels_and_names_the_level() {
    // Veteran: +1 defence on a base of 2.
    let (_, defence) = points_at(Some((VETERAN, 2)), 3, 2);
    assert_eq!(defence, 3);
    // Elite: +1 defence too; the trace names the level it came from.
    let (_, defence) = points_at(Some((ELITE, 3)), 3, 2);
    assert_eq!(defence, 3);

    let table = levels();
    let (_, guard, _) = strike_contexts(
        (3, 2),
        None,
        0,
        Vec::new(),
        Some((VETERAN, table.bonus_of(2))),
    );
    let e = explain(UNIT_DEFENCE, &guard);
    assert!(
        has_label(&e, "core:experience.veteran"),
        "the explanation names Veteran"
    );
}

#[test]
fn to_hit_gains_the_level_bonus_only_for_a_unit_with_melee() {
    let table = levels();
    let (_, _, hit) = strike_contexts(
        (3, 2),
        None,
        0,
        Vec::new(),
        Some((ELITE, table.bonus_of(3))),
    );
    assert_eq!(hit.len(), 1, "Elite adds one to-hit line");
    let mut ctx = StatCtx::default();
    ctx.modifiers.extend(hit.clone());
    let e = explain(TO_HIT, &ctx);
    assert!(has_label(&e, "core:experience.elite"));
    let mut rules = Rules::new();
    define_combat_stats(&mut rules, 10).expect("combat stats define once");
    // The base is 0 here, so the chance is the Elite bonus alone: 10 percent.
    assert_eq!(
        rules
            .stat(TO_HIT, &ctx)
            .to_int(mysteries_std::fixed::Rounding::Trunc),
        10
    );

    // A unit with no melee (no attack) gets no to-hit from its level.
    let (_, _, none) = strike_contexts(
        (0, 2),
        None,
        0,
        Vec::new(),
        Some((ELITE, table.bonus_of(3))),
    );
    assert!(none.is_empty());
}

#[test]
fn a_recruit_or_a_missing_table_adds_no_level_line() {
    let (attack, guard, hit) = strike_contexts((3, 2), None, 0, Vec::new(), None);
    assert!(!has_label(
        &explain(UNIT_MELEE, &attack),
        "core:experience.veteran"
    ));
    assert!(!has_label(
        &explain(UNIT_DEFENCE, &guard),
        "core:experience.veteran"
    ));
    assert!(hit.is_empty());
}

#[test]
fn the_table_installs_on_the_state() {
    let mut s = GameState::new(1, 60, 40);
    install_combat_levels(&mut s, levels());
    assert_eq!(
        s.battle_rules().levels().map(|l| l.thresholds),
        Some([20, 60, 120])
    );
}

// ---- Armsmaster (UNT-04, HER-04) ----

fn xp_values() -> BTreeMap<String, i64> {
    level_values()
}

fn xp_content() -> XpContent {
    XpContent::new(&xp_values()).expect("the xp content builds")
}

fn unit_at(x: u16, y: u16, xp: i64, owner: Option<WizardId>) -> Unit {
    let mut unit = Unit {
        x,
        y,
        c: BTreeMap::new(),
        owner,
        moves_left: 2,
    };
    unit.c.insert(EXPERIENCE.to_string(), Value::Int(xp));
    unit
}

fn hero(x: u16, y: u16, xp: i64, ability: Option<&str>) -> Unit {
    let mut unit = unit_at(x, y, xp, Some(WIZARD));
    unit.c.insert(HERO.to_string(), Value::Bool(true));
    if let Some(id) = ability {
        unit.c.insert(
            ABILITIES.to_string(),
            Value::List(vec![Value::Text(id.to_string())]),
        );
    }
    unit
}

fn run_turn(units: Vec<Unit>) -> (GameState, Vec<UnitId>) {
    let mut s = GameState::new(1, 60, 40);
    mysteries_rules_core::install(&mut s);
    mysteries_rules_core::install_xp_phase(&mut s, xp_content());
    assert!(s.phase_rules().get(XP_PHASE).is_some());
    let ids: Vec<UnitId> = units
        .into_iter()
        .map(|u| {
            transact(&mut s, |tx| Ok::<_, Reject>(tx.create_unit(u.clone())))
                .expect("the unit is created")
                .0
        })
        .collect();
    transact(&mut s, |tx| experience::xp_phase(tx, &xp_content())).expect("the xp phase runs");
    (s, ids)
}

fn xp_of(s: &GameState, id: UnitId) -> i64 {
    match s.units.get(&id).and_then(|u| u.c.get(EXPERIENCE)) {
        Some(Value::Int(n)) => *n,
        _ => 0,
    }
}

#[test]
fn armsmaster_gives_a_stack_normal_units_level_plus_one_times_two() {
    // The hero is Veteran (60 XP, 61 after this turn's point): (2 + 1) × 2 = 6 for the normal unit.
    let (s, ids) = run_turn(vec![
        hero(3, 4, 60, Some(MARSHAL_ID)),
        unit_at(3, 4, 0, Some(WIZARD)),
    ]);
    assert_eq!(
        xp_of(&s, ids[1]),
        1 + 6,
        "one point plus the Armsmaster gain"
    );
}

#[test]
fn armsmaster_gain_follows_the_hero_level_at_a_second_level() {
    // Recruit hero (0 XP): (0 + 1) × 2 = 2, so a normal unit gets 3 in all.
    let (s, ids) = run_turn(vec![
        hero(3, 4, 0, Some(MARSHAL_ID)),
        unit_at(3, 4, 0, Some(WIZARD)),
    ]);
    assert_eq!(xp_of(&s, ids[1]), 1 + 2);
}

#[test]
fn super_armsmaster_gives_times_three_and_the_stack_takes_the_best() {
    // Super Armsmaster, Veteran: (2 + 1) × 3 = 9, plus the point is 10. The plain Armsmaster
    // hero in the same stack gives less, so only the best counts.
    let (s, ids) = run_turn(vec![
        hero(3, 4, 60, Some(MARSHAL2_ID)),
        hero(3, 4, 60, Some(MARSHAL_ID)),
        unit_at(3, 4, 0, Some(WIZARD)),
    ]);
    assert_eq!(xp_of(&s, ids[2]), 1 + 9);
}

#[test]
fn a_hero_on_another_square_or_without_armsmaster_gives_nothing() {
    let (s, ids) = run_turn(vec![
        hero(9, 9, 60, Some(MARSHAL_ID)),
        hero(3, 4, 60, None),
        unit_at(3, 4, 0, Some(WIZARD)),
    ]);
    assert_eq!(xp_of(&s, ids[2]), 1, "only the point of the turn");
}

#[test]
fn armsmaster_reaches_an_undead_unit_in_the_stack_as_core_does() {
    let mut undead = unit_at(3, 4, 0, Some(WIZARD));
    undead
        .c
        .insert(experience::NO_XP.to_string(), Value::Bool(true));
    let (s, ids) = run_turn(vec![hero(3, 4, 60, Some(MARSHAL_ID)), undead]);
    assert_eq!(
        xp_of(&s, ids[1]),
        6,
        "the no-XP tag gives no point but not the gain"
    );
}

#[test]
fn armsmaster_stops_at_the_normal_cap() {
    let (s, ids) = run_turn(vec![
        hero(3, 4, 60, Some(MARSHAL_ID)),
        unit_at(3, 4, 119, Some(WIZARD)),
    ]);
    assert_eq!(xp_of(&s, ids[1]), 120, "normal units stop at 120");
}

#[test]
fn the_xp_constants_and_the_level_table_agree_on_the_thresholds() {
    let c = XpConstants::from_values(&xp_values()).unwrap();
    assert_eq!(c.level_from_xp(60), 2);
    assert_eq!(levels().thresholds[1], c.veteran);
}
