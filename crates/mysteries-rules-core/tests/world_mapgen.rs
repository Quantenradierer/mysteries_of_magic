//! T-060: capitals, neutral cities, terrain specials and rivers (WLD-20, WLD-27 to WLD-30; design
//! to design). Terrain codes, kinds, unit IDs and numbers here are test values in mechanic form
//! (the Core numbers come with T-124); the rules are the spec's.

use std::collections::{BTreeMap, BTreeSet};

use mysteries_core::state::{ComponentKey, Components, Site};
use mysteries_core::tx::transact;
use mysteries_core::{GameState, Reject, Tx};
use mysteries_map::{LayerKey, MapState, PlaneDef, TileRef};
use mysteries_rules::Rules;
use mysteries_rules_core::base_mapgen::{BaseGenerator, BaseTables};
use mysteries_rules_core::core_mapgen::CoreGenerator;
use mysteries_rules_core::setup::{place_world, CapitalSpec, NewGame, BUILDINGS, POPULATION};
use mysteries_rules_core::site_mapgen::{
    PlaneSites, SiteGenerator, SiteKind, SiteRole, SiteTables, KIND_KEY,
};
use mysteries_rules_core::world_mapgen::{
    plane_of, CapitalRules, NeutralTables, NeutralUnit, SpecialPlane, SpecialTables, WorldTables,
    PLANE_KEY, RACE_KEY, RIVER_FLAG, WORLD_STEPS,
};
use mysteries_std::value::Value;
use serde_json::json;

const PLAIN: u8 = 0;
const FOREST: u8 = 1;
const HILLS: u8 = 2;
const OCEAN: u8 = 3;
const DESERT: u8 = 4;
const MOUNTAIN: u8 = 5;
const GRASS: u8 = 7;

// Special codes (test values; 0 is "none").
const GEMS: u8 = 10;
const MOONSTONE: u8 = 11;
const IRON: u8 = 20;
const COAL: u8 = 21;
const SILVER: u8 = 22;
const GOLD: u8 = 23;
const MITHRIL: u8 = 24;
const WILD_GAME: u8 = 30;

const NODE: &str = "test:site/node";
const TOWER: &str = "test:site/tower";
const LAIR: &str = "test:site/lair";
const SORCERY: &str = "test:realm/sorcery";
const CHAOS: &str = "test:realm/chaos";
const NATURE: &str = "test:realm/nature";

const SPEARMAN: &str = "test:unit/spearman";
const BOWMAN: &str = "test:unit/bowman";

fn base() -> BaseGenerator {
    BaseGenerator::new(BaseTables {
        ocean: OCEAN,
        base: vec![
            (PLAIN, 3),
            (FOREST, 1),
            (HILLS, 2),
            (DESERT, 1),
            (MOUNTAIN, 1),
        ],
        polar: Vec::new(),
        polar_pct: 0,
        polar_rows: 0,
        caps: Vec::new(),
    })
    .expect("valid tables")
}

/// The node, tower and lair kinds with the WLD-24 to WLD-26 numbers, for `planes` planes.
fn site_tables(planes: usize) -> SiteTables {
    let per_plane = [(16, 5, 10), (14, 10, 20)];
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
                per_plane: per_plane[..planes]
                    .iter()
                    .map(|&(count, power_min, power_max)| PlaneSites {
                        count,
                        power_min,
                        power_max,
                        type_cap: Some(9),
                        type_floor: Some(6),
                    })
                    .collect(),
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
                count: if planes == 2 { 6 } else { 0 },
                per_plane: Vec::new(),
                spacing: vec![(SiteRole::Tower, 10), (SiteRole::Node, 4)],
                relax_every: 50,
                edge_min: 0,
                types: Vec::new(),
            },
            SiteKind {
                lair_types: Vec::new(),
                id: LAIR.into(),
                role: SiteRole::Lair,
                count: 57,
                per_plane: Vec::new(),
                spacing: vec![
                    (SiteRole::Node, 2),
                    (SiteRole::Tower, 2),
                    (SiteRole::Lair, 2),
                ],
                relax_every: 0,
                edge_min: 0,
                types: Vec::new(),
            },
        ],
    }
}

