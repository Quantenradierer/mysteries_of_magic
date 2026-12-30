//! Session-host handle for the browser core Worker (T-028, design). With the `persist` feature it
//! also saves and loads (T-025c, design). This is the module the app ships (`pnpm wasm:session`),
//! `src/wasm-session`, and it has its own size budget.

use std::collections::BTreeMap;

use mysteries_core::state::{TableKey, TargetRef, OWNER};
use mysteries_core::units::tile_of;
use mysteries_core::{Command, GameState};
#[cfg(feature = "persist")]
use mysteries_modhost::RulesetLock;
#[cfg(feature = "persist")]
use mysteries_persist::mod_data::{InstalledMod, ModRemoval};
#[cfg(feature = "persist")]
use mysteries_persist::{GameSetup, SaveMeta};
use mysteries_rules::{EffectIndex, Explanation, Holder, Rules};
use mysteries_rules_core::city_view::{city_ctx, city_numbers};
use mysteries_rules_core::phase::CityContent;
use mysteries_session::battle_view::{battle_view as battle_of, BattleView};
use mysteries_session::explain::{
    self, debug_rules, is_visible, ExplainError, ExplainQuery, ExplainSubject,
};
use mysteries_session::view::{
    map_pieces, path_preview, project, seat_summary_with_actions as summary_of, SeatView, ViewScope,
};
use mysteries_session::{ControllerKind, SessionHost};
use mysteries_std::ids::{CityId, SeatId, UnitId, WizardId};
use mysteries_std::value::Value;
use serde::Serialize;
use wasm_bindgen::prelude::*;

use crate::demo_city;
use crate::reply::{ExplainReply, SessionReply};
use crate::ui_views::{self, UiContent};
use crate::unit_card::{unit_cards, UnitCard};
use mysteries_map::TileRef;

/// One item a city can build, as the build picker lists it (T-044a).
#[derive(Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "CityView.d.ts")
)]
pub struct BuildOption {
    /// The build ID, the same string `CitySetBuild` takes.
    pub id: String,
    pub cost: i32,
    pub unit: bool,
    /// Turns to finish it at the city's production with what is stored; `None` without production
    /// and for an ongoing project.
    pub turns: Option<i32>,
    /// A project that never ends (Housing, Trade Goods; B-18).
    #[cfg_attr(feature = "ts", ts(optional, as = "Option<bool>"))]
    pub ongoing: bool,
}

/// One item waiting behind a city's build (UX-08), with the turns until it stands.
#[derive(Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "CityView.d.ts")
)]
pub struct QueueRow {
    pub id: String,
    pub cost: i32,
    /// Turns until it completes, everything before it included; `None` when it never does.
    pub turns: Option<i32>,
    pub ongoing: bool,
}

/// One building of the city screen's grid (T-108): its ID and what selling it pays now, or nothing
/// when the core would refuse the sale.
#[derive(Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "CityView.d.ts")
)]
pub struct BuildingRow {
    pub id: String,
    pub sell: Option<i32>,
}

/// An enchantment on a city or unit (T-107a, T-108a). `cancel` is set when the seat's own wizard
/// cast it, so `EnchCancel` can end it.
#[derive(Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "CityView.d.ts")
)]
pub struct EnchantRow {
    pub id: u32,
    pub record: String,
    pub upkeep: i32,
    pub cancel: bool,
    /// Optional target parameter (e.g. the warded realm for `core:spell/spell-ward`).
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub parameter: Option<String>,
}

/// A unit of a city's garrison (T-108a).
#[derive(Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "CityView.d.ts")
)]
pub struct GarrisonRow {
    pub id: u32,
    pub record: Option<String>,
}

/// One square of the city's catchment, as an offset from the city (T-108a).
#[derive(Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "CityView.d.ts")
)]
pub struct CatchmentSquare {
    pub dx: i32,
    pub dy: i32,
    pub terrain: u32,
    pub special: u32,
    pub excluded: bool,
    pub food_tenths: i32,
    pub production_pct: i32,
    pub gold_pct: i32,
    pub power: u32,
}

impl CatchmentSquare {
    pub fn from_square(
        q: mysteries_rules_core::catchment::Square,
        land: &mysteries_rules_core::catchment::Landscape,
        extra_food_tenths: Option<&std::collections::BTreeMap<u8, i64>>,
    ) -> Self {
        let code = (!q.excluded)
            .then(|| u8::try_from(q.terrain).ok())
            .flatten();
        let food = code.map_or(0, |c| {
            land.food_tenths.get(&c).copied().unwrap_or(0)
                + extra_food_tenths.map_or(0, |m| m.get(&c).copied().unwrap_or(0))
        });
        let prod = code
            .and_then(|c| land.production_pct.get(&c).copied())
            .unwrap_or(0);
        let gold = code
            .and_then(|c| land.gold_pct.get(&c).copied())
            .unwrap_or(0);
        let power = u32::from(code.is_some() && code == land.volcano);
        Self {
            dx: q.dx,
            dy: q.dy,
            terrain: q.terrain,
            special: q.special,
            excluded: q.excluded,
            food_tenths: panel_number(food),
            production_pct: panel_number(prod),
            gold_pct: panel_number(gold),
            power,
        }
    }
}

/// The city screen's view of one city the seat sees (T-044a, T-108): its numbers, what it builds
/// and the items it may build now (T-069), its buildings, enchantments, garrison and catchment.
/// Every number is a stat read by the core rules; nothing is computed in TypeScript. A city of
/// another owner shows what a scout sees from outside: its owner, race and size (T-108b).
#[derive(Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "CityView.d.ts")
)]
pub struct CityView {
    pub id: u32,
    /// The city's name (T-844); absent when the game has no name list.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub name: Option<String>,
    pub plane: u8,
    pub x: u16,
    pub y: u16,
    /// Whether the seat owns the city.
    pub mine: bool,
    /// The owning wizard; `None` for a neutral city.
    pub owner: Option<u32>,
    /// The race of the city's citizens, when the ruleset keeps one.
    pub race: Option<String>,
    /// An outpost: no citizens yet (CTY-02). `houses` is its growth toward a city.
    pub outpost: bool,
    pub houses: i32,
    pub population: i32,
    /// Maximum population the city can reach (`MAX_SIZE`), for own non-outpost cities.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub max_pop: Option<i32>,
    pub farmers: i32,
    /// The fewest farmers the core allows (CTY-06).
    pub farmers_min: i32,
    pub rebels: i32,
    /// Food surplus per turn.
    pub food: i32,
    /// Production per turn.
    pub production: i32,
    /// Gold income per turn.
    pub gold: i32,
    /// Magic power produced by the city per turn.
    pub power: i32,
    /// Research produced by the city per turn.
    pub research: i32,
    /// Production stored toward the build.
    pub reserve: i32,
    /// Growth points stored toward the next citizen, for own non-outpost cities.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub growth_stock: Option<i32>,
    /// Growth per turn, in tenths of a citizen.
    pub growth: i32,
    /// What the population does (UX-08): `grows`, `full` (the city holds no more citizens),
    /// `starves` or `still`. For own non-outpost cities.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub growth_state: Option<String>,
    /// Growth points a new citizen takes.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub growth_threshold: Option<i32>,
    /// Turns until the next citizen arrives, or until a starving city loses one.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub growth_turns: Option<i32>,
    /// The build in progress, if any.
    pub build: Option<String>,
    pub build_cost: i32,
    /// Turns until the build completes at the current production, when it will.
    pub turns: Option<i32>,
    /// What buying the build costs now, when it can be bought (CTY-13).
    pub buy: Option<i32>,
    /// Owner's gold reserve when the city is the viewer's own, for buy affordability checks (T-931).
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub treasury: Option<i32>,
    /// The build in progress never ends (Housing, Trade Goods).
    #[cfg_attr(feature = "ts", ts(optional, as = "Option<bool>"))]
    pub ongoing: bool,
    /// What the city builds after it (UX-08).
    #[cfg_attr(feature = "ts", ts(optional, as = "Option<Vec<QueueRow>>"))]
    pub queue: Vec<QueueRow>,
    pub builds: Vec<BuildOption>,
    pub buildings: Vec<BuildingRow>,
    pub enchantments: Vec<EnchantRow>,
    pub garrison: Vec<GarrisonRow>,
    /// The most units a garrison (a stack) holds.
    pub garrison_limit: i32,
    pub catchment: Vec<CatchmentSquare>,
}

/// A whole number for the panel. The city numbers are far below `i32`, so the clamp only guards
/// against a corrupt state.
pub(crate) fn panel_number(value: i64) -> i32 {
    i32::try_from(value).unwrap_or(if value < 0 { i32::MIN } else { i32::MAX })
}

