//! Transport ships and water movement (T-075; UNT-09; design, design).
//!
//! A unit record names its movement profile and carry capacity in the ruleset (`unit_movement`).
//! A ship (a sailing record with a capacity) carries land units: a land unit boards by moving onto
//! the ship's tile from adjacent land, and unloads by moving from the ship's tile onto adjacent
//! land. A carried unit keeps the ship's tile and its points, and holds the ship's ID in the
//! `TRANSPORT` component. Moving a ship moves its passengers with it. Losing a ship loses the
//! passengers that neither swim nor fly.
//!
//! The rules here read state and write through `Tx`; the move checks and the step costs stay in
//! `units.rs`, which calls them.

use alloc::vec::Vec;

use mysteries_map::TileRef;
use mysteries_std::ids::{UnitId, WizardId};
use mysteries_std::value::Value;

use crate::battle;
use crate::state::{Enchantment, GameState, TargetRef, Unit, UnitWriter};
use crate::tx::Tx;
use crate::units::{drop_unit_streams, place, tile_of, WALKING};
use crate::Reject;
use mysteries_std::ids::EnchId;

/// The movement profile of ships. Its costs come from the ruleset's cost table, as walking does.
pub const SAILING: &str = "sailing";

/// The profile of a walking stack that has a Forester unit (WLD-06, T-126e3): the walking costs,
/// but forest costs 1 MP. Its costs come from the ruleset's cost table.
pub const FORESTER: &str = "forester";

/// The profile of a walking stack that has a Mountaineer unit (WLD-06): the walking costs, but
/// hills and mountains cost 1 MP. Its costs come from the ruleset's cost table.
pub const MOUNTAINEER: &str = "mountaineer";

/// Combined profile when a walking stack includes both Forester and Mountaineer units.
pub const FORESTER_MOUNTAINEER: &str = "forester_mountaineer";

/// The profiles of units that survive a ship's loss at sea.
pub const SWIMMING: &str = "swimming";
pub const FLYING: &str = "flying";

/// The profile of a walking stack that has a unit with Pathfinding (T-820): the walking terrain
/// costs one half point. Its costs come from the ruleset's cost table.
pub const PATHFINDING: &str = "pathfinding";

/// The component a carried unit keeps: the ID of the ship it is aboard, an integer. Absent: the
/// unit is not carried.
pub const TRANSPORT: &str = "core:unit/transport";

/// The unit record of a unit, if it has a type (`unit_type_key`).
fn record_of<'a>(s: &GameState, unit: &'a Unit) -> Option<&'a str> {
    match unit.c.get(s.ruleset().unit_type_key.as_str()) {
        Some(Value::Text(record)) => Some(record.as_str()),
        _ => None,
    }
}

/// The unit's movement record, if its type has one in the ruleset.
fn movement_of<'a>(s: &'a GameState, unit: &Unit) -> Option<&'a crate::ruleset::UnitMovement> {
    let record = record_of(s, unit)?;
    s.ruleset().unit_movement.get(record)
}

/// The movement profile a unit walks or sails with (`walking` when its record names none). A
/// flying or swimming record keeps its profile, so patrols and scatter read the water correctly.
pub fn profile_of(s: &GameState, unit: &Unit) -> &'static str {
    match movement_of(s, unit).map(|m| m.profile.as_str()) {
        Some(SAILING) => SAILING,
        Some(FLYING) => FLYING,
        Some(SWIMMING) => SWIMMING,
        _ => WALKING,
    }
}

/// The movement profile of a unit record, read from the ruleset (`walking` when it names none).
/// A spawn types its unit with a record before any unit exists, so its profile is read here (T-156).
pub fn profile_of_record(s: &GameState, record: &str) -> &'static str {
    match s.ruleset().unit_movement.get(record) {
        Some(m) if m.profile == SAILING => SAILING,
        Some(m) if m.profile == FLYING => FLYING,
        Some(m) if m.profile == SWIMMING => SWIMMING,
        _ => WALKING,
    }
}

