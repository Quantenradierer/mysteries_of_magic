//! Hotseat (T-048, design): several local seats share one session host. Every seat keeps its own
//! view of the game and receives its own filtered patch stream, so no seat is sent another seat's
//! fog. A seat set to `auto` answers each of its decisions with the default, as a timeout would.
//! The handover screen and the swap of views are the UI's (T-048a).

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::vec::Vec;

use mysteries_core::{Command, Event, GameState};
use mysteries_std::ids::SeatId;

use crate::filter::{apply, filter, filter_batch_events, ViewPatch};
use crate::host::SessionHost;
use crate::view::{project, SeatView, ViewScope};
use crate::{ControllerKind, HostMsg, SessionError};

/// One accepted input, as one seat receives it: the seat's own filtered events and patch.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct LocalBatch {
    pub seat: SeatId,
    pub seq: u64,
    pub events: Vec<Event>,
    pub patch: ViewPatch,
    pub hash: u64,
}

/// A `core.sequential` host with several local seats, each with its own view.
pub struct HotseatSession {
    host: SessionHost,
    views: BTreeMap<SeatId, SeatView>,
    auto: BTreeSet<SeatId>,
    /// A Core game (T-851): the end of turn also answers the windows its phases open, as the
    /// single-player session does, so the turn ends without a window screen.
    through_windows: bool,
}

impl HotseatSession {
    /// A session over the given state and controllers. Every seat that is not `Empty` gets a view.
    pub fn new(state: GameState, kinds: BTreeMap<SeatId, ControllerKind>) -> Self {
        let views = kinds
            .iter()
            .filter(|(_, kind)| **kind != ControllerKind::Empty)
            .map(|(seat, _)| (*seat, project(&state, ViewScope::Seat(*seat))))
            .collect();
        Self {
            host: SessionHost::sequential(state, kinds),
            views,
            auto: BTreeSet::new(),
            through_windows: false,
        }
    }

    /// A session over a host that is already set up (T-851): a Core game with its pipeline and
    /// setup commands applied. Every seat that is not `Empty` gets a view.
    pub fn from_host(host: SessionHost) -> Self {
        let views = host
            .controllers()
            .iter()
            .filter(|(_, kind)| **kind != ControllerKind::Empty)
            .map(|(seat, _)| (*seat, project(host.state(), ViewScope::Seat(*seat))))
            .collect();
        Self {
            host,
            views,
            auto: BTreeSet::new(),
            through_windows: true,
        }
    }

    pub fn host(&self) -> &SessionHost {
        &self.host
    }

    /// The seat's view, or `None` for a seat with no controller.
    pub fn view(&self, seat: SeatId) -> Option<&SeatView> {
        self.views.get(&seat)
    }

    pub fn is_auto(&self, seat: SeatId) -> bool {
        self.auto.contains(&seat)
    }

    /// A command from a seat. Its batches come first, then those of any decision an `auto` seat
    /// answered after it.
    pub fn submit(&mut self, seat: SeatId, cmd: Command) -> Result<Vec<LocalBatch>, SessionError> {
        let msg = self.host.submit(seat, cmd)?;
        Ok(self.after(&msg))
    }

    /// Submits a command from a player seat (such as a remote WebRTC peer), enforcing the
    /// player command allow-list (`SessionHost::submit_player`, design).
    pub fn submit_player(
        &mut self,
        seat: SeatId,
        cmd: Command,
    ) -> Result<Vec<LocalBatch>, SessionError> {
        let msg = self.host.submit_player(seat, cmd)?;
        Ok(self.after(&msg))
    }

    /// The seat has ended its turn. When that closes the turn, the end of turn runs at once.
    pub fn turn_ready(&mut self, seat: SeatId) -> Result<Vec<LocalBatch>, SessionError> {
        let msgs = self.host.turn_ready_msgs(seat)?;
        let mut out = Vec::new();
        for msg in &msgs {
            out.extend(self.after(msg));
        }
        if self.host.end_of_turn_due() {
            out.extend(self.run_end_of_turn()?);
        }
        Ok(out)
    }

