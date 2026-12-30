//! The AI-only runner (T-098a, design): drives the AI seats of a `SessionHost` through the AI
//! window of each turn. Every seat has its own `AiPlayer`, fed by the filtered batches of the host's
//! replies; each window's budgets are work units (the core's count) and an optional wall-clock
//! deadline that the caller's clock answers.

use alloc::boxed::Box;
use alloc::collections::BTreeMap;
use alloc::vec::Vec;
use ::core::fmt;

use mysteries_core::diplomacy::{hidden_relation, hostility};
use mysteries_core::patch::Patch;
use mysteries_core::{Command, Event};
use mysteries_session::battle_view::battle_view_of;
use mysteries_session::filter::{apply, filter, filter_events};
use mysteries_session::view::{project, SeatView, ViewScope};
use mysteries_session::{HostMsg, Input, SessionError, SessionHost};
use mysteries_std::ids::{DecisionId, SeatId, WizardId};

use crate::{AiError, AiPlayer, AiSetup, Budget};

/// What one AI seat may spend in one window (architecture §8, time budgets).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct AiLimits {
    /// Work units per seat per window. The runner charges one unit per planning call, and the AI
    /// charges what it spends through `Budget::spend`.
    pub work_per_turn: u64,
    /// Milliseconds per seat per window, on the caller's clock. `None` for tests and replays.
    pub ms_per_turn: Option<u64>,
    /// Commands one seat may send in one window. Unlike the work budget, reaching it
    /// is an error: a player that still offers commands then is stuck, not finished.
    pub steps_per_window: u32,
    /// Host inputs (log entries) one turn may add, windows and phases included. Bounds
    /// `run` to `turns` times this many inputs, so a runaway fails instead of hanging.
    pub inputs_per_turn: u32,
}

impl AiLimits {
    /// The default step bound per seat and window.
    pub const STEPS_PER_WINDOW: u32 = 10_000;
    /// The default input bound per turn.
    pub const INPUTS_PER_TURN: u32 = 100_000;

    /// A work budget per seat and window, no wall clock, and the default step bounds.
    pub fn work(work_per_turn: u64) -> Self {
        Self {
            work_per_turn,
            ms_per_turn: None,
            steps_per_window: Self::STEPS_PER_WINDOW,
            inputs_per_turn: Self::INPUTS_PER_TURN,
        }
    }
}

/// Which bound a stalled run hit.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum StallKind {
    /// A seat still offered commands after `steps_per_window` accepted ones in one window.
    WindowSteps,
    /// One turn added more than `inputs_per_turn` host inputs.
    TurnInputs,
    /// A window stayed open, but a pass of the runner over it sent nothing to the host: the host
    /// waits for an input the runner does not give (T-175).
    NoProgress,
}

/// A run that stopped at a step bound instead of looping on.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Stall {
    pub kind: StallKind,
    /// The seat that was acting, or `None` when the stall is not one seat's.
    pub seat: Option<SeatId>,
    /// The game turn (`Meta::turn`) the stall happened in.
    pub turn: u32,
    /// The host's last logged input, if any.
    pub last_input: Option<alloc::boxed::Box<Input>>,
}

impl fmt::Display for Stall {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let what = match self.kind {
            StallKind::WindowSteps => "the window step bound was reached",
            StallKind::TurnInputs => "the turn input bound was reached",
            StallKind::NoProgress => "the open window made no progress",
        };
        write!(f, "AI run stalled: {what}")?;
        match self.seat {
            Some(seat) => write!(f, " (seat {}", seat.0)?,
            None => write!(f, " (no seat")?,
        }
        write!(f, ", turn {}, last input {:?})", self.turn, self.last_input)
    }
}

/// Why the runner stopped. A refused command is not an error: it ends that seat's window.
#[derive(Debug)]
pub enum RunError {
    /// The host refused an input the runner had to send (end of turn, window close).
    Session(SessionError),
    /// A player refused a batch or its setup.
    Ai(AiError),
    /// The host's AI seats and the players given to the runner differ: the seat is listed.
    Seats(SeatId),
    /// A step bound was reached: the stall names the seat, the turn and the last input.
    Stalled(Stall),
}

impl fmt::Display for RunError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            RunError::Session(e) => write!(f, "the host refused a runner input: {e:?}"),
            RunError::Ai(e) => write!(f, "a player refused a batch: {e:?}"),
            RunError::Seats(seat) => write!(f, "no player for AI seat {}", seat.0),
            RunError::Stalled(stall) => stall.fmt(f),
        }
    }
}