/// Turns to finish a build of `cost` with `reserve` stored at `production` a turn (rounded up); `None`
/// when the city makes no production and still needs hammers. Finite-cost builds take at least
/// `1` turn because builds complete on upkeep. A project that never ends has no turns; the caller
/// says so (`ongoing`).
pub(crate) fn turns_for(cost: i64, reserve: i64, production: i64) -> Option<i32> {
    if production <= 0 {
        return (reserve >= cost).then_some(1);
    }
    let remaining = cost - reserve;
    Some(panel_number(if remaining <= 0 {
        1
    } else {
        (remaining + production - 1) / production
    }))
}

/// The wizard of a seat, if it has one.
pub(crate) fn wizard_of_seat(state: &GameState, seat: SeatId) -> Option<WizardId> {
    state
        .wizards
        .iter()
        .find(|(_, w)| w.seat == seat)
        .map(|(id, _)| *id)
}

fn enchantment_parameter(state: &GameState, target: TargetRef, record: &str) -> Option<String> {
    let TargetRef::City(city) = target else {
        return None;
    };
    if record != mysteries_rules_core::defense::SPELL_WARD && !record.ends_with("/spell-ward") {
        return None;
    }
    let ordinal = mysteries_core::targeting::ward_realm(state, city)?;
    let rules = state.ruleset();
    let realm_id = rules
        .spell_realms
        .iter()
        .find(|(_, &ord)| ord == ordinal)
        .and_then(|(spell, _)| rules.spell_realm_ids.get(spell))
        .cloned();
    Some(realm_id.unwrap_or_else(|| format!("realm:{ordinal}")))
}

/// The enchantments on a target the seat may see: all of them on its own things, else those its own
/// wizard cast.
pub(crate) fn enchantments_on(
    state: &GameState,
    seat: SeatId,
    target: TargetRef,
    mine: bool,
) -> Vec<EnchantRow> {
    let wizard = wizard_of_seat(state, seat);
    state
        .enchantments
        .iter()
        .filter(|(_, e)| e.target == target)
        .filter_map(|(id, e)| {
            let cast = Some(e.caster) == wizard;
            (mine || cast).then(|| EnchantRow {
                id: id.0,
                record: e.record.clone(),
                upkeep: panel_number(e.upkeep),
                cancel: cast,
                parameter: enchantment_parameter(state, target, &e.record),
            })
        })
        .collect()
}

/// What a city's population does and the turns to the next change, as the cities phase will do it
/// (CTY-04, ECO-06).
fn growth_outlook(
    n: &mysteries_rules_core::city_view::CityNumbers,
    c: &CityContent,
) -> (&'static str, Option<i32>) {
    let until = |points: i64, rate: i64| panel_number(((points + rate - 1) / rate).max(1));
    if n.food < 0 {
        let loss = (-n.food).saturating_mul(c.starvation_scale);
        let turns = (loss > 0 && n.population > 1)
            .then(|| until(n.growth_stock + c.growth_threshold, loss));
        return ("starves", turns);
    }
    if n.population >= n.max_pop {
        return ("full", None);
    }
    if n.growth <= 0 {
        return ("still", None);
    }
    let turns = until(c.growth_threshold - n.growth_stock, n.growth);
    ("grows", Some(turns))
}

/// The items behind a city's build with the turns until each stands: production goes on at today's
/// rate, a building keeps what is left over and a unit does not.
fn queue_rows(
    state: &GameState,
    city: CityId,
    content: &CityContent,
    n: &mysteries_rules_core::city_view::CityNumbers,
) -> Vec<QueueRow> {
    let items = mysteries_core::cities::open_queue(state, city.0);
    if items.is_empty() {
        return Vec::new();
    }
    let costs = mysteries_rules_core::phase::item_costs(state, city, &items, content);
    let builds = &state.ruleset().builds;
    let mut stock = n.reserve;
    let mut total = Some(0i32);
    let mut step = |id: &str, cost: i64| {
        let spec = builds.get(id);
        let ongoing = spec.is_some_and(|b| b.special);
        let took = if ongoing {
            None
        } else {
            turns_for(cost, stock, n.production)
        };
        total = total.zip(took).map(|(sum, t)| sum.saturating_add(t));
        if let Some(t) = took {
            let left = stock + i64::from(t) * n.production - cost;
            stock = if spec.is_some_and(|b| b.unit) {
                0
            } else {
                left
            };
        }
        (total, ongoing)
    };
    if let Some(id) = &n.build {
        step(id, n.build_cost);
    }
    items
        .into_iter()
        .zip(costs)
        .map(|(id, cost)| {
            let (turns, ongoing) = step(&id, cost);
            QueueRow {
                cost: panel_number(cost),
                turns,
                ongoing,
                id,
            }
        })
        .collect()
}

/// The buildable options of `city`.
fn build_options_of(
    state: &GameState,
    city: CityId,
    content: &CityContent,
    reserve: i64,
    production: i64,
) -> Vec<BuildOption> {
    let list = mysteries_core::cities::build_list(state, city.0);
    let costs = mysteries_rules_core::phase::item_costs(state, city, &list, content);
    list.into_iter()
        .zip(costs)
        .filter_map(|(id, cost)| {
            let b = state.ruleset().builds.get(&id)?;
            Some(BuildOption {
                cost: panel_number(cost),
                unit: b.unit,
                turns: if b.special {
                    None
                } else {
                    turns_for(cost, reserve, production)
                },
                ongoing: b.special,
                id,
            })
        })
        .collect()
}

/// The panel's view of a city the seat sees, or `None` when it sees none, the city is unknown or
/// the game has no city content.
pub fn city_view_of(
    state: &GameState,
    seat: SeatId,
    city: CityId,
    content: &CityContent,
) -> Option<CityView> {
    city_view_of_scoped(state, ViewScope::Seat(seat), seat, city, content)
}

