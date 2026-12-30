//! The neutral player's rules (T-064; WLD-39 to WLD-42, WLD-43 in part, AI-04; design to
//! design). Two accumulators (raiders and monsters) gain a die each turn. A raider party leaves a
//! neutral city with a garrison; a monster stack leaves an intact lair from turn 50. Numbers come
//! from `ruleConstants`, the unit records and the site and city records; none is hard-coded.
//!
//! One phase runs all of it: `core:neutral`, installed with [`install_neutral_phase`] from a
//! [`NeutralContent`] the caller built. It draws only from the `neutral` stream. The phase also
//! walks owner-less stacks one square along the cheapest path toward the nearest wizard's city on their landmass (T-064a3,
//! [`walk`]). Not here yet (T-064a): the neutral seat in the AI window. Neutral city growth is in
//! the city phase (T-064a1, design).

use alloc::collections::{BTreeMap, BTreeSet, BinaryHeap};
use alloc::string::String;
use alloc::sync::Arc;
use alloc::vec::Vec;
use core::cmp::Reverse;

use mysteries_core::battle;
use mysteries_core::conquest::FANTASTIC_KEY;
use mysteries_core::phase::PhaseEvents;
use mysteries_core::portal::CLEARED;
use mysteries_core::state::{BattleKind, Components, GameState, MetaWriter, RuleProfile, Unit};
use mysteries_core::{transport, units, Reject, Tx};
use mysteries_map::TileRef;
use mysteries_std::ids::{UnitId, WizardId};
use mysteries_std::value::Value;

use crate::capacity::UnitCapacity;
use crate::encounter::{self, Creature};
use crate::encounter_sites::REALM_KEY;
use crate::experience::LEVEL;
use crate::phase::city_owner;
use crate::setup::{BUILDINGS, FORTRESS, POPULATION, UNIT_TYPE};
use crate::site_mapgen::KIND_KEY;
use crate::world_mapgen::{landmass_labels, plane_of, PLANE_KEY};

/// The neutral phase: accumulators, raids, monster stacks and the garrison disband (WLD-39 to
/// WLD-43, in part).
pub const NEUTRAL: &str = "core:neutral";
/// The raider accumulator (WLD-39), in `Meta::accumulators`.
pub const RAIDER_ACC: &str = "core:raiders";
/// The monster accumulator (WLD-41), in `Meta::accumulators`.
pub const MONSTER_ACC: &str = "core:monsters";

/// The RNG stream the neutral player draws from.
pub const NEUTRAL_STREAM: &str = "neutral";
const NEUTRAL_KEY: u64 = 0;

/// Named integers the neutral phase reads (`ruleConstants`, key names in brackets).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NeutralConstants {
    /// The raider accumulator resets and raids at this value or more (`neutralRaiderThreshold`).
    pub raider_threshold: i64,
    /// Added to the monster accumulator when a raid fails (`neutralRaiderFailMonsters`).
    pub raider_fail_monsters: i64,
    /// The monster threshold before the difficulty step (`neutralMonsterThreshold`).
    pub monster_threshold: i64,
    /// Taken off the monster threshold per difficulty index (`neutralMonsterStep`).
    pub monster_step: i64,
    /// From this turn on, a monster reset makes a stack (`neutralMonsterTurn`).
    pub monster_turn: u32,
    /// A raid party is the garrison × d / this (`neutralRaiderDivisor`).
    pub raider_divisor: i64,
    /// One garrison unit leaves per this many raiders (`neutralUnitsPerRaider`).
    pub units_per_raider: i64,
    /// A monster budget is (roll + roll) × turn / this (`neutralBudgetDivisor`).
    pub budget_divisor: i64,
    /// The plane whose raids are halved before `lunarius_until` (`neutralLunariusPlane`).
    pub lunarius_plane: u8,
    pub lunarius_until: u32,
    /// A raid is halved × `fortress_raiders_num` / `fortress_raiders_den` when an AI fortress shares
    /// the landmass (`neutralFortressRaidersNum`, `neutralFortressRaidersDen`).
    pub fortress_raiders_num: i64,
    pub fortress_raiders_den: i64,
    /// The same for monster budgets (`neutralFortressMonstersNum`, `neutralFortressMonstersDen`).
    pub fortress_monsters_num: i64,
    pub fortress_monsters_den: i64,
    /// Tries a raid makes to find a square before it fails (`neutralTries`, WLD-39).
    pub tries: u32,
    /// A raider is Recruit up to this turn (`neutralRaiderRecruitUntil`, WLD-40).
    pub raider_recruit_until: u32,
    /// Regular up to this turn (`neutralRaiderRegularUntil`), then Veteran up to the next key.
    pub raider_regular_until: u32,
    /// Veteran up to this turn (`neutralRaiderVeteranUntil`), Elite after (WLD-40).
    pub raider_veteran_until: u32,
}

