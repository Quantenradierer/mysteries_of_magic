//! Contact between wizards (T-095, DIP-01, design to design). Two wizards are in contact once
//! one wizard's current sight holds the other's unit or city. The pair is then stored in
//! `Meta::contacts` and never removed. Diplomacy (`Command::Parley`) is refused before contact.
//! Relations and proposals come later (T-095a); this module only sets the gate.
//! Treaty proposals (T-096, DIP-04, DIP-14) are answered here by the ruleset's thresholds.
//! War (T-096c, DIP-16) is the status `TREATY_WAR` on the AI side's `Relation`; `declare_war`
//! sets it and raises `WarDeclared`.

use alloc::collections::BTreeMap;
use alloc::string::String;
use alloc::vec::Vec;
use serde::{Deserialize, Serialize};

use mysteries_map::{FogLayer, TileRef};
use mysteries_std::ids::{SeatId, WizardId};
use mysteries_std::value::Value;

use crate::handler::{wizard_of, CommandHandler};
use crate::state::{Decision, GameState, MetaWriter, Relation, RuleProfile, WizardWriter, OWNER};
use crate::tx::Tx;
use crate::{units, Command, EventKind, Reject, Visibility};

/// `Relation::pact`: no treaty in force.
pub const TREATY_NONE: u8 = 0;
/// `Relation::pact`: a Wizard Pact (DIP-14).
pub const TREATY_PACT: u8 = 1;
/// `Relation::pact`: an Alliance (DIP-14).
pub const TREATY_ALLIANCE: u8 = 2;
/// `Relation::pact`: at war (DIP-16; standard `standard rule`).
pub const TREATY_WAR: u8 = 3;

/// The stored key of a pair: lower ID first.
fn pair(a: WizardId, b: WizardId) -> (WizardId, WizardId) {
    if a <= b {
        (a, b)
    } else {
        (b, a)
    }
}

/// Whether the two wizards have met. Reads only the stored pairs.
pub fn in_contact(s: &GameState, a: WizardId, b: WizardId) -> bool {
    s.meta().contacts.contains(&pair(a, b))
}

/// The status `from` keeps toward `to` (`TREATY_*`), if `from` keeps relations (an AI).
fn status_of(s: &GameState, from: WizardId, to: WizardId) -> Option<u8> {
    s.wizards
        .get(&from)
        .and_then(|w| w.relations.get(&to))
        .map(|r| r.pact)
}

/// The treaty or war between two wizards, read from whichever side keeps a relation (AI wizards
/// keep `Relation` rows; human-vs-human war is kept in `Meta::accumulators` under `WAR_PREFIX`).
/// War on either side is war; otherwise the higher treaty. `TREATY_NONE` when neither side keeps one.
pub fn status(s: &GameState, a: WizardId, b: WizardId) -> u8 {
    if s.meta().accumulators.contains_key(&war_key(a, b)) {
        return TREATY_WAR;
    }
    let x = status_of(s, a, b).unwrap_or(TREATY_NONE);
    let y = status_of(s, b, a).unwrap_or(TREATY_NONE);
    let h = s
        .meta()
        .accumulators
        .get(&treaty_key(a, b))
        .and_then(|v| u8::try_from(*v).ok())
        .unwrap_or(TREATY_NONE);
    if x == TREATY_WAR || y == TREATY_WAR {
        TREATY_WAR
    } else {
        x.max(y).max(h)
    }
}

/// Whether the two wizards are at war (T-096c). Reads only.
pub fn at_war(s: &GameState, a: WizardId, b: WizardId) -> bool {
    status(s, a, b) == TREATY_WAR
}

/// Sets the status of every relation the two wizards keep toward each other (the AI sides). A
/// side with no relation yet gets one (uninitialised; the diplomacy phase sets its base). When
/// neither side is an AI and `value == TREATY_WAR`, records the war in `Meta::accumulators`.
/// Returns whether any side was written.
pub(crate) fn set_status(tx: &mut Tx, a: WizardId, b: WizardId, value: u8) -> bool {
    let mut wrote = false;
    for (me, other) in [(a, b), (b, a)] {
        let Some(row) = tx.state().wizards.get(&me) else {
            continue;
        };
        if row.rule_profile != RuleProfile::Ai {
            continue;
        }
        let mut relations = row.relations.clone();
        let rel = relations.entry(other).or_default();
        if rel.pact == value && row.relations.contains_key(&other) {
            continue;
        }
        rel.pact = value;
        WizardWriter::new(tx, me).set_relations(relations);
        wrote = true;
    }
    let wk = war_key(a, b);
    let tk = treaty_key(a, b);
    if value == TREATY_WAR {
        if !wrote && !tx.state().meta().accumulators.contains_key(&wk) {
            let mut acc = tx.state().meta().accumulators.clone();
            acc.insert(wk, 1);
            acc.remove(&tk);
            MetaWriter::new(tx, ()).set_accumulators(acc);
            wrote = true;
        } else if tx.state().meta().accumulators.contains_key(&tk) {
            let mut acc = tx.state().meta().accumulators.clone();
            acc.remove(&tk);
            MetaWriter::new(tx, ()).set_accumulators(acc);
            wrote = true;
        }
    } else {
        let mut acc = tx.state().meta().accumulators.clone();
        let mut changed = acc.remove(&wk).is_some();
        if !wrote && matches!(value, TREATY_PACT | TREATY_ALLIANCE) {
            if acc.get(&tk).copied() != Some(i64::from(value)) {
                acc.insert(tk, i64::from(value));
                changed = true;
            }
        } else if acc.remove(&tk).is_some() {
            changed = true;
        }
        if changed {
            MetaWriter::new(tx, ()).set_accumulators(acc);
            wrote = true;
        }
    }
    wrote
}