/// Solarius: 1 in 17 eligible squares; Lunarius: 1 in 10 (WLD-30). Weights are the World tab's.
fn specials(planes: usize) -> SpecialTables {
    let solarius = SpecialPlane {
        one_in: 17,
        table: vec![
            (DESERT, vec![(GEMS, 2), (MOONSTONE, 1)]),
            (
                HILLS,
                vec![(IRON, 6), (COAL, 3), (SILVER, 4), (GOLD, 4), (MITHRIL, 1)],
            ),
            (
                MOUNTAIN,
                vec![(IRON, 4), (COAL, 5), (SILVER, 3), (GOLD, 3), (MITHRIL, 3)],
            ),
            (FOREST, vec![(WILD_GAME, 1)]),
        ],
    };
    let lunarius = SpecialPlane {
        one_in: 10,
        table: vec![
            (DESERT, vec![(GEMS, 1), (MOONSTONE, 3)]),
            (
                HILLS,
                vec![(IRON, 1), (COAL, 1), (SILVER, 1), (GOLD, 4), (MITHRIL, 2)],
            ),
            (
                MOUNTAIN,
                vec![(IRON, 1), (COAL, 1), (SILVER, 1), (GOLD, 2), (MITHRIL, 3)],
            ),
            (FOREST, vec![(WILD_GAME, 1)]),
        ],
    };
    SpecialTables {
        planes: vec![solarius, lunarius][..planes].to_vec(),
    }
}

fn neutral(per_plane: u32, difficulty: u8, ranged: bool) -> NeutralTables {
    NeutralTables {
        per_plane,
        city_gap: 4,
        fortress_gap: 5,
        landmass_pct: 75,
        difficulty,
        races: vec!["test:race/human".into(), "test:race/elf".into()],
        solarius_races: Vec::new(),
        lunarius_races: Vec::new(),
        buildings: vec![
            (2, "test:building/barracks".into()),
            (3, "test:building/smithy".into()),
            (4, "test:building/builders-hall".into()),
            (5, "test:building/armory".into()),
            (7, "test:building/granary".into()),
            (8, "test:building/stables".into()),
            (10, "test:building/city-walls".into()),
        ],
        denied_buildings: Vec::new(),
        units: ["test:race/human", "test:race/elf", "test:race/solarius"]
            .iter()
            .flat_map(|race| {
                let unit = |id: &str, ranged| NeutralUnit {
                    id: id.into(),
                    race: (*race).into(),
                    requires: Vec::new(),
                    ranged,
                };
                core::iter::once(unit(SPEARMAN, false)).chain(ranged.then(|| unit(BOWMAN, true)))
            })
            .collect(),
    }
}

fn world(planes: usize, difficulty: u8, ranged: bool) -> WorldTables {
    WorldTables {
        ocean: OCEAN,
        capital: CapitalRules {
            edge_min: 2,
            away_from_sites: AWAY,
            site_min: 8,
        },
        neutral: neutral(15, difficulty, ranged),
        specials: specials(planes),
        rivers_per_plane: 10,
        food_tenths: std::collections::BTreeMap::new(),
        terrain_elevation: std::collections::BTreeMap::new(),
    }
}

fn spec() -> CapitalSpec {
    CapitalSpec {
        units_by_race: Default::default(),
        population: 4,
        farmers: 3,
        fortress: true,
        buildings: vec!["test:building/barracks".into()],
        units: vec![SPEARMAN.into()],
    }
}

fn generator(planes: usize, difficulty: u8, ranged: bool) -> CoreGenerator {
    CoreGenerator::new(
        base(),
        SiteGenerator::new(site_tables(planes)).expect("valid kinds"),
    )
    .with_world(world(planes, difficulty, ranged))
}

fn setup(seed: u64, capitals: u8) -> NewGame {
    NewGame {
        capital_races: Vec::new(),
        capital_planes: Vec::new(),
        seed,
        width: 60,
        height: 40,
        ocean: OCEAN,
        capitals,
        min_distance: 10,
        map_params: json!({ "landPct": 30 }),
        capital: spec(),
    }
}