/// A `ruleConstants` key the neutral phase needs and the table lacks.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct MissingNeutralConstant(pub &'static str);

impl NeutralConstants {
    /// Reads the constants from a `ruleConstants` table. Every key is required; a divisor must be
    /// above zero.
    pub fn from_values(
        values: &BTreeMap<String, i64>,
    ) -> Result<NeutralConstants, MissingNeutralConstant> {
        let get = |key: &'static str| values.get(key).copied().ok_or(MissingNeutralConstant(key));
        let positive = |key: &'static str| {
            let v = get(key)?;
            if v <= 0 {
                return Err(MissingNeutralConstant(key));
            }
            Ok(v)
        };
        let turn =
            |key: &'static str| u32::try_from(get(key)?).map_err(|_| MissingNeutralConstant(key));
        Ok(NeutralConstants {
            raider_threshold: get("neutralRaiderThreshold")?,
            raider_fail_monsters: get("neutralRaiderFailMonsters")?,
            monster_threshold: get("neutralMonsterThreshold")?,
            monster_step: get("neutralMonsterStep")?,
            monster_turn: turn("neutralMonsterTurn")?,
            raider_divisor: positive("neutralRaiderDivisor")?,
            units_per_raider: positive("neutralUnitsPerRaider")?,
            budget_divisor: positive("neutralBudgetDivisor")?,
            lunarius_plane: u8::try_from(get("neutralLunariusPlane")?)
                .map_err(|_| MissingNeutralConstant("neutralLunariusPlane"))?,
            lunarius_until: turn("neutralLunariusUntil")?,
            fortress_raiders_num: get("neutralFortressRaidersNum")?,
            fortress_raiders_den: positive("neutralFortressRaidersDen")?,
            fortress_monsters_num: get("neutralFortressMonstersNum")?,
            fortress_monsters_den: positive("neutralFortressMonstersDen")?,
            tries: turn("neutralTries")?,
            raider_recruit_until: turn("neutralRaiderRecruitUntil")?,
            raider_regular_until: turn("neutralRaiderRegularUntil")?,
            raider_veteran_until: turn("neutralRaiderVeteranUntil")?,
        })
    }
}

/// What the neutral phase reads from content, built by the caller.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NeutralContent {
    pub constants: NeutralConstants,
    /// The difficulty index d, 0 (Intro) to 4 (Impossible) (WLD-39 to WLD-42).
    pub difficulty: u32,
    /// The terrain code that is not land.
    pub ocean: u8,
    /// Unit records a raid may not copy: ships and settlers (WLD-40). The core Clansfolk bug is the
    /// flag `core.lair-garrison-copies-no-clansfolk`, read by [`eligible_types`].
    pub raider_excluded: Vec<String>,
    /// Site kinds that are lairs (WLD-41): an intact site of one of these kinds holds monsters.
    pub lair_kinds: Vec<String>,
    /// The Life realm: a lair it guards is never picked (WLD-41).
    pub life_realm: String,
    /// The realm of normal units: a lair it guards sends Death creatures (WLD-42).
    pub normal_realm: String,
    /// The Death realm.
    pub death_realm: String,
    /// Every unit record with its realm and cost. Stacks are drawn from these; the garrison's
    /// cheapest unit is disbanded first (WLD-43).
    pub units: Vec<Creature>,
    /// Buildings that raise a neutral city's garrison limit, by ID: the amount (WLD-43).
    pub support: BTreeMap<String, i64>,
    /// The unit table's limit and refusal thresholds. A raider or monster is refused
    /// one at a time, so a stack can come out partial.
    pub unit_capacity: UnitCapacity,
}