/// `Meta::accumulators` key prefix of a hidden relation (DIP-15, DIP-16): `dip.hidden.{from}.{to}`
/// is `from`'s hidden relation toward `to` (standard `core rule`). Missing reads as zero.
pub const HIDDEN_PREFIX: &str = "dip.hidden.";
/// `Meta::accumulators` key prefix of a treaty-breaker mark: `dip.broken.{from}.{to}` is the treaty
/// (`TREATY_*`) broken between the two (standard `core rule`). Missing: none.
pub const BROKEN_PREFIX: &str = "dip.broken.";
/// Hostility levels (AI-07, T-097a; standard `Hostility`): None, Annoyed, Warlike, Jihad. The values
/// are standard's; 1 is unused.
pub const HOSTILITY_NONE: u8 = 0;
pub const HOSTILITY_ANNOYED: u8 = 2;
pub const HOSTILITY_WARLIKE: u8 = 3;
pub const HOSTILITY_JIHAD: u8 = 4;
/// `Meta::accumulators` key prefix of a hostility level: `dip.hostility.{ai}.{other}`. Missing: None.
pub const HOSTILITY_PREFIX: &str = "dip.hostility.";
/// `Meta::accumulators` key prefix of an active peace truce: `dip.peace.{lo}.{hi}` (DIP-14, T-096).
/// Holds remaining truce turns; missing means no active peace truce.
pub const PEACE_PREFIX: &str = "dip.peace.";
/// `Meta::accumulators` key prefix of a human-vs-human war: `dip.war.{lo}.{hi}`.
pub const WAR_PREFIX: &str = "dip.war.";
/// `Meta::accumulators` key prefix of a human-vs-human pact or alliance: `dip.treaty.{lo}.{hi}`.
pub const TREATY_PREFIX: &str = "dip.treaty.";
/// `Meta::accumulators` key prefix of the last turn `from` threatened `to` (`dip.threatTurn.{from}.{to}`).
pub const THREAT_TURN_PREFIX: &str = "dip.threatTurn.";
/// Minimum `cold_shoulder + dp` at which an AI still yields to a threat (DIP-13: -100).
pub const REFUSE_TALK_THRESHOLD: i64 = -100;

/// The accumulator key of the peace truce between `a` and `b` (canonical pair order).
pub fn peace_key(a: WizardId, b: WizardId) -> String {
    let (x, y) = pair(a, b);
    pair_key(PEACE_PREFIX, x, y)
}

/// The accumulator key of a human-vs-human war between `a` and `b` (canonical pair order).
pub fn war_key(a: WizardId, b: WizardId) -> String {
    let (x, y) = pair(a, b);
    pair_key(WAR_PREFIX, x, y)
}

/// The accumulator key of a human-vs-human pact or alliance between `a` and `b` (canonical pair order).
pub fn treaty_key(a: WizardId, b: WizardId) -> String {
    let (x, y) = pair(a, b);
    pair_key(TREATY_PREFIX, x, y)
}

/// Remaining turns of an active peace truce between `a` and `b` (0 when none).
pub fn peace_turns(s: &GameState, a: WizardId, b: WizardId) -> i64 {
    s.meta()
        .accumulators
        .get(&peace_key(a, b))
        .copied()
        .unwrap_or(0)
}

/// The accumulator key of `ai`'s hostility toward `other`.
pub fn hostility_key(ai: WizardId, other: WizardId) -> String {
    pair_key(HOSTILITY_PREFIX, ai, other)
}

/// The hostility level `ai` holds toward `other` (T-097a); `HOSTILITY_NONE` when never set.
pub fn hostility(s: &GameState, ai: WizardId, other: WizardId) -> u8 {
    s.meta()
        .accumulators
        .get(&hostility_key(ai, other))
        .and_then(|v| u8::try_from(*v).ok())
        .unwrap_or(HOSTILITY_NONE)
}

/// The RNG stream of diplomacy dice, keyed by the wizard whose relation is rolled.
pub const DIPLOMACY_STREAM: &str = "diplomacy";

fn pair_key(prefix: &str, from: WizardId, to: WizardId) -> String {
    alloc::format!("{prefix}{}.{}", from.0, to.0)
}

/// `from`'s hidden relation toward `to` (DIP-15, DIP-16). Zero when never changed.
pub fn hidden_relation(s: &GameState, from: WizardId, to: WizardId) -> i64 {
    s.meta()
        .accumulators
        .get(&pair_key(HIDDEN_PREFIX, from, to))
        .copied()
        .unwrap_or(0)
}

/// The treaty `from` is marked as having broken toward `to` (`TREATY_PACT` or `TREATY_ALLIANCE`),
/// if any (DIP-15).
pub fn broken_treaty(s: &GameState, from: WizardId, to: WizardId) -> Option<u8> {
    s.meta()
        .accumulators
        .get(&pair_key(BROKEN_PREFIX, from, to))
        .and_then(|v| u8::try_from(*v).ok())
}

/// Wizard `breaker` ends any treaty with `victim` (DIP-15, T-096a; standard `core rule`). Nothing
/// happens when the two are at war. With `Ruleset::diplomacy` breaking rules:
/// - a broken pact or alliance marks both wizards as treaty breakers and cuts the mutual relation
///   by 1d`relation_die`, drawn on the breaker's `diplomacy` stream;
/// - the oath-breaker penalty (pact or alliance, times the breaker's personality factor) lowers the
///   victim's hidden relation toward the breaker;
/// - every other wizard's hidden relation toward the breaker changes by `others`;
/// - each side's treaty, exchange and peace modifiers are set to `modifier`.
///
/// The status ends on every AI side.
pub fn break_treaties(tx: &mut Tx, breaker: WizardId, victim: WizardId) {
    let s = tx.state();
    let treaty = status(s, breaker, victim);
    if treaty == TREATY_WAR || breaker == victim {
        return;
    }
    let rules = s
        .ruleset()
        .diplomacy
        .as_ref()
        .and_then(|d| d.breaking.clone());
    let Some(rules) = rules else {
        set_status(tx, breaker, victim, TREATY_NONE);
        return;
    };
    let factor = s
        .wizards
        .get(&breaker)
        .and_then(|w| w.personality.as_ref())
        .and_then(|p| rules.oath_factors.get(p).copied())
        .unwrap_or(1);
    let oath = match treaty {
        TREATY_PACT => rules.oath_pact,
        TREATY_ALLIANCE => rules.oath_alliance,
        _ => 0,
    }
    .saturating_mul(factor);
    let others: Vec<WizardId> = s
        .wizards
        .iter()
        .map(|(id, _)| *id)
        .filter(|id| *id != breaker && *id != victim)
        .collect();
    let mut acc = s.meta().accumulators.clone();
    let add = |acc: &mut BTreeMap<String, i64>, from: WizardId, to: WizardId, by: i64| {
        if by == 0 {
            return;
        }
        let key = pair_key(HIDDEN_PREFIX, from, to);
        let value = acc.get(&key).copied().unwrap_or(0).saturating_add(by);
        acc.insert(key, value);
    };
    add(&mut acc, victim, breaker, oath);
    for other in others {
        let target = breaker;
        add(&mut acc, other, target, rules.others);
    }
    if treaty != TREATY_NONE {
        acc.insert(pair_key(BROKEN_PREFIX, breaker, victim), i64::from(treaty));
        acc.insert(pair_key(BROKEN_PREFIX, victim, breaker), i64::from(treaty));
    }
    if acc != tx.state().meta().accumulators {
        MetaWriter::new(tx, ()).set_accumulators(acc);
    }
    // The mutual relation: the breaker's side when it keeps one, else the victim's (standard copies
    // the attacker's value to the defender).
    let cut = if treaty != TREATY_NONE {
        i64::from(tx.draw_die(
            DIPLOMACY_STREAM,
            u64::from(breaker.0),
            rules.relation_die.max(1),
        ))
    } else {
        0
    };
    let dp = {
        let s = tx.state();
        let side = |a: WizardId, b: WizardId| {
            s.wizards
                .get(&a)
                .and_then(|w| w.relations.get(&b))
                .map(|r| r.dp)
        };
        side(breaker, victim).or_else(|| side(victim, breaker))
    };
    for (me, other) in [(breaker, victim), (victim, breaker)] {
        let Some(row) = tx.state().wizards.get(&me) else {
            continue;
        };
        let Some(rel) = row.relations.get(&other) else {
            continue;
        };
        let mut relations = row.relations.clone();
        let mut next = rel.clone();
        if let Some(dp) = dp {
            next.dp = dp.saturating_sub(cut);
        }
        next.pact = TREATY_NONE;
        next.treaty = rules.modifier;
        next.exchange = rules.modifier;
        next.peace = rules.modifier;
        if next != *rel {
            relations.insert(other, next);
            WizardWriter::new(tx, me).set_relations(relations);
        }
    }
    set_status(tx, breaker, victim, TREATY_NONE);
}

