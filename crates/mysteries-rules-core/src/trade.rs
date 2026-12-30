//! The trade sources of a city (T-142a; ECO-01, design, design): shore, rivers and river
//! mouths on its square, the road connections to other cities, and the race's trade gold. Read from
//! the map and the cities on every call, like the catchment; nothing is stored. standard
//! core city and terrain rules give the numbers and the connection rule.

use alloc::collections::{BTreeMap, BTreeSet, VecDeque};
use alloc::string::String;
use alloc::vec::Vec;

use mysteries_core::state::{City, GameState};
use mysteries_map::{flag, LayerKey, TileRef};
use mysteries_std::ids::CityId;

use crate::city::Bonus;
use crate::economy::TRADE;
use crate::phase::{city_int, city_race, CityContent};
use crate::setup::POPULATION;
use crate::world_mapgen::{plane_of, RACE_KEY};

/// The trade percentages, from the `core:ruleConstants/trade-cap` keys (ECO-01). A key the
/// content does not give takes the core value named in `DEFAULT_*`, so test content
/// keeps its results.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct TradeConstants {
    /// Percent of a shore square (`shoreTradePct`, standard `core rule`).
    pub shore_pct: i64,
    /// Percent of a river square (`riverTradePct`).
    pub river_pct: i64,
    /// Percent of a river square that is also next to the sea (`riverMouthTradePct`).
    pub river_mouth_pct: i64,
    /// Percentage points of gold modifier allowed per citizen (`tradeCapPerCitizenPct`).
    pub cap_per_citizen_pct: i64,
}

/// The core value of `shoreTradePct`, used when the content does not give the key.
const DEFAULT_SHORE_PCT: i64 = 10;
/// The core value of `riverTradePct`, used when the content does not give the key.
const DEFAULT_RIVER_PCT: i64 = 20;
/// The core value of `riverMouthTradePct`, used when the content does not give the key.
const DEFAULT_RIVER_MOUTH_PCT: i64 = 30;
/// The core value of `tradeCapPerCitizenPct`, used when the content does not give the key.
const DEFAULT_CAP_PER_CITIZEN_PCT: i64 = 3;

impl TradeConstants {
    /// Reads the trade keys from a `ruleConstants` table; an absent key takes its default.
    pub fn from_values(values: &BTreeMap<String, i64>) -> TradeConstants {
        let get = |key: &str, default: i64| values.get(key).copied().unwrap_or(default);
        TradeConstants {
            shore_pct: get("shoreTradePct", DEFAULT_SHORE_PCT),
            river_pct: get("riverTradePct", DEFAULT_RIVER_PCT),
            river_mouth_pct: get("riverMouthTradePct", DEFAULT_RIVER_MOUTH_PCT),
            cap_per_citizen_pct: get("tradeCapPerCitizenPct", DEFAULT_CAP_PER_CITIZEN_PCT),
        }
    }
}

/// The eight neighbours of a square, in standard's order (the order does not change the sums).
const NEIGHBOURS: [(i32, i32); 8] = [
    (-1, -1),
    (0, -1),
    (1, -1),
    (-1, 0),
    (1, 0),
    (-1, 1),
    (0, 1),
    (1, 1),
];

/// The tile of a city on its plane.
fn tile_of(city: &City) -> TileRef {
    TileRef {
        plane: plane_of(&city.c),
        x: city.x,
        y: city.y,
    }
}

/// The population of a city row, 0 when it has none.
fn population(city: &City) -> i64 {
    city_int(city, POPULATION).unwrap_or(0).max(0)
}

/// Whether a square of `tile`'s neighbours is sailable water.
fn next_to_sea(state: &GameState, tile: TileRef, c: &CityContent) -> bool {
    NEIGHBOURS.iter().any(|&(dx, dy)| {
        state
            .map
            .step(tile, dx, dy)
            .and_then(|t| state.map.index(t).ok())
            .and_then(|i| state.map.get(LayerKey::Terrain, i))
            .and_then(|code| u8::try_from(code).ok())
            .is_some_and(|code| c.land.sailable.contains(&code))
    })
}

