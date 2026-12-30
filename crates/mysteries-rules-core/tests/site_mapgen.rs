//! T-059: map sites (WLD-11, WLD-19, WLD-24 to WLD-26, WLD-32; design to design). Terrain codes
//! and kinds here are test values; the core numbers are checked against the data in
//! `mysteries-persist/tests/site_content.rs`.

use std::collections::BTreeMap;

use mysteries_core::state::{ComponentKey, Site};
use mysteries_core::tx::transact;
use mysteries_core::{GameState, Reject};
use mysteries_map::{LayerKey, MapState, PlaneDef, TileRef};
use mysteries_rules::Rules;
use mysteries_rules_core::base_mapgen::{BaseGenerator, BaseTables, STEPS as BASE_STEPS};
use mysteries_rules_core::core_mapgen::CoreGenerator;
use mysteries_rules_core::mapgen::{map_hash, GenError, MapGenerator};
use mysteries_rules_core::site_mapgen::{
    PlaneSites, SiteGenerator, SiteKind, SiteRole, SiteTables, KIND_KEY, NODE_TYPE_KEY, POWER_KEY,
};
use serde_json::json;

const PLAIN: u8 = 0;
const FOREST: u8 = 1;
const OCEAN: u8 = 3;
const GRASS: u8 = 7;

const NODE: &str = "test:site/node";
const TOWER: &str = "test:site/tower";
const STRONG: &str = "test:site/lair-strong";
const WEAK: &str = "test:site/lair-weak";
const SORCERY: &str = "test:realm/sorcery";
const CHAOS: &str = "test:realm/chaos";
const NATURE: &str = "test:realm/nature";

fn base() -> BaseGenerator {
    BaseGenerator::new(BaseTables {
        ocean: OCEAN,
        base: vec![(PLAIN, 3), (FOREST, 1)],
        polar: Vec::new(),
        polar_pct: 0,
        polar_rows: 0,
        caps: Vec::new(),
    })
    .expect("valid tables")
}

/// The core node, tower and lair kinds with the WLD-24 to WLD-32 numbers.
fn tables() -> SiteTables {
    SiteTables {
        node_power_pct: 100,
        ocean: OCEAN,
        tower_terrain: GRASS,
        kinds: vec![
            SiteKind {
                lair_types: Vec::new(),
                id: NODE.into(),
                role: SiteRole::Node,
                count: 0,
                per_plane: vec![
                    PlaneSites {
                        count: 16,
                        power_min: 5,
                        power_max: 10,
                        type_cap: Some(9),
                        type_floor: Some(6),
                    },
                    PlaneSites {
                        count: 14,
                        power_min: 10,
                        power_max: 20,
                        type_cap: Some(4),
                        type_floor: Some(3),
                    },
                ],
                spacing: vec![(SiteRole::Node, 3)],
                relax_every: 0,
                edge_min: 2,
                types: vec![
                    (SORCERY.into(), 25),
                    (CHAOS.into(), 15),
                    (NATURE.into(), 15),
                ],
            },
            SiteKind {
                lair_types: Vec::new(),
                id: TOWER.into(),
                role: SiteRole::Tower,
                count: 6,
                per_plane: Vec::new(),
                spacing: vec![(SiteRole::Tower, 10), (SiteRole::Node, 4)],
                relax_every: 50,
                edge_min: 0,
                types: Vec::new(),
            },
            lair(STRONG, 25),
            lair(WEAK, 32),
        ],
    }
}

fn lair(id: &str, count: u32) -> SiteKind {
    SiteKind {
        lair_types: Vec::new(),
        id: id.into(),
        role: SiteRole::Lair,
        count,
        per_plane: Vec::new(),
        spacing: vec![
            (SiteRole::Node, 2),
            (SiteRole::Tower, 2),
            (SiteRole::Lair, 2),
        ],
        relax_every: 0,
        edge_min: 0,
        types: Vec::new(),
    }
}

fn generator_with(t: SiteTables) -> CoreGenerator {
    CoreGenerator::new(base(), SiteGenerator::new(t).expect("valid kinds"))
}

/// A game with the two core planes, Solarius (0) and Lunarius (1), each 60 × 40 (WLD-22).
fn two_planes(seed: u64, width: u16, height: u16) -> GameState {
    let mut s = GameState::new(seed, width, height);
    let plane = |id: u8| PlaneDef {
        id,
        key: "test:plane/main".into(),
        width,
        height,
        wrap_x: true,
        wrap_y: false,
        temporary: false,
    };
    s.map = MapState::new(vec![plane(0), plane(1)]).expect("two planes");
    s
}

/// Generates a 60 × 40 two-plane world in one transaction and returns the step log.
fn world(seed: u64) -> (GameState, Result<Vec<&'static str>, GenError>) {
    world_with(seed, tables())
}