/// Registers the neutral phase on a game's state. Call it with the base ruleset.
pub fn install_neutral_phase(state: &mut GameState, content: NeutralContent) {
    let content = Arc::new(content);
    state
        .phase_rules_mut()
        .register_events(NEUTRAL, move |tx| neutral_phase(tx, &content));
}

fn neutral_phase(tx: &mut Tx, c: &NeutralContent) -> Result<PhaseEvents, Reject> {
    let k = &c.constants;
    let d = i64::from(c.difficulty);
    let lands = Lands::read(tx.state(), c.ocean);

    // Raiders (WLD-39): gain 1d(d + 1); at the threshold the accumulator resets and a party tries
    // to leave. A failed try adds to the monsters (WLD-40).
    let gain = die(tx, c.difficulty + 1);
    let raiders = accumulator(tx.state(), RAIDER_ACC) + i64::from(gain);
    if raiders >= k.raider_threshold {
        set_accumulator(tx, RAIDER_ACC, 0);
        if !raid(tx, c, &lands) {
            let monsters = accumulator(tx.state(), MONSTER_ACC) + k.raider_fail_monsters;
            set_accumulator(tx, MONSTER_ACC, monsters);
        }
    } else {
        set_accumulator(tx, RAIDER_ACC, raiders);
    }

    // Monsters (WLD-41): gain 1d(d + 1); the threshold falls with difficulty. From turn 50 a reset
    // sends a stack from a lair; earlier it only resets.
    let gain = die(tx, c.difficulty + 1);
    let monsters = accumulator(tx.state(), MONSTER_ACC) + i64::from(gain);
    let threshold = k.monster_threshold - k.monster_step * d;
    if monsters >= threshold {
        set_accumulator(tx, MONSTER_ACC, 0);
        if tx.state().meta().turn >= k.monster_turn {
            rampage(tx, c, &lands);
        }
    } else {
        set_accumulator(tx, MONSTER_ACC, monsters);
    }

    let events = walk(tx, &lands)?;
    disband(tx, c);
    Ok(events)
}

