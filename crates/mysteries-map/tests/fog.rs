//! T-011 acceptance tests in unit form: AT-WLD-04 (unexplored is unknown, last-seen terrain is
//! kept after a tile is left), vision discs on a wrapped edge, and per-seat fog bounds.

use crate::common::t;
use mysteries_map::{FogLayer, MapError, MapState, PlaneDef};

fn map(seats: u8) -> MapState {
    let plane = PlaneDef {
        id: 0,
        key: "test:plane/main".into(),
        width: 60,
        height: 40,
        wrap_x: true,
        wrap_y: false,
        temporary: false,
    };
    MapState::with_seats(vec![plane], seats).unwrap()
}

/// Mark one tile as seen by a seat, the way `stamp_vision` will: explored, visible and
/// remembered terrain set to the current terrain.
fn see(m: &mut MapState, seat: u8, index: u32) {
    let terrain = m.get(mysteries_map::LayerKey::Terrain, index).unwrap();
    m.write_fog(FogLayer::Explored, seat, index, 1).unwrap();
    m.write_fog(FogLayer::Visible, seat, index, 1).unwrap();
    m.write_fog(FogLayer::Remembered, seat, index, terrain)
        .unwrap();
}

/// AT-WLD-04 (unit form): unexplored tiles report unknown.
#[test]
fn unexplored_tiles_are_unknown_for_every_seat() {
    let m = map(2);
    assert_eq!(m.seen_terrain(0, 5), None);
    assert_eq!(m.seen_terrain(1, 5), None);
}

/// AT-WLD-04 (unit form): a tile seen and then left keeps the terrain it had when last seen,
/// even after the terrain changes.
#[test]
fn a_tile_left_shows_the_terrain_it_had_when_last_seen() {
    let mut m = map(2);
    m.write(mysteries_map::LayerKey::Terrain, 5, 3).unwrap();
    see(&mut m, 0, 5);
    assert_eq!(
        m.seen_terrain(0, 5),
        Some(3),
        "visible tiles show current terrain"
    );

    m.write_fog(FogLayer::Visible, 0, 5, 0).unwrap();
    m.write(mysteries_map::LayerKey::Terrain, 5, 7).unwrap();
    assert_eq!(
        m.seen_terrain(0, 5),
        Some(3),
        "left tile shows last-seen terrain"
    );
    assert_eq!(m.seen_terrain(1, 5), None, "other seats have not seen it");
}

#[test]
fn fog_is_per_seat_and_returns_the_previous_bit() {
    let mut m = map(2);
    assert_eq!(m.write_fog(FogLayer::Explored, 1, 9, 1), Ok(0));
    assert_eq!(m.write_fog(FogLayer::Explored, 1, 9, 1), Ok(1));
    assert_eq!(m.fog(FogLayer::Explored, 0, 9), Some(0));
    assert_eq!(m.fog(FogLayer::Explored, 1, 9), Some(1));
}

#[test]
fn fog_writes_are_bounded_by_seat_slots_and_value_width() {
    let mut m = map(2);
    assert_eq!(
        m.write_fog(FogLayer::Visible, 2, 0, 1),
        Err(MapError::OutOfBounds)
    );
    assert_eq!(
        m.write_fog(FogLayer::Explored, 0, 0, 2),
        Err(MapError::ValueWidth),
        "explored and visible are single bits"
    );
    assert_eq!(
        m.write_fog(FogLayer::Remembered, 0, 0, 300),
        Err(MapError::ValueWidth),
        "remembered terrain is a u8"
    );
    assert_eq!(m.fog(FogLayer::Remembered, 0, 0), Some(0));
    assert!(
        MapState::with_seats(map(0).planes, 33).is_err(),
        "at most 32 seats"
    );
}

/// Vision on a wrapped edge: a square at x = 0 with radius 2 reaches x = 58, 59 and 1, 2.
#[test]
fn vision_disc_wraps_east_west() {
    let m = map(1);
    let disc = m.disc(t(0, 0, 5), 2);
    for x in [58u16, 59, 0, 1, 2] {
        assert!(disc.contains(&t(0, x, 5)), "x = {x} is in the disc");
    }
    assert!(!disc.contains(&t(0, 57, 5)));
    assert!(!disc.contains(&t(0, 3, 5)));
    assert!(disc.contains(&t(0, 0, 3)) && disc.contains(&t(0, 0, 7)));
    assert!(
        !disc.contains(&t(0, 2, 7)),
        "corner outside the radius is excluded"
    );
}

/// WLD-04: sight is the Chebyshev square, diagonals included. A radius-2 square at (10, 10)
/// covers all 25 tiles of the 5 × 5 block and nothing beyond it.
#[test]
fn vision_square_includes_diagonals() {
    let m = map(1);
    let sq = m.square(t(0, 10, 10), 2);
    assert_eq!(sq.len(), 25, "the whole 5 × 5 square");
    for dy in -2i32..=2 {
        for dx in -2i32..=2 {
            assert!(
                sq.contains(&t(0, (10 + dx) as u16, (10 + dy) as u16)),
                "tile ({}, {}) is in the square",
                10 + dx,
                10 + dy
            );
        }
    }
    assert!(!sq.contains(&t(0, 13, 10)), "one step past the edge");
    assert!(!sq.contains(&t(0, 10, 13)), "one step past the edge");
    assert!(
        !sq.contains(&t(0, 13, 13)),
        "the diagonal corner is excluded"
    );
}

/// The square wraps east–west like the disc does.
#[test]
fn vision_square_wraps_east_west() {
    let m = map(1);
    let sq = m.square(t(0, 0, 5), 2);
    for x in [58u16, 59, 0, 1, 2] {
        assert!(sq.contains(&t(0, x, 5)), "x = {x} is in the square");
    }
    assert!(!sq.contains(&t(0, 57, 5)));
    assert!(!sq.contains(&t(0, 3, 5)));
}

/// No north-south wrap: a disc on the top row does not reach the bottom row.
#[test]
fn vision_disc_does_not_wrap_north_south() {
    let m = map(1);
    let disc = m.disc(t(0, 10, 0), 3);
    assert!(disc.iter().all(|tile| tile.y <= 3));
    assert!(disc.contains(&t(0, 10, 0)));
}

#[test]
fn a_huge_radius_on_a_small_plane_stays_on_the_map() {
    let plane = PlaneDef {
        id: 0,
        key: "test:plane/tiny".into(),
        width: 3,
        height: 3,
        wrap_x: true,
        wrap_y: false,
        temporary: false,
    };
    let m = MapState::with_seats(vec![plane], 1).unwrap();
    let disc = m.disc(t(0, 1, 1), 10);
    assert!(disc.iter().all(|tile| tile.x < 3 && tile.y < 3));
    assert_eq!(disc.len(), 9, "every tile of the plane, each once");
}
