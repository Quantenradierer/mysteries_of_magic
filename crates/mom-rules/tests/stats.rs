//! Stat evaluation: phases, ops, clamp, rounding, and the total order.

use mom_rules::{
    BaseFn, ContentId, CtxShape, Modifier, Op, Phase, Rules, RulesError, SourceRank, StatCtx,
    StatDef, StatId,
};
use mom_std::fixed::{Fx, Rounding, Rounding::*};

const S: StatId = StatId(1);

macro_rules! base {
    ($name:ident, $value:expr) => {
        fn $name(_: &StatCtx, _: &Rules) -> Fx {
            $value
        }
    };
}

base!(base10, Fx::from_int(10));
base!(base50, Fx::from_int(50));
base!(base100, Fx::from_int(100));
base!(base2_5, Fx(2500));
base!(base_neg2_5, Fx(-2500));
base!(base3_000, Fx(3000));

fn rules(base: BaseFn, round: Rounding, clamp: Option<(Fx, Fx)>) -> Rules {
    let mut rules = Rules::new();
    let def = StatDef {
        id: S,
        ctx: CtxShape::Unit,
        base,
        round,
        clamp,
    };
    rules.define_stat(def).unwrap();
    rules
}

fn plain(base: BaseFn) -> Rules {
    rules(base, Floor, None)
}

fn modi(phase: Phase, op: Op, operand: Fx) -> Modifier {
    Modifier {
        phase,
        priority: 0,
        source: SourceRank(0),
        content: ContentId(0),
        entity: None,
        stat: S,
        op,
        operand,
        round: None,
        group: None,
    }
}

fn eval(rules: &Rules, modifiers: Vec<Modifier>) -> Fx {
    let ctx = StatCtx {
        modifiers,
        ..StatCtx::default()
    };
    rules.stat(S, &ctx)
}

fn whole(n: i64) -> Fx {
    Fx::from_int(n)
}

#[test]
fn base_alone_is_the_base() {
    assert_eq!(eval(&plain(base10), vec![]), whole(10));
}

#[test]
fn level_and_flat_add() {
    let mods = vec![
        modi(Phase::Level, Op::Add, whole(2)),
        modi(Phase::Flat, Op::Add, whole(3)),
    ];
    assert_eq!(eval(&plain(base10), mods), whole(15));
}

#[test]
fn phases_run_in_order_whatever_the_list_order() {
    // Flat +10 then Pct +50 gives (10 + 10) * 1.5 = 30. Pct before Flat would give 25.
    let mods = vec![
        modi(Phase::Pct, Op::Pct, whole(50)),
        modi(Phase::Flat, Op::Add, whole(10)),
    ];
    assert_eq!(eval(&plain(base10), mods), whole(30));
}

#[test]
fn pct_adds_a_percentage_of_the_value() {
    let down = vec![modi(Phase::Pct, Op::Pct, whole(-15))];
    let up = vec![modi(Phase::Pct, Op::Pct, whole(10))];
    assert_eq!(eval(&plain(base100), down), whole(85));
    assert_eq!(eval(&plain(base100), up), whole(110));
}

#[test]
fn mul_scales_by_a_fixed_point_factor() {
    let mods = vec![modi(Phase::Mult, Op::Mul, Fx(1500))];
    assert_eq!(eval(&plain(base10), mods), whole(15));
}

#[test]
fn cap_lowers_and_floor_raises() {
    let cap = |n| vec![modi(Phase::Cap, Op::Cap, whole(n))];
    let floor = |n| vec![modi(Phase::Cap, Op::Floor, whole(n))];
    assert_eq!(eval(&plain(base10), cap(4)), whole(4));
    assert_eq!(eval(&plain(base10), cap(40)), whole(10));
    assert_eq!(eval(&plain(base10), floor(12)), whole(12));
    assert_eq!(eval(&plain(base10), floor(4)), whole(10));
}

