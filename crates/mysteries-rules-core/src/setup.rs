//! New game setup (T-030a; SET-15, WLD-27; design). `new_game` generates the map and places one
//! capital per requested slot, all in one transaction: a refusal rolls back the whole game.
//!
//! Placement draws from the `mapgen` stream only. A capital sits on a land tile and at
//! least `min_distance` squares from every earlier capital, counting the east–west wrap.

use alloc::collections::BTreeMap;
use alloc::string::String;
use alloc::vec::Vec;

use mysteries_core::state::{City, ComponentKey, Components, Unit};
use mysteries_core::tx::transact;
use mysteries_core::{GameState, Reject, Tx};
use mysteries_map::{LayerKey, MapState, PlaneDef, TileRef};
use mysteries_rules::Rules;
use mysteries_std::value::Value as Field;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::mapgen::{GenError, MapGenerator, MAPGEN_STREAM};
use crate::world_mapgen::{CapitalRules, PLANE_KEY};

/// Component keys a capital's city carries. Core-namespaced since T-140,
/// so no `test:` key is stored by the base ruleset. Renaming them changes stored IDs, so a save
/// that holds them needs a migration.
pub const FORTRESS: &str = "core:component/fortress";
pub const POPULATION: &str = "core:component/population";
pub const FARMERS: &str = "core:component/farmers";
pub const BUILDINGS: &str = "core:component/buildings";
/// Production points toward the current build, kept while no build is set (T-034, ECO-04).
pub const STOCK: &str = "core:component/stock";
/// Growth points toward the next citizen, in tenths (T-034, CTY-04).
pub const GROWTH_STOCK: &str = "core:component/growth-stock";
/// Key of the unit type a starting unit carries.
pub const UNIT_TYPE: &str = "core:component/unit-type";
/// The houses of an outpost (CTY-02, design).
pub const HOUSES: &str = "core:component/houses";

/// The capital spec, read from a `startingCity` record. A save carries a copy (T-030d).
/// `units` are every capital's starting units; `units_by_race` adds the units of a capital's race
/// (SET-15, T-350). Absent from older saves and from races with no entry.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct CapitalSpec {
    pub population: u32,
    pub farmers: u32,
    pub fortress: bool,
    pub buildings: Vec<String>,
    pub units: Vec<String>,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub units_by_race: BTreeMap<String, Vec<String>>,
}

/// What a new game is built from. The map is made by the generator named in the caller; `ocean`
/// is the terrain code that is not land.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NewGame {
    pub seed: u64,
    pub width: u16,
    pub height: u16,
    pub ocean: u8,
    /// How many capitals to place, one per wizard slot.
    pub capitals: u8,
    /// Fewest squares between two capitals (WLD-27 asks for 10).
    pub min_distance: u16,
    /// Parameters for the map generator, checked against its schema.
    pub map_params: Value,
    pub capital: CapitalSpec,
    /// The race of each capital, in placement order (seat order, T-350). Empty: no race units.
    pub capital_races: Vec<String>,
    /// The plane index of each capital, in placement order (WLD-31, T-805): 1 puts a Lunarias
    /// wizard's capital on Lunarius. Empty, or a capital with no entry: plane 0 (Solarius).
    pub capital_planes: Vec<u8>,
}

/// Why a new game was refused. A refusal leaves no state behind.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum SetupError {
    /// The map generator refused.
    Map(GenError),
    /// No land tile was far enough from the earlier capitals within the draw budget.
    NoCapitalSite,
    /// A write was refused.
    Write(Reject),
    /// More capitals than the map has fog slots for (one slot per seat, design).
    Seats,
}

/// Builds a new game: the generated map and one capital per slot.
pub fn new_game<G: MapGenerator>(
    generator: &G,
    rules: &Rules,
    setup: &NewGame,
) -> Result<GameState, SetupError> {
    new_game_logged(generator, rules, setup, false).map(|(state, _)| state)
}

/// Builds a new game as `new_game` does. With `debug` set, the game is a debug game
/// (`GameState::new_debug`) and the returned log holds the generator's step names, one per step,
/// in the order they ran (T-058a, design). Without `debug` the log is empty.
pub fn new_game_logged<G: MapGenerator>(
    generator: &G,
    rules: &Rules,
    setup: &NewGame,
    debug: bool,
) -> Result<(GameState, Vec<&'static str>), SetupError> {
    new_game_on_planes(generator, rules, setup, debug, None)
}

