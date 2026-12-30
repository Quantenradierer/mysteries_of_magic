//! City build orders and farmers (T-034; CTY-11; design, design). Commands only set what a
//! city does next: the cities phase in `mysteries-rules-core` spends production on it. The build
//! catalogue and the component keys come from the ruleset, installed by the caller.

use alloc::collections::BTreeSet;
use alloc::string::String;
use alloc::sync::Arc;
use alloc::vec::Vec;
use core::fmt;

use mysteries_map::{LayerKey, TileRef};
use mysteries_std::ids::{CityId, SeatId, UnitId, WizardId};
use mysteries_std::value::Value;

use crate::battle;
use crate::handler::{wizard_of, CommandHandler};
use crate::portal::CLEARED;
use crate::ruleset::{Build, BuyRules, SellRules};
use crate::state::{
    City, CityWriter, Components, GameState, WizardWriter, BUILD, NAME, NAME_MAX_CHARS, OWNER,
    QUEUE, SOLD_TURN,
};
use crate::tx::Tx;
use crate::units::{tile_of, WALKING};
use crate::{Command, EventKind, Reject, Visibility};

pub(crate) struct BuildCmd;
pub(crate) struct QueueCmd;
pub(crate) struct CancelBuildCmd;
pub(crate) struct SwapBuildCmd;
pub(crate) struct FarmersCmd;
pub(crate) struct RenameCmd;
pub(crate) struct BuyCmd;
pub(crate) struct SellCmd;

/// City component key recording the pre-clamp farmers count when unrest forced farmers down.
pub const REBEL_CLAMPED_FARMERS: &str = "core:city/rebelClampedFarmers";

/// The fewest farmers a city may have (CTY-06, T-067). The base ruleset installs it, since only
/// its food rules know the numbers; the core only asks. Returns 0 for no minimum.
pub type FarmersMinimum = Arc<dyn Fn(&GameState, CityId) -> u32 + Send + Sync>;

/// The most farmers a city may have (population minus rebels). The base ruleset installs it, since
/// only its unrest rules know the rebel count; the core only asks. Returns `u32::MAX` when no
/// rule is installed.
pub type FarmersMaximum = Arc<dyn Fn(&GameState, CityId) -> u32 + Send + Sync>;

/// City rule functions the core asks (wiring, not state: not saved and not hashed).
#[derive(Clone, Default)]
pub struct CityRules {
    farmers_minimum: Option<FarmersMinimum>,
    farmers_maximum: Option<FarmersMaximum>,
}

impl CityRules {
    /// Installs the farmers minimum, replacing any before it.
    pub fn set_farmers_minimum(&mut self, rule: FarmersMinimum) {
        self.farmers_minimum = Some(rule);
    }

    /// Installs the farmers maximum, replacing any before it.
    pub fn set_farmers_maximum(&mut self, rule: FarmersMaximum) {
        self.farmers_maximum = Some(rule);
    }

    /// The fewest farmers `city` may have; 0 when no rule is installed.
    pub fn farmers_minimum(&self, s: &GameState, city: CityId) -> u32 {
        self.farmers_minimum
            .as_ref()
            .map_or(0, |rule| rule(s, city))
    }

    /// The most farmers `city` may have; `u32::MAX` when no rule is installed.
    pub fn farmers_maximum(&self, s: &GameState, city: CityId) -> u32 {
        self.farmers_maximum
            .as_ref()
            .map_or(u32::MAX, |rule| rule(s, city))
    }
}

// Rule functions are wiring, not state: two states compare equal whatever rules they carry.
impl PartialEq for CityRules {
    fn eq(&self, _: &Self) -> bool {
        true
    }
}

impl Eq for CityRules {}

impl fmt::Debug for CityRules {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("CityRules")
            .field("farmers_minimum", &self.farmers_minimum.is_some())
            .field("farmers_maximum", &self.farmers_maximum.is_some())
            .finish()
    }
}

/// The wizard of `seat` when it owns `city`. Unknown cities and other owners are refused.
fn owner_check(s: &GameState, seat: SeatId, city: u32) -> Result<WizardId, Reject> {
    let wizard = wizard_of(s, seat).ok_or(Reject::NoWizard(seat.0))?;
    let row = s
        .cities
        .get(&CityId(city))
        .ok_or(Reject::UnknownCity(city))?;
    match row.c.get(OWNER) {
        Some(Value::Int(n)) if *n == i64::from(wizard.0) => {}
        _ => return Err(Reject::NotYourCity(city)),
    }
    // A city under attack takes no commands until its battle ends (T-051, design).
    if battle::city_engaged(s, row) {
        return Err(Reject::Engaged(city));
    }
    Ok(wizard)
}

/// The wizard of `seat` when it owns `city`, and the city is not an outpost.
fn city_check(s: &GameState, seat: SeatId, city: u32) -> Result<WizardId, Reject> {
    let wizard = owner_check(s, seat, city)?;
    if is_outpost(s, city) {
        return Err(Reject::Outpost(city));
    }
    Ok(wizard)
}

