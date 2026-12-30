//! Explain mode: `Rules::explain` runs the fast path's ordered list and records each step
//! (architecture §5, "Explanation traces"). It must never disagree with `Rules::stat`.

use crate::common::{base0, base10, MAX, S, SUM};
use mysteries_rules::{
    Aggregate, BaseFn, ContentId, CtxShape, ExplainStep, Explanation, I18nKey, Modifier, Op, Phase,
    Rules, RulesError, SourceRank, SourceRef, StatCtx, StatDef,
};
use mysteries_std::fixed::{Fx, Rounding, Rounding::*};
use mysteries_std::rng::Rng;

const OPS: [Op; 6] = [Op::Add, Op::Pct, Op::Mul, Op::Cap, Op::Floor, Op::Set];
const ROUNDS: [Rounding; 4] = [Floor, Trunc, HalfUp, Ceil];

fn base_mixed(_: &StatCtx, _: &Rules) -> Fx {
    Fx(12_345)
}

const BASES: [BaseFn; 3] = [base0, base10, base_mixed];

fn rules(base: BaseFn, round: Rounding, clamp: Option<(Fx, Fx)>) -> Rules {
    let mut rules = Rules::new();
    rules
        .define_stat(StatDef {
            id: S,
            ctx: CtxShape::Unit,
            base,
            round,
            clamp,
        })
        .unwrap();
    rules.define_group(SUM, Aggregate::Sum).unwrap();
    rules.define_group(MAX, Aggregate::Max).unwrap();
    rules
}

fn modi(content: u32, phase: Phase, op: Op, operand: Fx) -> Modifier {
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
        group: None,
    }
}

fn ctx(modifiers: Vec<Modifier>) -> StatCtx {
    StatCtx {
        modifiers,
        ..StatCtx::default()
    }
}

fn from_modifier(content: u32) -> SourceRef {
    SourceRef::Modifier {
        rank: SourceRank(0),
        content: ContentId(content),
        entity: None,
    }
}

fn step(
    phase: Phase,
    source: SourceRef,
    label: &str,
    op: Op,
    operand: i64,
    result: i64,
) -> ExplainStep {
    ExplainStep {
        phase,
        source,
        label: I18nKey(label.into()),
        args: Vec::new(),
        op,
        operand,
        result,
    }
}

/// Random modifiers on `S`: every phase, op, group, rounding and entity shows up.
fn random_modifiers(rng: &mut Rng) -> Vec<Modifier> {
    let n = rng.below(13);
    (0..n)
        .map(|_| {
            let op = OPS[rng.below(OPS.len() as u32) as usize];
            let operand = match op {
                Op::Pct => Fx(rng.below(200_001) as i64),
                Op::Mul => Fx(rng.below(4_001) as i64 - 1_000),
                _ => Fx(rng.below(20_001) as i64 - 10_000),
            };
            Modifier {
                phase: Phase::ALL[rng.below(Phase::ALL.len() as u32) as usize],
                priority: rng.below(5) as i16 - 2,
                source: SourceRank(rng.below(3)),
                content: ContentId(rng.below(4)),
                entity: if rng.percent(30) {
                    Some(rng.below(3))
                } else {
                    None
                },
                stat: S,
                op,
                operand,
                round: if rng.percent(20) {
                    Some(ROUNDS[rng.below(4) as usize])
                } else {
                    None
                },
                group: match rng.below(4) {
                    0 => Some(SUM),
                    1 => Some(MAX),
                    _ => None,
                },
            }
        })
        .collect()
}

fn random_rules(rng: &mut Rng) -> Rules {
    let base = BASES[rng.below(3) as usize];
    let round = ROUNDS[rng.below(4) as usize];
    let clamp = if rng.percent(30) {
        let lo = Fx(rng.below(10_001) as i64 - 5_000);
        Some((lo, Fx(lo.0 + rng.below(20_000) as i64)))
    } else {
        None
    };
    rules(base, round, clamp)
}

