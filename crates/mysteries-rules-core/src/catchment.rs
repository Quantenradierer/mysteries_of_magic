//! City catchment (T-067; CTY-03, WLD-06, WLD-09, WLD-10; design to design).
//!
//! A city's catchment is the squares around it on its plane, read from the map every time: the
//! shape and the excluded flags come from `ruleConstants`, the food from terrain records and the
//! yields from special records. A square that another city's catchment also holds is shared: it
//! counts in full for food and half for specials (WLD-10). Nothing is stored; the stats read this.

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::vec::Vec;

use mysteries_core::state::GameState;
use mysteries_map::{LayerKey, TileRef};
use mysteries_std::ids::CityId;

use crate::city::MissingConstant;
use crate::economy::Mineral;
use crate::nodes::NODE_KIND;
use crate::site_mapgen::{KIND_KEY, NODE_TYPE_KEY};
use crate::world_mapgen::plane_of;
use mysteries_std::value::Value;

/// The largest radius a catchment may have. The default is 2 (5 × 5).
const MAX_RADIUS: i64 = 8;

/// The shape and the excluded flags of a catchment (CTY-03), from `ruleConstants`:
/// `catchmentRadius` (2 gives 5 × 5), `catchmentCornersCut` (1 removes the four corners, so 21
/// squares) and `catchmentExcludedFlags` (a bit mask of `Flags` layer bits; a square with any of
/// them is left out, for example corruption, which is 4).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct CatchmentRules {
    pub radius: i32,
    pub cut_corners: bool,
    pub excluded_flags: u32,
}

impl CatchmentRules {
    /// Reads the catchment constants. Missing keys, a radius outside 0 to 8, a corner flag that is
    /// not 0 or 1, and a negative mask are refused by name.
    pub fn from_values(
        values: &BTreeMap<alloc::string::String, i64>,
    ) -> Result<Self, MissingConstant> {
        let get = |key: &'static str| values.get(key).copied().ok_or(MissingConstant(key));
        let radius = get("catchmentRadius")?;
        if !(0..=MAX_RADIUS).contains(&radius) {
            return Err(MissingConstant("catchmentRadius"));
        }
        let cut = get("catchmentCornersCut")?;
        if cut != 0 && cut != 1 {
            return Err(MissingConstant("catchmentCornersCut"));
        }
        let excluded = get("catchmentExcludedFlags")?;
        let excluded_flags =
            u32::try_from(excluded).map_err(|_| MissingConstant("catchmentExcludedFlags"))?;
        Ok(CatchmentRules {
            radius: i32::try_from(radius).map_err(|_| MissingConstant("catchmentRadius"))?,
            cut_corners: cut == 1,
            excluded_flags,
        })
    }

    /// Invokes `f(dx, dy)` for each offset of the shape, centre included, in row order.
    fn for_each_offset(&self, mut f: impl FnMut(i32, i32)) {
        let r = self.radius;
        let cut = self.cut_corners && r > 0;
        for dy in -r..=r {
            for dx in -r..=r {
                if cut && dx.abs() == r && dy.abs() == r {
                    continue;
                }
                f(dx, dy);
            }
        }
    }

    /// The offsets of the squares of the shape, centre included, in row order.
    pub fn offsets(&self) -> Vec<(i32, i32)> {
        let mut out = Vec::new();
        self.for_each_offset(|dx, dy| out.push((dx, dy)));
        out
    }
}

/// The yield of one special (WLD-09): gold per turn, and maximum population added.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct SpecialYield {
    pub gold: i64,
    pub max_size: i64,
    /// The weapon grade the square gives a city's units (UNT-03, design). 0: none.
    pub weapon_grade: u8,
    /// Outpost growth the square adds when it is a mineral, in percent (CTY-02): Iron and Silver
    /// 5, other minerals 10. 0: none.
    pub outpost_growth: i64,
    /// Magic power the square adds to its city's owner (ECO-07, WLD-09: Mithril 1, Adamantium 2,
    /// Moonstone 3, Starquartz 5). 0: none.
    pub power: i64,
    /// Unit production cost percent adjustment (WLD-09: Iron Ore -5, Coal -10). 0: none.
    pub unit_cost_pct: i64,
}