/// The percent of a city's own square from water (ECO-01): a river mouth 30, a river on the
/// square 20 and shore 10, one of each at most. A river is a `Flags` bit; shore is a sailable
/// square next to it.
pub fn square_trade(state: &GameState, tile: TileRef, c: &CityContent) -> i64 {
    let Ok(index) = state.map.index(tile) else {
        return 0;
    };
    let river = state.map.get(LayerKey::Flags, index).unwrap_or(0) & u32::from(flag::RIVER) != 0;
    let shore = next_to_sea(state, tile, c);
    let t = &c.trade;
    match (river, shore) {
        (true, true) => t.river_mouth_pct,
        (true, false) => t.river_pct,
        (false, true) => t.shore_pct,
        (false, false) => 0,
    }
}

/// Whether a square is a road (a road or an enchanted road).
fn is_road(state: &GameState, tile: TileRef) -> bool {
    state
        .map
        .index(tile)
        .ok()
        .and_then(|i| state.map.get(LayerKey::Flags, i))
        .is_some_and(|f| f & u32::from(flag::ROAD | flag::ENCHANTED_ROAD) != 0)
}

/// The cities road-connected to the city on `tile` (ECO-01, standard
/// core rule): a path of road squares, moving to any of the eight
/// neighbours on the same plane, that starts next to the city and reaches a square next to another
/// city. A road path stays on land, so it links cities on the same landmass only.
pub fn road_connected(state: &GameState, tile: TileRef) -> Vec<CityId> {
    let mut reached: BTreeSet<TileRef> = BTreeSet::new();
    let mut queue: VecDeque<TileRef> = VecDeque::new();
    for &(dx, dy) in &NEIGHBOURS {
        if let Some(t) = state.map.step(tile, dx, dy) {
            if is_road(state, t) && reached.insert(t) {
                queue.push_back(t);
            }
        }
    }
    while let Some(here) = queue.pop_front() {
        for &(dx, dy) in &NEIGHBOURS {
            if let Some(t) = state.map.step(here, dx, dy) {
                if is_road(state, t) && reached.insert(t) {
                    queue.push_back(t);
                }
            }
        }
    }
    let mut out = Vec::new();
    for (id, other) in state.cities.iter() {
        let other_tile = tile_of(other);
        if other_tile == tile || other_tile.plane != tile.plane {
            continue;
        }
        let touches = NEIGHBOURS.iter().any(|&(dx, dy)| {
            state
                .map
                .step(other_tile, dx, dy)
                .is_some_and(|t| reached.contains(&t))
        });
        if touches {
            out.push(*id);
        }
    }
    out
}

/// The percent of road trade (ECO-01, standard): each road-connected city adds
/// its population, or half of it when it has the same race, and the sum is capped at three times
/// the city's own population.
pub fn road_trade(state: &GameState, city: &City) -> i64 {
    let tile = tile_of(city);
    let mut sum = 0;
    for id in road_connected(state, tile) {
        let Some(other) = state.cities.get(&id) else {
            continue;
        };
        let pop = population(other);
        sum += if other.c.get(RACE_KEY) == city.c.get(RACE_KEY) {
            pop / 2
        } else {
            pop
        };
    }
    sum.min(3 * population(city))
}

/// The trade terms of a city, as [`crate::economy::capped_trade`] takes them (ECO-01): the square
/// trade, the road trade and the race's trade gold. A zero term is left out.
pub fn trade_sources(state: &GameState, city: &City, c: &CityContent) -> Vec<Bonus> {
    let tile = tile_of(city);
    let terms = [
        square_trade(state, tile, c),
        road_trade(state, city),
        city_race(city, c).trade_gold,
    ];
    terms
        .into_iter()
        .filter(|&value| value != 0)
        .map(|value| Bonus {
            content: TRADE,
            value,
        })
        .collect()
}
