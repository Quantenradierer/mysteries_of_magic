//! T-010 acceptance tests: wrap and steps (AT-WLD-02), indexing round trips, size limits,
//! and a full-size two-plane map that allocates and hashes.

use mom_map::{LayerKey, MapError, MapState, PlaneDef, TileRef};

fn plane(id: u8, width: u16, height: u16) -> PlaneDef {
    PlaneDef {
        id,
        key: alloc_key(id),
        width,
        height,
        wrap_x: true,
        wrap_y: false,
        temporary: false,
    }
}

fn alloc_key(id: u8) -> String {
    format!("test:plane/{id}")
}

fn t(plane: u8, x: u16, y: u16) -> TileRef {
    TileRef { plane, x, y }
}

/// AT-WLD-02 at unit level: east from x = 59 on a 60-wide plane wraps to 0; north from y = 0
/// is refused.
#[test]
fn east_wraps_and_north_edge_is_refused() {
    let map = MapState::new(vec![plane(0, 60, 40)]).unwrap();
    assert_eq!(map.step(t(0, 59, 0), 1, 0), Some(t(0, 0, 0)));
    assert_eq!(map.step(t(0, 0, 0), -1, 0), Some(t(0, 59, 0)));
    assert_eq!(map.step(t(0, 5, 0), 0, -1), None);
    assert_eq!(map.step(t(0, 5, 39), 0, 1), None);
}

#[test]
fn wrap_applies_per_plane_and_per_axis() {
    let mut p = plane(0, 10, 10);
    p.wrap_x = false;
    p.wrap_y = true;
    let map = MapState::new(vec![p]).unwrap();
    assert_eq!(map.step(t(0, 9, 4), 1, 0), None, "x does not wrap");
    assert_eq!(map.step(t(0, 0, 0), 0, -1), Some(t(0, 0, 9)), "y wraps");
}

#[test]
fn large_steps_wrap_and_negative_steps_wrap() {
    let map = MapState::new(vec![plane(0, 60, 40)]).unwrap();
    assert_eq!(map.step(t(0, 3, 3), 120, 0), Some(t(0, 3, 3)));
    assert_eq!(map.step(t(0, 3, 3), -61, 0), Some(t(0, 2, 3)));
    assert_eq!(map.step(t(0, 3, 3), i32::MAX, i32::MIN), None);
}

#[test]
fn neighbours_honour_wrap() {
    let map = MapState::new(vec![plane(0, 60, 40)]).unwrap();
    let n = map.neighbours(t(0, 0, 0));
    assert!(n.contains(&t(0, 59, 0)), "west wraps");
    assert!(!n.iter().any(|tile| tile.y == 39), "no north wrap");
    assert_eq!(n.len(), 5, "three northern neighbours are off the map");
    assert_eq!(map.neighbours(t(0, 30, 20)).len(), 8);
}

/// Index round trips for one, two and three planes of different sizes, and the index is
/// dense: every index from 0 to the total is one tile.
#[test]
fn index_round_trips_for_one_two_and_three_planes() {
    let sets: [&[(u16, u16)]; 3] = [
        &[(60, 40)],
        &[(60, 40), (17, 5)],
        &[(60, 40), (1, 1), (240, 160)],
    ];
    for sizes in sets {
        let planes: Vec<PlaneDef> = sizes
            .iter()
            .enumerate()
            .map(|(i, &(w, h))| plane(i as u8, w, h))
            .collect();
        let map = MapState::new(planes.clone()).unwrap();
        assert_eq!(
            map.total_tiles(),
            sizes
                .iter()
                .map(|&(w, h)| u32::from(w) * u32::from(h))
                .sum()
        );
        let mut seen = 0u32;
        for p in &planes {
            for y in 0..p.height {
                for x in 0..p.width {
                    let tile = t(p.id, x, y);
                    let index = map.index(tile).unwrap();
                    assert_eq!(index, seen, "dense indices in plane order");
                    assert_eq!(map.tile_at(index), Some(tile));
                    seen += 1;
                }
            }
        }
        assert_eq!(seen, map.total_tiles());
        assert_eq!(map.tile_at(seen), None);
        assert_eq!(
            map.index(t(planes.len() as u8, 0, 0)),
            Err(MapError::OutOfBounds)
        );
    }
}

#[test]
fn index_refuses_tiles_off_their_plane() {
    let map = MapState::new(vec![plane(0, 60, 40), plane(1, 17, 5)]).unwrap();
    assert_eq!(map.index(t(1, 17, 0)), Err(MapError::OutOfBounds));
    assert_eq!(map.index(t(1, 0, 5)), Err(MapError::OutOfBounds));
    assert_eq!(map.offset(1), Some(60 * 40));
}

#[test]
fn sizes_above_240_by_160_are_refused_at_setup() {
    assert!(MapState::new(vec![plane(0, 240, 160)]).is_ok());
    assert!(matches!(
        MapState::new(vec![plane(0, 241, 40)]),
        Err(MapError::PlaneTooLarge { id: 0, .. })
    ));
    assert!(matches!(
        MapState::new(vec![plane(0, 60, 40), plane(1, 60, 161)]),
        Err(MapError::PlaneTooLarge { id: 1, .. })
    ));
}

#[test]
fn bad_plane_lists_are_refused() {
    assert_eq!(MapState::new(vec![]), Err(MapError::NoPlanes));
    assert_eq!(
        MapState::new(vec![plane(0, 0, 4)]),
        Err(MapError::EmptyPlane { id: 0 })
    );
    assert_eq!(
        MapState::new(vec![plane(1, 4, 4)]),
        Err(MapError::PlaneIdMismatch { position: 0, id: 1 })
    );
}

#[test]
fn core_layers_write_and_read_at_their_widths() {
    let mut map = MapState::new(vec![plane(0, 60, 40)]).unwrap();
    let i = map.index(t(0, 2, 3)).unwrap();
    assert_eq!(map.write(LayerKey::Terrain, i, 255), Ok(0));
    assert_eq!(
        map.write(LayerKey::Terrain, i, 256),
        Err(MapError::ValueWidth)
    );
    assert_eq!(map.write(LayerKey::Flags, i, 65_535), Ok(0));
    assert_eq!(map.write(LayerKey::Special, i, 9), Ok(0));
    assert_eq!(map.write(LayerKey::Site, i, 70_000), Ok(0));
    assert_eq!(map.get(LayerKey::Terrain, i), Some(255));
    assert_eq!(map.get(LayerKey::Flags, i), Some(65_535));
    assert_eq!(map.get(LayerKey::Site, i), Some(70_000));
    assert_eq!(
        map.write(LayerKey::Terrain, 60 * 40, 1),
        Err(MapError::OutOfBounds)
    );
}

/// Two planes of 240 × 160 allocate and hash. No timing assertion.
#[test]
fn two_full_size_planes_allocate_and_hash() {
    let map = MapState::new(vec![plane(0, 240, 160), plane(1, 240, 160)]).unwrap();
    assert_eq!(map.terrain.len(), 2 * 240 * 160);
    assert_eq!(map.site.len(), 2 * 240 * 160);
    let hash = |m: &MapState| mom_std::hash::state_hash(&postcard::to_allocvec(m).unwrap());
    let before = hash(&map);
    assert_eq!(before, hash(&map.clone()));
    let mut changed = map.clone();
    changed
        .write(LayerKey::Terrain, 2 * 240 * 160 - 1, 7)
        .unwrap();
    assert_ne!(before, hash(&changed));
}