impl From<SessionError> for RunError {
    fn from(e: SessionError) -> Self {
        RunError::Session(e)
    }
}

impl From<AiError> for RunError {
    fn from(e: AiError) -> Self {
        RunError::Ai(e)
    }
}

pub(crate) struct AiSeat<P: ?Sized = dyn AiPlayer> {
    pub(crate) seat: SeatId,
    pub(crate) player: Box<P>,
    /// The seat's own projected view, kept current with `filter::filter` and `filter::apply`. The
    /// filter diffs against it, so the player is sent only what changed for its seat.
    pub(crate) prev: SeatView,
}

/// An AI-only game: a host whose seats are all `ControllerKind::Ai`, with one player per seat.
///
/// `P` is the player type. The default, `dyn AiPlayer`, runs the seats one after another (`run`);
/// `dyn AiPlayer + Send` (or a concrete `Send` player) also has `run_parallel` (T-118, `std` feature).
pub struct AiGame<P: ?Sized = dyn AiPlayer> {
    pub(crate) host: SessionHost,
    pub(crate) seats: Vec<AiSeat<P>>,
    fog_slots: u8,
    pub(crate) limits: AiLimits,
    /// The host log length when the current turn began, for the `inputs_per_turn` bound.
    pub(crate) turn_start: usize,
}

impl<P: AiPlayer + ?Sized> AiGame<P> {
    /// Starts each player's view from the host's state. `players` must name exactly the host's AI
    /// seats. `fog_slots` is the game's fog slot count (one per seat, as `MapState::with_seats`).
    pub fn new(
        host: SessionHost,
        players: Vec<(SeatId, Box<P>)>,
        fog_slots: u8,
        limits: AiLimits,
    ) -> Result<Self, RunError> {
        let ai = host.ai_seats();
        for seat in &ai {
            if !players.iter().any(|(s, _)| s == seat) {
                return Err(RunError::Seats(*seat));
            }
        }
        for (seat, _) in &players {
            if !ai.contains(seat) {
                return Err(RunError::Seats(*seat));
            }
        }
        let mut seats = Vec::new();
        for (seat, mut player) in players {
            let snapshot = project(host.state(), ViewScope::Seat(seat));
            player.init(&AiSetup {
                seat,
                planes: host.state().map.planes.clone(),
                fog_slots,
                seed: host.ai_turn_seed(seat),
                snapshot: snapshot.clone(),
                ruleset: host.state().ruleset().clone(),
                city: host.state().battle_rules().city().cloned(),
                city_rules: host.state().city_rules().clone(),
            })?;
            seats.push(AiSeat {
                seat,
                player,
                prev: snapshot,
            });
        }
        seats.sort_by_key(|ai| ai.seat);
        let mut game = Self {
            host,
            seats,
            fog_slots,
            limits,
            turn_start: 0,
        };
        game.sync_all_attitudes();
        Ok(game)
    }

    /// Feeds each AI seat its own wizard's hostility levels and hidden relations toward other
    /// wizards (never another wizard's hidden state).
    pub(crate) fn sync_all_attitudes(&mut self) {
        let state = self.host.state();
        let wizards: Vec<WizardId> = state.wizards.iter().map(|(id, _)| *id).collect();
        for ai in &mut self.seats {
            let Some(me) = state
                .wizards
                .iter()
                .find(|(_, w)| w.seat == ai.seat)
                .map(|(id, _)| *id)
            else {
                continue;
            };
            let mut h = BTreeMap::new();
            let mut hid = BTreeMap::new();
            for &other in &wizards {
                if other == me {
                    continue;
                }
                let level = hostility(state, me, other);
                if level != mysteries_core::diplomacy::HOSTILITY_NONE {
                    h.insert(other, level);
                }
                let rel = hidden_relation(state, me, other);
                if rel != 0 {
                    hid.insert(other, rel);
                }
            }
            ai.player.sync_attitudes(&h, &hid);
        }
    }

    /// The host, read-only: the state, the log and the seats.
    pub fn host(&self) -> &SessionHost {
        &self.host
    }

    /// The game's fog slot count, as given to `new`.
    pub fn fog_slots(&self) -> u8 {
        self.fog_slots
    }