/// Whether `city` is an outpost: it carries the `houses` component, or has a configured
/// `population` key with zero or absent population.
pub fn is_outpost(s: &GameState, city: u32) -> bool {
    let keys = &s.ruleset().city_keys;
    if !keys.houses.is_empty() && int_of(s, city, &keys.houses).is_some() {
        return true;
    }
    !keys.population.is_empty() && int_of(s, city, &keys.population).unwrap_or(0) <= 0
}

/// The buildings listed in a city's component, in order.
pub fn buildings_of(s: &GameState, city: u32) -> Vec<String> {
    let key = &s.ruleset().city_keys.buildings;
    let Some(row) = s.cities.get(&CityId(city)) else {
        return Vec::new();
    };
    match row.c.get(key) {
        Some(Value::List(items)) => items
            .iter()
            .filter_map(|v| match v {
                Value::Text(t) => Some(t.clone()),
                _ => None,
            })
            .collect(),
        _ => Vec::new(),
    }
}

/// A whole number component, or `None` if absent or not a whole number.
pub(crate) fn int_of(s: &GameState, city: u32, key: &str) -> Option<i64> {
    match s.cities.get(&CityId(city))?.c.get(key)? {
        Value::Int(n) => Some(*n),
        _ => None,
    }
}

/// A text component, or `None` if absent or not text. An empty key never names a component.
fn text_of(s: &GameState, city: u32, key: &str) -> Option<String> {
    if key.is_empty() {
        return None;
    }
    match s.cities.get(&CityId(city))?.c.get(key)? {
        Value::Text(t) => Some(t.clone()),
        _ => None,
    }
}

/// The city's tile, from its position and plane component (absent: plane 0).
pub fn city_tile(s: &GameState, city: u32) -> Option<TileRef> {
    let row = s.cities.get(&CityId(city))?;
    let key = &s.ruleset().city_keys.plane;
    let plane = match int_of(s, city, key) {
        Some(p) if !key.is_empty() => u8::try_from(p).ok()?,
        _ => 0,
    };
    Some(TileRef {
        plane,
        x: row.x,
        y: row.y,
    })
}

/// The city's plane, from its plane component (absent: plane 0).
pub(crate) fn plane_of(s: &GameState, city: &City) -> u8 {
    let key = &s.ruleset().city_keys.plane;
    match city.c.get(key) {
        Some(Value::Int(n)) if !key.is_empty() => u8::try_from(*n).unwrap_or(0),
        _ => 0,
    }
}

/// The terrain code of a tile, or `None` off the map.
fn terrain_of(s: &GameState, tile: TileRef) -> Option<u8> {
    let index = s.map.index(tile).ok()?;
    u8::try_from(s.map.get(LayerKey::Terrain, index)?).ok()
}

/// Whether a city has the fortress component, accepting legacy `Value::Int(1)` for backward
/// compatibility while rejecting `Value::Bool(false)` and `Value::Int(0)`.
pub fn is_fortress(city: &City, key: &str) -> bool {
    !key.is_empty() && matches!(city.c.get(key), Some(Value::Bool(true) | Value::Int(1)))
}

/// Why an item can never be built in a city, whatever stands there.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Barrier<'a> {
    /// The city's race does not build it, or something it needs.
    Race,
    /// None of these terrain codes is where the item needs one.
    Land(&'a BTreeSet<u8>),
}

/// What keeps `spec` out of a city for good: its race first, then its land.
fn barrier<'a>(s: &GameState, city: u32, spec: &'a Build) -> Option<Barrier<'a>> {
    let race = text_of(s, city, &s.ruleset().city_keys.race);
    if let Some(r) = &race {
        // A derived ban: an item that needs a building its race may not build is
        // banned too, even if that building is present (the race changed after it was built).
        let derived = spec.requires.iter().any(|req| {
            s.ruleset()
                .builds
                .get(req)
                .is_some_and(|by| by.deny_races.contains(r))
        });
        if spec.deny_races.contains(r) || derived {
            return Some(Barrier::Race);
        }
    }
    if !spec.races.is_empty() && !race.is_some_and(|r| spec.races.contains(&r)) {
        return Some(Barrier::Race);
    }
    let tile = city_tile(s, city)?;
    let is = |wanted: &BTreeSet<u8>, at| terrain_of(s, at).is_some_and(|t| wanted.contains(&t));
    if !spec.needs_tile.is_empty() && !is(&spec.needs_tile, tile) {
        return Some(Barrier::Land(&spec.needs_tile));
    }
    let near = &spec.needs_adjacent;
    if !near.is_empty() && !s.map.neighbours(tile).into_iter().any(|n| is(near, n)) {
        return Some(Barrier::Land(near));
    }
    let around = &spec.needs_catchment;
    if !around.is_empty() {
        let shape = s.ruleset().catchment;
        let r = shape.radius;
        let cut = |dx: i32, dy: i32| shape.cut_corners && r > 0 && dx.abs() == r && dy.abs() == r;
        let found = (-r..=r)
            .flat_map(|dy| (-r..=r).map(move |dx| (dx, dy)))
            .filter(|(dx, dy)| !cut(*dx, *dy))
            .filter_map(|(dx, dy)| s.map.step(tile, dx, dy))
            .any(|n| is(around, n));
        if !found {
            return Some(Barrier::Land(around));
        }
    }
    None
}

