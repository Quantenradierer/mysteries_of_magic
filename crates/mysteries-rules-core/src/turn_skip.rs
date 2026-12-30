//! Turn-skip global enchantments (SYS-07, T-084b).
//!
//! Time Stop is the one turn-skip global of core. While a live enchantment names it, every
//! wizard other than its caster is skipped by the per-wizard phases (`phase::wizard_order`):
//! upkeep, spell casting, research, diplomacy and gold crediting. The caster pays the Time Stop
//! cost as an ordinary enchantment upkeep (`timeStopManaPerTurn`, set by the caller as the row's
//! `upkeep`), so the existing ECO-13 shortfall removes it once the caster's mana runs out.
//! The turn counter is not part of a wizard's processing and still advances.
//!
//! The record ID lives in the ruleset (`Ruleset::time_stop_record`, T-084c), so a content load
//! names it; `install` sets the core value. Spell completion creates the enchantment (overland
//! spell casting). Rival cities still grow and produce in the cities phase.

use mysteries_core::state::GameState;
use mysteries_std::ids::WizardId;

/// The Time Stop record of core, the value `install` sets in the ruleset.
pub const TIME_STOP: &str = "core:spell/time-stop";

/// Mana per turn Time Stop costs its caster (`ruleConstants/time-stop`, `timeStopManaPerTurn`).
pub const TIME_STOP_MANA_PER_TURN: i64 = 200;

/// The caster of the live turn-skip global, if one is in play (the lowest enchantment ID wins).
pub fn skipper(s: &GameState) -> Option<WizardId> {
    let record = &s.ruleset().time_stop_record;
    if record.is_empty() {
        return None;
    }
    s.enchantments
        .iter()
        .find(|(_, e)| e.record == *record)
        .map(|(_, e)| e.caster)
}

/// Whether `wizard`'s turn processing is skipped: a turn-skip global is live and `wizard` did not
/// cast it.
pub fn skips(s: &GameState, wizard: WizardId) -> bool {
    skipper(s).is_some_and(|caster| caster != wizard)
}
