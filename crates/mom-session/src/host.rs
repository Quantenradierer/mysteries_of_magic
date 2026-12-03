//! The session host: seats in, one ordered log out (architecture §3, §7).

use alloc::boxed::Box;
use alloc::collections::BTreeMap;
use alloc::vec::Vec;

use mom_core::{Command, CommandEnvelope, GameState, Patch};
use mom_std::ids::{SeatId, WizardId};

use crate::scheduler::{SequentialScheduler, TurnScheduler};
use crate::{Admit, ControllerKind, HostMsg, Input, LogEntry, SessionError};

pub struct SessionHost {
    state: GameState,
    controllers: BTreeMap<SeatId, ControllerKind>,
    scheduler: Box<dyn TurnScheduler>,
    log: Vec<LogEntry>,
    /// The seq of the next accepted input. Refused inputs do not take one.
    next_seq: u64,
}

/// Why a log does not replay.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ReplayError {
    /// An input was refused on replay, so the log does not describe a legal game.
    Rejected { index: usize, error: SessionError },
    /// The replayed entry differs from the recorded one (seq, seat, input or hash).
    Diverged { index: usize },
}

impl SessionHost {
    /// A host that runs `classic.sequential` over the given controllers, starting turn 1 (the
    /// setup window: setup commands are admitted without taking turns).
    pub fn sequential(state: GameState, controllers: BTreeMap<SeatId, ControllerKind>) -> Self {
        // Passive seats are left out: their turn is over from the start, so they never block.
        let acting: Vec<SeatId> = controllers
            .iter()
            .filter(|(_, k)| matches!(k, ControllerKind::Local | ControllerKind::Remote))
            .map(|(seat, _)| *seat)
            .collect();
        let mut scheduler = SequentialScheduler::default();
        scheduler.begin(state.meta().turn, &acting);
        Self {
            state,
            controllers,
            scheduler: Box::new(scheduler),
            log: Vec::new(),
            next_seq: 0,
        }
    }

    /// Rebuilds a game from its initial state and log. Every entry must be admitted and must
    /// reproduce its recorded seq, seat, input and hash.
    pub fn replay(
        state: GameState,
        controllers: BTreeMap<SeatId, ControllerKind>,
        log: &[LogEntry],
    ) -> Result<Self, ReplayError> {
        Self::replay_from_seq(state, controllers, 0, log)
    }

    /// As `replay`, for a state that already holds every input before `next_seq` (a snapshot).
    /// The first entry must carry seq `next_seq`; the state must be a snapshot point.
    pub fn replay_from_seq(
        state: GameState,
        controllers: BTreeMap<SeatId, ControllerKind>,
        next_seq: u64,
        log: &[LogEntry],
    ) -> Result<Self, ReplayError> {
        let mut host = Self::sequential(state, controllers);
        host.next_seq = next_seq;
        for (index, entry) in log.iter().enumerate() {
            let step = match &entry.input {
                Input::Command { cmd } => host.submit(entry.seat, cmd.clone()).map(drop),
                Input::TurnReady => host.turn_ready(entry.seat).map(drop),
                // The decisions' `Decide` entries were replayed above; this entry only readies.
                Input::Timeout => host.close_timeout(entry.seat).map(drop),
            };
            step.map_err(|error| ReplayError::Rejected { index, error })?;
            // A replayed step appends exactly the entry it was recorded as.
            if host.log.len() != index + 1 || host.log[index] != *entry {
                return Err(ReplayError::Diverged { index });
            }
        }
        Ok(host)
    }

    /// A command from an authenticated seat. The seat comes from the transport, never the payload.
    pub fn submit(&mut self, seat: SeatId, cmd: Command) -> Result<HostMsg, SessionError> {
        self.check_seat(seat)?;
        if let Admit::Reject(error) = self.scheduler.admit(seat, &cmd) {
            return Err(error);
        }
        let is_setup = matches!(cmd, Command::SetSeat { .. } | Command::CreateWizard { .. });
        if !is_setup && self.wizard_for(seat).is_none() {
            return Err(SessionError::NoWizard(seat.0));
        }
        let seq = self.next_seq;
        let env = CommandEnvelope {
            seq,
            seat,
            turn: self.state.meta().turn,
            client_ref: None,
            cmd: cmd.clone(),
        };
        let out = self
            .state
            .apply_envelope(&env)
            .map_err(SessionError::Core)?;
        self.scheduler.applied(seat, &cmd);
        self.record(seq, seat, Input::Command { cmd }, out.hash);
        Ok(HostMsg {
            seq,
            events: out.events,
            patch: out.patch,
            hash: out.hash,
        })
    }