/// Why the city can never build `item`; `None` if it can once what the item needs stands.
pub fn barrier_of<'a>(s: &'a GameState, city: u32, item: &str) -> Option<Barrier<'a>> {
    barrier(s, city, s.ruleset().builds.get(item)?)
}

/// Why `build` may not be built in `city`, given the city's buildings (CTY-12, CTY-16, CTY-17;
/// design). Reads only. The order is: already built, missing requirement, then the race,
/// terrain and replacement gates, which all refuse as `NotBuildable`.
fn gate(
    s: &GameState,
    city: u32,
    item: &str,
    spec: &Build,
    built: &[String],
) -> Result<(), Reject> {
    if !spec.unit && !spec.special && built.iter().any(|b| b == item) {
        return Err(Reject::AlreadyBuilt(String::from(item)));
    }
    if let Some(missing) = spec.requires.iter().find(|r| !built.contains(r)) {
        return Err(Reject::MissingRequirement(missing.clone()));
    }
    let refuse = || Err(Reject::NotBuildable(String::from(item)));
    if city_tile(s, city).is_none() || barrier(s, city, spec).is_some() {
        return refuse();
    }
    let replaced = built.iter().any(|b| {
        s.ruleset()
            .builds
            .get(b)
            .is_some_and(|by| by.replaces.contains(item))
    });
    if replaced {
        return refuse();
    }
    Ok(())
}

/// The build IDs a city may build now, in ID order (CTY-12, the `city.buildList` query). Empty
/// for an unknown city. Ownership is not checked here: the panel asks for its own cities.
pub fn build_list(s: &GameState, city: u32) -> Vec<String> {
    build_list_with(s, city, &[])
}

/// The build IDs a city could build now if it also had the buildings `extra`, in ID order: what
/// the panel's "lets you build" line and the queue's choices read.
pub fn build_list_with(s: &GameState, city: u32, extra: &[String]) -> Vec<String> {
    if !s.cities.contains(&CityId(city)) || is_outpost(s, city) {
        return Vec::new();
    }
    let mut built = buildings_of(s, city);
    built.extend(extra.iter().cloned());
    s.ruleset()
        .builds
        .iter()
        .filter(|(item, spec)| gate(s, city, item, spec, &built).is_ok())
        .map(|(item, _)| item.clone())
        .collect()
}

/// What a city builds after its current build, first item first.
pub fn queue_of(s: &GameState, city: u32) -> Vec<String> {
    match s.cities.get(&CityId(city)).and_then(|c| c.c.get(QUEUE)) {
        Some(Value::List(items)) => items
            .iter()
            .filter_map(|v| match v {
                Value::Text(t) => Some(t.clone()),
                _ => None,
            })
            .collect(),
        _ => Vec::new(),
    }
}

/// Whether a build ID is a special item (Trade Goods, Housing): it never ends, so nothing can
/// follow it.
fn is_special(s: &GameState, item: &str) -> bool {
    s.ruleset().builds.get(item).is_some_and(|b| b.special)
}

/// Walks `items` as a queue behind the build `current`: each item is checked against the city's
/// buildings, the current build and the items before it. Returns the first refusal of each refused
/// item to `refused`, which says whether to go on, and the accepted items.
fn walk_queue(
    s: &GameState,
    city: u32,
    current: Option<&str>,
    items: &[String],
    mut refused: impl FnMut(Reject) -> Result<(), Reject>,
) -> Result<Vec<String>, Reject> {
    let builds = &s.ruleset().builds;
    let mut built = buildings_of(s, city);
    let add = |item: &str, built: &mut Vec<String>| {
        if builds.get(item).is_some_and(|b| !b.unit && !b.special) {
            built.push(String::from(item));
        }
    };
    if let Some(item) = current {
        add(item, &mut built);
    }
    let mut kept: Vec<String> = Vec::new();
    for item in items {
        let checked = match builds.get(item) {
            None => Err(Reject::UnknownBuild(item.clone())),
            // Nothing follows an item that never ends.
            Some(_) if kept.last().is_some_and(|last| is_special(s, last)) => {
                Err(Reject::NotBuildable(item.clone()))
            }
            Some(spec) => gate(s, city, item, spec, &built),
        };
        match checked {
            Ok(()) => {
                add(item, &mut built);
                kept.push(item.clone());
            }
            Err(e) => refused(e)?,
        }
    }
    Ok(kept)
}

/// The queue items that can still be built, in order, behind the build `current`. An item whose
/// requirement was sold, or that is built already, is left out.
fn still_buildable(
    s: &GameState,
    city: u32,
    current: Option<&str>,
    items: &[String],
) -> Vec<String> {
    walk_queue(s, city, current, items, |_| Ok(())).unwrap_or_default()
}

/// The city's queue as it will run: `queue_of` without the items that can no longer be built.
pub fn open_queue(s: &GameState, city: u32) -> Vec<String> {
    let current = text_of(s, city, &s.ruleset().city_keys.build);
    still_buildable(s, city, current.as_deref(), &queue_of(s, city))
}