/// The panel's view of a city under `scope` (`ViewScope::All` bypasses city visibility).
pub fn city_view_of_scoped(
    state: &GameState,
    scope: ViewScope,
    seat: SeatId,
    city: CityId,
    content: &CityContent,
) -> Option<CityView> {
    if scope != ViewScope::All && !is_visible(state, seat, TableKey::Cities, &city) {
        return None;
    }
    let row = state.cities.get(&city)?;
    let keys = state.ruleset().city_keys.clone();
    let owner = match row.c.get(OWNER) {
        Some(Value::Int(n)) => u32::try_from(*n).ok().map(WizardId),
        _ => None,
    };
    let mine = owner
        .and_then(|w| state.wizards.get(&w))
        .is_some_and(|w| w.seat == seat);
    let race = match row.c.get(keys.race.as_str()) {
        Some(Value::Text(race)) if !keys.race.is_empty() => Some(race.clone()),
        _ => None,
    };
    let houses = match row.c.get(keys.houses.as_str()) {
        Some(Value::Int(h)) if !keys.houses.is_empty() => Some(*h),
        _ => None,
    };
    let outpost = houses.is_some();
    let numbers = if outpost {
        None
    } else {
        Some(city_numbers(state, city, content)?)
    };
    let mut view = CityView {
        id: city.0,
        name: mysteries_core::cities::city_name(state, city.0),
        plane: mysteries_core::cities::city_tile(state, city.0).map_or(0, |t| t.plane),
        x: row.x,
        y: row.y,
        mine,
        owner: owner.map(|w| w.0),
        race,
        outpost,
        houses: panel_number(houses.unwrap_or(0)),
        population: numbers.as_ref().map_or(0, |n| panel_number(n.population)),
        max_pop: None,
        farmers: 0,
        farmers_min: 0,
        rebels: 0,
        food: 0,
        production: 0,
        gold: 0,
        power: 0,
        research: 0,
        reserve: 0,
        growth_stock: None,
        growth: 0,
        growth_state: None,
        growth_threshold: None,
        growth_turns: None,
        build: None,
        build_cost: 0,
        turns: None,
        buy: None,
        treasury: owner
            .filter(|_| mine)
            .and_then(|w| state.wizards.get(&w))
            .map(|w| panel_number(w.gold)),
        ongoing: false,
        queue: Vec::new(),
        builds: Vec::new(),
        buildings: Vec::new(),
        enchantments: enchantments_on(state, seat, TargetRef::City(city), mine),
        garrison: Vec::new(),
        garrison_limit: i32::from(state.ruleset().max_stack),
        catchment: Vec::new(),
    };
    // The garrison: the owner's units on the city's tile (visible to the seat).
    let tile = mysteries_core::cities::city_tile(state, city.0)?;
    let type_key = state.ruleset().unit_type_key.clone();
    view.garrison = state
        .units
        .iter()
        .filter(|(id, u)| {
            u.owner == owner
                && tile_of(u) == tile
                && (mine || is_visible(state, seat, TableKey::Units, *id))
        })
        .map(|(id, u)| GarrisonRow {
            id: id.0,
            record: match u.c.get(type_key.as_str()) {
                Some(Value::Text(record)) if !type_key.is_empty() => Some(record.clone()),
                _ => None,
            },
        })
        .collect();
    // A city of another owner, and an outpost, show no economy: a scout sees its size only.
    if !mine || outpost {
        return Some(view);
    }
    let n = numbers.expect("non-outpost has city numbers");
    view.max_pop = Some(panel_number(n.max_pop));
    view.farmers = panel_number(n.farmers.min((n.population - n.rebels).max(0)));
    view.farmers_min = panel_number(i64::from(state.city_rules().farmers_minimum(state, city)));
    view.rebels = panel_number(n.rebels);
    view.food = panel_number(n.food);
    view.production = panel_number(n.production);
    view.gold = panel_number(n.gold);
    view.power = panel_number(n.power);
    view.research = panel_number(n.research);
    view.reserve = panel_number(n.reserve);
    view.growth_stock = Some(panel_number(n.growth_stock));
    view.growth = panel_number(n.growth);
    let (state_of_growth, growth_turns) = growth_outlook(&n, content);
    view.growth_state = Some(state_of_growth.into());
    view.growth_threshold = Some(panel_number(content.growth_threshold));
    view.growth_turns = growth_turns;
    view.build_cost = panel_number(n.build_cost);
    let ongoing = |id: &str| state.ruleset().builds.get(id).is_some_and(|b| b.special);
    view.ongoing = n.build.as_deref().is_some_and(ongoing);
    if n.build.is_some() && !view.ongoing {
        view.turns = turns_for(n.build_cost, n.reserve, n.production);
    }
    view.queue = queue_rows(state, city, content, &n);
    view.build = n.build;
    view.buy = mysteries_core::cities::buy_price(state, city.0)
        .ok()
        .map(panel_number);
    view.builds = build_options_of(state, city, content, n.reserve, n.production);
    view.buildings = mysteries_core::cities::buildings_of(state, city.0)
        .into_iter()
        .map(|id| BuildingRow {
            sell: mysteries_core::cities::sale_price(state, city.0, &id)
                .ok()
                .map(panel_number),
            id,
        })
        .collect();
    view.enchantments = enchantments_on(state, seat, TargetRef::City(city), true);
    let mut extra_food = std::collections::BTreeMap::new();
    for id in &mysteries_core::cities::buildings_of(state, city.0) {
        if let Some(b) = content.buildings.get(id) {
            for (&code, &tenths) in &b.terrain_food_tenths {
                *extra_food.entry(code).or_insert(0) += tenths;
            }
        }
    }
    view.catchment = mysteries_rules_core::catchment::squares(state, city, &content.catchment)
        .unwrap_or_default()
        .into_iter()
        .map(|q| CatchmentSquare::from_square(q, &content.land, Some(&extra_food)))
        .collect();
    Some(view)
}

/// One installed mod as passed from TypeScript to `loadWithMods` / `loadCoreWithMods`.
#[cfg(feature = "persist")]
#[derive(serde::Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "LoadMods.d.ts")
)]
pub struct WireInstalledMod {
    pub id: String,
    pub data_version: u32,
}

/// One stat of the unit window with its explanation (T-107a).
#[derive(Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "UnitView.d.ts")
)]
pub struct UnitStat {
    pub stat: u32,
    pub explanation: Explanation,
}

/// The unit window's view of one unit the seat sees (T-107a, UNT-02): its record, stats with their
/// maths, experience, enchantments and abilities.
#[derive(Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "UnitView.d.ts")
)]
pub struct UnitView {
    pub id: u32,
    pub plane: u8,
    pub x: u16,
    pub y: u16,
    pub mine: bool,
    /// The owning wizard's ID (T-858), for the owner's name; `None` for a neutral unit.
    pub owner: Option<u32>,
    /// The unit record's ID, when the unit has a type.
    pub record: Option<String>,
    pub figures: u32,
    pub hits: u32,
    pub moves_left: u16,
    pub ranged: u32,
    pub ammo: u32,
    pub xp: i32,
    /// The experience level's index (0 Recruit) and its label, `None` for Recruit or without a level table.
    pub level: u32,
    pub level_label: Option<String>,
    pub stats: Vec<UnitStat>,
    pub enchantments: Vec<EnchantRow>,
    pub abilities: Vec<String>,
    /// Current turn or standing order for own units, `None` when idle or foreign.
    pub order: Option<mysteries_core::units::Order>,
    /// Current turn order for own units, `None` when none or foreign.
    #[cfg_attr(feature = "ts", ts(optional))]
    pub turn_order: Option<mysteries_core::units::Order>,
    /// Current standing order for own units, `None` when none or foreign.
    #[cfg_attr(feature = "ts", ts(optional))]
    pub standing_order: Option<mysteries_core::units::Order>,
    /// Every number of the unit (UX-05); `hits`, `ranged` and `ammo` above are the same ones.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub card: Option<UnitCard>,
}

/// The unit window's view of a unit the seat sees, or `None` when it sees none.
pub fn unit_view_of(
    state: &GameState,
    seat: SeatId,
    unit: UnitId,
    ui: Option<&UiContent>,
) -> Option<UnitView> {
    if !is_visible(state, seat, TableKey::Units, &unit) {
        return None;
    }
    let row = state.units.get(&unit)?;
    let mine = row
        .owner
        .and_then(|w| state.wizards.get(&w))
        .is_some_and(|w| w.seat == seat);
    let card = crate::unit_card::card_of(state, unit, mine, ui)?;
    let numbers = mysteries_rules_core::unit_numbers::unit_numbers(state, unit)?;
    let mut rules = Rules::new();
    mysteries_rules_core::combat::define_combat_stats(&mut rules, 10).ok()?;
    let stats = UNIT_STATS
        .into_iter()
        .filter(|stat| *stat != mysteries_rules_core::combat::UNIT_RANGED || card.max_ammo > 0)
        .filter_map(|stat| {
            Some(UnitStat {
                stat: stat.0,
                explanation: rules.explain(stat, numbers.context(stat)?),
            })
        })
        .collect();
    let turn_order = if mine {
        mysteries_core::units::turn_order(state, unit)
    } else {
        None
    };
    let standing_order = if mine {
        mysteries_core::units::standing_order(state, unit)
    } else {
        None
    };
    Some(UnitView {
        id: unit.0,
        plane: mysteries_core::units::tile_of(row).plane,
        x: row.x,
        y: row.y,
        mine,
        owner: row.owner.map(|w| w.0),
        record: card.record.clone(),
        figures: card.figures,
        hits: card.hits,
        moves_left: card.moves_left.unwrap_or(0),
        ranged: u32::try_from(card.ranged).unwrap_or(0),
        ammo: card.ammo,
        xp: card.xp,
        level: card.level,
        level_label: card.level_label.clone(),
        stats,
        enchantments: enchantments_on(state, seat, TargetRef::Unit(unit), mine),
        abilities: mysteries_rules_core::experience::unit_abilities(state, unit),
        order: turn_order.clone().or_else(|| standing_order.clone()),
        turn_order,
        standing_order,
        card: Some(card),
    })
}

/// The stats the unit window explains, in its order.
const UNIT_STATS: [mysteries_rules::StatId; 4] = [
    mysteries_rules_core::combat::UNIT_MELEE,
    mysteries_rules_core::combat::UNIT_RANGED,
    mysteries_rules_core::combat::UNIT_DEFENCE,
    mysteries_rules_core::combat::RESISTANCE_VS,
];

/// A seat's view as MessagePack: entity rows as (table, key bytes, row bytes), terrain as
/// (tile index, terrain value). Only what the seat may see.
#[derive(Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "SeatView.d.ts")
)]
pub struct SeatViewWire {
    pub entities: Vec<(TableKey, Vec<u8>, Vec<u8>)>,
    pub terrain: Vec<(u32, u32)>,
}

/// The MessagePack bytes of a seat's view.
pub fn encode_view(view: &SeatView) -> Vec<u8> {
    let wire = SeatViewWire {
        entities: view
            .entities
            .iter()
            .map(|((table, key), row)| (*table, key.clone(), row.clone()))
            .collect(),
        terrain: view.terrain.iter().map(|(i, t)| (*i, *t)).collect(),
    };
    rmp_serde::to_vec_named(&wire).expect("view serialises")
}

