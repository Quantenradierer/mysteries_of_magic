//! AI hostility levels (T-097a; AI-07, AI-05; design). Each AI wizard keeps a hostility level
//! toward every wizard it is in contact with and re-evaluates them on a data interval (standard
//! `hostility evaluation`):
//! - a wizard it is at war with is Warlike, and a personality-keyed chance raises it to Jihad;
//! - a pact or alliance sets None, unless the other wizard is casting the Spell of Dominion;
//! - otherwise the chance `p` is (-DP / 2 + base) for DP below 0 or ((100 - DP) / 4) for DP of 0 or
//!   more, plus the personality's war term, plus the hidden relation (standard adds it, a core option
//!   kept as is), plus a bonus against a Spell of Dominion caster. Three tries of "a die from 1 to
//!   100 is below p" climb None to Annoyed, then to Warlike.
//!
//! Levels are stored in `Meta::accumulators` (`dip.hostility.{ai}.{other}`, missing = None) and
//! each AI's countdown in `dip.hostilityCountdown.{ai}`, so no state row grows. Every number comes
//! from `dip.hostility.*` in the caller's `ruleConstants`.

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::format;
use alloc::string::{String, ToString};

use mysteries_core::diplomacy;
use mysteries_core::state::{GameState, MetaWriter};
use mysteries_core::Tx;
use mysteries_std::ids::WizardId;

pub use mysteries_core::diplomacy::{
    HOSTILITY_ANNOYED, HOSTILITY_JIHAD, HOSTILITY_NONE, HOSTILITY_WARLIKE,
};

/// Key prefix of the hostility constants.
pub const HOSTILITY_PREFIX: &str = "dip.hostility.";
const PERSONALITY_PREFIX: &str = "dip.hostility.personality.";
const SUBTRACT_PREFIX: &str = "dip.hostility.subtractOnHidden.";
const JIHAD_PREFIX: &str = "dip.hostility.jihad.";
/// `Meta::accumulators` key prefix of an AI's countdown to its next re-evaluation.
pub const COUNTDOWN_PREFIX: &str = "dip.hostilityCountdown.";

/// The hostility numbers (`dip.hostility.*`).
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct HostilityRules {
    /// No evaluation before this turn (standard 100).
    pub start_turn: i64,
    /// The next evaluation comes `interval_base + 1d interval_die` turns later (15 + 1d10).
    pub interval_base: i64,
    pub interval_die: u32,
    /// DP below 0: the chance is `-DP / neg_divisor + neg_base` (2 and 50).
    pub neg_base: i64,
    pub neg_divisor: i64,
    /// DP of 0 or more: the chance is `(100 - DP) / pos_divisor` (4).
    pub pos_divisor: i64,
    /// Added to the chance against a wizard casting the Spell of Dominion (50).
    pub mastery_bonus: i64,
    /// The personality's term by personality ID (standard `standard rule`); absent: 0.
    pub personality: BTreeMap<String, i64>,
    /// Personalities that subtract their term while their hidden relation is below 0 (Lawful).
    pub subtract_on_hidden: BTreeSet<String>,
    /// The percent chance at war of Jihad instead of Warlike, by personality ID; absent: 0.
    pub jihad: BTreeMap<String, i64>,
}

impl HostilityRules {
    /// Reads the group from `ruleConstants`; `None` when no `dip.hostility.` key is present.
    pub fn from_values(
        values: &BTreeMap<String, i64>,
    ) -> Result<Option<HostilityRules>, &'static str> {
        if !values.keys().any(|k| k.starts_with(HOSTILITY_PREFIX)) {
            return Ok(None);
        }
        let get = |key: &'static str| values.get(key).copied().ok_or(key);
        let die = get("dip.hostility.intervalDie")?;
        let by_prefix = |prefix: &str| -> BTreeMap<String, i64> {
            values
                .iter()
                .filter_map(|(k, v)| k.strip_prefix(prefix).map(|p| (p.to_string(), *v)))
                .collect()
        };
        let neg_divisor = get("dip.hostility.negDivisor")?;
        let pos_divisor = get("dip.hostility.posDivisor")?;
        if neg_divisor <= 0 {
            return Err("dip.hostility.negDivisor");
        }
        if pos_divisor <= 0 {
            return Err("dip.hostility.posDivisor");
        }
        Ok(Some(HostilityRules {
            start_turn: get("dip.hostility.startTurn")?,
            interval_base: get("dip.hostility.intervalBase")?,
            interval_die: u32::try_from(die)
                .ok()
                .filter(|d| *d > 0)
                .ok_or("dip.hostility.intervalDie")?,
            neg_base: get("dip.hostility.negBase")?,
            neg_divisor,
            pos_divisor,
            mastery_bonus: get("dip.hostility.masteryBonus")?,
            personality: by_prefix(PERSONALITY_PREFIX),
            subtract_on_hidden: by_prefix(SUBTRACT_PREFIX)
                .into_iter()
                .filter(|(_, v)| *v != 0)
                .map(|(k, _)| k)
                .collect(),
            jihad: by_prefix(JIHAD_PREFIX),
        }))
    }
}

