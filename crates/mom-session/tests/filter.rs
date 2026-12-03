//! T-024a acceptance: the filtered patch keeps each seat's view current after every command
//! (property test), and no field of an entity outside vision reaches a seat's messages
//! (ADR-0320, ADR-0370).

use std::collections::BTreeMap;

use mom_core::debug::DebugOp;
use mom_core::patch::PatchOp;
use mom_core::state::{SeatController, TableKey, Unit};
use mom_core::{Command, GameState, Patch};
use mom_map::{FogLayer, LayerKey, MapState, TileRef};
use mom_session::filter::{apply, filter};
use mom_session::view::{project, SeatView, ViewScope};
use mom_session::{ControllerKind, SessionHost};
use mom_std::ids::{SeatId, WizardId};

const SEAT0: ViewScope = ViewScope::Seat(SeatId(0));
const SEAT1: ViewScope = ViewScope::Seat(SeatId(1));
const SCOPES: [ViewScope; 3] = [SEAT0, SEAT1, ViewScope::All];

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

fn index(s: &GameState, x: u16, y: u16) -> u32 {
    s.map.index(TileRef { plane: 0, x, y }).expect("on the map")
}

/// Applies a command and returns the patch it made, as the core records it.
fn run(s: &mut GameState, cmd: Command) -> Patch {
    s.apply(&cmd).expect("command accepted").patch
}

fn debug(s: &mut GameState, op: DebugOp) -> Patch {
    run(s, Command::Debug { op })
}

/// Applies core patch ops to the state and returns them as a patch, as undo and replay do.
fn write(s: &mut GameState, ops: Vec<PatchOp>) -> Patch {
    let patch = Patch { ops };
    patch.apply(s);
    patch
}

fn fog(s: &GameState, layer: FogLayer, seat: u8, index: u32, value: u32) -> PatchOp {
    let prev = s.map.fog(layer, seat, index).expect("seat and tile exist");
    PatchOp::Fog {
        layer,
        seat,
        index,
        value,
        prev,
    }
}

/// Seat `seat` sees a tile now, as a stamp leaves it: explored, visible, terrain remembered.
fn see(s: &mut GameState, seat: u8, x: u16, y: u16) -> Patch {
    let i = index(s, x, y);
    let terrain = s.map.get(LayerKey::Terrain, i).unwrap_or(0);
    let ops = vec![
        fog(s, FogLayer::Explored, seat, i, 1),
        fog(s, FogLayer::Remembered, seat, i, terrain),
        fog(s, FogLayer::Visible, seat, i, 1),
    ];
    write(s, ops)
}

fn unsee(s: &mut GameState, seat: u8, x: u16, y: u16) -> Patch {
    let i = index(s, x, y);
    let op = fog(s, FogLayer::Visible, seat, i, 0);
    write(s, vec![op])
}

fn set_terrain(s: &mut GameState, x: u16, y: u16, value: u32) -> Patch {
    let i = index(s, x, y);
    let prev = s.map.get(LayerKey::Terrain, i).unwrap_or(0);
    let op = PatchOp::Tile {
        layer: LayerKey::Terrain,
        index: i,
        value,
        prev,
    };
    write(s, vec![op])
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

/// Deterministic test-only generator for the property test.
struct Xorshift(u64);

impl Xorshift {
    fn below(&mut self, n: u64) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0 % n
    }

    fn tile(&mut self) -> (u16, u16) {
        (self.below(60) as u16, self.below(40) as u16)
    }
}

/// Filters `patch` into `view` and checks the result is the fresh projection.
fn step(view: &mut SeatView, s: &GameState, scope: ViewScope, patch: &Patch) {
    let filtered = filter(view, s, scope, patch);
    apply(view, &filtered);
    assert_eq!(*view, project(s, scope), "view drifted under {scope:?}");
}

