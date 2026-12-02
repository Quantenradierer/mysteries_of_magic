//! Modifier groups: sum and max aggregation within one phase (architecture §5, ADR-0190).

use mom_rules::{
    Aggregate, BaseFn, ContentId, CtxShape, GroupId, Modifier, Op, Phase, Rules, RulesError,
    SourceRank, StatCtx, StatDef, StatId,
};
use mom_std::fixed::{Fx, Rounding::*};

const S: StatId = StatId(1);
const SUM: GroupId = GroupId(1);
const MAX: GroupId = GroupId(2);

fn base10(_: &StatCtx, _: &Rules) -> Fx {
    Fx::from_int(10)
}

fn base100(_: &StatCtx, _: &Rules) -> Fx {
    Fx::from_int(100)
}

fn rules_with(base: BaseFn) -> Rules {
    let mut rules = Rules::new();
    rules
        .define_stat(StatDef {
            id: S,
            ctx: CtxShape::Unit,
            base,
            round: Floor,
            clamp: None,
        })
        .unwrap();
    rules.define_group(SUM, Aggregate::Sum).unwrap();
    rules.define_group(MAX, Aggregate::Max).unwrap();
    rules
}

/// A modifier on `S`. `content` keeps the total order explicit and distinct per member.
fn modi(content: u32, phase: Phase, op: Op, operand: Fx, group: Option<GroupId>) -> Modifier {
    Modifier {
        phase,
        priority: 0,
        source: SourceRank(0),
        content: ContentId(content),
        entity: None,
        stat: S,
        op,
        operand,
        round: None,
        group,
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
fn duplicate_groups_are_refused() {
    let mut rules = Rules::new();
    rules.define_group(SUM, Aggregate::Sum).unwrap();
    assert_eq!(
        rules.define_group(SUM, Aggregate::Max),
        Err(RulesError::DuplicateGroup(SUM))
    );
}

#[test]
#[should_panic(expected = "group is not defined")]
fn an_undefined_group_panics() {
    let mut rules = Rules::new();
    rules
        .define_stat(StatDef {
            id: S,
            ctx: CtxShape::Unit,
            base: base10,
            round: Floor,
            clamp: None,
        })
        .unwrap();
    let _ = eval(
        &rules,
        vec![modi(1, Phase::Flat, Op::Add, whole(1), Some(GroupId(9)))],
    );
}

#[test]
fn grouped_pct_sums_and_applies_once() {
    // Two +10% in one sum group: 100 + 20% = 120. Ungrouped they compound: 110, then 121.
    let rules = rules_with(base100);
    let grouped = vec![
        modi(1, Phase::Pct, Op::Pct, whole(10), Some(SUM)),
        modi(2, Phase::Pct, Op::Pct, whole(10), Some(SUM)),
    ];
    let ungrouped = vec![
        modi(1, Phase::Pct, Op::Pct, whole(10), None),
        modi(2, Phase::Pct, Op::Pct, whole(10), None),
    ];
    assert_eq!(eval(&rules, grouped), whole(120));
    assert_eq!(eval(&rules, ungrouped), whole(121));
}

#[test]
fn merged_step_sits_at_the_position_of_the_first_member() {
    // Group members at 1 and 3 merge (+20%) and apply before the ungrouped +10% at 2:
    // 100 -> 120 -> 132. Without grouping the three compound to 133.
    let rules = rules_with(base100);
    let mods = vec![
        modi(1, Phase::Pct, Op::Pct, whole(10), Some(SUM)),
        modi(2, Phase::Pct, Op::Pct, whole(10), None),
        modi(3, Phase::Pct, Op::Pct, whole(10), Some(SUM)),
    ];
    assert_eq!(eval(&rules, mods), whole(132));
}

#[test]
fn max_on_add_keeps_the_largest_operand() {
    let rules = rules_with(base10);
    let mods = vec![
        modi(1, Phase::Flat, Op::Add, whole(3), Some(MAX)),
        modi(2, Phase::Flat, Op::Add, whole(5), Some(MAX)),
        modi(3, Phase::Flat, Op::Add, whole(4), Some(MAX)),
    ];
    assert_eq!(eval(&rules, mods), whole(15));
}

#[test]
fn max_on_pct_keeps_the_largest_operand() {
    // 100 + 20% once. Ungrouped the same two would give 130.
    let rules = rules_with(base100);
    let mods = vec![
        modi(1, Phase::Pct, Op::Pct, whole(10), Some(MAX)),
        modi(2, Phase::Pct, Op::Pct, whole(20), Some(MAX)),
    ];
    assert_eq!(eval(&rules, mods), whole(120));
}

#[test]
fn max_on_mul_keeps_the_largest_factor() {
    // 10 * 2 once = 20. Two ungrouped factors would give 30.
    let rules = rules_with(base10);
    let grouped = vec![
        modi(1, Phase::Mult, Op::Mul, Fx(1500), Some(MAX)),
        modi(2, Phase::Mult, Op::Mul, whole(2), Some(MAX)),
    ];
    let ungrouped = vec![
        modi(1, Phase::Mult, Op::Mul, Fx(1500), None),
        modi(2, Phase::Mult, Op::Mul, whole(2), None),
    ];
    assert_eq!(eval(&rules, grouped), whole(20));
    assert_eq!(eval(&rules, ungrouped), whole(30));
}

#[test]
fn mul_under_sum_applies_each_member_in_order() {
    // Sum does not merge Mul: 10 * 1.5 * 2 = 30, the same as ungrouped.
    let rules = rules_with(base10);
    let mods = vec![
        modi(1, Phase::Mult, Op::Mul, Fx(1500), Some(SUM)),
        modi(2, Phase::Mult, Op::Mul, whole(2), Some(SUM)),
    ];
    assert_eq!(eval(&rules, mods), whole(30));
}

#[test]
fn sum_on_add_matches_ungrouped_adds() {
    let rules = rules_with(base10);
    let grouped = vec![
        modi(1, Phase::Flat, Op::Add, whole(3), Some(SUM)),
        modi(2, Phase::Flat, Op::Add, whole(4), Some(SUM)),
    ];
    let ungrouped = vec![
        modi(1, Phase::Flat, Op::Add, whole(3), None),
        modi(2, Phase::Flat, Op::Add, whole(4), None),
    ];
    assert_eq!(eval(&rules, grouped), whole(17));
    assert_eq!(eval(&rules, ungrouped), whole(17));
}

#[test]
fn cap_floor_and_set_ignore_groups() {
    let rules = rules_with(base10);
    // Cap 4 and 6 under Sum would merge to 10 (no cap) or under Max to 6. Ungrouped: 4.
    let cap = vec![
        modi(1, Phase::Cap, Op::Cap, whole(4), Some(SUM)),
        modi(2, Phase::Cap, Op::Cap, whole(6), Some(SUM)),
    ];
    assert_eq!(eval(&rules, cap), whole(4));
    // Floor 12 and 4 under Sum would be 16. Ungrouped: 12.
    let floor = vec![
        modi(1, Phase::Cap, Op::Floor, whole(12), Some(SUM)),
        modi(2, Phase::Cap, Op::Floor, whole(4), Some(SUM)),
    ];
    assert_eq!(eval(&rules, floor), whole(12));
    // Set 3 and 7 under Sum would be 10. Ungrouped: the later one wins, 7.
    let set = vec![
        modi(1, Phase::Set, Op::Set, whole(3), Some(SUM)),
        modi(2, Phase::Set, Op::Set, whole(7), Some(SUM)),
    ];
    assert_eq!(eval(&rules, set), whole(7));
}

#[test]
fn different_ops_in_one_group_do_not_merge() {
    // The two Adds share MAX and merge to the larger (5): 10 + 5 = 15. The Pct is a different
    // op, so it does not merge with them and applies on its own: 15 + 10% = 16.5, floored to 16.
    let rules = rules_with(base10);
    let mods = vec![
        modi(1, Phase::Flat, Op::Add, whole(5), Some(MAX)),
        modi(2, Phase::Flat, Op::Add, whole(0), Some(MAX)),
        modi(3, Phase::Pct, Op::Pct, whole(10), Some(MAX)),
    ];
    assert_eq!(eval(&rules, mods), whole(16));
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
fn shuffling_grouped_modifiers_never_changes_the_result() {
    // Two sum members and two max members with ties on phase and priority, one ungrouped Pct,
    // one Set (never merged) and a Round-phase add. Every one of the 720 orders must agree.
    let rules = rules_with(base100);
    let mut a = modi(3, Phase::Pct, Op::Pct, whole(10), Some(SUM));
    a.round = Some(HalfUp);
    let b = modi(1, Phase::Pct, Op::Pct, whole(15), Some(SUM));
    let mut c = modi(5, Phase::Pct, Op::Pct, whole(7), Some(MAX));
    c.entity = Some(4);
    let d = modi(2, Phase::Pct, Op::Pct, whole(25), Some(MAX));
    let e = modi(4, Phase::Pct, Op::Pct, whole(3), None);
    let f = modi(6, Phase::Flat, Op::Add, whole(2), Some(MAX));
    let g = modi(7, Phase::Flat, Op::Add, whole(9), Some(MAX));
    let mods = [a, b, c, d, e, f, g];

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
    assert_eq!(count, 5040);
}