/// Writes a city's queue; an empty one leaves no component, so a game without queues keeps its
/// bytes.
fn write_queue(tx: &mut Tx, city: u32, items: Vec<String>) {
    let mut writer = CityWriter::new(tx, CityId(city));
    if items.is_empty() {
        writer.remove_component(QUEUE);
    } else {
        writer.set_component(
            String::from(QUEUE),
            Value::List(items.into_iter().map(Value::Text).collect()),
        );
    }
}

/// Starts the first item of the queue that can still be built, for a city whose build just ended
/// (the cities phase). Returns the event of the new build, or `None` with nothing queued.
pub fn advance_queue(tx: &mut Tx, city: u32) -> Option<(EventKind, Visibility)> {
    let queue = queue_of(tx.state(), city);
    if queue.is_empty() {
        return None;
    }
    let mut left = still_buildable(tx.state(), city, None, &queue);
    let next = (!left.is_empty()).then(|| left.remove(0));
    write_queue(tx, city, left);
    let item = next?;
    let key = String::clone(&tx.state().ruleset().city_keys.build);
    CityWriter::new(tx, CityId(city)).set_component(key, Value::Text(item.clone()));
    Some((EventKind::BuildSet { city, item }, Visibility::All))
}

/// Drops a city's queue (a unit table that is full stops the city's plans, design).
pub fn clear_queue(tx: &mut Tx, city: u32) {
    if !queue_of(tx.state(), city).is_empty() {
        write_queue(tx, city, Vec::new());
    }
}

/// `CitySetQueue`: a city that builds nothing, or something that never ends, starts the first
/// item at once; otherwise the whole list waits behind the current build.
impl CommandHandler for QueueCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::CitySetQueue { city, items } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        city_check(s, seat, *city)?;
        let current =
            text_of(s, *city, &s.ruleset().city_keys.build).filter(|item| !is_special(s, item));
        walk_queue(s, *city, current.as_deref(), items, Err).map(|_| ())
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::CitySetQueue { city, items } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        let s = tx.state();
        let idle =
            text_of(s, *city, &s.ruleset().city_keys.build).is_none_or(|item| is_special(s, &item));
        write_queue(tx, *city, items.clone());
        if !idle {
            return Ok(Vec::new());
        }
        Ok(advance_queue(tx, *city).into_iter().collect())
    }
}

impl CommandHandler for BuildCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::CitySetBuild { city, item } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        city_check(s, seat, *city)?;
        let spec = s
            .ruleset()
            .builds
            .get(item)
            .ok_or_else(|| Reject::UnknownBuild(item.clone()))?;
        gate(s, *city, item, spec, &buildings_of(s, *city))
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::CitySetBuild { city, item } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        let key = String::clone(&tx.state().ruleset().city_keys.build);
        let written =
            CityWriter::new(tx, CityId(*city)).set_component(key, Value::Text(item.clone()));
        debug_assert!(written, "validate found the city");
        // What waited behind the old build stays, as far as it can still follow the new one.
        let queue = queue_of(tx.state(), *city);
        if !queue.is_empty() {
            let left = if is_special(tx.state(), item) {
                Vec::new()
            } else {
                still_buildable(tx.state(), *city, Some(item), &queue)
            };
            write_queue(tx, *city, left);
        }
        Ok(alloc::vec![(
            EventKind::BuildSet {
                city: *city,
                item: item.clone(),
            },
            Visibility::All,
        )])
    }
}

impl CommandHandler for CancelBuildCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::CityCancelBuild { city } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        city_check(s, seat, *city)?;
        Ok(())
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::CityCancelBuild { city } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        let key = String::clone(&tx.state().ruleset().city_keys.build);
        CityWriter::new(tx, CityId(*city)).remove_component(&key);
        Ok(advance_queue(tx, *city).into_iter().collect())
    }
}

impl CommandHandler for SwapBuildCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::CitySwapBuild { city } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        city_check(s, seat, *city)?;
        let _current =
            text_of(s, *city, &s.ruleset().city_keys.build).ok_or(Reject::NothingToBuy(*city))?;
        let queue = queue_of(s, *city);
        let next = queue.first().ok_or(Reject::NothingToBuy(*city))?;
        let spec = s
            .ruleset()
            .builds
            .get(next)
            .ok_or_else(|| Reject::UnknownBuild(next.clone()))?;
        gate(s, *city, next, spec, &buildings_of(s, *city))
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::CitySwapBuild { city } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        let key = String::clone(&tx.state().ruleset().city_keys.build);
        let current = text_of(tx.state(), *city, &key).ok_or(Reject::NothingToBuy(*city))?;
        let mut queue = queue_of(tx.state(), *city);
        let next = queue.remove(0);
        queue.insert(0, current);
        let left = if is_special(tx.state(), &next) {
            Vec::new()
        } else {
            still_buildable(tx.state(), *city, Some(&next), &queue)
        };
        let written =
            CityWriter::new(tx, CityId(*city)).set_component(key, Value::Text(next.clone()));
        debug_assert!(written, "validate found the city");
        write_queue(tx, *city, left);
        Ok(alloc::vec![(
            EventKind::BuildSet {
                city: *city,
                item: next,
            },
            Visibility::All,
        )])
    }
}

