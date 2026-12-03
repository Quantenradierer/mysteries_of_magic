//! T-024 acceptance: a seat's view holds only what it may see. Wizard gold and other seats'
//! prompts stay private, and units outside a seat's vision never reach its projection
//! (AT-MP-03 groundwork).

use std::collections::BTreeMap;

use mom_core::debug::DebugOp;
use mom_core::patch::PatchOp;
use mom_core::state::{SeatController, TableKey, Unit, Wizard};
use mom_core::{Command, GameState, Patch};
use mom_map::{FogLayer, LayerKey, MapState, TileRef};
use mom_session::view::{project, SeatView, ViewScope};
use mom_session::{ControllerKind, SessionHost};
use mom_std::ids::{SeatId, WizardId};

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
        host.submit(
            SeatId(s),
            Command::SetSeat {
                seat: SeatId(s),
                controller,
            },
        )
        .unwrap();
        host.submit(SeatId(s), Command::CreateWizard { seat: SeatId(s) })
            .unwrap();
    }
    host.state().clone()
}

/// The wizard a seat was given at setup.
fn wizard_of(s: &GameState, seat: u32) -> u32 {
    s.wizards
        .iter()
        .find(|(_, w)| w.seat == SeatId(seat))
        .map(|(id, _)| id.0)
        .expect("seat has a wizard")
}

fn tile(s: &GameState, x: u16, y: u16) -> u32 {
    s.map
        .index(TileRef { plane: 0, x, y })
        .expect("tile on the map")
}

fn run(s: &mut GameState, cmd: Command) {
    s.apply(&cmd).expect("command accepted");
}

/// Writes one core patch op to the state, as undo and replay do.
fn write(s: &mut GameState, op: PatchOp) {
    Patch { ops: vec![op] }.apply(s);
}

fn set_fog(s: &mut GameState, layer: FogLayer, seat: u8, index: u32, value: u32) {
    let prev = s.map.fog(layer, seat, index).expect("seat and tile exist");
    write(
        s,
        PatchOp::Fog {
            layer,
            seat,
            index,
            value,
            prev,
        },
    );
}

/// Seat `seat` sees a tile now, as a stamp would leave it: explored, visible, and the terrain
/// remembered.
fn see(s: &mut GameState, seat: u8, x: u16, y: u16) {
    let i = tile(s, x, y);
    let terrain = s.map.get(LayerKey::Terrain, i).unwrap_or(0);
    set_fog(s, FogLayer::Explored, seat, i, 1);
    set_fog(s, FogLayer::Remembered, seat, i, terrain);
    set_fog(s, FogLayer::Visible, seat, i, 1);
}

fn unsee(s: &mut GameState, seat: u8, x: u16, y: u16) {
    let i = tile(s, x, y);
    set_fog(s, FogLayer::Visible, seat, i, 0);
}

fn set_terrain(s: &mut GameState, x: u16, y: u16, value: u32) {
    let index = tile(s, x, y);
    let prev = s.map.get(LayerKey::Terrain, index).unwrap_or(0);
    write(
        s,
        PatchOp::Tile {
            layer: LayerKey::Terrain,
            index,
            value,
            prev,
        },
    );
}

fn terrain_at(view: &SeatView, s: &GameState, x: u16, y: u16) -> Option<u32> {
    view.terrain.get(&tile(s, x, y)).copied()
}

/// The postcard bytes of a unit row, as the view stores it.
fn unit_row(x: u16, y: u16) -> Vec<u8> {
    postcard::to_allocvec(&Unit {
        x,
        y,
        c: Default::default(),
    })
    .unwrap()
}

fn contains(haystack: &[u8], needle: &[u8]) -> bool {
    haystack.windows(needle.len()).any(|w| w == needle)
}

/// The postcard bytes of everything a view holds, in order.
fn bytes_of(view: &SeatView) -> Vec<u8> {
    let mut out = Vec::new();
    for ((table, key), row) in &view.entities {
        out.extend(postcard::to_allocvec(table).unwrap());
        out.extend(key);
        out.extend(row);
    }
    out
}