/// Terrain food and special yields by layer code, from content (WLD-06, WLD-09). A code missing
/// from a table gives nothing.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Landscape {
    /// Food of a terrain, in tenths (grassland 1.5 is 15).
    pub food_tenths: BTreeMap<u8, i64>,
    /// Yield of a special, keyed by its layer code (its content index plus one; 0 is none).
    pub specials: BTreeMap<u8, SpecialYield>,
    /// Production percent a terrain adds to its square (CTY-10, ECO-01 terrain bonus), by layer
    /// code. A code missing from the table gives nothing.
    pub production_pct: BTreeMap<u8, i64>,
    /// Gold percent a terrain adds to its city's gold (ECO-01, T-825a): River 20, Shore 10. By
    /// layer code; a code missing from the table gives nothing. A shared square gives half (WLD-10).
    pub gold_pct: BTreeMap<u8, i64>,
    /// Production percent a magic node adds to its square (CTY-10, WLD-06), by the node's realm
    /// ID (for example `core:realm/chaos`). A realm missing from the table gives nothing. The
    /// values come from the caller, not from a map layer: a node is a site.
    pub node_production_pct: BTreeMap<alloc::string::String, i64>,
    /// The `building` IDs that make a special's square auto-dispel the curses on its city (WLD-09,
    /// Nightshade, T-825a), keyed by the special's layer code: the city must have one of them. A
    /// code missing from the table dispels nothing.
    pub dispels_curses_with: BTreeMap<u8, Vec<alloc::string::String>>,
    /// The spell record IDs that are curses (WLD-09, T-825a): the only enchantments the Nightshade
    /// phase auto-dispels. A blessing such as Prosperity is not in the set and survives. Built from
    /// the spell records whose category names a curse (`city curse`, `node curse`, ...).
    pub curses: BTreeSet<alloc::string::String>,
    /// Sailable water codes (ECO-01): a square next to one is shore and gives trade. Read by the
    /// trade sources in `trade`.
    pub sailable: BTreeSet<u8>,
    /// The volcano terrain's code: the volcano power term counts owned squares of it.
    /// `None` gives no volcano term.
    pub volcano: Option<u8>,
}

/// What a city's catchment gives it: the maximum population from its food (CTY-03), the maximum
/// population from its specials (Wild Game), and its mineral squares (ECO-01).
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Reading {
    /// Half the food of the catchment, in whole food: the first part of the maximum size.
    pub half_food: i64,
    /// Maximum population the specials add (shared squares count half).
    pub special_size: i64,
    /// Gold squares, each with its gold and whether it is shared.
    pub minerals: Vec<Mineral>,
    /// The highest weapon grade a square of the catchment gives (UNT-03). 0: none.
    pub weapon_grade: u8,
    /// The magic power of each mineral square as `(base power, shared)` (ECO-07, T-146a, T-146b).
    /// The caller applies the owner's and the city's multipliers per square (standard
    /// core rule), so the reader keeps only the content's base power.
    pub mineral_power_squares: Vec<(i64, bool)>,
    /// Production percent the terrain and node squares add, summed; a shared square gives half
    /// (WLD-10).
    pub production_pct: i64,
    /// Gold percent the terrain squares add to the city's gold (ECO-01, T-825a): River 20, Shore
    /// 10; a shared square gives half (WLD-10).
    pub gold_pct: i64,
    /// The outpost growth of each non-excluded square, in shape order; 0 for none (CTY-02).
    pub mineral_squares: Vec<i64>,
    /// Unit production cost percent adjustment of each Iron/Coal mineral square as `(unit_cost_pct, shared)` (WLD-10).
    pub unit_cost_squares: Vec<(i64, bool)>,
    /// Unrounded catchment food in twentieths of 1 food before `/ 40` into `half_food`.
    pub food_twentieths: i64,
    /// Per-terrain catchment weight.
    pub terrain_weights: BTreeMap<u8, i64>,
}

/// Maximum number of squares in a catchment (`(2 * MAX_RADIUS + 1)^2`).
const MAX_SQUARES: usize = ((2 * MAX_RADIUS as usize) + 1) * ((2 * MAX_RADIUS as usize) + 1);

/// Writes the non-excluded square indices around `centre` into `buf`, returning the slice.
fn fill_included_at<'a>(
    state: &GameState,
    centre: TileRef,
    rules: &CatchmentRules,
    buf: &'a mut [u32; MAX_SQUARES],
    known: impl Fn(u32) -> bool,
) -> &'a [u32] {
    let mut len = 0usize;
    rules.for_each_offset(|dx, dy| {
        let Some(tile) = state.map.step(centre, dx, dy) else {
            return;
        };
        let Ok(index) = state.map.index(tile) else {
            return;
        };
        let flags = state.map.get(LayerKey::Flags, index).unwrap_or(0);
        if flags & rules.excluded_flags == 0 && known(index) {
            buf[len] = index;
            len += 1;
        }
    });
    &buf[..len]
}

