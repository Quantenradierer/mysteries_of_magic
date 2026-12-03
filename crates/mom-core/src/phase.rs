//! Turn-pipeline phases (architecture §7, "Classic turn pipeline"). The host runs each phase of the
//! pipeline as one `SysPhase`: the rule function registered under the command's `rule` name runs
//! once, in one transaction, and the phase raises `phase.<name>` for everyone. The pipeline's order
//! is host data (`mom-session`); this module holds only the rule functions.

use alloc::string::String;
use alloc::vec::Vec;

use mom_std::ids::WizardId;

use crate::handler::CommandHandler;
use crate::state::{GameState, MetaWriter};
use crate::tx::Tx;
use crate::{Command, EventKind, Reject, Visibility};

/// A phase rule: writes through `Tx`; an error rolls the phase back.
pub(crate) type PhaseRule = fn(&mut Tx) -> Result<(), Reject>;

/// The registered rule functions, by name. Real phase bodies are added by the tickets that own
/// them; until then only the test rules below are registered.
const RULES: &[(&str, PhaseRule)] = &[
    ("test:noop", noop),
    ("test:counter", counter),
    ("classic:turnStart", turn_start),
];

fn rule(name: &str) -> Option<PhaseRule> {
    RULES.iter().find(|(n, _)| *n == name).map(|(_, r)| *r)
}

fn noop(_tx: &mut Tx) -> Result<(), Reject> {
    Ok(())
}

/// Folds each wizard into the counter, in ascending wizard ID: `counter * 10 + wizard ID`.
/// The result shows the visiting order, so a test can pin it.
fn counter(tx: &mut Tx) -> Result<(), Reject> {
    let wizards: Vec<WizardId> = tx.state().wizards.iter().map(|(id, _)| *id).collect();
    for wizard in wizards {
        let current = tx.state().meta().counter;
        let next = current
            .checked_mul(10)
            .and_then(|v| v.checked_add(i64::from(wizard.0)))
            .ok_or(Reject::Overflow)?;
        MetaWriter::new(tx, ()).set_counter(next);
    }
    Ok(())
}

/// The turn-start phase (TRN-01): the turn counter moves on by one. It is the last phase of the
/// pipeline, so the next turn begins once it has run (T-030). The calendar date follows from the
/// turn number (`mom-rules-classic::calendar`).
fn turn_start(tx: &mut Tx) -> Result<(), Reject> {
    let next = tx
        .state()
        .meta()
        .turn
        .checked_add(1)
        .ok_or(Reject::Overflow)?;
    MetaWriter::new(tx, ()).set_turn(next);
    Ok(())
}

pub(crate) struct SysPhaseCmd;

impl CommandHandler for SysPhaseCmd {
    fn validate(
        &self,
        _s: &GameState,
        _seat: mom_std::ids::SeatId,
        cmd: &Command,
    ) -> Result<(), Reject> {
        let Command::SysPhase { rule: name, .. } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        rule(name)
            .map(|_| ())
            .ok_or_else(|| Reject::UnknownPhaseRule(name.clone()))
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: mom_std::ids::SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::SysPhase { phase, rule: name } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        let run = rule(name).ok_or_else(|| Reject::UnknownPhaseRule(name.clone()))?;
        run(tx)?;
        Ok(alloc::vec![(
            EventKind::PhaseRaised {
                phase: String::clone(phase),
            },
            Visibility::All,
        )])
    }
}
