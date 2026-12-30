//! World steps after the wizard capitals (T-060; WLD-20, WLD-28 to WLD-30; design to design).
//! Order (WLD-23): capitals (in `setup`), neutral cities, terrain specials, rivers. Every draw is
//! on the `mapgen` stream. Numbers come from the caller's `WorldTables`, which the
//! caller reads from content; none is written here except the river length cap.
//!
//! Cities and units are rule-owned rows with no plane field, so a plane is stored as the
//! `PLANE_KEY` component. A row without it is on plane 0.

use alloc::collections::{BTreeMap, BTreeSet, VecDeque};
use alloc::string::String;
use alloc::vec;
use alloc::vec::Vec;

use mysteries_core::state::{City, ComponentKey, Components, GameState, Unit};
use mysteries_core::Tx;
use mysteries_map::{flag, LayerKey, PlaneDef, TileRef};
use mysteries_std::value::Value as Field;

use crate::mapgen::{GenError, MAPGEN_STREAM};
use crate::setup::{BUILDINGS, FARMERS, FORTRESS, POPULATION, UNIT_TYPE};
use crate::site_mapgen::gap;

/// Step names, in the order they run after the capitals (WLD-23).
pub const STEP_NEUTRAL_CITIES: &str = "neutral cities";
pub const STEP_SPECIALS: &str = "terrain specials";
pub const STEP_RIVERS: &str = "rivers";
pub const WORLD_STEPS: [&str; 3] = [STEP_NEUTRAL_CITIES, STEP_SPECIALS, STEP_RIVERS];

/// The plane of a city or unit. Absent means plane 0.
pub const PLANE_KEY: &str = "core:component/plane";
/// The race of a neutral city (WLD-20). Capitals carry none.
pub const RACE_KEY: &str = "core:component/race";

/// Maps a race record ID to the day-night mod race group:
/// 1 = Dwarves, 2 = Dark Elves, 3 = Human / High Elves, 4 = Trolls / Orcs / Reptilians, 0 = other.
pub(crate) fn day_night_race_code(race: &str) -> i64 {
    match race {
        "core:race/dwarves" => 1,
        "core:race/dark-elves" => 2,
        "core:race/human" | "core:race/high-elves" => 3,
        "core:race/trolls" | "core:race/orcs" | "core:race/reptilians" => 4,
        _ => 0,
    }
}
/// Flag bit of a river square in the `Flags` layer (WLD-23). It is `flag::RIVER`, not the road
/// bit: the river used to share bit 1 with `flag::ROAD`, so rivers gave roads' movement cost.
pub const RIVER_FLAG: u32 = flag::RIVER as u32;
/// Longest river walk, in squares, before it stops inland.
pub const RIVER_MAX_LEN: u32 = 40;

const MAPGEN_KEY: u64 = 0;
/// Draws to find each square before a step gives up on it (a multiple of the plane's squares).
const TRIES_PER_SQUARE: u32 = 8;

/// Neutral city numbers (WLD-28, WLD-29), read from content.
#[derive(Clone, Debug, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct NeutralTables {
    /// Most neutral cities per plane; fewer are placed when the map has no room (WLD-28 says "up to").
    pub per_plane: u32,
    /// Fewest squares from another city, from a node, tower or lair.
    pub city_gap: u32,
    /// Fewest squares from a wizard's fortress (a capital).
    pub fortress_gap: u32,
    /// Chance in percent that a city takes its landmass's random race; the rest take a random race of the plane.
    pub landmass_pct: u32,
    /// Difficulty index d: 0 Intro, 1 Easy, 2 Normal, 3 Hard, 4 Impossible.
    pub difficulty: u8,
    /// The races a neutral city may have (fallback when plane-specific lists are empty).
    pub races: Vec<String>,
    /// Races for neutral cities on Plane 0 (Solarius).
    #[serde(default)]
    pub solarius_races: Vec<String>,
    /// Races for neutral cities on Plane 1+ (Lunarius).
    #[serde(default)]
    pub lunarius_races: Vec<String>,
    /// Buildings by population: a city of population p has each building whose minimum is at most p,
    /// in this order (WLD-29).
    pub buildings: Vec<(u32, String)>,
    /// Buildings a race cannot build, as `(race, building)`: its neutral cities go without them.
    #[serde(default)]
    pub denied_buildings: Vec<(String, String)>,
    /// The units a garrison may be made of, in unit-table order (WLD-29).
    #[serde(default)]
    pub units: Vec<NeutralUnit>,
}