#[test]
fn set_replaces_the_value_built_by_earlier_phases() {
    let mods = vec![
        modi(Phase::Flat, Op::Add, whole(3)),
        modi(Phase::Mult, Op::Mul, whole(2)),
        modi(Phase::Set, Op::Set, whole(7)),
    ];
    assert_eq!(eval(&plain(base10), mods), whole(7));
}

#[test]
fn set_runs_after_cap() {
    // Cap (phase Cap) runs before Set. Listing the Set first must not change that.
    let mods = vec![
        modi(Phase::Set, Op::Set, whole(3)),
        modi(Phase::Cap, Op::Cap, whole(2)),
    ];
    assert_eq!(eval(&plain(base10), mods), whole(3));
}

#[test]
fn round_phase_rounds_then_applies_its_own_modifiers() {
    let mods = vec![modi(Phase::Round, Op::Add, whole(1))];
    assert_eq!(eval(&plain(base2_5), mods), whole(3));
}

#[test]
fn the_stat_rounding_mode_applies_to_the_final_value() {
    assert_eq!(eval(&rules(base2_5, Floor, None), vec![]), whole(2));
    assert_eq!(eval(&rules(base2_5, Trunc, None), vec![]), whole(2));
    assert_eq!(eval(&rules(base2_5, HalfUp, None), vec![]), whole(3));
    assert_eq!(eval(&rules(base2_5, Ceil, None), vec![]), whole(3));
    // Ties go away from zero for HalfUp, so -2.5 becomes -3 and the other modes differ.
    assert_eq!(eval(&rules(base_neg2_5, Floor, None), vec![]), whole(-3));
    assert_eq!(eval(&rules(base_neg2_5, Trunc, None), vec![]), whole(-2));
    assert_eq!(eval(&rules(base_neg2_5, HalfUp, None), vec![]), whole(-3));
    assert_eq!(eval(&rules(base_neg2_5, Ceil, None), vec![]), whole(-2));
}

#[test]
fn intermediate_pct_rounding_is_named_per_modifier_with_stat_fallback() {
    // 3 * (1 - 0.33333) = 2.00001: the milli-unit intermediate is 2000 (Floor) or 2001 (Ceil).
    let pct = Fx(-33_333);
    let stat_ceil = rules(base3_000, Ceil, None);
    let mut with_floor = modi(Phase::Pct, Op::Pct, pct);
    with_floor.round = Some(Floor);
    let mut with_ceil = modi(Phase::Pct, Op::Pct, pct);
    with_ceil.round = Some(Ceil);
    // Floor intermediate is exactly 2, so the final Ceil keeps 2. Ceil intermediate is 2.001.
    assert_eq!(eval(&stat_ceil, vec![with_floor]), whole(2));
    assert_eq!(eval(&stat_ceil, vec![with_ceil]), whole(3));
    // No modifier rounding: the stat's Ceil applies to the intermediate too, giving 3.
    assert_eq!(
        eval(&stat_ceil, vec![modi(Phase::Pct, Op::Pct, pct)]),
        whole(3)
    );
}

#[test]
fn clamp_applies_after_rounding() {
    let clamped = |base, lo, hi| rules(base, Floor, Some((whole(lo), whole(hi))));
    assert_eq!(eval(&clamped(base50, 0, 40), vec![]), whole(40));
    assert_eq!(eval(&clamped(base50, 60, 100), vec![]), whole(60));
    assert_eq!(
        eval(&rules(base2_5, HalfUp, Some((whole(0), whole(2)))), vec![]),
        whole(2)
    );
}

#[test]
fn lower_priority_applies_first_within_a_phase() {
    let mut a = modi(Phase::Set, Op::Set, whole(5));
    a.priority = 1;
    let b = modi(Phase::Set, Op::Set, whole(9));
    assert_eq!(eval(&plain(base10), vec![a, b]), whole(5));
}

