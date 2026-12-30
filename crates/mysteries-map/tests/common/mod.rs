//! Helpers shared by the mysteries-map integration tests (one binary, see `tests/main.rs`): `path`,
//! `portals`, `fog`, `map` (native) and `wasm` (WASM). Neutral test terrain
//! and profile keys only (CLAUDE.md, content rule).
#![allow(dead_code)]

use mysteries_map::path::{CostLayer, CostTable};
use mysteries_map::{LayerKey, MapState, PlaneDef, TileRef};
use mysteries_std::rng::Rng;

pub const GRASS: u8 = 0;
pub const FOREST: u8 = 1;
pub const MOUNTAIN: u8 = 2;
pub const OCEAN: u8 = 3;

pub const WALK: &str = "test:move/walking";
pub const FOREST_WALK: &str = "test:move/forester";

/// Recorded from the native run of `a_seeded_random_map_gives_a_pinned_path_hash`. The WASM
/// test asserts the same value, so equal hashes mean the same path in both builds.
pub const PINNED_PATH_HASH: u64 = 9_644_393_859_192_601_074;

pub fn t(plane: u8, x: u16, y: u16) -> TileRef {
    TileRef { plane, x, y }
}

pub fn plane(id: u8, width: u16, height: u16, wrap_x: bool) -> PlaneDef {
    PlaneDef {
        id,
        key: format!("test:plane/{id}"),
        width,
        height,
        wrap_x,
        wrap_y: false,
        temporary: false,
    }
}

pub fn grass_map(width: u16, height: u16, wrap_x: bool) -> MapState {
    MapState::new(vec![plane(0, width, height, wrap_x)]).unwrap()
}

pub fn set_terrain(map: &mut MapState, tile: TileRef, terrain: u8) {
    let i = map.index(tile).unwrap();
    map.write(LayerKey::Terrain, i, u32::from(terrain)).unwrap();
}

/// Walking pays 1 / 2 / 3 MP (2 / 4 / 6 half points) on grass, forest, mountain; ocean is
/// closed. The forester profile pays 1 MP (2 half points) in forest.
pub fn table() -> CostTable {
    let mut c = CostTable::default();
    c.set(WALK, GRASS, 2);
    c.set(WALK, FOREST, 4);
    c.set(WALK, MOUNTAIN, 6);
    c.set(FOREST_WALK, GRASS, 2);
    c.set(FOREST_WALK, FOREST, 2);
    c.set(FOREST_WALK, MOUNTAIN, 6);
    c
}

/// A 20 × 12 map wrapping in x, terrain drawn from a seeded xoshiro128** stream, with grass at
/// both ends of the test path.
pub fn random_map(seed: u128) -> (MapState, CostLayer) {
    let mut map = grass_map(20, 12, true);
    let mut rng = Rng::from_seed(seed);
    for i in 0..map.total_tiles() {
        let terrain = match rng.below(10) {
            0 => OCEAN,
            1 | 2 => MOUNTAIN,
            3..=5 => FOREST,
            _ => GRASS,
        };
        map.write(LayerKey::Terrain, i, u32::from(terrain)).unwrap();
    }
    set_terrain(&mut map, t(0, 0, 0), GRASS);
    set_terrain(&mut map, t(0, 10, 6), GRASS);
    let layer = CostLayer::build(&map, &table(), WALK);
    (map, layer)
}

/// FNV-1a over (plane, x, y) of each tile. Integer-only, so the result is the same everywhere.
pub fn path_hash(path: &[TileRef]) -> u64 {
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for tile in path {
        let bytes = [
            tile.plane,
            (tile.x & 0xff) as u8,
            (tile.x >> 8) as u8,
            (tile.y & 0xff) as u8,
            (tile.y >> 8) as u8,
        ];
        for b in bytes {
            h ^= u64::from(b);
            h = h.wrapping_mul(0x0100_0000_01b3);
        }
    }
    h
}