/// One unit a neutral garrison may be made of.
#[derive(Clone, Debug, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct NeutralUnit {
    pub id: String,
    pub race: String,
    /// The buildings a city needs to raise it.
    pub requires: Vec<String>,
    /// Attacks with missiles, boulders or magic. Thrown and breath attackers count as melee.
    pub ranged: bool,
}

impl NeutralTables {
    /// The garrison's melee and ranged unit for a city of `race` with `buildings`: of each kind the
    /// last in table order that those buildings can raise.
    fn garrison_of(&self, race: &str, buildings: &[&str]) -> (Option<&str>, Option<&str>) {
        let best = |ranged: bool| {
            self.units
                .iter()
                .rfind(|u| {
                    u.ranged == ranged
                        && u.race == race
                        && u.requires.iter().all(|b| buildings.contains(&b.as_str()))
                })
                .map(|u| u.id.as_str())
        };
        (best(false), best(true))
    }
}

/// Special numbers of one plane (WLD-30): one eligible square in `one_in` takes a special, drawn
/// per terrain from `table` (`terrain code`, then `(special code, weight)` pairs).
#[derive(Clone, Debug, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct SpecialPlane {
    pub one_in: u32,
    pub table: Vec<(u8, Vec<(u8, u32)>)>,
}

/// Special numbers of every plane, in plane order.
#[derive(Clone, Debug, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct SpecialTables {
    pub planes: Vec<SpecialPlane>,
}

/// Capital site rules (WLD-27). A zero field turns its rule off.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct CapitalRules {
    /// Fewest rows from the top and bottom edge.
    pub edge_min: u16,
    /// Fewest squares from any node, tower or lair on the capital's plane.
    pub away_from_sites: u16,
    /// Fewest non-ocean squares in the city's 21-square work area (the site's maximum size, design).
    pub site_min: u8,
}

/// Everything the world steps read.
///
/// Note on `core:terrain/shore`: mapgen places only `ocean` for water tiles. Coastal/shore
/// effects (renderer coast edges, `shoreTradePct`, and building `needsAdjacent` checks) are
/// derived dynamically from adjacency to `sailable` (`ocean`) tiles rather than a separate mapgen
/// terrain (see `docs/art/terrain.md` and `trade::square_trade`).
#[derive(Clone, Debug, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct WorldTables {
    pub ocean: u8,
    pub capital: CapitalRules,
    pub neutral: NeutralTables,
    pub specials: SpecialTables,
    /// Rivers per plane (WLD-23: 10).
    pub rivers_per_plane: u32,
    /// Terrain food in tenths by terrain layer code, used to enforce `capital.site_min` as
    /// actual city max size (food_tenths / 20 >= site_min). Empty falls back to land count.
    #[serde(default)]
    pub food_tenths: BTreeMap<u8, i64>,
    /// Optional terrain elevation rank by terrain layer code (higher = higher ground, e.g.
    /// mountains 3, hills 2, plains/forest 1, swamp 0). Empty falls back to uniform land height.
    #[serde(default)]
    pub terrain_elevation: BTreeMap<u8, u8>,
}

/// The plane a city or unit stands on.
pub fn plane_of(c: &Components) -> u8 {
    match c.get(PLANE_KEY) {
        Some(Field::Int(p)) => u8::try_from(*p).unwrap_or(0),
        _ => 0,
    }
}