/// One square of a city's catchment as the city screen draws it (T-108a): its offset from the
/// city, its terrain and special codes, and whether the catchment rules leave it out.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Square {
    pub dx: i32,
    pub dy: i32,
    pub terrain: u32,
    pub special: u32,
    pub excluded: bool,
}

/// The squares of `city`'s catchment shape, excluded ones marked, in shape order. `None` when the
/// city is absent. Reads only.
pub fn squares(state: &GameState, city: CityId, rules: &CatchmentRules) -> Option<Vec<Square>> {
    let row = state.cities.get(&city)?;
    let centre = TileRef {
        plane: plane_of(&row.c),
        x: row.x,
        y: row.y,
    };
    Some(squares_at(state, centre, rules, |_| true))
}

/// The same around `centre`, with or without a city there. A square whose map index is not `known`
/// is excluded and tells nothing of its land.
pub fn squares_at(
    state: &GameState,
    centre: TileRef,
    rules: &CatchmentRules,
    known: impl Fn(u32) -> bool,
) -> Vec<Square> {
    let mut out = Vec::new();
    for (dx, dy) in rules.offsets() {
        let Some(index) = state
            .map
            .step(centre, dx, dy)
            .and_then(|tile| state.map.index(tile).ok())
        else {
            continue;
        };
        let seen = known(index);
        let layer = |key| state.map.get(key, index).filter(|_| seen).unwrap_or(0);
        out.push(Square {
            dx,
            dy,
            terrain: layer(LayerKey::Terrain),
            special: layer(LayerKey::Special),
            excluded: !seen || layer(LayerKey::Flags) & rules.excluded_flags != 0,
        });
    }
    out
}

/// Reads the catchment of `city` (CTY-03, WLD-09, WLD-10). `None` if the city is absent.
pub fn read(
    state: &GameState,
    city: CityId,
    rules: &CatchmentRules,
    land: &Landscape,
) -> Option<Reading> {
    let row = state.cities.get(&city)?;
    let centre = TileRef {
        plane: plane_of(&row.c),
        x: row.x,
        y: row.y,
    };
    let mut buf = [0u32; MAX_SQUARES];
    let squares = fill_included_at(state, centre, rules, &mut buf, |_| true);
    Some(reading_of(
        state,
        centre,
        Some(city),
        squares,
        rules,
        land,
        0,
    ))
}

/// The reading of a city that does not exist yet, standing on `centre` (the Surveyor's maximum
/// size, T-112): the squares other cities hold count as shared, as they would once it stood.
pub fn read_site(
    state: &GameState,
    centre: TileRef,
    rules: &CatchmentRules,
    land: &Landscape,
) -> Reading {
    read_known_site(state, centre, rules, land, |_| true)
}

/// [`read_site`] from the squares whose map index is `known` alone.
pub fn read_known_site(
    state: &GameState,
    centre: TileRef,
    rules: &CatchmentRules,
    land: &Landscape,
    known: impl Fn(u32) -> bool,
) -> Reading {
    let mut buf = [0u32; MAX_SQUARES];
    let squares = fill_included_at(state, centre, rules, &mut buf, known);
    reading_of(state, centre, None, squares, rules, land, 1)
}

