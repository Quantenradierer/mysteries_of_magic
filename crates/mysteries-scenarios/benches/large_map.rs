//! Large-map (2 × 240 × 160) pathfinding benchmarks with §14 budgets (T-117 HPA*, T-117b
//! Dijkstra maps, architecture §9 & §14, NFR-01, NFR-04).
//!
//! Run with: `cargo bench -p mysteries-scenarios --bench large_map`
//! Harness is `test = false` and `harness = false`, so `cargo test` never builds or runs it.

use std::collections::BTreeMap;
use std::fs;
use std::hint::black_box;
use std::path::PathBuf;
use std::time::Duration;

use criterion::{BatchSize, Criterion};
use mysteries_core::state::{GameState, SeatController};
use mysteries_core::{Command, EventKind};
use mysteries_map::dijkstra::DijkstraMap;
use mysteries_map::hpa::{HpaGraph, HPA_TILE_THRESHOLD};
use mysteries_map::path::{
    find_path, find_path_astar, path_cost_with_portals, CostLayer, CostTable, PortalLink,
};
use mysteries_map::{LayerKey, MapState, PlaneDef, TileRef};
use mysteries_session::{ControllerKind, HostMsg, SessionHost};
use mysteries_std::ids::SeatId;
use mysteries_std::rng::Rng;

const WIDTH: u16 = 240;
const HEIGHT: u16 = 160;
const MOVE_TILES: u16 = 10;

const GRASS: u8 = 0;
const FOREST: u8 = 1;
const MOUNTAIN: u8 = 2;
const OCEAN: u8 = 3;
const WALK: &str = "test:move/walking";

const MS: u64 = 1_000_000;
const SECOND: u64 = 1_000_000_000;

/// Absolute budgets from architecture §14 (large-mod column).
const BUDGETS_NS: &[(&str, u64)] = &[
    // §14: "Apply one command (move a stack 10 tiles), including the boundary round trip: < 5 ms"
    ("large_map/move_apply_10_tiles", 5 * MS),
    // §14: long cross-plane HPA* query on 2 × 240 × 160 well within the 5 ms command budget
    ("large_map/hpa_cross_plane_query", 5 * MS),
    // §14: "AI turn, per AI: < 5 s" — AI-wide Dijkstra query for 5 targets × 64 stacks
    ("large_map/dijkstra_ai_wide_5_targets", 5 * SECOND),
];

fn t(plane: u8, x: u16, y: u16) -> TileRef {
    TileRef { plane, x, y }
}

fn two_plane_def(id: u8) -> PlaneDef {
    PlaneDef {
        id,
        key: format!("test:plane/{id}"),
        width: WIDTH,
        height: HEIGHT,
        wrap_x: true,
        wrap_y: false,
        temporary: false,
    }
}

fn large_world() -> (MapState, CostLayer, Vec<PortalLink>) {
    let mut map = MapState::new(vec![two_plane_def(0), two_plane_def(1)]).unwrap();
    assert!(map.total_tiles() > HPA_TILE_THRESHOLD);
    let mut rng = Rng::from_seed(0x0001_1724_0160);
    for i in 0..map.total_tiles() {
        let terrain = match rng.below(10) {
            0 | 1 => OCEAN,
            2 | 3 => MOUNTAIN,
            4..=6 => FOREST,
            _ => GRASS,
        };
        map.write(LayerKey::Terrain, i, u32::from(terrain)).unwrap();
    }

    let mut table = CostTable::default();
    table.set(WALK, GRASS, 2);
    table.set(WALK, FOREST, 4);
    table.set(WALK, MOUNTAIN, 6);
    table.set_portal_cost(WALK, 3);
    let mut layer = CostLayer::build(&map, &table, WALK);

    // Clear a clean landing strip for the 10-tile move and portal towers.
    for x in 0..=MOVE_TILES {
        let idx = map.index(t(0, x, 10)).unwrap();
        map.write(LayerKey::Terrain, idx, u32::from(GRASS)).unwrap();
        layer.set_cost(idx, 2);
    }

    let mut portals = Vec::new();
    for &(tx, ty) in &[(40, 40), (120, 80), (200, 120), (180, 30)] {
        let a = t(0, tx, ty);
        let b = t(1, tx, ty);
        let ia = map.index(a).unwrap();
        let ib = map.index(b).unwrap();
        map.write(LayerKey::Terrain, ia, u32::from(GRASS)).unwrap();
        map.write(LayerKey::Terrain, ib, u32::from(GRASS)).unwrap();
        layer.set_cost(ia, 2);
        layer.set_cost(ib, 2);
        portals.push(PortalLink { from: a, to: b });
        portals.push(PortalLink { from: b, to: a });
    }
    // Ensure query endpoints are passable grass.
    for tile in [
        t(0, 5, 10),
        t(1, 210, 145),
        t(0, 60, 40),
        t(0, 180, 110),
        t(1, 30, 130),
        t(1, 150, 50),
        t(1, 220, 90),
    ] {
        let idx = map.index(tile).unwrap();
        map.write(LayerKey::Terrain, idx, u32::from(GRASS)).unwrap();
        layer.set_cost(idx, 2);
    }

    (map, layer, portals)
}

