//! City production choice for AI wizards and the Grand Vizier (T-099, T-099a; AI-02, AI-06, CTY-14).
//!
//! One weighted pick per city, following standard `core rules` (`choose_build` for AI
//! wizards, `_HP` for the human's Grand Vizier). Facts and formulas only; every number is in the
//! `aiProfile` record's `build` block (`BuildProfile`), none is in Rust:
//!
//! - A building weighs its category's base weight plus the objective's bump for that category.
//!   The categories are Projects (also trade goods and housing), Gold, Religion, Research,
//!   Military, Production, Food and Navy; a building with no category entry is a Project.
//! - A unit weighs `(cost / 10)^2`. A settler (a unit whose build record founds cities) weighs 0
//!   unless the wizard has no settler on the city's plane and no other city building one, and the
//!   city holds more than 2 citizens; then it takes x3/2 before turn 50 and x(builder bump + 10)/10.
//!   An engineer (a unit record that builds roads) follows the same rule. A transport (a unit that
//!   carries others) weighs 0 unless the turn allows another one. Any other unit takes
//!   x(combat bump + 10)/10, or 0 when the city needs no units.
//! - A city needs units when a die over 15 (30 on the human fortress's landmass, which the map does
//!   not keep) beats the units standing in it. While it needs units its buildings weigh 0.
//! - The first items of `forced` (Barracks, Builders' Hall, Shrine, Smithy, Granary) are picked
//!   outright once the city holds that many units and has not built them.
//! - An AI city builds Trade Goods outright on a roll of `40 + (cities / 8 - trading) * 10` percent;
//!   `trading` is the wizard's city count when this very city builds Trade Goods and 0 otherwise.
//!   Housing weighs x2 in a city of fewer than 5 citizens (standard reads
//!   another city's size there, by a stale index; this reads the city's own).
//! - The pick is one die over the weights; a sum of 512 or more halves every weight first.
//!
//! The map keeps no landmasses (as `diplomacy` notes), so "on the same landmass" reads "on the
//! same plane". Nothing here writes state: the caller sends `CitySetBuild`, or the Grand Vizier
//! phase writes the build component.

use alloc::collections::BTreeMap;
use alloc::string::String;
use alloc::vec::Vec;

use mysteries_core::cities::{build_list, owner_of};
use mysteries_core::state::BUILD;
use mysteries_core::units::tile_of;
use mysteries_core::GameState;
use mysteries_std::ids::{CityId, WizardId};
use mysteries_std::value::Value;

/// The category names of the profile data, in table order: the eight building categories, then the
/// combat unit row and the builder (settler and engineer) row.
pub const CATEGORIES: [&str; 10] = [
    "projects",
    "gold",
    "religion",
    "research",
    "military",
    "production",
    "food",
    "navy",
    "combatUnit",
    "builder",
];
/// Row of the combat units in a bump table.
pub const COMBAT_UNIT: usize = 8;
/// Row of the settlers and engineers in a bump table.
pub const BUILDER: usize = 9;
/// Building categories (the rows before the unit rows).
pub const BUILDING_CATEGORIES: usize = 8;

/// The position of a category name in `CATEGORIES`.
pub fn category_index(name: &str) -> Option<usize> {
    CATEGORIES.iter().position(|c| *c == name)
}

/// The tax an AI wizard sets by its gold reserve (T-099). Steps are the ruleset's `tax_steps`
/// (half gold per citizen).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct TaxPlan {
    /// Below this much gold the wizard taxes at `high_step`.
    pub low_gold: i64,
    /// Above this much gold the wizard taxes at `low_step`.
    pub high_gold: i64,
    pub low_step: i64,
    pub normal_step: i64,
    pub high_step: i64,
}

impl TaxPlan {
    /// The tax step for a gold reserve.
    pub fn step_for(&self, gold: i64) -> i64 {
        self.step_for_net(gold, 0)
    }