/// An attack by `attacker` on `defender`'s units or city (DIP-15, AT-DIP-06): a treaty in force
/// breaks, with `attacker` as the breaker.
pub(crate) fn attacked(tx: &mut Tx, attacker: WizardId, defender: WizardId) {
    let s = tx.state();
    if !matches!(status(s, attacker, defender), TREATY_PACT | TREATY_ALLIANCE) {
        return;
    }
    break_treaties(tx, attacker, defender);
}

/// Whether a unit of `owner` that counts as a military unit stands within `radius` squares of a city
/// of `city_owner` on the same plane (DIP-15; standard `standard rule`). Settlers (a unit record
/// that founds a city) and road builders do not count. Distances wrap as the plane does.
pub fn units_near_cities(
    s: &GameState,
    owner: WizardId,
    city_owner: WizardId,
    radius: i64,
) -> bool {
    let ruleset = s.ruleset();
    let cities: Vec<TileRef> = s
        .cities
        .iter()
        .filter(|(id, _)| crate::cities::owner_of(s, id.0) == Some(city_owner))
        .filter_map(|(id, _)| crate::cities::city_tile(s, id.0))
        .collect();
    if cities.is_empty() {
        return false;
    }
    s.units
        .iter()
        .filter(|(_, u)| u.owner == Some(owner))
        .filter(|(_, u)| match u.c.get(&ruleset.unit_type_key) {
            Some(Value::Text(t)) => {
                !ruleset.builders.contains(t)
                    && !ruleset.builds.get(t).is_some_and(|b| b.founds_city)
            }
            _ => true,
        })
        .any(|(_, u)| {
            let at = units::tile_of(u);
            let Some(plane) = s.map.plane(at.plane) else {
                return false;
            };
            cities.iter().any(|c| {
                c.plane == at.plane
                    && crate::cities::axis_gap(c.x, at.x, plane.width, plane.wrap_x).max(
                        crate::cities::axis_gap(c.y, at.y, plane.height, plane.wrap_y),
                    ) <= radius
            })
        })
}

/// Whether an open tactical battle currently exists between `a` and `b`.
fn has_open_battle_between(s: &GameState, a: WizardId, b: WizardId) -> bool {
    s.battles.iter().any(|(_, bt)| {
        (bt.sides[0].wizard == Some(a) && bt.sides[1].wizard == Some(b))
            || (bt.sides[0].wizard == Some(b) && bt.sides[1].wizard == Some(a))
    })
}

/// Wizard `by` declares war on `on` (T-096c, DIP-16, DIP-17; standard `core rule`). The war is
/// stored on each AI side's relation and replaces any treaty. Returns the `WarDeclared` event, or
/// nothing when the two are already at war, are the same wizard, or neither keeps relations (two
/// humans: there is no row to hold the war).
pub fn declare_war(tx: &mut Tx, by: WizardId, on: WizardId) -> Option<(EventKind, Visibility)> {
    if by == on || at_war(tx.state(), by, on) {
        return None;
    }
    // standard `core rule` breaks any treaty first (DIP-15), clears any active peace truce, and
    // clears any stale pending treaty offers between the two wizards.
    break_treaties(tx, by, on);
    let stale_offers: Vec<_> = tx
        .state()
        .decisions
        .iter()
        .filter_map(|(id, d)| {
            if d.kind != TREATY_KIND {
                return None;
            }
            let from = match d.c.get(TREATY_FROM) {
                Some(Value::Int(n)) => WizardId(u32::try_from(*n).ok()?),
                _ => return None,
            };
            let to = match d.c.get(TREATY_TO) {
                Some(Value::Int(n)) => WizardId(u32::try_from(*n).ok()?),
                _ => return None,
            };
            ((from == by && to == on) || (from == on && to == by)).then_some(*id)
        })
        .collect();
    for id in stale_offers {
        tx.remove::<Decision>(&id);
    }
    let pk = peace_key(by, on);
    if tx.state().meta().accumulators.contains_key(&pk) {
        let mut acc = tx.state().meta().accumulators.clone();
        acc.remove(&pk);
        MetaWriter::new(tx, ()).set_accumulators(acc);
    }
    if !set_status(tx, by, on, TREATY_WAR) {
        return None;
    }
    Some((
        EventKind::WarDeclared { by: by.0, on: on.0 },
        Visibility::All,
    ))
}

/// Diplomatic relation penalty when `attacker` razes a city belonging to `victim` (`-20` DP,
/// clamped to `-100`). Initialises the AI's relation toward `attacker` from `DiploRules` first
/// if needed so the diplomacy phase does not overwrite the penalty on the next turn.
pub(crate) fn on_city_razed(tx: &mut Tx, victim: WizardId, attacker: WizardId) {
    const RAZE_DP_PENALTY: i64 = 20;
    const DP_MIN: i64 = -100;
    if victim == attacker {
        return;
    }
    let Some(row) = tx.state().wizards.get(&victim) else {
        return;
    };
    if row.rule_profile != RuleProfile::Ai {
        return;
    }
    let mut next = if let Some(rules) = tx.state().ruleset().diplomacy.as_ref() {
        relation_or_init(tx.state(), victim, attacker, rules)
    } else {
        row.relations.get(&attacker).cloned().unwrap_or_default()
    };
    next.dp = next.dp.saturating_sub(RAZE_DP_PENALTY).max(DP_MIN);
    let mut relations = row.relations.clone();
    relations.insert(attacker, next);
    WizardWriter::new(tx, victim).set_relations(relations);
}