fn spawned(msg: &HostMsg) -> u32 {
    msg.events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::Spawned { unit, .. } => Some(unit),
            _ => None,
        })
        .expect("a spawn event")
}

fn large_move_setup_with_road() -> (SessionHost, CostLayer, u32) {
    let mut state = GameState::new_debug(117, WIDTH, HEIGHT);
    state.map = MapState::with_seats(vec![two_plane_def(0), two_plane_def(1)], 1).unwrap();
    state
        .ruleset_mut()
        .move_costs
        .set(mysteries_core::units::WALKING, GRASS, 2);
    state.ruleset_mut().max_stack = 9;
    state.ruleset_mut().road_costs = Some(mysteries_core::ruleset::RoadCosts {
        road: 1,
        enchanted: 0,
    });
    for x in 0..=MOVE_TILES {
        let idx = state.map.index(t(0, x, 10)).unwrap();
        state
            .map
            .write(
                LayerKey::Flags,
                idx,
                u32::from(mysteries_map::flag::ENCHANTED_ROAD),
            )
            .unwrap();
    }
    let mut layer = CostLayer::build(
        &state.map,
        &state.ruleset().move_costs,
        mysteries_core::units::WALKING,
    );
    for x in 0..=MOVE_TILES {
        let idx = state.map.index(t(0, x, 10)).unwrap();
        layer.set_cost(idx, 1);
    }

    let mut controllers = BTreeMap::new();
    controllers.insert(SeatId(0), ControllerKind::Local);
    let mut host = SessionHost::sequential(state, controllers);
    host.submit(
        SeatId(0),
        Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        },
    )
    .expect("set seat");
    host.submit(SeatId(0), Command::CreateWizard { seat: SeatId(0) })
        .expect("create wizard");
    let msg = host
        .submit(SeatId(0), Command::Spawn { x: 0, y: 10 })
        .expect("spawn");
    let unit = spawned(&msg);
    (host, layer, unit)
}

fn criterion_dir() -> PathBuf {
    let target = std::env::var_os("CARGO_TARGET_DIR").map_or_else(
        || PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../target"),
        PathBuf::from,
    );
    target.join("criterion")
}

fn median_ns(name: &str) -> Result<u64, String> {
    let dir = name.replace('/', "_");
    let path = criterion_dir().join(dir).join("new").join("estimates.json");
    let text = fs::read_to_string(&path).map_err(|e| format!("{}: {e}", path.display()))?;
    let value: serde_json::Value =
        serde_json::from_str(&text).map_err(|e| format!("{}: {e}", path.display()))?;
    let point = value["median"]["point_estimate"]
        .as_f64()
        .ok_or_else(|| format!("{name}: no median in estimates"))?;
    Ok(point as u64)
}