    /// The tax step for a gold reserve and recent net gold per turn. When bleeding gold, avoid
    /// dropping to `low_step` and switch to `high_step` before the reserve runs dry.
    pub fn step_for_net(&self, gold: i64, net_gold: i64) -> i64 {
        if gold < self.low_gold
            || (net_gold < 0 && gold.saturating_add(net_gold.saturating_mul(3)) < self.low_gold)
        {
            self.high_step
        } else if gold > self.high_gold && net_gold >= 0 {
            self.low_step
        } else {
            self.normal_step
        }
    }
}

/// Where an AI settler founds a city (T-099): the search radius and the fewest land squares in the
/// 21-square catchment, for an ordinary objective and for one that settles poor sites too.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct SettleRules {
    pub radius: i64,
    pub min_land: i64,
    pub poor_min_land: i64,
}

/// What the planner reads of an `aiProfile` record's `build` block (T-099).
#[derive(Clone, Debug, Default, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct BuildProfile {
    /// Base weight by building category (`CATEGORIES[..8]`).
    pub base: [i64; BUILDING_CATEGORIES],
    /// Category of a building, by building ID (an index into `CATEGORIES`). Not listed: 0.
    pub categories: BTreeMap<String, usize>,
    /// The bump table of each objective, by the objective's position in the profile: per category
    /// for buildings, a (bump + 10) / 10 scale for the combat and builder rows.
    pub bumps: Vec<[i64; 10]>,
    /// The power split an objective prefers, in per mille `[mana, research, skill]`, by objective
    /// position. `None`: the wizard keeps its split.
    pub splits: Vec<Option<[i64; 3]>>,
    /// Buildings picked outright by garrison size: the item at index `i` once more than `i` units
    /// stand in the city.
    pub forced: Vec<String>,
    /// The Trade Goods item.
    pub trade_goods: Option<String>,
    /// The Housing item.
    pub housing: Option<String>,
    /// The City Walls item (prioritized by AI cities once prerequisites are met).
    pub city_walls: Option<String>,
    /// The tax choice; `None`: the wizard keeps its tax.
    pub tax: Option<TaxPlan>,
    /// Where settlers found cities; `None`: they stay put.
    pub settle: Option<SettleRules>,
    /// Whether each objective settles poor sites too, by objective position.
    pub poor_sites: Vec<bool>,
}

impl BuildProfile {
    fn bump(&self, objective: Option<usize>, row: usize) -> i64 {
        objective
            .and_then(|o| self.bumps.get(o))
            .map_or(0, |table| table[row])
    }

    /// The weight of a building: base plus the objective's bump for its category.
    pub fn building_weight(&self, building: &str, objective: Option<usize>) -> i64 {
        let cat = self
            .categories
            .get(building)
            .copied()
            .filter(|c| *c < BUILDING_CATEGORIES)
            .unwrap_or(0);
        self.base[cat] + self.bump(objective, cat)
    }

    /// The scale `(bump + 10) / 10` of a unit row, as a numerator over 10.
    fn scale(&self, objective: Option<usize>, row: usize) -> i64 {
        self.bump(objective, row) + 10
    }
}

/// Whose choice this is: the AI's (`choose_build`) or the human's Grand Vizier
/// (`_HP`, which never rolls for Trade Goods and builds transports a little earlier).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Chooser {
    Computer,
    Vizier,
}

/// What a choice reads besides the state.
#[derive(Clone, Copy, Debug)]
pub struct BuildQuery<'a> {
    pub profile: &'a BuildProfile,
    /// The wizard's objective, its position in the profile's objective list.
    pub objective: Option<usize>,
    pub turn: u32,
    pub chooser: Chooser,
    /// Whether settler builds are allowed (AI suppresses settlers when landlocked with no valid
    /// settle site and no coastal city/transport on the plane).
    pub allow_settler: bool,
}

fn unit_record<'a>(s: &'a GameState, unit: &'a mysteries_core::state::Unit) -> Option<&'a str> {
    match unit.c.get(s.ruleset().unit_type_key.as_str()) {
        Some(Value::Text(record)) => Some(record.as_str()),
        _ => None,
    }
}