    /// Plays `turns` turns. Each turn runs the end-of-turn pipeline; at every open window the AI
    /// seats act in seat order and each finishes with `window_done`. `clock` answers milliseconds
    /// and is read only when a deadline is set.
    ///
    /// Bounded: a seat that keeps sending commands past `steps_per_window`, a turn that
    /// adds more than `inputs_per_turn` host inputs, or a window pass that sends the host nothing
    /// while the window stays open ends the run with `RunError::Stalled`.
    pub fn run(&mut self, turns: u32, clock: &mut dyn FnMut() -> u64) -> Result<(), RunError> {
        for _ in 0..turns {
            self.turn_start = self.host.log().len();
            // Runs the pipeline up to each open window, and on through the phases after it; the
            // turn is over when the pipeline position is back at its start (no phase under way).
            loop {
                let msgs = self.host.run_end_of_turn()?;
                self.observe(&msgs)?;
                if !self.host.window_open() {
                    break;
                }
                let before = self.host.log().len();
                self.run_window(clock)?;
                if self.host.pipeline_position() == 0 {
                    break;
                }
                // T-175: a window the host keeps open while the runner has nothing to send would
                // otherwise loop here for ever, with no input logged and no memory growth.
                if self.host.window_open() && self.host.log().len() == before {
                    return Err(self.stall(StallKind::NoProgress, None));
                }
                self.check_turn_inputs(None)?;
            }
        }
        Ok(())
    }

    /// The `inputs_per_turn` bound: the turn has added at most that many host inputs.
    pub(crate) fn check_turn_inputs(&self, seat: Option<SeatId>) -> Result<(), RunError> {
        let added = self.host.log().len() - self.turn_start;
        if u64::try_from(added).unwrap_or(u64::MAX) > u64::from(self.limits.inputs_per_turn) {
            return Err(self.stall(StallKind::TurnInputs, seat));
        }
        Ok(())
    }

    pub(crate) fn stall(&self, kind: StallKind, seat: Option<SeatId>) -> RunError {
        RunError::Stalled(Stall {
            kind,
            seat,
            turn: self.host.state().meta().turn,
            last_input: self
                .host
                .log()
                .last()
                .map(|e| alloc::boxed::Box::new(e.input.clone())),
        })
    }

    /// Every AI seat the window waits for acts in turn, then every seat finishes with `window_done`
    /// and the window's neutral step runs (if the window has one). Holding `window_done` until
    /// every seat has acted lets AI-vs-AI tactical battles resolve within the window.
    fn run_window(&mut self, clock: &mut dyn FnMut() -> u64) -> Result<(), RunError> {
        let waiting = self.host.awaiting_window();
        self.sync_all_attitudes();
        for &seat in &waiting {
            if !self.host.window_open() || !self.host.awaiting_window().contains(&seat) {
                continue;
            }
            let turn_seed = self.host.ai_turn_seed(seat);
            let deadline = self.limits.ms_per_turn.map(|ms| clock() + ms);
            let mut budget = Budget {
                deadline_ms: deadline,
                work_left: self.limits.work_per_turn,
            };
            self.seat_mut(seat).player.begin_turn(turn_seed);
            self.act(seat, &mut budget, deadline, clock)?;
        }
        for seat in waiting {
            if !self.host.window_open() || !self.host.awaiting_window().contains(&seat) {
                continue;
            }
            let msg = self.host.window_done(seat)?;
            self.observe(&[msg])?;
        }
        // The window's neutral step runs once its AI seats have finished.
        if self.host.awaiting_neutral() {
            let msg = self.host.neutral_turn()?;
            self.observe(&[msg])?;
        }
        Ok(())
    }

