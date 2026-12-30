//! Encounter sites: a stack that walks onto a site held by guardians stops on the square before it,
//! and the seat is asked whether to fight (T-063a; WLD-16, WLD-17, design). Guardians are
//! owner-less units. `no` leaves the stack where it stopped; `yes` starts the site battle against
//! them, with the guardian side as the defender and no seat. The decision carries the
//! stack, the site and the guardians' names in its components.

use alloc::string::String;
use alloc::vec::Vec;

use mysteries_map::TileRef;
use mysteries_std::ids::{DecisionId, SeatId, UnitId, WizardId};
use mysteries_std::value::Value;

use crate::battle;
use crate::decision;
use crate::state::{BattleKind, Components, Decision};
use crate::tx::Tx;
use crate::units::tile_of;
use crate::{EventKind, Reject, Visibility};

/// The decision kind of the enter prompt. `decision::CONTINUATIONS` resumes it with `resume`.
pub const ENCOUNTER_KIND: &str = "encounter.enter";
/// Leave the site alone: the stack stays on the square before it.
pub const NO: &str = "no";
/// Fight the guardians.
pub const YES: &str = "yes";

/// The attacking wizard, as an `Int`.
pub const WIZARD_KEY: &str = "core:encounter/wizard";
/// The attacking units, as a list of `Int` IDs.
pub const UNITS_KEY: &str = "core:encounter/units";
/// The site tile, as `[plane, x, y]`.
pub const SITE_KEY: &str = "core:encounter/site";
/// The square the stack stopped on, as `[plane, x, y]`.
pub const END_KEY: &str = "core:encounter/end";
/// The guardians' unit types, as text, for the prompt to name (WLD-16).
pub const GUARDIANS_KEY: &str = "core:encounter/guardians";

fn units_from(v: Option<&Value>) -> Vec<UnitId> {
    match v {
        Some(Value::List(items)) => items
            .iter()
            .filter_map(|v| match v {
                Value::Int(n) => u32::try_from(*n).ok().map(UnitId),
                _ => None,
            })
            .collect(),
        _ => Vec::new(),
    }
}

fn close_decision(tx: &mut Tx, id: DecisionId) -> (EventKind, Visibility) {
    tx.remove::<Decision>(&id);
    (
        EventKind::DecisionResolved {
            decision: id.0,
            option: String::from(NO),
        },
        Visibility::All,
    )
}

/// Closes every open `encounter.enter` decision whose unit list overlaps `units` with `"no"`
/// (`DecisionResolved`), in ascending decision ID order (T-952, design).
pub(crate) fn close_for_units(tx: &mut Tx, units: &[UnitId]) -> Vec<(EventKind, Visibility)> {
    if units.is_empty() {
        return Vec::new();
    }
    let stale: Vec<DecisionId> = tx
        .state()
        .decisions
        .iter()
        .filter(|(_, d)| {
            d.kind == ENCOUNTER_KIND
                && units_from(d.c.get(UNITS_KEY))
                    .iter()
                    .any(|u| units.contains(u))
        })
        .map(|(id, _)| *id)
        .collect();
    stale.into_iter().map(|id| close_decision(tx, id)).collect()
}

/// Closes every open `encounter.enter` decision at end of turn with `"no"` (`DecisionResolved`), in
/// ascending decision ID order (T-952, design, design).
pub(crate) fn close_all_expired(tx: &mut Tx) -> Vec<(EventKind, Visibility)> {
    let stale: Vec<DecisionId> = tx
        .state()
        .decisions
        .iter()
        .filter(|(_, d)| d.kind == ENCOUNTER_KIND)
        .map(|(id, _)| *id)
        .collect();
    stale.into_iter().map(|id| close_decision(tx, id)).collect()
}