fn city_population(s: &GameState, city: CityId) -> i64 {
    let key = &s.ruleset().city_keys.population;
    match s.cities.get(&city).and_then(|c| c.c.get(key)) {
        Some(Value::Int(n)) => *n,
        _ => 0,
    }
}

fn build_of(s: &GameState, city: CityId) -> Option<&str> {
    match s.cities.get(&city)?.c.get(BUILD) {
        Some(Value::Text(item)) => Some(item.as_str()),
        _ => None,
    }
}

/// The choice of standard's `core rule`: one die over the weights; a sum of 512 or more
/// halves every weight first. No weight at all picks the first. `draw(sides)` is 1 to `sides`.
pub fn weighted_choice(weights: &mut [i64], draw: &mut dyn FnMut(u32) -> u32) -> usize {
    let mut total: i64 = weights.iter().map(|w| (*w).max(0)).sum();
    while total >= 512 {
        for w in weights.iter_mut() {
            *w = (*w).max(0) >> 1;
        }
        total = weights.iter().map(|w| (*w).max(0)).sum();
    }
    if total <= 0 {
        return 0;
    }
    let sides = u32::try_from(total).unwrap_or(u32::MAX);
    let mut left = i64::from(draw(sides)) - weights[0].max(0);
    let mut index = 0;
    while left > 0 && index + 1 < weights.len() {
        index += 1;
        left -= weights[index].max(0);
    }
    index
}

/// The units standing on the city's square, of any owner (standard `core rule`).
fn units_in(s: &GameState, tile: mysteries_map::TileRef) -> i64 {
    i64::try_from(s.units.iter().filter(|(_, u)| tile_of(u) == tile).count()).unwrap_or(i64::MAX)
}

/// The weight of each item the city may build, in build-list order, given whether the city needs
/// units (the die the caller rolled). `None` for a city with nothing to build.
/// Rough per-turn production estimate for AI build and rush heuristics: two points per worker
/// (`population - farmers`), at least 1.
pub fn estimate_city_production(s: &GameState, city: CityId) -> i64 {
    let keys = &s.ruleset().city_keys;
    let Some(row) = s.cities.get(&city) else {
        return 1;
    };
    let pop = match row.c.get(keys.population.as_str()) {
        Some(Value::Int(n)) => *n,
        _ => 0,
    };
    let farmers = match row.c.get(keys.farmers.as_str()) {
        Some(Value::Int(n)) => *n,
        _ => 0,
    };
    let workers = (pop - farmers).max(0);
    (workers * 2).max(1)
}

/// Whether `item` is a unit record with transport capacity.
pub fn is_transport_unit(ruleset: &mysteries_core::ruleset::Ruleset, item: &str) -> bool {
    ruleset.builds.get(item).is_some_and(|b| b.unit)
        && ruleset
            .unit_movement
            .get(item)
            .is_some_and(|m| m.capacity > 0)
}

/// Whether `item` is a building prerequisite for a transport unit.
pub fn is_transport_prereq(ruleset: &mysteries_core::ruleset::Ruleset, item: &str) -> bool {
    let mut needed: Vec<&str> = ruleset
        .builds
        .iter()
        .filter(|(unit_id, spec)| {
            spec.unit
                && ruleset
                    .unit_movement
                    .get(*unit_id)
                    .is_some_and(|m| m.capacity > 0)
        })
        .flat_map(|(_, spec)| spec.requires.iter().map(String::as_str))
        .collect();
    let mut i = 0;
    while i < needed.len() {
        let cur = needed[i];
        if cur == item {
            return true;
        }
        if let Some(spec) = ruleset.builds.get(cur).filter(|b| !b.unit) {
            for req in &spec.requires {
                if !needed.contains(&req.as_str()) {
                    needed.push(req.as_str());
                }
            }
        }
        i += 1;
    }
    false
}