/// A game with `planes` planes of `width` × `height`, built as `new_game` builds it, with the
/// world steps run. Returns the state and the step log.
fn build(
    seed: u64,
    width: u16,
    height: u16,
    planes: usize,
    capitals: u8,
    difficulty: u8,
    ranged: bool,
) -> (GameState, Vec<&'static str>) {
    let mut s = GameState::new(seed, width, height);
    let list: Vec<PlaneDef> = (0..planes)
        .map(|id| PlaneDef {
            id: id as u8,
            key: "test:plane/main".into(),
            width,
            height,
            wrap_x: true,
            wrap_y: false,
            temporary: false,
        })
        .collect();
    s.map = MapState::with_seats(list, capitals).expect("planes fit");
    let gen = generator(planes, difficulty, ranged);
    let rules = Rules::new();
    let setup = setup(seed, capitals);
    let mut names = Vec::new();
    let mut failure = None;
    let written = transact(&mut s, |tx: &mut Tx| {
        match place_world(tx, &gen, &rules, &setup) {
            Ok(n) => names = n,
            Err(e) => {
                failure = Some(format!("{e:?}"));
                return Err(Reject::OutOfBounds);
            }
        }
        Ok(())
    });
    assert!(written.is_ok(), "world refused: {failure:?}");
    (s, names)
}

fn gap(width: u16, a: (u16, u16), b: (u16, u16)) -> u32 {
    let dx = a.0.abs_diff(b.0);
    let dx = dx.min(width - dx);
    u32::from(dx.max(a.1.abs_diff(b.1)))
}

fn plane_of_city(c: &mysteries_core::state::City) -> u8 {
    plane_of(&c.c)
}

fn is_fortress(c: &Components) -> bool {
    matches!(
        c.get(&ComponentKey::from("core:component/fortress")),
        Some(Value::Bool(true))
    )
}

fn kind_of(site: &Site) -> &str {
    match site.c.get(&ComponentKey::from(KIND_KEY)) {
        Some(Value::Text(t)) => t.as_str(),
        _ => "",
    }
}

fn terrain(s: &GameState, plane: u8, x: u16, y: u16) -> u32 {
    let index = s.map.index(TileRef { plane, x, y }).expect("on map");
    s.map.get(LayerKey::Terrain, index).expect("in range")
}

fn city_text(c: &Components, key: &str) -> Option<String> {
    match c.get(&ComponentKey::from(key)) {
        Some(Value::Text(t)) => Some(t.clone()),
        _ => None,
    }
}

fn int(c: &Components, key: &str) -> Option<i64> {
    match c.get(&ComponentKey::from(key)) {
        Some(Value::Int(i)) => Some(*i),
        _ => None,
    }
}

const AWAY: u16 = 2;
const SEEDS: std::ops::Range<u64> = 1..11;

/// AT-WLD-16: capitals at least 10 apart, away from sites, on a site of the required size and
/// inside the edge margin.
#[test]
fn at_wld_16_capitals_keep_their_distances() {
    for seed in SEEDS {
        let (s, _) = build(seed, 60, 40, 2, 4, 2, true);
        let capitals: Vec<(u16, u16)> = s
            .cities
            .iter()
            .map(|(_, c)| c)
            .filter(|c| is_fortress(&c.c))
            .map(|c| (c.x, c.y))
            .collect();
        assert_eq!(capitals.len(), 4, "seed {seed}: four capitals");
        for (i, a) in capitals.iter().enumerate() {
            for b in &capitals[i + 1..] {
                assert!(gap(60, *a, *b) >= 10, "seed {seed}: {a:?} {b:?} too close");
            }
            let (x, y) = *a;
            assert!(
                y >= 2 && y + 2 < 40,
                "seed {seed}: capital inside the edge margin"
            );
            assert_ne!(
                terrain(&s, 0, x, y),
                u32::from(OCEAN),
                "seed {seed}: capital on ocean"
            );
            for (_, site) in s.sites.iter() {
                if site.plane == 0 {
                    assert!(
                        gap(60, (site.x, site.y), (x, y)) >= u32::from(AWAY),
                        "seed {seed}: capital {a:?} within 4 of a site"
                    );
                }
            }
        }
    }
}