/// The screens' views as MessagePack bytes for one seat, or nil without content (the shared body of
/// `GameHandle::ui_view` and the server's seat queries, T-850). The views read the asking seat's own
/// state only. `kind` and `arg` are as `GameHandle::ui_view` documents.
pub fn ui_view_bytes(
    state: &GameState,
    seat: SeatId,
    kind: u8,
    arg: &[u8],
    ui: Option<&UiContent>,
    city: Option<&CityContent>,
) -> Vec<u8> {
    fn pack<T: Serialize>(v: Option<T>) -> Vec<u8> {
        rmp_serde::to_vec_named(&v).expect("view serialises")
    }
    match kind {
        11 => return pack(ui_views::battle_info(state, seat)),
        12 => {
            return match rmp_serde::from_slice::<(u32, u32)>(arg) {
                Ok((attacker, target)) => pack(ui_views::ranged_preview(
                    state,
                    seat,
                    UnitId(attacker),
                    UnitId(target),
                )),
                Err(_) => pack::<()>(None),
            };
        }
        13 => return pack(ui_views::battle_auto_step(state, seat)),
        16 => {
            return match rmp_serde::from_slice::<(u32, u32)>(arg) {
                Ok((attacker, target)) => pack(ui_views::melee_preview(
                    state,
                    seat,
                    UnitId(attacker),
                    UnitId(target),
                )),
                Err(_) => pack::<()>(None),
            };
        }
        18 => {
            return match rmp_serde::from_slice::<Vec<u32>>(arg) {
                Ok(ids) => pack(Some(unit_cards(state, seat, &ids, ui))),
                Err(_) => pack::<()>(None),
            };
        }
        _ => {}
    }
    let (Some(ui), Some(city)) = (ui, city) else {
        return pack::<()>(None);
    };
    match kind {
        0 => pack(ui_views::magic_view(state, seat, ui, city)),
        1 => pack(ui_views::spells_view(state, seat, ui, city)),
        2 => pack(ui_views::armies_view(state, seat, ui)),
        3 => pack(ui_views::designer_view(state, seat)),
        5 => pack(Some(ui_views::decisions_view_with_upkeep(state, seat, ui))),
        14 => pack(ui_views::score_breakdown(state, seat, ui)),
        15 => pack(Some(ui_views::cities_overview(state, seat, city))),
        17 => match rmp_serde::from_slice::<u32>(arg) {
            Ok(id) => pack(crate::build_info::city_builds(
                state,
                seat,
                CityId(id),
                ui,
                city,
            )),
            Err(_) => pack::<()>(None),
        },
        6 => match rmp_serde::from_slice::<(u8, u16, u16)>(arg) {
            Ok((plane, x, y)) => pack(ui_views::tile_info(
                state,
                seat,
                TileRef { plane, x, y },
                city,
            )),
            Err(_) => pack::<()>(None),
        },
        7 => pack(ui_views::history_view(state, seat)),
        8 => pack(ui_views::astrologer_view(state, seat, city)),
        9 => pack(ui_views::tax_view(state, seat, city, ui)),
        10 => match rmp_serde::from_slice::<(u8, u16, u16)>(arg) {
            Ok((plane, x, y)) => pack(Some(ui_views::treasure_view_for_seat(
                state,
                seat,
                TileRef { plane, x, y },
            ))),
            Err(_) => pack::<()>(None),
        },
        _ => match rmp_serde::from_slice(arg) {
            Ok(design) => pack(Some(ui_views::quote_view(state, seat, &design))),
            Err(_) => pack::<()>(None),
        },
    }
}

/// Explains a unit's own stat (`TO_HIT`, `TO_BLOCK`, `UNIT_MELEE`, `UNIT_DEFENCE`, `UNIT_RANGED`,
/// `RESISTANCE_VS`, `RANGED_TO_HIT`, `UNIT_GOLD`, `UNIT_LEVEL`, `HEAL_PARTS`) for a seat that sees
/// it, matching [`unit_view_of`]. Rejects city-only or unknown stats.
fn explain_unit_stat(
    host: &SessionHost,
    effects: &EffectIndex,
    city: &CityContent,
    ui: Option<&UiContent>,
    seat: SeatId,
    unit_id: u32,
    stat_id: u32,
) -> Result<Explanation, ExplainError> {
    if !host.controllers().contains_key(&seat) {
        return Err(ExplainError::UnknownSeat(seat.0));
    }
    let state = host.state();
    let unit = UnitId(unit_id);
    if !is_visible(state, seat, TableKey::Units, &unit) {
        return Err(ExplainError::UnknownUnit(unit_id));
    }
    let Some(row) = state.units.get(&unit) else {
        return Err(ExplainError::UnknownUnit(unit_id));
    };
    let stat = mysteries_rules::StatId(stat_id);
    let holder = match row.owner {
        Some(owner) => Holder::Unit { id: unit, owner },
        None => Holder::World,
    };

    if stat == mysteries_rules_core::upkeep::UNIT_GOLD {
        let mut upkeep_rules = Rules::new();
        mysteries_rules_core::upkeep::define_upkeep_stats(&mut upkeep_rules)
            .map_err(|e| ExplainError::Provider(format!("{e:?}")))?;
        let type_key = &state.ruleset().unit_type_key;
        let record = match row.c.get(type_key.as_str()) {
            Some(Value::Text(r)) if !type_key.is_empty() => Some(r.as_str()),
            _ => None,
        };
        let gold = ui
            .and_then(|u| record.and_then(|r| u.unit_gold.get(r)).copied())
            .unwrap_or(0);
        let source = mysteries_rules::ContentId(1);
        upkeep_rules
            .define_label(
                source,
                mysteries_rules::I18nKey(record.unwrap_or("core:unit.unknown").to_string()),
            )
            .map_err(|e| ExplainError::Provider(format!("{e:?}")))?;
        let mut ctx = mysteries_rules_core::upkeep::unit_gold_ctx(
            state,
            &city.ai_city,
            unit,
            gold,
            source,
        )
        .ok_or(ExplainError::UnknownUnit(unit_id))?;
        let effect_mods = effects
            .modifiers(stat, holder, &[])
            .map_err(|e| ExplainError::Provider(format!("{e:?}")))?;
        ctx.modifiers.extend(effect_mods);
        return Ok(upkeep_rules.explain(stat, &ctx));
    }

    if stat == mysteries_rules_core::experience::UNIT_LEVEL {
        let mut xp_rules = Rules::new();
        mysteries_rules_core::experience::define_xp_stats(&mut xp_rules)
            .map_err(|e| ExplainError::Provider(format!("{e:?}")))?;
        let mut ctx = mysteries_rules_core::experience::unit_level_ctx(
            state.battle_rules().levels(),
            state,
            unit,
        )
        .ok_or(ExplainError::UnknownUnit(unit_id))?;
        ctx.unit = Some(unit);
        ctx.wizard = row.owner;
        let effect_mods = effects
            .modifiers(stat, holder, &[])
            .map_err(|e| ExplainError::Provider(format!("{e:?}")))?;
        ctx.modifiers.extend(effect_mods);
        return Ok(xp_rules.explain(stat, &ctx));
    }

    if stat == mysteries_rules_core::healing::HEAL_PARTS {
        let mut heal_rules = Rules::new();
        mysteries_rules_core::healing::define_heal_stats(&mut heal_rules)
            .map_err(|e| ExplainError::Provider(format!("{e:?}")))?;
        let content = mysteries_rules_core::HealContent::new(
            &state.ruleset().cast_constants,
            Some("core:building/beastkeepers-guild".to_string()),
        )
        .map_err(|e| ExplainError::Provider(format!("{e:?}")))?;
        let mut ctx = mysteries_rules_core::healing::unit_heal_parts_ctx(state, &content, unit)
            .ok_or(ExplainError::UnknownUnit(unit_id))?;
        ctx.unit = Some(unit);
        ctx.wizard = row.owner;
        let effect_mods = effects
            .modifiers(stat, holder, &[])
            .map_err(|e| ExplainError::Provider(format!("{e:?}")))?;
        ctx.modifiers.extend(effect_mods);
        return Ok(heal_rules.explain(stat, &ctx));
    }

    let mut combat_rules = Rules::new();
    mysteries_rules_core::combat::define_combat_stats(
        &mut combat_rules,
        state.ruleset().combat_min_chance,
    )
    .map_err(|e| ExplainError::Provider(format!("{e:?}")))?;
    let mut ctx = if stat == mysteries_rules_core::combat::RANGED_TO_HIT {
        let typed = mysteries_core::battle::record_profile(state.ruleset(), row);
        mysteries_rules_core::combat::ranged_to_hit_ctx(
            mysteries_core::battle::ranged_strength(row, typed),
            state.ruleset().weapon.as_ref(),
            mysteries_rules_core::weapons::grade_of(state, unit),
            mysteries_rules_core::combat::shoots_magic(state, row),
        )
    } else {
        mysteries_rules_core::unit_numbers::unit_numbers(state, unit)
            .and_then(|n| n.context(stat).cloned())
            .ok_or(ExplainError::UnknownStat(stat_id))?
    };
    ctx.unit = Some(unit);
    ctx.wizard = row.owner;
    let effect_mods = effects
        .modifiers(stat, holder, &[])
        .map_err(|e| ExplainError::Provider(format!("{e:?}")))?;
    ctx.modifiers.extend(effect_mods);
    Ok(combat_rules.explain(stat, &ctx))
}