impl CommandHandler for FarmersCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::CitySetFarmers { city, farmers } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        city_check(s, seat, *city)?;
        let keys = &s.ruleset().city_keys;
        let population = int_of(s, *city, &keys.population).unwrap_or(0);
        let maximum = s.city_rules().farmers_maximum(s, CityId(*city));
        if i64::from(*farmers) > population || *farmers > maximum {
            return Err(Reject::FarmersExceedPopulation(*city));
        }
        let minimum = s
            .city_rules()
            .farmers_minimum(s, CityId(*city))
            .min(maximum);
        if *farmers < minimum {
            return Err(Reject::FarmersBelowMinimum(*city));
        }
        Ok(())
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::CitySetFarmers { city, farmers } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        let key = String::clone(&tx.state().ruleset().city_keys.farmers);
        let min_farmers = tx
            .state()
            .city_rules()
            .farmers_minimum(tx.state(), CityId(*city));
        let mut writer = CityWriter::new(tx, CityId(*city));
        let written = writer.set_component(key, Value::Int(i64::from(*farmers)));
        if *farmers < min_farmers {
            // Setting farmers while rebels cap the city below farmers_min clears any higher
            // pre-clamp target, but keeps farmers_min as the recovery floor once rebels drop.
            writer.set_component(
                String::from(REBEL_CLAMPED_FARMERS),
                Value::Int(i64::from(min_farmers)),
            );
        } else {
            writer.remove_component(REBEL_CLAMPED_FARMERS);
        }
        debug_assert!(written, "validate found the city");
        Ok(alloc::vec![(
            EventKind::FarmersSet {
                city: *city,
                farmers: *farmers,
            },
            Visibility::All,
        )])
    }
}

/// The default name for a new city, drawn from the `city-name` stream (T-844, CTY-01): the drawn
/// list position, or the next one after it that no city uses. When every name is used, the drawn
/// one repeats. `None` (and no draw) when the ruleset has no names.
pub fn default_city_name(tx: &mut Tx) -> Option<String> {
    let count = u32::try_from(tx.state().ruleset().city_names.len()).ok()?;
    if count == 0 {
        return None;
    }
    let start = tx.draw_die("city-name", 0, count) as usize;
    let s = tx.state();
    let names = &s.ruleset().city_names;
    let len = names.len();
    let used = |name: &String| {
        s.cities
            .iter()
            .any(|(_, c)| matches!(c.c.get(NAME), Some(Value::Text(t)) if t == name))
    };
    let pick = (0..len)
        .map(|i| (start + i) % len)
        .find(|&i| !used(&names[i]))
        .unwrap_or(start);
    Some(names[pick].clone())
}

/// The name of a city, if it has one (T-844).
pub fn city_name(s: &GameState, city: u32) -> Option<String> {
    match s.cities.get(&CityId(city))?.c.get(NAME) {
        Some(Value::Text(name)) => Some(name.clone()),
        _ => None,
    }
}

/// A city name as stored: trimmed, 1 to `NAME_MAX_CHARS` characters (T-844).
fn clean_name(name: &str) -> Option<String> {
    let name = name.trim();
    let chars = name.chars().count();
    (1..=NAME_MAX_CHARS)
        .contains(&chars)
        .then(|| String::from(name))
}

impl CommandHandler for RenameCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::CityRename { city, name } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        owner_check(s, seat, *city)?;
        clean_name(name)
            .map(|_| ())
            .ok_or(Reject::InvalidCityName(*city))
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::CityRename { city, name } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        let name = clean_name(name).ok_or(Reject::InvalidCityName(*city))?;
        let written = CityWriter::new(tx, CityId(*city))
            .set_component(String::from(NAME), Value::Text(name.clone()));
        debug_assert!(written, "validate found the city");
        Ok(alloc::vec![(
            EventKind::CityRenamed { city: *city, name },
            Visibility::All,
        )])
    }
}

/// The owner of `city` as a wizard, if it has one.
pub fn owner_of(s: &GameState, city: u32) -> Option<WizardId> {
    match s.cities.get(&CityId(city))?.c.get(OWNER)? {
        Value::Int(n) => u32::try_from(*n).ok().map(WizardId),
        _ => None,
    }
}

/// The buy price of a city's current item (CTY-13, ECO-04, design): the remaining cost times a
/// multiple from the buy bands. Nothing invested pays `empty`; below `high_num / high_den` of the
/// cost invested it pays `low`; from there, `high`. Reads only.
pub fn buy_price(s: &GameState, city: u32) -> Result<i64, Reject> {
    let rules: BuyRules = s.ruleset().buy.ok_or(Reject::NoRules)?;
    let keys = &s.ruleset().city_keys;
    if keys.stock.is_empty() {
        return Err(Reject::NoRules);
    }
    if !s.cities.contains(&CityId(city)) {
        return Err(Reject::UnknownCity(city));
    }
    if is_outpost(s, city) {
        return Err(Reject::Outpost(city));
    }
    let item = text_of(s, city, BUILD).ok_or(Reject::NothingToBuy(city))?;
    let spec = s
        .ruleset()
        .builds
        .get(&item)
        .ok_or_else(|| Reject::UnknownBuild(item.clone()))?;
    if spec.special {
        return Err(Reject::NotBuyable(item));
    }
    let stock = int_of(s, city, &keys.stock).unwrap_or(0);
    let remaining = spec.cost.checked_sub(stock).ok_or(Reject::Overflow)?;
    if remaining <= 0 {
        return Err(Reject::NothingToBuy(city));
    }
    let multiple = if stock == 0 {
        rules.empty
    } else if stock.checked_mul(rules.high_den).ok_or(Reject::Overflow)?
        < spec
            .cost
            .checked_mul(rules.high_num)
            .ok_or(Reject::Overflow)?
    {
        rules.low
    } else {
        rules.high
    };
    remaining.checked_mul(multiple).ok_or(Reject::Overflow)
}