#[test]
fn applying_filtered_patches_gives_the_fresh_projection_after_every_command() {
    for seed in [1_u64, 99, 4242] {
        let mut s = two_humans();
        let mut views: Vec<SeatView> = SCOPES.iter().map(|sc| project(&s, *sc)).collect();
        let mut rng = Xorshift(seed);
        let mut units: Vec<u32> = Vec::new();
        for _ in 0..300 {
            let patch = match rng.below(8) {
                0 => {
                    let (x, y) = rng.tile();
                    let patch = debug(&mut s, DebugOp::AddUnit { x, y });
                    units.extend(s.units.iter().last().map(|(id, _)| id.0));
                    patch
                }
                1 if !units.is_empty() => {
                    let unit = units[rng.below(units.len() as u64) as usize];
                    let dx = rng.below(3) as i8 - 1;
                    let dy = rng.below(3) as i8 - 1;
                    run(&mut s, Command::Move { unit, dx, dy })
                }
                2 => {
                    let wizard = wizard_of(&s, rng.below(2) as u32);
                    let gold = rng.below(1000) as i64;
                    debug(&mut s, DebugOp::SetWizardGold { wizard, gold })
                }
                3 => {
                    let seat = rng.below(2) as u32;
                    debug(&mut s, DebugOp::OpenTestDecision { seat })
                }
                4 => {
                    let (x, y) = rng.tile();
                    see(&mut s, rng.below(2) as u8, x, y)
                }
                5 => {
                    let (x, y) = rng.tile();
                    unsee(&mut s, rng.below(2) as u8, x, y)
                }
                6 => {
                    let (x, y) = rng.tile();
                    let value = rng.below(4) as u32;
                    set_terrain(&mut s, x, y, value)
                }
                _ => run(&mut s, Command::Roll { sides: 6 }),
            };
            for (view, scope) in views.iter_mut().zip(SCOPES) {
                step(view, &s, scope, &patch);
            }
        }
    }
}

#[test]
fn a_rival_gold_change_sends_nothing_to_a_seat() {
    let mut s = two_humans();
    let view = project(&s, SEAT0);
    let rival = wizard_of(&s, 1);
    let patch = debug(
        &mut s,
        DebugOp::SetWizardGold {
            wizard: rival,
            gold: 55,
        },
    );
    assert!(filter(&view, &s, SEAT0, &patch).ops.is_empty());
    assert!(!filter(&view, &s, ViewScope::All, &patch).ops.is_empty());
}

#[test]
fn a_unit_entering_sight_is_sent_and_leaving_sight_is_removed() {
    let mut s = two_humans();
    let mut view = project(&s, SEAT0);
    // Outside seat 0's sight: the spawn sends nothing.
    let spawn = run(&mut s, Command::Spawn { x: 10, y: 10 });
    step(&mut view, &s, SEAT0, &spawn);
    assert!(!view.entities.keys().any(|(t, _)| *t == TableKey::Units));

    // The fog change alone sends the unit row.
    let patch = see(&mut s, 0, 10, 10);
    step(&mut view, &s, SEAT0, &patch);
    assert!(view.entities.values().any(|row| *row == unit_row(10, 10)));

    // Sight lost again: the row is removed.
    let patch = unsee(&mut s, 0, 10, 10);
    step(&mut view, &s, SEAT0, &patch);
    assert!(!view.entities.keys().any(|(t, _)| *t == TableKey::Units));
}

#[test]
fn no_field_of_an_entity_outside_vision_appears_in_a_filtered_message() {
    let mut s = two_humans();
    let own_gold = 987_654_321_i64;
    let own = WizardId(wizard_of(&s, 0));
    let patches = [
        debug(
            &mut s,
            DebugOp::SetWizardGold {
                wizard: own.0,
                gold: own_gold,
            },
        ),
        run(&mut s, Command::Spawn { x: 10, y: 10 }),
        run(&mut s, Command::Spawn { x: 50, y: 30 }),
        see(&mut s, 0, 10, 10),
    ];

    let mut view = project(&s, SEAT1);
    let mut sent = Vec::new();
    for patch in &patches {
        let filtered = filter(&view, &s, SEAT1, patch);
        sent.extend(postcard::to_allocvec(&filtered).unwrap());
        apply(&mut view, &filtered);
    }
    let contains = |needle: &[u8]| sent.windows(needle.len()).any(|w| w == needle);
    assert!(!contains(&unit_row(50, 30)), "the far unit's row was sent");
    let gold = postcard::to_allocvec(&own_gold).unwrap();
    assert!(!contains(&gold), "seat 0's gold was sent to seat 1");
}
