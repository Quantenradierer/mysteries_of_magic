//! Enchantments: persistent spells on a target (MAG-14, T-084).
//!
//! An enchantment is a row in `GameState::enchantments` with a caster. The caster pays its
//! `upkeep` in mana each turn and may cancel it with `Command::EnchCancel`. Upkeep is read from
//! the rows, not stored on the wizard, so a cancel stops it on the next turn with no second copy
//! to keep in step. The mana shortfall removal (ECO-13) lives in the core upkeep phase.

use alloc::vec::Vec;

use crate::handler::CommandHandler;
use crate::state::{GameState, TargetRef};
use crate::tx::Tx;
use crate::{Command, EventKind, Reject, Visibility};
use mysteries_std::ids::{EnchId, SeatId, WizardId};

/// The enchantments `wizard` cast, in ascending ID order.
pub fn cast_by(s: &GameState, wizard: WizardId) -> Vec<EnchId> {
    s.enchantments
        .iter()
        .filter(|(_, e)| e.caster == wizard)
        .map(|(id, _)| *id)
        .collect()
}

/// The mana per turn `wizard` pays for the enchantments it cast (MAG-14). Saturates at the
/// maximum, which no real game reaches.
pub fn mana_upkeep(s: &GameState, wizard: WizardId) -> i64 {
    s.enchantments
        .iter()
        .filter(|(_, e)| e.caster == wizard)
        .fold(0i64, |sum, (_, e)| sum.saturating_add(e.upkeep))
}

/// The sum of rule `key` over the enchantments on `target` (T-812): each live row adds the value
/// its record's `enchant_rules` give the key. Zero when no row carries it. Cancelling or dispelling
/// a row removes it, so the rule stops at once.
pub fn sum_on(s: &GameState, target: TargetRef, key: &str) -> i64 {
    sum_where(s, key, |e| e.target == target)
}

/// The sum of rule `key` over the enchantments on the world (a global enchantment, T-812b).
pub fn world_sum(s: &GameState, key: &str) -> i64 {
    sum_on(s, TargetRef::World, key)
}

/// As [`world_sum`], for the enchantments `wizard` cast.
pub fn world_sum_by(s: &GameState, wizard: WizardId, key: &str) -> i64 {
    sum_where(s, key, |e| {
        e.target == TargetRef::World && e.caster == wizard
    })
}

/// As [`world_sum`], for the enchantments a wizard other than `wizard` cast.
pub fn world_sum_not_by(s: &GameState, wizard: WizardId, key: &str) -> i64 {
    sum_where(s, key, |e| {
        e.target == TargetRef::World && e.caster != wizard
    })
}

/// Whether the record `record` carries the rule `key` in the ruleset's enchantment rules (T-812c).
pub fn has_rule(s: &GameState, record: &str, key: &str) -> bool {
    s.ruleset()
        .enchant_rules
        .get(record)
        .is_some_and(|list| list.iter().any(|(k, _)| k == key))
}

/// Whether enchantment `id` is shielded by Spell Lock (T-820, `unit:spellLock`): it sits on a unit
/// that has a Spell Lock enchantment, and is not that Spell Lock itself. A dispel cannot remove it.
pub fn spell_locked(s: &GameState, id: EnchId) -> bool {
    let Some(row) = s.enchantments.get(&id) else {
        return false;
    };
    match row.target {
        TargetRef::Unit(_) => {
            sum_on(s, row.target, "unit:spellLock") > 0
                && !has_rule(s, &row.record, "unit:spellLock")
        }
        _ => false,
    }
}

fn sum_where(s: &GameState, key: &str, pick: impl Fn(&crate::state::Enchantment) -> bool) -> i64 {
    let rules = &s.ruleset().enchant_rules;
    if rules.is_empty() {
        return 0;
    }
    s.enchantments
        .iter()
        .filter(|(_, e)| pick(e))
        .filter_map(|(_, e)| rules.get(&e.record))
        .flat_map(|list| list.iter())
        .filter(|(k, _)| k == key)
        .fold(0i64, |sum, (_, v)| sum.saturating_add(*v))
}

/// Removes an enchantment and returns every resulting event (the `EnchantmentRemoved` event plus
/// any `UnitDisbanded` events for units on water that drown once the enchantment is gone).
pub fn remove_with_events(
    tx: &mut Tx,
    id: EnchId,
    shortfall: bool,
) -> Vec<(EventKind, Visibility)> {
    let Some(row) = tx.state().enchantments.get(&id).cloned() else {
        return Vec::new();
    };
    tx.remove::<crate::state::Enchantment>(&id);
    // The view an enchantment gave goes with it (Nature's Sight, T-812c).
    if has_rule(tx.state(), &row.record, "global:revealMap") {
        let _ = crate::units::stamp_wizard(tx, row.caster);
    }
    let mut events = alloc::vec![(
        EventKind::EnchantmentRemoved {
            enchantment: id.0,
            wizard: row.caster.0,
            shortfall,
        },
        Visibility::All,
    )];
    if let TargetRef::Unit(unit_id) = row.target {
        let is_wind_walk = has_rule(tx.state(), &row.record, "unit:windWalking");
        events.extend(drown_unsupported_on_water(
            tx,
            unit_id,
            is_wind_walk,
            shortfall,
        ));
    }
    events
}

