//! T-058: the `base` map generator (WLD-22, WLD-23, AT-SET-05, AT-WLD-15 partial, design,
//! design). Terrain codes and weights here are test values; the core tables come from
//! `data/core-content` once T-124 transcribes them.

use mysteries_core::tx::transact;
use mysteries_core::{GameState, Reject};
use mysteries_map::{LayerKey, MapState, PlaneDef, TileRef};
use mysteries_rules::Rules;
use mysteries_rules_core::base_mapgen::{BaseGenerator, BaseTables, STEPS};
use mysteries_rules_core::mapgen::{map_hash, GenError};
use mysteries_rules_core::setup::{new_game_logged, CapitalSpec, NewGame};
use mysteries_rules_core::world_mapgen::{
    rivers, CapitalRules, NeutralTables, SpecialPlane, SpecialTables, WorldTables, RIVER_FLAG,
};
use serde_json::{json, Value};

const PLAIN: u8 = 0;
const FOREST: u8 = 1;
const MOUNTAIN: u8 = 2;
const OCEAN: u8 = 3;
const TUNDRA: u8 = 4;
const DESERT: u8 = 5;
const SWAMP: u8 = 6;

/// Band around the land share the generator must hit, in points (design placeholder).
const LAND_BAND_PTS: i64 = 2;
/// Polar rows from each edge (WLD-22 / LP 75: tundra only within 7 rows).
const POLAR_ROWS: u16 = 7;
/// Major deserts and swamps per plane (LP 75: at most 8 each).
const CAP: u32 = 8;

fn tables() -> BaseTables {
    BaseTables {
        ocean: OCEAN,
        base: vec![
            (PLAIN, 4),
            (FOREST, 2),
            (MOUNTAIN, 1),
            (DESERT, 2),
            (SWAMP, 1),
        ],
        polar: vec![(TUNDRA, 1)],
        polar_pct: 50,
        polar_rows: POLAR_ROWS,
        caps: vec![(DESERT, CAP), (SWAMP, CAP)],
    }
}

fn generator() -> BaseGenerator {
    BaseGenerator::new(tables()).expect("valid tables")
}

/// A new game on a 30 × 20 plane with the base generator and two capitals (T-058a).
fn debug_setup(seed: u64, map_params: Value) -> NewGame {
    NewGame {
        capital_races: Vec::new(),
        capital_planes: Vec::new(),
        seed,
        width: 30,
        height: 20,
        ocean: OCEAN,
        capitals: 2,
        min_distance: 10,
        map_params,
        capital: CapitalSpec {
            units_by_race: Default::default(),
            population: 4,
            farmers: 3,
            fortress: false,
            buildings: Vec::new(),
            units: Vec::new(),
        },
    }
}

/// Runs the generator in one transaction and returns the step log.
fn run(s: &mut GameState, land_pct: i64) -> Result<Vec<&'static str>, GenError> {
    let params = serde_json::json!({ "landPct": land_pct });
    let gen = generator();
    let mut failure = None;
    let written = transact(s, |tx| {
        gen.steps(&params, tx, &mut |_| {}).map_err(|e| {
            failure = Some(e);
            Reject::OutOfBounds
        })
    });
    match (written, failure) {
        (Ok((steps, _)), _) => Ok(steps),
        (Err(_), Some(e)) => Err(e),
        (Err(_), None) => panic!("transact failed without a generator error"),
    }
}

fn world(seed: u64, width: u16, height: u16, land_pct: i64) -> (GameState, Vec<&'static str>) {
    let mut s = GameState::new(seed, width, height);
    let steps = run(&mut s, land_pct).expect("generation succeeds");
    (s, steps)
}

fn count(s: &GameState, code: u8) -> usize {
    s.map.terrain.iter().filter(|&&t| t == code).count()
}

fn land_pct_of(s: &GameState) -> i64 {
    let land = s.map.terrain.iter().filter(|&&t| t != OCEAN).count();
    (land as i64) * 100 / s.map.terrain.len() as i64
}