/// Explains a stat for a seat, with the city content's rules when there is one. The
/// shared body of `GameHandle::explain` and the server's `Explain` query (T-850).
pub fn explain_reply(
    host: &SessionHost,
    rules: &Rules,
    effects: &EffectIndex,
    city: Option<&CityContent>,
    seat: SeatId,
    query: &ExplainQuery,
) -> ExplainReply {
    explain_reply_with_ui(host, rules, effects, city, None, seat, query)
}

/// Same as [`explain_reply`], plus [`UiContent`] so unit upkeep (`UNIT_GOLD`) can read record
/// gold upkeep.
pub fn explain_reply_with_ui(
    host: &SessionHost,
    rules: &Rules,
    effects: &EffectIndex,
    city: Option<&CityContent>,
    ui: Option<&UiContent>,
    seat: SeatId,
    query: &ExplainQuery,
) -> ExplainReply {
    if let Some(city) = city {
        if let ExplainSubject::Unit { id } = query.subject {
            return match explain_unit_stat(host, effects, city, ui, seat, id, query.stat) {
                Ok(explanation) => ExplainReply::Ok { explanation },
                Err(error) => ExplainReply::Rejected { error },
            };
        }
    }
    let rules = city.map_or(rules, |c| &c.rules);
    let cities = |state: &GameState, id: CityId| city.and_then(|c| city_ctx(state, id, c));
    match explain::explain_with_cities(host, rules, effects, seat, query, &cities) {
        Ok(explanation) => ExplainReply::Ok { explanation },
        Err(error) => ExplainReply::Rejected { error },
    }
}

/// The bytes of an explain reply (MessagePack, named fields like the other replies).
pub fn encode_explain(reply: &ExplainReply) -> Vec<u8> {
    rmp_serde::to_vec_named(reply).expect("reply serialises")
}

#[wasm_bindgen]
pub struct GameHandle {
    host: SessionHost,
    /// What the game was built from; a save records it (`persist` only).
    #[cfg(feature = "persist")]
    setup: GameSetup,
    /// The Core content load of a Core game (T-803): a save records its initial hash with
    /// it, and the game plays on the ruleset assembled from it.
    #[cfg(feature = "persist")]
    content: Option<mysteries_modhost::Content>,
    /// Rules and effects come from the ruleset, not the game, so they sit beside the host
    ///. Debug games get the debug stat; others have no stats yet.
    rules: Rules,
    effects: EffectIndex,
    /// The city rules of the map demo (T-044a). Its stats replace `rules` for explain queries.
    city: Option<CityContent>,
    /// What the magic and armies screens read besides the state (T-109), in the map demo.
    ui: Option<UiContent>,
    /// The map demo, and a Core game with its content pipeline (T-803), end a turn with `EndTurn` through the host's turn-ready input, so their turn
    /// pipeline runs (T-044a). Other games keep the core's `EndTurn` (their logs replay it).
    map_demo: bool,
    /// The missing-mod warnings of a `load_with_mods` (T-832a, design): MessagePack `Vec<MissingMod>`.
    #[cfg(feature = "persist")]
    missing_mods: Vec<u8>,
    /// Cached latest turn-start snapshot `(seq, bytes)` for compact saves (Continue).
    #[cfg(feature = "persist")]
    snapshot: Option<(u64, Vec<u8>)>,
    /// Checkpoints of entries trimmed before a loaded compact save's snapshot.
    #[cfg(feature = "persist")]
    prior_hashes: Option<Vec<(u64, u64)>>,
}

#[wasm_bindgen]
impl GameHandle {
    /// `controllers` is a MessagePack array of `[seat, kind]` pairs. The seed crosses as a string
    /// (JS numbers cannot hold every u64).
    #[wasm_bindgen(constructor)]
    pub fn new(
        seed: &str,
        width: u16,
        height: u16,
        debug: bool,
        controllers: &[u8],
    ) -> Result<GameHandle, JsError> {
        let seed = seed
            .parse()
            .map_err(|_| JsError::new("seed must be a u64"))?;
        let pairs: Vec<(SeatId, ControllerKind)> =
            rmp_serde::from_slice(controllers).map_err(|e| JsError::new(&e.to_string()))?;
        let kinds: BTreeMap<SeatId, ControllerKind> = pairs.into_iter().collect();
        #[cfg(feature = "persist")]
        let setup = GameSetup {
            seed,
            width,
            height,
            debug,
            new_game: None,
            online: false,
            turn: mysteries_persist::TurnMode::Sequential,
            map_demo: false,
            script_mods: Vec::new(),
        };
        // Same state as `mysteries_persist::initial_state(setup)`, which a load starts from.
        let mut state = if debug {
            GameState::new_debug(seed, width, height)
        } else {
            GameState::new(seed, width, height)
        };
        // The core rules give battles their rule functions (T-045, design).
        mysteries_rules_core::install(&mut state);
        let rules = if debug { debug_rules() } else { Rules::new() };
        Ok(Self {
            host: SessionHost::sequential(state, kinds),
            #[cfg(feature = "persist")]
            setup,
            #[cfg(feature = "persist")]
            content: None,
            rules,
            effects: EffectIndex::new(),
            city: None,
            ui: None,
            map_demo: false,
            #[cfg(feature = "persist")]
            missing_mods: Vec::new(),
            #[cfg(feature = "persist")]
            snapshot: None,
            #[cfg(feature = "persist")]
            prior_hashes: None,
        })
    }

    /// The map demo game (T-043, design): the same arguments as `new`, with fog slots, sight and
    /// walking costs for the map view. `new` keeps the replay game's state.
    #[wasm_bindgen(js_name = newMapDemo)]
    pub fn new_map_demo(
        seed: &str,
        width: u16,
        height: u16,
        controllers: &[u8],
    ) -> Result<GameHandle, JsError> {
        let mut game = Self::new(seed, width, height, true, controllers)?;
        let seed = seed
            .parse()
            .map_err(|_| JsError::new("seed must be a u64"))?;
        let pairs: Vec<(SeatId, ControllerKind)> =
            rmp_serde::from_slice(controllers).map_err(|e| JsError::new(&e.to_string()))?;
        let kinds: BTreeMap<SeatId, ControllerKind> = pairs.into_iter().collect();
        // The demo's setup is recorded (T-181, design), so a save of it loads: a load builds the
        // same state and pipeline from it.
        let setup = mysteries_persist::GameSetup {
            seed,
            width,
            height,
            debug: true,
            new_game: None,
            online: false,
            turn: mysteries_persist::TurnMode::Sequential,
            map_demo: true,
            script_mods: Vec::new(),
        };
        let state = mysteries_persist::initial_state(&setup)
            .map_err(|e| JsError::new(&format!("{e:?}")))?;
        game.host = SessionHost::sequential(state, kinds)
            .with_pipeline(mysteries_persist::pipeline(&setup));
        #[cfg(feature = "persist")]
        {
            game.setup = setup;
        }
        game.city = Some(demo_city::content());
        game.ui = Some(UiContent::demo());
        game.map_demo = true;
        Ok(game)
    }

    /// MessagePack `Command` in, MessagePack `SessionReply` out. The seat is the caller's.
    pub fn submit(&mut self, seat: u32, cmd: &[u8]) -> Vec<u8> {
        crate::panic_report::record(cmd, self.hash());
        #[cfg(test)]
        crate::panic_report::panic_if_armed();
        let reply = match rmp_serde::from_slice::<Command>(cmd) {
            Ok(Command::EndTurn) if self.map_demo || !self.host.pipeline().phases().is_empty() => {
                self.end_turn(SeatId(seat))
            }
            Ok(c) => match self.host.submit(SeatId(seat), c) {
                Ok(msg) => SessionReply::Ok(msg),
                Err(error) => SessionReply::Rejected { error },
            },
            Err(e) => SessionReply::BadInput {
                message: e.to_string(),
            },
        };
        rmp_serde::to_vec_named(&reply).expect("reply serialises")
    }

