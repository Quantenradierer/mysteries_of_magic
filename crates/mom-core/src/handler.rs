//! Command handlers: one per `Command` kind (architecture §3). `validate` reads only; `apply`
//! writes only through `Tx`, after `validate` has passed. The toy rules live here.

use alloc::vec::Vec;

use mom_std::ids::UnitId;

use crate::state::{GameState, MetaWriter, Unit, UnitWriter};
use crate::tx::Tx;
use crate::{script, Command, EventKind, Reject, Visibility};

/// The stream the toy `Roll` draws from.
const CORE_STREAM: &str = "core";

pub trait CommandHandler {
    /// Read-only checks. Must not write.
    fn validate(&self, s: &GameState, cmd: &Command) -> Result<(), Reject>;
    /// Writes through `tx` and names the events (with their visibility) it produced.
    fn apply(&self, tx: &mut Tx, cmd: &Command) -> Result<Vec<(EventKind, Visibility)>, Reject>;
}

/// The handler for each kind. The match is exhaustive, so a new command cannot ship without one.
pub fn handler(cmd: &Command) -> &'static dyn CommandHandler {
    match cmd {
        Command::Spawn { .. } => &Spawn,
        Command::Move { .. } => &Move,
        Command::Roll { .. } => &Roll,
        Command::EndTurn => &EndTurn,
    }
}

struct Spawn;
struct Move;
struct Roll;
struct EndTurn;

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
    fn validate(&self, s: &GameState, cmd: &Command) -> Result<(), Reject> {
        dispatched!(cmd, &Command::Spawn { x, y } => {
            let map = &s.map;
            if x >= map.width || y >= map.height {
                return Err(Reject::OutOfBounds);
            }
            Ok(())
        })
    }

    fn apply(&self, tx: &mut Tx, cmd: &Command) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        dispatched!(cmd, &Command::Spawn { x, y } => {
            let id = tx.create_unit(Unit { x, y });
            Ok(alloc::vec![(
                EventKind::Spawned { unit: id.0, x, y },
                Visibility::Tile { plane: 0, x, y },
            )])
        })
    }
}

/// The target tile of a move. East–west wrap, no north–south wrap (classic map rule).
fn move_target(s: &GameState, unit: u32, dx: i8, dy: i8) -> Result<(u16, u16), Reject> {
    let u = s
        .units
        .get(&UnitId(unit))
        .ok_or(Reject::UnknownUnit(unit))?;
    let map = &s.map;
    let y = i32::from(u.y) + i32::from(dy);
    if y < 0 || y >= i32::from(map.height) {
        return Err(Reject::OutOfBounds);
    }
    let x = (i32::from(u.x) + i32::from(dx)).rem_euclid(i32::from(map.width));
    Ok((x as u16, y as u16))
}

impl CommandHandler for Move {
    fn validate(&self, s: &GameState, cmd: &Command) -> Result<(), Reject> {
        dispatched!(cmd, &Command::Move { unit, dx, dy } => {
            move_target(s, unit, dx, dy).map(|_| ())
        })
    }

    fn apply(&self, tx: &mut Tx, cmd: &Command) -> Result<Vec<(EventKind, Visibility)>, Reject> {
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
    fn validate(&self, _s: &GameState, cmd: &Command) -> Result<(), Reject> {
        dispatched!(cmd, &Command::Roll { sides } => {
            if sides == 0 {
                return Err(Reject::InvalidDie);
            }
            Ok(())
        })
    }

    fn apply(&self, tx: &mut Tx, cmd: &Command) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        dispatched!(cmd, &Command::Roll { sides } => {
            let value = tx.draw_die(CORE_STREAM, 0, sides);
            Ok(alloc::vec![(EventKind::Rolled { sides, value }, Visibility::All)])
        })
    }
}

impl CommandHandler for EndTurn {
    fn validate(&self, _s: &GameState, _cmd: &Command) -> Result<(), Reject> {
        // A hook that fails is found while applying; the rollback undoes what was written.
        Ok(())
    }

    fn apply(&self, tx: &mut Tx, _cmd: &Command) -> Result<Vec<(EventKind, Visibility)>, Reject> {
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