#[test]
fn land_share_hits_each_size_within_the_band_over_twenty_seeds() {
    // AT-SET-05: Small 15, Medium 20, Large 30 per cent of a 60 × 40 plane.
    for land in [15i64, 20, 30] {
        for seed in 1..=20u64 {
            let (s, _) = world(seed, 60, 40, land);
            let pct = land_pct_of(&s);
            assert!(
                (pct - land).abs() <= LAND_BAND_PTS,
                "seed {seed}: land {pct}% outside {land}% ± {LAND_BAND_PTS}"
            );
        }
    }
}

#[test]
fn the_steps_run_in_the_order_wld_23_gives() {
    let (_, steps) = world(3, 60, 40, 20);
    assert_eq!(steps, STEPS.to_vec());
    assert_eq!(steps, vec!["landmasses", "base terrain", "climate terrain"]);
}

#[test]
fn same_seed_gives_the_same_map_and_other_seeds_do_not() {
    let (a, _) = world(7, 60, 40, 20);
    let (b, _) = world(7, 60, 40, 20);
    assert_eq!(map_hash(&a), map_hash(&b));
    let (c, _) = world(8, 60, 40, 20);
    assert_ne!(map_hash(&a), map_hash(&c));
}

#[test]
fn only_the_configured_terrains_are_written() {
    let allowed = [PLAIN, FOREST, MOUNTAIN, OCEAN, TUNDRA, DESERT, SWAMP];
    let (s, _) = world(4, 60, 40, 30);
    assert!(s.map.terrain.iter().all(|t| allowed.contains(t)));
}

#[test]
fn tundra_lies_only_within_the_polar_rows() {
    for seed in 1..=5u64 {
        let (s, _) = world(seed, 60, 40, 30);
        for (i, &t) in s.map.terrain.iter().enumerate() {
            if t == TUNDRA {
                let y = i as u16 / 60;
                assert!(
                    !(POLAR_ROWS..40 - POLAR_ROWS).contains(&y),
                    "seed {seed}: tundra on row {y}"
                );
            }
        }
    }
    let (s, _) = world(9, 60, 40, 30);
    assert!(count(&s, TUNDRA) > 0, "polar rows get some tundra");
}

#[test]
fn deserts_and_swamps_are_capped_per_plane() {
    for seed in 1..=5u64 {
        let (s, _) = world(seed, 60, 40, 30);
        assert!(count(&s, DESERT) <= CAP as usize, "seed {seed}: deserts");
        assert!(count(&s, SWAMP) <= CAP as usize, "seed {seed}: swamps");
    }
}

#[test]
fn generation_draws_only_from_the_mapgen_stream() {
    let (s, _) = world(5, 60, 40, 20);
    assert!(s.rng.iter().next().is_some(), "the mapgen stream was used");
    assert!(s.rng.iter().all(|(key, _)| key.name == "mapgen"));
}

#[test]
fn a_full_size_map_of_240_by_160_generates_in_order() {
    let (s, steps) = world(11, 240, 160, 30);
    assert_eq!(steps, STEPS.to_vec());
    assert_eq!(s.map.terrain.len(), 240 * 160);
    assert!((land_pct_of(&s) - 30).abs() <= LAND_BAND_PTS);
}

#[test]
fn every_plane_gets_its_own_land_share_and_its_own_caps() {
    let mut s = GameState::new(12, 60, 40);
    s.map = MapState::new(vec![
        PlaneDef {
            id: 0,
            key: "test:plane/a".into(),
            width: 60,
            height: 40,
            wrap_x: true,
            wrap_y: false,
            temporary: false,
        },
        PlaneDef {
            id: 1,
            key: "test:plane/b".into(),
            width: 40,
            height: 30,
            wrap_x: true,
            wrap_y: false,
            temporary: false,
        },
    ])
    .expect("two valid planes");
    let steps = run(&mut s, 20).expect("two planes generate");
    assert_eq!(steps, STEPS.to_vec());
    for plane in &s.map.planes {
        let offset = s.map.offset(plane.id).unwrap() as usize;
        let tiles = plane.tiles() as usize;
        let slice = &s.map.terrain[offset..offset + tiles];
        let land = slice.iter().filter(|&&t| t != OCEAN).count();
        let pct = (land * 100 / tiles) as i64;
        assert!(
            (pct - 20).abs() <= LAND_BAND_PTS,
            "plane {}: {pct}%",
            plane.id
        );
        let desert = slice.iter().filter(|&&t| t == DESERT).count();
        assert!(desert <= CAP as usize, "plane {}: deserts", plane.id);
    }
}

