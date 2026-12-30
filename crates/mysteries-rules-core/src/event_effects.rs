//! Event effects on the victim's gold (EVT-05; T-103, AT-EVT-05). An `event` record lists its
//! effects as JSON; [`parse`] reads each into an [`EventEffect`], and [`apply`] runs them on the
//! victim in order. Every draw is on the `events` stream, so the result is the same on native and
//! WASM.
//!
//! Effect ops (test content uses the same shapes):
//! - `{"op":"gold","amount":N}`: a fixed change, clamped at zero.
//! - `{"op":"goldLossPct","minPct":a,"maxPct":b,"roundTo":r,"minGold":g}`: takes a percentage drawn
//!   from `a..=b` of the victim's gold, rounded to the nearest `r` (Piracy: 30 to 50 percent, to
//!   10 gold). Does nothing when the victim has less than `g` gold (Piracy: 100).
//! - `{"op":"goldGift","min":a,"max":b}`: gives a sum drawn from `a..=b` (Donation: 105 to 600).
//! - `{"op":"populationLoss","amount":n,"chanceBase":b,"chancePerPopPct":p,"floor":f}`: each turn
//!   (T-103a, EVT-06) every victim city above `f` loses `n` population with chance
//!   `(population - b) * p` percent (Plague: base 1, 10 percent, floor 2: 90 percent at 10).
//! - `{"op":"realmPower","realm":id,"pct":p,"turns":n}`: a realm-power change of `p` percent that
//!   lasts `n` turns, then ends (Conjunctions, moons).
//!   `"on":"nodes"` (T-821a) makes it a node-power term instead (Conjunctions): the realm is a node
//!   colour, and the term is read from the node's stored power. The default is the religious
//!   buildings' power of a wizard with books of the realm (the moons).
//! - `{"op":"zeroPower"}`: no wizard has magic power from any source while the condition runs
//!   (Mana Short, T-821a).
//! - `{"op":"growthBoost","pct":p}`: a random victim city's growth is multiplied by `p` percent
//!   while the condition runs (Population Boom, T-821a).
//! - `{"op":"cityStrike","unitHits":h,"buildingPct":b,"populationPct":p,"corruptRadius":r}` with
//!   optional `"unitKillPct"` (0) and `"corruptPct"` (100), see `overland_spells::Strike`: a
//!   random victim city (racial unrest 1 or less) takes the city strike of the overland spells
//!   (Earthquake and Great Meteor, the figures of the Earthquake and Call the Void records,
//!   T-821a).
//! - `{"op":"marriage"}`: a random neutral city joins the victim, with its units (Diplomatic
//!   Marriage, T-821a).
//! - `{"op":"rebellion"}`: a random victim city turns neutral and its summoned units leave
//!   (T-103a1, CTY-09).
//! - `{"op":"removeGlobals"}`: removes every global enchantment; it fires only if one exists
//!   (T-103a2, EVT-07; see [`check`]).
//!
//! - `{"op":"depleteMineral","specials":[ids]}`: one of those mineral specials in a catchment of
//!   the victim's cities disappears for good (Depletion, EVT-07).
//! - `{"op":"newMinerals","specials":[ids],"terrains":[ids]}`: a random one of those specials
//!   appears on a special-free square of those terrains in a victim city's catchment (New Minerals).
//! - `{"op":"gift"}`: the victim gets a random prefab item its books allow (The Gift, EVT-07).
//!
//! Under the core option `core.events-core` Depletion and New Minerals never fire and The Gift
//! reaches only a victim with the human rule profile.
//!
//! A condition's `endTrigger` `{"op":"chance","per":"turn","afterTurns":4,"pct":5}` (optional
//! `"pctPerTurn"` and `"perTurnFrom"`, see [`EndChance`]) is read by
//! [`parse_end`] and rolled by [`ends`] (EVT-06).

use alloc::format;
use alloc::string::{String, ToString};
use alloc::vec::Vec;
use serde_json::Value;

use mysteries_core::state::{CityWriter, MetaWriter, TargetRef, Unit, WizardWriter, OWNER};
use mysteries_core::{GameState, Reject, Tx};
use mysteries_std::ids::{CityId, UnitId, WizardId};
use mysteries_std::value::Value as StateValue;

use crate::combat::SUMMONED;
use crate::setup::POPULATION;

/// Accumulator prefix: the turn a realm-power condition ends on (exclusive).
pub const REALM_UNTIL: &str = "core:events/realm-until/";
/// Accumulator prefix: the percentage a realm-power condition applies.
pub const REALM_PCT: &str = "core:events/realm-pct/";
/// The accumulator key that is 1 while Mana Short runs (T-821a).
pub const ZERO_POWER: &str = "core:events/zero-power";
/// Accumulator prefix: `core:events/boom/<city id>` holds the growth percentage of a city under
/// Population Boom (T-821a).
pub const BOOM: &str = "core:events/boom/";