/// Checks the tables: the ocean is not in any table, weights are above zero, special codes are
/// not zero, and every plane has a table.
pub fn check(t: &WorldTables, planes: usize) -> Result<(), GenError> {
    let bad = |m: &str| GenError::Params(String::from(m));
    if t.specials.planes.len() != planes {
        return Err(bad("one special table per plane"));
    }
    if t.neutral.races.is_empty() && t.neutral.per_plane > 0 {
        return Err(bad("neutral cities need races"));
    }
    if t.neutral.landmass_pct > 100 || t.neutral.difficulty > 4 {
        return Err(bad("landmassPct must be at most 100 and difficulty 0 to 4"));
    }
    for p in &t.specials.planes {
        if p.one_in == 0 {
            return Err(bad("a special chance of one in zero"));
        }
        for (terrain, list) in &p.table {
            if *terrain == t.ocean || list.iter().any(|(s, w)| *s == 0 || *w == 0) {
                return Err(bad(
                    "special table holds ocean, a zero code or a zero weight",
                ));
            }
        }
    }
    Ok(())
}

/// Labels each land square with its landmass (4-neighbour, wrapping east–west); 0 is ocean.
pub(crate) fn landmass_labels(state: &GameState, plane: &PlaneDef, ocean: u8) -> Vec<u32> {
    let w = usize::from(plane.width);
    let n = plane.tiles() as usize;
    let mut labels = vec![0u32; n];
    let mut next = 1u32;
    let map = &state.map;
    for start in 0..n {
        if labels[start] != 0 {
            continue;
        }
        let tile = TileRef {
            plane: plane.id,
            x: (start % w) as u16,
            y: (start / w) as u16,
        };
        if map.get(LayerKey::Terrain, map.index(tile).unwrap_or(0)) == Some(u32::from(ocean)) {
            continue;
        }
        labels[start] = next;
        let mut queue = VecDeque::from([tile]);
        while let Some(t) = queue.pop_front() {
            for (dx, dy) in [(0, -1), (1, 0), (0, 1), (-1, 0)] {
                let Some(nb) = map.step(t, dx, dy) else {
                    continue;
                };
                let i = usize::from(nb.y) * w + usize::from(nb.x);
                if labels[i] != 0
                    || map.get(LayerKey::Terrain, map.index(nb).unwrap_or(0))
                        == Some(u32::from(ocean))
                {
                    continue;
                }
                labels[i] = next;
                queue.push_back(nb);
            }
        }
        next += 1;
    }
    labels
}

/// Marks every tile within Chebyshev distance `< need` (east–west wrapping) as ineligible.
fn mask_gap(mask: &mut [bool], plane: &PlaneDef, cx: u16, cy: u16, need: u32) {
    if need == 0 || plane.width == 0 || plane.height == 0 {
        return;
    }
    let w = i64::from(plane.width);
    let h = i64::from(plane.height);
    let r = i64::from(need) - 1;
    let y_lo = (i64::from(cy) - r).max(0);
    let y_hi = (i64::from(cy) + r).min(h - 1);
    if y_lo > y_hi {
        return;
    }
    let w_usize = usize::from(plane.width);
    if cx < plane.width && r < w / 2 {
        for y in y_lo..=y_hi {
            let row = (y as usize) * w_usize;
            for dx in -r..=r {
                let x = (i64::from(cx) + dx).rem_euclid(w) as usize;
                mask[row + x] = false;
            }
        }
    } else {
        for y in y_lo..=y_hi {
            let y_u16 = y as u16;
            let row = usize::from(y_u16) * w_usize;
            for x in 0..plane.width {
                if gap(plane.width, (cx, cy), (x, y_u16)) < need {
                    mask[row + usize::from(x)] = false;
                }
            }
        }
    }
}

