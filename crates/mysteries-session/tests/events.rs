//! T-024b acceptance: each seat receives only the events its scope may see, in their order
//! (architecture §7; WLD-04; design, design). Owner visibility resolves through the
//! wizard's seat in the state after the command.

use crate::common::{two_humans, wizard_of, SEAT0, SEAT1};

use mysteries_core::patch::PatchOp;
use mysteries_core::{Event, EventKind, GameState, Patch, Visibility};
use mysteries_map::{FogLayer, TileRef};
use mysteries_session::filter::filter_events;
use mysteries_session::view::ViewScope;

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
            Visibility::Owner(mysteries_std::ids::WizardId(w0)),
            2,
        ),
        event(
            EventKind::WizardCreated {
                wizard: w1,
                seat: 1,
            },
            Visibility::Owner(mysteries_std::ids::WizardId(w1)),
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
        Visibility::Owner(mysteries_std::ids::WizardId(999)),
        9,
    );
    let events = vec![ghost];
    assert!(filter_events(&s, SEAT0, &events).is_empty());
    assert!(filter_events(&s, SEAT1, &events).is_empty());
    assert_eq!(filter_events(&s, ViewScope::All, &events), events);
}

#[test]
fn filter_batch_events_keeps_battle_started_and_ended_when_attacking_unit_dies_in_same_command() {
    let mut s = two_humans();
    let w0 = s
        .wizards
        .iter()
        .find(|(_, w)| w.seat == mysteries_std::ids::SeatId(0))
        .map(|(id, _)| *id)
        .unwrap();
    let unit_id = mysteries_core::tx::transact(&mut s, |tx| {
        let u = tx.create_unit(mysteries_core::state::Unit {
            x: 4,
            y: 5,
            c: Default::default(),
            owner: Some(w0),
            moves_left: 2,
        });
        mysteries_core::units::stamp_wizard(tx, w0)?;
        Ok::<_, mysteries_core::Reject>(u)
    })
    .unwrap()
    .0;
    // Before the command, Seat 0 owns `unit_id` at (4, 5) adjacent to (5, 5), and no battle exists.
    let prev = mysteries_session::view::project(&s, SEAT0);

    // Simulate the command wiping out `unit_id` and clearing fog visibility on (5, 5).
    mysteries_core::tx::transact(&mut s, |tx| {
        tx.remove::<mysteries_core::state::Unit>(&unit_id);
        mysteries_core::units::stamp_wizard(tx, w0)?;
        Ok::<_, mysteries_core::Reject>(())
    })
    .unwrap();

    let events = vec![
        event(
            EventKind::BattleStarted {
                battle: 1,
                x: 5,
                y: 5,
            },
            Visibility::Tile {
                plane: 0,
                x: 5,
                y: 5,
            },
            1,
        ),
        event(
            EventKind::BattleEnded {
                battle: 1,
                winner: None,
                losses: [0, 1],
                casualties: [Vec::new(), Vec::new()],
                experience: Vec::new(),
                fame: 0,
                gold: 0,
                mana: 0,
                items: 0,
            },
            Visibility::Tile {
                plane: 0,
                x: 5,
                y: 5,
            },
            2,
        ),
    ];

    // Seat 0 lost its unit at (4, 5) near (5, 5), so it must still see BattleStarted and BattleEnded.
    assert_eq!(
        kinds(&mysteries_session::filter::filter_batch_events(
            &prev, &s, SEAT0, &events
        )),
        vec![1, 2]
    );
    // Seat 1 had no unit near (5, 5) and cannot see the tile, so it sees neither.
    let prev1 = mysteries_session::view::project(&s, SEAT1);
    assert!(mysteries_session::filter::filter_batch_events(&prev1, &s, SEAT1, &events).is_empty());
}

#[test]
fn filter_batch_events_keeps_battle_events_when_own_city_at_tile_was_lost() {
    use mysteries_core::state::{City, Components, OWNER};
    use mysteries_std::ids::CityId;
    use mysteries_std::value::Value;

    let mut s = two_humans();
    let w0 = s
        .wizards
        .iter()
        .find(|(_, w)| w.seat == mysteries_std::ids::SeatId(0))
        .map(|(id, _)| *id)
        .unwrap();
    let mut c = Components::new();
    c.insert(OWNER.into(), Value::Int(i64::from(w0.0)));
    c.insert(mysteries_core::units::PLANE.into(), Value::Int(0));
    let city_id = CityId(9001);
    mysteries_core::tx::transact(&mut s, |tx| {
        tx.insert(city_id, City { x: 5, y: 5, c });
        let scout = tx.create_unit(mysteries_core::state::Unit {
            x: 5,
            y: 5,
            c: Default::default(),
            owner: Some(w0),
            moves_left: 0,
        });
        mysteries_core::units::stamp_wizard(tx, w0)?;
        tx.remove::<mysteries_core::state::Unit>(&scout);
        Ok::<_, mysteries_core::Reject>(())
    })
    .unwrap();

    let prev = mysteries_session::view::project(&s, SEAT0);

    // City is destroyed in the same batch that opened and closed the battle, clearing fog sight.
    mysteries_core::tx::transact(&mut s, |tx| {
        tx.remove::<City>(&city_id);
        mysteries_core::units::stamp_wizard(tx, w0)?;
        Ok::<_, mysteries_core::Reject>(())
    })
    .unwrap();

    let events = vec![
        event(
            EventKind::BattleStarted {
                battle: 7,
                x: 5,
                y: 5,
            },
            Visibility::Tile {
                plane: 0,
                x: 5,
                y: 5,
            },
            1,
        ),
        event(
            EventKind::BattleEnded {
                battle: 7,
                winner: None,
                losses: [0, 0],
                casualties: [Vec::new(), Vec::new()],
                experience: Vec::new(),
                fame: 0,
                gold: 0,
                mana: 0,
                items: 0,
            },
            Visibility::Tile {
                plane: 0,
                x: 5,
                y: 5,
            },
            2,
        ),
    ];

    assert_eq!(
        kinds(&mysteries_session::filter::filter_batch_events(
            &prev, &s, SEAT0, &events
        )),
        vec![1, 2]
    );
}