/// The key a realm-power term is stored under: the realm, or `node:<realm>` for a node term.
pub fn power_key(realm: &str, nodes: bool) -> String {
    if nodes {
        format!("node:{realm}")
    } else {
        String::from(realm)
    }
}

/// Whether Mana Short is running (T-821a).
pub fn zero_power(state: &GameState) -> bool {
    state.meta().accumulators.contains_key(ZERO_POWER)
}

/// The growth percentage of `city` under Population Boom, 100 when it has none (T-821a).
pub fn boom_pct(state: &GameState, city: CityId) -> i64 {
    state
        .meta()
        .accumulators
        .get(&format!("{BOOM}{}", city.0))
        .copied()
        .unwrap_or(100)
}

/// The accumulator keys a condition's effects set, which its end clears (T-821a).
pub fn condition_keys(state: &GameState, effects: &[EventEffect]) -> Vec<String> {
    let mut keys = Vec::new();
    for effect in effects {
        match effect {
            EventEffect::RealmPower { realm, nodes, .. } => {
                let key = power_key(realm, *nodes);
                keys.push(format!("{REALM_UNTIL}{key}"));
                keys.push(format!("{REALM_PCT}{key}"));
            }
            EventEffect::ZeroPower => keys.push(String::from(ZERO_POWER)),
            EventEffect::GrowthBoost { .. } => keys.extend(
                state
                    .meta()
                    .accumulators
                    .keys()
                    .filter(|k| k.starts_with(BOOM))
                    .cloned(),
            ),
            _ => {}
        }
    }
    keys
}

use crate::events::EVENT_STREAM;

/// One effect of an event on its victim (EVT-05).
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum EventEffect {
    /// A fixed gold change, clamped at zero.
    Gold { amount: i64 },
    /// A percentage of the victim's gold, rounded to `round_to`, once the victim holds `min_gold`.
    GoldLossPct {
        min_pct: u32,
        max_pct: u32,
        round_to: i64,
        min_gold: i64,
    },
    /// A gold sum drawn from `min..=max`.
    GoldGift { min: i64, max: i64 },
    /// Per-turn population loss on each victim city (EVT-06).
    PopulationLoss {
        amount: i64,
        chance_base: i64,
        chance_per_pop_pct: i64,
        floor: i64,
    },
    /// A realm-power change of `pct` percent for `turns` turns, on the religious buildings' power
    /// or, with `nodes`, on the power of the realm's nodes.
    RealmPower {
        realm: String,
        pct: i64,
        turns: u32,
        nodes: bool,
    },
    /// No magic power from any source (Mana Short, T-821a).
    ZeroPower,
    /// One victim city's growth is multiplied by `pct` percent (Population Boom, T-821a).
    GrowthBoost { pct: i64 },
    /// A city strike on a random victim city (Earthquake, Great Meteor, T-821a).
    CityStrike(crate::overland_spells::Strike),
    /// A random neutral city joins the victim (Diplomatic Marriage, T-821a).
    Marriage,
    /// One victim city turns neutral and its summoned units leave (CTY-09).
    Rebellion,
    /// Every global enchantment is removed; needs one to exist (EVT-07).
    RemoveGlobals,
    /// One mineral special near the victim's cities disappears (Depletion, EVT-07). `codes` are
    /// the map codes of `specials`, filled by [`EventEffect::resolve`].
    DepleteMineral {
        specials: Vec<String>,
        codes: Vec<u32>,
    },
    /// A mineral special appears near the victim's cities (New Minerals, EVT-07). The codes are
    /// the map codes of the ID lists, filled by [`EventEffect::resolve`].
    NewMinerals {
        specials: Vec<String>,
        terrains: Vec<String>,
        special_codes: Vec<u32>,
        terrain_codes: Vec<u32>,
    },
    /// The victim gets a random prefab item its books allow (The Gift, EVT-07).
    Gift,
}

impl EventEffect {
    /// Fills the map codes of the special and terrain IDs an effect names. An ID the lookups do
    /// not know is an error naming it, so bad content is refused.
    pub fn resolve(
        &mut self,
        special: &dyn Fn(&str) -> Option<u32>,
        terrain: &dyn Fn(&str) -> Option<u32>,
    ) -> Result<(), String> {
        fn codes(ids: &[String], lookup: &dyn Fn(&str) -> Option<u32>) -> Result<Vec<u32>, String> {
            ids.iter()
                .map(|id| lookup(id).ok_or_else(|| format!("unknown record {id}")))
                .collect()
        }
        match self {
            EventEffect::DepleteMineral {
                specials,
                codes: out,
            } => {
                *out = codes(specials, special)?;
            }
            EventEffect::NewMinerals {
                specials,
                terrains,
                special_codes,
                terrain_codes,
            } => {
                *special_codes = codes(specials, special)?;
                *terrain_codes = codes(terrains, terrain)?;
            }
            _ => {}
        }
        Ok(())
    }
}