/// Neutral cities (WLD-20, WLD-28, WLD-29): up to `per_plane` per plane, each with a race, a
/// population, buildings and a garrison. Stops early on a plane with no room left.
pub fn neutral_cities(tx: &mut Tx, t: &WorldTables) -> Result<(), GenError> {
    const DIRS: [(i32, i32); 8] = [
        (0, -1),
        (1, -1),
        (1, 0),
        (1, 1),
        (0, 1),
        (-1, 1),
        (-1, 0),
        (-1, -1),
    ];
    let planes: Vec<PlaneDef> = tx.state().map.planes.clone();
    for plane in &planes {
        let w = usize::from(plane.width);
        let n = plane.tiles() as usize;
        let labels = landmass_labels(tx.state(), plane, t.ocean);
        let max_label = labels.iter().copied().max().unwrap_or(0) as usize;
        let mut label_sizes = vec![0u32; max_label + 1];
        for &l in &labels {
            if l != 0 {
                label_sizes[l as usize] += 1;
            }
        }
        let mut base_ok: Vec<bool> = labels.iter().map(|&l| l != 0).collect();
        for (_, s) in tx.state().sites.iter() {
            if s.plane == plane.id {
                mask_gap(&mut base_ok, plane, s.x, s.y, t.neutral.city_gap);
            }
        }
        for (_, c) in tx.state().cities.iter() {
            if plane_of(&c.c) != plane.id {
                continue;
            }
            let fortress = matches!(c.c.get(FORTRESS), Some(Field::Bool(true)));
            let need = if fortress {
                t.neutral.fortress_gap
            } else {
                t.neutral.city_gap
            };
            mask_gap(&mut base_ok, plane, c.x, c.y, need);
        }
        let mut is_shore = vec![false; n];
        {
            let map = &tx.state().map;
            let ocean = u32::from(t.ocean);
            for li in 0..n {
                if !base_ok[li] {
                    continue;
                }
                let tile = TileRef {
                    plane: plane.id,
                    x: (li % w) as u16,
                    y: (li / w) as u16,
                };
                if DIRS.iter().any(|&(dx, dy)| {
                    map.step(tile, dx, dy).is_some_and(|nb| {
                        map.get(LayerKey::Terrain, map.index(nb).unwrap_or(0)) == Some(ocean)
                    })
                }) {
                    is_shore[li] = true;
                }
            }
        }
        let mut landmass_race: BTreeMap<u32, usize> = BTreeMap::new();
        let budget = plane.tiles().saturating_mul(TRIES_PER_SQUARE);
        let mut placed = 0u32;
        for (allow_shore, target, pass_budget, min_landmass) in [
            (false, t.neutral.per_plane, budget, 1u32),
            (
                true,
                t.neutral.per_plane,
                plane.tiles().saturating_mul(2),
                5u32,
            ),
            (true, 1, 0u32, 1u32),
        ] {
            if placed >= target {
                continue;
            }
            if min_landmass == 1 && allow_shore && placed > 0 {
                continue;
            }
            let mut eligible: Vec<bool> = (0..n)
                .map(|li| {
                    base_ok[li]
                        && (allow_shore || !is_shore[li])
                        && label_sizes[labels[li] as usize] >= min_landmass
                })
                .collect();
            let mut failed = 0u32;
            while placed < target && failed < pass_budget {
                let x = tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, u32::from(plane.width)) - 1;
                let y = tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, u32::from(plane.height)) - 1;
                let tile = TileRef {
                    plane: plane.id,
                    x: x as u16,
                    y: y as u16,
                };
                if !eligible[usize::from(tile.y) * w + usize::from(tile.x)] {
                    failed += 1;
                    continue;
                }
                place_neutral_at(tx, tile, plane, t, &labels, &mut landmass_race);
                mask_gap(&mut base_ok, plane, tile.x, tile.y, t.neutral.city_gap);
                mask_gap(&mut eligible, plane, tile.x, tile.y, t.neutral.city_gap);
                placed += 1;
            }
            if placed < target {
                let start_x =
                    (tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, u32::from(plane.width)) - 1) as u16;
                let start_y =
                    (tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, u32::from(plane.height)) - 1) as u16;
                'scan: for dy in 0..plane.height {
                    let y = (start_y + dy) % plane.height;
                    let row = usize::from(y) * w;
                    for dx in 0..plane.width {
                        if placed >= target {
                            break 'scan;
                        }
                        let x = (start_x + dx) % plane.width;
                        if eligible[row + usize::from(x)] {
                            let tile = TileRef {
                                plane: plane.id,
                                x,
                                y,
                            };
                            place_neutral_at(tx, tile, plane, t, &labels, &mut landmass_race);
                            mask_gap(&mut base_ok, plane, tile.x, tile.y, t.neutral.city_gap);
                            mask_gap(&mut eligible, plane, tile.x, tile.y, t.neutral.city_gap);
                            placed += 1;
                        }
                    }
                }
            }
        }
    }
    Ok(())
}