/// The gold a building sells for (CTY-15, design): its cost over its divisor, at least the
/// minimum. `None` when the ruleset has no sale rules or the divisor is not positive.
fn refund_of(spec: &Build, rules: SellRules) -> Option<i64> {
    let divisor = spec.sell_divisor.unwrap_or(rules.divisor);
    if divisor <= 0 {
        return None;
    }
    Some((spec.cost / divisor).max(rules.minimum))
}

impl CommandHandler for BuyCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::CityBuy { city } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        let wizard = city_check(s, seat, *city)?;
        let price = buy_price(s, *city)?;
        let gold = s.wizards.get(&wizard).map_or(0, |w| w.gold);
        if gold < price {
            return Err(Reject::InsufficientGold { price, gold });
        }
        Ok(())
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::CityBuy { city } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        let state = tx.state();
        let price = buy_price(state, *city)?;
        let item = text_of(state, *city, BUILD).ok_or(Reject::NothingToBuy(*city))?;
        let cost = state.ruleset().builds.get(&item).map_or(0, |b| b.cost);
        let owner = owner_of(state, *city).ok_or(Reject::NotYourCity(*city))?;
        let gold = state.wizards.get(&owner).map_or(0, |w| w.gold);
        let next_gold = gold.checked_sub(price).ok_or(Reject::Overflow)?;
        let key = String::clone(&state.ruleset().city_keys.stock);
        WizardWriter::new(tx, owner).set_gold(next_gold);
        let written = CityWriter::new(tx, CityId(*city)).set_component(key, Value::Int(cost));
        debug_assert!(written, "validate found the city");
        Ok(alloc::vec![(
            EventKind::CityBought {
                city: *city,
                item,
                price,
            },
            Visibility::All,
        )])
    }
}

/// What selling `building` in `city` would pay now, or why it cannot be sold (CTY-15): the checks
/// of `CitySell` without the owner check. The city screen shows the price (T-108). Reads only.
pub fn sale_price(s: &GameState, city: u32, building: &str) -> Result<i64, Reject> {
    if is_outpost(s, city) {
        return Err(Reject::Outpost(city));
    }
    let rules = s.ruleset().sell.ok_or(Reject::NoRules)?;
    let built = buildings_of(s, city);
    if !built.iter().any(|b| b == building) {
        return Err(Reject::NotInCity(String::from(building)));
    }
    let spec = s
        .ruleset()
        .builds
        .get(building)
        .ok_or_else(|| Reject::UnknownBuild(String::from(building)))?;
    if !spec.sellable || spec.unit || spec.special {
        return Err(Reject::NotSellable(String::from(building)));
    }
    let refund = refund_of(spec, rules).ok_or(Reject::NoRules)?;
    if int_of(s, city, SOLD_TURN) == Some(i64::from(s.meta().turn)) {
        return Err(Reject::SoldThisTurn(city));
    }
    let current = text_of(s, city, &s.ruleset().city_keys.build);
    let needed = built.iter().chain(current.iter()).any(|b| {
        s.ruleset()
            .builds
            .get(b)
            .is_some_and(|by| by.requires.iter().any(|r| r == building))
    });
    if needed {
        return Err(Reject::HasDependants(String::from(building)));
    }
    Ok(refund)
}

impl CommandHandler for SellCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::CitySell { city, building } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        city_check(s, seat, *city)?;
        sale_price(s, *city, building).map(|_| ())
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::CitySell { city, building } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        let state = tx.state();
        let rules = state.ruleset().sell.ok_or(Reject::NoRules)?;
        let spec = state
            .ruleset()
            .builds
            .get(building)
            .ok_or_else(|| Reject::UnknownBuild(building.clone()))?;
        let refund = refund_of(spec, rules).ok_or(Reject::NoRules)?;
        let owner = owner_of(state, *city).ok_or(Reject::NotYourCity(*city))?;
        let gold = state.wizards.get(&owner).map_or(0, |w| w.gold);
        let next_gold = gold.checked_add(refund).ok_or(Reject::Overflow)?;
        let turn = i64::from(state.meta().turn);
        let refresh_vision = state.ruleset().city_vision.contains_key(building);
        let key = String::clone(&state.ruleset().city_keys.buildings);
        let mut list = buildings_of(state, *city);
        if let Some(at) = list.iter().position(|b| b == building) {
            list.remove(at);
        }
        let items: Vec<Value> = list.into_iter().map(Value::Text).collect();
        WizardWriter::new(tx, owner).set_gold(next_gold);
        let mut writer = CityWriter::new(tx, CityId(*city));
        writer.set_component(key, Value::List(items));
        writer.set_component(SOLD_TURN.into(), Value::Int(turn));
        if refresh_vision {
            crate::units::stamp_wizard(tx, owner)?;
        }
        Ok(alloc::vec![(
            EventKind::BuildingSold {
                city: *city,
                building: building.clone(),
                refund,
            },
            Visibility::All,
        )])
    }
}

