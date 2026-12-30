//! Rules engine: every number is a stat, evaluated from a base plus ordered modifiers
//! (architecture §5, "Stats: every number is a query").
// The `ts` feature (export-only, never shipped to WASM) needs std for ts-rs's generated code.
#![cfg_attr(all(not(test), not(feature = "ts")), no_std)]

extern crate alloc;

mod effect;
mod explain;
pub mod expr;
mod hook;
mod index;
mod memo;

pub use effect::{Action, Effect, Holder, Scope, TagId};
pub use explain::{ExplainStep, Explanation, I18nKey, SourceRef};
pub use hook::{ActionSink, Applied, RaiseError};
pub use index::{EffectIndex, ProviderError};
pub use memo::{Deps, StatMemo};

use alloc::collections::BTreeMap;
use alloc::string::String;
use alloc::vec::Vec;

use explain::{key, BASE, CLAMP_MAX, CLAMP_MIN, ROUND, UNLABELLED};
use expr::Expr;
use mysteries_std::fixed::{mul_div, Fx, Rounding};
use mysteries_std::ids::{UnitId, WizardId};

/// Stat IDs, content IDs and source ranks are numbers assigned at load time. Stored IDs are
/// never reused.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, serde::Serialize)]
pub struct StatId(pub u32);

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, serde::Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct ContentId(pub u32);

/// 0 is the base ruleset; mods take the next ranks in load order.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, serde::Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct SourceRank(pub u32);

/// A named moment that triggers run at (architecture §5, "Hooks"). Names are registered once with
/// `Rules::define_hook`; IDs are numbers assigned in that order.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct HookId(pub u32);

/// A modifier group. Defined once with `Rules::define_group`; members decide how they combine.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct GroupId(pub u32);

/// How the members of a group with the same phase and op combine.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Aggregate {
    /// `Add` and `Pct` operands are added and applied once. `Mul` members each apply in order.
    Sum,
    /// `Add`, `Pct` and `Mul` keep the largest operand and apply it once.
    Max,
}

/// Modifier phases, in application order.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, serde::Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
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

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, serde::Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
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

/// The context a stat is evaluated in. `modifiers` come from `EffectIndex::modifiers` (T-016), or a
/// plain list in tests.
#[derive(Clone, Debug, Default, PartialEq, Eq, PartialOrd, Ord)]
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
    DuplicateLabel(ContentId),
}

#[derive(Debug, Default)]
pub struct Rules {
    stats: BTreeMap<StatId, StatDef>,
    groups: BTreeMap<GroupId, Aggregate>,
    /// Explain labels per content ID. Unlabelled content falls back to a generic key.
    labels: BTreeMap<ContentId, I18nKey>,
    hooks: BTreeMap<String, HookId>,
    /// Compiled content expressions, keyed by content ID and field (T-019a, design).
    exprs: BTreeMap<String, Expr>,
}

/// Equal when the data is equal. Stat base functions are code and are not compared: comparing
/// function pointers is not meaningful. Stats compare by ID, context shape, rounding and clamp.
impl PartialEq for Rules {
    fn eq(&self, other: &Rules) -> bool {
        self.stats.len() == other.stats.len()
            && self
                .stats
                .iter()
                .zip(&other.stats)
                .all(|((ka, a), (kb, b))| {
                    ka == kb && a.ctx == b.ctx && a.round == b.round && a.clamp == b.clamp
                })
            && self.groups == other.groups
            && self.labels == other.labels
            && self.hooks == other.hooks
            && self.exprs == other.exprs
    }
}

impl Rules {
    pub fn new() -> Rules {
        Rules::default()
    }

    /// Whether `id` is a defined stat. `stat` and `explain` panic on an undefined stat, so
    /// callers that take IDs from outside check this first.
    pub fn has_stat(&self, id: StatId) -> bool {
        self.stats.contains_key(&id)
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
        self.run(id, ctx, None)
    }