    /// The seat has finished its actions for this turn.
    pub fn turn_ready(&mut self, seat: SeatId) -> Result<HostMsg, SessionError> {
        self.check_seat(seat)?;
        if self.scheduler.active() != Some(seat) {
            return Err(SessionError::NotYourTurn);
        }
        let seq = self.next_seq;
        self.scheduler.ready(seat);
        Ok(self.record_ready(seq, seat, Input::TurnReady))
    }

    /// The host gives up on a seat: each of its open decisions is answered with its default (a
    /// logged `Decide`, in decision-ID order), then a `Timeout` entry readies the seat. Refused
    /// as a whole: if any answer is refused, the state, the log and the seq are left as they were.
    pub fn timeout(&mut self, seat: SeatId) -> Result<HostMsg, SessionError> {
        self.check_seat(seat)?;
        let open: Vec<(u32, alloc::string::String)> = self
            .state
            .decisions
            .iter()
            .filter(|(_, d)| d.seat == seat)
            .map(|(id, d)| (id.0, d.default.clone()))
            .collect();
        let saved_state = self.state.clone();
        let saved_len = self.log.len();
        let saved_seq = self.next_seq;
        for (decision, option) in open {
            if let Err(error) = self.submit(seat, Command::Decide { decision, option }) {
                self.state = saved_state;
                self.log.truncate(saved_len);
                self.next_seq = saved_seq;
                return Err(error);
            }
        }
        self.close_timeout(seat)
    }

    /// True when no seat has ended its turn, so the scheduler holds only the turn's seat order and
    /// a state taken now can be resumed with `replay_from_seq` (snapshot point).
    pub fn is_snapshot_point(&self) -> bool {
        let first = self
            .controllers
            .iter()
            .filter(|(_, k)| matches!(k, ControllerKind::Local | ControllerKind::Remote))
            .map(|(seat, _)| *seat)
            .min();
        self.scheduler.active() == first
    }

    pub fn state(&self) -> &GameState {
        &self.state
    }

    pub fn log(&self) -> &[LogEntry] {
        &self.log
    }

    /// What drives each seat (the host's controller kinds, saved with the game).
    pub fn controllers(&self) -> &BTreeMap<SeatId, ControllerKind> {
        &self.controllers
    }

    pub fn active_seat(&self) -> Option<SeatId> {
        self.scheduler.active()
    }

    pub fn scheduler_id(&self) -> &'static str {
        self.scheduler.id()
    }

    /// Whether every acting seat is ready (the end-of-turn boundary has been reached).
    pub fn end_of_turn_due(&self) -> bool {
        self.scheduler.next().is_some()
    }

    /// The wizard created for a seat, if any: the seat-to-wizard mapping the host authenticates by.
    pub fn wizard_for(&self, seat: SeatId) -> Option<WizardId> {
        self.state
            .wizards
            .iter()
            .find(|(_, w)| w.seat == seat)
            .map(|(id, _)| *id)
    }

    /// Readies a seat for a `Timeout` entry, once none of its decisions is still open.
    fn close_timeout(&mut self, seat: SeatId) -> Result<HostMsg, SessionError> {
        self.check_seat(seat)?;
        if let Some(open) = self.state.decisions.iter().find(|(_, d)| d.seat == seat) {
            return Err(SessionError::OpenDecisions(open.0 .0));
        }
        let seq = self.next_seq;
        self.scheduler.timeout(seat);
        Ok(self.record_ready(seq, seat, Input::Timeout))
    }

    fn check_seat(&self, seat: SeatId) -> Result<(), SessionError> {
        match self.controllers.get(&seat) {
            None => Err(SessionError::UnknownSeat(seat.0)),
            Some(ControllerKind::Empty) => Err(SessionError::SeatEmpty(seat.0)),
            Some(_) => Ok(()),
        }
    }

    fn record(&mut self, seq: u64, seat: SeatId, input: Input, hash: u64) {
        self.log.push(LogEntry {
            seq,
            seat,
            input,
            hash,
        });
        self.next_seq = seq + 1;
    }

    /// A scheduler input changes no state, so its batch has no events and an empty patch.
    fn record_ready(&mut self, seq: u64, seat: SeatId, input: Input) -> HostMsg {
        let hash = self.state.hash();
        self.record(seq, seat, input, hash);
        HostMsg {
            seq,
            events: Vec::new(),
            patch: Patch::default(),
            hash,
        }
    }
}