#[test]
fn explain_value_equals_stat_over_random_modifier_lists() {
    for i in 0..3_000u128 {
        let mut rng = Rng::from_seed(0x5EED_0000 + i);
        let rules = random_rules(&mut rng);
        let modifiers = random_modifiers(&mut rng);
        let grouped = modifiers.iter().any(|m| m.group.is_some());
        let ctx = ctx(modifiers);
        let fast = rules.stat(S, &ctx);
        let why = rules.explain(S, &ctx);

        assert_eq!(why.stat, S, "case {i}");
        assert_eq!(why.value, fast.0, "case {i}");
        assert_eq!(
            steps_last_result(&why),
            why.value,
            "running result of the last step is the value, case {i}"
        );
        assert_eq!(why.steps[0].phase, Phase::Base, "case {i}");
        assert_steps_are_consistent(&why, i, grouped);
    }
}

fn steps_last_result(why: &Explanation) -> i64 {
    why.steps.last().expect("base step always exists").result
}

/// Phases never go backwards, and each step's result follows from the previous one.
fn assert_steps_are_consistent(why: &Explanation, case: u128, grouped: bool) {
    let mut prev_phase = Phase::Base;
    let mut running = why.steps[0].result;
    for s in &why.steps[1..] {
        assert!(s.phase >= prev_phase, "phase order, case {case}");
        prev_phase = s.phase;
        match s.op {
            // Members of a merged group do not add their operand one by one, so the
            // arithmetic is only checked when no step can come from a group.
            Op::Add if !grouped => assert_eq!(s.result, running + s.operand, "add, case {case}"),
            Op::Add => {}
            Op::Set => assert_eq!(s.result, s.operand, "set, case {case}"),
            Op::Cap => assert_eq!(s.result, running.min(s.operand), "cap, case {case}"),
            Op::Floor => assert_eq!(s.result, running.max(s.operand), "floor, case {case}"),
            Op::Pct | Op::Mul => {}
        }
        running = s.result;
    }
}

#[test]
fn explain_is_independent_of_modifier_order() {
    for i in 0..500u128 {
        let mut rng = Rng::from_seed(0xA11_0000 + i);
        let rules = random_rules(&mut rng);
        let mut modifiers = random_modifiers(&mut rng);
        let forward = rules.explain(S, &ctx(modifiers.clone()));
        modifiers.reverse();
        assert_eq!(rules.explain(S, &ctx(modifiers)), forward, "case {i}");
    }
}

#[test]
fn steps_run_in_application_order_with_running_results() {
    let mut rules = rules(base10, Floor, None);
    rules
        .define_label(ContentId(2), I18nKey("core:test/flat".into()))
        .unwrap();
    rules
        .define_label(ContentId(3), I18nKey("core:test/pct".into()))
        .unwrap();
    rules
        .define_label(ContentId(4), I18nKey("core:test/cap".into()))
        .unwrap();
    // Given out of order on purpose: the phase decides the position, not the list order.
    let ctx = ctx(vec![
        modi(4, Phase::Cap, Op::Cap, Fx::from_int(12)),
        modi(2, Phase::Flat, Op::Add, Fx::from_int(5)),
        modi(3, Phase::Pct, Op::Pct, Fx::from_int(10)),
    ]);

    let why = rules.explain(S, &ctx);

    assert_eq!(why.value, 12_000);
    assert_eq!(why.scale, 3);
    assert!(why.parts.is_empty());
    assert_eq!(
        why.steps,
        vec![
            step(
                Phase::Base,
                SourceRef::Stat,
                "explain.base",
                Op::Set,
                10_000,
                10_000
            ),
            step(
                Phase::Flat,
                from_modifier(2),
                "core:test/flat",
                Op::Add,
                5_000,
                15_000
            ),
            step(
                Phase::Pct,
                from_modifier(3),
                "core:test/pct",
                Op::Pct,
                10_000,
                16_500
            ),
            step(
                Phase::Cap,
                from_modifier(4),
                "core:test/cap",
                Op::Cap,
                12_000,
                12_000
            ),
            step(
                Phase::Round,
                SourceRef::Stat,
                "explain.round",
                Op::Set,
                12_000,
                12_000
            ),
        ]
    );
}