/// How a condition ends (EVT-06): after `after_turns` turns active, with `pct` percent per turn
/// plus `pct_per_turn` for each turn active beyond `per_turn_from` (the moons, conjunctions and
/// Mana Short: 5 per turn from 3, standard `Random(20) <= duration - 2`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct EndChance {
    pub after_turns: u32,
    pub pct: u32,
    pub pct_per_turn: u32,
    pub per_turn_from: u32,
}

/// Reads a condition's `endTrigger`. Absent members take the EVT-06 values (after 4 turns, 5%).
pub fn parse_end(value: &Value) -> Result<EndChance, String> {
    if value.get("op").and_then(Value::as_str) != Some("chance") {
        return Err(String::from("endTrigger: only the chance op is known"));
    }
    let num = |key: &str, default: u32| -> Result<u32, String> {
        value.get(key).map_or(Ok(default), |v| {
            v.as_u64()
                .and_then(|n| u32::try_from(n).ok())
                .ok_or_else(|| format!("endTrigger: {key} is not a count"))
        })
    };
    let pct = num("pct", 5)?;
    if pct > 100 {
        return Err(String::from("endTrigger: pct above 100"));
    }
    Ok(EndChance {
        after_turns: num("afterTurns", 4)?,
        pct,
        pct_per_turn: num("pctPerTurn", 0)?,
        per_turn_from: num("perTurnFrom", 0)?,
    })
}

/// Whether a condition active for `turns_active` turns ends this turn (EVT-06): never up to its
/// `after_turns`-th turn, then one 1d100 roll on the events stream against its chance.
pub fn ends(tx: &mut Tx, end: EndChance, turns_active: u32) -> bool {
    if turns_active <= end.after_turns {
        return false;
    }
    let pct = end.pct.saturating_add(
        end.pct_per_turn
            .saturating_mul(turns_active.saturating_sub(end.per_turn_from)),
    );
    tx.draw_die(EVENT_STREAM, 0, 100) <= pct.min(100)
}

/// The percentage chance one city of `population` loses population (EVT-06).
pub fn loss_chance_pct(population: i64, base: i64, per_pop_pct: i64) -> i64 {
    population
        .saturating_sub(base)
        .saturating_mul(per_pop_pct)
        .clamp(0, 100)
}

/// Refuses an event whose effects cannot fire now (EVT-07): remove-all-globals with no global
/// enchantment. Writes nothing.
pub fn check(state: &GameState, effects: &[EventEffect]) -> Result<(), Reject> {
    if effects.contains(&EventEffect::RemoveGlobals) && global_enchantments(state).is_empty() {
        return Err(Reject::Unsupported);
    }
    Ok(())
}

/// As [`check`], for the victim an event has picked: Depletion and New Minerals are refused when
/// no valid square lies near the victim's cities. Writes nothing.
pub fn check_victim(
    state: &GameState,
    victim: Option<WizardId>,
    effects: &[EventEffect],
) -> Result<(), Reject> {
    check(state, effects)?;
    for effect in effects {
        let squares = match effect {
            EventEffect::DepleteMineral { codes, .. } => {
                victim.map_or_else(Vec::new, |w| mineral_squares(state, w, codes))
            }
            EventEffect::NewMinerals {
                special_codes,
                terrain_codes,
                ..
            } => victim
                .map_or_else(Vec::new, |w| free_squares(state, w, terrain_codes))
                .into_iter()
                .filter(|_| !special_codes.is_empty())
                .collect(),
            _ => continue,
        };
        if squares.is_empty() {
            return Err(Reject::Unsupported);
        }
    }
    Ok(())
}

/// The squares of the standard 21-square catchment (CTY-03): the 5 by 5 block without its corners.
fn catchment_offsets() -> impl Iterator<Item = (i32, i32)> {
    (-2..=2i32)
        .flat_map(|dy| (-2..=2i32).map(move |dx| (dx, dy)))
        .filter(|(dx, dy)| dx.abs() + dy.abs() < 4)
}

/// The distinct squares within the catchments of `wizard`'s cities, in map order.
fn near_squares(state: &GameState, wizard: WizardId) -> Vec<mysteries_map::TileRef> {
    let mut seen = alloc::collections::BTreeSet::new();
    for city in cities_of(state, wizard) {
        let Some(row) = state.cities.get(&city) else {
            continue;
        };
        let centre = mysteries_map::TileRef {
            plane: crate::world_mapgen::plane_of(&row.c),
            x: row.x,
            y: row.y,
        };
        for (dx, dy) in catchment_offsets() {
            if let Some(tile) = state.map.step(centre, dx, dy) {
                seen.insert((tile.plane, tile.y, tile.x));
            }
        }
    }
    seen.into_iter()
        .map(|(plane, y, x)| mysteries_map::TileRef { plane, x, y })
        .collect()
}

fn layer_at(
    state: &GameState,
    tile: mysteries_map::TileRef,
    layer: mysteries_map::LayerKey,
) -> u32 {
    state
        .map
        .index(tile)
        .ok()
        .and_then(|i| state.map.get(layer, i))
        .unwrap_or(0)
}