/// Whether `seat`'s sight now holds any unit or city of `owner`.
fn sees(s: &GameState, seat: SeatId, owner: WizardId) -> bool {
    let Ok(seat) = u8::try_from(seat.0) else {
        return false;
    };
    let visible = |tile: TileRef| {
        s.map
            .index(tile)
            .ok()
            .is_some_and(|i| s.map.fog(FogLayer::Visible, seat, i) == Some(1))
    };
    let owned_units = s
        .units
        .iter()
        .filter(|(_, u)| u.owner == Some(owner))
        .map(|(_, u)| units::tile_of(u));
    let owned_cities = s
        .cities
        .iter()
        .filter(|(_, c)| matches!(c.c.get(OWNER), Some(Value::Int(n)) if *n == i64::from(owner.0)))
        .map(|(id, c)| {
            crate::cities::city_tile(s, id.0).unwrap_or(TileRef {
                plane: 0,
                x: c.x,
                y: c.y,
            })
        });
    owned_units.chain(owned_cities).any(visible)
}

/// Sets the contact pairs that `wizard`'s new sight creates. A pair is in contact when
/// either side's sight holds the other's unit or city. Called after each stamp of a wizard's vision.
/// Writes `Meta::contacts` only when a pair is new.
pub(crate) fn refresh_contacts(tx: &mut Tx, wizard: WizardId) -> Result<(), Reject> {
    let s = tx.state();
    let Some(me) = s.wizards.get(&wizard) else {
        return Ok(());
    };
    let mut pairs = s.meta().contacts.clone();
    let before = pairs.len();
    for (&other, row) in s.wizards.iter() {
        if other == wizard || pairs.contains(&pair(wizard, other)) {
            continue;
        }
        if sees(s, me.seat, other) || sees(s, row.seat, wizard) {
            pairs.insert(pair(wizard, other));
        }
    }
    if pairs.len() != before {
        MetaWriter::new(tx, ()).set_contacts(pairs);
    }
    Ok(())
}

/// Establishes diplomatic contact between `wizard` and every other wizard in the game
/// (e.g. when `Awareness` is cast). Writes `Meta::contacts` only when a pair is new.
pub fn establish_all_contacts(tx: &mut Tx, wizard: WizardId) {
    let s = tx.state();
    if s.wizards.get(&wizard).is_none() {
        return;
    }
    let mut pairs = s.meta().contacts.clone();
    let before = pairs.len();
    for (&other, _) in s.wizards.iter() {
        if other != wizard {
            pairs.insert(pair(wizard, other));
        }
    }
    if pairs.len() != before {
        MetaWriter::new(tx, ()).set_contacts(pairs);
    }
}

/// `Command::Parley`: the seat's wizard opens diplomacy with another wizard it is in contact with.
pub(crate) struct ParleyCmd;

impl CommandHandler for ParleyCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::Parley { wizard: with } = cmd else {
            unreachable!("dispatched by `handler`");
        };
        let me = wizard_of(s, seat).ok_or(Reject::NoWizard(seat.0))?;
        if s.wizards.get(&WizardId(*with)).is_none() {
            return Err(Reject::UnknownWizard(*with));
        }
        if !in_contact(s, me, WizardId(*with)) {
            return Err(Reject::NoContact(*with));
        }
        Ok(())
    }

    fn apply(
        &self,
        tx: &mut Tx,
        seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::Parley { wizard: with } = cmd else {
            unreachable!("dispatched by `handler`");
        };
        // `validate` found the wizard and the contact, so nothing is written.
        let me = wizard_of(tx.state(), seat).ok_or(Reject::NoWizard(seat.0))?;
        Ok(alloc::vec![(
            EventKind::DiplomacyOpened {
                wizard: me.0,
                with: *with,
            },
            Visibility::All,
        )])
    }
}

/// The decision kind of an AI's treaty proposal to a human (T-101a, DIP-04). Options `accept` and
/// `decline`; the default declines.
pub const TREATY_KIND: &str = "core:decision/treaty";
/// The proposing AI wizard, as `Int`.
pub const TREATY_FROM: &str = "core:treaty/from";
/// The human wizard asked, as `Int`.
pub const TREATY_TO: &str = "core:treaty/to";
/// The offer: 0 a Wizard Pact, 1 an Alliance, 2 Peace.
pub const TREATY_OFFER: &str = "core:treaty/offer";

/// Validates a proposal targeting a human wizard. An AI may offer Pact or Alliance; a human may
/// offer Peace, Pact, Alliance, BreakAlliance, or War.
fn validate_to_human(
    s: &GameState,
    me: WizardId,
    them: WizardId,
    offer: DiploOffer,
) -> Result<(), Reject> {
    if me == them {
        return Err(Reject::InvalidOption("self-diplomacy".into()));
    }
    let proposer = s.wizards.get(&me).ok_or(Reject::UnknownWizard(me.0))?;
    if proposer.rule_profile == RuleProfile::Ai {
        if !matches!(offer, DiploOffer::Pact | DiploOffer::Alliance) {
            return Err(Reject::NotAi(them.0));
        }
        if at_war(s, me, them) {
            return Err(Reject::AlreadyAtWar(them.0));
        }
    } else {
        match offer {
            DiploOffer::War => {
                return if at_war(s, me, them) {
                    Err(Reject::AlreadyAtWar(them.0))
                } else {
                    Ok(())
                };
            }
            DiploOffer::BreakAlliance => {
                let st = status(s, me, them);
                return if matches!(st, TREATY_PACT | TREATY_ALLIANCE) {
                    Ok(())
                } else {
                    Err(Reject::InvalidOption("no-treaty".into()))
                };
            }
            DiploOffer::Peace => {
                if !at_war(s, me, them) {
                    return Err(Reject::NoWar(them.0));
                }
                if has_open_battle_between(s, me, them) {
                    return Err(Reject::InvalidOption("in-battle".into()));
                }
            }
            DiploOffer::Pact | DiploOffer::Alliance => {
                if at_war(s, me, them) {
                    return Err(Reject::AlreadyAtWar(them.0));
                }
                let st = status(s, me, them);
                if offer == DiploOffer::Pact && matches!(st, TREATY_PACT | TREATY_ALLIANCE) {
                    return Err(Reject::InvalidOption("already-pact".into()));
                }
                if offer == DiploOffer::Alliance && st == TREATY_ALLIANCE {
                    return Err(Reject::InvalidOption("already-allied".into()));
                }
            }
            _ => return Err(Reject::NotAi(them.0)),
        }
    }
    let seat = s
        .wizards
        .get(&them)
        .ok_or(Reject::UnknownWizard(them.0))?
        .seat;
    let from = Value::Int(i64::from(me.0));
    if s.decisions.iter().any(|(_, d)| {
        d.kind == TREATY_KIND && d.seat == seat && d.c.get(TREATY_FROM) == Some(&from)
    }) {
        return Err(Reject::InvalidOption("pending".into()));
    }
    crate::decision::check_opening(
        s,
        seat,
        TREATY_KIND,
        &["accept".into(), "decline".into()],
        "decline",
    )?;
    if proposer.rule_profile == RuleProfile::Ai {
        match proposer.relations.get(&them) {
            Some(_) => Ok(()),
            None => Err(Reject::NoRelation(them.0)),
        }
    } else {
        Ok(())
    }
}