/// Whether `terrain` is water according to `costs`: sailing crosses it and walking cannot.
pub fn is_water_terrain(costs: &mysteries_map::path::CostTable, terrain: u8) -> bool {
    costs.cost(SAILING, terrain) != mysteries_map::path::IMPASSABLE
        && costs.cost(WALKING, terrain) == mysteries_map::path::IMPASSABLE
}

/// Whether `tile` is water: the sailing profile crosses it and walking cannot (ocean and sea,
/// design; CMB-14).
pub fn is_water(s: &GameState, tile: TileRef) -> bool {
    let Ok(index) = s.map.index(tile) else {
        return false;
    };
    let Some(terrain) = s.map.get(mysteries_map::LayerKey::Terrain, index) else {
        return false;
    };
    is_water_terrain(&s.ruleset().move_costs, terrain as u8)
}

/// Whether the unit is a ship: it sails and carries at least one unit.
pub fn is_ship(s: &GameState, id: UnitId) -> bool {
    s.units
        .get(&id)
        .is_some_and(|u| profile_of(s, u) == SAILING && capacity(s, u) > 0)
}

/// The number of land units the unit carries (zero for non-ships).
pub fn capacity(s: &GameState, unit: &Unit) -> u8 {
    movement_of(s, unit).map_or(0, |m| m.capacity)
}

/// The ability key of Non-Corporeal, which rides out a ship's loss like flying. The
/// core rules name it the same in `mysteries_rules_core::abilities`.
pub const NON_CORPOREAL: &str = "core:ability/non-corporeal";

/// Whether the unit survives its ship's loss: it swims or flies — by record or by enchantment
/// (Flight, Water Walking, Wind Walking) — or is Non-Corporeal.
pub fn survives_sinking(s: &GameState, id: UnitId, unit: &Unit) -> bool {
    if own_level(s, id.0, unit) >= 1 {
        return true;
    }
    crate::enchant::sum_on(s, crate::state::TargetRef::Unit(id), "unit:windWalking") > 0
        || has_ability(s, &[id.0], NON_CORPOREAL)
}

/// Whether the unit fights in an ocean battle (CMB-14): it sails, flies or swims on its own.
pub fn naval_combatant(s: &GameState, id: UnitId, unit: &Unit) -> bool {
    profile_of(s, unit) == SAILING || own_level(s, id.0, unit) >= 1
}

/// The ship a unit is aboard, if it is carried.
pub fn transported_by(unit: &Unit) -> Option<UnitId> {
    match unit.c.get(TRANSPORT) {
        Some(Value::Int(id)) => u32::try_from(*id).ok().map(UnitId),
        _ => None,
    }
}

/// The units aboard `ship`, in ID order.
pub fn passengers(s: &GameState, ship: UnitId) -> Vec<UnitId> {
    s.units
        .iter()
        .filter(|(_, u)| transported_by(u) == Some(ship))
        .map(|(id, _)| *id)
        .collect()
}

/// The stack a move carries: `ids` plus the units aboard any ship in `ids`, not repeated. The
/// passengers come after the named units, in ID order.
pub fn with_passengers(s: &GameState, ids: &[u32]) -> Vec<u32> {
    let mut out = ids.to_vec();
    for &id in ids {
        for passenger in passengers(s, UnitId(id)) {
            if !out.contains(&passenger.0) {
                out.push(passenger.0);
            }
        }
    }
    out
}

/// The profile a whole stack moves with. A stack with a ship sails: every other unit in it must
/// be aboard a ship in the stack. A stack with no ship walks. Ships that do not sail the stack
/// as ships would, so a ship with no passengers alone sails too.
pub fn stack_profile(s: &GameState, ids: &[u32]) -> Result<&'static str, Reject> {
    let mut sailing = false;
    for &id in ids {
        let unit = s.units.get(&UnitId(id)).ok_or(Reject::UnknownUnit(id))?;
        if profile_of(s, unit) == SAILING {
            sailing = true;
        }
    }
    if !sailing {
        return Ok(land_profile(s, ids));
    }
    for &id in ids {
        let unit = s.units.get(&UnitId(id)).ok_or(Reject::UnknownUnit(id))?;
        if profile_of(s, unit) == SAILING {
            continue;
        }
        match transported_by(unit) {
            Some(ship) if ids.contains(&ship.0) => {}
            _ => return Err(Reject::MixedStack),
        }
    }
    Ok(SAILING)
}