/// As `new_game_logged`, on `planes` instead of the one plane `GameState::new` makes (T-804: the
/// Core world has Solarius and Lunarius). `None` keeps the single plane.
pub fn new_game_on_planes<G: MapGenerator>(
    generator: &G,
    rules: &Rules,
    setup: &NewGame,
    debug: bool,
    planes: Option<Vec<PlaneDef>>,
) -> Result<(GameState, Vec<&'static str>), SetupError> {
    new_game_named(generator, rules, setup, debug, planes, Vec::new())
}

/// `new_game_on_planes` with the default city names installed before the capitals and neutral
/// cities are made, so they get names too (T-844). The content ruleset replaces them later.
pub fn new_game_named<G: MapGenerator>(
    generator: &G,
    rules: &Rules,
    setup: &NewGame,
    debug: bool,
    planes: Option<Vec<PlaneDef>>,
    city_names: Vec<String>,
) -> Result<(GameState, Vec<&'static str>), SetupError> {
    let mut state = if debug {
        GameState::new_debug(setup.seed, setup.width, setup.height)
    } else {
        GameState::new(setup.seed, setup.width, setup.height)
    };
    state.ruleset_mut().city_names = city_names;
    // One fog slot per seat, so each seat's vision (WLD-04) has somewhere to live.
    let planes = planes.unwrap_or_else(|| state.map.planes.clone());
    state.map = MapState::with_seats(planes, setup.capitals).map_err(|_| SetupError::Seats)?;
    let mut failure = None;
    let mut steps = Vec::new();
    let outcome = transact(&mut state, |tx| {
        match place_world(tx, generator, rules, setup) {
            Ok(names) => {
                steps = names;
                Ok(())
            }
            Err(e) => {
                failure = Some(e);
                Err(Reject::OutOfBounds)
            }
        }
    });
    match (outcome, failure) {
        (Ok(_), _) => Ok((state, if debug { steps } else { Vec::new() })),
        (Err(_), Some(e)) => Err(e),
        (Err(reject), None) => Err(SetupError::Write(reject)),
    }
}

/// The map and the starting wizards' capitals, inside one transaction (WLD-23 order): the
/// generator's steps, the capitals, then the generator's steps after the capitals (neutral
/// cities, specials, rivers). Returns every step name in order. Used by `new_game_logged`; a
/// caller that builds its own planes runs it inside `transact` too.
pub fn place_world<G: MapGenerator>(
    tx: &mut Tx,
    generator: &G,
    rules: &Rules,
    setup: &NewGame,
) -> Result<Vec<&'static str>, SetupError> {
    let mut names = generator
        .generate_steps(&setup.map_params, rules, tx, &mut |_| {})
        .map_err(SetupError::Map)?;
    let food_tenths = generator.terrain_food();
    place_capitals(tx, setup, generator.capital_rules(), &food_tenths)?;
    names.extend(
        generator
            .generate_after_capitals(rules, tx)
            .map_err(SetupError::Map)?,
    );
    Ok(names)
}

/// Squares between two tiles on a plane that wraps east–west (no wrap north–south).
fn distance(width: u16, a: (u16, u16), b: (u16, u16)) -> u16 {
    let dx = a.0.abs_diff(b.0);
    let dx = dx.min(width - dx);
    let dy = a.1.abs_diff(b.1);
    dx.max(dy)
}

fn collect_capital_planes(tx: &Tx, setup: &NewGame) -> Result<Vec<PlaneDef>, SetupError> {
    let mut planes = Vec::with_capacity(usize::from(setup.capitals));
    for index in 0..setup.capitals {
        let want = setup
            .capital_planes
            .get(usize::from(index))
            .copied()
            .unwrap_or(0);
        let plane = tx
            .state()
            .map
            .planes
            .get(usize::from(want))
            .cloned()
            .ok_or(SetupError::NoCapitalSite)?;
        planes.push(plane);
    }
    Ok(planes)
}