/// Opens the treaty decision for the human wizard `them` (T-101a).
fn open_treaty(
    tx: &mut Tx,
    me: WizardId,
    them: WizardId,
    offer: DiploOffer,
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    let offer_code = match offer {
        DiploOffer::Pact => 0,
        DiploOffer::Alliance => 1,
        DiploOffer::Peace => 2,
        _ => return Err(Reject::Unsupported),
    };
    let seat = tx
        .state()
        .wizards
        .get(&them)
        .ok_or(Reject::UnknownWizard(them.0))?
        .seat;
    let mut c = crate::state::Components::new();
    c.insert(TREATY_FROM.into(), Value::Int(i64::from(me.0)));
    c.insert(TREATY_TO.into(), Value::Int(i64::from(them.0)));
    c.insert(TREATY_OFFER.into(), Value::Int(offer_code));
    let deadline = tx.state().meta().turn.saturating_add(1);
    let (_, event) = crate::decision::open(
        tx,
        seat,
        TREATY_KIND,
        alloc::vec!["accept".into(), "decline".into()],
        "decline".into(),
        deadline,
        c,
    );
    Ok(alloc::vec![event])
}

/// The human's answer to a treaty proposal: on `accept` the treaty or peace takes effect, and the
/// proposal is announced either way.
pub(crate) fn resume_treaty(
    tx: &mut Tx,
    decision: mysteries_std::ids::DecisionId,
    option: &str,
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    let row = tx
        .state()
        .decisions
        .get(&decision)
        .cloned()
        .ok_or(Reject::UnknownDecision(decision.0))?;
    let int = |key: &str| match row.c.get(key) {
        Some(Value::Int(n)) => u32::try_from(*n).map_err(|_| Reject::InvalidOption(key.into())),
        _ => Err(Reject::InvalidOption(key.into())),
    };
    let (from, to) = (WizardId(int(TREATY_FROM)?), WizardId(int(TREATY_TO)?));
    let offer = match int(TREATY_OFFER)? {
        0 => DiploOffer::Pact,
        1 => DiploOffer::Alliance,
        2 => DiploOffer::Peace,
        _ => return Err(Reject::InvalidOption(TREATY_OFFER.into())),
    };
    let accepted = if offer == DiploOffer::Peace {
        option == "accept"
            && at_war(tx.state(), from, to)
            && !has_open_battle_between(tx.state(), from, to)
    } else {
        option == "accept" && !at_war(tx.state(), from, to)
    };
    if accepted {
        if offer == DiploOffer::Peace {
            set_status(tx, from, to, TREATY_NONE);
        } else if tx.state().wizards.get(&from).map(|w| w.rule_profile) == Some(RuleProfile::Ai) {
            let rules = tx
                .state()
                .ruleset()
                .diplomacy
                .clone()
                .ok_or(Reject::NoDiploRules)?;
            let (pact, gain) = if offer == DiploOffer::Alliance {
                (TREATY_ALLIANCE, rules.alliance_gain)
            } else {
                (TREATY_PACT, rules.pact_gain)
            };
            let mut relations = tx
                .state()
                .wizards
                .get(&from)
                .map(|w| w.relations.clone())
                .ok_or(Reject::UnknownWizard(from.0))?;
            let rel = relations.entry(to).or_default();
            rel.dp = rel.dp.saturating_add(gain);
            rel.pact = rel.pact.max(pact);
            WizardWriter::new(tx, from).set_relations(relations);
        } else {
            let pact = if offer == DiploOffer::Alliance {
                TREATY_ALLIANCE
            } else {
                TREATY_PACT
            };
            set_status(tx, from, to, pact);
        }
    }
    Ok(alloc::vec![(
        EventKind::DiplomacyProposal {
            from: from.0,
            to: to.0,
            offer,
            accepted,
        },
        Visibility::All,
    )])
}

/// A treaty or threat a wizard may propose (DIP-04, DIP-16). War and breaking are not here (T-096a,
/// T-096b).
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "DiploOffer.d.ts")
)]
pub enum DiploOffer {
    /// Wizard Pact: non-aggression (DIP-14).
    Pact,
    /// Alliance: a pact with mutual defence (DIP-14).
    Alliance,
    /// Peace treaty: ends a war (DIP-14).
    Peace,
    /// A threat (DIP-16): the target's temporary modifiers fall by `threat_temp` and its core DP
    /// by `threat_core`. Never accepted.
    Threat,
    /// A declaration of war (T-096c, DIP-16): always lands, needs no rules. Appended.
    War,
    /// Tribute offered to improve relations (DIP-15, T-822b): `terms.gold` goes to the AI.
    Tribute,
    /// A mutual spell exchange (DIP-15, T-822b): `terms.give` for `terms.take`.
    ExchangeSpells,
    /// Ask the target to join a war against `terms.third` (DIP-17, T-822b).
    AskJoinWar,
    /// The proposer ends its treaty with the target (DIP-17, T-822b).
    BreakAlliance,
}

/// The terms of an offer that carries more than a kind (T-822b, design). Unused fields are
/// ignored by an offer that does not read them.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "DiploTerms.d.ts")
)]
pub struct DiploTerms {
    /// Tribute: the gold the proposer gives.
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub gold: i64,
    /// Exchange: the spell the proposer gives.
    pub give: Option<String>,
    /// Exchange: the spell the proposer takes.
    pub take: Option<String>,
    /// Join-war: the wizard to fight.
    #[cfg_attr(feature = "ts", ts(type = "number | null"))]
    pub third: Option<u32>,
    /// Tribute: the mana the proposer gives (DIP-15, T-856).
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub mana: i64,
}

/// The offer, target and terms of a propose command.
fn parts(cmd: &Command) -> (u32, DiploOffer, DiploTerms) {
    match cmd {
        Command::DiploPropose { to, offer } => (*to, *offer, DiploTerms::default()),
        Command::DiploProposeTerms { to, offer, terms } => (*to, *offer, terms.clone()),
        _ => unreachable!("dispatched by `handler`"),
    }
}

impl DiploOffer {
    /// Whether a handler exists for the offer. The four T-822b offers also need `offers` rules and
    /// hooks, and refuse with `NoDiploRules` without them.
    pub const fn is_live(self) -> bool {
        true
    }

    /// Whether the offer reads `DiploRules::offers` (T-822b).
    const fn needs_offer_rules(self) -> bool {
        matches!(
            self,
            Self::Tribute | Self::ExchangeSpells | Self::AskJoinWar | Self::BreakAlliance
        )
    }
}

