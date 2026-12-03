//! Command handlers: one per `Command` kind (architecture §3). `validate` reads only; `apply`
//! writes only through `Tx`, after `validate` has passed. The toy rules live here.

use alloc::vec::Vec;

use mom_map::TileRef;
use mom_std::ids::{SeatId, UnitId, WizardId};

use crate::state::{
    GameState, MetaWriter, RuleProfile, Seat, SeatController, Unit, UnitWriter, Wizard,
    WizardWriter,
};
use crate::tx::Tx;
use crate::{script, Command, EventKind, Reject, Visibility};

/// The stream the toy `Roll` draws from.
const CORE_STREAM: &str = "core";

pub trait CommandHandler {
    /// Read-only checks. Must not write.
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject>;
    /// Writes through `tx` and names the events (with their visibility) it produced.
    fn apply(
        &self,
        tx: &mut Tx,
        seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject>;
}

/// The handler for each kind. The match is exhaustive, so a new command cannot ship without one.
pub fn handler(cmd: &Command) -> &'static dyn CommandHandler {
    match cmd {
        Command::Spawn { .. } => &Spawn,
        Command::Move { .. } => &Move,
        Command::Roll { .. } => &Roll,
        Command::EndTurn => &EndTurn,
        Command::SysPhase { .. } => &crate::phase::SysPhaseCmd,
        Command::SetSeat { .. } => &SetSeat,
        Command::CreateWizard { .. } => &CreateWizard,
        Command::Decide { .. } => &crate::decision::DecideCmd,
        Command::SetOption { .. } => &SetOption,
        Command::Debug { .. } => &crate::debug::DebugCmd,
    }
}

struct Spawn;
struct Move;
struct Roll;
struct EndTurn;
struct SetSeat;
struct CreateWizard;
struct SetOption;

/// Each handler is only reached through `handler`, which matches its own kind.
macro_rules! dispatched {
    ($cmd:expr, $pat:pat => $body:expr) => {
        match $cmd {
            $pat => $body,
            _ => unreachable!("dispatched by `handler`"),
        }
    };
}

impl CommandHandler for Spawn {
    fn validate(&self, s: &GameState, _seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        dispatched!(cmd, &Command::Spawn { x, y } => {
            s.map
                .index(TileRef { plane: 0, x, y })
                .map(|_| ())
                .map_err(|_| Reject::OutOfBounds)
        })
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        dispatched!(cmd, &Command::Spawn { x, y } => {
            let id = tx.create_unit(Unit { x, y, c: Default::default() });
            Ok(alloc::vec![(
                EventKind::Spawned { unit: id.0, x, y },
                Visibility::Tile { plane: 0, x, y },
            )])
        })
    }
}

/// The target tile of a move. The map applies the plane's wrap rules: east–west wraps,
/// north–south does not (WLD-02).
fn move_target(s: &GameState, unit: u32, dx: i8, dy: i8) -> Result<(u16, u16), Reject> {
    let u = s
        .units
        .get(&UnitId(unit))
        .ok_or(Reject::UnknownUnit(unit))?;
    let from = TileRef {
        plane: 0,
        x: u.x,
        y: u.y,
    };
    let to = s
        .map
        .step(from, i32::from(dx), i32::from(dy))
        .ok_or(Reject::OutOfBounds)?;
    Ok((to.x, to.y))
}

impl CommandHandler for Move {
    fn validate(&self, s: &GameState, _seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        dispatched!(cmd, &Command::Move { unit, dx, dy } => {
            move_target(s, unit, dx, dy).map(|_| ())
        })
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        dispatched!(cmd, &Command::Move { unit, dx, dy } => {
            let (x, y) = move_target(tx.state(), unit, dx, dy)?;
            // The unit was read by `move_target`, so both writes land; each records one `Set` op.
            let mut writer = UnitWriter::new(tx, UnitId(unit));
            writer.set_x(x);
            writer.set_y(y);
            Ok(alloc::vec![(
                EventKind::Moved { unit, x, y },
                Visibility::Tile { plane: 0, x, y },
            )])
        })
    }
}

impl CommandHandler for Roll {
    fn validate(&self, _s: &GameState, _seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        dispatched!(cmd, &Command::Roll { sides } => {
            if sides == 0 {
                return Err(Reject::InvalidDie);
            }
            Ok(())
        })
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        dispatched!(cmd, &Command::Roll { sides } => {
            let value = tx.draw_die(CORE_STREAM, 0, sides);
            Ok(alloc::vec![(EventKind::Rolled { sides, value }, Visibility::All)])
        })
    }
}