/// AT-WLD-14 (mechanic): up to 15 neutral cities per plane, spaced from cities and sites, with
/// the population formula, the buildings by population and the garrison.
#[test]
fn at_wld_14_neutral_cities_follow_the_data() {
    for seed in SEEDS {
        let (s, _) = build(seed, 60, 40, 2, 4, 2, true);
        for plane in 0u8..2 {
            let cities: Vec<&mysteries_core::state::City> = s
                .cities
                .iter()
                .map(|(_, c)| c)
                .filter(|c| plane_of_city(c) == plane)
                .collect();
            let neutral: Vec<&&mysteries_core::state::City> =
                cities.iter().filter(|c| !is_fortress(&c.c)).collect();
            assert!(
                neutral.len() <= 15,
                "seed {seed}: more than 15 neutral cities"
            );
            assert!(
                !neutral.is_empty(),
                "seed {seed} plane {plane}: neutral cities placed"
            );
            for c in &neutral {
                let here = (c.x, c.y);
                for other in &cities {
                    if std::ptr::eq(*other, **c) {
                        continue;
                    }
                    let need = if is_fortress(&other.c) { 5 } else { 4 };
                    assert!(
                        gap(60, here, (other.x, other.y)) >= need,
                        "seed {seed}: neutral city {here:?} too close to a city"
                    );
                }
                for (_, site) in s.sites.iter() {
                    if site.plane == plane {
                        assert!(
                            gap(60, here, (site.x, site.y)) >= 4,
                            "seed {seed}: neutral city {here:?} too close to a site"
                        );
                    }
                }
                assert_ne!(terrain(&s, plane, c.x, c.y), u32::from(OCEAN));
                let pop = int(&c.c, POPULATION).expect("population") as u32;
                // Normal difficulty (d = 2): 1 + 1 + 1d4.
                assert!(
                    (3..=6).contains(&pop),
                    "seed {seed}: population {pop} off the formula"
                );
                let want: Vec<String> = [
                    (2, "barracks"),
                    (3, "smithy"),
                    (4, "builders-hall"),
                    (5, "armory"),
                    (7, "granary"),
                    (8, "stables"),
                    (10, "city-walls"),
                ]
                .iter()
                .filter(|(min, _)| *min <= pop)
                .map(|(_, name)| format!("test:building/{name}"))
                .collect();
                let got: Vec<String> = match c.c.get(&ComponentKey::from(BUILDINGS)) {
                    Some(Value::List(list)) => list
                        .iter()
                        .filter_map(|v| match v {
                            Value::Text(t) => Some(t.clone()),
                            _ => None,
                        })
                        .collect(),
                    _ => Vec::new(),
                };
                assert_eq!(got, want, "seed {seed}: buildings by population");
                assert!(city_text(&c.c, RACE_KEY).is_some(), "seed {seed}: race set");
                let garrison = |unit: &str| {
                    s.units
                        .iter()
                        .filter(|(_, u)| {
                            u.x == c.x
                                && u.y == c.y
                                && int(&u.c, PLANE_KEY).unwrap_or(0) == i64::from(plane)
                                && city_text(&u.c, "core:component/unit-type").as_deref()
                                    == Some(unit)
                        })
                        .count() as u32
                };
                assert_eq!(garrison(SPEARMAN), pop / 4, "seed {seed}: melee garrison");
                assert_eq!(garrison(BOWMAN), pop / 4, "seed {seed}: ranged garrison");
            }
        }
    }
}

/// WLD-28: with no ranged unit, the melee unit takes population / 4 more.
#[test]
fn neutral_garrison_without_ranged_units_doubles_melee() {
    let (s, _) = build(3, 60, 40, 1, 2, 2, false);
    let mut checked = 0;
    for (_, c) in s.cities.iter() {
        if is_fortress(&c.c) {
            continue;
        }
        let pop = int(&c.c, POPULATION).expect("population") as u32;
        let melee = s
            .units
            .iter()
            .filter(|(_, u)| {
                u.x == c.x
                    && u.y == c.y
                    && city_text(&u.c, "core:component/unit-type").as_deref() == Some(SPEARMAN)
            })
            .count() as u32;
        // The capital's own spearman is on the capital square only, so a neutral city has exactly
        // its garrison here.
        assert_eq!(melee, 2 * (pop / 4));
        checked += 1;
    }
    assert!(checked > 0, "neutral cities were placed");
}