    /// Evaluate `id` in `ctx` like [`Rules::stat`], recording each step (architecture §5). The
    /// value is always `stat`'s value. Never call this during simulation.
    pub fn explain(&self, id: StatId, ctx: &StatCtx) -> Explanation {
        let mut steps = Vec::new();
        let value = self.run(id, ctx, Some(&mut steps));
        Explanation {
            stat: id,
            value: value.0,
            scale: explain::SCALE,
            steps,
            parts: Vec::new(),
        }
    }

    /// Register a hook name. Returns `None` if the name is already registered.
    pub fn define_hook(&mut self, name: &str) -> Option<HookId> {
        if self.hooks.contains_key(name) {
            return None;
        }
        let id = HookId(self.hooks.len() as u32);
        self.hooks.insert(name.into(), id);
        Some(id)
    }

    /// The ID of a registered hook name.
    pub fn hook(&self, name: &str) -> Option<HookId> {
        self.hooks.get(name).copied()
    }

    /// Register the i18n key for a content ID's modifiers. Each content ID has at most one key.
    pub fn define_label(&mut self, content: ContentId, label: I18nKey) -> Result<(), RulesError> {
        if self.labels.contains_key(&content) {
            return Err(RulesError::DuplicateLabel(content));
        }
        self.labels.insert(content, label);
        Ok(())
    }

    /// Store a compiled content expression under `key` (by convention `<content ID>#<field>`).
    /// Returns `false` if the key is already taken.
    pub fn define_expr(&mut self, key: &str, expr: Expr) -> bool {
        if self.exprs.contains_key(key) {
            return false;
        }
        self.exprs.insert(key.into(), expr);
        true
    }

    /// The compiled expression stored under `key`.
    pub fn expr(&self, key: &str) -> Option<&Expr> {
        self.exprs.get(key)
    }

    /// Evaluate an aggregate stat `id` over `entities`. Each entity's `of` stat is
    /// evaluated through [`Rules::stat`], the results are summed into the base, and then `id`'s
    /// own base and modifiers from `ctx` apply to the total. An empty scope gives `id`'s base with
    /// its modifiers. Undefined stats panic, as in [`Rules::stat`].
    pub fn aggregate(&self, id: StatId, of: StatId, entities: &[StatCtx], ctx: &StatCtx) -> Fx {
        let def = self.stats.get(&id).expect("stat is not defined");
        let sum = entities
            .iter()
            .fold(Fx::ZERO, |acc, entity| acc + self.stat(of, entity));
        let base = (def.base)(ctx, self) + sum;
        self.evaluate(def, id, ctx, base, None)
    }

    /// The one evaluation loop behind `stat` and `explain`, so the two cannot drift apart.
    fn run(&self, id: StatId, ctx: &StatCtx, trace: Option<&mut Vec<ExplainStep>>) -> Fx {
        let def = self.stats.get(&id).expect("stat is not defined");
        let base = (def.base)(ctx, self);
        self.evaluate(def, id, ctx, base, trace)
    }