/// Removes an enchantment and returns the event that says so. The caller decides the visibility
/// and whether the removal is a shortfall.
pub fn remove(tx: &mut Tx, id: EnchId, shortfall: bool) -> Option<(EventKind, Visibility)> {
    remove_with_events(tx, id, shortfall).into_iter().next()
}

/// Drowns `unit_id` (and, when a Wind Walking enchantment was removed, any friendly unit on the
/// same water tile that can no longer stay afloat) if it stands on water without sailing,
/// transport, swimming, flying, or Non-Corporeal support.
fn drown_unsupported_on_water(
    tx: &mut Tx,
    unit_id: mysteries_std::ids::UnitId,
    check_stack_wind_walk: bool,
    shortfall: bool,
) -> Vec<(EventKind, Visibility)> {
    let Some(tile) = tx.state().units.get(&unit_id).map(crate::units::tile_of) else {
        return Vec::new();
    };
    if check_stack_wind_walk {
        drown_unsupported_on_water_at(tx, tile, shortfall)
    } else {
        if !crate::transport::is_water(tx.state(), tile) {
            return Vec::new();
        }
        drown_candidates_on_water(tx, tile, alloc::vec![unit_id], shortfall)
    }
}

/// Drowns any unit on `tile` that stands on water without sailing, transport, swimming, flying,
/// Non-Corporeal, or friendly Wind Walking stackmate support.
pub fn drown_unsupported_on_water_at(
    tx: &mut Tx,
    tile: mysteries_map::TileRef,
    shortfall: bool,
) -> Vec<(EventKind, Visibility)> {
    if !crate::transport::is_water(tx.state(), tile) {
        return Vec::new();
    }
    let candidates: Vec<mysteries_std::ids::UnitId> = tx
        .state()
        .units
        .iter()
        .filter(|(_, u)| crate::units::tile_of(u) == tile)
        .map(|(id, _)| *id)
        .collect();
    drown_candidates_on_water(tx, tile, candidates, shortfall)
}

fn drown_candidates_on_water(
    tx: &mut Tx,
    tile: mysteries_map::TileRef,
    candidates: Vec<mysteries_std::ids::UnitId>,
    shortfall: bool,
) -> Vec<(EventKind, Visibility)> {
    let mut events = Vec::new();
    let mut owners_to_stamp = Vec::new();
    for uid in candidates {
        let Some(u) = tx.state().units.get(&uid) else {
            continue;
        };
        if crate::transport::profile_of(tx.state(), u) == crate::transport::SAILING
            || crate::transport::transported_by(u).is_some()
            || crate::transport::survives_sinking(tx.state(), uid, u)
        {
            continue;
        }
        let owner = u.owner;
        let wind_walk_ability = tx.state().ruleset().wind_walking_ability.clone();
        if crate::transport::has_ability(tx.state(), &[uid.0], &wind_walk_ability) {
            continue;
        }
        let stack_has_wind_walk = tx.state().units.iter().any(|(other_id, other)| {
            other.owner == owner
                && crate::units::tile_of(other) == tile
                && (sum_on(tx.state(), TargetRef::Unit(*other_id), "unit:windWalking") > 0
                    || crate::transport::has_ability(tx.state(), &[other_id.0], &wind_walk_ability))
        });
        if stack_has_wind_walk {
            continue;
        }
        if let Some((drowned_passengers, item_events)) = crate::transport::lose_with_events(tx, uid)
        {
            if let Some(w) = owner {
                events.push((
                    EventKind::UnitDisbanded {
                        unit: uid.0,
                        wizard: w.0,
                        shortfall,
                    },
                    Visibility::Owner(w),
                ));
                for passenger in drowned_passengers {
                    events.push((
                        EventKind::UnitDisbanded {
                            unit: passenger.0,
                            wizard: w.0,
                            shortfall,
                        },
                        Visibility::Owner(w),
                    ));
                }
                if !owners_to_stamp.contains(&w) {
                    owners_to_stamp.push(w);
                }
            }
            events.extend(item_events);
        }
    }
    for w in owners_to_stamp {
        let _ = crate::units::stamp_wizard(tx, w);
    }
    events
}

/// Removes every rival enchantment on `city`, returning the removal events.
pub fn cleanse_city(tx: &mut Tx, city: mysteries_std::ids::CityId) -> Vec<(EventKind, Visibility)> {
    let owner = crate::cities::owner_of(tx.state(), city.0);
    let curses: Vec<_> = tx
        .state()
        .enchantments
        .iter()
        .filter(|(_, e)| e.target == TargetRef::City(city) && Some(e.caster) != owner)
        .map(|(eid, _)| *eid)
        .collect();
    curses
        .into_iter()
        .filter_map(|eid| remove(tx, eid, false))
        .collect()
}

/// Cancels an enchantment its caster owns (MAG-14, T-084). Refused for another seat's wizard or
/// an unknown enchantment; a refused command writes nothing.
pub struct EnchCancelCmd;

impl CommandHandler for EnchCancelCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::EnchCancel { enchantment } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        let row = s
            .enchantments
            .get(&EnchId(*enchantment))
            .ok_or(Reject::UnknownEnchantment(*enchantment))?;
        let caster = s
            .wizards
            .get(&row.caster)
            .ok_or(Reject::UnknownWizard(row.caster.0))?;
        if caster.seat != seat {
            return Err(Reject::NotYourWizard(row.caster.0));
        }
        Ok(())
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::EnchCancel { enchantment } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        Ok(remove_with_events(tx, EnchId(*enchantment), false))
    }
}