fn plane_transport_state(
    s: &GameState,
    owner: WizardId,
    plane: u8,
    exclude_city: CityId,
) -> (i64, bool) {
    let ruleset = s.ruleset();
    let mut transports: i64 = 0;
    for (_, u) in s.units.iter() {
        if u.owner != Some(owner) || tile_of(u).plane != plane {
            continue;
        }
        if let Some(record) = unit_record(s, u) {
            if is_transport_unit(ruleset, record) {
                transports += 1;
            }
        }
    }
    let mut building_transport = false;
    for (id, _) in s.cities.iter() {
        if *id == exclude_city
            || owner_of(s, id.0) != Some(owner)
            || mysteries_core::cities::city_tile(s, id.0).map(|t| t.plane) != Some(plane)
        {
            continue;
        }
        if let Some(item) = build_of(s, *id) {
            if is_transport_unit(ruleset, item) {
                building_transport = true;
                break;
            }
        }
    }
    (transports, building_transport)
}

fn has_better_transport_city(s: &GameState, owner: WizardId, plane: u8, city: CityId) -> bool {
    let my_prod = estimate_city_production(s, city);
    let ruleset = s.ruleset();
    for (id, _) in s.cities.iter() {
        if *id == city
            || owner_of(s, id.0) != Some(owner)
            || mysteries_core::cities::city_tile(s, id.0).map(|t| t.plane) != Some(plane)
        {
            continue;
        }
        let other_prod = estimate_city_production(s, *id);
        if other_prod < 5 || other_prod <= my_prod {
            continue;
        }
        let can_build_transport = build_list(s, id.0)
            .iter()
            .any(|item| is_transport_unit(ruleset, item) || is_transport_prereq(ruleset, item))
            || build_of(s, *id).is_some_and(|item| {
                is_transport_unit(ruleset, item) || is_transport_prereq(ruleset, item)
            });
        if can_build_transport {
            return true;
        }
    }
    false
}