/// The squares near `wizard`'s cities holding one of the special `codes`.
fn mineral_squares(
    state: &GameState,
    wizard: WizardId,
    codes: &[u32],
) -> Vec<mysteries_map::TileRef> {
    near_squares(state, wizard)
        .into_iter()
        .filter(|t| codes.contains(&layer_at(state, *t, mysteries_map::LayerKey::Special)))
        .collect()
}

/// The special-free squares of the terrain `codes` near `wizard`'s cities.
fn free_squares(state: &GameState, wizard: WizardId, codes: &[u32]) -> Vec<mysteries_map::TileRef> {
    near_squares(state, wizard)
        .into_iter()
        .filter(|t| {
            layer_at(state, *t, mysteries_map::LayerKey::Special) == 0
                && codes.contains(&layer_at(state, *t, mysteries_map::LayerKey::Terrain))
        })
        .collect()
}

/// A random index below `len` on the events stream (no draw for one candidate).
fn draw_index(tx: &mut Tx, len: usize) -> usize {
    let sides = u32::try_from(len).unwrap_or(u32::MAX);
    if sides <= 1 {
        return 0;
    }
    tx.draw_die(EVENT_STREAM, 0, sides) as usize - 1
}

/// The Gift (EVT-07): a random prefab item the victim's books allow. Under `core.events-core` an
/// AI victim's item is created but given to no one.
fn gift(tx: &mut Tx, wizard: WizardId) {
    let Ok(picks) = crate::encounter_sites::allowed_prefabs(tx.state(), wizard) else {
        return;
    };
    if picks.is_empty() {
        return;
    }
    let pick = picks[draw_index(tx, picks.len())].clone();
    // A full vault with no open decision slot loses the item, as a lair reward does.
    let _ = mysteries_core::items::grant(
        tx,
        wizard,
        mysteries_core::items::NewItem {
            record: pick.record,
            powers: pick.powers,
            value: pick.value,
            paid: pick.value,
            name: pick.name,
            spell: pick.spell,
            charges: pick.charges,
            pregenerated: true,
            bonuses: pick.bonuses,
            ..Default::default()
        },
    );
}

fn global_enchantments(state: &GameState) -> Vec<mysteries_std::ids::EnchId> {
    state
        .enchantments
        .iter()
        .filter(|(_, e)| e.target == TargetRef::World)
        .map(|(id, _)| *id)
        .collect()
}

/// The realm-power percentage in force for `realm` on `turn` (0 once it has ended).
pub fn realm_power_pct(state: &GameState, realm: &str, turn: u32) -> i64 {
    let acc = &state.meta().accumulators;
    let until = acc.get(&format!("{REALM_UNTIL}{realm}")).copied();
    match until {
        Some(u) if i64::from(turn) < u => acc
            .get(&format!("{REALM_PCT}{realm}"))
            .copied()
            .unwrap_or(0),
        _ => 0,
    }
}

/// Clears realm-power conditions whose time is up on `turn`. Writes nothing when none is.
pub fn expire(tx: &mut Tx, turn: u32) {
    let mut acc = tx.state().meta().accumulators.clone();
    let done: Vec<String> = acc
        .iter()
        .filter(|(k, v)| k.starts_with(REALM_UNTIL) && **v <= i64::from(turn))
        .map(|(k, _)| k[REALM_UNTIL.len()..].into())
        .collect();
    if done.is_empty() {
        return;
    }
    for realm in done {
        acc.remove(&format!("{REALM_UNTIL}{realm}"));
        acc.remove(&format!("{REALM_PCT}{realm}"));
    }
    MetaWriter::new(tx, ()).set_accumulators(acc);
}

fn owner_is(owner: Option<&StateValue>, wizard: WizardId) -> bool {
    matches!(owner, Some(StateValue::Int(n)) if u32::try_from(*n).ok() == Some(wizard.0))
}

/// The cities `wizard` owns, ascending ID.
fn cities_of(state: &GameState, wizard: WizardId) -> Vec<CityId> {
    state
        .cities
        .iter()
        .filter(|(_, c)| owner_is(c.c.get(OWNER), wizard))
        .map(|(id, _)| *id)
        .collect()
}

/// One turn of population loss on each of the victim's cities (EVT-06).
fn population_loss(tx: &mut Tx, wizard: WizardId, amount: i64, base: i64, per: i64, floor: i64) {
    for city in cities_of(tx.state(), wizard) {
        let pop = match tx
            .state()
            .cities
            .get(&city)
            .and_then(|c| c.c.get(POPULATION))
        {
            Some(StateValue::Int(p)) => *p,
            _ => continue,
        };
        if pop <= floor {
            continue;
        }
        let chance = loss_chance_pct(pop, base, per);
        if i64::from(tx.draw_die(EVENT_STREAM, 0, 100)) <= chance {
            let next = pop.saturating_sub(amount).max(floor);
            CityWriter::new(tx, city)
                .set_component(String::from(POPULATION), StateValue::Int(next));
        }
    }
}