/// WLD-28 on Hard: one city in five takes (d + 1) / 3 + 1d10, so some population goes above 6, and
/// no population goes below 2 (d = 4: (5 / 3) = 1, plus 1d10 gives 2 to 11).
#[test]
fn hard_populations_follow_the_one_in_five_rule() {
    let mut above_normal = 0;
    for seed in SEEDS {
        let (s, _) = build(seed, 60, 40, 1, 2, 4, true);
        for (_, c) in s.cities.iter() {
            if is_fortress(&c.c) {
                continue;
            }
            let pop = int(&c.c, POPULATION).expect("population") as u32;
            assert!((2..=11).contains(&pop), "seed {seed}: population {pop}");
            if pop > 6 {
                above_normal += 1;
            }
        }
    }
    assert!(above_normal > 0, "the 1d10 path is taken somewhere");
}

/// AT-WLD-17: over 200 generated worlds, specials per terrain share the table's shares within 3
/// points, and the overall rate is 1 in 17 on Solarius and 1 in 10 on Lunarius. Integer maths only.
#[test]
fn at_wld_17_specials_match_the_tables() {
    // Per seed: squares that could hold a special per plane, specials placed per plane, and
    // (plane, terrain, special) -> count.
    type Counts = ([i64; 2], [i64; 2], BTreeMap<(u8, u8, u8), i64>);
    let tables = world(2, 2, true).specials;
    let gen = generator(2, 2, true);
    let rules = Rules::new();
    let count_seed = |seed: u64| -> Counts {
        let mut eligible = [0i64; 2];
        let mut got = [0i64; 2];
        let mut per = BTreeMap::new();
        let mut s = GameState::new(seed, 60, 40);
        let list: Vec<PlaneDef> = (0..2)
            .map(|id| PlaneDef {
                id: id as u8,
                key: "test:plane/main".into(),
                width: 60,
                height: 40,
                wrap_x: true,
                wrap_y: false,
                temporary: false,
            })
            .collect();
        s.map = MapState::with_seats(list, 4).expect("planes fit");
        let setup = setup(seed, 4);
        let mut failure = None;
        let written = transact(&mut s, |tx: &mut Tx| {
            if let Err(e) = place_world(tx, &gen, &rules, &setup) {
                failure = Some(format!("{e:?}"));
                return Err(Reject::OutOfBounds);
            }
            Ok(())
        });
        assert!(written.is_ok(), "world refused: {failure:?}");
        let cities: BTreeSet<(u8, u16, u16)> = s
            .cities
            .iter()
            .map(|(_, c)| (plane_of_city(c), c.x, c.y))
            .collect();
        for plane in 0u8..2 {
            let table = &tables.planes[usize::from(plane)].table;
            for y in 0..40u16 {
                for x in 0..60u16 {
                    let t = terrain(&s, plane, x, y) as u8;
                    if !table.iter().any(|(c, _)| *c == t) || cities.contains(&(plane, x, y)) {
                        continue;
                    }
                    eligible[usize::from(plane)] += 1;
                    let index = s.map.index(TileRef { plane, x, y }).expect("on map");
                    let sp = s.map.get(LayerKey::Special, index).unwrap_or(0) as u8;
                    if sp != 0 {
                        got[usize::from(plane)] += 1;
                        *per.entry((plane, t, sp)).or_default() += 1;
                    }
                }
            }
        }
        (eligible, got, per)
    };
    // The 100 seeds are independent games, so they are built on a few threads (on one thread this
    // was the workspace's slowest test, 20 s). The totals are sums, so the split changes nothing.
    let (mut eligible, mut got, mut per): Counts = ([0; 2], [0; 2], BTreeMap::new());
    let seeds: Vec<u64> = (1..=300).collect();
    std::thread::scope(|scope| {
        let workers: Vec<_> = seeds
            .chunks(13)
            .map(|chunk| scope.spawn(|| chunk.iter().map(|&s| count_seed(s)).collect::<Vec<_>>()))
            .collect();
        for worker in workers {
            for (e, g, p) in worker.join().expect("a seed's counts") {
                for plane in 0..2 {
                    eligible[plane] += e[plane];
                    got[plane] += g[plane];
                }
                for (key, n) in p {
                    *per.entry(key).or_default() += n;
                }
            }
        }
    });
    // |got / eligible - 1/one_in| <= 3 points, as integers.
    let near = |num: i64, den: i64, want_num: i64, want_den: i64| {
        (100 * (num * want_den - want_num * den)).abs() <= 3 * den * want_den
    };
    assert!(
        near(got[0], eligible[0], 1, 17),
        "Solarius: {} of {}",
        got[0],
        eligible[0]
    );
    assert!(
        near(got[1], eligible[1], 1, 10),
        "Lunarius: {} of {}",
        got[1],
        eligible[1]
    );
    // Shares within a terrain: each special's count over the terrain's specials.
    for (plane, plane_table) in tables.planes.iter().enumerate() {
        let plane = plane as u8;
        for (terrain_code, list) in &plane_table.table {
            let total: i64 = list
                .iter()
                .map(|(sp, _)| per.get(&(plane, *terrain_code, *sp)).copied().unwrap_or(0))
                .sum();
            let weight: i64 = list.iter().map(|(_, w)| i64::from(*w)).sum();
            for (sp, w) in list {
                let count = per.get(&(plane, *terrain_code, *sp)).copied().unwrap_or(0);
                assert!(
                    near(count, total, i64::from(*w), weight),
                    "plane {plane} terrain {terrain_code} special {sp}: {count} of {total} want {w} of {weight}"
                );
            }
        }
    }
}