/// The neutral client's walk (WLD-39, AI-04): every owner-less stack off a neutral city or site
/// moves one square along the shortest land path toward the nearest wizard's city on its landmass.
/// A stack that steps onto a wizard's city or unit square stops there and fights the owner's
/// garrison/units there; with no city garrison it enters the city. A stack that meets a
/// neutral city, site, or another neutral stack does not fight. Units are read in ID order and each
/// moves from the square it stood on before this step, so the result depends only on the state.
/// Draws no dice.
fn walk(tx: &mut Tx, lands: &Lands) -> Result<PhaseEvents, Reject> {
    let mut events = Vec::new();
    let state = tx.state();
    let max_stack = usize::from(state.ruleset().max_stack);
    let points = state.ruleset().move_points;
    let mut targets: BTreeMap<(u8, u16, u16), WizardId> = BTreeMap::new();
    let mut neutral_squares: BTreeSet<(u8, u16, u16)> = BTreeSet::new();
    for (_, city) in state.cities.iter() {
        let tile = tile_of(city.x, city.y, plane_of(&city.c));
        match city_owner(city) {
            Some(owner) => {
                targets.insert(square(tile), owner);
            }
            None => {
                neutral_squares.insert(square(tile));
            }
        }
    }
    // Site guardians (lairs, nodes, towers) stay on their site rather than walking out ().
    for (_, site) in state.sites.iter() {
        neutral_squares.insert((site.plane, site.x, site.y));
    }
    let mut wizard_units: BTreeMap<(u8, u16, u16), WizardId> = BTreeMap::new();
    for (_, u) in state.units.iter() {
        if let Some(owner) = u.owner {
            let sq = (plane_of(&u.c), u.x, u.y);
            if !targets.contains_key(&sq) {
                wizard_units.entry(sq).or_insert(owner);
            }
        }
    }
    let ids: Vec<UnitId> = state
        .units
        .iter()
        .filter(|(_, u)| u.owner.is_none())
        .map(|(id, _)| *id)
        .collect();
    for id in ids {
        let Some(unit) = tx.state().units.get(&id) else {
            continue;
        };
        let at = tile_of(unit.x, unit.y, plane_of(&unit.c));
        if neutral_squares.contains(&square(at)) || battle::engaged(tx.state(), id) {
            continue;
        }
        let profile = transport::profile_of(tx.state(), unit);
        let mut left = points;
        let mut here = at;
        // Each step spends its terrain cost; the walk stops when the next step costs more than
        // the points left (WLD-39). The stack cap is read from the live unit counts.
        let walk_targets = WalkTargets {
            cities: &targets,
            units: &wizard_units,
            neutral: &neutral_squares,
        };
        while let Some(next) =
            first_step(tx.state(), lands, here, &walk_targets, profile, max_stack)
        {
            let Some(cost) = units::move_cost(tx.state(), profile, next) else {
                break;
            };
            if u16::from(cost) > left {
                break;
            }
            left -= u16::from(cost);
            here = next;
            tx.update::<Unit, _>(&id, |u| {
                u.x = next.x;
                u.y = next.y;
                u.moves_left = left;
            });
            // A walker that steps onto a wizard's city or unit stops there and fights (design, ).
            if targets.contains_key(&square(next)) || wizard_units.contains_key(&square(next)) {
                break;
            }
        }
        let (kind, owner) = if let Some(&owner) = targets.get(&square(here)) {
            (BattleKind::City, owner)
        } else if let Some(&owner) = wizard_units.get(&square(here)) {
            (BattleKind::Field, owner)
        } else {
            continue;
        };
        let defenders: Vec<UnitId> = tx
            .state()
            .units
            .iter()
            .filter(|(_, u)| u.owner == Some(owner) && tile_of(u.x, u.y, plane_of(&u.c)) == here)
            .map(|(id, _)| *id)
            .collect();
        if !defenders.is_empty() {
            events.extend(battle::start(
                tx,
                here,
                kind,
                (Some(owner), defenders),
                (None, alloc::vec![id]),
            )?);
        } else if kind == BattleKind::City && tx.state().ruleset().conquest.is_some() {
            // A raider that steps into an undefended wizard city takes it for the neutral player
            // (T-823, ): before, it walked past a city nothing defended. Without conquest
            // rules there is nothing to take it with, and the raider simply stands on the square.
            if let Some(city) = mysteries_core::conquest::city_at(tx.state(), here) {
                events.extend(mysteries_core::conquest::neutral_take(tx, city)?);
            }
        }
    }
    Ok(events)
}

struct WalkTargets<'a> {
    cities: &'a BTreeMap<(u8, u16, u16), WizardId>,
    units: &'a BTreeMap<(u8, u16, u16), WizardId>,
    neutral: &'a BTreeSet<(u8, u16, u16)>,
}