#[test]
fn a_seat_sees_its_own_gold_and_not_the_gold_of_other_seats() {
    let mut s = two_humans();
    let own = wizard_of(&s, 0);
    run(
        &mut s,
        Command::Debug {
            op: DebugOp::SetWizardGold {
                wizard: own,
                gold: 42,
            },
        },
    );
    let key = (
        TableKey::Wizards,
        postcard::to_allocvec(&WizardId(own)).unwrap(),
    );
    let gold_in = |view: &SeatView| -> i64 {
        let w: Wizard = postcard::from_bytes(&view.entities[&key]).unwrap();
        w.gold
    };
    assert_eq!(gold_in(&project(&s, SEAT0)), 42);
    assert_eq!(
        gold_in(&project(&s, SEAT1)),
        0,
        "rival reserves are stripped"
    );
    assert_eq!(gold_in(&project(&s, ViewScope::All)), 42);
}

#[test]
fn decisions_are_projected_only_to_the_seat_that_answers_them() {
    let mut s = two_humans();
    run(
        &mut s,
        Command::Debug {
            op: DebugOp::OpenTestDecision { seat: 0 },
        },
    );
    let has_decision = |view: &SeatView| {
        view.entities
            .keys()
            .any(|(table, _)| *table == TableKey::Decisions)
    };
    assert!(has_decision(&project(&s, SEAT0)));
    assert!(!has_decision(&project(&s, SEAT1)));
    assert!(has_decision(&project(&s, ViewScope::All)));
}

#[test]
fn a_seat_never_receives_entities_outside_its_vision() {
    let mut s = two_humans();
    let (near, far) = ((10, 10), (50, 30));
    let gold = 987_654_321_i64;
    let own_gold = wizard_of(&s, 0);
    run(
        &mut s,
        Command::Debug {
            op: DebugOp::SetWizardGold {
                wizard: own_gold,
                gold,
            },
        },
    );
    run(
        &mut s,
        Command::Spawn {
            x: near.0,
            y: near.1,
        },
    );
    run(&mut s, Command::Spawn { x: far.0, y: far.1 });
    see(&mut s, 0, near.0, near.1);

    let seat1 = bytes_of(&project(&s, SEAT1));
    let seat0 = bytes_of(&project(&s, SEAT0));
    assert!(
        !contains(&seat1, &unit_row(far.0, far.1)),
        "seat 1 holds no unit outside its vision"
    );
    assert!(
        !contains(&seat1, &postcard::to_allocvec(&gold).unwrap()),
        "seat 1 holds no gold of seat 0"
    );
    assert!(
        contains(&seat0, &unit_row(near.0, near.1)),
        "seat 0 holds the unit it can see (so the check above is not vacuous)"
    );

    see(&mut s, 1, far.0, far.1);
    assert!(
        contains(&bytes_of(&project(&s, SEAT1)), &unit_row(far.0, far.1)),
        "a unit enters the view when its tile is seen"
    );
}

#[test]
fn terrain_is_current_on_visible_tiles_and_last_seen_once_out_of_sight() {
    let mut s = two_humans();
    set_terrain(&mut s, 10, 10, 3);
    see(&mut s, 0, 10, 10);
    assert_eq!(terrain_at(&project(&s, SEAT0), &s, 10, 10), Some(3));
    assert_eq!(
        terrain_at(&project(&s, SEAT1), &s, 10, 10),
        None,
        "unexplored"
    );

    unsee(&mut s, 0, 10, 10);
    set_terrain(&mut s, 10, 10, 5);
    assert_eq!(
        terrain_at(&project(&s, SEAT0), &s, 10, 10),
        Some(3),
        "remembered terrain, not the current one"
    );
    assert_eq!(
        terrain_at(&project(&s, ViewScope::All), &s, 10, 10),
        Some(5)
    );
}

#[test]
fn the_observer_scope_sees_every_unit_and_every_tile() {
    let mut s = two_humans();
    run(&mut s, Command::Spawn { x: 50, y: 30 });
    let all = project(&s, ViewScope::All);
    assert!(contains(&bytes_of(&all), &unit_row(50, 30)));
    assert_eq!(all.terrain.len() as u32, s.map.total_tiles());
}