    /// Applies the modifiers for `id` in `ctx` to `base`, phase by phase, then the clamp.
    fn evaluate(
        &self,
        def: &StatDef,
        id: StatId,
        ctx: &StatCtx,
        base: Fx,
        mut trace: Option<&mut Vec<ExplainStep>>,
    ) -> Fx {
        // The total order makes the result independent of the order of `ctx.modifiers`.
        let mut mods: Vec<&Modifier> = ctx.modifiers.iter().filter(|m| m.stat == id).collect();
        mods.sort();
        let steps = self.merge_groups(&mods, trace.is_some());

        let mut value = base;
        note(&mut trace, || ExplainStep {
            phase: Phase::Base,
            source: SourceRef::Stat,
            label: key(BASE),
            args: Vec::new(),
            op: Op::Set,
            operand: value.0,
            result: value.0,
        });
        for phase in Phase::ALL {
            if phase == Phase::Round {
                value = Fx::from_int(value.to_int(def.round));
                note(&mut trace, || {
                    stat_step(Phase::Round, ROUND, Op::Set, value, value)
                });
            }
            for (m, members) in steps.iter().filter(|(m, _)| m.phase == phase) {
                let before = value;
                value = apply(value, m, def.round);
                if let Some(out) = trace.as_mut() {
                    if members.is_empty() {
                        out.push(self.modifier_step(m, value));
                    }
                    // One step per member of a merged group. The group applies once, so
                    // only its last member moves the running value; the others show it unchanged.
                    for (k, member) in members.iter().enumerate() {
                        let result = if k + 1 == members.len() {
                            value
                        } else {
                            before
                        };
                        out.push(self.modifier_step(member, result));
                    }
                }
            }
        }
        match def.clamp {
            Some((lo, hi)) => {
                // Two steps, floor then cap. With lo <= hi (checked by `define_stat`) this is
                // exactly `clamp`.
                value = value.max(lo);
                note(&mut trace, || {
                    stat_step(Phase::Round, CLAMP_MIN, Op::Floor, lo, value)
                });
                value = value.min(hi);
                note(&mut trace, || {
                    stat_step(Phase::Round, CLAMP_MAX, Op::Cap, hi, value)
                });
                value
            }
            None => value,
        }
    }
}

/// A step that belongs to the stat itself (rounding, clamp). `operand` is the bound or value it
/// applied, and `result` the value after it.
fn stat_step(phase: Phase, label: &str, op: Op, operand: Fx, result: Fx) -> ExplainStep {
    ExplainStep {
        phase,
        source: SourceRef::Stat,
        label: key(label),
        args: Vec::new(),
        op,
        operand: operand.0,
        result: result.0,
    }
}

/// Records a step only when a trace is wanted, so the fast path does no extra work.
fn note(trace: &mut Option<&mut Vec<ExplainStep>>, step: impl FnOnce() -> ExplainStep) {
    if let Some(steps) = trace {
        steps.push(step());
    }
}

impl Rules {
    /// The explain step for a (possibly merged) modifier. `result` is the running value after it.
    fn modifier_step(&self, m: &Modifier, result: Fx) -> ExplainStep {
        let (label, args) = match self.labels.get(&m.content) {
            Some(label) => (label.clone(), Vec::new()),
            None => (key(UNLABELLED), alloc::vec![i64::from(m.content.0)]),
        };
        ExplainStep {
            phase: m.phase,
            source: SourceRef::Modifier {
                rank: m.source,
                content: m.content,
                entity: m.entity,
            },
            label,
            args,
            op: m.op,
            operand: m.operand.0,
            result: result.0,
        }
    }
}

impl Rules {
    /// Application steps for sorted modifiers, each with the members it merged. Members
    /// of one group with the same phase and op merge into one step at the position of the first
    /// member. The merged step keeps the first member's `round`. Everything else passes through
    /// unchanged with no members. `keep_members` is set only when a trace is wanted, so the fast
    /// path does not collect them.
    fn merge_groups<'a>(
        &self,
        sorted: &[&'a Modifier],
        keep_members: bool,
    ) -> Vec<(Modifier, Vec<&'a Modifier>)> {
        let mut steps = Vec::with_capacity(sorted.len());
        let mut used = alloc::vec![false; sorted.len()];
        for i in 0..sorted.len() {
            if used[i] {
                continue;
            }
            used[i] = true;
            let first = *sorted[i];
            let Some(agg) = self.merge_rule(&first) else {
                steps.push((first, Vec::new()));
                continue;
            };
            let mut merged = first;
            let mut members: Vec<&'a Modifier> = Vec::new();
            if keep_members {
                members.push(sorted[i]);
            }
            for j in i + 1..sorted.len() {
                let m = sorted[j];
                if !used[j] && m.group == first.group && m.phase == first.phase && m.op == first.op
                {
                    used[j] = true;
                    merged.operand = match agg {
                        Aggregate::Sum => merged.operand + m.operand,
                        Aggregate::Max => merged.operand.max(m.operand),
                    };
                    if keep_members {
                        members.push(m);
                    }
                }
            }
            steps.push((merged, members));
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