fn try_place_capitals_strict(
    tx: &mut Tx,
    setup: &NewGame,
    planes: &[PlaneDef],
    rules: CapitalRules,
    food_tenths: &BTreeMap<u8, i64>,
) -> Option<Vec<(u8, u16, u16)>> {
    let mut placed: Vec<(u8, u16, u16)> = Vec::with_capacity(planes.len());
    for plane in planes {
        let tiles = u32::from(plane.width) * u32::from(plane.height);
        let budget = tiles.saturating_mul(8);
        let mut site = None;
        for _ in 0..budget {
            let x = tx.draw_die(MAPGEN_STREAM, 0, u32::from(plane.width)) - 1;
            let y = tx.draw_die(MAPGEN_STREAM, 0, u32::from(plane.height)) - 1;
            let (Ok(x), Ok(y)) = (u16::try_from(x), u16::try_from(y)) else {
                continue;
            };
            let tile = TileRef {
                plane: plane.id,
                x,
                y,
            };
            let Ok(index) = tx.state().map.index(tile) else {
                continue;
            };
            if tx.state().map.get(LayerKey::Terrain, index) == Some(u32::from(setup.ocean)) {
                continue;
            }
            if placed.iter().any(|&(p, px, py)| {
                p == plane.id && distance(plane.width, (px, py), (x, y)) < setup.min_distance
            }) {
                continue;
            }
            if !site_ok(tx, plane, (x, y), setup.ocean, rules, food_tenths) {
                continue;
            }
            site = Some((x, y));
            break;
        }
        let (x, y) = site?;
        placed.push((plane.id, x, y));
    }
    Some(placed)
}

#[derive(Clone, Copy)]
struct TileMetrics {
    x: u16,
    y: u16,
    min_site_dist: u16,
    site_score: i64,
}

fn precompute_plane_tiles(
    tx: &Tx,
    plane: &PlaneDef,
    ocean: u8,
    food_tenths: &BTreeMap<u8, i64>,
) -> Vec<TileMetrics> {
    let sites: Vec<(u16, u16)> = tx
        .state()
        .sites
        .iter()
        .filter(|(_, s)| s.plane == plane.id)
        .map(|(_, s)| (s.x, s.y))
        .collect();
    let map = &tx.state().map;
    let mut out = Vec::new();
    for y in 0..plane.height {
        for x in 0..plane.width {
            let tile = TileRef {
                plane: plane.id,
                x,
                y,
            };
            let Ok(index) = map.index(tile) else {
                continue;
            };
            if map.get(LayerKey::Terrain, index) == Some(u32::from(ocean)) {
                continue;
            }
            let min_site_dist = sites
                .iter()
                .map(|&s| distance(plane.width, s, (x, y)))
                .min()
                .unwrap_or(u16::MAX);
            let mut land = 0u8;
            let mut total_food_tenths = 0i64;
            for dy in -2i32..=2 {
                for dx in -2i32..=2 {
                    if dx.abs() == 2 && dy.abs() == 2 {
                        continue;
                    }
                    let Some(t) = map.step(tile, dx, dy) else {
                        continue;
                    };
                    let terrain = map.get(LayerKey::Terrain, map.index(t).unwrap_or(0));
                    if terrain != Some(u32::from(ocean)) {
                        land += 1;
                    }
                    if let Some(code) = terrain.and_then(|v| u8::try_from(v).ok()) {
                        if let Some(food) = food_tenths.get(&code) {
                            total_food_tenths += *food;
                        }
                    }
                }
            }
            let site_score = if food_tenths.is_empty() {
                i64::from(land)
            } else {
                total_food_tenths / 20
            };
            out.push(TileMetrics {
                x,
                y,
                min_site_dist,
                site_score,
            });
        }
    }
    out
}

fn try_place_from_cached_candidates(
    tx: &mut Tx,
    planes: &[PlaneDef],
    min_distance: u16,
    base_candidates: &BTreeMap<u8, Vec<(u16, u16)>>,
    candidates: &mut BTreeMap<u8, Vec<(u16, u16)>>,
) -> Option<Vec<(u8, u16, u16)>> {
    const RELAX_RESTARTS: usize = 8;
    for (plane_id, base_list) in base_candidates {
        candidates
            .entry(*plane_id)
            .or_default()
            .clone_from(base_list);
    }
    for _ in 0..RELAX_RESTARTS {
        for list in candidates.values_mut() {
            let len = list.len();
            for i in 0..len {
                let pick = (tx.draw_die(MAPGEN_STREAM, 0, (len - i) as u32) - 1) as usize;
                list.swap(i, i + pick);
            }
        }
        let mut placed: Vec<(u8, u16, u16)> = Vec::with_capacity(planes.len());
        let mut ok = true;
        for plane in planes {
            let list = &candidates[&plane.id];
            if let Some(&(x, y)) = list.iter().find(|&&(x, y)| {
                placed.iter().all(|&(p, px, py)| {
                    p != plane.id || distance(plane.width, (px, py), (x, y)) >= min_distance
                })
            }) {
                placed.push((plane.id, x, y));
            } else {
                ok = false;
                break;
            }
        }
        if ok {
            return Some(placed);
        }
    }
    None
}