/// Opens the enter prompt for `seat`'s stack `units` (already on `end`) next to the guardians on
/// `site`, closing any older open `encounter.enter` decision of `seat` for the same site or an
/// overlapping unit list with `"no"`. Returns the resolution events followed by `decision.required`.
pub(crate) fn open(
    tx: &mut Tx,
    seat: SeatId,
    wizard: WizardId,
    units: &[UnitId],
    site: TileRef,
    end: TileRef,
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    let options: Vec<String> = alloc::vec![String::from(NO), String::from(YES)];
    decision::check_opening(tx.state(), seat, ENCOUNTER_KIND, &options, NO)?;
    let stale: Vec<DecisionId> = tx
        .state()
        .decisions
        .iter()
        .filter(|(_, d)| {
            if d.seat != seat || d.kind != ENCOUNTER_KIND {
                return false;
            }
            let same_site = tile_from(d.c.get(SITE_KEY)) == Some(site);
            let overlaps = units_from(d.c.get(UNITS_KEY))
                .iter()
                .any(|u| units.contains(u));
            same_site || overlaps
        })
        .map(|(id, _)| *id)
        .collect();
    let mut events: Vec<(EventKind, Visibility)> =
        stale.into_iter().map(|id| close_decision(tx, id)).collect();
    let s = tx.state();
    let key = &s.ruleset().unit_type_key;
    let names: Vec<Value> = battle::guardians_at(s, site)
        .iter()
        .filter_map(|g| s.units.get(g))
        .filter_map(|u| match u.c.get(key) {
            Some(Value::Text(id)) => Some(Value::Text(id.clone())),
            _ => None,
        })
        .collect();
    let mut c = Components::new();
    c.insert(WIZARD_KEY.into(), Value::Int(i64::from(wizard.0)));
    c.insert(
        UNITS_KEY.into(),
        Value::List(units.iter().map(|u| Value::Int(i64::from(u.0))).collect()),
    );
    c.insert(SITE_KEY.into(), tile_value(site));
    c.insert(END_KEY.into(), tile_value(end));
    c.insert(GUARDIANS_KEY.into(), Value::List(names));
    let deadline = s.meta().turn;
    let (_, event) = decision::open(
        tx,
        seat,
        ENCOUNTER_KIND,
        options,
        String::from(NO),
        deadline,
        c,
    );
    events.push(event);
    Ok(events)
}

/// The resumed rule. `no` does nothing. `yes` checks that the stack still stands on the
/// square it stopped on and is free, then starts the battle against the guardians on the site.
/// Refused with `EncounterMoved` if the stack has moved; the decision then stays open.
pub(crate) fn resume(
    tx: &mut Tx,
    decision: DecisionId,
    option: &str,
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    if option != YES {
        return Ok(Vec::new());
    }
    let (wizard, units, site, end) = {
        let s = tx.state();
        let row = s
            .decisions
            .get(&decision)
            .ok_or(Reject::UnknownDecision(decision.0))?;
        let c = &row.c;
        let wizard = match c.get(WIZARD_KEY) {
            Some(Value::Int(n)) => WizardId(u32::try_from(*n).map_err(|_| Reject::EncounterMoved)?),
            _ => return Err(Reject::EncounterMoved),
        };
        let units = match c.get(UNITS_KEY) {
            Some(Value::List(items)) => items
                .iter()
                .map(|v| match v {
                    Value::Int(n) => u32::try_from(*n)
                        .map(UnitId)
                        .map_err(|_| Reject::EncounterMoved),
                    _ => Err(Reject::EncounterMoved),
                })
                .collect::<Result<Vec<UnitId>, Reject>>()?,
            _ => return Err(Reject::EncounterMoved),
        };
        let site = tile_from(c.get(SITE_KEY)).ok_or(Reject::EncounterMoved)?;
        let end = tile_from(c.get(END_KEY)).ok_or(Reject::EncounterMoved)?;
        (wizard, units, site, end)
    };
    let s = tx.state();
    for unit in &units {
        let row = s.units.get(unit).ok_or(Reject::UnknownUnit(unit.0))?;
        if tile_of(row) != end || battle::engaged(s, *unit) {
            return Err(Reject::EncounterMoved);
        }
    }
    let guardians = battle::guardians_at(s, site);
    if guardians.is_empty() {
        // Nothing left to fight: the site was cleared since the prompt.
        return Ok(Vec::new());
    }
    let mut attackers = units;
    attackers.sort();
    // A site that holds a city fights a city battle (): a neutral city's garrison are
    // owner-less units, so the fight reaches here rather than the attack path, and it must not
    // skip the city's walls, defence and capture.
    let kind = if crate::conquest::city_at(s, site).is_some() {
        BattleKind::City
    } else {
        BattleKind::Field
    };
    battle::start(tx, site, kind, (None, guardians), (Some(wizard), attackers))
}

/// A tile as `[plane, x, y]`, the encoding the prompt's components use.
fn tile_value(t: TileRef) -> Value {
    Value::List(alloc::vec![
        Value::Int(i64::from(t.plane)),
        Value::Int(i64::from(t.x)),
        Value::Int(i64::from(t.y)),
    ])
}

fn tile_from(v: Option<&Value>) -> Option<TileRef> {
    let Some(Value::List(parts)) = v else {
        return None;
    };
    match parts.as_slice() {
        [Value::Int(plane), Value::Int(x), Value::Int(y)] => Some(TileRef {
            plane: u8::try_from(*plane).ok()?,
            x: u16::try_from(*x).ok()?,
            y: u16::try_from(*y).ok()?,
        }),
        _ => None,
    }
}