fn main() {
    let (map, layer, portals) = large_world();
    let hpa = HpaGraph::build(&map, &layer, &portals);

    // Sanity check: HPA* cross-plane query matches A* on 2 × 240 × 160 before timing.
    let from = t(0, 5, 10);
    let to = t(1, 210, 145);
    let hpa_path = hpa
        .find_path(&map, &layer, &portals, from, to)
        .expect("cross-plane HPA* path exists");
    let astar_path =
        find_path_astar(&map, &layer, &portals, from, to).expect("cross-plane A* path exists");
    assert_eq!(
        path_cost_with_portals(&map, &layer, &portals, &hpa_path),
        path_cost_with_portals(&map, &layer, &portals, &astar_path),
        "HPA* cost must equal A* on 2 × 240 × 160"
    );

    // Sanity check: move command succeeds on 2 × 240 × 160.
    {
        let (mut host, move_layer, unit) = large_move_setup_with_road();
        let path = find_path(
            &host.state().map,
            &move_layer,
            t(0, 0, 10),
            t(0, MOVE_TILES, 10),
        )
        .expect("10-tile HPA* path");
        assert_eq!(path.len(), usize::from(MOVE_TILES) + 1);
        host.submit(
            SeatId(0),
            Command::UnitMove {
                units: vec![unit],
                path,
            },
        )
        .expect("large-map 10-tile UnitMove accepted");
    }

    // Sanity check: 5-target AI-wide Dijkstra query matches A*.
    let ai_targets = [
        t(0, 60, 40),
        t(0, 180, 110),
        t(1, 30, 130),
        t(1, 150, 50),
        t(1, 220, 90),
    ];
    let mut rng = Rng::from_seed(0x0011_7B64);
    let ai_stacks: Vec<TileRef> = (0..64)
        .map(|_| {
            t(
                rng.below(2) as u8,
                rng.below(u32::from(WIDTH)) as u16,
                rng.below(u32::from(HEIGHT)) as u16,
            )
        })
        .collect();
    {
        let dmap = DijkstraMap::build(&map, &layer, &portals, &[ai_targets[0]], None);
        let sample = from;
        let expected = find_path_astar(&map, &layer, &portals, sample, ai_targets[0])
            .and_then(|p| path_cost_with_portals(&map, &layer, &portals, &p));
        assert_eq!(dmap.cost_from(&map, sample), expected);
    }

    let mut criterion = Criterion::default()
        .output_directory(&criterion_dir())
        .sample_size(20)
        .warm_up_time(Duration::from_millis(400))
        .measurement_time(Duration::from_secs(3))
        .configure_from_args();

    criterion.bench_function("large_map/move_apply_10_tiles", |b| {
        b.iter_batched(
            large_move_setup_with_road,
            |(mut host, move_layer, unit)| {
                let path = find_path(
                    &host.state().map,
                    &move_layer,
                    t(0, 0, 10),
                    t(0, MOVE_TILES, 10),
                )
                .expect("path");
                black_box(
                    host.submit(
                        SeatId(0),
                        Command::UnitMove {
                            units: vec![unit],
                            path,
                        },
                    )
                    .expect("move ok"),
                )
            },
            BatchSize::PerIteration,
        );
    });

    criterion.bench_function("large_map/hpa_cross_plane_query", |b| {
        b.iter(|| {
            black_box(
                hpa.find_path(&map, &layer, &portals, from, to)
                    .expect("path"),
            )
        });
    });

    criterion.bench_function("large_map/dijkstra_ai_wide_5_targets", |b| {
        b.iter(|| {
            let mut total = 0u64;
            for &target in &ai_targets {
                let dmap = DijkstraMap::build(&map, &layer, &portals, &[target], None);
                if let Some((best_tile, cost)) = dmap.best_from(&map, &ai_stacks) {
                    total += u64::from(cost);
                    let _ = black_box(dmap.next_step(&map, best_tile));
                }
            }
            black_box(total)
        });
    });

    criterion.final_summary();

    let mut failures = Vec::new();
    for &(name, budget) in BUDGETS_NS {
        match median_ns(name) {
            Ok(now) => {
                println!(
                    "budget check: {name}: median {now} ns ({}.{:03} ms) vs budget {budget} ns ({} ms)",
                    now / MS,
                    (now % MS) / 1_000,
                    budget / MS
                );
                if now > budget {
                    failures.push(format!("{name}: {now} ns exceeds {budget} ns budget"));
                }
            }
            Err(e) => failures.push(e),
        }
    }
    if !failures.is_empty() {
        for f in failures {
            eprintln!("large_map bench gate FAIL: {f}");
        }
        std::process::exit(1);
    }
    println!("large_map bench gate: all §14 budgets hold");
}