fn place_neutral_at(
    tx: &mut Tx,
    tile: TileRef,
    plane: &PlaneDef,
    t: &WorldTables,
    labels: &[u32],
    landmass_race: &mut BTreeMap<u32, usize>,
) {
    let plane_races: &[String] = if plane.id == 0 {
        if t.neutral.solarius_races.is_empty() {
            &t.neutral.races
        } else {
            &t.neutral.solarius_races
        }
    } else if t.neutral.lunarius_races.is_empty() {
        &t.neutral.races
    } else {
        &t.neutral.lunarius_races
    };
    let label = labels[usize::from(tile.y) * usize::from(plane.width) + usize::from(tile.x)];
    let landmass = tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, 100) <= t.neutral.landmass_pct;
    let race = if landmass && label != 0 {
        match landmass_race.get(&label) {
            Some(r) => *r,
            None => {
                let r = pick_race(tx, plane_races.len());
                landmass_race.insert(label, r);
                r
            }
        }
    } else {
        pick_race(tx, plane_races.len())
    };
    let pop = population(tx, t.neutral.difficulty);
    create_neutral_city(tx, tile, race_name(plane_races, race), pop, &t.neutral);
}

fn pick_race(tx: &mut Tx, count: usize) -> usize {
    tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, count as u32) as usize - 1
}

fn race_name(races: &[String], i: usize) -> &str {
    races.get(i).map_or("", String::as_str)
}

/// WLD-28: 1 + (d + 1) / 3 + 1d4; on Hard and Impossible one city in five takes (d + 1) / 3 + 1d10.
fn population(tx: &mut Tx, difficulty: u8) -> u32 {
    let base = (u32::from(difficulty) + 1) / 3;
    if difficulty >= 3 && tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, 5) == 1 {
        return base + tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, 10);
    }
    1 + base + tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, 4)
}

fn create_neutral_city(tx: &mut Tx, tile: TileRef, race: &str, pop: u32, n: &NeutralTables) {
    let mut c = Components::new();
    let mut put = |key: &str, value: Field| {
        c.insert(ComponentKey::from(key), value);
    };
    put(POPULATION, Field::Int(i64::from(pop)));
    put(FARMERS, Field::Int(0));
    put(RACE_KEY, Field::Text(String::from(race)));
    put(PLANE_KEY, Field::Int(i64::from(tile.plane)));
    let built: Vec<&str> = n
        .buildings
        .iter()
        .filter(|(min, id)| {
            *min <= pop && !n.denied_buildings.iter().any(|(r, b)| r == race && b == id)
        })
        .map(|(_, id)| id.as_str())
        .collect();
    let buildings = built.iter().map(|id| Field::Text(String::from(*id)));
    put(BUILDINGS, Field::List(buildings.collect()));
    if let Some(name) = mysteries_core::cities::default_city_name(tx) {
        c.insert(
            ComponentKey::from(mysteries_core::state::NAME),
            Field::Text(name),
        );
    }
    tx.create_city(City {
        x: tile.x,
        y: tile.y,
        c,
    });
    let garrison = pop / 4;
    let (melee, ranged) = n.garrison_of(race, &built);
    let melee_count = if ranged.is_none() {
        garrison * 2
    } else {
        garrison
    };
    if let Some(melee) = melee {
        place_units(tx, tile, melee, melee_count);
    }
    if let Some(r) = ranged {
        place_units(tx, tile, r, garrison);
    }
}

fn place_units(tx: &mut Tx, tile: TileRef, unit_type: &str, count: u32) {
    for _ in 0..count {
        let mut c = Components::new();
        c.insert(
            String::from(UNIT_TYPE),
            Field::Text(String::from(unit_type)),
        );
        c.insert(String::from(PLANE_KEY), Field::Int(i64::from(tile.plane)));
        let moves_left = mysteries_core::units::record_move_points(tx.state(), &c);
        tx.create_unit(Unit {
            x: tile.x,
            y: tile.y,
            c,
            owner: None,
            moves_left,
        });
    }
}