/// Retries crowded capital placement from scanned candidates with staged relaxation (T-836),
/// preserving `away_from_sites >= 1` so a capital never spawns on top of an existing site.
fn place_capitals_relaxed(
    tx: &mut Tx,
    setup: &NewGame,
    planes: &[PlaneDef],
    rules: CapitalRules,
    food_tenths: &BTreeMap<u8, i64>,
) -> Option<Vec<(u8, u16, u16)>> {
    let min_away = rules.away_from_sites.min(1);
    let mut stages: Vec<(u16, CapitalRules)> = Vec::new();
    stages.push((setup.min_distance, rules));
    if rules.away_from_sites > 1 {
        stages.push((
            setup.min_distance,
            CapitalRules {
                away_from_sites: min_away,
                ..rules
            },
        ));
    }
    let half_site = rules.site_min / 2;
    if half_site < rules.site_min && half_site > 1 {
        stages.push((
            setup.min_distance,
            CapitalRules {
                away_from_sites: min_away,
                site_min: half_site,
                ..rules
            },
        ));
    }
    if rules.site_min > 1 {
        stages.push((
            setup.min_distance,
            CapitalRules {
                away_from_sites: min_away,
                site_min: 1,
                ..rules
            },
        ));
    }
    for d in (2..setup.min_distance).rev() {
        stages.push((
            d,
            CapitalRules {
                away_from_sites: min_away,
                site_min: rules.site_min,
                edge_min: rules.edge_min,
            },
        ));
        if rules.site_min > 1 {
            stages.push((
                d,
                CapitalRules {
                    away_from_sites: min_away,
                    site_min: 1,
                    edge_min: rules.edge_min,
                },
            ));
        }
    }
    for d in (1..=setup.min_distance.min(2)).rev() {
        stages.push((
            d,
            CapitalRules {
                edge_min: 0,
                away_from_sites: min_away,
                site_min: 1,
            },
        ));
    }

    let mut needed: BTreeMap<u8, (usize, &PlaneDef)> = BTreeMap::new();
    for plane in planes {
        needed
            .entry(plane.id)
            .and_modify(|(count, _)| *count += 1)
            .or_insert((1, plane));
    }
    let mut plane_tiles: BTreeMap<u8, Vec<TileMetrics>> = BTreeMap::new();
    for (&plane_id, &(_, plane)) in &needed {
        plane_tiles.insert(
            plane_id,
            precompute_plane_tiles(tx, plane, setup.ocean, food_tenths),
        );
    }

    type PlaneCandidates = BTreeMap<u8, Vec<(u16, u16)>>;
    let mut cached: BTreeMap<(u16, u16, u8), Option<PlaneCandidates>> = BTreeMap::new();
    let mut scratch: BTreeMap<u8, Vec<(u16, u16)>> = BTreeMap::new();

    for (min_distance, stage_rules) in stages {
        let key = (
            stage_rules.edge_min,
            stage_rules.away_from_sites,
            stage_rules.site_min,
        );
        let entry = cached.entry(key).or_insert_with(|| {
            let mut by_plane = BTreeMap::new();
            for (&plane_id, &(count, plane)) in &needed {
                let h = u32::from(plane.height);
                let edge = u32::from(stage_rules.edge_min);
                let min_score = i64::from(stage_rules.site_min);
                let list: Vec<(u16, u16)> = plane_tiles[&plane_id]
                    .iter()
                    .filter(|t| {
                        let y = u32::from(t.y);
                        y >= edge
                            && y + edge < h
                            && t.min_site_dist >= stage_rules.away_from_sites
                            && t.site_score >= min_score
                    })
                    .map(|t| (t.x, t.y))
                    .collect();
                if list.len() < count {
                    return None;
                }
                by_plane.insert(plane_id, list);
            }
            Some(by_plane)
        });
        let Some(base_candidates) = entry.as_ref() else {
            continue;
        };
        if let Some(coords) = try_place_from_cached_candidates(
            tx,
            planes,
            min_distance,
            base_candidates,
            &mut scratch,
        ) {
            return Some(coords);
        }
    }
    None
}