#[test]
fn progress_is_reported_in_order_and_ends_at_one_hundred() {
    let mut s = GameState::new(9, 60, 40);
    let gen = generator();
    let mut seen = Vec::new();
    let params = serde_json::json!({ "landPct": 20 });
    transact(&mut s, |tx| {
        gen.steps(&params, tx, &mut |p| seen.push(p))
            .map_err(|_| Reject::Overflow)
    })
    .unwrap();
    assert_eq!(seen.last(), Some(&100));
    assert!(
        seen.windows(2).all(|w| w[0] <= w[1]),
        "progress never goes back"
    );
}

#[test]
fn a_land_share_outside_one_to_one_hundred_is_refused_and_changes_nothing() {
    for bad in [0i64, 101] {
        let mut s = GameState::new(4, 60, 40);
        let before = s.hash();
        assert!(matches!(run(&mut s, bad), Err(GenError::Params(_))));
        assert_eq!(s.hash(), before);
    }
}

#[test]
fn tables_with_no_base_terrain_or_the_ocean_among_land_are_refused() {
    let mut t = tables();
    t.base.clear();
    assert_eq!(BaseGenerator::new(t), Err(GenError::Terrains));
    let mut t = tables();
    t.base.push((OCEAN, 1));
    assert_eq!(BaseGenerator::new(t), Err(GenError::Terrains));
    let mut t = tables();
    t.base[0].1 = 0;
    assert_eq!(BaseGenerator::new(t), Err(GenError::Terrains));
}

/// AT-WLD-15 (completed by T-058a): with debug on, a generated world logs its steps in WLD-23
/// order, one entry per step.
#[test]
fn debug_world_logs_its_steps_in_wld_23_order() {
    let setup = debug_setup(3, json!({ "landPct": 40 }));
    let (state, log) =
        new_game_logged(&generator(), &Rules::new(), &setup, true).expect("the debug world builds");
    assert!(state.meta().debug, "the world is a debug game");
    assert_eq!(log, vec!["landmasses", "base terrain", "climate terrain"]);
}

/// Without debug the game is a normal game and nothing is logged.
#[test]
fn a_normal_world_logs_nothing() {
    let setup = debug_setup(3, json!({ "landPct": 40 }));
    let (state, log) = new_game_logged(&generator(), &Rules::new(), &setup, false)
        .expect("the normal world builds");
    assert!(!state.meta().debug, "the world is not a debug game");
    assert!(log.is_empty());
}

/// Landmasses form proper continents rather than scattered tiny islands.
#[test]
fn landmasses_form_coherent_continents_and_open_oceans() {
    for seed in 1..=10u64 {
        let (s, _) = world(seed, 60, 40, 20);
        let w = 60usize;
        let h = 40usize;
        let mut seen = vec![false; w * h];
        let mut sizes: Vec<usize> = Vec::new();
        for start in 0..w * h {
            if seen[start] || s.map.terrain[start] == OCEAN {
                continue;
            }
            let mut stack = vec![start];
            seen[start] = true;
            let mut size = 0usize;
            while let Some(idx) = stack.pop() {
                size += 1;
                let x = idx % w;
                let y = idx / w;
                for (dx, dy) in [(0isize, -1isize), (1, 0), (0, 1), (-1, 0)] {
                    let nx = ((x as isize + dx).rem_euclid(w as isize)) as usize;
                    let ny = y as isize + dy;
                    if ny < 0 || ny >= h as isize {
                        continue;
                    }
                    let n = ny as usize * w + nx;
                    if !seen[n] && s.map.terrain[n] != OCEAN {
                        seen[n] = true;
                        stack.push(n);
                    }
                }
            }
            sizes.push(size);
        }
        let max_continent = sizes.iter().copied().max().unwrap_or(0);
        let single_tile_specks = sizes.iter().filter(|&&sz| sz == 1).count();
        assert!(
            max_continent >= 50,
            "seed {seed}: largest continent only {max_continent} tiles (sizes={sizes:?})"
        );
        assert!(
            single_tile_specks <= 1,
            "seed {seed}: too many 1-tile specks ({single_tile_specks})"
        );
    }
}