/// The cities a Rebellion may take (EVT-05, standard `core rule` and `core rule`): not
/// the wizard's fortress city, with no hero, with no more summoned than normal units, and, when
/// `racial` is given, with a racial unrest of 1 or less against the fortress city's race
/// (`racialUnrest/<capital race>/<city race>`; an absent entry is no unrest). Ascending ID.
pub fn rebellion_candidates(
    state: &GameState,
    wizard: WizardId,
    racial: &alloc::collections::BTreeMap<String, i64>,
) -> Vec<CityId> {
    let race_of = |c: &mysteries_core::state::City| match c.c.get(crate::world_mapgen::RACE_KEY) {
        Some(StateValue::Text(r)) => r.rsplit('/').next().unwrap_or("").to_string(),
        _ => String::new(),
    };
    let capital = cities_of(state, wizard)
        .into_iter()
        .filter_map(|id| state.cities.get(&id))
        .find(|c| mysteries_core::cities::is_fortress(c, crate::setup::FORTRESS))
        .map(race_of)
        .unwrap_or_default();
    cities_of(state, wizard)
        .into_iter()
        .filter(|id| {
            let Some(city) = state.cities.get(id) else {
                return false;
            };
            if mysteries_core::cities::is_fortress(city, crate::setup::FORTRESS) {
                return false;
            }
            let here = |u: &&Unit| u.x == city.x && u.y == city.y && u.owner == Some(wizard);
            let (mut normal, mut summoned) = (0, 0);
            for (_, u) in state.units.iter().filter(|(_, u)| here(u)) {
                if u.c.contains_key(crate::combat::HERO) {
                    return false;
                }
                if u.c.contains_key(SUMMONED) {
                    summoned += 1;
                } else {
                    normal += 1;
                }
            }
            if summoned > normal {
                return false;
            }
            let key = format!("racialUnrest/{capital}/{}", race_of(city));
            racial.get(&key).is_none_or(|n| *n <= 1)
        })
        .collect()
}

/// A random eligible city of the victim turns neutral; its summoned units leave (CTY-09).
fn rebellion(
    tx: &mut Tx,
    wizard: WizardId,
    racial: &alloc::collections::BTreeMap<String, i64>,
) -> Option<Place> {
    let cities = rebellion_candidates(tx.state(), wizard, racial);
    let sides = u32::try_from(cities.len()).ok()?;
    if sides == 0 {
        return None;
    }
    let pick = if sides == 1 {
        0
    } else {
        tx.draw_die(EVENT_STREAM, 0, sides) as usize - 1
    };
    let city = cities[pick];
    let (x, y) = tx.state().cities.get(&city).map(|c| (c.x, c.y))?;
    CityWriter::new(tx, city).remove_component(OWNER);
    let leaving: Vec<UnitId> = tx
        .state()
        .units
        .iter()
        .filter(|(_, u): &(_, &Unit)| {
            u.x == x && u.y == y && u.owner == Some(wizard) && u.c.contains_key(SUMMONED)
        })
        .map(|(id, _)| *id)
        .collect();
    for id in leaving {
        mysteries_core::transport::lose(tx, id);
    }
    place_of(tx.state(), city)
}

/// Where an event struck its victim: a city, or a bare square (UX-11).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Place {
    pub city: Option<CityId>,
    pub tile: mysteries_map::TileRef,
}

/// The place of a city that still stands.
fn place_of(state: &GameState, city: CityId) -> Option<Place> {
    mysteries_core::cities::city_tile(state, city.0).map(|tile| Place {
        city: Some(city),
        tile,
    })
}

/// Runs the effects that need no victim (remove-all-globals, EVT-07). Call [`check`] first.
pub fn apply_world(tx: &mut Tx, effects: &[EventEffect]) {
    if effects.contains(&EventEffect::RemoveGlobals) {
        for id in global_enchantments(tx.state()) {
            mysteries_core::enchant::remove(tx, id, false);
        }
    }
    // The conditions that touch every wizard (the moons, Conjunctions, Mana Short, T-821a).
    for effect in effects {
        if matches!(
            effect,
            EventEffect::RealmPower { .. } | EventEffect::ZeroPower
        ) {
            start_condition(tx, effect);
        }
    }
}

/// Starts a realm-power or Mana Short condition in the accumulators.
fn start_condition(tx: &mut Tx, effect: &EventEffect) {
    let turn = i64::from(tx.state().meta().turn);
    let mut acc = tx.state().meta().accumulators.clone();
    match effect {
        EventEffect::RealmPower {
            realm,
            pct,
            turns,
            nodes,
        } => {
            let key = power_key(realm, *nodes);
            acc.insert(format!("{REALM_UNTIL}{key}"), turn + i64::from(*turns));
            acc.insert(format!("{REALM_PCT}{key}"), *pct);
        }
        EventEffect::ZeroPower => {
            acc.insert(String::from(ZERO_POWER), 1);
        }
        _ => return,
    }
    MetaWriter::new(tx, ()).set_accumulators(acc);
}