/// The first square on the cheapest land path from `from` to a square in `targets.cities`, found
/// by Dijkstra over the terrain cost of each entered square (WLD-39). Costs are the profile's
/// move costs, so a longer route over cheap ground beats a shorter one over costly ground. Ties
/// are broken by the tile order, so the result depends only on the state. A square is entered
/// only when it has a move cost for `profile` and holds fewer than `max_stack` units. `None` when
/// no target is reachable on the landmass.
fn first_step(
    state: &GameState,
    lands: &Lands,
    from: TileRef,
    targets: &WalkTargets<'_>,
    profile: &str,
    max_stack: usize,
) -> Option<TileRef> {
    let label = lands.label(from);
    if label == 0 {
        return None;
    }
    let entry_cost = |n: TileRef| -> Option<u32> {
        if lands.label(n) != label {
            return None;
        }
        if targets.neutral.contains(&square(n)) {
            return None;
        }
        if targets.cities.contains_key(&square(n)) || targets.units.contains_key(&square(n)) {
            // A wizard's city or unit square is entered to fight, unless a battle is on it already.
            if engaged_on(state, n) {
                return None;
            }
        } else if units_on(state, n) >= max_stack {
            return None;
        }
        units::move_cost(state, profile, n).map(u32::from)
    };
    let mut best: BTreeMap<(u8, u16, u16), u32> = BTreeMap::new();
    best.insert(square(from), 0);
    // Heap entries: cost so far, the square, and the first step taken from `from`.
    let mut heap: BinaryHeap<Reverse<(u32, TileRef, Option<TileRef>)>> = BinaryHeap::new();
    heap.push(Reverse((0, from, None)));
    while let Some(Reverse((dist, t, first))) = heap.pop() {
        if best.get(&square(t)).is_some_and(|&b| dist > b) {
            continue;
        }
        if t != from && targets.cities.contains_key(&square(t)) {
            return first;
        }
        for n in state.map.neighbours(t) {
            let Some(cost) = entry_cost(n) else {
                continue;
            };
            let next = dist + cost;
            if best.get(&square(n)).is_none_or(|&b| next < b) {
                best.insert(square(n), next);
                let step = if t == from { Some(n) } else { first };
                heap.push(Reverse((next, n, step)));
            }
        }
    }
    None
}

/// Whether a unit on `t` is in a battle.
fn engaged_on(state: &GameState, t: TileRef) -> bool {
    state
        .units
        .iter()
        .any(|(id, u)| tile_of(u.x, u.y, plane_of(&u.c)) == t && battle::engaged(state, *id))
}

/// How many units stand on a square.
fn units_on(state: &GameState, t: TileRef) -> usize {
    state
        .units
        .iter()
        .filter(|(_, u)| tile_of(u.x, u.y, plane_of(&u.c)) == t)
        .count()
}

/// A raid (WLD-39, WLD-40): a neutral city with a garrison, on a landmass with a wizard's city,
/// sends a party onto a free land square next to it. Returns whether a party left.
fn raid(tx: &mut Tx, c: &NeutralContent, lands: &Lands) -> bool {
    let state = tx.state();
    let taken = squares_taken(state);
    let mut cities: Vec<TileRef> = Vec::new();
    for (_, city) in state.cities.iter() {
        if city_owner(city).is_some() {
            continue;
        }
        let tile = tile_of(city.x, city.y, plane_of(&city.c));
        if !lands.has_wizard(tile) {
            continue;
        }
        if eligible_types(state, &garrison(state, tile), c).is_empty() {
            continue;
        }
        cities.push(tile);
    }
    for _ in 0..c.constants.tries {
        if cities.is_empty() {
            break;
        }
        let city = cities[pick(tx, cities.len())];
        let neighbours = tx.state().map.neighbours(city);
        if neighbours.is_empty() {
            continue;
        }
        let to = neighbours[pick(tx, neighbours.len())];
        if lands.label(to) == 0 || taken.contains(&square(to)) {
            continue;
        }
        let garrison_units = garrison(tx.state(), city);
        let types = eligible_types(tx.state(), &garrison_units, c);
        let size = party_size(garrison_units.len(), city, lands, c, tx.state().meta().turn);
        let mut kinds: Vec<String> = Vec::new();
        for _ in 0..size {
            kinds.push(types[pick(tx, types.len())].clone());
        }
        let level = raider_level(tx.state().meta().turn, &c.constants);
        for kind in kinds {
            if !c.unit_capacity.admits(tx.state().units.len(), None) {
                break;
            }
            create_unit(tx, to, &kind, Some(level), false);
        }
        let leave = (size / c.constants.units_per_raider.max(1) as usize).min(garrison_units.len());
        for (id, _) in garrison_units.iter().take(leave) {
            mysteries_core::transport::lose(tx, *id);
        }
        return true;
    }
    false
}