/// The reading of `squares`. `own` is 1 when the city being read is not among the cities yet, so a
/// square one other city holds is shared.
fn reading_of(
    state: &GameState,
    centre: TileRef,
    self_city: Option<CityId>,
    squares: &[u32],
    rules: &CatchmentRules,
    land: &Landscape,
    own: u32,
) -> Reading {
    let n = squares.len();
    let mut counts_buf = [0u32; MAX_SQUARES];
    let counts = &mut counts_buf[..n];
    counts.fill(own);
    let mut node_pct_buf = [0i64; MAX_SQUARES];
    let node_pcts = &mut node_pct_buf[..n];

    if let Some(plane) = state.map.plane(centre.plane) {
        let max_city_dist = i64::from(rules.radius) * 2;
        let unique_squares =
            i64::from(plane.width) > max_city_dist && i64::from(plane.height) > max_city_dist;
        for (id, row) in state.cities.iter() {
            if plane_of(&row.c) != centre.plane {
                continue;
            }
            if mysteries_core::cities::axis_gap(row.x, centre.x, plane.width, plane.wrap_x)
                > max_city_dist
                || mysteries_core::cities::axis_gap(row.y, centre.y, plane.height, plane.wrap_y)
                    > max_city_dist
            {
                continue;
            }
            if Some(*id) == self_city {
                if unique_squares {
                    for c in counts.iter_mut() {
                        *c += 1;
                    }
                } else {
                    for &sq in squares {
                        for (i, &s) in squares.iter().enumerate() {
                            if s == sq {
                                counts[i] += 1;
                            }
                        }
                    }
                }
                continue;
            }
            let other_centre = TileRef {
                plane: centre.plane,
                x: row.x,
                y: row.y,
            };
            rules.for_each_offset(|dx, dy| {
                let Some(tile) = state.map.step(other_centre, dx, dy) else {
                    return;
                };
                let Ok(index) = state.map.index(tile) else {
                    return;
                };
                let flags = state.map.get(LayerKey::Flags, index).unwrap_or(0);
                if flags & rules.excluded_flags == 0 {
                    for (i, &sq) in squares.iter().enumerate() {
                        if sq == index {
                            counts[i] += 1;
                        }
                    }
                }
            });
        }

        if !land.node_production_pct.is_empty() {
            let max_node_dist = i64::from(rules.radius);
            for (_, site) in state.sites.iter() {
                if site.plane != centre.plane {
                    continue;
                }
                if mysteries_core::cities::axis_gap(site.x, centre.x, plane.width, plane.wrap_x)
                    > max_node_dist
                    || mysteries_core::cities::axis_gap(
                        site.y,
                        centre.y,
                        plane.height,
                        plane.wrap_y,
                    ) > max_node_dist
                {
                    continue;
                }
                if !matches!(site.c.get(KIND_KEY), Some(Value::Text(k)) if k.as_str() == NODE_KIND)
                {
                    continue;
                }
                let Some(Value::Text(realm)) = site.c.get(NODE_TYPE_KEY) else {
                    continue;
                };
                let Ok(index) = state.map.index(TileRef {
                    plane: site.plane,
                    x: site.x,
                    y: site.y,
                }) else {
                    continue;
                };
                let pct = land.node_production_pct.get(realm).copied().unwrap_or(0);
                for (i, &sq) in squares.iter().enumerate() {
                    if sq == index {
                        node_pcts[i] = pct;
                    }
                }
            }
        }
    }

    // Track food in twentieths of 1 food so halving 1.5 grassland (= 15 tenths -> 15 twentieths) preserves exact half-tenths.
    let mut food_twentieths = 0i64;
    let mut reading = Reading::default();
    for (i, index) in squares.iter().copied().enumerate() {
        let shared = counts[i] > 1;
        let weight = 2;
        let terrain = state.map.get(LayerKey::Terrain, index).unwrap_or(0);
        if let Ok(code) = u8::try_from(terrain) {
            *reading.terrain_weights.entry(code).or_insert(0) += weight;
            if let Some(f) = land.food_tenths.get(&code) {
                food_twentieths += *f * weight;
            }
        }
        if let Some(pct) = u8::try_from(terrain)
            .ok()
            .and_then(|code| land.production_pct.get(&code))
        {
            reading.production_pct += if shared { pct / 2 } else { *pct };
        }
        // Terrain gold (ECO-01, T-825a): River 20, Shore 10; a shared square gives half.
        if let Some(pct) = u8::try_from(terrain)
            .ok()
            .and_then(|code| land.gold_pct.get(&code))
        {
            reading.gold_pct += if shared { pct / 2 } else { *pct };
        }
        let node_pct = node_pcts[i];
        if node_pct != 0 {
            reading.production_pct += if shared { node_pct / 2 } else { node_pct };
        }
        let code = state.map.get(LayerKey::Special, index).unwrap_or(0);
        let yield_ = u8::try_from(code)
            .ok()
            .and_then(|code| land.specials.get(&code));
        reading
            .mineral_squares
            .push(yield_.map_or(0, |y| y.outpost_growth));
        if let Some(y) = yield_ {
            reading.weapon_grade = reading.weapon_grade.max(y.weapon_grade);
            if y.gold != 0 {
                reading.minerals.push(Mineral {
                    gold: y.gold,
                    shared,
                });
            }
            reading.special_size += if shared { y.max_size / 2 } else { y.max_size };
            reading.mineral_power_squares.push((y.power, shared));
            if y.unit_cost_pct != 0 {
                reading.unit_cost_squares.push((y.unit_cost_pct, shared));
            }
        }
    }
    // Twentieths of food / 40 = whole food / 2, rounded down.
    reading.food_twentieths = food_twentieths;
    reading.half_food = food_twentieths / 40;
    reading
}
