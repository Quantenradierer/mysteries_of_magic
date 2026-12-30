//! Stat memo cache: a hit equals a fresh evaluation, a hit does not evaluate, and invalidation
//! drops exactly the entries that read a touched bit (architecture §2; T-116b).

use std::sync::atomic::{AtomicUsize, Ordering};

use crate::common::{base10, S, SOURCE, UNIT};
use mysteries_rules::{
    BaseFn, ContentId, CtxShape, Deps, Modifier, Op, Phase, Rules, StatCtx, StatDef, StatMemo,
};
use mysteries_std::fixed::{Fx, Rounding};
use proptest::prelude::*;

static HIT_CALLS: AtomicUsize = AtomicUsize::new(0);
static INVAL_CALLS: AtomicUsize = AtomicUsize::new(0);

fn hit_counted(_: &StatCtx, _: &Rules) -> Fx {
    HIT_CALLS.fetch_add(1, Ordering::SeqCst);
    Fx::from_int(10)
}

fn inval_counted(_: &StatCtx, _: &Rules) -> Fx {
    INVAL_CALLS.fetch_add(1, Ordering::SeqCst);
    Fx::from_int(10)
}

fn rules(base: BaseFn) -> Rules {
    let mut rules = Rules::new();
    rules
        .define_stat(StatDef {
            id: S,
            ctx: CtxShape::Unit,
            base,
            round: Rounding::Floor,
            clamp: None,
        })
        .unwrap();
    rules
}

fn modi(op: Op, phase: Phase, operand: Fx) -> Modifier {
    Modifier {
        phase,
        priority: 0,
        source: SOURCE,
        content: ContentId(0),
        entity: None,
        stat: S,
        op,
        operand,
        round: None,
        group: None,
    }
}

fn ctx(modifiers: Vec<Modifier>, unit: bool) -> StatCtx {
    StatCtx {
        unit: unit.then_some(UNIT),
        wizard: None,
        modifiers,
    }
}

#[test]
fn a_hit_returns_the_cached_value_without_evaluating() {
    let rules = rules(hit_counted);
    let mut memo = StatMemo::new();
    let c = ctx(vec![modi(Op::Add, Phase::Flat, Fx::from_int(3))], true);
    let first = rules.stat_memo(&mut memo, S, &c, Deps(1));
    let second = rules.stat_memo(&mut memo, S, &c, Deps(1));
    assert_eq!(first, Fx::from_int(13));
    assert_eq!(first, second);
    assert_eq!(HIT_CALLS.load(Ordering::SeqCst), 1);
    assert_eq!(memo.len(), 1);
}

#[test]
fn invalidation_drops_exactly_the_entries_that_read_a_touched_bit() {
    let rules = rules(inval_counted);
    let mut memo = StatMemo::new();
    let a = ctx(Vec::new(), true);
    let b = ctx(Vec::new(), false);
    rules.stat_memo(&mut memo, S, &a, Deps(1));
    rules.stat_memo(&mut memo, S, &b, Deps(2));
    assert_eq!(memo.len(), 2);

    assert_eq!(memo.invalidate(Deps(2)), 1);
    assert_eq!(memo.len(), 1);
    assert_eq!(memo.invalidate(Deps::NONE), 0);

    let calls = INVAL_CALLS.load(Ordering::SeqCst);
    rules.stat_memo(&mut memo, S, &a, Deps(1));
    assert_eq!(
        INVAL_CALLS.load(Ordering::SeqCst),
        calls,
        "a surviving entry is a hit"
    );
    rules.stat_memo(&mut memo, S, &b, Deps(2));
    assert_eq!(
        INVAL_CALLS.load(Ordering::SeqCst),
        calls + 1,
        "a dropped entry is re-evaluated"
    );
}

#[test]
fn an_entry_with_no_deps_is_never_invalidated_and_clear_empties_the_memo() {
    let rules = rules(base10);
    let mut memo = StatMemo::new();
    rules.stat_memo(&mut memo, S, &ctx(Vec::new(), true), Deps::NONE);
    assert_eq!(memo.invalidate(Deps(u32::MAX)), 0);
    assert!(!memo.is_empty());
    memo.clear();
    assert!(memo.is_empty());
}

#[derive(Clone, Debug)]
enum Step {
    /// A write to the state of one table bit: adds a modifier that the next queries read.
    Write { bit: u32, operand: i64, flat: bool },
    /// Evaluate the stat in the context built from everything written so far.
    Query { unit: bool },
    /// The caller invalidates an arbitrary set of bits, touched or not.
    Invalidate { bits: u32 },
}

fn step() -> impl Strategy<Value = Step> {
    prop_oneof![
        (0u32..4, -50i64..50, any::<bool>()).prop_map(|(bit, operand, flat)| Step::Write {
            bit: 1 << bit,
            operand,
            flat
        }),
        any::<bool>().prop_map(|unit| Step::Query { unit }),
        (0u32..16).prop_map(|bits| Step::Invalidate { bits }),
    ]
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(512))]

    /// A cached evaluation always equals an uncached one, whatever is invalidated and when. The
    /// key is the whole context, so an invalidation can only free memory, never change an answer.
    #[test]
    fn cached_and_uncached_evaluation_agree(steps in prop::collection::vec(step(), 1..80)) {
        let rules = rules(base10);
        let mut memo = StatMemo::new();
        let mut world: Vec<(u32, Modifier)> = Vec::new();
        for step in steps {
            match step {
                Step::Write { bit, operand, flat } => {
                    let (op, phase) = if flat { (Op::Add, Phase::Flat) } else { (Op::Pct, Phase::Pct) };
                    world.push((bit, modi(op, phase, Fx::from_int(operand))));
                    // The caller reports the write the way a patch would.
                    memo.invalidate(Deps(bit));
                }
                Step::Query { unit } => {
                    let modifiers: Vec<Modifier> = world.iter().map(|(_, m)| *m).collect();
                    let deps = world.iter().fold(Deps::NONE, |d, (bit, _)| d.union(Deps(*bit)));
                    let c = ctx(modifiers, unit);
                    let cached = rules.stat_memo(&mut memo, S, &c, deps);
                    prop_assert_eq!(cached, rules.stat(S, &c));
                }
                Step::Invalidate { bits } => {
                    memo.invalidate(Deps(bits));
                }
            }
        }
    }
}
