//! Rules engine: every number is a stat, evaluated from a base plus ordered modifiers
//! (architecture §5, "Stats: every number is a query").
#![cfg_attr(not(test), no_std)]

extern crate alloc;

pub mod expr;

use alloc::collections::BTreeMap;
use alloc::vec::Vec;

use mom_std::fixed::{mul_div, Fx, Rounding};
use mom_std::ids::{UnitId, WizardId};

/// Stat IDs, content IDs and source ranks are numbers assigned at load time. Stored IDs are
/// never reused.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct StatId(pub u32);

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct ContentId(pub u32);

/// 0 is the base ruleset; mods take the next ranks in load order.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct SourceRank(pub u32);

/// A modifier group. Defined once with `Rules::define_group`; members decide how they combine.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct GroupId(pub u32);

/// How the members of a group with the same phase and op combine (ADR-0190).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Aggregate {
    /// `Add` and `Pct` operands are added and applied once. `Mul` members each apply in order.
    Sum,
    /// `Add`, `Pct` and `Mul` keep the largest operand and apply it once.
    Max,
}

/// Modifier phases, in application order.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum Phase {
    Base,
    Level,
    Flat,
    Pct,
    Mult,
    Cap,
    Set,
    /// The stat's own rounding happens when this phase begins; modifiers here apply after it.
    Round,
}

impl Phase {
    pub const ALL: [Phase; 8] = [
        Phase::Base,
        Phase::Level,
        Phase::Flat,
        Phase::Pct,
        Phase::Mult,
        Phase::Cap,
        Phase::Set,
        Phase::Round,
    ];
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum Op {
    Add,
    /// The operand is a percentage: `Fx::from_int(10)` is 10%.
    Pct,
    Mul,
    Cap,
    Floor,
    Set,
}

/// Which context a stat reads. Declared only; the expression language (T-014) enforces it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CtxShape {
    Global,
    Unit,
    Wizard,
}

/// One modifier from a provider. Field order is the total order: phase, priority, source rank,
/// content ID, entity ID, then the rest. `Ord` on `Modifier` is therefore the application order.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct Modifier {
    pub phase: Phase,
    pub priority: i16,
    pub source: SourceRank,
    pub content: ContentId,
    pub entity: Option<u32>,
    pub stat: StatId,
    pub op: Op,
    pub operand: Fx,
    /// Rounding for `Pct` and `Mul` intermediates. `None` uses the stat's own rounding.
    pub round: Option<Rounding>,
    /// Aggregation group (T-013a). Last in the field order, so ungrouped modifiers sort as before.
    pub group: Option<GroupId>,
}

/// The context a stat is evaluated in. Modifiers are a plain list until providers arrive (T-016).
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct StatCtx {
    pub unit: Option<UnitId>,
    pub wizard: Option<WizardId>,
    pub modifiers: Vec<Modifier>,
}

/// Start value of a stat, read from content or a rule table.
pub type BaseFn = fn(&StatCtx, &Rules) -> Fx;

#[derive(Clone, Copy, Debug)]
pub struct StatDef {
    pub id: StatId,
    pub ctx: CtxShape,
    pub base: BaseFn,
    /// The stat's rounding point, applied in the `round` phase.
    pub round: Rounding,
    /// Applied last, after rounding.
    pub clamp: Option<(Fx, Fx)>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RulesError {
    DuplicateStat(StatId),
    InvertedClamp(StatId),
    DuplicateGroup(GroupId),
}

#[derive(Debug, Default)]
pub struct Rules {
    stats: BTreeMap<StatId, StatDef>,
    groups: BTreeMap<GroupId, Aggregate>,
}

impl Rules {
    pub fn new() -> Rules {
        Rules::default()
    }

    pub fn define_stat(&mut self, def: StatDef) -> Result<(), RulesError> {
        if let Some((lo, hi)) = def.clamp {
            if lo > hi {
                return Err(RulesError::InvertedClamp(def.id));
            }
        }
        if self.stats.contains_key(&def.id) {
            return Err(RulesError::DuplicateStat(def.id));
        }
        self.stats.insert(def.id, def);
        Ok(())
    }

    pub fn define_group(&mut self, id: GroupId, aggregate: Aggregate) -> Result<(), RulesError> {
        if self.groups.contains_key(&id) {
            return Err(RulesError::DuplicateGroup(id));
        }
        self.groups.insert(id, aggregate);
        Ok(())
    }

    /// Evaluate `id` in `ctx`. Panics on an undefined stat: that is a load-time bug, not a rule.
    pub fn stat(&self, id: StatId, ctx: &StatCtx) -> Fx {
        let def = self.stats.get(&id).expect("stat is not defined");
        // The total order makes the result independent of the order of `ctx.modifiers`.
        let mut mods: Vec<&Modifier> = ctx.modifiers.iter().filter(|m| m.stat == id).collect();
        mods.sort();
        let steps = self.merge_groups(&mods);

        let mut value = (def.base)(ctx, self);
        for phase in Phase::ALL {
            if phase == Phase::Round {
                value = Fx::from_int(value.to_int(def.round));
            }
            for m in steps.iter().filter(|m| m.phase == phase) {
                value = apply(value, m, def.round);
            }
        }
        match def.clamp {
            Some((lo, hi)) => Fx(value.0.clamp(lo.0, hi.0)),
            None => value,
        }
    }
}

impl Rules {
    /// Application steps for sorted modifiers. Members of one group with the same phase and op
    /// merge into one step at the position of the first member (ADR-0190). The merged step keeps
    /// the first member's `round`. Everything else passes through unchanged.
    fn merge_groups(&self, sorted: &[&Modifier]) -> Vec<Modifier> {
        let mut steps = Vec::with_capacity(sorted.len());
        let mut used = alloc::vec![false; sorted.len()];
        for i in 0..sorted.len() {
            if used[i] {
                continue;
            }
            used[i] = true;
            let first = *sorted[i];
            let Some(agg) = self.merge_rule(&first) else {
                steps.push(first);
                continue;
            };
            let mut merged = first;
            for j in i + 1..sorted.len() {
                let m = sorted[j];
                if !used[j] && m.group == first.group && m.phase == first.phase && m.op == first.op
                {
                    used[j] = true;
                    merged.operand = match agg {
                        Aggregate::Sum => merged.operand + m.operand,
                        Aggregate::Max => merged.operand.max(m.operand),
                    };
                }
            }
            steps.push(merged);
        }
        steps
    }

    /// The aggregation that merges `m` with its group members, or `None` if `m` never merges.
    /// Panics on a group that was never defined: that is a load-time bug.
    fn merge_rule(&self, m: &Modifier) -> Option<Aggregate> {
        let group = m.group?;
        let agg = *self.groups.get(&group).expect("group is not defined");
        let merges = matches!(
            (agg, m.op),
            (Aggregate::Sum, Op::Add | Op::Pct) | (Aggregate::Max, Op::Add | Op::Pct | Op::Mul)
        );
        merges.then_some(agg)
    }
}

fn apply(value: Fx, m: &Modifier, stat_round: Rounding) -> Fx {
    let round = m.round.unwrap_or(stat_round);
    match m.op {
        Op::Add => value + m.operand,
        // Percent of the value, in milli-units: an operand of 1000 is 1%, so divide by 100 * 1000.
        Op::Pct => value + Fx(mul_div(value.0, m.operand.0, 100_000, round)),
        Op::Mul => value.mul_round(m.operand, round),
        Op::Cap => value.min(m.operand),
        Op::Floor => value.max(m.operand),
        Op::Set => m.operand,
    }
}
