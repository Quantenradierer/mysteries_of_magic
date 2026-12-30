//! Core overland, city and diplomacy rules (T-134, T-134a).

use alloc::string::String;
use alloc::vec::Vec;

use mysteries_core::state::{CityWriter, GameState, WizardWriter};
use mysteries_core::{Reject, Tx};
use mysteries_std::ids::{CityId, WizardId};
use mysteries_std::value::Value;

use crate::setup::{BUILDINGS, HOUSES, POPULATION};

/// The RNG stream Drain Power rolls from, keyed by the target wizard.
pub const DRAIN_POWER_STREAM: &str = "drainPower";
/// How much Subversion lowers each rival's relation with the target (MAG, spell reference).
pub const SUBVERSION_DROP: i64 = 25;
/// The fixed Drain Power range: 50 to 150 mana, uniform (core spec; provisional).
pub const DRAIN_POWER_FIXED_MIN: i64 = 50;
/// The fixed range's width: 51 to 150 are 101 values.
const DRAIN_POWER_FIXED_SPAN: u32 = 101;
/// The core Drain Power roll: ten dice of this many sides.
///: the mana a Drain Power roll takes before the reserve caps it. core sums ten d20 (10 to
/// 200); fixed, the roll is uniform from 50 to 150. `die(sides)` rolls one die.
pub fn drain_power_roll(mut die: impl FnMut(u32) -> u32) -> i64 {
    DRAIN_POWER_FIXED_MIN + i64::from(die(DRAIN_POWER_FIXED_SPAN)) - 1
}

/// Drain Power takes mana from `target`, at most its reserve ([`drain_power_roll`]).
/// Returns the mana taken.
pub fn apply_drain_power(tx: &mut Tx, target: WizardId) -> Result<i64, Reject> {
    let reserve = tx
        .state()
        .wizards
        .get(&target)
        .ok_or(Reject::UnknownWizard(target.0))?
        .mana;
    let key = u64::from(target.0);
    let roll = drain_power_roll(|sides| tx.draw_die(DRAIN_POWER_STREAM, key, sides));
    let taken = roll.min(reserve.max(0));
    WizardWriter::new(tx, target).set_mana(reserve.saturating_sub(taken));
    Ok(taken)
}

/// Subversion lowers every other wizard's relation with `target` by `SUBVERSION_DROP`.
/// The caster is not among them. Only wizards that already have a relation row or are in contact
/// with `target` are affected (missing rows are initialized to default, e.g. for human-to-human
/// contact). Returns the wizards whose relation fell, in ID order.
pub fn apply_subversion(
    tx: &mut Tx,
    caster: WizardId,
    target: WizardId,
) -> Result<Vec<WizardId>, Reject> {
    let s = tx.state();
    if !s.wizards.contains(&caster) {
        return Err(Reject::UnknownWizard(caster.0));
    }
    if !s.wizards.contains(&target) {
        return Err(Reject::UnknownWizard(target.0));
    }
    let hit: Vec<WizardId> = s
        .wizards
        .iter()
        .filter(|(id, w)| {
            **id != target
                && **id != caster
                && (w.relations.contains_key(&target)
                    || mysteries_core::diplomacy::in_contact(s, **id, target))
        })
        .map(|(id, _)| *id)
        .collect();
    for id in &hit {
        let mut relations = tx
            .state()
            .wizards
            .get(id)
            .map(|w| w.relations.clone())
            .unwrap_or_default();
        let r = relations.entry(target).or_default();
        r.dp = r.dp.saturating_sub(SUBVERSION_DROP);
        WizardWriter::new(tx, *id).set_relations(relations);
    }
    Ok(hit)
}

/// What collateral damage did to one city.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct CollateralReport {
    /// The city was an outpost and was removed.
    pub outpost_destroyed: bool,
    /// The buildings listed as destroyed, in the order they were hit.
    pub destroyed: Vec<String>,
}

/// Collateral damage (Earthquake, Chaos Rift and similar) hits `city`; `hits` are the
/// buildings its roll picked, in order. A building is removed and listed the first time it is hit;
/// an outpost has no building to lose and stays.
pub fn apply_collateral_damage(
    tx: &mut Tx,
    city: CityId,
    hits: &[String],
) -> Result<CollateralReport, Reject> {
    let row = tx
        .state()
        .cities
        .get(&city)
        .ok_or(Reject::UnknownCity(city.0))?;
    let outpost = row.c.contains_key(HOUSES) && !row.c.contains_key(POPULATION);
    let mut left: Vec<String> = match row.c.get(BUILDINGS) {
        Some(Value::List(items)) => items
            .iter()
            .filter_map(|v| match v {
                Value::Text(t) => Some(t.clone()),
                _ => None,
            })
            .collect(),
        _ => Vec::new(),
    };
    let mut report = CollateralReport::default();
    if outpost {
        return Ok(report);
    }
    for hit in hits {
        let present = left.iter().position(|b| b == hit);
        if let Some(i) = present {
            left.remove(i);
            report.destroyed.push(hit.clone());
        }
    }
    let list: Vec<Value> = left.into_iter().map(Value::Text).collect();
    CityWriter::new(tx, city).set_component(String::from(BUILDINGS), Value::List(list));
    Ok(report)
}

/// Whether the AI takes a spell exchange: `listed` is whether it listed the exchange,
/// `roll_passes` the result of its acceptance roll.
pub fn exchange_accepted(_s: &GameState, listed: bool, roll_passes: bool) -> bool {
    listed && roll_passes
}

/// `payer` pays `gold` to `receiver` after a threat. The payer gives up what it pays, at most
/// its reserve, and the receiver gets that. Returns the gold the receiver got.
pub fn pay_after_threat(
    tx: &mut Tx,
    payer: WizardId,
    receiver: WizardId,
    gold: i64,
) -> Result<i64, Reject> {
    let (payer_gold, receiver_gold) = {
        let s = tx.state();
        let p = s
            .wizards
            .get(&payer)
            .ok_or(Reject::UnknownWizard(payer.0))?;
        let r = s
            .wizards
            .get(&receiver)
            .ok_or(Reject::UnknownWizard(receiver.0))?;
        (p.gold, r.gold)
    };
    let gold = gold.max(0);
    let paid = gold.min(payer_gold.max(0));
    WizardWriter::new(tx, payer).set_gold(payer_gold - paid);
    WizardWriter::new(tx, receiver).set_gold(receiver_gold.saturating_add(paid));
    Ok(paid)
}