impl CommandHandler for EndTurn {
    fn validate(&self, _s: &GameState, _seat: SeatId, _cmd: &Command) -> Result<(), Reject> {
        // A hook that fails is found while applying; the rollback undoes what was written.
        Ok(())
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        _cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let meta = tx.state().meta();
        let (hook, counter, next_turn) = (meta.hook.clone(), meta.counter, meta.turn + 1);
        let counter =
            script::run_end_turn(&hook, counter, i64::from(next_turn)).map_err(Reject::Script)?;
        let mut meta = MetaWriter::new(tx, ());
        meta.set_counter(counter);
        meta.set_turn(next_turn);
        Ok(alloc::vec![(
            EventKind::TurnStarted { turn: next_turn },
            Visibility::All,
        )])
    }
}

/// The setup window is turn 1. Nothing a setup command writes can change after it.
fn in_setup_window(s: &GameState) -> Result<(), Reject> {
    if s.meta().turn == 1 {
        Ok(())
    } else {
        Err(Reject::NotSetupWindow)
    }
}

/// The wizard of a seat, if one was created for it.
fn wizard_of(s: &GameState, seat: SeatId) -> Option<WizardId> {
    s.wizards
        .iter()
        .find(|(_, w)| w.seat == seat)
        .map(|(id, _)| *id)
}

impl CommandHandler for SetSeat {
    fn validate(&self, s: &GameState, _seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        dispatched!(cmd, &Command::SetSeat { seat, .. } => {
            in_setup_window(s)?;
            match wizard_of(s, seat) {
                Some(_) => Err(Reject::SeatHasWizard(seat.0)),
                None => Ok(()),
            }
        })
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        dispatched!(cmd, Command::SetSeat { seat, controller } => {
            tx.insert(*seat, Seat { controller: controller.clone() });
            Ok(alloc::vec![(EventKind::SeatSet { seat: seat.0 }, Visibility::All)])
        })
    }
}

impl CommandHandler for CreateWizard {
    fn validate(&self, s: &GameState, _seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        dispatched!(cmd, &Command::CreateWizard { seat } => {
            in_setup_window(s)?;
            let row = s.seats.get(&seat).ok_or(Reject::UnknownSeat(seat.0))?;
            if row.controller == SeatController::Empty {
                return Err(Reject::SeatEmpty(seat.0));
            }
            if wizard_of(s, seat).is_some() {
                return Err(Reject::SeatHasWizard(seat.0));
            }
            Ok(())
        })
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        dispatched!(cmd, &Command::CreateWizard { seat } => {
            // `validate` found the seat, so the controller is read from the state it saw.
            let rule_profile = match tx.state().seats.get(&seat).map(|row| &row.controller) {
                Some(SeatController::AiProfile { .. }) => RuleProfile::Ai,
                _ => RuleProfile::Human,
            };
            let options = crate::options::wizard_defaults();
            let wizard = tx.create_wizard(Wizard { gold: 0, seat, rule_profile, options });
            Ok(alloc::vec![(
                EventKind::WizardCreated { wizard: wizard.0, seat: seat.0 },
                Visibility::All,
            )])
        })
    }
}

impl CommandHandler for SetOption {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        dispatched!(cmd, Command::SetOption { wizard, option, value } => {
            let row = s
                .wizards
                .get(&WizardId(*wizard))
                .ok_or(Reject::UnknownWizard(*wizard))?;
            if row.seat != seat {
                return Err(Reject::NotYourWizard(*wizard));
            }
            let def = crate::options::find_wizard(option)
                .ok_or_else(|| Reject::UnknownOption(option.clone()))?;
            if !crate::options::same_kind(&def.default, value) {
                return Err(Reject::WrongOptionKind(option.clone()));
            }
            Ok(())
        })
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        dispatched!(cmd, Command::SetOption { wizard, option, value } => {
            // `validate` found the wizard, so the write lands.
            WizardWriter::new(tx, WizardId(*wizard)).set_option(option.clone(), value.clone());
            Ok(alloc::vec![(
                EventKind::OptionSet {
                    wizard: *wizard,
                    option: option.clone(),
                    value: value.clone(),
                },
                Visibility::All,
            )])
        })
    }
}