/// The terrain codes of water squares, as the cost table tells them: closed to walking, open to
/// sailing.
fn water_codes(state: &GameState) -> Vec<u8> {
    let costs = &state.ruleset().move_costs;
    (0..=u8::MAX)
        .filter(|c| mysteries_core::transport::is_water_terrain(costs, *c))
        .collect()
}

/// The cities a city strike may hit (EVT-05): the victim's cities with a racial unrest of 1 or
/// less against its fortress city's race. Ascending ID.
pub fn strike_candidates(
    state: &GameState,
    wizard: WizardId,
    racial: &alloc::collections::BTreeMap<String, i64>,
) -> Vec<CityId> {
    let race_of = |c: &mysteries_core::state::City| match c.c.get(crate::world_mapgen::RACE_KEY) {
        Some(StateValue::Text(r)) => r.rsplit('/').next().unwrap_or("").to_string(),
        _ => String::new(),
    };
    let capital = cities_of(state, wizard)
        .into_iter()
        .filter_map(|id| state.cities.get(&id))
        .find(|c| mysteries_core::cities::is_fortress(c, crate::setup::FORTRESS))
        .map(race_of)
        .unwrap_or_default();
    cities_of(state, wizard)
        .into_iter()
        .filter(|id| {
            state.cities.get(id).is_some_and(|city| {
                let key = format!("racialUnrest/{capital}/{}", race_of(city));
                racial.get(&key).is_none_or(|n| *n <= 1)
            })
        })
        .collect()
}

/// The neutral cities a Diplomatic Marriage may give: no owner and a population (an outpost has
/// none). Ascending ID.
pub fn marriage_candidates(state: &GameState) -> Vec<CityId> {
    state
        .cities
        .iter()
        .filter(|(_, c)| !c.c.contains_key(OWNER) && c.c.contains_key(POPULATION))
        .map(|(id, _)| *id)
        .collect()
}

/// Diplomatic Marriage (EVT-05, T-821a): a random neutral city, and the neutral units standing in
/// it, join `wizard`. Nothing happens without a neutral city.
fn marriage(tx: &mut Tx, wizard: WizardId) -> Option<Place> {
    let cities = marriage_candidates(tx.state());
    if cities.is_empty() {
        return None;
    }
    let city = cities[draw_index(tx, cities.len())];
    let (x, y) = tx.state().cities.get(&city).map(|c| (c.x, c.y))?;
    CityWriter::new(tx, city)
        .set_component(String::from(OWNER), StateValue::Int(i64::from(wizard.0)));
    let garrison: Vec<UnitId> = tx
        .state()
        .units
        .iter()
        .filter(|(_, u): &(_, &Unit)| u.x == x && u.y == y && u.owner.is_none())
        .map(|(id, _)| *id)
        .collect();
    for id in garrison {
        mysteries_core::state::UnitWriter::new(tx, id).set_owner(Some(wizard));
    }
    let _ = mysteries_core::units::stamp_wizard(tx, wizard);
    place_of(tx.state(), city)
}

/// A non-empty list of record IDs under `key`.
fn id_list(value: &Value, key: &str) -> Result<Vec<String>, String> {
    let list: Vec<String> = value
        .get(key)
        .and_then(Value::as_array)
        .map(|a| {
            a.iter()
                .filter_map(Value::as_str)
                .map(String::from)
                .collect()
        })
        .unwrap_or_default();
    if list.is_empty() {
        return Err(format!("{key} is missing or empty"));
    }
    Ok(list)
}