    /// Runs the end of turn once every acting seat is ready. Each batch is filtered against the
    /// state as it stood right after its own step (), so an event of a battle fought and
    /// finished inside the end of turn is not filtered against the later state that no longer
    /// holds it.
    pub fn run_end_of_turn(&mut self) -> Result<Vec<LocalBatch>, SessionError> {
        let run = if self.through_windows {
            self.host.run_end_of_turn_through_windows_detailed()
        } else {
            self.host.run_end_of_turn_detailed()
        };
        match run {
            Ok(msgs) => {
                let mut out = Vec::new();
                for (msg, state) in &msgs {
                    out.extend(self.broadcast_with(state, msg));
                }
                out.extend(self.answer_auto());
                Ok(out)
            }
            Err(error) => {
                // A phase the core refused may have changed the state before it stopped.
                self.resync();
                Err(error)
            }
        }
    }

    /// The host gives up on a seat: its open decisions take their defaults and the seat is ready.
    pub fn timeout(&mut self, seat: SeatId) -> Result<Vec<LocalBatch>, SessionError> {
        let msgs = self.host.timeout_msgs(seat)?;
        let mut out = Vec::new();
        for msg in &msgs {
            out.extend(self.after(msg));
        }
        if self.host.end_of_turn_due() {
            out.extend(self.run_end_of_turn()?);
        }
        Ok(out)
    }

    /// Sets or clears a seat's `auto` setting. Turning it on answers the seat's open decisions now.
    pub fn set_auto(&mut self, seat: SeatId, on: bool) -> Result<Vec<LocalBatch>, SessionError> {
        match self.host.controllers().get(&seat) {
            None => return Err(SessionError::UnknownSeat(seat.0)),
            Some(ControllerKind::Empty) => return Err(SessionError::SeatEmpty(seat.0)),
            Some(_) => {}
        }
        if on {
            self.auto.insert(seat);
        } else {
            self.auto.remove(&seat);
        }
        Ok(self.answer_auto())
    }

    /// The batches of one accepted input, then the auto answers it opened.
    fn after(&mut self, msg: &HostMsg) -> Vec<LocalBatch> {
        let mut out = self.broadcast(msg);
        out.extend(self.answer_auto());
        out
    }

    /// Answers open decisions of `auto` seats with their defaults, one `Decide` at a time, until
    /// none is left. A refused answer stops the loop, so the decision stays open for the seat.
    fn answer_auto(&mut self) -> Vec<LocalBatch> {
        let mut out = Vec::new();
        loop {
            let open = self
                .host
                .state()
                .decisions
                .iter()
                .find(|(_, d)| self.auto.contains(&d.seat))
                .map(|(id, d)| (id.0, d.seat, d.default.clone()));
            let Some((decision, seat, option)) = open else {
                break;
            };
            match self.host.submit(seat, Command::Decide { decision, option }) {
                Ok(msg) => out.extend(self.broadcast(&msg)),
                Err(_) => break,
            }
        }
        out
    }

    /// Filters one accepted input for every seat, and advances each seat's view past it.
    fn broadcast(&mut self, msg: &HostMsg) -> Vec<LocalBatch> {
        let Self { host, views, .. } = self;
        let state = host.state();
        broadcast_into(views, state, msg)
    }

    /// `broadcast` against a state the caller holds instead of the host's current one ():
    /// the end of turn filters each batch against the state its own step produced.
    fn broadcast_with(&mut self, state: &GameState, msg: &HostMsg) -> Vec<LocalBatch> {
        let Self { views, .. } = self;
        broadcast_into(views, state, msg)
    }

    /// Rebuilds every seat's view from the state, for a path that gave no per-input batches.
    fn resync(&mut self) {
        let state = self.host.state();
        for (seat, view) in self.views.iter_mut() {
            *view = project(state, ViewScope::Seat(*seat));
        }
    }
}

/// One message filtered for every view: each view advances past its own filtered patch.
fn broadcast_into(
    views: &mut BTreeMap<SeatId, SeatView>,
    state: &GameState,
    msg: &HostMsg,
) -> Vec<LocalBatch> {
    let mut out = Vec::with_capacity(views.len());
    for (&seat, view) in views.iter_mut() {
        let scope = ViewScope::Seat(seat);
        let patch = filter(view, state, scope, &msg.patch);
        let events = filter_batch_events(view, state, scope, &msg.events);
        apply(view, &patch);
        out.push(LocalBatch {
            seat,
            seq: msg.seq,
            events,
            patch,
            hash: msg.hash,
        });
    }
    out
}
