//! T-024b acceptance: each seat receives only the events its scope may see, in their order
//! (architecture §7; WLD-04; ADR-0320, ADR-0370). Owner visibility resolves through the
//! wizard's seat in the state after the command.

use std::collections::BTreeMap;

use mom_core::patch::PatchOp;
use mom_core::state::SeatController;
use mom_core::{Command, Event, EventKind, GameState, Patch, Visibility};
use mom_map::{FogLayer, MapState, TileRef};
use mom_session::filter::filter_events;
use mom_session::view::ViewScope;
use mom_session::{ControllerKind, SessionHost};
use mom_std::ids::SeatId;

const SEAT0: ViewScope = ViewScope::Seat(SeatId(0));
const SEAT1: ViewScope = ViewScope::Seat(SeatId(1));

/// A 60 × 40 debug game with two seats, one wizard each, created through a host.
fn two_humans() -> GameState {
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

fn wizard_of(s: &GameState, seat: u32) -> u32 {
    s.wizards
        .iter()
        .find(|(_, w)| w.seat == SeatId(seat))
        .map(|(id, _)| id.0)
        .expect("seat has a wizard")
}

/// Seat `seat` sees the tile at `(x, y)` now, as a stamp leaves it: visible fog set.
fn see(s: &mut GameState, seat: u8, x: u16, y: u16) {
    let index = s.map.index(TileRef { plane: 0, x, y }).expect("on the map");
    let prev = s
        .map
        .fog(FogLayer::Visible, seat, index)
        .expect("seat exists");
    let patch = Patch {
        ops: vec![PatchOp::Fog {
            layer: FogLayer::Visible,
            seat,
            index,
            value: 1,
            prev,
        }],
    };
    patch.apply(s);
}

fn event(kind: EventKind, vis: Visibility, seq: u64) -> Event {
    Event {
        kind,
        turn: 1,
        seq,
        vis,
    }
}

/// One event of each visibility, plus a tile event on a tile only seat 0 sees, and an owner
/// event for each seat's wizard. Returned in a fixed order.
fn sample(s: &mut GameState) -> Vec<Event> {
    let (w0, w1) = (wizard_of(s, 0), wizard_of(s, 1));
    see(s, 0, 5, 5);
    vec![
        event(EventKind::TurnStarted { turn: 1 }, Visibility::All, 1),
        event(
            EventKind::WizardCreated {
                wizard: w0,
                seat: 0,
            },
            Visibility::Owner(mom_std::ids::WizardId(w0)),
            2,
        ),
        event(
            EventKind::WizardCreated {
                wizard: w1,
                seat: 1,
            },
            Visibility::Owner(mom_std::ids::WizardId(w1)),
            3,
        ),
        event(
            EventKind::Spawned {
                unit: 0,
                x: 5,
                y: 5,
            },
            Visibility::Tile {
                plane: 0,
                x: 5,
                y: 5,
            },
            4,
        ),
        event(EventKind::Rolled { sides: 6, value: 3 }, Visibility::All, 5),
    ]
}

fn kinds(events: &[Event]) -> Vec<u64> {
    events.iter().map(|e| e.seq).collect()
}

#[test]
fn a_seat_keeps_public_its_own_and_visible_tile_events_in_order() {
    let mut s = two_humans();
    let events = sample(&mut s);
    let kept = filter_events(&s, SEAT0, &events);
    assert_eq!(kinds(&kept), vec![1, 2, 4, 5]);
    assert_eq!(
        kept,
        vec![
            events[0].clone(),
            events[1].clone(),
            events[3].clone(),
            events[4].clone()
        ]
    );
}

#[test]
fn the_other_seat_keeps_only_public_and_its_own_events() {
    let mut s = two_humans();
    let events = sample(&mut s);
    // Seat 1 sees no tile at (5, 5): the Spawned event is dropped.
    assert_eq!(kinds(&filter_events(&s, SEAT1, &events)), vec![1, 3, 5]);
}

#[test]
fn the_observer_keeps_every_event() {
    let mut s = two_humans();
    let events = sample(&mut s);
    assert_eq!(filter_events(&s, ViewScope::All, &events), events);
}

#[test]
fn a_tile_seen_only_in_the_past_is_not_sent() {
    let mut s = two_humans();
    let events = sample(&mut s);
    // Seat 0 explored the tile but no longer sees it: remembered, not visible.
    let index = s
        .map
        .index(TileRef {
            plane: 0,
            x: 5,
            y: 5,
        })
        .unwrap();
    let patch = Patch {
        ops: vec![PatchOp::Fog {
            layer: FogLayer::Visible,
            seat: 0,
            index,
            value: 0,
            prev: 1,
        }],
    };
    patch.apply(&mut s);
    assert_eq!(kinds(&filter_events(&s, SEAT0, &events)), vec![1, 2, 5]);
}

#[test]
fn an_owner_event_for_a_wizard_that_does_not_exist_is_sent_only_to_the_observer() {
    let s = two_humans();
    let ghost = event(
        EventKind::TurnStarted { turn: 1 },
        Visibility::Owner(mom_std::ids::WizardId(999)),
        9,
    );
    let events = vec![ghost];
    assert!(filter_events(&s, SEAT0, &events).is_empty());
    assert!(filter_events(&s, SEAT1, &events).is_empty());
    assert_eq!(filter_events(&s, ViewScope::All, &events), events);
}