/// Reads one effect from its record JSON. An unknown op or a missing or invalid number is an
/// error naming it, so bad content is refused rather than silently ignored.
pub fn parse(value: &Value) -> Result<EventEffect, String> {
    let op = value
        .get("op")
        .and_then(Value::as_str)
        .ok_or_else(|| String::from("effect has no op"))?;
    let int = |key: &str| -> Result<i64, String> {
        value
            .get(key)
            .and_then(Value::as_i64)
            .ok_or_else(|| format!("{op}: {key} is missing or not an integer"))
    };
    match op {
        "gold" => Ok(EventEffect::Gold {
            amount: int("amount")?,
        }),
        "goldLossPct" => {
            let min_pct =
                u32::try_from(int("minPct")?).map_err(|_| format!("{op}: minPct out of range"))?;
            let max_pct =
                u32::try_from(int("maxPct")?).map_err(|_| format!("{op}: maxPct out of range"))?;
            let round_to = value.get("roundTo").map_or(Ok(1), |_| int("roundTo"))?;
            let min_gold = value.get("minGold").map_or(Ok(0), |_| int("minGold"))?;
            if min_pct > max_pct || max_pct > 100 {
                return Err(format!(
                    "{op}: percentages must satisfy minPct <= maxPct <= 100"
                ));
            }
            if round_to < 1 {
                return Err(format!("{op}: roundTo must be at least 1"));
            }
            Ok(EventEffect::GoldLossPct {
                min_pct,
                max_pct,
                round_to,
                min_gold,
            })
        }
        "goldGift" => {
            let (min, max) = (int("min")?, int("max")?);
            if min < 0 || min > max {
                return Err(format!("{op}: needs 0 <= min <= max"));
            }
            Ok(EventEffect::GoldGift { min, max })
        }
        "populationLoss" => {
            let chance_base = value
                .get("chanceBase")
                .map_or(Ok(1), |_| int("chanceBase"))?;
            let (amount, chance_per_pop_pct, floor) =
                (int("amount")?, int("chancePerPopPct")?, int("floor")?);
            if amount < 1 || chance_per_pop_pct < 0 || floor < 0 {
                return Err(format!(
                    "{op}: needs amount >= 1, chancePerPopPct and floor >= 0"
                ));
            }
            Ok(EventEffect::PopulationLoss {
                amount,
                chance_base,
                chance_per_pop_pct,
                floor,
            })
        }
        "realmPower" => {
            let realm = value
                .get("realm")
                .and_then(Value::as_str)
                .ok_or_else(|| format!("{op}: realm is missing"))?;
            let turns =
                u32::try_from(int("turns")?).map_err(|_| format!("{op}: turns out of range"))?;
            if turns == 0 {
                return Err(format!("{op}: turns must be at least 1"));
            }
            let nodes = match value.get("on").and_then(Value::as_str) {
                None | Some("religion") => false,
                Some("nodes") => true,
                Some(other) => return Err(format!("{op}: unknown scope {other}")),
            };
            Ok(EventEffect::RealmPower {
                realm: String::from(realm),
                pct: int("pct")?,
                turns,
                nodes,
            })
        }
        "zeroPower" => Ok(EventEffect::ZeroPower),
        "growthBoost" => {
            let pct = int("pct")?;
            if pct < 1 {
                return Err(format!("{op}: pct must be at least 1"));
            }
            Ok(EventEffect::GrowthBoost { pct })
        }
        "cityStrike" => Ok(EventEffect::CityStrike(crate::overland_spells::Strike {
            unit_hits: int("unitHits")?,
            building_pct: int("buildingPct")?,
            population_pct: int("populationPct")?,
            corrupt_radius: u8::try_from(int("corruptRadius")?)
                .map_err(|_| format!("{op}: corruptRadius out of range"))?,
            unit_kill_pct: value
                .get("unitKillPct")
                .and_then(Value::as_i64)
                .unwrap_or(0),
            corrupt_pct: value
                .get("corruptPct")
                .and_then(Value::as_i64)
                .unwrap_or(100),
        })),
        "marriage" => Ok(EventEffect::Marriage),
        "rebellion" => Ok(EventEffect::Rebellion),
        "removeGlobals" => Ok(EventEffect::RemoveGlobals),
        "depleteMineral" => Ok(EventEffect::DepleteMineral {
            specials: id_list(value, "specials")?,
            codes: Vec::new(),
        }),
        "newMinerals" => Ok(EventEffect::NewMinerals {
            specials: id_list(value, "specials")?,
            terrains: id_list(value, "terrains")?,
            special_codes: Vec::new(),
            terrain_codes: Vec::new(),
        }),
        "gift" => Ok(EventEffect::Gift),
        other => Err(format!("unknown event effect op {other}")),
    }
}

/// Draws a value from `lo..=hi` on the events stream (one die roll; nothing is drawn when the
/// range is a single value).
fn draw_range(tx: &mut Tx, lo: i64, hi: i64) -> i64 {
    if hi <= lo {
        return lo;
    }
    let sides = u32::try_from(hi - lo + 1).unwrap_or(u32::MAX);
    lo + i64::from(tx.draw_die(EVENT_STREAM, 0, sides)) - 1
}

/// The gold a loss of `pct` percent takes from `gold`, rounded half up to `round_to` and never
/// more than `gold` (EVT-05).
pub fn loss(gold: i64, pct: i64, round_to: i64) -> i64 {
    let raw = gold.saturating_mul(pct) / 100;
    let rounded = (raw.saturating_add(round_to / 2)) / round_to * round_to;
    rounded.clamp(0, gold.max(0))
}

/// Runs `effects` on `wizard` in order (EVT-05). Writes only when the wizard exists; a gold
/// change that leaves the same amount writes nothing new.
pub fn apply(tx: &mut Tx, wizard: WizardId, effects: &[EventEffect]) {
    let _ = apply_in(tx, wizard, effects, &alloc::collections::BTreeMap::new());
}

