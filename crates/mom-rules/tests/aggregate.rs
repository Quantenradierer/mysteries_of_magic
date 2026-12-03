//! Aggregate stats: a per-entity stat summed over a scope, then the aggregate's own modifiers
//! applied to the total (architecture §5, "Stats: every number is a query"; ADR-0340).

use mom_rules::{
    BaseFn, ContentId, CtxShape, Effect, EffectIndex, Holder, Modifier, Op, Phase, Rules, Scope,
    SourceRank, StatCtx, StatDef, StatId,
};
use mom_std::fixed::{Fx, Rounding::Floor};
use mom_std::ids::WizardId;

/// Per-unit upkeep, evaluated for each unit in the scope.
const UPKEEP: StatId = StatId(1);
/// Empire upkeep: the aggregate of `UPKEEP` over a scope.
const TOTAL: StatId = StatId(2);
const SOURCE: SourceRank = SourceRank(0);
const WORLD: ContentId = ContentId(30);
const OWNER: WizardId = WizardId(1);

fn base1(_: &StatCtx, _: &Rules) -> Fx {
    Fx::from_int(1)
}

fn base5(_: &StatCtx, _: &Rules) -> Fx {
    Fx::from_int(5)
}

fn base0(_: &StatCtx, _: &Rules) -> Fx {
    Fx::ZERO
}

fn rules_with(total_base: BaseFn, unit_clamp: Option<(Fx, Fx)>) -> Rules {
    let mut rules = Rules::new();
    rules
        .define_stat(StatDef {
            id: UPKEEP,
            ctx: CtxShape::Unit,
            base: base1,
            round: Floor,
            clamp: unit_clamp,
        })
        .unwrap();
    rules
        .define_stat(StatDef {
            id: TOTAL,
            ctx: CtxShape::Wizard,
            base: total_base,
            round: Floor,
            clamp: None,
        })
        .unwrap();
    rules
}

fn rules() -> Rules {
    rules_with(base0, None)
}

fn modi(stat: StatId, phase: Phase, op: Op, operand: Fx) -> Modifier {
    Modifier {
        phase,
        priority: 0,
        source: SOURCE,
        content: ContentId(0),
        entity: None,
        stat,
        op,
        operand,
        round: None,
        group: None,
    }
}

fn ctx(modifiers: Vec<Modifier>) -> StatCtx {
    StatCtx {
        unit: None,
        wizard: Some(OWNER),
        modifiers,
    }
}

fn units(n: usize) -> Vec<StatCtx> {
    vec![StatCtx::default(); n]
}

#[test]
fn per_unit_upkeep_is_summed_then_pct_then_floor_applies_to_the_total() {
    let rules = rules();
    // Three units of upkeep 1 sum to 3. Pct +50 on the total gives 4.5, which floors to 4.
    // Pct on each unit first would give 1.5 floored to 1 per unit, a total of 3.
    let total = ctx(vec![
        modi(TOTAL, Phase::Pct, Op::Pct, Fx::from_int(50)),
        modi(TOTAL, Phase::Cap, Op::Floor, Fx::ZERO),
    ]);
    assert_eq!(
        rules.aggregate(TOTAL, UPKEEP, &units(3), &total),
        Fx::from_int(4)
    );
}

#[test]
fn floor_zero_applies_after_the_total_is_reduced() {
    let rules = rules();
    // Three units sum to 3; Pct -200 takes it to -3, and the floor 0 lifts it back to 0.
    let total = ctx(vec![
        modi(TOTAL, Phase::Pct, Op::Pct, Fx::from_int(-200)),
        modi(TOTAL, Phase::Cap, Op::Floor, Fx::ZERO),
    ]);
    assert_eq!(rules.aggregate(TOTAL, UPKEEP, &units(3), &total), Fx::ZERO);
}

#[test]
fn each_unit_goes_through_the_stat_path_so_its_clamp_applies() {
    // Upkeep is clamped to [0, 2] per unit, so a unit carrying +5 contributes 2, not 6.
    let rules = rules_with(base0, Some((Fx::ZERO, Fx::from_int(2))));
    let mut scope = units(2);
    scope[0].modifiers = vec![modi(UPKEEP, Phase::Flat, Op::Add, Fx::from_int(5))];
    assert_eq!(
        rules.aggregate(TOTAL, UPKEEP, &scope, &ctx(vec![])),
        Fx::from_int(3)
    );
}

#[test]
fn empty_scope_equals_the_aggregates_own_base_with_its_modifiers() {
    let rules = rules_with(base5, None);
    // Base 5, flat +2, then pct +10: (5 + 2) * 1.1 = 7.7, which floors to 7.
    let total = ctx(vec![
        modi(TOTAL, Phase::Flat, Op::Add, Fx::from_int(2)),
        modi(TOTAL, Phase::Pct, Op::Pct, Fx::from_int(10)),
    ]);
    let empty = rules.aggregate(TOTAL, UPKEEP, &[], &total);
    assert_eq!(empty, Fx::from_int(7));
    assert_eq!(empty, rules.stat(TOTAL, &total));
}

#[test]
fn the_aggregate_base_is_added_to_the_summed_scope() {
    let rules = rules_with(base5, None);
    // Base 5 plus three units of 1 is 8, with nothing else applied.
    assert_eq!(
        rules.aggregate(TOTAL, UPKEEP, &units(3), &ctx(vec![])),
        Fx::from_int(8)
    );
}

#[test]
fn aggregate_modifiers_come_from_the_index_for_the_subject() {
    // A world effect on the aggregate, collected by the index for a wizard subject, reaches the
    // total the same way a rule's own context does (ADR-0301).
    let rules = rules();
    let mut index = EffectIndex::new();
    index
        .insert(
            Holder::World,
            1,
            SOURCE,
            Effect::Modifier {
                key: WORLD,
                stat: TOTAL,
                scope: Scope::World,
                when: None,
                phase: Phase::Flat,
                priority: 0,
                op: Op::Add,
                operand: Fx::from_int(-1),
                group: None,
                round: None,
            },
        )
        .unwrap();
    let modifiers = index.modifiers(TOTAL, Holder::Wizard(OWNER), &[]).unwrap();
    let subject = StatCtx {
        unit: None,
        wizard: Some(OWNER),
        modifiers,
    };
    // Three units sum to 3, then the world effect takes one off: 2.
    assert_eq!(
        rules.aggregate(TOTAL, UPKEEP, &units(3), &subject),
        Fx::from_int(2)
    );
}