pub fn build_weights(
    s: &GameState,
    city: CityId,
    q: &BuildQuery<'_>,
    need_units: bool,
) -> Option<(Vec<String>, Vec<i64>)> {
    let owner = owner_of(s, city.0)?;
    let ruleset = s.ruleset();
    let items = build_list(s, city.0);
    if items.is_empty() {
        return None;
    }
    let plane = mysteries_core::cities::city_tile(s, city.0)?.plane;
    let population = city_population(s, city);

    // Settlers, engineers and transports the wizard has on this plane, and what its other cities
    // are building.
    let mut need_settler = true;
    let mut need_engineer = true;
    for (id, u) in s.units.iter() {
        if u.owner != Some(owner) || tile_of(u).plane != plane {
            continue;
        }
        let Some(record) = unit_record(s, u) else {
            continue;
        };
        // An undead settler founds nothing, so it does not count as one.
        if ruleset.builds.get(record).is_some_and(|b| b.founds_city)
            && !mysteries_core::cities::is_undead(s, *id)
        {
            need_settler = false;
        }
        if ruleset.builders.contains(record) {
            need_engineer = false;
        }
    }
    let (transports, building_transport) = plane_transport_state(s, owner, plane, city);
    for (id, _) in s.cities.iter() {
        if *id == city || owner_of(s, id.0) != Some(owner) {
            continue;
        }
        let Some(item) = build_of(s, *id) else {
            continue;
        };
        if let Some(spec) = ruleset.builds.get(item).filter(|b| b.unit) {
            if spec.founds_city {
                need_settler = false;
            }
            if ruleset.builders.contains(item) {
                need_engineer = false;
            }
        }
    }
    let defer_transport =
        q.chooser == Chooser::Computer && has_better_transport_city(s, owner, plane, city);
    let want_first_transport = !defer_transport
        && q.chooser == Chooser::Computer
        && transports == 0
        && !building_transport
        && q.turn >= 20;
    let has_transport = items.iter().any(|item| is_transport_unit(ruleset, item));

    let mut weights: Vec<i64> = items
        .iter()
        .map(|item| match ruleset.builds.get(item) {
            Some(b) if b.unit => {
                let tens = b.cost / 10;
                tens * tens
            }
            _ => q.profile.building_weight(item, q.objective),
        })
        .collect();
    if population < 5 {
        for (item, w) in items.iter().zip(weights.iter_mut()) {
            if q.profile.housing.as_ref() == Some(item) {
                *w *= 2;
            }
        }
    }
    let (div, cap) = match q.chooser {
        Chooser::Computer => (40, 8),
        Chooser::Vizier => (30, 10),
    };
    let slots = i64::from(q.turn) / div;
    let built = mysteries_core::cities::buildings_of(s, city.0);
    let suppress_trade_goods =
        q.chooser == Chooser::Computer && (population <= 1 || built.len() < 2) && items.len() > 1;
    for (item, w) in items.iter().zip(weights.iter_mut()) {
        if suppress_trade_goods && q.profile.trade_goods.as_ref() == Some(item) {
            *w = 0;
            continue;
        }
        let Some(spec) = ruleset.builds.get(item) else {
            continue;
        };
        if !spec.unit {
            let is_walls = q.profile.city_walls.as_ref() == Some(item);
            if want_first_transport && !has_transport && is_transport_prereq(ruleset, item) {
                *w = (*w).max(800);
            } else if need_units {
                *w = 0;
            } else if is_walls && q.chooser == Chooser::Computer && q.turn >= 25 && population >= 3
            {
                *w = (*w).max(60);
            } else if !is_walls && population < 5 && spec.cost > population * 120 {
                // Avoid locking a small city into a 50-100+ turn building when cheaper
                // infrastructure is available.
                *w = (*w / 4).max(1);
            }
            continue;
        }
        if spec.founds_city || ruleset.builders.contains(item) {
            let wanted = if spec.founds_city {
                q.allow_settler && need_settler && population > 2
            } else {
                need_engineer
            };
            if !wanted {
                *w = 0;
                continue;
            }
            if q.turn < 50 {
                *w = *w * 3 / 2;
            }
            *w = *w * q.profile.scale(q.objective, BUILDER) / 10;
        } else if is_transport_unit(ruleset, item) {
            if defer_transport {
                *w = 0;
            } else if want_first_transport {
                *w = (*w).max(800);
            } else if slots < transports || transports > cap {
                *w = 0;
            } else {
                *w *= slots - transports;
            }
        } else if need_units {
            *w = *w * q.profile.scale(q.objective, COMBAT_UNIT) / 10;
        } else {
            *w = 0;
        }
    }
    Some((items, weights))
}