fn place_capitals(
    tx: &mut Tx,
    setup: &NewGame,
    rules: CapitalRules,
    food_tenths: &BTreeMap<u8, i64>,
) -> Result<(), SetupError> {
    let planes = collect_capital_planes(tx, setup)?;
    let coords = match try_place_capitals_strict(tx, setup, &planes, rules, food_tenths) {
        Some(coords) => coords,
        None => {
            if rules == CapitalRules::default() {
                return Err(SetupError::NoCapitalSite);
            }
            place_capitals_relaxed(tx, setup, &planes, rules, food_tenths)
                .ok_or(SetupError::NoCapitalSite)?
        }
    };
    for (index, (plane_id, x, y)) in coords.into_iter().enumerate() {
        let race = setup.capital_races.get(index).map(String::as_str);
        create_capital(tx, plane_id, x, y, &setup.capital, race);
    }
    Ok(())
}

/// WLD-27 site rules beyond the distance between capitals: rows from the edges, the
/// squares from any site on the plane, and the maximum city size (or land count when no terrain
/// food table is provided) in the 21-square work area.
fn site_ok(
    tx: &Tx,
    plane: &PlaneDef,
    at: (u16, u16),
    ocean: u8,
    rules: CapitalRules,
    food_tenths: &BTreeMap<u8, i64>,
) -> bool {
    let (x, y) = at;
    let h = u32::from(plane.height);
    if u32::from(y) < u32::from(rules.edge_min) || u32::from(y) + u32::from(rules.edge_min) >= h {
        return false;
    }
    let away = tx.state().sites.iter().all(|(_, s)| {
        s.plane != plane.id || distance(plane.width, (s.x, s.y), at) >= rules.away_from_sites
    });
    if !away {
        return false;
    }
    let map = &tx.state().map;
    let mut land = 0u8;
    let mut total_food_tenths = 0i64;
    for dy in -2i32..=2 {
        for dx in -2i32..=2 {
            if dx.abs() == 2 && dy.abs() == 2 {
                continue;
            }
            let Some(t) = map.step(
                TileRef {
                    plane: plane.id,
                    x,
                    y,
                },
                dx,
                dy,
            ) else {
                continue;
            };
            let terrain = map.get(LayerKey::Terrain, map.index(t).unwrap_or(0));
            if terrain != Some(u32::from(ocean)) {
                land += 1;
            }
            if let Some(code) = terrain.and_then(|v| u8::try_from(v).ok()) {
                if let Some(food) = food_tenths.get(&code) {
                    total_food_tenths += *food;
                }
            }
        }
    }
    if food_tenths.is_empty() {
        land >= rules.site_min
    } else {
        total_food_tenths / 20 >= i64::from(rules.site_min)
    }
}

/// Builds one capital. Its units are `spec.units`, then the units its race has in `units_by_race`.
fn create_capital(tx: &mut Tx, plane: u8, x: u16, y: u16, spec: &CapitalSpec, race: Option<&str>) {
    let mut c = Components::new();
    let mut put = |key: &str, value: Field| {
        c.insert(ComponentKey::from(key), value);
    };
    if let Some(r) = race {
        put(crate::world_mapgen::RACE_KEY, Field::Text(String::from(r)));
    }
    if spec.fortress {
        put(FORTRESS, Field::Bool(true));
    }
    put(POPULATION, Field::Int(i64::from(spec.population)));
    put(FARMERS, Field::Int(i64::from(spec.farmers)));
    put(
        BUILDINGS,
        Field::List(spec.buildings.iter().cloned().map(Field::Text).collect()),
    );
    // Plane 0 carries no plane component (the row's default), so an Solarius capital's bytes are as before.
    if plane != 0 {
        put(PLANE_KEY, Field::Int(i64::from(plane)));
    }
    if let Some(name) = mysteries_core::cities::default_city_name(tx) {
        c.insert(
            ComponentKey::from(mysteries_core::state::NAME),
            Field::Text(name),
        );
    }
    tx.create_city(City { x, y, c });
    // No owner yet: capital owners come with T-030c, so the units have no wizard for now.
    let by_race = race
        .and_then(|r| spec.units_by_race.get(r))
        .map(Vec::as_slice)
        .unwrap_or(&[]);
    for unit in spec.units.iter().chain(by_race) {
        let mut uc = Components::new();
        uc.insert(String::from(UNIT_TYPE), Field::Text(unit.clone()));
        if plane != 0 {
            uc.insert(String::from(PLANE_KEY), Field::Int(i64::from(plane)));
        }
        let moves_left = mysteries_core::units::record_move_points(tx.state(), &uc);
        tx.create_unit(Unit {
            x,
            y,
            c: uc,
            owner: None,
            moves_left,
        });
    }
}