pub(crate) struct FoundCmd;

/// Whether a city may stand on `tile`: land a walking unit may enter (CTY-01).
fn is_land(s: &GameState, tile: TileRef) -> bool {
    crate::units::move_cost(s, WALKING, tile).is_some()
}

/// Whether `unit` was made undead: it was granted the ruleset's undead ability.
pub fn is_undead(s: &GameState, unit: UnitId) -> bool {
    let ruleset = s.ruleset();
    !ruleset.undead_ability.is_empty()
        && matches!(
            s.units.get(&unit).and_then(|u| u.c.get(ruleset.granted_abilities_key.as_str())),
            Some(Value::List(list)) if list
                .iter()
                .any(|v| matches!(v, Value::Text(name) if *name == ruleset.undead_ability))
        )
}

/// Why a settler may not found a city, and whom it founds for: the seat's wizard. The unit must be
/// the seat's, not in a battle, of a record with the founds-city grant, on land with no city
/// closer than the ruleset's spacing (CTY-01, design). Reads only.
fn found_plan(s: &GameState, seat: SeatId, unit: u32) -> Result<WizardId, Reject> {
    let wizard = wizard_of(s, seat).ok_or(Reject::NoWizard(seat.0))?;
    let row = s
        .units
        .get(&UnitId(unit))
        .ok_or(Reject::UnknownUnit(unit))?;
    if row.owner != Some(wizard) {
        return Err(Reject::NotYourUnit(unit));
    }
    if battle::engaged(s, UnitId(unit)) {
        return Err(Reject::Engaged(unit));
    }
    // A settler with no movement points left cannot found (): founding is the unit's last
    // act, and an exhausted unit has no movement to spend on it.
    if row.moves_left == 0 {
        return Err(Reject::NoMovePoints);
    }
    let ruleset = s.ruleset();
    let spec = match row.c.get(ruleset.unit_type_key.as_str()) {
        Some(Value::Text(record)) => ruleset.builds.get(record.as_str()),
        _ => None,
    };
    spec.filter(|spec| spec.founds_city)
        .ok_or(Reject::Incapable(unit))?;
    if is_undead(s, UnitId(unit)) {
        return Err(Reject::Incapable(unit));
    }
    if ruleset.city_keys.houses.is_empty() {
        return Err(Reject::Incapable(unit));
    }
    tile_blocker(s, tile_of(row), unit)?;
    Ok(wizard)
}

/// Why no city may stand on `tile` (CTY-01, design), as the `Reject` a settler there would get
/// (`unit` is the settler's ID in it). `None` when the tile takes a city. The Surveyor asks it
/// for any tile (T-112). Reads only.
pub fn founding_blocker(s: &GameState, tile: TileRef) -> Option<Reject> {
    tile_blocker(s, tile, 0).err()
}

/// The tile checks of `found_plan`: land, no site that blocks, and the ruleset's spacing.
fn tile_blocker(s: &GameState, tile: TileRef, unit: u32) -> Result<(), Reject> {
    if !is_land(s, tile) {
        return Err(Reject::NotLand(unit));
    }
    if site_blocks(s, tile) {
        return Err(Reject::FoundingBlocked(unit));
    }
    let Some(plane) = s.map.plane(tile.plane) else {
        return Err(Reject::NotLand(unit));
    };
    let spacing = i64::from(s.ruleset().city_spacing);
    for (id, city) in s.cities.iter() {
        let Some(other) = city_tile(s, id.0) else {
            continue;
        };
        if other.plane != tile.plane {
            continue;
        }
        let gap_x = axis_gap(city.x, tile.x, plane.width, plane.wrap_x);
        let gap_y = axis_gap(city.y, tile.y, plane.height, plane.wrap_y);
        if gap_x.max(gap_y) < spacing {
            return Err(Reject::TooCloseToCity(unit));
        }
    }
    Ok(())
}

/// The distance along one axis between two squares, the short way round when the axis wraps
/// (WLD-02): across the east-west edge of a plane that wraps, 58 and 1 are 3 apart.
pub fn axis_gap(a: u16, b: u16, size: u16, wraps: bool) -> i64 {
    let direct = i64::from(a.abs_diff(b));
    if wraps {
        direct.min(i64::from(size) - direct)
    } else {
        direct
    }
}