/// The item `city` should build next, or `None` when it has nothing to build. `draw(sides)` is the
/// caller's die, 1 to `sides` (the AI's own stream, or a stream of the game for the Grand Vizier).
pub fn choose_build(
    s: &GameState,
    city: CityId,
    q: &BuildQuery<'_>,
    draw: &mut dyn FnMut(u32) -> u32,
) -> Option<String> {
    let owner = owner_of(s, city.0)?;
    let tile = mysteries_core::cities::city_tile(s, city.0)?;
    let units_here = units_in(s, tile);
    let mut need_units = i64::from(draw(15)) > units_here;
    let cities_owned = i64::try_from(
        s.cities
            .iter()
            .filter(|(id, _)| owner_of(s, id.0) == Some(owner))
            .count(),
    )
    .unwrap_or(i64::MAX);
    if q.chooser == Chooser::Computer && need_units && units_here >= 1 {
        let total_units = i64::try_from(
            s.units
                .iter()
                .filter(|(_, u)| u.owner == Some(owner))
                .count(),
        )
        .unwrap_or(i64::MAX);
        let unit_cap = (cities_owned.saturating_mul(6).saturating_add(6)).min(60);
        let wizard_gold = s.wizards.get(&owner).map_or(0, |w| w.gold);
        if total_units >= unit_cap
            || (wizard_gold < 30 && total_units > cities_owned.saturating_mul(3).saturating_add(3))
        {
            need_units = false;
        }
    }
    let items = build_list(s, city.0);

    let (transports, building_transport) = plane_transport_state(s, owner, tile.plane, city);
    let defer_transport =
        q.chooser == Chooser::Computer && has_better_transport_city(s, owner, tile.plane, city);
    let ruleset = s.ruleset();
    let wants_transport_here = !defer_transport
        && q.chooser == Chooser::Computer
        && transports == 0
        && !building_transport
        && q.turn >= 20
        && items
            .iter()
            .any(|item| is_transport_unit(ruleset, item) || is_transport_prereq(ruleset, item));
    if wants_transport_here {
        if let Some(ship) = items.iter().find(|item| is_transport_unit(ruleset, item)) {
            return Some(ship.clone());
        }
        if let Some(prereq) = items.iter().find(|item| is_transport_prereq(ruleset, item)) {
            return Some(prereq.clone());
        }
    }

    // Garrison-driven buildings come first (standard: the AI skips them on the human's landmass).
    let built = mysteries_core::cities::buildings_of(s, city.0);
    for (i, item) in q.profile.forced.iter().enumerate() {
        let i = i64::try_from(i).unwrap_or(i64::MAX);
        if units_here > i && !built.contains(item) && items.contains(item) {
            return Some(item.clone());
        }
    }

    if q.chooser == Chooser::Computer
        && q.turn >= 30
        && units_here >= 2
        && city_population(s, city) >= 4
    {
        if let Some(walls) = q.profile.city_walls.as_ref().filter(|w| items.contains(w)) {
            if i64::from(draw(100)) <= 30 {
                return Some(walls.clone());
            }
        }
    }

    if q.chooser == Chooser::Computer && !need_units && !wants_transport_here {
        let pop = city_population(s, city);
        let skip_early_trade = pop <= 1 || built.len() < 2;
        if !skip_early_trade {
            if let Some(goods) = q.profile.trade_goods.as_ref().filter(|g| items.contains(g)) {
                let trading = if build_of(s, city) == Some(goods.as_str()) {
                    cities_owned
                } else {
                    0
                };
                let chance = 40 + (cities_owned / 8 - trading) * 10;
                if i64::from(draw(100)) <= chance {
                    return Some(goods.clone());
                }
            }
        }
    }

    let (items, mut weights) = build_weights(s, city, q, need_units)?;
    let pick = weighted_choice(&mut weights, draw);
    items.get(pick).cloned()
}

/// The wizards whose cities the Grand Vizier plans for: those with the auto-production option on.
pub fn auto_production_on(s: &GameState, wizard: WizardId) -> bool {
    matches!(
        s.wizards
            .get(&wizard)
            .and_then(|w| w.options.get(mysteries_core::options::AUTO_PRODUCTION)),
        Some(mysteries_core::options::OptionValue::Bool(true))
    )
}

/// The phase rule that runs the Grand Vizier (CTY-14, T-099a).
pub const GRAND_VIZIER: &str = "core:grandVizier";

/// The objective an AI wizard rolled, if it has one (a human wizard has none).
pub fn objective_of(s: &GameState, wizard: WizardId) -> Option<usize> {
    match s
        .wizards
        .get(&wizard)
        .and_then(|w| w.options.get(mysteries_core::options::AI_OBJECTIVE))
    {
        Some(mysteries_core::options::OptionValue::Int(i)) => usize::try_from(*i).ok(),
        _ => None,
    }
}