/// Terrain specials (WLD-30): each eligible square (its terrain is in the plane's table, and no
/// city stands on it) takes a special with chance 1 in `one_in`, the special drawn by weight.
pub fn specials(tx: &mut Tx, t: &WorldTables) -> Result<(), GenError> {
    let planes: Vec<PlaneDef> = tx.state().map.planes.clone();
    for plane in &planes {
        let table = &t.specials.planes[usize::from(plane.id)];
        let w = usize::from(plane.width);
        let mut by_terrain: [Option<&[(u8, u32)]>; 256] = [None; 256];
        for (code, list) in &table.table {
            by_terrain[usize::from(*code)] = Some(list.as_slice());
        }
        let mut has_city = vec![false; plane.tiles() as usize];
        for (_, c) in tx.state().cities.iter() {
            if plane_of(&c.c) == plane.id && c.x < plane.width && c.y < plane.height {
                has_city[usize::from(c.y) * w + usize::from(c.x)] = true;
            }
        }
        for y in 0..plane.height {
            let row = usize::from(y) * w;
            for x in 0..plane.width {
                let tile = TileRef {
                    plane: plane.id,
                    x,
                    y,
                };
                let index = tile_index(tx, tile)?;
                let terrain = tx.state().map.get(LayerKey::Terrain, index).unwrap_or(0);
                let Some(list) = by_terrain.get(terrain as usize).copied().flatten() else {
                    continue;
                };
                if has_city[row + usize::from(x)]
                    || tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, table.one_in) != 1
                {
                    continue;
                }
                let total: u32 = list.iter().map(|(_, w)| *w).sum();
                let mut roll = tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, total);
                let mut special = list[0].0;
                for &(code, weight) in list {
                    if roll <= weight {
                        special = code;
                        break;
                    }
                    roll -= weight;
                }
                tx.set_tile(tile, LayerKey::Special, u32::from(special))?;
            }
        }
    }
    Ok(())
}

