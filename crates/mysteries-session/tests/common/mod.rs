//! Helpers shared by the mysteries-session integration tests (one binary, see `tests/main.rs`).
//! Each is defined once here; the bodies are the ones the former test files used, unchanged.
//! Test-specific helpers (hosts, controllers, game setups) stay in their own file.

use std::collections::BTreeMap;

use mysteries_core::state::SeatController;
use mysteries_core::{Command, GameState};
use mysteries_map::MapState;
use mysteries_session::pipeline::PhaseDef;
use mysteries_session::view::ViewScope;
use mysteries_session::{ControllerKind, Input, SessionHost};
use mysteries_std::ids::SeatId;

pub const SEAT0: ViewScope = ViewScope::Seat(SeatId(0));
pub const SEAT1: ViewScope = ViewScope::Seat(SeatId(1));
pub const NOOP: &str = "test:phase/noop";
pub const COUNTER: &str = "test:phase/counter";

pub fn seat(n: u32) -> SeatId {
    SeatId(n)
}

pub fn controllers(kinds: &[(u32, ControllerKind)]) -> BTreeMap<SeatId, ControllerKind> {
    kinds.iter().map(|(s, k)| (seat(*s), *k)).collect()
}

pub fn fresh_state() -> GameState {
    GameState::new_debug(7, 60, 40)
}

pub fn spawn(x: u16) -> Command {
    Command::Spawn { x, y: 0 }
}

/// The base list of the test content (`test:turnPipeline/core`, data/test-content/content).
pub fn base() -> Vec<PhaseDef> {
    vec![
        PhaseDef {
            id: NOOP.into(),
            rule: "test:noop".into(),
            window: false,
            before: None,
            after: None,
        },
        PhaseDef {
            id: COUNTER.into(),
            rule: "test:counter".into(),
            window: false,
            before: None,
            after: None,
        },
    ]
}

/// Both acting seats end their turn; the pipeline is then due.
pub fn end_turns(host: &mut SessionHost) {
    host.turn_ready(seat(0)).unwrap();
    host.turn_ready(seat(1)).unwrap();
}

pub fn phase_ids(host: &SessionHost) -> Vec<String> {
    host.log()
        .iter()
        .filter_map(|entry| match &entry.input {
            Input::Command {
                cmd: Command::SysPhase { phase, .. },
            } => Some(phase.clone()),
            _ => None,
        })
        .collect()
}

/// A 60 × 40 debug game with two seats, one wizard each, created through a host.
pub fn two_humans() -> GameState {
    let mut state = GameState::new_debug(7, 60, 40);
    state.map = MapState::with_seats(state.map.planes.clone(), 2).unwrap();
    let kinds: BTreeMap<SeatId, ControllerKind> = [
        (SeatId(0), ControllerKind::Local),
        (SeatId(1), ControllerKind::Remote),
    ]
    .into_iter()
    .collect();
    let mut host = SessionHost::sequential(state, kinds);
    for (s, controller) in [
        (0, SeatController::LocalHuman),
        (1, SeatController::RemoteHuman),
    ] {
        let seat = SeatId(s);
        host.submit(seat, Command::SetSeat { seat, controller })
            .unwrap();
        host.submit(seat, Command::CreateWizard { seat }).unwrap();
    }
    host.state().clone()
}

pub fn wizard_of(s: &GameState, seat: u32) -> u32 {
    s.wizards
        .iter()
        .find(|(_, w)| w.seat == SeatId(seat))
        .map(|(id, _)| id.0)
        .expect("seat has a wizard")
}