/// How a unit moves by itself: 0 walking, 1 swimming, 2 flying (T-820). Its record's movement or
/// an enchantment on it (Water Walking, Flight, or Non-corporeal) gives the level: Non-corporeal
/// moves at 1 MP per tile overland across all terrain including water, like flying.
fn own_level(s: &GameState, id: u32, unit: &Unit) -> u8 {
    let rule =
        |key: &str| crate::enchant::sum_on(s, crate::state::TargetRef::Unit(UnitId(id)), key) > 0;
    let record = match movement_of(s, unit).map(|m| m.profile.as_str()) {
        Some(FLYING) => 2,
        Some(SWIMMING) => 1,
        _ => 0,
    };
    let enchanted = if rule("unit:flying") {
        2
    } else if rule("unit:swimming")
        || crate::items::unit_holds_power(s, UnitId(id), "core:itemPower/water-walking")
    {
        1
    } else {
        0
    };
    let non_corporeal = if has_ability(s, &[id], s.ruleset().non_corporeal_ability.as_str())
        || crate::items::unit_holds_power(s, UnitId(id), "core:itemPower/wraithform")
    {
        2
    } else {
        0
    };
    let item_flight = if crate::items::unit_holds_power(s, UnitId(id), "core:itemPower/flight") {
        2
    } else {
        0
    };
    record.max(enchanted).max(non_corporeal).max(item_flight)
}

/// The profile a walking stack moves with (T-820): flying when every unit flies or any unit has
/// Wind Walking, swimming when every unit swims or flies, else walking (with Pathfinding or
/// Forester when a unit has them). A profile the cost table has no row for is skipped, so a ruleset
/// without a flying or swimming row keeps its stacks walking.
fn land_profile(s: &GameState, ids: &[u32]) -> &'static str {
    let rule = |id: u32, key: &str| {
        crate::enchant::sum_on(s, crate::state::TargetRef::Unit(UnitId(id)), key) > 0
    };
    let level = ids
        .iter()
        .filter_map(|id| s.units.get(&UnitId(*id)).map(|u| own_level(s, *id, u)))
        .min()
        .unwrap_or(0);
    // Innate Wind Walking () grants the stack the flying level like the enchantment.
    let wind_walk = ids.iter().any(|id| {
        rule(*id, "unit:windWalking") || has_ability(s, &[*id], &s.ruleset().wind_walking_ability)
    });
    let level = if wind_walk { 2 } else { level };
    let costs = &s.ruleset().move_costs;
    // Flying (level >= 2) crosses all terrain including ocean at 1 MP, so it must take priority
    // over land-only bonuses like Forester (e.g., Sprites have flying + forester) and
    // Mountaineer, which cannot enter water.
    if level >= 2 && costs.has_profile(FLYING) {
        return FLYING;
    }
    // Land bonuses (Pathfinding, Forester, Mountaineer) win over the swimming level,
    // so a swim stack with such a unit keeps its terrain bonus ().
    let pathfinding = ids.iter().any(|id| {
        rule(*id, "unit:pathfinding")
            || crate::items::unit_holds_power(s, UnitId(*id), "core:itemPower/pathfinding")
    }) || has_ability(s, ids, &s.ruleset().pathfinding_ability);
    let forester = has_forester(s, ids) && costs.has_profile(FORESTER);
    let mountaineer = has_mountaineer(s, ids) && costs.has_profile(MOUNTAINEER);
    if pathfinding && costs.has_profile(PATHFINDING) {
        return PATHFINDING;
    }
    if forester && mountaineer && costs.has_profile(FORESTER_MOUNTAINEER) {
        return FORESTER_MOUNTAINEER;
    }
    if forester {
        return FORESTER;
    }
    if mountaineer {
        return MOUNTAINEER;
    }
    if level >= 1 && costs.has_profile(SWIMMING) {
        return SWIMMING;
    }
    WALKING
}