/// Rivers (WLD-23): on each plane, `rivers_per_plane` walks start on inland / highland land
/// squares and flow downhill toward the ocean (or merge into an existing river as a tributary)
/// without ever forming closed cycles or touching themselves, stopping at the coast, on a
/// tributary merge, when no cycle-safe step is open, or after `RIVER_MAX_LEN` squares.
pub fn rivers(tx: &mut Tx, t: &WorldTables) -> Result<(), GenError> {
    let planes: Vec<PlaneDef> = tx.state().map.planes.clone();
    for plane in &planes {
        let dist_to_ocean = ocean_distances(&tx.state().map, plane, t.ocean);
        for _ in 0..t.rivers_per_plane {
            let Some(mut cur) = pick_river_start(tx, plane, t, &dist_to_ocean)? else {
                continue;
            };
            let mut walk: BTreeSet<u32> = BTreeSet::new();
            let mut prev_dir: Option<(i32, i32)> = None;
            let mut stalled: u32 = 0;

            for _ in 0..RIVER_MAX_LEN {
                flag_river(tx, cur)?;
                let cur_idx = tile_index(tx, cur)?;
                walk.insert(cur_idx);

                let map = &tx.state().map;
                let dirs = [(0, -1), (1, 0), (0, 1), (-1, 0)];
                let mut steps_buf = [((0i32, 0i32), cur); 4];
                let mut steps_len = 0usize;
                for &(dx, dy) in &dirs {
                    if let Some(n) = map.step(cur, dx, dy) {
                        steps_buf[steps_len] = ((dx, dy), n);
                        steps_len += 1;
                    }
                }
                let steps = &steps_buf[..steps_len];

                if steps.iter().any(|&(_, n)| {
                    map.get(LayerKey::Terrain, map.index(n).unwrap_or(0))
                        == Some(u32::from(t.ocean))
                }) {
                    break;
                }

                // Only allow steps that preserve the tree invariant (zero cycles):
                // - 1 river neighbor (`cur`): extends `walk` as a leaf.
                // - 2 river neighbors (`cur` + `other` not in `walk`): merges `walk` into another
                //   river component as a tributary, after which we immediately stop.
                let mut cand_buf = [((0i32, 0i32), cur, false); 4];
                let mut cand_len = 0usize;
                for &(dir, n) in steps {
                    let n_idx = map.index(n).map_err(|_| GenError::Unreachable)?;
                    if map.get(LayerKey::Terrain, n_idx) == Some(u32::from(t.ocean))
                        || map.get(LayerKey::Flags, n_idx).unwrap_or(0) & RIVER_FLAG != 0
                    {
                        continue;
                    }
                    let (r_buf, r_len) = river_neighbors(map, n);
                    let merges = match &r_buf[..r_len] {
                        [only] if *only == cur => false,
                        [a, b] if *a == cur || *b == cur => {
                            let other = if *a == cur { *b } else { *a };
                            let other_idx = map.index(other).map_err(|_| GenError::Unreachable)?;
                            if walk.contains(&other_idx) {
                                continue;
                            }
                            true
                        }
                        _ => continue,
                    };
                    cand_buf[cand_len] = (dir, n, merges);
                    cand_len += 1;
                }
                let candidates = &cand_buf[..cand_len];

                if candidates.is_empty() {
                    break;
                }

                let cur_d = dist_to_ocean[local_index(plane, cur)];
                let cur_elev = terrain_elev(map, t, cur_idx);

                let has_strict_downhill = candidates
                    .iter()
                    .any(|&(_, n, _)| dist_to_ocean[local_index(plane, n)] < cur_d);
                let has_non_uphill = candidates
                    .iter()
                    .any(|&(_, n, _)| dist_to_ocean[local_index(plane, n)] <= cur_d);

                let mut pool_buf = [((0i32, 0i32), cur, false); 4];
                let mut pool_len = 0usize;
                if stalled >= 2 && has_strict_downhill {
                    for &c in candidates {
                        if dist_to_ocean[local_index(plane, c.1)] < cur_d {
                            pool_buf[pool_len] = c;
                            pool_len += 1;
                        }
                    }
                } else if has_non_uphill {
                    for &c in candidates {
                        if dist_to_ocean[local_index(plane, c.1)] <= cur_d {
                            pool_buf[pool_len] = c;
                            pool_len += 1;
                        }
                    }
                } else {
                    pool_buf[..cand_len].copy_from_slice(candidates);
                    pool_len = cand_len;
                }

                // Prefer not climbing into higher terrain when a lower-or-equal step exists.
                let has_non_climbing = pool_buf[..pool_len].iter().any(|&(_, n, _)| {
                    let n_idx = map.index(n).unwrap_or(0);
                    terrain_elev(map, t, n_idx) <= cur_elev
                });
                if has_non_climbing {
                    let mut write = 0usize;
                    for read in 0..pool_len {
                        let entry = pool_buf[read];
                        let n_idx = map.index(entry.1).unwrap_or(0);
                        if terrain_elev(map, t, n_idx) <= cur_elev {
                            pool_buf[write] = entry;
                            write += 1;
                        }
                    }
                    pool_len = write;
                }

                let mut weighted_buf = [((0i32, 0i32), cur, false, 0u32); 4];
                let mut total_w = 0u32;
                for (i, &(dir, n, merges)) in pool_buf[..pool_len].iter().enumerate() {
                    let n_idx = map.index(n).unwrap_or(0);
                    let n_d = dist_to_ocean[local_index(plane, n)];
                    let n_elev = terrain_elev(map, t, n_idx);
                    let mut w = if n_d < cur_d {
                        if n_elev < cur_elev {
                            6
                        } else {
                            4
                        }
                    } else {
                        1
                    };
                    if prev_dir == Some(dir) {
                        w += 1;
                    }
                    if merges {
                        w += 2;
                    }
                    total_w += w;
                    weighted_buf[i] = (dir, n, merges, w);
                }

                let mut roll = tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, total_w);
                let mut chosen = weighted_buf[0];
                for &entry in &weighted_buf[..pool_len] {
                    if roll <= entry.3 {
                        chosen = entry;
                        break;
                    }
                    roll -= entry.3;
                }

                let (dir, next, merges, _) = chosen;
                let next_d = dist_to_ocean[local_index(plane, next)];
                stalled = if next_d < cur_d { 0 } else { stalled + 1 };
                prev_dir = Some(dir);

                if merges {
                    flag_river(tx, next)?;
                    break;
                }
                cur = next;
            }
        }
    }
    Ok(())
}