/// Chebyshev distance between two tiles on the same plane, accounting for axis wrapping.
/// Returns `None` if the tiles are on different planes or the plane does not exist.
pub fn chebyshev_distance(s: &GameState, a: TileRef, b: TileRef) -> Option<i64> {
    if a.plane != b.plane {
        return None;
    }
    let plane = s.map.plane(a.plane)?;
    Some(axis_gap(a.x, b.x, plane.width, plane.wrap_x).max(axis_gap(
        a.y,
        b.y,
        plane.height,
        plane.wrap_y,
    )))
}

/// The tile of `wizard`'s lowest-ID owned city holding `fortress_key`.
pub fn fortress_tile_by_key(
    s: &GameState,
    wizard: WizardId,
    fortress_key: &str,
) -> Option<TileRef> {
    if fortress_key.is_empty() {
        return None;
    }
    s.cities.iter().find_map(|(cid, row)| {
        (owner_of(s, cid.0) == Some(wizard) && is_fortress(row, fortress_key))
            .then(|| city_tile(s, cid.0))
            .flatten()
    })
}

/// The tile of `wizard`'s fortress (capital) city according to `s.ruleset().conquest.fortress_key`.
pub fn fortress_tile(s: &GameState, wizard: WizardId) -> Option<TileRef> {
    let key = s.ruleset().conquest.as_ref()?.fortress_key.as_str();
    fortress_tile_by_key(s, wizard, key)
}

/// Whether a site on `tile` refuses a city (WLD-16, WLD-26; design): an intact lair or a node
/// on the same plane, or a tower on either plane at the same square. Reads only.
fn site_blocks(s: &GameState, tile: TileRef) -> bool {
    let rules = &s.ruleset().founding;
    s.sites.iter().any(|(_, site)| {
        let kind = match site.c.get(&rules.kind_key) {
            Some(Value::Text(kind)) => kind.as_str(),
            _ => return false,
        };
        let same_square = site.x == tile.x && site.y == tile.y;
        let same_tile = same_square && site.plane == tile.plane;
        if rules.towers.contains(kind) {
            same_square
        } else if rules.lairs.contains(kind) {
            same_tile && !site.c.contains_key(CLEARED)
        } else {
            same_tile && !rules.node.is_empty() && kind == rules.node.as_str()
        }
    })
}

impl CommandHandler for FoundCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::UnitFoundCity { unit } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        found_plan(s, seat, *unit).map(|_| ())
    }

    fn apply(
        &self,
        tx: &mut Tx,
        seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::UnitFoundCity { unit } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        let wizard = found_plan(tx.state(), seat, *unit)?;
        let s = tx.state();
        let row = s
            .units
            .get(&UnitId(*unit))
            .ok_or(Reject::UnknownUnit(*unit))?;
        let tile = tile_of(row);
        let ruleset = s.ruleset();
        // The race is the settler record's: its build list holds only its own race (CTY-17).
        let race = match row.c.get(ruleset.unit_type_key.as_str()) {
            Some(Value::Text(record)) => ruleset
                .builds
                .get(record.as_str())
                .and_then(|spec| spec.races.iter().next().cloned()),
            _ => None,
        };
        let keys = ruleset.city_keys.clone();
        let outpost_start = ruleset.outpost_start;
        let name = default_city_name(tx);
        let mut c = Components::new();
        c.insert(OWNER.into(), Value::Int(i64::from(wizard.0)));
        if let Some(name) = &name {
            c.insert(NAME.into(), Value::Text(name.clone()));
        }
        c.insert(keys.houses.clone(), Value::Int(outpost_start));
        if let (Some(race), false) = (race, keys.race.is_empty()) {
            c.insert(keys.race.clone(), Value::Text(race));
        }
        if !keys.plane.is_empty() && tile.plane != 0 {
            c.insert(keys.plane.clone(), Value::Int(i64::from(tile.plane)));
        }
        let city = tx.create_city(City {
            x: tile.x,
            y: tile.y,
            c,
        });
        // The settler leaves the world: close any open encounter decision that names it ().
        let mut events = crate::encounter::close_for_units(tx, &[UnitId(*unit)]);
        crate::transport::lose(tx, UnitId(*unit));
        // The default name is announced, so the naming dialog can offer it (T-844).
        events.push((EventKind::OutpostFounded { city }, Visibility::All));
        if let Some(name) = name {
            events.push((EventKind::CityRenamed { city, name }, Visibility::All));
        }
        Ok(events)
    }
}

#[cfg(test)]
mod fortress_tests {
    use super::*;
    use crate::state::Components;

    fn city_with(v: Option<Value>) -> City {
        let mut c = Components::new();
        if let Some(v) = v {
            c.insert("k".into(), v);
        }
        City { x: 0, y: 0, c }
    }

    #[test]
    fn is_fortress_accepts_true_and_legacy_one_only() {
        assert!(is_fortress(&city_with(Some(Value::Bool(true))), "k"));
        assert!(is_fortress(&city_with(Some(Value::Int(1))), "k"));
        assert!(!is_fortress(&city_with(Some(Value::Bool(false))), "k"));
        assert!(!is_fortress(&city_with(Some(Value::Int(0))), "k"));
        assert!(!is_fortress(&city_with(None), "k"));
        assert!(!is_fortress(&city_with(Some(Value::Bool(true))), ""));
    }
}