/// Whether `unit` holds an equipped item whose power grants `ability`.
fn item_grants_ability(s: &GameState, unit: UnitId, ability: &str) -> bool {
    let power = match ability {
        "core:ability/swimming-sailing-flying" => "core:itemPower/flight",
        "core:ability/pathfinding" => "core:itemPower/pathfinding",
        NON_CORPOREAL => "core:itemPower/wraithform",
        "core:ability/merging" => "core:itemPower/meld",
        "core:ability/plane-shift-planar-travel" => "core:itemPower/planar-travel",
        _ => return false,
    };
    crate::items::unit_holds_power(s, unit, power)
}

/// Whether any unit of `ids` has `ability`, which the whole stack then shares.
pub fn has_ability(s: &GameState, ids: &[u32], ability: &str) -> bool {
    !ability.is_empty()
        && ids.iter().any(|id| {
            let unit_id = UnitId(*id);
            s.units
                .get(&unit_id)
                .and_then(|u| record_of(s, u))
                .and_then(|record| s.ruleset().unit_abilities.get(record))
                .is_some_and(|names| names.iter().any(|n| n == ability))
                || item_grants_ability(s, unit_id, ability)
        })
}

/// Whether any unit of `ids` has the Forester ability, which the whole stack then shares.
fn has_forester(s: &GameState, ids: &[u32]) -> bool {
    has_ability(s, ids, s.ruleset().forester_ability.as_str())
}

/// Whether any unit of `ids` has the Mountaineer ability, which the whole stack then shares.
fn has_mountaineer(s: &GameState, ids: &[u32]) -> bool {
    has_ability(s, ids, s.ruleset().mountaineer_ability.as_str())
}

/// The ship of `wizard` on `tile` that a walking stack may board, if there is one: a ship the
/// wizard owns, with no enemy or guardian on the tile. Boarding a ship that is not on the tile
/// is never offered. Of several ships on a tile, the one with the most free room is boarded (the
/// lowest ID on a tie).
pub fn boarding_ship(
    s: &GameState,
    wizard: WizardId,
    tile: TileRef,
) -> Result<Option<UnitId>, Reject> {
    if !battle::enemies_at(s, wizard, tile).is_empty() || !battle::guardians_at(s, tile).is_empty()
    {
        return Ok(None);
    }
    let free = |id: UnitId| {
        let carried = passengers(s, id).len();
        let holds = s.units.get(&id).map_or(0, |u| capacity(s, u));
        usize::from(holds).saturating_sub(carried)
    };
    Ok(battle::units_at(s, tile)
        .into_iter()
        .filter(|id| is_ship(s, *id) && s.units.get(id).and_then(|u| u.owner) == Some(wizard))
        .max_by_key(|id| (free(*id), core::cmp::Reverse(id.0))))
}

/// Refuses a boarding of `count` units into `ship` when the ship has no room left. Room is the
/// ship's capacity less the units already aboard.
pub fn check_room(s: &GameState, ship: UnitId, count: usize) -> Result<(), Reject> {
    let unit = s.units.get(&ship).ok_or(Reject::UnknownUnit(ship.0))?;
    let aboard = passengers(s, ship).len();
    let room = usize::from(capacity(s, unit)).saturating_sub(aboard);
    if count > room {
        return Err(Reject::TransportFull(ship.0));
    }
    Ok(())
}

/// Puts the units of a boarding on `ship`: each is carried, on the ship's tile, with `remaining`
/// moves left. The ship keeps its own movement points so boarding does not drain it.
pub fn board(tx: &mut Tx, ship: UnitId, stack: &[u32], remaining: u16) -> Result<(), Reject> {
    let tile = {
        let u = tx
            .state()
            .units
            .get(&ship)
            .ok_or(Reject::UnknownUnit(ship.0))?;
        tile_of(u)
    };
    for &id in stack {
        let mut writer = UnitWriter::new(tx, UnitId(id));
        place(&mut writer, tile);
        writer.set_component(TRANSPORT.into(), Value::Int(i64::from(ship.0)));
        writer.set_moves_left(remaining);
    }
    Ok(())
}