#[test]
fn source_rank_orders_within_priority() {
    let mut a = modi(Phase::Set, Op::Set, whole(5));
    a.source = SourceRank(2);
    let mut b = modi(Phase::Set, Op::Set, whole(9));
    b.source = SourceRank(1);
    assert_eq!(eval(&plain(base10), vec![a, b]), whole(5));
}

#[test]
fn content_then_entity_break_ties() {
    let mut a = modi(Phase::Set, Op::Set, whole(5));
    a.content = ContentId(2);
    let mut b = modi(Phase::Set, Op::Set, whole(9));
    b.content = ContentId(1);
    assert_eq!(eval(&plain(base10), vec![a, b]), whole(5));

    let mut c = modi(Phase::Set, Op::Set, whole(5));
    c.entity = Some(1);
    let mut d = modi(Phase::Set, Op::Set, whole(9));
    d.entity = Some(2);
    assert_eq!(eval(&plain(base10), vec![d, c]), whole(9));
}

#[test]
fn modifiers_for_other_stats_are_ignored() {
    let mut other = modi(Phase::Flat, Op::Add, whole(100));
    other.stat = StatId(2);
    assert_eq!(eval(&plain(base10), vec![other]), whole(10));
}

#[test]
fn defining_rejects_duplicates_and_inverted_clamps() {
    let mut rules = plain(base10);
    let dup = StatDef {
        id: S,
        ctx: CtxShape::Global,
        base: base10,
        round: Floor,
        clamp: None,
    };
    assert_eq!(rules.define_stat(dup), Err(RulesError::DuplicateStat(S)));
    let inverted = StatDef {
        id: StatId(9),
        ctx: CtxShape::Global,
        base: base10,
        round: Floor,
        clamp: Some((whole(5), whole(1))),
    };
    assert_eq!(
        rules.define_stat(inverted),
        Err(RulesError::InvertedClamp(StatId(9)))
    );
}

#[test]
#[should_panic(expected = "stat is not defined")]
fn an_undefined_stat_panics() {
    let _ = Rules::new().stat(S, &StatCtx::default());
}

/// Next lexicographic permutation of `v`, or false when `v` is the last one.
fn next_permutation(v: &mut [usize]) -> bool {
    let Some(i) = (1..v.len()).rev().find(|&i| v[i - 1] < v[i]) else {
        return false;
    };
    let j = (i..v.len()).rev().find(|&j| v[j] > v[i - 1]).unwrap();
    v.swap(i - 1, j);
    v[i..].reverse();
    true
}

#[test]
fn shuffling_the_modifier_list_never_changes_the_result() {
    // Ties on phase and priority, ordered by source, content and entity; a Pct and a Set.
    let rules = plain(base10);
    let mut a = modi(Phase::Level, Op::Add, whole(2));
    a.content = ContentId(3);
    let mut b = modi(Phase::Flat, Op::Add, whole(3));
    b.source = SourceRank(1);
    let mut c = modi(Phase::Flat, Op::Add, whole(4));
    c.content = ContentId(1);
    let mut d = modi(Phase::Pct, Op::Pct, whole(10));
    d.round = Some(HalfUp);
    let mut e = modi(Phase::Pct, Op::Pct, whole(25));
    e.entity = Some(7);
    // A Set would overwrite the rest and hide the ordering, so the last one is a Round-phase add.
    let f = modi(Phase::Round, Op::Add, whole(1));
    let mods = [a, b, c, d, e, f];

    let mut order: Vec<usize> = (0..mods.len()).collect();
    let mut expected = None;
    let mut count = 0;
    loop {
        let shuffled: Vec<Modifier> = order.iter().map(|&i| mods[i]).collect();
        let got = eval(&rules, shuffled);
        match expected {
            None => expected = Some(got),
            Some(want) => assert_eq!(got, want, "order {order:?}"),
        }
        count += 1;
        if !next_permutation(&mut order) {
            break;
        }
    }
    assert_eq!(count, 720);
}