fn world_with(seed: u64, t: SiteTables) -> (GameState, Result<Vec<&'static str>, GenError>) {
    let mut s = two_planes(seed, 60, 40);
    let params = json!({ "landPct": 30 });
    let rules = Rules::new();
    let gen = generator_with(t);
    let mut failure = None;
    let written = transact(&mut s, |tx| {
        gen.generate_steps(&params, &rules, tx, &mut |_| {})
            .map_err(|e| {
                failure = Some(e);
                Reject::OutOfBounds
            })
    });
    match (written, failure) {
        (Ok((steps, _)), _) => (s, Ok(steps)),
        (Err(_), Some(e)) => (s, Err(e)),
        (Err(_), None) => panic!("transact failed without a generator error"),
    }
}

fn world_ok(seed: u64) -> GameState {
    let (s, steps) = world(seed);
    steps.expect("generation succeeds");
    s
}

fn kind_of(site: &Site) -> &str {
    match site.c.get(&ComponentKey::from(KIND_KEY)) {
        Some(mysteries_std::value::Value::Text(t)) => t.as_str(),
        _ => "",
    }
}

fn sites_of<'a>(s: &'a GameState, kind: &str) -> Vec<&'a Site> {
    s.sites
        .iter()
        .map(|(_, v)| v)
        .filter(|v| kind_of(v) == kind)
        .collect()
}

/// Chebyshev distance with the east–west wrap (WLD-02).
fn gap(width: u16, a: (u16, u16), b: (u16, u16)) -> u16 {
    let dx = a.0.abs_diff(b.0);
    let dx = dx.min(width - dx);
    dx.max(a.1.abs_diff(b.1))
}

fn at(site: &Site) -> (u8, u16, u16) {
    (site.plane, site.x, site.y)
}

fn power(site: &Site) -> i64 {
    match site.c.get(&ComponentKey::from(POWER_KEY)) {
        Some(mysteries_std::value::Value::Int(v)) => *v,
        _ => -1,
    }
}

#[test]
fn the_steps_run_in_the_wld23_order_with_nodes_towers_and_lairs_after_climate() {
    let (_, steps) = world(1);
    let names = steps.expect("generation succeeds");
    assert_eq!(
        names,
        vec![
            BASE_STEPS[0],
            BASE_STEPS[1],
            BASE_STEPS[2],
            "nodes",
            "towers",
            "lairs"
        ]
    );
}

#[test]
fn nodes_per_plane_match_the_counts_and_power_ranges() {
    // AT-WLD-01: 16 nodes of power 5 to 10 on plane 0, 14 of power 10 to 20 on plane 1.
    for seed in 1..=5u64 {
        let s = world_ok(seed);
        let nodes = sites_of(&s, NODE);
        assert_eq!(nodes.len(), 30, "seed {seed}");
        for (plane, count, lo, hi) in [(0u8, 16usize, 5i64, 10i64), (1, 14, 10, 20)] {
            let here: Vec<&&Site> = nodes.iter().filter(|n| n.plane == plane).collect();
            assert_eq!(here.len(), count, "seed {seed} plane {plane}");
            for n in here {
                assert!(
                    (lo..=hi).contains(&power(n)),
                    "power {} outside {lo}..={hi}",
                    power(n)
                );
            }
        }
    }
}

#[test]
fn nodes_keep_their_spacing_edges_and_stand_on_land() {
    let s = world_ok(3);
    let nodes = sites_of(&s, NODE);
    for n in &nodes {
        assert!(
            n.y >= 2 && n.y < 40 - 2,
            "node {:?} within edge distance",
            at(n)
        );
        let index = s
            .map
            .index(TileRef {
                plane: n.plane,
                x: n.x,
                y: n.y,
            })
            .unwrap();
        assert_ne!(s.map.get(LayerKey::Terrain, index), Some(u32::from(OCEAN)));
    }
    for (i, a) in nodes.iter().enumerate() {
        for b in &nodes[i + 1..] {
            if a.plane == b.plane {
                assert!(
                    gap(60, (a.x, a.y), (b.x, b.y)) >= 3,
                    "nodes {:?} {:?} too close",
                    at(a),
                    at(b)
                );
            }
        }
    }
}

#[test]
fn node_types_follow_the_rebalance_on_each_plane() {
    // WLD-25: when a plane holds more Sorcery nodes than its cap, Sorcery nodes are converted
    // until Chaos and Nature each reach their floor. So either Sorcery is within the cap, or both
    // other types reach the floor.
    for seed in 1..=20u64 {
        let s = world_ok(seed);
        let nodes = sites_of(&s, NODE);
        for (plane, cap, floor) in [(0u8, 9usize, 6usize), (1, 4, 3)] {
            let mut count: BTreeMap<String, usize> = BTreeMap::new();
            for n in nodes.iter().filter(|n| n.plane == plane) {
                let t = match n.c.get(&ComponentKey::from(NODE_TYPE_KEY)) {
                    Some(mysteries_std::value::Value::Text(t)) => t.clone(),
                    _ => String::new(),
                };
                *count.entry(t).or_default() += 1;
            }
            let sorcery = count.get(SORCERY).copied().unwrap_or(0);
            let chaos = count.get(CHAOS).copied().unwrap_or(0);
            let nature = count.get(NATURE).copied().unwrap_or(0);
            assert!(
                sorcery <= cap || (chaos >= floor && nature >= floor),
                "seed {seed} plane {plane}: sorcery {sorcery}, chaos {chaos}, nature {nature}"
            );
        }
    }
}