/// `Command::DiploPropose`: the seat's wizard proposes a treaty to a wizard it is in contact with.
pub(crate) struct ProposeCmd;

/// The AI's answer, from the stored relation and the ruleset thresholds. Pure.
fn answer(rules: &crate::ruleset::DiploRules, offer: DiploOffer, dp: i64) -> (bool, i64, u8) {
    match offer {
        DiploOffer::Pact if dp >= rules.pact_min_dp => {
            (true, dp.saturating_add(rules.pact_gain), 1)
        }
        DiploOffer::Alliance if dp >= rules.alliance_min_dp => {
            (true, dp.saturating_add(rules.alliance_gain), 2)
        }
        // Peace is refused in `validate` until a war exists (T-096b); a threat is never accepted;
        // other DP is refused here.
        _ => (false, dp, 0),
    }
}

/// Total army strength of `owner` for peace acceptance (DIP-14; standard army comparison): sum of
/// each unit's build cost, or 1 for a unit without a build record.
fn army_strength(s: &GameState, owner: WizardId) -> i64 {
    let r = s.ruleset();
    let mut total = 0i64;
    for (_, u) in s.units.iter() {
        if u.owner != Some(owner) {
            continue;
        }
        let cost = match u.c.get(&r.unit_type_key) {
            Some(Value::Text(t)) => r.builds.get(t).map_or(1, |b| b.cost.max(1)),
            _ => 1,
        };
        total = total.saturating_add(cost);
    }
    total
}

impl CommandHandler for ProposeCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let (to, offer, terms) = parts(cmd);
        let me = wizard_of(s, seat).ok_or(Reject::NoWizard(seat.0))?;
        let them = WizardId(to);
        let row = s.wizards.get(&them).ok_or(Reject::UnknownWizard(to))?;
        if !in_contact(s, me, them) {
            return Err(Reject::NoContact(to));
        }
        if row.rule_profile != RuleProfile::Ai {
            return validate_to_human(s, me, them, offer);
        }
        validate_to_ai(s, me, them, offer, &terms)
    }

    fn apply(
        &self,
        tx: &mut Tx,
        seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let (to, offer, terms) = parts(cmd);
        let me = wizard_of(tx.state(), seat).ok_or(Reject::NoWizard(seat.0))?;
        let them = WizardId(to);
        if tx.state().wizards.get(&them).map(|w| w.rule_profile) != Some(RuleProfile::Ai) {
            if offer == DiploOffer::War {
                let extra = declare_war(tx, me, them);
                let mut events = alloc::vec![(
                    EventKind::DiplomacyProposal {
                        from: me.0,
                        to: them.0,
                        offer: DiploOffer::War,
                        accepted: true,
                    },
                    Visibility::All,
                )];
                events.extend(extra);
                return Ok(events);
            }
            if offer == DiploOffer::BreakAlliance {
                break_treaties(tx, me, them);
                return Ok(alloc::vec![(
                    EventKind::DiplomacyProposal {
                        from: me.0,
                        to: them.0,
                        offer: DiploOffer::BreakAlliance,
                        accepted: true,
                    },
                    Visibility::All,
                )]);
            }
            return open_treaty(tx, me, them, offer);
        }
        let (_, events) = propose_to_ai(tx, me, them, offer, &terms)?;
        Ok(events)
    }
}

/// Validates a diplomatic proposal targeting an AI wizard.
fn validate_to_ai(
    s: &GameState,
    me: WizardId,
    them: WizardId,
    offer: DiploOffer,
    terms: &DiploTerms,
) -> Result<(), Reject> {
    if me == them {
        return Err(Reject::InvalidOption("self-diplomacy".into()));
    }
    let row = s.wizards.get(&them).ok_or(Reject::UnknownWizard(them.0))?;
    if row.rule_profile != RuleProfile::Ai {
        return Err(Reject::Unsupported);
    }
    if !in_contact(s, me, them) {
        return Err(Reject::NoContact(them.0));
    }
    let war = at_war(s, me, them);
    if offer == DiploOffer::War {
        return if war {
            Err(Reject::AlreadyAtWar(them.0))
        } else {
            Ok(())
        };
    }
    if matches!(offer, DiploOffer::Pact | DiploOffer::Alliance) && war {
        return Err(Reject::AlreadyAtWar(them.0));
    }
    let st = status(s, me, them);
    if offer == DiploOffer::Pact && matches!(st, TREATY_PACT | TREATY_ALLIANCE) {
        return Err(Reject::InvalidOption("already-pact".into()));
    }
    if offer == DiploOffer::Alliance && st == TREATY_ALLIANCE {
        return Err(Reject::InvalidOption("already-allied".into()));
    }
    let rules = s.ruleset().diplomacy.as_ref().ok_or(Reject::NoDiploRules)?;
    if offer == DiploOffer::Peace {
        if !war {
            return Err(Reject::NoWar(them.0));
        }
        if has_open_battle_between(s, me, them) {
            return Err(Reject::InvalidOption("in-battle".into()));
        }
        return rules.peace.map(|_| ()).ok_or(Reject::NoDiploRules);
    }
    if offer.needs_offer_rules() {
        validate_offer(s, me, them, offer, terms, rules)?;
    }
    Ok(())
}

/// Returns `ai`'s relation toward `other`, initialising it from `rules.base_of` if the diplomacy
/// phase has not yet run since contact was made.
fn relation_or_init(
    s: &GameState,
    ai: WizardId,
    other: WizardId,
    rules: &crate::ruleset::DiploRules,
) -> Relation {
    let wizard = s.wizards.get(&ai);
    match wizard.and_then(|w| w.relations.get(&other)) {
        Some(r) if r.initialised => r.clone(),
        existing => {
            let base = rules.base_of(wizard.and_then(|w| w.personality.as_deref()));
            let mut r = existing.cloned().unwrap_or_default();
            r.base = base;
            r.dp = base;
            r.initialised = true;
            r
        }
    }
}

