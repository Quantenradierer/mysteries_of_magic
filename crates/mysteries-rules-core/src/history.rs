//! The historian record (WIN-07, T-260a; architecture §7, phase 21). Each turn, the `core:history`
//! phase stores every wizard's power-related stats in `Meta::accumulators`: the power the wizard
//! makes this turn, and the mana, research and skill points it holds at the end of the turn.
//!
//! The record is sparse and additive. Keys are `core:history.<field>.<wizard>.<turn>`, so a save
//! without them reads as no history, and no existing row changes. The phase only writes keys; it
//! raises no events and reads no clock.

use alloc::collections::BTreeMap;
use alloc::format;
use alloc::string::String;
use alloc::sync::Arc;
use alloc::vec::Vec;

use mysteries_core::conquest::is_banished;
use mysteries_core::phase::PhaseEvents;
use mysteries_core::state::{MetaWriter, Wizard};
use mysteries_core::{GameState, PhaseRules, Reject, Tx};
use mysteries_std::ids::WizardId;

use crate::magic::wizard_power;
use crate::phase::CityContent;

/// The phase's rule name in the pipeline (phase 21 of architecture §7).
pub const HISTORY: &str = "core:history";

/// The accumulator key prefix of every historian value.
pub const HISTORY_PREFIX: &str = "core:history.";

/// The power a wizard makes in the turn (the stat of `magic::wizard_power`; zero when banished).
pub const POWER_FIELD: &str = "power";
/// The mana reserve at the end of the turn.
pub const MANA_FIELD: &str = "mana";
/// The research points at the end of the turn.
pub const RESEARCH_FIELD: &str = "research";
/// The skill points at the end of the turn.
pub const SKILL_FIELD: &str = "skill";

/// The accumulator key of one recorded value.
pub fn key(field: &str, wizard: WizardId, turn: u32) -> String {
    format!("{HISTORY_PREFIX}{field}.{}.{turn}", wizard.0)
}

/// One recorded value, if the save holds it. Absent means the turn was never recorded.
pub fn recorded(s: &GameState, field: &str, wizard: WizardId, turn: u32) -> Option<i64> {
    s.meta()
        .accumulators
        .get(&key(field, wizard, turn))
        .copied()
}

/// Registers the `core:history` rule. It needs the city content, as the power phase does, for
/// the wizard's power.
pub fn register(rules: &mut PhaseRules, content: Arc<CityContent>) {
    rules.register_events(HISTORY, move |tx| history_phase(tx, &content));
}

fn history_phase(tx: &mut Tx, c: &CityContent) -> Result<PhaseEvents, Reject> {
    let turn = tx.state().meta().turn;
    let rows: Vec<(WizardId, Wizard)> = tx
        .state()
        .wizards
        .iter()
        .map(|(id, w)| (*id, w.clone()))
        .collect();
    let mut all: BTreeMap<String, i64> = tx.state().meta().accumulators.clone();
    for (id, w) in rows {
        let power = if is_banished(tx.state(), id) {
            0
        } else {
            wizard_power(tx.state(), id, &w, c)
        };
        all.insert(key(POWER_FIELD, id, turn), power);
        all.insert(key(MANA_FIELD, id, turn), w.mana);
        all.insert(key(RESEARCH_FIELD, id, turn), w.research);
        all.insert(key(SKILL_FIELD, id, turn), w.skill_points);
    }
    MetaWriter::new(tx, ()).set_accumulators(all);
    Ok(Vec::new())
}
