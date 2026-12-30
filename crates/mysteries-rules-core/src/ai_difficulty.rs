//! Difficulty advantages of AI wizards' cities (T-097b; AI-03, AI-09, WLD-31; design). A
//! difficulty record's `aiCity` block holds the percentages an AI wizard's cities take: population
//! growth, production, gold, mana, food, research, building upkeep and unit gold upkeep. They apply
//! to cities and wizards with the AI rule profile, never to the human's or to neutral cities. The
//! game's difficulty is the game option `core:option/difficulty` (absent means index 0).
//!
//! Each percentage is a term in the stat it scales, so the explain trace names it
//! (`AI_DIFFICULTY`). Percentages are whole numbers; 100 adds no term.

use alloc::vec::Vec;

use mysteries_core::options::OptionValue;
use mysteries_core::state::RuleProfile;
use mysteries_core::GameState;
use mysteries_rules::{ContentId, Modifier, Op, Phase, SourceRank, StatId};
use mysteries_std::fixed::Fx;
use mysteries_std::ids::WizardId;

use crate::outpost::DIFFICULTY_OPTION;

/// The content source of the AI difficulty terms in explain traces.
pub const AI_DIFFICULTY: ContentId = ContentId(50);

/// The percentages an AI wizard's cities take at one difficulty (100 = unchanged).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct AiCityPcts {
    pub pop_growth: i64,
    pub production: i64,
    pub gold: i64,
    pub mana: i64,
    pub food: i64,
    pub research: i64,
    pub building_upkeep: i64,
    pub unit_gold_upkeep: i64,
}

impl Default for AiCityPcts {
    fn default() -> Self {
        AiCityPcts {
            pop_growth: 100,
            production: 100,
            gold: 100,
            mana: 100,
            food: 100,
            research: 100,
            building_upkeep: 100,
            unit_gold_upkeep: 100,
        }
    }
}

/// The game's difficulty index: the game option, 0 when absent.
pub fn difficulty_index(state: &GameState) -> usize {
    match state.meta().game_options.get(DIFFICULTY_OPTION) {
        Some(OptionValue::Int(i)) => usize::try_from(*i).unwrap_or(0),
        _ => 0,
    }
}

/// The percentages `owner`'s cities take: the table row of the game's difficulty for an AI wizard,
/// all 100 for the human, for an unknown wizard and for no owner (neutral cities).
pub fn pcts_for(state: &GameState, table: &[AiCityPcts], owner: Option<WizardId>) -> AiCityPcts {
    let ai_profile = owner
        .and_then(|w| state.wizards.get(&w))
        .is_some_and(|w| w.rule_profile == RuleProfile::Ai);
    if !ai_profile {
        return AiCityPcts::default();
    }
    table
        .get(difficulty_index(state))
        .copied()
        .unwrap_or_default()
}

/// A percent term on `stat`: `pct` percent of the flat total, as `pct - 100` added in the Pct phase.
pub fn pct_term(stat: StatId, pct: i64) -> Modifier {
    Modifier {
        phase: Phase::Pct,
        priority: 0,
        source: SourceRank(0),
        content: AI_DIFFICULTY,
        entity: None,
        stat,
        op: Op::Pct,
        operand: Fx::from_int(pct - 100),
        round: None,
        group: None,
    }
}

/// `value` scaled by `pct` percent, truncated toward zero (standard scales stored whole numbers).
pub fn scale(value: i64, pct: i64) -> i64 {
    value.saturating_mul(pct) / 100
}

/// A city's value scaled by `pct` (AI-09). Used for the values that are summed per city: the
/// food made, building upkeep and building research.
pub fn scale_city(_state: &GameState, value: i64, pct: i64) -> i64 {
    scale(value, pct)
}

/// The list of terms `pcts` adds to a stat: none at 100.
pub(crate) fn terms(stat: StatId, pct: i64) -> Vec<Modifier> {
    if pct == 100 {
        Vec::new()
    } else {
        alloc::vec![pct_term(stat, pct)]
    }
}