    /// Sends the seat's commands until it has none, a budget runs out, or the host refuses one.
    /// Open decisions for the seat and open tactical battles involving AI seats are resolved first,
    /// all strictly bounded by `steps_per_window` and `inputs_per_turn`.
    fn act(
        &mut self,
        seat: SeatId,
        budget: &mut Budget,
        deadline: Option<u64>,
        clock: &mut dyn FnMut() -> u64,
    ) -> Result<(), RunError> {
        let mut steps = 0u32;
        loop {
            if budget.exhausted() || deadline.is_some_and(|d| clock() >= d) {
                return Ok(());
            }
            // 1. Answer any open decision owned by this seat (e.g. encounter.enter, conquest.razeOrOccupy).
            if let Some((decision_id, decision)) = self.open_decision(seat) {
                self.sync_all_attitudes();
                if steps >= self.limits.steps_per_window {
                    return Err(self.stall(StallKind::WindowSteps, Some(seat)));
                }
                let option = self.seat_mut(seat).player.decide(&decision, budget);
                steps += 1;
                let cmd = Command::Decide {
                    decision: decision_id.0,
                    option,
                };
                match self.submit(seat, cmd) {
                    Some(msg) => self.observe(&[msg])?,
                    None => return Ok(()),
                }
                self.check_turn_inputs(Some(seat))?;
                continue;
            }
            // 2. Drive any open tactical battle whose active side belongs to a managed AI seat.
            if let Some((actor, view)) = self.open_battle_actor() {
                if steps >= self.limits.steps_per_window {
                    return Err(self.stall(StallKind::WindowSteps, Some(actor)));
                }
                let cmd = self
                    .seat_mut(actor)
                    .player
                    .next_battle_action(&view, budget);
                if let Some(cmd) = cmd {
                    steps += 1;
                    match self.submit(actor, cmd) {
                        Some(msg) => self.observe(&[msg])?,
                        None => return Ok(()),
                    }
                    self.check_turn_inputs(Some(actor))?;
                    continue;
                }
            }
            // 3. Normal overland planning. One unit per planning call, so a player that never
            // spends still runs out.
            if !budget.spend(1) {
                return Ok(());
            }
            let Some(cmd) = self.seat_mut(seat).player.next_command(budget) else {
                return Ok(());
            };
            if steps >= self.limits.steps_per_window {
                return Err(self.stall(StallKind::WindowSteps, Some(seat)));
            }
            steps += 1;
            match self.submit(seat, cmd) {
                Some(msg) => self.observe(&[msg])?,
                None => return Ok(()),
            }
            self.check_turn_inputs(Some(seat))?;
        }
    }

    pub(crate) fn open_decision(
        &self,
        seat: SeatId,
    ) -> Option<(DecisionId, mysteries_core::state::Decision)> {
        self.host
            .state()
            .decisions
            .iter()
            .find(|(_, d)| d.seat == seat)
            .map(|(id, d)| (*id, d.clone()))
    }

    pub(crate) fn open_battle_actor(
        &self,
    ) -> Option<(SeatId, mysteries_session::battle_view::BattleView)> {
        let s = self.host.state();
        for (id, b) in s.battles.iter() {
            let active = usize::from(b.active);
            let Some(wizard) = b.sides[active].wizard else {
                continue;
            };
            let Some(seat) = s.wizards.get(&wizard).map(|w| w.seat) else {
                continue;
            };
            if !self.seats.iter().any(|ai| ai.seat == seat) {
                continue;
            }
            // The view of *this* battle (): `battle_view` answers with the first battle by
            // ID, which starves a second battle the seat is also in.
            if let Some(bv) = battle_view_of(s, seat, *id) {
                return Some((seat, bv));
            }
        }
        None
    }

    pub(crate) fn submit(&mut self, seat: SeatId, cmd: Command) -> Option<HostMsg> {
        self.host.submit(seat, cmd).ok()
    }

    pub(crate) fn seat_mut(&mut self, seat: SeatId) -> &mut AiSeat<P> {
        self.seats
            .iter_mut()
            .find(|ai| ai.seat == seat)
            .expect("the runner only acts for seats it has players for")
    }

    /// Feeds every AI seat the batch the host just produced: one filtered patch and the events the
    /// seat may see, both taken against the state after the batch (`filter` diffs the batch's ops).
    pub(crate) fn observe(&mut self, msgs: &[HostMsg]) -> Result<(), RunError> {
        if msgs.is_empty() {
            return Ok(());
        }
        let ops = msgs
            .iter()
            .flat_map(|m| m.patch.ops.iter().cloned())
            .collect();
        let patch = Patch { ops };
        let events: Vec<Event> = msgs.iter().flat_map(|m| m.events.iter().cloned()).collect();
        let state = self.host.state();
        for ai in &mut self.seats {
            let scope = ViewScope::Seat(ai.seat);
            let view_patch = filter(&ai.prev, state, scope, &patch);
            let seen = filter_events(state, scope, &events);
            apply(&mut ai.prev, &view_patch);
            ai.player.observe(&seen, &view_patch)?;
        }
        Ok(())
    }
}