#[test]
fn towers_are_portal_pairs_on_the_same_square_grassland_and_spaced() {
    // AT-WLD-13 and WLD-26: six towers, the same x and y on both planes, at least 10 apart and
    // at least 4 from every node. The 10 is strict here: relaxation is switched off, so only the
    // unrelaxed rule is checked (a relaxed search may place a tower nearer; design).
    let mut t = tables();
    t.kinds[1].relax_every = 0;
    let (s, steps) = world_with(7, t);
    steps.expect("generation succeeds");
    let ends = sites_of(&s, TOWER);
    assert_eq!(ends.len(), 12, "two ends per tower");
    let mut towers: Vec<(u16, u16)> = Vec::new();
    for end in ends.iter().filter(|e| e.plane == 0) {
        let other = ends
            .iter()
            .find(|o| o.plane == 1 && o.x == end.x && o.y == end.y)
            .expect("a tower end on plane 1 at the same square");
        assert_eq!(
            end.portal_to,
            Some(TileRef {
                plane: 1,
                x: end.x,
                y: end.y
            }),
            "portal to the other plane"
        );
        assert_eq!(
            other.portal_to,
            Some(TileRef {
                plane: 0,
                x: end.x,
                y: end.y
            })
        );
        towers.push((end.x, end.y));
    }
    for (plane, x, y) in towers.iter().flat_map(|&(x, y)| [(0u8, x, y), (1u8, x, y)]) {
        let index = s.map.index(TileRef { plane, x, y }).unwrap();
        assert_eq!(s.map.get(LayerKey::Terrain, index), Some(u32::from(GRASS)));
    }
    for (i, a) in towers.iter().enumerate() {
        for b in &towers[i + 1..] {
            assert!(gap(60, *a, *b) >= 10, "towers {a:?} {b:?} too close");
        }
        for n in sites_of(&s, NODE) {
            assert!(
                gap(60, *a, (n.x, n.y)) >= 4,
                "tower {a:?} too near node {:?}",
                at(n)
            );
        }
    }
}

#[test]
fn encounter_records_per_kind_match_the_counts() {
    // AT-WLD-18: 12 tower records, 30 node records, 25 strong and 32 weak lairs.
    let s = world_ok(11);
    assert_eq!(sites_of(&s, TOWER).len(), 12);
    assert_eq!(sites_of(&s, NODE).len(), 30);
    assert_eq!(sites_of(&s, STRONG).len(), 25);
    assert_eq!(sites_of(&s, WEAK).len(), 32);
    assert_eq!(s.sites.iter().count(), 99);
}

#[test]
fn lairs_are_on_land_and_two_squares_from_every_other_record() {
    let s = world_ok(13);
    let all: Vec<&Site> = s.sites.iter().map(|(_, v)| v).collect();
    for lair in sites_of(&s, STRONG).into_iter().chain(sites_of(&s, WEAK)) {
        let index = s
            .map
            .index(TileRef {
                plane: lair.plane,
                x: lair.x,
                y: lair.y,
            })
            .unwrap();
        assert_ne!(s.map.get(LayerKey::Terrain, index), Some(u32::from(OCEAN)));
        for other in &all {
            if std::ptr::eq(*other, lair) || other.plane != lair.plane {
                continue;
            }
            assert!(
                gap(60, (lair.x, lair.y), (other.x, other.y)) >= 2,
                "lair {:?} too close",
                at(lair)
            );
        }
    }
}

#[test]
fn the_same_seed_gives_the_same_map_and_sites() {
    let a = world_ok(21);
    let b = world_ok(21);
    assert_eq!(map_hash(&a), map_hash(&b));
    assert_eq!(a.hash(), b.hash());
    assert_ne!(a.hash(), world_ok(22).hash());
}

#[test]
fn a_kind_set_without_nodes_or_with_an_ocean_tower_is_refused() {
    let mut no_node = tables();
    no_node.kinds.retain(|k| k.role != SiteRole::Node);
    assert_eq!(SiteGenerator::new(no_node).err(), Some(GenError::Sites));

    let mut ocean_tower = tables();
    ocean_tower.tower_terrain = OCEAN;
    assert_eq!(SiteGenerator::new(ocean_tower).err(), Some(GenError::Sites));
}

#[test]
fn a_node_kind_whose_plane_count_differs_from_the_map_is_refused() {
    let mut t = tables();
    t.kinds[0].per_plane.pop();
    let gen = CoreGenerator::new(base(), SiteGenerator::new(t).expect("kinds check"));
    let mut s = two_planes(5, 60, 40);
    let rules = Rules::new();
    let mut failure = None;
    let written = transact(&mut s, |tx| {
        gen.generate_steps(&json!({ "landPct": 30 }), &rules, tx, &mut |_| {})
            .map_err(|e| {
                failure = Some(e);
                Reject::OutOfBounds
            })
    });
    assert!(written.is_err());
    assert_eq!(failure, Some(GenError::Sites));
    assert!(
        s.sites.iter().next().is_none(),
        "a refused generation records nothing"
    );
}
