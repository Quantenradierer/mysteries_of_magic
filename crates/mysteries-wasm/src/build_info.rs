//! What the city screen's build list says about each item (UX-08): a unit's card, or what a building
//! does, costs each turn and lets the city build. Asked for when a city is open, not for every
//! city on every turn.

use std::collections::BTreeSet;

use mysteries_core::cities::{
    barrier_of, build_list, build_list_with, buildings_of, open_queue, owner_of, Barrier,
};
use mysteries_core::state::BUILD;
use mysteries_core::GameState;
use mysteries_rules_core::phase::{city_unit, item_costs, CityContent};
use mysteries_std::ids::{CityId, SeatId};
use mysteries_std::value::Value;
use serde::Serialize;

use crate::game::{panel_number, turns_for, wizard_of_seat};
use crate::ui_views::UiContent;
use crate::unit_card::{Samples, UnitCard};

/// One thing a building does: what (`gold_pct`, `growth`, `unrest`, ...) and how much.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "CityBuildInfo.d.ts")
)]
pub struct BuildEffect {
    pub kind: String,
    pub amount: i32,
}

/// Why an item can never be built in a city.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "CityBuildInfo.d.ts")
)]
pub enum BuildBar {
    /// The city's race does not build it.
    Race,
    /// None of these terrain codes is near the city.
    Land(Vec<u8>),
}

/// One building of the game, or one unit or project the city's race knows, with the reasons to
/// build it and what stands in the way.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "CityBuildInfo.d.ts")
)]
pub struct CityBuildInfo {
    pub id: String,
    pub cost: i32,
    /// Turns to finish it from what is stored; `None` without production or for a project.
    pub turns: Option<i32>,
    /// A project that never ends (Housing, Trade Goods).
    pub ongoing: bool,
    /// The city may start it now.
    pub now: bool,
    /// The city may put it behind its build and its queue.
    pub queue: bool,
    /// The city has it already.
    pub built: bool,
    /// The buildings it needs.
    pub needs: Vec<String>,
    /// Why the city can never build it; `None` if it can once what it needs stands.
    pub barred: Option<BuildBar>,
    /// The numbers of a unit, as this city would build it.
    pub unit: Option<UnitCard>,
    /// Citizens the city loses to a unit (Settlers).
    pub citizens: i32,
    /// Gold a building costs each turn.
    pub upkeep: i32,
    pub effects: Vec<BuildEffect>,
    /// What the city could build at once with this building, and could not without it.
    pub unlocks: Vec<String>,
    /// What needs this building but something else too.
    pub leads_to: Vec<String>,
}

/// The effects of a building, from its record.
fn effects_of(s: &GameState, id: &str, c: &CityContent) -> Vec<BuildEffect> {
    let mut out = Vec::new();
    let mut add = |kind: &str, amount: i64| {
        if amount != 0 {
            out.push(BuildEffect {
                kind: kind.into(),
                amount: panel_number(amount),
            });
        }
    };
    if let Some(b) = c.buildings.get(id) {
        if b.trade_goods {
            add("trade_goods", c.trade_goods_pct);
        }
        if b.housing {
            add("housing", 1);
        }
        add("food", b.food);
        if let Some(&tenths) = b.terrain_food_tenths.values().max() {
            add("water_food", tenths);
        }
        add("max_pop", b.max_size);
        // In the unit of the city's own growth number: the record holds it in whole growth steps.
        add("growth", b.growth * c.city.growth_scale);
        add("production_pct", b.production_pct);
        add("gold_pct", b.gold_pct);
        add("minerals_pct", b.special_pct);
        add("unrest", -b.rebel_relief);
        add("power", b.power);
        add("research", b.research);
        add("weapons", i64::from(b.weapon_grade));
    }
    add("start_level", i64::from(c.start_level(id)));
    if let Some(city) = s.battle_rules().city().filter(|city| city.walls == id) {
        add("walls", i64::from(city.wall_defence));
    }
    out
}