/// What one evaluation reads about an AI and one other wizard.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct HostilityCase<'a> {
    pub personality: Option<&'a str>,
    pub at_war: bool,
    /// A pact or alliance is in force.
    pub treaty: bool,
    /// The other wizard is casting the Spell of Dominion.
    pub mastery_caster: bool,
    /// The AI's DP toward the other wizard (standard `core rule`).
    pub dp: i64,
    /// The AI's hidden relation toward the other wizard.
    pub hidden: i64,
}

/// The percent the climb rolls test against.
pub fn climb_percent(rules: &HostilityRules, case: &HostilityCase) -> i64 {
    let mut pct = if case.dp < 0 {
        case.dp.saturating_neg() / rules.neg_divisor + rules.neg_base
    } else {
        (100 - case.dp) / rules.pos_divisor
    };
    let term = case
        .personality
        .and_then(|p| rules.personality.get(p).copied())
        .unwrap_or(0);
    let flips = case
        .personality
        .is_some_and(|p| rules.subtract_on_hidden.contains(p))
        && case.hidden < 0;
    pct += if flips { -term } else { term };
    pct += case.hidden;
    if case.mastery_caster {
        pct += rules.mastery_bonus;
    }
    pct
}

/// One evaluation toward one wizard (standard `hostility evaluation`). `draw(sides)` is a die from 1
/// to `sides`. Returns `HOSTILITY_*`.
pub fn evaluate(
    rules: &HostilityRules,
    case: &HostilityCase,
    draw: &mut dyn FnMut(u32) -> u32,
) -> u8 {
    if case.at_war {
        let chance = case
            .personality
            .and_then(|p| rules.jihad.get(p).copied())
            .unwrap_or(0);
        return if chance > 0 && i64::from(draw(100)) <= chance {
            HOSTILITY_JIHAD
        } else {
            HOSTILITY_WARLIKE
        };
    }
    if case.treaty && !case.mastery_caster {
        return HOSTILITY_NONE;
    }
    let pct = climb_percent(rules, case);
    let mut tries = |n: u32| (0..n).all(|_| i64::from(draw(100)) < pct);
    if !tries(1) {
        HOSTILITY_NONE
    } else if tries(2) {
        HOSTILITY_WARLIKE
    } else {
        HOSTILITY_ANNOYED
    }
}

/// The AI `me`'s evaluation: counts its countdown down and, when it runs out, sets the level
/// toward each wizard it keeps a relation with. Dice come from the AI's `diplomacy` stream.
pub fn reevaluate(tx: &mut Tx, me: WizardId, rules: &HostilityRules) {
    if i64::from(tx.state().meta().turn) < rules.start_turn {
        return;
    }
    let countdown_key = format!("{COUNTDOWN_PREFIX}{}", me.0);
    let left = tx
        .state()
        .meta()
        .accumulators
        .get(&countdown_key)
        .copied()
        .unwrap_or(0)
        - 1;
    if left > 0 {
        set(tx, countdown_key, left);
        return;
    }
    let wait = rules.interval_base
        + i64::from(tx.draw_die(
            diplomacy::DIPLOMACY_STREAM,
            u64::from(me.0),
            rules.interval_die,
        ));
    set(tx, countdown_key, wait);
    let partners: alloc::vec::Vec<WizardId> = match tx.state().wizards.get(&me) {
        Some(row) => row.relations.keys().copied().collect(),
        None => return,
    };
    for other in partners {
        let s = tx.state();
        let status = diplomacy::status(s, me, other);
        let personality = s.wizards.get(&me).and_then(|w| w.personality.clone());
        let dp = s
            .wizards
            .get(&me)
            .and_then(|w| w.relations.get(&other))
            .map_or(0, |r| r.dp);
        let case = HostilityCase {
            personality: personality.as_deref(),
            at_war: status == diplomacy::TREATY_WAR,
            treaty: status == diplomacy::TREATY_PACT
                || status == diplomacy::TREATY_ALLIANCE
                || diplomacy::peace_turns(s, me, other) > 0,
            mastery_caster: s
                .wizards
                .get(&other)
                .is_some_and(|w| w.casting.as_deref() == Some(crate::research::ULTIMATE_SPELL)),
            dp,
            hidden: diplomacy::hidden_relation(s, me, other),
        };
        let level = evaluate(rules, &case, &mut |sides| {
            tx.draw_die(diplomacy::DIPLOMACY_STREAM, u64::from(me.0), sides)
        });
        set(tx, diplomacy::hostility_key(me, other), i64::from(level));
    }
}

/// Writes one accumulator, removing it when the value is zero (missing reads as zero).
fn set(tx: &mut Tx, key: String, value: i64) {
    let mut acc = tx.state().meta().accumulators.clone();
    let changed = if value == 0 {
        acc.remove(&key).is_some()
    } else {
        acc.insert(key, value) != Some(value)
    };
    if changed {
        MetaWriter::new(tx, ()).set_accumulators(acc);
    }
}

/// The level `me` holds toward `other` (None when never evaluated).
pub fn level(s: &GameState, me: WizardId, other: WizardId) -> u8 {
    diplomacy::hostility(s, me, other)
}