/// As [`apply`], with the racial unrest table a Rebellion's city pick reads (EVT-05). Answers the
/// city or square an effect picked, for the news that tells the victim where it struck (UX-11).
pub fn apply_in(
    tx: &mut Tx,
    wizard: WizardId,
    effects: &[EventEffect],
    racial: &alloc::collections::BTreeMap<String, i64>,
) -> Option<Place> {
    let mut place = None;
    for effect in effects {
        match effect {
            EventEffect::PopulationLoss {
                amount,
                chance_base,
                chance_per_pop_pct,
                floor,
            } => {
                population_loss(
                    tx,
                    wizard,
                    *amount,
                    *chance_base,
                    *chance_per_pop_pct,
                    *floor,
                );
                continue;
            }
            EventEffect::RealmPower { .. } | EventEffect::ZeroPower => {
                start_condition(tx, effect);
                continue;
            }
            EventEffect::GrowthBoost { pct } => {
                // standard: a city of racial unrest 1 or less.
                let cities = strike_candidates(tx.state(), wizard, racial);
                if !cities.is_empty() {
                    let city = cities[draw_index(tx, cities.len())];
                    let mut acc = tx.state().meta().accumulators.clone();
                    acc.insert(format!("{BOOM}{}", city.0), *pct);
                    MetaWriter::new(tx, ()).set_accumulators(acc);
                    place = place_of(tx.state(), city);
                }
                continue;
            }
            EventEffect::CityStrike(strike) => {
                let cities = strike_candidates(tx.state(), wizard, racial);
                if !cities.is_empty() {
                    let city = cities[draw_index(tx, cities.len())];
                    let water = water_codes(tx.state());
                    let option = format!("city:{}", city.0);
                    place = place_of(tx.state(), city);
                    let _ = crate::overland_spells::city_strike(
                        tx,
                        wizard,
                        Some(&option),
                        *strike,
                        &water,
                    );
                }
                continue;
            }
            EventEffect::Marriage => {
                // standard: the victim needs a city of racial unrest 1 or less.
                if !strike_candidates(tx.state(), wizard, racial).is_empty() {
                    place = marriage(tx, wizard);
                }
                continue;
            }
            EventEffect::Rebellion => {
                place = rebellion(tx, wizard, racial);
                continue;
            }
            EventEffect::RemoveGlobals => continue,
            EventEffect::DepleteMineral { codes, .. } => {
                let squares = mineral_squares(tx.state(), wizard, codes);
                if !squares.is_empty() {
                    let tile = squares[draw_index(tx, squares.len())];
                    let _ = tx.set_tile(tile, mysteries_map::LayerKey::Special, 0);
                    place = Some(Place { city: None, tile });
                }
                continue;
            }
            EventEffect::NewMinerals {
                special_codes,
                terrain_codes,
                ..
            } => {
                let squares = free_squares(tx.state(), wizard, terrain_codes);
                if !squares.is_empty() && !special_codes.is_empty() {
                    let tile = squares[draw_index(tx, squares.len())];
                    let code = special_codes[draw_index(tx, special_codes.len())];
                    let _ = tx.set_tile(tile, mysteries_map::LayerKey::Special, code);
                    place = Some(Place { city: None, tile });
                }
                continue;
            }
            EventEffect::Gift => {
                gift(tx, wizard);
                continue;
            }
            _ => {}
        }
        let Some(gold) = tx.state().wizards.get(&wizard).map(|w| w.gold) else {
            return place;
        };
        let next = match effect.clone() {
            EventEffect::Gold { amount } => gold.saturating_add(amount).max(0),
            EventEffect::GoldLossPct {
                min_pct,
                max_pct,
                round_to,
                min_gold,
            } => {
                if gold < min_gold {
                    continue;
                }
                let pct = draw_range(tx, i64::from(min_pct), i64::from(max_pct));
                gold - loss(gold, pct, round_to)
            }
            EventEffect::GoldGift { min, max } => {
                let sum = draw_range(tx, min, max);
                gold.saturating_add(sum)
            }
            _ => gold,
        };
        if next != gold {
            WizardWriter::new(tx, wizard).set_gold(next);
        }
    }
    place
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn piracy_loss_rounds_to_ten() {
        assert_eq!(loss(1000, 30, 10), 300);
        assert_eq!(loss(1000, 50, 10), 500);
        assert_eq!(loss(105, 33, 10), 30);
        assert_eq!(loss(100, 50, 10), 50);
        assert_eq!(loss(5, 50, 10), 0, "rounds to nothing below five gold");
        assert_eq!(loss(9, 100, 10), 9, "never more than the gold held");
    }

    #[test]
    fn effects_parse_and_bad_ones_are_refused() {
        assert_eq!(
            parse(&json!({"op":"gold","amount":-50})),
            Ok(EventEffect::Gold { amount: -50 })
        );
        assert_eq!(
            parse(&json!({"op":"goldLossPct","minPct":30,"maxPct":50,"roundTo":10,"minGold":100})),
            Ok(EventEffect::GoldLossPct {
                min_pct: 30,
                max_pct: 50,
                round_to: 10,
                min_gold: 100
            })
        );
        assert_eq!(
            parse(&json!({"op":"goldGift","min":105,"max":600})),
            Ok(EventEffect::GoldGift { min: 105, max: 600 })
        );
        assert!(parse(&json!({"op":"teleport"})).is_err());
        assert!(parse(&json!({"op":"goldGift","min":600,"max":105})).is_err());
        assert!(parse(&json!({"op":"goldLossPct","minPct":30})).is_err());
        assert!(parse(&json!({"amount":3})).is_err());
    }
}