#[test]
fn clamp_is_two_steps_after_rounding() {
    let rules = rules(base10, Floor, Some((Fx::ZERO, Fx::from_int(20))));
    let why = rules.explain(
        S,
        &ctx(vec![modi(2, Phase::Flat, Op::Add, Fx::from_int(50))]),
    );

    assert_eq!(why.value, 20_000);
    let n = why.steps.len();
    assert_eq!(
        &why.steps[n - 3..],
        [
            step(
                Phase::Round,
                SourceRef::Stat,
                "explain.round",
                Op::Set,
                60_000,
                60_000
            ),
            step(
                Phase::Round,
                SourceRef::Stat,
                "explain.clamp.min",
                Op::Floor,
                0,
                60_000
            ),
            step(
                Phase::Round,
                SourceRef::Stat,
                "explain.clamp.max",
                Op::Cap,
                20_000,
                20_000
            ),
        ]
    );
}

#[test]
fn unlabelled_modifier_falls_back_to_a_generic_key_with_its_content_id() {
    let rules = rules(base10, Floor, None);
    let why = rules.explain(
        S,
        &ctx(vec![modi(9, Phase::Flat, Op::Add, Fx::from_int(1))]),
    );

    let flat = &why.steps[1];
    assert_eq!(flat.label, I18nKey("explain.modifier".into()));
    assert_eq!(flat.args, vec![9]);
}

#[test]
fn a_merged_group_lists_every_member_and_moves_the_value_once() {
    let mut rules = rules(base10, Floor, None);
    rules
        .define_label(ContentId(1), I18nKey("core:test/a".into()))
        .unwrap();
    rules
        .define_label(ContentId(2), I18nKey("core:test/b".into()))
        .unwrap();
    let mut a = modi(1, Phase::Flat, Op::Add, Fx::from_int(2));
    a.group = Some(SUM);
    let mut b = modi(2, Phase::Flat, Op::Add, Fx::from_int(3));
    b.group = Some(SUM);

    let why = rules.explain(S, &ctx(vec![b, a]));

    assert_eq!(why.value, 15_000);
    assert_eq!(why.steps.len(), 4, "base, two member steps, round");
    // Each member keeps its own label and operand; the value moves at the last member only.
    assert_eq!(
        why.steps[1],
        step(
            Phase::Flat,
            from_modifier(1),
            "core:test/a",
            Op::Add,
            2_000,
            10_000
        )
    );
    assert_eq!(
        why.steps[2],
        step(
            Phase::Flat,
            from_modifier(2),
            "core:test/b",
            Op::Add,
            3_000,
            15_000
        )
    );
}

#[test]
fn duplicate_labels_are_refused() {
    let mut rules = rules(base10, Floor, None);
    rules
        .define_label(ContentId(1), I18nKey("a".into()))
        .unwrap();
    assert_eq!(
        rules.define_label(ContentId(1), I18nKey("b".into())),
        Err(RulesError::DuplicateLabel(ContentId(1)))
    );
}

#[test]
#[should_panic(expected = "stat is not defined")]
fn explaining_an_undefined_stat_panics() {
    let rules = Rules::new();
    rules.explain(S, &StatCtx::default());
}

#[test]
fn scale_matches_fx_precision() {
    assert_eq!(10_i64.pow(3), Fx::SCALE);
    let why = rules(base0, Floor, None).explain(S, &StatCtx::default());
    assert_eq!(why.scale, 3);
    assert_eq!(why.steps.len(), 2, "base and round, nothing else");
}