/// What each building does, and each unit and project the city's race and land allow; `None` for a
/// city the seat does not own.
pub fn city_builds(
    s: &GameState,
    seat: SeatId,
    city: CityId,
    ui: &UiContent,
    content: &CityContent,
) -> Option<Vec<CityBuildInfo>> {
    let owner = owner_of(s, city.0).filter(|w| wizard_of_seat(s, seat) == Some(*w))?;
    let builds = &s.ruleset().builds;
    let ends = |id: &String| builds.get(id).is_some_and(|b| !b.special);
    let row = s.cities.get(&city)?;
    let current = match row.c.get(BUILD) {
        Some(Value::Text(id)) => Some(id.clone()).filter(ends),
        _ => None,
    };
    let queue = open_queue(s, city.0);
    let closed = queue.last().is_some_and(|last| !ends(last));
    let planned: Vec<String> = current
        .iter()
        .chain(&queue)
        .filter(|id| builds.get(*id).is_some_and(|b| !b.unit && !b.special))
        .cloned()
        .collect();
    let now: BTreeSet<String> = build_list(s, city.0).into_iter().collect();
    let later: BTreeSet<String> = build_list_with(s, city.0, &planned).into_iter().collect();
    let have = buildings_of(s, city.0);
    let built: BTreeSet<String> = have.iter().cloned().collect();
    let ids: Vec<String> = builds
        .iter()
        .filter(|(id, spec)| !(spec.unit || spec.special) || barrier_of(s, city.0, id).is_none())
        .map(|(id, _)| id.clone())
        .collect();
    let costs = item_costs(s, city, &ids, content);
    let numbers = mysteries_rules_core::city_view::city_numbers(s, city, content);
    let (stock, production) = numbers.map_or((0, 0), |n| (n.reserve, n.production));
    let mut samples = Samples::new(s, Some(ui));
    let rows = ids
        .into_iter()
        .zip(costs)
        .map(|(id, cost)| {
            let spec = builds.get(&id);
            let unit = spec.is_some_and(|b| b.unit);
            let ongoing = spec.is_some_and(|b| b.special);
            let (unlocks, leads_to) = if unit || ongoing {
                (Vec::new(), Vec::new())
            } else {
                opens(s, city.0, &id, &have, &now)
            };
            CityBuildInfo {
                cost: panel_number(cost),
                turns: if ongoing {
                    None
                } else {
                    turns_for(cost, stock, production)
                },
                ongoing,
                now: now.contains(&id),
                queue: later.contains(&id) && !closed,
                built: built.contains(&id),
                needs: spec.map_or_else(Vec::new, |b| b.requires.clone()),
                barred: barrier_of(s, city.0, &id).map(|bar| match bar {
                    Barrier::Race => BuildBar::Race,
                    Barrier::Land(codes) => BuildBar::Land(codes.iter().copied().collect()),
                }),
                unit: unit
                    .then(|| {
                        samples.card(Some(owner), city_unit(s, city, Some(owner), &id, content))
                    })
                    .flatten(),
                citizens: spec.map_or(0, |b| panel_number(b.population_cost)),
                upkeep: ui.building_gold.get(&id).copied().map_or(0, panel_number),
                effects: effects_of(s, &id, content),
                unlocks,
                leads_to,
                id,
            }
        })
        .collect();
    Some(rows)
}

/// What the building `id` opens in a city: the items it makes buildable at once, and those that
/// need it and something else.
fn opens(
    s: &GameState,
    city: u32,
    id: &String,
    have: &[String],
    now: &BTreeSet<String>,
) -> (Vec<String>, Vec<String>) {
    let builds = &s.ruleset().builds;
    let needs = |item: &String| builds.get(item).is_some_and(|b| b.requires.contains(id));
    if have.contains(id) {
        // A building in place: everything in the list that stands on it.
        return (
            now.iter().filter(|i| needs(i)).cloned().collect(),
            Vec::new(),
        );
    }
    let with = build_list_with(s, city, std::slice::from_ref(id));
    let unlocks: Vec<String> = with.into_iter().filter(|i| needs(i)).collect();
    let leads_to = builds
        .iter()
        .filter(|(item, _)| needs(item) && !unlocks.contains(item))
        .filter(|(item, spec)| {
            // With every requirement met, race and land still have to allow it.
            build_list_with(s, city, &spec.requires).contains(item)
        })
        .map(|(item, _)| item.clone())
        .collect();
    (unlocks, leads_to)
}