/// A raid party's size (WLD-40): garrison × d / 6, × 2/3 with an AI fortress on the landmass,
/// halved on Lunarius before its turn; at least one.
fn party_size(
    garrison: usize,
    city: TileRef,
    lands: &Lands,
    c: &NeutralContent,
    turn: u32,
) -> usize {
    let k = &c.constants;
    let mut n = garrison as i64 * i64::from(c.difficulty) / k.raider_divisor;
    if lands.has_ai_fortress(city) {
        n = n * k.fortress_raiders_num / k.fortress_raiders_den;
    }
    if city.plane == k.lunarius_plane && turn < k.lunarius_until {
        n /= 2;
    }
    usize::try_from(n.max(1)).unwrap_or(1)
}

/// A monster stack (WLD-41, WLD-42): a random intact lair, on a landmass with a wizard's city and
/// not guarded by Life, sends a stack of its realm's creatures onto a free square next to it.
/// Human planes are preferred. Writes nothing when no lair qualifies or no creature is affordable.
fn rampage(tx: &mut Tx, c: &NeutralContent, lands: &Lands) {
    let state = tx.state();
    let mut lairs: Vec<(TileRef, String)> = Vec::new();
    for (_, site) in state.sites.iter() {
        let kind = text(site.c.get(KIND_KEY));
        if !kind.is_some_and(|k| c.lair_kinds.iter().any(|l| l == k)) {
            continue;
        }
        if matches!(site.c.get(CLEARED), Some(Value::Bool(true))) {
            continue;
        }
        let Some(realm) = text(site.c.get(REALM_KEY)) else {
            continue;
        };
        if realm == c.life_realm {
            continue;
        }
        let tile = tile_of(site.x, site.y, site.plane);
        if lands.has_wizard(tile) {
            lairs.push((tile, String::from(realm)));
        }
    }
    if lairs.is_empty() {
        return;
    }
    let preferred: Vec<(TileRef, String)> = lairs
        .iter()
        .filter(|(t, _)| lands.human_planes.contains(&t.plane))
        .cloned()
        .collect();
    let pool = if preferred.is_empty() {
        lairs
    } else {
        preferred
    };
    let (lair, realm) = pool[pick(tx, pool.len())].clone();
    let realm = if realm == c.normal_realm {
        c.death_realm.clone()
    } else {
        realm
    };

    let k = &c.constants;
    let d = c.difficulty;
    let roll = u64::from(die(tx, d + 1)) + u64::from(die(tx, d + 1));
    let mut budget = roll * u64::from(tx.state().meta().turn) / k.budget_divisor as u64;
    if lands.has_ai_fortress(lair) {
        budget = budget * k.fortress_monsters_num as u64 / k.fortress_monsters_den as u64;
    }
    let pool: Vec<Creature> = c
        .units
        .iter()
        .filter(|u| u.realm == realm)
        .cloned()
        .collect();
    let groups = {
        let mut roll = |sides: u32| tx.draw_die(NEUTRAL_STREAM, NEUTRAL_KEY, sides);
        encounter::guardian_groups(budget, &pool, &mut roll)
    };
    if groups.is_empty() {
        return;
    }
    let taken = squares_taken(tx.state());
    let free: Vec<TileRef> = tx
        .state()
        .map
        .neighbours(lair)
        .into_iter()
        .filter(|t| lands.label(*t) != 0 && !taken.contains(&square(*t)))
        .collect();
    if free.is_empty() {
        return;
    }
    let to = free[pick(tx, free.len())];
    for group in &groups {
        for _ in 0..group.count {
            if !c.unit_capacity.admits(tx.state().units.len(), None) {
                return;
            }
            create_unit(tx, to, &group.creature, None, true);
        }
    }
}