/// Clears the carried state of the units of a stack whose ship is not in the stack: they land
/// (or board another ship) with this move.
pub fn unload(tx: &mut Tx, stack: &[u32]) {
    for &id in stack {
        let ship = tx.state().units.get(&UnitId(id)).and_then(transported_by);
        if ship.is_some_and(|ship| !stack.contains(&ship.0)) {
            UnitWriter::new(tx, UnitId(id)).remove_component(TRANSPORT);
        }
    }
}

/// Moves every passenger of `ship` to `end`, with `points` each (the ship's points after a move).
/// A moved ship carries its passengers with it (UNT-09).
pub fn carry(tx: &mut Tx, ship: UnitId, end: TileRef, points: u16) {
    for passenger in passengers(tx.state(), ship) {
        let mut writer = UnitWriter::new(tx, passenger);
        place(&mut writer, end);
        writer.set_moves_left(points);
    }
}

/// Removes a unit that is lost (killed, disbanded or disbanded for gold). A ship takes down its
/// passengers that neither swim nor fly; the others stay on the ship's tile, no longer carried
///. Returns `false` when the unit is absent.
pub fn lose(tx: &mut Tx, id: UnitId) -> bool {
    lose_with_drowned(tx, id).is_some()
}

/// Removes a unit like [`lose`], returning `None` when the unit is absent or `Some(drowned)` with
/// the IDs of carried passengers that drowned when a transport sank.
pub fn lose_with_drowned(tx: &mut Tx, id: UnitId) -> Option<Vec<UnitId>> {
    lose_with_events(tx, id).map(|(drowned, _)| drowned)
}

/// The passengers a lost transport drowned, and the events of the loss.
pub type Loss = (Vec<UnitId>, Vec<(crate::EventKind, crate::Visibility)>);

/// Removes a unit like [`lose_with_drowned`], also returning any events emitted when returning
/// held hero items to a full vault.
pub fn lose_with_events(tx: &mut Tx, id: UnitId) -> Option<Loss> {
    tx.state().units.get(&id)?;
    let ship = is_ship(tx.state(), id);
    let mut stay = Vec::new();
    let mut drowned = Vec::new();
    if ship {
        for passenger in passengers(tx.state(), id) {
            let survives = tx
                .state()
                .units
                .get(&passenger)
                .is_some_and(|u| survives_sinking(tx.state(), passenger, u));
            if survives {
                stay.push(passenger);
            } else {
                drowned.push(passenger);
            }
        }
    }
    for passenger in stay {
        UnitWriter::new(tx, passenger).remove_component(TRANSPORT);
    }
    // A drowned unit leaves every encounter it entered with its stack (T-969).
    crate::encounter::close_for_units(tx, &drowned);
    crate::encounter::close_for_units(tx, &[id]);
    let mut item_events = Vec::new();
    for &passenger in &drowned {
        drop_unit_streams(tx, passenger);
        drop_enchantments_on(tx, passenger);
        tx.remove::<Unit>(&passenger);
        item_events.extend(crate::items::unequip_held_with_events(tx, passenger));
    }
    drop_unit_streams(tx, id);
    drop_enchantments_on(tx, id);
    tx.remove::<Unit>(&id);
    item_events.extend(crate::items::unequip_held_with_events(tx, id));
    Some((drowned, item_events))
}

/// Drops the enchantment rows that target `id`: a lost unit takes its enchantments with it, so no
/// row is left pointing at a unit that no longer exists (cleanup for T-162).
fn drop_enchantments_on(tx: &mut Tx, id: UnitId) {
    let doomed: Vec<EnchId> = tx
        .state()
        .enchantments
        .iter()
        .filter(|(_, e)| e.target == TargetRef::Unit(id))
        .map(|(eid, _)| *eid)
        .collect();
    for eid in doomed {
        tx.remove::<Enchantment>(&eid);
    }
}