/// The Grand Vizier's unified pick for an idle city (matching `adviceOf` in the UI):
/// 1. If unguarded (`units_here == 0`), the cheapest available combat unit.
/// 2. Otherwise, the quickest non-ongoing building that raises food or gold (`food`, `water_food`,
///    or `gold_pct`).
/// 3. Otherwise, the quickest non-ongoing building that raises another income (`production_pct`,
///    `power`, or `research`).
/// 4. Otherwise, fall back to `choose_build` with `Chooser::Vizier`.
pub fn vizier_pick(
    s: &GameState,
    city: CityId,
    content: &crate::phase::CityContent,
    query: &BuildQuery<'_>,
    draw: &mut dyn FnMut(u32) -> u32,
) -> Option<String> {
    let ruleset = s.ruleset();
    let items = build_list(s, city.0);
    if items.is_empty() {
        return None;
    }
    let tile = mysteries_core::cities::city_tile(s, city.0)?;
    if units_in(s, tile) == 0 {
        let fighter = items
            .iter()
            .filter_map(|id| {
                let spec = ruleset.builds.get(id)?;
                (spec.unit
                    && !spec.special
                    && !spec.founds_city
                    && spec.population_cost == 0
                    && !ruleset.builders.contains(id)
                    && !is_transport_unit(ruleset, id))
                .then_some((spec.cost, id))
            })
            .min_by(|a, b| a.0.cmp(&b.0).then_with(|| a.1.cmp(b.1)))
            .map(|(_, id)| id.clone());
        if fighter.is_some() {
            return fighter;
        }
    }
    let best_building = |pred: &dyn Fn(&crate::phase::BuildingBonus) -> bool| -> Option<String> {
        items
            .iter()
            .filter_map(|id| {
                let spec = ruleset.builds.get(id)?;
                if spec.unit || spec.special {
                    return None;
                }
                let bonus = content.buildings.get(id)?;
                pred(bonus).then_some((spec.cost, id))
            })
            .min_by(|a, b| a.0.cmp(&b.0).then_with(|| a.1.cmp(b.1)))
            .map(|(_, id)| id.clone())
    };
    best_building(&|b| {
        b.food > 0 || b.terrain_food_tenths.values().any(|&v| v > 0) || b.gold_pct > 0
    })
    .or_else(|| best_building(&|b| b.production_pct > 0 || b.power > 0 || b.research > 0))
    .or_else(|| choose_build(s, city, query, draw))
}

/// The Grand Vizier phase (CTY-14, T-099a): each wizard with the auto-production switch on gets a
/// production pick for every one of its cities that has none (a build just completed, or never
/// set). It is the human's `_HP` choice (`Chooser::Vizier`) on a die of the game's own stream
/// `grandVizier`, so a replay reads the same picks. A city with a build set is left alone: the
/// switch fills gaps, it does not override the player's orders.
pub fn grand_vizier_phase(
    tx: &mut mysteries_core::Tx,
    profile: &BuildProfile,
    content: &crate::phase::CityContent,
) -> Result<mysteries_core::phase::PhaseEvents, mysteries_core::Reject> {
    use mysteries_core::state::CityWriter;
    let turn = tx.state().meta().turn;
    let mut events = Vec::new();
    let wizards = crate::phase::wizard_order(tx, GRAND_VIZIER);
    for wizard in wizards {
        if !auto_production_on(tx.state(), wizard) {
            continue;
        }
        let cities: Vec<CityId> = tx
            .state()
            .cities
            .iter()
            .map(|(id, _)| *id)
            .filter(|id| owner_of(tx.state(), id.0) == Some(wizard))
            .collect();
        for city in cities {
            if build_of(tx.state(), city).is_some() {
                continue;
            }
            let query = BuildQuery {
                profile,
                objective: objective_of(tx.state(), wizard),
                turn,
                chooser: Chooser::Vizier,
                allow_settler: true,
            };
            // One draw from the phase's stream seeds a local die for this city's pick, so the pick
            // can read the state while the stream is borrowed by the transaction.
            let seed = (u128::from(tx.draw_die(GRAND_VIZIER, 0, u32::MAX)) << 64)
                | u128::from(tx.draw_die(GRAND_VIZIER, 0, u32::MAX));
            let mut rng = mysteries_std::rng::Rng::from_seed(seed);
            let mut draw = |sides: u32| rng.die(sides);
            let Some(item) = vizier_pick(tx.state(), city, content, &query, &mut draw) else {
                continue;
            };
            let key = tx.state().ruleset().city_keys.build.clone();
            CityWriter::new(tx, city).set_component(key, Value::Text(item.clone()));
            events.push((
                mysteries_core::EventKind::BuildSet { city: city.0, item },
                mysteries_core::Visibility::All,
            ));
        }
    }
    Ok(events)
}