/// Each neutral city's garrison above its population (plus what its buildings support) is
/// disbanded, cheapest unit first, until it fits (WLD-43).
fn disband(tx: &mut Tx, c: &NeutralContent) {
    let state = tx.state();
    let mut limits: Vec<(TileRef, usize)> = Vec::new();
    for (_, city) in state.cities.iter() {
        if city_owner(city).is_some() {
            continue;
        }
        let tile = tile_of(city.x, city.y, plane_of(&city.c));
        let pop = match city.c.get(POPULATION) {
            Some(Value::Int(n)) => *n,
            _ => 0,
        };
        let support: i64 = match city.c.get(BUILDINGS) {
            Some(Value::List(items)) => items
                .iter()
                .filter_map(|item| text(Some(item)))
                .filter_map(|id| c.support.get(id))
                .sum(),
            _ => 0,
        };
        limits.push((tile, usize::try_from((pop + support).max(0)).unwrap_or(0)));
    }
    for (tile, limit) in limits {
        loop {
            let garrison_units = garrison(tx.state(), tile);
            if garrison_units.len() <= limit {
                break;
            }
            let cheapest = garrison_units
                .iter()
                .min_by_key(|(id, kind)| (unit_cost(c, kind), *id))
                .map(|(id, _)| *id);
            let Some(id) = cheapest else {
                break;
            };
            mysteries_core::transport::lose(tx, id);
        }
    }
}

fn unit_cost(c: &NeutralContent, kind: &str) -> u32 {
    c.units.iter().find(|u| u.id == kind).map_or(0, |u| u.cost)
}

/// The unit records core never lets a raid copy: Clansfolk Spearmen and Swordsmen (WLD-40, option
/// `core.lair-garrison-copies-no-clansfolk`).
pub const CLANSFOLK_RAIDERS: [&str; 2] = [
    "core:unit/clansfolk-spearmen",
    "core:unit/clansfolk-swordsmen",
];

/// The unit types a raid may copy from a garrison, each once, in ID order.
pub fn eligible_types(
    _state: &GameState,
    garrison_units: &[(UnitId, String)],
    c: &NeutralContent,
) -> Vec<String> {
    let set: BTreeSet<&String> = garrison_units
        .iter()
        .map(|(_, kind)| kind)
        .filter(|kind| !c.raider_excluded.iter().any(|x| x == *kind))
        .collect();
    set.into_iter().cloned().collect()
}

/// The owner-less units on a city's square, in ID order, with their types.
fn garrison(state: &GameState, tile: TileRef) -> Vec<(UnitId, String)> {
    state
        .units
        .iter()
        .filter(|(_, u)| u.owner.is_none() && u.x == tile.x && u.y == tile.y)
        .filter(|(_, u)| plane_of(&u.c) == tile.plane)
        .filter_map(|(id, u)| text(u.c.get(UNIT_TYPE)).map(|k| (*id, String::from(k))))
        .collect()
}

/// Every square holding a city or a unit, as `(plane, x, y)`.
fn squares_taken(state: &GameState) -> BTreeSet<(u8, u16, u16)> {
    let mut taken = BTreeSet::new();
    for (_, city) in state.cities.iter() {
        taken.insert((plane_of(&city.c), city.x, city.y));
    }
    for (_, unit) in state.units.iter() {
        taken.insert((plane_of(&unit.c), unit.x, unit.y));
    }
    taken
}

/// A raider's unit level index (WLD-40): 0 Recruit up to its turn, 1 Regular, 2 Veteran, then 3
/// Elite. The bands are inclusive at their end turn.
fn raider_level(turn: u32, k: &NeutralConstants) -> i64 {
    if turn <= k.raider_recruit_until {
        0
    } else if turn <= k.raider_regular_until {
        1
    } else if turn <= k.raider_veteran_until {
        2
    } else {
        3
    }
}

/// Creates an owner-less unit. A raider passes its level, which the experience rules read from
/// the `LEVEL` component; monsters pass none and keep their XP level. A rampaging
/// monster passes `fantastic`, which the city battle reads for the rampage bonus (T-148).
fn create_unit(tx: &mut Tx, at: TileRef, kind: &str, level: Option<i64>, fantastic: bool) {
    let mut c = Components::new();
    c.insert(String::from(UNIT_TYPE), Value::Text(String::from(kind)));
    c.insert(String::from(PLANE_KEY), Value::Int(i64::from(at.plane)));
    if let Some(level) = level {
        c.insert(String::from(LEVEL), Value::Int(level));
    }
    if fantastic {
        c.insert(String::from(FANTASTIC_KEY), Value::Bool(true));
    }
    let moves_left = mysteries_core::units::record_move_points(tx.state(), &c);
    tx.create_unit(Unit {
        x: at.x,
        y: at.y,
        c,
        owner: None,
        moves_left,
    });
}

