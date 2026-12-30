//! Explanation traces: the same ordered list as `Rules::stat`, with each step recorded
//! (architecture §5, "Explanation traces"). Explain is for tooltips and previews. It is never
//! called during simulation.
//!
//! Numbers are fixed-point raw units (`Fx`, milli-units), so `scale` is 3. Labels are i18n keys;
//! the UI formats numbers from `value / 10^scale` and never does arithmetic itself.

use alloc::string::String;
use alloc::vec::Vec;

use crate::{ContentId, Op, Phase, SourceRank, StatId};

/// Decimal digits of `Fx::SCALE` (1000). `Explanation::value` and every step number use it.
pub const SCALE: u16 = 3;

/// An i18n key, for example `core:test/flat`. Content supplies these; the core never
/// translates them.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, serde::Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "I18nKey.d.ts")
)]
pub struct I18nKey(pub String);

/// Where a step came from. The base value and the rounding and clamp steps belong to the stat.
#[derive(Clone, Debug, PartialEq, Eq, serde::Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "SourceRef.d.ts")
)]
pub enum SourceRef {
    Stat,
    Modifier {
        rank: SourceRank,
        content: ContentId,
        /// Entity that supplied the modifier (a unit, a city), if any.
        #[cfg_attr(feature = "ts", ts(type = "number | null"))]
        entity: Option<u32>,
    },
}

/// One application step. `result` is the running value after the step.
#[derive(Clone, Debug, PartialEq, Eq, serde::Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "ExplainStep.d.ts")
)]
pub struct ExplainStep {
    pub phase: Phase,
    pub source: SourceRef,
    pub label: I18nKey,
    /// Integer arguments for the label, for example a content ID in the fallback key.
    #[cfg_attr(feature = "ts", ts(type = "number[]"))]
    pub args: Vec<i64>,
    pub op: Op,
    /// Raw `Fx` units at `SCALE`, or the percentage for `Pct`.
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub operand: i64,
    /// Running value after this step, raw `Fx` units at `SCALE`.
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub result: i64,
}

/// Why a stat has its value. `parts` is for sub-stats built from components; no stat defines
/// any yet, so it is empty.
#[derive(Clone, Debug, PartialEq, Eq, serde::Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "Explanation.d.ts")
)]
pub struct Explanation {
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub stat: StatId,
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub value: i64,
    pub scale: u16,
    pub steps: Vec<ExplainStep>,
    pub parts: Vec<Explanation>,
}

/// Label used for a modifier whose content has no registered label. Its arg is the content ID.
pub(crate) const UNLABELLED: &str = "explain.modifier";
pub(crate) const BASE: &str = "explain.base";
pub(crate) const ROUND: &str = "explain.round";
pub(crate) const CLAMP_MIN: &str = "explain.clamp.min";
pub(crate) const CLAMP_MAX: &str = "explain.clamp.max";

pub(crate) fn key(s: &str) -> I18nKey {
    I18nKey(String::from(s))
}