    /// The seat has finished its turn. When every acting seat has, the end of turn runs (the
    /// core phases, then the turn start). The reply carries the last message's hash and patch,
    /// and the events of every message raised (T-044a).
    fn end_turn(&mut self, seat: SeatId) -> SessionReply {
        let msgs = match self.host.turn_ready_msgs(seat) {
            Ok(msgs) => msgs,
            Err(error) => return SessionReply::Rejected { error },
        };
        let mut msg = msgs.last().cloned().expect("turn_ready_msgs is non-empty");
        if msgs.len() > 1 {
            let mut combined_events = Vec::new();
            for m in &msgs {
                combined_events.extend(m.events.iter().cloned());
            }
            msg.events = combined_events;
        }
        if self.host.end_of_turn_due() {
            match self.host.run_end_of_turn_through_windows() {
                Ok(msgs) => {
                    for next in msgs {
                        msg.events.extend(next.events);
                        msg.seq = next.seq;
                        msg.patch = next.patch;
                        msg.hash = next.hash;
                    }
                }
                Err(error) => return SessionReply::Rejected { error },
            }
        }
        SessionReply::Ok(msg)
    }

    /// The seat's view as MessagePack (`SeatViewWire`), one crossing per request.
    pub fn seat_view(&self, seat: u32) -> Vec<u8> {
        encode_view(&project(self.host.state(), ViewScope::Seat(SeatId(seat))))
    }

    /// The seat's summary as MessagePack `SeatSummary`: its wizard's ID among it (T-500 reads the
    /// wizard to send the rule options to). One crossing per request.
    pub fn seat_summary(&self, seat: u32) -> Vec<u8> {
        let summary = summary_of(
            self.host.state(),
            SeatId(seat),
            self.host.state().meta().turn,
        );
        rmp_serde::to_vec_named(&summary).expect("a seat summary serialises")
    }

    /// The map pieces the seat sees (units, cities, visible tiles) as MessagePack `MapPieces`
    /// (T-043). One crossing per refresh.
    pub fn map_pieces(&self, seat: u32) -> Vec<u8> {
        let pieces = map_pieces(self.host.state(), ViewScope::Seat(SeatId(seat)));
        rmp_serde::to_vec_named(&pieces).expect("pieces serialise")
    }

    /// The battle the seat is in, as MessagePack `BattleView`, or nil when it is in none (T-045).
    pub fn battle_view(&self, seat: u32) -> Vec<u8> {
        let view: Option<BattleView> = battle_of(self.host.state(), SeatId(seat));
        rmp_serde::to_vec_named(&view).expect("battle view serialises")
    }

    /// The city panel's view of one city the seat sees, as MessagePack `CityView`, or nil (T-044a).
    /// Only the map demo has city content, so other games answer nil.
    pub fn city_view(&self, seat: u32, city: u32) -> Vec<u8> {
        let view = self
            .city
            .as_ref()
            .and_then(|c| city_view_of(self.host.state(), SeatId(seat), CityId(city), c));
        rmp_serde::to_vec_named(&view).expect("city view serialises")
    }

    /// The unit window's view of one unit the seat sees, as MessagePack `UnitView`, or nil (T-107a).
    pub fn unit_view(&self, seat: u32, unit: u32) -> Vec<u8> {
        let view = unit_view_of(
            self.host.state(),
            SeatId(seat),
            UnitId(unit),
            self.ui.as_ref(),
        );
        rmp_serde::to_vec_named(&view).expect("unit view serialises")
    }

    /// The screens' views (T-109 to T-113a), as MessagePack, or nil without the demo's content or
    /// a wizard. `kind` is 0 Magic, 1 Spells, 2 Armies, 3 Designer, 4 Quote (`arg` is the design), 5 Decisions, 6 Tile (`arg` is `(plane, x, y)`), 7 History, 8 Astrologer, 9 Tax, 10 Treasure (`arg` as Tile), 11 BattleInfo, 12 RangedPreview (`arg` is `(attacker, target)`), 13 BattleAutoStep, 14 ScoreBreakdown, 15 CitiesOverview, 16 MeleePreview, 17 CityBuilds (`arg` is the city), 18 UnitCards (`arg` is a list of units).
    pub fn ui_view(&self, seat: u32, kind: u8, arg: &[u8]) -> Vec<u8> {
        ui_view_bytes(
            self.host.state(),
            SeatId(seat),
            kind,
            arg,
            self.ui.as_ref(),
            self.city.as_ref(),
        )
    }

    /// The path preview for one of the seat's units to a tile, as MessagePack `PathPreview`, or nil
    /// when there is none (T-043, design).
    pub fn path_preview(&self, seat: u32, unit: u32, x: u16, y: u16) -> Vec<u8> {
        let preview = path_preview(self.host.state(), SeatId(seat), UnitId(unit), x, y);
        rmp_serde::to_vec_named(&preview).expect("preview serialises")
    }

    /// The state hash as a decimal string.
    pub fn hash(&self) -> String {
        self.host.state().hash().to_string()
    }

    /// MessagePack `ExplainQuery` in, MessagePack `ExplainReply` out. The seat is the caller's
    ///. One crossing per query.
    pub fn explain(&self, seat: u32, query: &[u8]) -> Vec<u8> {
        let reply = match rmp_serde::from_slice::<ExplainQuery>(query) {
            Ok(q) => explain_reply_with_ui(
                &self.host,
                &self.rules,
                &self.effects,
                self.city.as_ref(),
                self.ui.as_ref(),
                SeatId(seat),
                &q,
            ),
            Err(e) => ExplainReply::BadInput {
                message: e.to_string(),
            },
        };
        encode_explain(&reply)
    }
}

/// Save and load (T-025b, T-025c, design). A save crosses as the `.myst` bytes themselves,
/// byte-identical to the native `mysteries-persist` output.
#[cfg(feature = "persist")]
fn lock() -> RulesetLock {
    RulesetLock {
        engine: env!("CARGO_PKG_VERSION").into(),
        mods: Vec::new(),
        options: BTreeMap::new(),
    }
}

#[cfg(feature = "persist")]
#[wasm_bindgen]
impl GameHandle {
    /// The save bytes (`.myst`), the same as the native `mysteries-persist::save`.
    pub fn save(&self, title: &str, saved_at: &str) -> Result<Vec<u8>, JsError> {
        let meta = SaveMeta {
            title: title.into(),
            saved_at: saved_at.into(),
            lock: lock(),
        };
        match (&self.snapshot, &self.prior_hashes) {
            // A game loaded from a compact save only holds the tail log after the snapshot;
            // saving without the snapshot would produce an unloadable file.
            (Some((seq, state)), Some(prior)) => mysteries_persist::save_compact_over_with(
                &self.host,
                &self.setup,
                meta,
                prior,
                *seq,
                state,
                self.content.as_ref(),
            ),
            _ => match &self.content {
                Some(content) => {
                    mysteries_persist::save_with_content(&self.host, &self.setup, meta, content)
                }
                None => mysteries_persist::save(&self.host, &self.setup, meta),
            },
        }
        .map_err(|e| JsError::new(&format!("{e:?}")))
    }

    /// As `save`, with the wizards' display names in the header (B-20): `wizards` is a MessagePack
    /// array of `SavedWizard`.
    #[wasm_bindgen(js_name = saveNamed)]
    pub fn save_named(
        &self,
        title: &str,
        saved_at: &str,
        wizards: &[u8],
    ) -> Result<Vec<u8>, JsError> {
        let names: Vec<mysteries_persist::SavedWizard> =
            rmp_serde::from_slice(wizards).map_err(|e| JsError::new(&e.to_string()))?;
        mysteries_persist::with_wizards(&self.save(title, saved_at)?, names)
            .map_err(|e| JsError::new(&format!("{e:?}")))
    }

    /// Saves a compact `.myst` with a turn-start snapshot when available, avoiding full log replay
    /// on Continue / Load. Falls back to a full save when no snapshot point has been reached yet.
    #[wasm_bindgen(js_name = saveCompact)]
    pub fn save_compact(&mut self, title: &str, saved_at: &str) -> Result<Vec<u8>, JsError> {
        self.save_compact_inner(title, saved_at)
    }

    /// As `saveCompact`, with the wizards' display names in the header (B-20).
    #[wasm_bindgen(js_name = saveCompactNamed)]
    pub fn save_compact_named(
        &mut self,
        title: &str,
        saved_at: &str,
        wizards: &[u8],
    ) -> Result<Vec<u8>, JsError> {
        let names: Vec<mysteries_persist::SavedWizard> =
            rmp_serde::from_slice(wizards).map_err(|e| JsError::new(&e.to_string()))?;
        mysteries_persist::with_wizards(&self.save_compact_inner(title, saved_at)?, names)
            .map_err(|e| JsError::new(&format!("{e:?}")))
    }