/// Landmass labels of every plane and where the wizards stand (WLD-39, WLD-41, WLD-42), read once
/// per phase.
struct Lands {
    /// Each plane's width and labels (0 is ocean).
    planes: BTreeMap<u8, (u16, Vec<u32>)>,
    /// `(plane, label)` of every landmass with a wizard's city.
    wizard: BTreeSet<(u8, u32)>,
    /// `(plane, label)` of every landmass with an AI wizard's fortress.
    fortress: BTreeSet<(u8, u32)>,
    /// The planes with a human wizard's city.
    human_planes: BTreeSet<u8>,
}

impl Lands {
    fn read(state: &GameState, ocean: u8) -> Lands {
        let mut lands = Lands {
            planes: BTreeMap::new(),
            wizard: BTreeSet::new(),
            fortress: BTreeSet::new(),
            human_planes: BTreeSet::new(),
        };
        for plane in &state.map.planes {
            let labels = landmass_labels(state, plane, ocean);
            lands.planes.insert(plane.id, (plane.width, labels));
        }
        for (_, city) in state.cities.iter() {
            let Some(owner) = city_owner(city) else {
                continue;
            };
            let tile = tile_of(city.x, city.y, plane_of(&city.c));
            let profile = state.wizards.get(&owner).map(|w| w.rule_profile);
            let label = lands.label(tile);
            if label == 0 {
                continue;
            }
            lands.wizard.insert((tile.plane, label));
            if profile == Some(RuleProfile::Ai)
                && mysteries_core::cities::is_fortress(city, FORTRESS)
            {
                lands.fortress.insert((tile.plane, label));
            }
            if profile == Some(RuleProfile::Human) {
                lands.human_planes.insert(tile.plane);
            }
        }
        lands
    }

    /// The landmass label of a square; 0 is ocean or off the map.
    fn label(&self, t: TileRef) -> u32 {
        match self.planes.get(&t.plane) {
            Some((width, labels)) => labels
                .get(usize::from(t.y) * usize::from(*width) + usize::from(t.x))
                .copied()
                .unwrap_or(0),
            None => 0,
        }
    }

    fn has_wizard(&self, t: TileRef) -> bool {
        let label = self.label(t);
        label != 0 && self.wizard.contains(&(t.plane, label))
    }

    fn has_ai_fortress(&self, t: TileRef) -> bool {
        let label = self.label(t);
        label != 0 && self.fortress.contains(&(t.plane, label))
    }
}

/// One die roll of the neutral stream: `1..=sides`.
fn die(tx: &mut Tx, sides: u32) -> u32 {
    tx.draw_die(NEUTRAL_STREAM, NEUTRAL_KEY, sides)
}

/// A random index below `len` (`len` at least one), from the neutral stream.
fn pick(tx: &mut Tx, len: usize) -> usize {
    die(tx, u32::try_from(len).unwrap_or(u32::MAX)) as usize - 1
}

fn accumulator(state: &GameState, key: &str) -> i64 {
    state.meta().accumulators.get(key).copied().unwrap_or(0)
}

fn set_accumulator(tx: &mut Tx, key: &str, value: i64) {
    let mut all = tx.state().meta().accumulators.clone();
    all.insert(String::from(key), value);
    MetaWriter::new(tx, ()).set_accumulators(all);
}

fn tile_of(x: u16, y: u16, plane: u8) -> TileRef {
    TileRef { plane, x, y }
}

fn square(t: TileRef) -> (u8, u16, u16) {
    (t.plane, t.x, t.y)
}

fn text(v: Option<&Value>) -> Option<&str> {
    match v {
        Some(Value::Text(t)) => Some(t.as_str()),
        _ => None,
    }
}