/// AT-MP-09: a 120 × 80 game has both planes at that size, wrapping east–west, with towers, nodes,
/// lairs and neutral cities on each (the towers at the same squares on both planes).
#[test]
fn at_mp_09_a_120_by_80_game_has_every_site_on_both_planes() {
    let (s, names) = build(7, 120, 80, 2, 4, 2, true);
    assert_eq!(s.map.planes.len(), 2);
    for plane in &s.map.planes {
        assert_eq!((plane.width, plane.height), (120, 80));
        assert!(plane.wrap_x && !plane.wrap_y);
    }
    let towers = |p: u8| {
        s.sites
            .iter()
            .filter(|(_, st)| st.plane == p && kind_of(st) == TOWER)
            .map(|(_, st)| (st.x, st.y))
            .collect::<BTreeSet<_>>()
    };
    assert_eq!(towers(0).len(), 6);
    assert_eq!(towers(0), towers(1), "towers stand at the same squares");
    for p in 0u8..2 {
        let nodes = s
            .sites
            .iter()
            .filter(|(_, st)| st.plane == p && kind_of(st) == NODE)
            .count();
        assert!(nodes > 0, "plane {p} has nodes");
        let lairs = s
            .sites
            .iter()
            .filter(|(_, st)| st.plane == p && kind_of(st) == LAIR)
            .count();
        assert!(lairs > 0, "plane {p} has lairs");
        let cities = s
            .cities
            .iter()
            .filter(|(_, c)| plane_of_city(c) == p && !is_fortress(&c.c))
            .count();
        assert!(cities > 0, "plane {p} has neutral cities");
        let rivers = (0..80u16)
            .flat_map(|y| (0..120u16).map(move |x| (x, y)))
            .filter(|&(x, y)| {
                let index = s.map.index(TileRef { plane: p, x, y }).expect("on map");
                s.map.get(LayerKey::Flags, index).unwrap_or(0) & RIVER_FLAG != 0
            })
            .count();
        assert!(rivers > 0, "plane {p} has rivers");
    }
    assert_eq!(&names[names.len() - WORLD_STEPS.len()..], &WORLD_STEPS[..]);
}

/// Rivers run over land only; a river square is never ocean (WLD-23).
#[test]
fn rivers_run_over_land() {
    let (s, _) = build(11, 60, 40, 2, 4, 2, true);
    for p in 0u8..2 {
        for y in 0..40u16 {
            for x in 0..60u16 {
                let index = s.map.index(TileRef { plane: p, x, y }).expect("on map");
                if s.map.get(LayerKey::Flags, index).unwrap_or(0) & RIVER_FLAG != 0 {
                    assert_ne!(terrain(&s, p, x, y), u32::from(OCEAN));
                }
            }
        }
    }
}

/// The step log runs the base, site and world steps in WLD-23 order.
#[test]
fn world_steps_run_after_capitals_in_order() {
    let (_, names) = build(5, 60, 40, 2, 4, 2, true);
    assert_eq!(
        names,
        vec![
            "landmasses",
            "base terrain",
            "climate terrain",
            "nodes",
            "towers",
            "lairs",
            "neutral cities",
            "terrain specials",
            "rivers",
        ]
    );
}