/// Executes a diplomatic proposal from `me` (human or AI) toward an AI wizard `them` using the
/// shared validation and answer rules (T-096, T-822b, T-822c). Returns `(accepted, events)`.
pub fn propose_to_ai(
    tx: &mut Tx,
    me: WizardId,
    them: WizardId,
    offer: DiploOffer,
    terms: &DiploTerms,
) -> Result<(bool, Vec<(EventKind, Visibility)>), Reject> {
    validate_to_ai(tx.state(), me, them, offer, terms)?;
    let mut extra = None;
    let mut extra_events = Vec::new();
    let accepted = if offer == DiploOffer::War {
        extra = declare_war(tx, me, them);
        true
    } else {
        let rules = tx
            .state()
            .ruleset()
            .diplomacy
            .clone()
            .ok_or(Reject::NoDiploRules)?;
        let (accepted, write) = if offer.needs_offer_rules() {
            (
                apply_offer(tx, me, them, offer, terms, &rules, &mut extra_events)?,
                None,
            )
        } else if offer == DiploOffer::Peace {
            let peace = rules.peace.ok_or(Reject::NoDiploRules)?;
            // DIP-14: accepted only while the AI is losing (+40 DP, 1d6+7 turns).
            let ok = army_strength(tx.state(), them) < army_strength(tx.state(), me);
            if ok {
                grant_peace(tx, me, them, &peace, &rules);
                (true, None)
            } else {
                (false, None)
            }
        } else {
            let mut next = relation_or_init(tx.state(), them, me, &rules);
            if offer == DiploOffer::Threat {
                // DIP-16: a threat always lands; core DP and four temporary modifiers fall.
                // Write the relation drop before `threat_yield`, so a peace payout (`grant_peace`)
                // is not overwritten by a stale `next` copy.
                next.dp = next.dp.saturating_add(rules.threat_core);
                next.treaty = next.treaty.saturating_add(rules.threat_temp);
                next.peace = next.peace.saturating_add(rules.threat_temp);
                next.exchange = next.exchange.saturating_add(rules.threat_temp);
                next.cold_shoulder = next.cold_shoulder.saturating_add(rules.threat_temp);
                let mut relations = tx
                    .state()
                    .wizards
                    .get(&them)
                    .map(|w| w.relations.clone())
                    .unwrap_or_default();
                relations.insert(me, next);
                WizardWriter::new(tx, them).set_relations(relations);
                let yielded = threat_yield(tx, me, them, &rules)?;
                (yielded, None)
            } else {
                let (ok, dp, pact) = answer(&rules, offer, next.dp);
                if ok {
                    next.dp = dp;
                    next.pact = next.pact.max(pact);
                    (true, Some(next))
                } else {
                    (false, None)
                }
            }
        };
        if let Some(next) = write {
            let treaty_level = next.pact;
            let mut relations = tx
                .state()
                .wizards
                .get(&them)
                .map(|w| w.relations.clone())
                .unwrap_or_default();
            relations.insert(me, next);
            WizardWriter::new(tx, them).set_relations(relations);
            if matches!(offer, DiploOffer::Pact | DiploOffer::Alliance) {
                set_status(tx, me, them, treaty_level);
            }
        }
        accepted
    };
    let mut events = alloc::vec![(
        EventKind::DiplomacyProposal {
            from: me.0,
            to: them.0,
            offer,
            accepted,
        },
        Visibility::All,
    )];
    events.extend(extra);
    events.extend(extra_events);
    Ok((accepted, events))
}

/// Peace between `me` and the AI `them`: the status ends, the peace clock starts and the AI's DP
/// rises (DIP-14). The caller decided that the AI agrees.
fn grant_peace(
    tx: &mut Tx,
    me: WizardId,
    them: WizardId,
    peace: &crate::ruleset::PeaceRules,
    rules: &crate::ruleset::DiploRules,
) {
    set_status(tx, me, them, TREATY_NONE);
    let turns = peace.duration_base.saturating_add(i64::from(tx.draw_die(
        DIPLOMACY_STREAM,
        u64::from(them.0),
        peace.duration_die.max(1),
    )));
    if turns > 0 {
        let mut acc = tx.state().meta().accumulators.clone();
        acc.insert(peace_key(me, them), turns);
        MetaWriter::new(tx, ()).set_accumulators(acc);
    }
    let mut next = relation_or_init(tx.state(), them, me, rules);
    next.dp = next.dp.saturating_add(peace.gain);
    next.pact = TREATY_NONE;
    let mut relations = tx
        .state()
        .wizards
        .get(&them)
        .map(|w| w.relations.clone())
        .unwrap_or_default();
    relations.insert(me, next);
    WizardWriter::new(tx, them).set_relations(relations);
}

/// What a landed threat yields (DIP-13, DIP-16): never ends a war automatically,
/// respects the per-turn limit and the `cold_shoulder + dp >= -100` talk threshold, and pays
/// `threat_payout_pct` of the AI's gold through the hook. `false` when the rules or the
/// hook are missing, at war, already threatened this turn, or below the talk threshold.
fn threat_yield(
    tx: &mut Tx,
    me: WizardId,
    them: WizardId,
    rules: &crate::ruleset::DiploRules,
) -> Result<bool, Reject> {
    let Some(offers) = rules.offers else {
        return Ok(false);
    };
    if at_war(tx.state(), me, them) {
        return Ok(false);
    }
    let turn = i64::from(tx.state().meta().turn);
    let t_key = pair_key(THREAT_TURN_PREFIX, me, them);
    if tx.state().meta().accumulators.get(&t_key).copied() == Some(turn) {
        return Ok(false);
    }
    let mut acc = tx.state().meta().accumulators.clone();
    acc.insert(t_key, turn);
    MetaWriter::new(tx, ()).set_accumulators(acc);
    let refuses = tx
        .state()
        .wizards
        .get(&them)
        .and_then(|w| w.relations.get(&me))
        .is_none_or(|r| r.cold_shoulder.saturating_add(r.dp) < REFUSE_TALK_THRESHOLD);
    if refuses {
        return Ok(false);
    }
    let Some(pay) = tx.state().phase_rules().diplo_hooks().pay_after_threat else {
        return Ok(false);
    };
    let gold = tx
        .state()
        .wizards
        .get(&them)
        .map_or(0, |w| w.gold)
        .saturating_mul(offers.threat_payout_pct.clamp(0, 100))
        / 100;
    if gold <= 0 {
        return Ok(false);
    }
    pay(tx, them, me, gold)?;
    Ok(true)
}