    fn save_compact_inner(&mut self, title: &str, saved_at: &str) -> Result<Vec<u8>, JsError> {
        if self.host.is_snapshot_point() {
            if let Some(last) = self.host.log().last() {
                if self.snapshot.as_ref().map(|(seq, _)| *seq) != Some(last.seq) {
                    self.snapshot = Some((
                        last.seq,
                        mysteries_persist::snapshot_bytes(self.host.state()),
                    ));
                }
            }
        }
        let meta = SaveMeta {
            title: title.into(),
            saved_at: saved_at.into(),
            lock: lock(),
        };
        match (&self.snapshot, &self.prior_hashes) {
            (Some((seq, state)), Some(prior)) => mysteries_persist::save_compact_over_with(
                &self.host,
                &self.setup,
                meta,
                prior,
                *seq,
                state,
                self.content.as_ref(),
            ),
            (Some((seq, state)), None) => mysteries_persist::save_compact_at_with(
                &self.host,
                &self.setup,
                meta,
                *seq,
                state,
                self.content.as_ref(),
            ),
            (None, _) => match &self.content {
                Some(content) => {
                    mysteries_persist::save_with_content(&self.host, &self.setup, meta, content)
                }
                None => mysteries_persist::save(&self.host, &self.setup, meta),
            },
        }
        .map_err(|e| JsError::new(&format!("{e:?}")))
    }

    /// Starts a new game from the new-game options and the content files (T-302, design):
    /// MessagePack `StartRequest` in. Refused options or content throw; the caller keeps its game.
    #[cfg(feature = "persist")]
    #[wasm_bindgen(js_name = startGame)]
    pub fn start_game(request: &[u8]) -> Result<GameHandle, JsError> {
        let req: crate::start::StartRequest =
            rmp_serde::from_slice(request).map_err(|e| JsError::new(&e.to_string()))?;
        let (setup, host, content) = crate::start::start(req).map_err(|e| JsError::new(&e))?;
        let (city, ui) = screen_content(content.as_ref()).map_err(|e| JsError::new(&e))?;
        Ok(Self {
            host,
            setup,
            content,
            rules: Rules::new(),
            effects: EffectIndex::new(),
            city,
            ui,
            map_demo: false,
            #[cfg(feature = "persist")]
            missing_mods: Vec::new(),
            #[cfg(feature = "persist")]
            snapshot: None,
            #[cfg(feature = "persist")]
            prior_hashes: None,
        })
    }

    /// Loads save bytes, replaying the whole log and checking every hash. The old handle is not
    /// touched; the caller replaces it with the returned one.
    pub fn load(bytes: &[u8]) -> Result<GameHandle, JsError> {
        let (header, body) =
            mysteries_persist::open(bytes).map_err(|e| JsError::new(&format!("{e:?}")))?;
        Self::load_opened_inner(header, body, None)
    }

    /// Loads save bytes with the installed mods (T-832a, design): `installed` is a MessagePack
    /// array of `InstalledMod` records and `removals` a MessagePack array of `ModRemoval` IDs.
    /// The returned game carries the structured missing-mod warnings (never a refusal).
    #[wasm_bindgen(js_name = loadWithMods)]
    pub fn load_with_mods(
        bytes: &[u8],
        installed: &[u8],
        removals: &[u8],
    ) -> Result<GameHandle, JsError> {
        let (header, body) =
            mysteries_persist::open(bytes).map_err(|e| JsError::new(&format!("{e:?}")))?;
        Self::load_with_mods_opened(header, body, installed, removals, None)
    }

    /// [`load_with_mods`] for a Core save whose ruleset, phase rules and pipeline are rebuilt
    /// from the merged content rows (T-919). Non-Core saves ignore the rows.
    #[wasm_bindgen(js_name = loadCoreWithMods)]
    pub fn load_core_with_mods(
        bytes: &[u8],
        installed: &[u8],
        removals: &[u8],
        content: &[u8],
        content_schema: Option<u32>,
    ) -> Result<GameHandle, JsError> {
        let (header, body) =
            mysteries_persist::open(bytes).map_err(|e| JsError::new(&format!("{e:?}")))?;
        let built = if mysteries_persist::is_core(&body.setup) {
            let rows: Vec<serde_json::Value> =
                rmp_serde::from_slice(content).map_err(|e| JsError::new(&e.to_string()))?;
            Some(
                mysteries_modhost::build_content_from_rows(
                    &rows,
                    content_schema.unwrap_or(mysteries_modhost::migrate::CURRENT_SCHEMA_VERSION),
                )
                .map_err(|e| JsError::new(&format!("content: {e}")))?,
            )
        } else {
            None
        };
        Self::load_with_mods_opened(header, body, installed, removals, built)
    }

    fn load_with_mods_opened(
        header: mysteries_persist::SaveHeader,
        body: mysteries_persist::SaveBody,
        installed: &[u8],
        removals: &[u8],
        content: Option<mysteries_modhost::Content>,
    ) -> Result<GameHandle, JsError> {
        let installed: Vec<WireInstalledMod> =
            rmp_serde::from_slice(installed).map_err(|e| JsError::new(&e.to_string()))?;
        let installed: Vec<InstalledMod> = installed
            .into_iter()
            .map(|w| InstalledMod {
                id: w.id,
                data_version: w.data_version,
                steps: Vec::new(),
            })
            .collect();
        let removals: Vec<String> =
            rmp_serde::from_slice(removals).map_err(|e| JsError::new(&e.to_string()))?;
        let removals: Vec<ModRemoval> = removals
            .into_iter()
            .map(|id| ModRemoval {
                id,
                apply: |_data| Ok(()),
            })
            .collect();
        if mysteries_persist::is_core(&body.setup) && content.is_none() {
            return Err(JsError::new(
                "a Core game needs its content to load: use loadCore",
            ));
        }
        let setup = body.setup.clone();
        let snapshot = body.snapshots.last().cloned();
        let prior_hashes = (!body.snapshots.is_empty()).then(|| body.hashes.clone());
        let (host, _mod_data, missing) = mysteries_persist::load_opened_with_mods(
            header,
            body,
            &installed,
            &removals,
            content.as_ref(),
        )
        .map_err(|e| JsError::new(&format!("{e:?}")))?;
        let rules = if setup.debug {
            debug_rules()
        } else {
            Rules::new()
        };
        let map_demo = setup.map_demo;
        let (city, ui) = if map_demo {
            (Some(demo_city::content()), Some(UiContent::demo()))
        } else {
            screen_content(content.as_ref()).map_err(|e| JsError::new(&e))?
        };
        Ok(Self {
            host,
            setup,
            content,
            rules,
            effects: EffectIndex::new(),
            city,
            ui,
            map_demo,
            #[cfg(feature = "persist")]
            missing_mods: rmp_serde::to_vec_named(&missing).expect("missing mods serialise"),
            #[cfg(feature = "persist")]
            snapshot,
            #[cfg(feature = "persist")]
            prior_hashes,
        })
    }

    /// The missing-mod warnings of a `load_with_mods` (T-832a, design): MessagePack
    /// `Vec<MissingMod>` (named fields). Empty for games not loaded with mods.
    #[wasm_bindgen(js_name = missingMods)]
    pub fn missing_mods(&self) -> Vec<u8> {
        self.missing_mods.clone()
    }

    /// Loads the save of a Core game (T-803): its ruleset, phase rules and pipeline are
    /// assembled again from the content rows (MessagePack array of records, as in `StartRequest`),
    /// since wiring is not saved.
    #[wasm_bindgen(js_name = loadCore)]
    pub fn load_core(
        bytes: &[u8],
        content: &[u8],
        content_schema: Option<u32>,
    ) -> Result<GameHandle, JsError> {
        let (header, body) =
            mysteries_persist::open(bytes).map_err(|e| JsError::new(&format!("{e:?}")))?;
        let built = if mysteries_persist::is_core(&body.setup) {
            let rows: Vec<serde_json::Value> =
                rmp_serde::from_slice(content).map_err(|e| JsError::new(&e.to_string()))?;
            Some(
                mysteries_modhost::build_content_from_rows(
                    &rows,
                    content_schema.unwrap_or(mysteries_modhost::migrate::CURRENT_SCHEMA_VERSION),
                )
                .map_err(|e| JsError::new(&format!("content: {e}")))?,
            )
        } else {
            None
        };
        Self::load_opened_inner(header, body, built)
    }