fn build_crowded(seed: u64, land_pct: u8, capitals: u8) -> GameState {
    let mut s = GameState::new(seed, 60, 40);
    let list: Vec<PlaneDef> = (0..2usize)
        .map(|id| PlaneDef {
            id: id as u8,
            key: "test:plane/main".into(),
            width: 60,
            height: 40,
            wrap_x: true,
            wrap_y: false,
            temporary: false,
        })
        .collect();
    s.map = MapState::with_seats(list, capitals).expect("planes fit");
    let gen = generator(2, 2, true);
    let rules = Rules::new();
    let mut cfg = setup(seed, capitals);
    cfg.map_params = json!({ "landPct": land_pct });
    let mut failure = None;
    let written = transact(&mut s, |tx: &mut Tx| {
        if let Err(e) = place_world(tx, &gen, &rules, &cfg) {
            failure = Some(format!("{e:?}"));
            return Err(Reject::OutOfBounds);
        }
        Ok(())
    });
    assert!(written.is_ok(), "seed {seed} refused: {failure:?}");
    s
}

/// T-836: crowded 60x40 small worlds (15% land, 14 capitals) place every capital deterministically
/// on distinct non-ocean tiles off existing sites instead of failing with `NoCapitalSite`.
#[test]
fn crowded_small_world_places_fourteen_capitals() {
    for seed in 1..=10 {
        let s = build_crowded(seed, 15, 14);
        let again = build_crowded(seed, 15, 14);
        assert_eq!(s.hash(), again.hash(), "seed {seed}: deterministic hash");
        let capitals: Vec<(u8, u16, u16)> = s
            .cities
            .iter()
            .map(|(_, c)| c)
            .filter(|c| is_fortress(&c.c))
            .map(|c| (plane_of_city(c), c.x, c.y))
            .collect();
        assert_eq!(capitals.len(), 14, "seed {seed}: 14 capitals placed");
        for (i, &(plane, x, y)) in capitals.iter().enumerate() {
            assert_eq!(plane, 0, "seed {seed}: capital {i} on plane 0");
            assert_ne!(
                terrain(&s, plane, x, y),
                u32::from(OCEAN),
                "seed {seed}: capital {i} on ocean"
            );
            for (j, other) in capitals.iter().enumerate().skip(i + 1) {
                assert_ne!(
                    (plane, x, y),
                    *other,
                    "seed {seed}: capitals {i} and {j} share a square"
                );
            }
            for (_, site) in s.sites.iter() {
                if site.plane == plane {
                    assert!(
                        gap(60, (site.x, site.y), (x, y)) >= 1,
                        "seed {seed}: capital {i} placed on site at ({}, {})",
                        site.x,
                        site.y
                    );
                }
            }
        }
    }
}

#[test]
fn neutral_cities_use_solarius_races_on_plane_0_and_lunarius_races_on_plane_1() {
    let mut t = world(2, 2, false);
    t.neutral.races = vec!["test:race/fallback".into()];
    t.neutral.solarius_races = vec!["test:race/solarius".into()];
    t.neutral.lunarius_races = vec!["test:race/dark-elves".into()];
    let mut s = GameState::new(77, 60, 40);
    s.map = MapState::new(vec![
        PlaneDef {
            id: 0,
            key: "test:plane/0".into(),
            width: 60,
            height: 40,
            wrap_x: true,
            wrap_y: false,
            temporary: false,
        },
        PlaneDef {
            id: 1,
            key: "test:plane/1".into(),
            width: 60,
            height: 40,
            wrap_x: true,
            wrap_y: false,
            temporary: false,
        },
    ])
    .unwrap();
    transact(&mut s, |tx| {
        mysteries_rules_core::world_mapgen::neutral_cities(tx, &t).unwrap();
        Ok::<(), Reject>(())
    })
    .unwrap();
    let mut seen_p0 = 0usize;
    let mut seen_p1 = 0usize;
    for (_, city) in s.cities.iter() {
        let race = match city.c.get(RACE_KEY) {
            Some(Value::Text(r)) => r.as_str(),
            other => panic!("unexpected race: {other:?}"),
        };
        if plane_of_city(city) == 0 {
            assert_eq!(race, "test:race/solarius");
            seen_p0 += 1;
        } else {
            assert_eq!(race, "test:race/dark-elves");
            seen_p1 += 1;
        }
    }
    assert!(seen_p0 > 0 && seen_p1 > 0);
}