/// The shared checks of the four T-822b offers (validate only reads).
fn validate_offer(
    s: &GameState,
    me: WizardId,
    them: WizardId,
    offer: DiploOffer,
    terms: &DiploTerms,
    rules: &crate::ruleset::DiploRules,
) -> Result<(), Reject> {
    rules.offers.ok_or(Reject::NoDiploRules)?;
    let bad = |m: &str| Err(Reject::InvalidOption(m.into()));
    let mine = s.wizards.get(&me).ok_or(Reject::UnknownWizard(me.0))?;
    let theirs = s.wizards.get(&them).ok_or(Reject::UnknownWizard(them.0))?;
    match offer {
        DiploOffer::Tribute => {
            let kinds = u8::from(terms.gold > 0)
                + u8::from(terms.mana > 0)
                + u8::from(terms.give.is_some());
            if terms.gold < 0 || terms.mana < 0 || kinds != 1 {
                return bad("tribute-gold");
            }
            if terms.gold > 0 {
                if mine.gold < terms.gold {
                    return Err(Reject::InsufficientGold {
                        price: terms.gold,
                        gold: mine.gold,
                    });
                }
            } else if terms.mana > 0 {
                if mine.mana < terms.mana {
                    return Err(Reject::InsufficientMana {
                        price: terms.mana,
                        mana: mine.mana,
                    });
                }
            } else if let Some(give) = terms.give.as_deref() {
                if !mine.known.contains(give) {
                    return Err(Reject::SpellNotKnown(give.into()));
                }
                if theirs.known.contains(give) {
                    return bad("tribute-already-known");
                }
                let hooks = s.phase_rules().diplo_hooks();
                let receivable = hooks
                    .spell_receivable
                    .as_ref()
                    .ok_or(Reject::NoDiploRules)?;
                if !receivable(s, them, give) {
                    return bad("tribute-not-receivable");
                }
            }
        }
        DiploOffer::ExchangeSpells => {
            let hooks = s.phase_rules().diplo_hooks();
            let receivable = hooks
                .spell_receivable
                .as_ref()
                .ok_or(Reject::NoDiploRules)?;
            if hooks.exchange_accepted.is_none() {
                return Err(Reject::NoDiploRules);
            }
            let (Some(give), Some(take)) = (terms.give.as_deref(), terms.take.as_deref()) else {
                return bad("exchange-spells");
            };
            if !mine.known.contains(give) {
                return Err(Reject::SpellNotKnown(give.into()));
            }
            if !theirs.known.contains(take) {
                return bad("exchange-take-unknown");
            }
            if theirs.known.contains(give) || mine.known.contains(take) {
                return bad("exchange-already-known");
            }
            // Researchability and realm exclusivity ().
            if !receivable(s, them, give) || !receivable(s, me, take) {
                return bad("exchange-not-receivable");
            }
        }
        DiploOffer::AskJoinWar => {
            let Some(third) = terms.third.map(WizardId) else {
                return bad("join-war-third");
            };
            if third == me || third == them || s.wizards.get(&third).is_none() {
                return bad("join-war-third");
            }
            if at_war(s, them, third) {
                return Err(Reject::AlreadyAtWar(third.0));
            }
        }
        DiploOffer::BreakAlliance => {
            let t = status(s, me, them);
            if t != TREATY_PACT && t != TREATY_ALLIANCE {
                return bad("no-treaty");
            }
        }
        _ => {}
    }
    Ok(())
}

/// Applies one of the four T-822b offers; returns whether the AI accepted.
fn apply_offer(
    tx: &mut Tx,
    me: WizardId,
    them: WizardId,
    offer: DiploOffer,
    terms: &DiploTerms,
    rules: &crate::ruleset::DiploRules,
    events: &mut Vec<(EventKind, Visibility)>,
) -> Result<bool, Reject> {
    let o = rules.offers.ok_or(Reject::NoDiploRules)?;
    let mut next = relation_or_init(tx.state(), them, me, rules);
    let accepted = match offer {
        DiploOffer::Tribute => {
            if terms.gold > 0 {
                let (mine, theirs) = {
                    let w = &tx.state().wizards;
                    (
                        w.get(&me).map_or(0, |x| x.gold),
                        w.get(&them).map_or(0, |x| x.gold),
                    )
                };
                WizardWriter::new(tx, me).set_gold(mine.saturating_sub(terms.gold));
                WizardWriter::new(tx, them).set_gold(theirs.saturating_add(terms.gold));
                next.dp = next
                    .dp
                    .saturating_add(terms.gold / o.tribute_gold_per_dp.max(1));
            } else if terms.mana > 0 {
                let (mine, theirs) = {
                    let w = &tx.state().wizards;
                    (
                        w.get(&me).map_or(0, |x| x.mana),
                        w.get(&them).map_or(0, |x| x.mana),
                    )
                };
                WizardWriter::new(tx, me).set_mana(mine.saturating_sub(terms.mana));
                WizardWriter::new(tx, them).set_mana(theirs.saturating_add(terms.mana));
                next.dp = next
                    .dp
                    .saturating_add(terms.mana / o.tribute_gold_per_dp.max(1));
            } else if let Some(give) = terms.give.as_deref() {
                let mut known = tx
                    .state()
                    .wizards
                    .get(&them)
                    .map(|w| w.known.clone())
                    .unwrap_or_default();
                known.insert(give.into());
                WizardWriter::new(tx, them).set_known(known);
                next.dp = next.dp.saturating_add(o.exchange_gain.max(10));
            }
            true
        }
        DiploOffer::ExchangeSpells => {
            let (Some(give), Some(take)) = (terms.give.as_deref(), terms.take.as_deref()) else {
                return Err(Reject::InvalidOption("exchange-spells".into()));
            };
            let hook = tx
                .state()
                .phase_rules()
                .diplo_hooks()
                .exchange_accepted
                .ok_or(Reject::NoDiploRules)?;
            let treaty = status(tx.state(), me, them);
            let min = if treaty == TREATY_ALLIANCE {
                o.exchange_min_dp / 2
            } else {
                o.exchange_min_dp
            };
            let listed = next.dp >= min;
            let chance = (o.exchange_roll_base + next.dp - min).clamp(0, 100);
            let roll = i64::from(tx.draw_die(DIPLOMACY_STREAM, u64::from(them.0), 100));
            let ok = hook(tx.state(), listed, roll <= chance);
            if ok {
                for (who, spell) in [(me, take), (them, give)] {
                    let mut known = tx
                        .state()
                        .wizards
                        .get(&who)
                        .map(|w| w.known.clone())
                        .unwrap_or_default();
                    known.insert(spell.into());
                    WizardWriter::new(tx, who).set_known(known);
                }
                next.dp = next.dp.saturating_add(o.exchange_gain);
                next.treaty = next.treaty.saturating_add(o.exchange_temp);
                next.peace = next.peace.saturating_add(o.exchange_temp);
                next.exchange = next.exchange.saturating_add(o.exchange_temp);
                next.cold_shoulder = next.cold_shoulder.saturating_add(o.exchange_temp);
            } else {
                next.exchange = next.exchange.saturating_add(o.exchange_fail);
            }
            ok
        }
        DiploOffer::AskJoinWar => {
            let third = WizardId(terms.third.ok_or(Reject::NoDiploRules)?);
            if next.dp >= o.join_war_min_dp {
                next.dp = next.dp.saturating_add(o.join_war_gain);
                events.extend(declare_war(tx, them, third));
                true
            } else {
                false
            }
        }
        DiploOffer::BreakAlliance => {
            break_treaties(tx, me, them);
            return Ok(true);
        }
        _ => false,
    };
    let mut relations = tx
        .state()
        .wizards
        .get(&them)
        .map(|w| w.relations.clone())
        .unwrap_or_default();
    relations.insert(me, next);
    WizardWriter::new(tx, them).set_relations(relations);
    Ok(accepted)
}