fn local_index(plane: &PlaneDef, tile: TileRef) -> usize {
    usize::from(tile.y) * usize::from(plane.width) + usize::from(tile.x)
}

fn terrain_elev(map: &mysteries_map::MapState, t: &WorldTables, index: u32) -> u8 {
    let code = map.get(LayerKey::Terrain, index).unwrap_or(0) as u8;
    t.terrain_elevation.get(&code).copied().unwrap_or(1)
}

fn river_neighbors(map: &mysteries_map::MapState, tile: TileRef) -> ([TileRef; 4], usize) {
    let mut out = [tile; 4];
    let mut len = 0usize;
    for (dx, dy) in [(0, -1), (1, 0), (0, 1), (-1, 0)] {
        if let Some(n) = map.step(tile, dx, dy) {
            if map
                .get(LayerKey::Flags, map.index(n).unwrap_or(0))
                .unwrap_or(0)
                & RIVER_FLAG
                != 0
            {
                out[len] = n;
                len += 1;
            }
        }
    }
    (out, len)
}

fn ocean_distances(map: &mysteries_map::MapState, plane: &PlaneDef, ocean: u8) -> Vec<u32> {
    let n = plane.tiles() as usize;
    let w = usize::from(plane.width);
    let mut dist = vec![u32::MAX; n];
    let mut queue = VecDeque::new();
    for (i, d) in dist.iter_mut().enumerate().take(n) {
        let tile = TileRef {
            plane: plane.id,
            x: (i % w) as u16,
            y: (i / w) as u16,
        };
        if map.get(LayerKey::Terrain, map.index(tile).unwrap_or(0)) == Some(u32::from(ocean)) {
            *d = 0;
            queue.push_back(tile);
        }
    }
    while let Some(cur) = queue.pop_front() {
        let cur_d = dist[local_index(plane, cur)];
        for (dx, dy) in [(0, -1), (1, 0), (0, 1), (-1, 0)] {
            if let Some(next) = map.step(cur, dx, dy) {
                let li = local_index(plane, next);
                if dist[li] == u32::MAX {
                    dist[li] = cur_d + 1;
                    queue.push_back(next);
                }
            }
        }
    }
    dist
}

fn pick_river_start(
    tx: &mut Tx,
    plane: &PlaneDef,
    t: &WorldTables,
    dist_to_ocean: &[u32],
) -> Result<Option<TileRef>, GenError> {
    let budget = plane.tiles().saturating_mul(TRIES_PER_SQUARE);
    let sample_window = budget.min(64);
    let mut best: Option<(u32, TileRef)> = None;
    for attempt in 0..budget {
        let x = (tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, u32::from(plane.width)) - 1) as u16;
        let y = (tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, u32::from(plane.height)) - 1) as u16;
        let tile = TileRef {
            plane: plane.id,
            x,
            y,
        };
        let map = &tx.state().map;
        let index = map.index(tile).map_err(|_| GenError::Unreachable)?;
        if map.get(LayerKey::Terrain, index) != Some(u32::from(t.ocean))
            && map.get(LayerKey::Flags, index).unwrap_or(0) & RIVER_FLAG == 0
            && river_neighbors(map, tile).1 == 0
        {
            let d = dist_to_ocean[local_index(plane, tile)];
            let elev = terrain_elev(map, t, index);
            let inland_bonus = if d >= 2 { 100 } else { 0 };
            let score = inland_bonus + u32::from(elev) * 16 + d.min(12) * 2;
            if best.is_none_or(|(best_score, _)| score > best_score) {
                best = Some((score, tile));
            }
            if attempt >= sample_window {
                break;
            }
        }
    }
    Ok(best.map(|(_, tile)| tile))
}

fn tile_index(tx: &Tx, tile: TileRef) -> Result<u32, GenError> {
    tx.state()
        .map
        .index(tile)
        .map_err(|_| GenError::Unreachable)
}

fn flag_river(tx: &mut Tx, tile: TileRef) -> Result<(), GenError> {
    let index = tile_index(tx, tile)?;
    let map = &tx.state().map;
    let flags = map.get(LayerKey::Flags, index).unwrap_or(0);
    tx.set_tile(tile, LayerKey::Flags, flags | RIVER_FLAG)?;
    Ok(())
}
