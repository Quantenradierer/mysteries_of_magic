//! Turn schedulers (architecture §7). Only `classic.sequential` exists so far.

use alloc::vec::Vec;

use mom_core::Command;
use mom_std::ids::SeatId;

use crate::{Admit, SessionError};

/// What the scheduler has reached when no seat is left to act.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Boundary {
    /// Every acting seat is ready; the end-of-turn phases come next (T-023).
    EndOfTurn,
}

/// `Send` so a host can move into a server task (T-039, architecture §7). Adds no behaviour.
pub trait TurnScheduler: Send {
    fn id(&self) -> &'static str;
    /// Starts a turn for the given acting seats.
    fn begin(&mut self, turn: u32, acting: &[SeatId]);
    /// The seat whose turn it is, if any.
    fn active(&self) -> Option<SeatId>;
    fn admit(&self, seat: SeatId, cmd: &Command) -> Admit;
    /// Called after a command was applied. The sequential order needs nothing from it.
    fn applied(&mut self, _seat: SeatId, _cmd: &Command) {}
    fn ready(&mut self, seat: SeatId);
    /// The host gave up on the seat (its decisions are already answered). Default: the seat is ready.
    fn timeout(&mut self, seat: SeatId) {
        self.ready(seat);
    }
    fn next(&self) -> Option<Boundary>;
}

/// `classic.sequential`: acting seats take their turns one after another, in seat order.
#[derive(Debug, Default)]
pub struct SequentialScheduler {
    order: Vec<SeatId>,
    ready: Vec<SeatId>,
}

impl TurnScheduler for SequentialScheduler {
    fn id(&self) -> &'static str {
        crate::SEQUENTIAL_ID
    }

    fn begin(&mut self, _turn: u32, acting: &[SeatId]) {
        self.order = acting.to_vec();
        self.order.sort();
        self.ready.clear();
    }

    fn active(&self) -> Option<SeatId> {
        self.order
            .iter()
            .copied()
            .find(|seat| !self.ready.contains(seat))
    }

    fn admit(&self, seat: SeatId, cmd: &Command) -> Admit {
        // Setup commands are checked by the core's setup window, not by turn order.
        // A decision is answered by its own seat whatever the turn order (the core checks the owner).
        match cmd {
            Command::SetSeat { .. } | Command::CreateWizard { .. } | Command::Decide { .. } => {
                Admit::Apply
            }
            _ if self.active() == Some(seat) => Admit::Apply,
            _ => Admit::Reject(SessionError::NotYourTurn),
        }
    }

    fn ready(&mut self, seat: SeatId) {
        if !self.ready.contains(&seat) {
            self.ready.push(seat);
        }
    }

    fn next(&self) -> Option<Boundary> {
        self.active().is_none().then_some(Boundary::EndOfTurn)
    }
}