/// Base terrain forms coherent regions rather than per-tile random noise.
#[test]
fn base_terrain_has_spatial_coherence() {
    let (s, _) = world(7, 60, 40, 30);
    let w = 60usize;
    let h = 40usize;
    let mut pairs = 0usize;
    let mut same = 0usize;
    for y in 0..h {
        for x in 0..w {
            let idx = y * w + x;
            let t = s.map.terrain[idx];
            if t == OCEAN {
                continue;
            }
            for (dx, dy) in [(1usize, 0usize), (0, 1)] {
                let nx = (x + dx) % w;
                let ny = y + dy;
                if ny >= h {
                    continue;
                }
                let nt = s.map.terrain[ny * w + nx];
                if nt != OCEAN {
                    pairs += 1;
                    if nt == t {
                        same += 1;
                    }
                }
            }
        }
    }
    // Purely independent weighted draws would match ~26% of adjacent pairs; patches match >45%.
    assert!(
        same * 100 >= pairs * 45,
        "expected coherent terrain regions, got {same}/{pairs} matching adjacent pairs"
    );
}

fn river_world_tables() -> WorldTables {
    WorldTables {
        ocean: OCEAN,
        capital: CapitalRules::default(),
        neutral: NeutralTables {
            per_plane: 0,
            city_gap: 4,
            fortress_gap: 5,
            landmass_pct: 50,
            difficulty: 2,
            races: vec!["test:race/human".into()],
            solarius_races: Vec::new(),
            lunarius_races: Vec::new(),
            buildings: Vec::new(),
            denied_buildings: Vec::new(),
            units: Vec::new(),
        },
        specials: SpecialTables {
            planes: vec![SpecialPlane {
                one_in: 17,
                table: Vec::new(),
            }],
        },
        rivers_per_plane: 10,
        food_tenths: Default::default(),
        terrain_elevation: [
            (MOUNTAIN, 3),
            (FOREST, 1),
            (PLAIN, 1),
            (DESERT, 1),
            (SWAMP, 0),
        ]
        .into_iter()
        .collect(),
    }
}

fn run_with_rivers(seed: u64, width: u16, height: u16, land_pct: i64) -> GameState {
    let (mut s, _) = world(seed, width, height, land_pct);
    let wt = river_world_tables();
    transact(&mut s, |tx| {
        rivers(tx, &wt).map_err(|_| Reject::OutOfBounds)
    })
    .expect("rivers generation succeeds");
    s
}