    fn load_opened_inner(
        header: mysteries_persist::SaveHeader,
        body: mysteries_persist::SaveBody,
        content: Option<mysteries_modhost::Content>,
    ) -> Result<GameHandle, JsError> {
        if mysteries_persist::is_core(&body.setup) && content.is_none() {
            return Err(JsError::new(
                "a Core game needs its content to load: use loadCore",
            ));
        }
        let host = mysteries_persist::load_opened(header, &body, content.as_ref())
            .map_err(|e| JsError::new(&format!("{e:?}")))?;
        let snapshot = body.snapshots.last().cloned();
        let prior_hashes = (!body.snapshots.is_empty()).then_some(body.hashes);
        // Same rules as `new` for the same setup; rules are not saved.
        let rules = if body.setup.debug {
            debug_rules()
        } else {
            Rules::new()
        };
        // A map demo save comes back as the demo (T-181): its city content and its end of turn.
        let map_demo = body.setup.map_demo;
        #[cfg(feature = "persist")]
        let (city, ui) = if map_demo {
            (Some(demo_city::content()), Some(UiContent::demo()))
        } else {
            screen_content(content.as_ref()).map_err(|e| JsError::new(&e))?
        };
        #[cfg(not(feature = "persist"))]
        let (city, ui) = (
            map_demo.then(demo_city::content),
            map_demo.then(UiContent::demo),
        );
        Ok(Self {
            host,
            setup: body.setup,
            content,
            rules,
            effects: EffectIndex::new(),
            city,
            ui,
            map_demo,
            #[cfg(feature = "persist")]
            missing_mods: Vec::new(),
            #[cfg(feature = "persist")]
            snapshot,
            #[cfg(feature = "persist")]
            prior_hashes,
        })
    }
}

/// The city and screen content of a Core game, built from its content rows (T-840). A game
/// without content (the toy core) has none.
#[cfg(feature = "persist")]
pub fn screen_content(
    content: Option<&mysteries_modhost::Content>,
) -> Result<(Option<CityContent>, Option<UiContent>), String> {
    let Some(content) = content else {
        return Ok((None, None));
    };
    let city = mysteries_persist::setup::city_content(content)
        .map_err(|e| format!("city content: {e:?}"))?;
    let ui = UiContent::from_content(content)?;
    Ok((Some(city), Some(ui)))
}

/// The browser build reports every panic to the console (T-028b). Only the wasm build installs it.
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen(start)]
fn start() {
    #[wasm_bindgen]
    extern "C" {
        #[wasm_bindgen(js_namespace = console, js_name = error)]
        fn console_error(text: &str);
    }
    crate::panic_report::install(console_error);
}

#[cfg(test)]
mod tests {
    use super::*;
    use mysteries_core::ruleset::EnchantBonus;
    use mysteries_core::state::Enchantment;
    use mysteries_std::ids::EnchId;

    #[test]
    fn turns_for_returns_at_least_one_for_finite_builds() {
        assert_eq!(turns_for(0, 0, 5), Some(1));
        assert_eq!(turns_for(0, 0, 0), Some(1));
        assert_eq!(turns_for(40, 50, 5), Some(1));
        assert_eq!(turns_for(10, 10, 5), Some(1));
        assert_eq!(turns_for(10, 10, 0), Some(1));
        assert_eq!(turns_for(40, 35, 5), Some(1));
        assert_eq!(turns_for(40, 34, 5), Some(2));
        assert_eq!(turns_for(40, 0, 0), None);
    }

    #[test]
    fn unit_view_of_includes_unit_enchant_modifiers() {
        let mut s = GameState::new_debug(1, 10, 10);
        s.map = mysteries_map::MapState::with_seats(s.map.planes.clone(), 1).expect("one seat");
        s.ruleset_mut().max_stack = 9;
        s.ruleset_mut().vision_radius = 2;
        s.ruleset_mut()
            .move_costs
            .set(mysteries_core::units::WALKING, 0, 2);
        s.ruleset_mut().enchant_modifiers.insert(
            "core:spell/giant-strength".into(),
            vec![EnchantBonus {
                stat: "unitMelee".into(),
                amount: 1,
            }],
        );
        s.apply(&Command::SetSeat {
            seat: SeatId(0),
            controller: mysteries_core::state::SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
        s.apply(&Command::Debug {
            op: mysteries_core::debug::DebugOp::AddUnit { x: 2, y: 2 },
        })
        .unwrap();
        let unit_id = *s.units.iter().next().expect("added unit").0;
        let u = s.units.get_mut(&unit_id).unwrap();
        u.owner = Some(WizardId(1));
        u.moves_left = 4;
        u.c.insert("melee".into(), Value::Int(1));
        s.apply(&Command::UnitMove {
            units: vec![unit_id.0],
            path: vec![
                TileRef {
                    plane: 0,
                    x: 2,
                    y: 2,
                },
                TileRef {
                    plane: 0,
                    x: 3,
                    y: 2,
                },
            ],
        })
        .unwrap();
        s.enchantments.insert(
            EnchId(1),
            Enchantment {
                target: TargetRef::Unit(unit_id),
                caster: WizardId(1),
                record: "core:spell/giant-strength".into(),
                upkeep: 1,
                cost: 10,
            },
        );

        let view = unit_view_of(&s, SeatId(0), unit_id, None).expect("unit view");
        let melee = view
            .stats
            .iter()
            .find(|st| st.stat == mysteries_rules_core::combat::UNIT_MELEE.0)
            .expect("melee stat");
        assert_eq!(melee.explanation.value, 1000);
        assert!(melee
            .explanation
            .steps
            .iter()
            .any(|step| { step.label.0 == "core:combat.enchantment" && step.operand == 1000 }));
    }

    #[test]
    fn explain_unit_stat_supports_unit_gold_and_unit_level() {
        let mut s = GameState::new_debug(1, 10, 10);
        s.map = mysteries_map::MapState::with_seats(s.map.planes.clone(), 1).expect("one seat");
        s.ruleset_mut().max_stack = 9;
        s.ruleset_mut().vision_radius = 2;
        s.ruleset_mut()
            .move_costs
            .set(mysteries_core::units::WALKING, 0, 2);
        s.ruleset_mut().unit_type_key = mysteries_rules_core::setup::UNIT_TYPE.into();
        s.apply(&Command::SetSeat {
            seat: SeatId(0),
            controller: mysteries_core::state::SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
        let wid = *s.wizards.iter().next().unwrap().0;
        s.apply(&Command::Debug {
            op: mysteries_core::debug::DebugOp::AddUnit { x: 2, y: 2 },
        })
        .unwrap();
        let unit_id = *s.units.iter().next().expect("added unit").0;
        {
            let u = s.units.get_mut(&unit_id).unwrap();
            u.owner = Some(wid);
            u.moves_left = 4;
            u.c.insert(
                mysteries_rules_core::setup::UNIT_TYPE.into(),
                Value::Text("core:unit/swordsmen".into()),
            );
            u.c.insert(
                mysteries_rules_core::experience::LEVEL.into(),
                Value::Int(2),
            );
        }
        s.apply(&Command::UnitMove {
            units: vec![unit_id.0],
            path: vec![
                TileRef {
                    plane: 0,
                    x: 2,
                    y: 2,
                },
                TileRef {
                    plane: 0,
                    x: 3,
                    y: 2,
                },
            ],
        })
        .unwrap();

        let host = SessionHost::sequential(
            s,
            [(SeatId(0), ControllerKind::Local)].into_iter().collect(),
        );
        let city = mysteries_persist::demo::content();
        let mut ui = UiContent::demo();
        ui.unit_gold.insert("core:unit/swordsmen".into(), 3);
        let rules = Rules::new();
        let effects = EffectIndex::new();

        let gold_reply = explain_reply_with_ui(
            &host,
            &rules,
            &effects,
            Some(&city),
            Some(&ui),
            SeatId(0),
            &ExplainQuery {
                subject: ExplainSubject::Unit { id: unit_id.0 },
                stat: mysteries_rules_core::upkeep::UNIT_GOLD.0,
            },
        );
        let ExplainReply::Ok { explanation } = gold_reply else {
            panic!("expected Ok for UNIT_GOLD");
        };
        assert_eq!(explanation.stat, mysteries_rules::StatId(220));
        assert_eq!(explanation.value, 3000);

        let level_reply = explain_reply_with_ui(
            &host,
            &rules,
            &effects,
            Some(&city),
            Some(&ui),
            SeatId(0),
            &ExplainQuery {
                subject: ExplainSubject::Unit { id: unit_id.0 },
                stat: mysteries_rules_core::experience::UNIT_LEVEL.0,
            },
        );
        let ExplainReply::Ok { explanation } = level_reply else {
            panic!("expected Ok for UNIT_LEVEL");
        };
        assert_eq!(explanation.stat, mysteries_rules::StatId(240));
        assert_eq!(explanation.value, 2000);
    }
}
