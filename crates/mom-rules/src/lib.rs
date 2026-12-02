//! Rules engine: every number is a stat, evaluated from a base plus ordered modifiers
//! (architecture §5, "Stats: every number is a query").
#![cfg_attr(not(test), no_std)]

extern crate alloc;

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
}

#[derive(Debug, Default)]
pub struct Rules {
    stats: BTreeMap<StatId, StatDef>,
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

    /// Evaluate `id` in `ctx`. Panics on an undefined stat: that is a load-time bug, not a rule.
    pub fn stat(&self, id: StatId, ctx: &StatCtx) -> Fx {
        let def = self.stats.get(&id).expect("stat is not defined");
        // The total order makes the result independent of the order of `ctx.modifiers`.
        let mut mods: Vec<&Modifier> = ctx.modifiers.iter().filter(|m| m.stat == id).collect();
        mods.sort();

        let mut value = (def.base)(ctx, self);
        for phase in Phase::ALL {
            if phase == Phase::Round {
                value = Fx::from_int(value.to_int(def.round));
            }
            for m in mods.iter().filter(|m| m.phase == phase) {
                value = apply(value, m, def.round);
            }
        }
        match def.clamp {
            Some((lo, hi)) => Fx(value.0.clamp(lo.0, hi.0)),
            None => value,
        }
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