/// river networks never form closed cycles, circles, or 2x2 loops.
#[test]
fn rivers_have_no_cycles_or_2x2_loops() {
    let w = 60u16;
    let h = 40u16;
    for seed in 1..=20u64 {
        let s = run_with_rivers(seed, w, h, 30);
        let is_river = |x: u16, y: u16| -> bool {
            let idx = s.map.index(TileRef { plane: 0, x, y }).unwrap();
            s.map.get(LayerKey::Flags, idx).unwrap_or(0) & RIVER_FLAG != 0
        };

        // Explicit 2x2 check (including x-wrap).
        for y in 0..h - 1 {
            for x in 0..w {
                let nx = (x + 1) % w;
                assert!(
                    !(is_river(x, y)
                        && is_river(nx, y)
                        && is_river(x, y + 1)
                        && is_river(nx, y + 1)),
                    "seed {seed}: 2x2 river loop at ({x}, {y})"
                );
            }
        }

        // General cycle check: every 4-connected river component must be a tree (edges == vertices - 1).
        let mut visited = vec![false; usize::from(w) * usize::from(h)];
        for sy in 0..h {
            for sx in 0..w {
                if !is_river(sx, sy) {
                    continue;
                }
                let start_li = usize::from(sy) * usize::from(w) + usize::from(sx);
                if visited[start_li] {
                    continue;
                }
                visited[start_li] = true;
                let mut stack = vec![TileRef {
                    plane: 0,
                    x: sx,
                    y: sy,
                }];
                let mut vertices = 0usize;
                let mut half_edges = 0usize;
                while let Some(cur) = stack.pop() {
                    vertices += 1;
                    for (dx, dy) in [(0, -1), (1, 0), (0, 1), (-1, 0)] {
                        if let Some(n) = s.map.step(cur, dx, dy) {
                            if is_river(n.x, n.y) {
                                half_edges += 1;
                                let n_li = usize::from(n.y) * usize::from(w) + usize::from(n.x);
                                if !visited[n_li] {
                                    visited[n_li] = true;
                                    stack.push(n);
                                }
                            }
                        }
                    }
                }
                assert_eq!(
                    half_edges % 2,
                    0,
                    "seed {seed}: undirected edges must be even"
                );
                let edges = half_edges / 2;
                assert_eq!(
                    edges,
                    vertices - 1,
                    "seed {seed}: river component starting at ({sx}, {sy}) has a cycle (vertices={vertices}, edges={edges})"
                );
            }
        }
    }
}

/// rivers flow toward ocean mouths (or merge into tributaries that reach the ocean).
#[test]
fn rivers_flow_to_ocean_mouths() {
    let w = 60u16;
    let h = 40u16;
    let mut total_components = 0usize;
    let mut ocean_components = 0usize;
    for seed in 1..=20u64 {
        let s = run_with_rivers(seed, w, h, 30);
        let is_river = |t: TileRef| -> bool {
            let idx = s.map.index(t).unwrap();
            s.map.get(LayerKey::Flags, idx).unwrap_or(0) & RIVER_FLAG != 0
        };
        let is_ocean = |t: TileRef| -> bool {
            let idx = s.map.index(t).unwrap();
            s.map.get(LayerKey::Terrain, idx) == Some(u32::from(OCEAN))
        };

        let mut visited = vec![false; usize::from(w) * usize::from(h)];
        for sy in 0..h {
            for sx in 0..w {
                let start = TileRef {
                    plane: 0,
                    x: sx,
                    y: sy,
                };
                if !is_river(start) {
                    continue;
                }
                let start_li = usize::from(sy) * usize::from(w) + usize::from(sx);
                if visited[start_li] {
                    continue;
                }
                visited[start_li] = true;
                total_components += 1;
                let mut stack = vec![start];
                let mut touches_ocean = false;
                while let Some(cur) = stack.pop() {
                    for (dx, dy) in [(0, -1), (1, 0), (0, 1), (-1, 0)] {
                        if let Some(n) = s.map.step(cur, dx, dy) {
                            if is_ocean(n) {
                                touches_ocean = true;
                            } else if is_river(n) {
                                let n_li = usize::from(n.y) * usize::from(w) + usize::from(n.x);
                                if !visited[n_li] {
                                    visited[n_li] = true;
                                    stack.push(n);
                                }
                            }
                        }
                    }
                }
                if touches_ocean {
                    ocean_components += 1;
                }
            }
        }
    }
    assert!(total_components > 0, "expected generated river components");
    assert_eq!(
        ocean_components, total_components,
        "all river components should drain to an ocean mouth ({ocean_components}/{total_components})"
    );
}
