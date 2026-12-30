//! Overland spell targeting (T-083a; MAG-10, AT-MAG-10; design).
//!
//! A targeted overland spell that reaches its cost opens a `spell.target` decision for its
//! caster's seat (`open_for_cast`, called by `core:spellCasting`). The answer is the target,
//! written `unit:<id>`, `city:<id>`, `wizard:<id>`, `node:<id>` or `tile:<plane>,<x>,<y>`. The
//! empty answer cancels the cast and keeps the mana spent; so does the timeout default.
//!
//! The spell's content gives the rule (`TargetRule`: a kind and a reach, from the record's
//! `targets`). The decision stores the rule's text in its components, so the continuation
//! checks the answer with `check` without reading content. Only the seat that answers can
//! resume the cast (`Decide` checks the seat).

use alloc::string::String;
use alloc::vec::Vec;

use mysteries_map::TileRef;
use mysteries_std::ids::{CityId, DecisionId, SeatId, UnitId, WizardId};
use mysteries_std::value::Value;

use crate::decision;
use crate::state::{
    Components, Decision, Enchantment, GameState, MetaWriter, TargetRef, WizardWriter, OWNER,
};
use crate::tx::Tx;
use crate::{EventKind, Reject, Visibility};

/// The decision kind of the target prompt. `decision::CONTINUATIONS` resumes it with `resume`.
pub const SPELL_TARGET_KIND: &str = "spell.target";
/// The caster, as an `Int` wizard ID.
pub const WIZARD_KEY: &str = "core:target/wizard";
/// The spell being cast, as text.
pub const SPELL_KEY: &str = "core:target/spell";
/// The rule the answer must meet, as its canonical text (`TargetRule::text`).
pub const RULE_KEY: &str = "core:target/rule";
/// Set only for an enchantment spell: its upkeep per turn, as `Int`. The answer then creates the
/// enchantment on the target (`ENCHANT_COST_KEY` holds its cost).
pub const ENCHANT_KEY: &str = "core:target/enchant";
/// The mana the enchantment spell cost, as `Int`, next to `ENCHANT_KEY`.
pub const ENCHANT_COST_KEY: &str = "core:target/enchantCost";

/// Accumulator key prefix of a city's Spell Ward: `core:ward.<city>` holds the warded realm's
/// ordinal plus one. A missing key is an unwarded city, so older saves keep their hashes.
pub const WARD_PREFIX: &str = "core:ward.";

fn ward_key(city: CityId) -> String {
    alloc::format!("{WARD_PREFIX}{}", city.0)
}

/// The realm ordinal the city's Spell Ward blocks, if the city is warded (MAG-16, design).
pub fn ward_realm(s: &GameState, city: CityId) -> Option<i64> {
    let raw = *s.meta().accumulators.get(&ward_key(city))?;
    raw.checked_sub(1)
}

/// Sets (`Some(realm)`) or removes (`None`) the city's Spell Ward. The realm ordinal is the caller's
/// index into the realm list from content; the stored value is that ordinal plus one.
pub fn set_ward(tx: &mut Tx, city: CityId, realm: Option<i64>) -> Result<(), Reject> {
    let mut all = tx.state().meta().accumulators.clone();
    match realm {
        Some(r) => {
            let stored = r.checked_add(1).ok_or(Reject::Overflow)?;
            all.insert(ward_key(city), stored);
        }
        None => {
            all.remove(&ward_key(city));
        }
    }
    MetaWriter::new(tx, ()).set_accumulators(all);
    Ok(())
}

/// Whether a city's Spell Ward refuses a spell of `spell_realm` (the `spell.beforeCast` check for a
/// city target, MAG-16). A warded city refuses only the matching realm; an unwarded one refuses none.
pub fn ward_refuses(s: &GameState, city: CityId, spell_realm: i64) -> bool {
    ward_realm(s, city) == Some(spell_realm)
}

/// The suffix a Spell Ward answer adds to its city target to choose the realm: `city:<id>/realm:<n>`
/// (the realm ordinal, MAG-16).
const REALM_SUFFIX: &str = "/realm:";

/// What a target is.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TargetKind {
    Unit,
    City,
    Tile,
    Wizard,
    Node,
    Enchantment,
}

impl TargetKind {
    fn name(self) -> &'static str {
        match self {
            TargetKind::Unit => "unit",
            TargetKind::City => "city",
            TargetKind::Tile => "tile",
            TargetKind::Wizard => "wizard",
            TargetKind::Node => "node",
            TargetKind::Enchantment => "enchantment",
        }
    }

    fn parse(name: &str) -> Option<TargetKind> {
        [
            TargetKind::Unit,
            TargetKind::City,
            TargetKind::Tile,
            TargetKind::Wizard,
            TargetKind::Node,
            TargetKind::Enchantment,
        ]
        .into_iter()
        .find(|k| k.name() == name)
    }
}

/// Whose target it may be. `Enemy` is anything not owned by the caster, owner-less included
/// (neutral cities, guardians and monsters).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Reach {
    Any,
    Own,
    Enemy,
}

/// A spell's target rule: a kind and a reach. A tile has no owner, so it is only ever `Any`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct TargetRule {
    pub kind: TargetKind,
    pub reach: Reach,
}

impl TargetRule {
    /// Parses a record's `targets`: `<kind>`, `own-<kind>` or `enemy-<kind>`, where the kind is
    /// `unit`, `city`, `wizard`, `node` or `tile`. `None` for anything else, and for a reach on a
    /// tile.
    pub fn parse(text: &str) -> Option<TargetRule> {
        let (reach, kind) = if let Some(k) = text.strip_prefix("own-") {
            (Reach::Own, k)
        } else if let Some(k) = text.strip_prefix("enemy-") {
            (Reach::Enemy, k)
        } else {
            (Reach::Any, text)
        };
        let kind = TargetKind::parse(kind)?;
        if kind == TargetKind::Tile && reach != Reach::Any {
            return None;
        }
        Some(TargetRule { kind, reach })
    }

    /// The canonical text `parse` reads back.
    pub fn text(&self) -> String {
        let prefix = match self.reach {
            Reach::Any => "",
            Reach::Own => "own-",
            Reach::Enemy => "enemy-",
        };
        alloc::format!("{prefix}{}", self.kind.name())
    }
}

fn refuse(option: &str) -> Reject {
    Reject::InvalidOption(option.into())
}

fn parse_id(text: &str, option: &str) -> Result<u32, Reject> {
    text.parse().map_err(|_| refuse(option))
}

/// Checks one answer against `rule` for `caster`. `Ok` when the target exists, is of the rule's
/// kind and meets its reach. Reads state only; nothing is written.
pub fn check(
    s: &GameState,
    caster: WizardId,
    rule: TargetRule,
    option: &str,
) -> Result<(), Reject> {
    let (kind, rest) = option.split_once(':').ok_or_else(|| refuse(option))?;
    if TargetKind::parse(kind) != Some(rule.kind) {
        return Err(refuse(option));
    }
    let owner: Option<WizardId> = match rule.kind {
        TargetKind::Tile => {
            let mut parts = rest.split(',');
            let plane = parts.next().and_then(|p| p.parse::<u8>().ok());
            let x = parts.next().and_then(|p| p.parse::<u16>().ok());
            let y = parts.next().and_then(|p| p.parse::<u16>().ok());
            let (Some(plane), Some(x), Some(y), None) = (plane, x, y, parts.next()) else {
                return Err(refuse(option));
            };
            s.map
                .index(TileRef { plane, x, y })
                .map_err(|_| refuse(option))?;
            return Ok(());
        }
        TargetKind::Unit => {
            let id = UnitId(parse_id(rest, option)?);
            s.units.get(&id).ok_or_else(|| refuse(option))?.owner
        }
        TargetKind::City => {
            let id = CityId(parse_id(rest, option)?);
            let city = s.cities.get(&id).ok_or_else(|| refuse(option))?;
            match city.c.get(OWNER) {
                Some(Value::Int(n)) => u32::try_from(*n).ok().map(WizardId),
                _ => None,
            }
        }
        TargetKind::Wizard => {
            let id = WizardId(parse_id(rest, option)?);
            if !s.wizards.contains(&id) {
                return Err(refuse(option));
            }
            Some(id)
        }
        TargetKind::Node => {
            let id = mysteries_std::ids::SiteId(parse_id(rest, option)?);
            let rules = &s.ruleset().nodes;
            let site = s.sites.get(&id).ok_or_else(|| refuse(option))?;
            let is_node = matches!(
                site.c.get(&rules.kind_key),
                Some(Value::Text(k)) if *k == rules.kind
            );
            if !is_node {
                return Err(refuse(option));
            }
            match site.c.get(OWNER) {
                Some(Value::Int(n)) => u32::try_from(*n).ok().map(WizardId),
                _ => None,
            }
        }
        TargetKind::Enchantment => {
            let id = mysteries_std::ids::EnchId(parse_id(rest, option)?);
            let ench = s.enchantments.get(&id).ok_or_else(|| refuse(option))?;
            if ench.target != TargetRef::World {
                return Err(refuse(option));
            }
            Some(ench.caster)
        }
    };
    let ok = match rule.reach {
        Reach::Any => true,
        Reach::Own => owner == Some(caster),
        Reach::Enemy => owner != Some(caster),
    };
    if ok {
        Ok(())
    } else {
        Err(refuse(option))
    }
}

/// The caster a `spell.target` decision belongs to.
fn caster_of(d: &Decision) -> Option<WizardId> {
    match d.c.get(WIZARD_KEY) {
        Some(Value::Int(n)) => u32::try_from(*n).ok().map(WizardId),
        _ => None,
    }
}

/// Whether `wizard` already has an open target prompt. The phase opens one only when none is
/// open, so a cast that waits on its seat is not prompted again each turn.
pub fn is_awaiting(s: &GameState, wizard: WizardId) -> bool {
    s.decisions
        .iter()
        .any(|(_, d)| d.kind == SPELL_TARGET_KIND && caster_of(d) == Some(wizard))
}

/// Opens the target prompt for `wizard`'s finished `spell` on `seat`. The prompt has no fixed
/// options; `rule` is stored in it for `resume` to check the answer. `enchant` is `(upkeep, cost)`
/// for an enchantment spell (MAG-14), so the answer creates its row. Returns the
/// `decision.required` event.
pub fn open_for_cast(
    tx: &mut Tx,
    seat: SeatId,
    wizard: WizardId,
    spell: &str,
    rule: TargetRule,
    enchant: Option<(i64, i64)>,
) -> Result<(EventKind, Visibility), Reject> {
    let mut options: Vec<String> = if rule.kind == TargetKind::Wizard {
        tx.state()
            .wizards
            .iter()
            .filter(|(&id, _)| {
                !crate::outcome::is_defeated(tx.state(), id)
                    && match rule.reach {
                        Reach::Any => true,
                        Reach::Own => id == wizard,
                        Reach::Enemy => id != wizard,
                    }
            })
            .map(|(&id, _)| alloc::format!("wizard:{}", id.0))
            .collect()
    } else {
        Vec::new()
    };
    if !options.is_empty() {
        options.push(String::new());
    }
    decision::check_opening(tx.state(), seat, SPELL_TARGET_KIND, &options, "")?;
    let deadline = tx.state().meta().turn.saturating_add(1);
    let mut c = Components::new();
    c.insert(WIZARD_KEY.into(), Value::Int(i64::from(wizard.0)));
    c.insert(SPELL_KEY.into(), Value::Text(spell.into()));
    c.insert(RULE_KEY.into(), Value::Text(rule.text()));
    if let Some((upkeep, cost)) = enchant {
        c.insert(ENCHANT_KEY.into(), Value::Int(upkeep));
        c.insert(ENCHANT_COST_KEY.into(), Value::Int(cost));
    }
    let (_, event) = decision::open(
        tx,
        seat,
        SPELL_TARGET_KIND,
        options,
        String::new(),
        deadline,
        c,
    );
    Ok(event)
}

/// The enchantment target a legal answer names: a unit, city or wizard. Other kinds (node,
/// tile) take no enchantment.
pub fn enchant_target(option: &str) -> Option<TargetRef> {
    let (kind, rest) = option.split_once(':')?;
    let id: u32 = rest.parse().ok()?;
    match kind {
        "unit" => Some(TargetRef::Unit(UnitId(id))),
        "city" => Some(TargetRef::City(CityId(id))),
        "wizard" => Some(TargetRef::Wizard(WizardId(id))),
        "node" => Some(TargetRef::Site(mysteries_std::ids::SiteId(id))),
        _ => None,
    }
}

/// Removes every open target prompt of `wizard`, for `SpellCancel`.
pub fn close_for(tx: &mut Tx, wizard: WizardId) {
    let ids: Vec<DecisionId> = tx
        .state()
        .decisions
        .iter()
        .filter(|(_, d)| d.kind == SPELL_TARGET_KIND && caster_of(d) == Some(wizard))
        .map(|(id, _)| *id)
        .collect();
    for id in ids {
        tx.remove::<Decision>(&id);
    }
}

/// Whether `option` is a valid target for `spell` cast by `wizard` under `rule` (`is_enchant`
/// checks duplicate enchantments on the target), including any spell-specific target predicate
/// registered on `s.phase_rules()`.
pub fn is_valid_spell_target(
    s: &GameState,
    wizard: WizardId,
    spell: &str,
    rule: TargetRule,
    is_enchant: bool,
    option: &str,
) -> bool {
    if option.is_empty() {
        return true;
    }
    let ward_spell =
        !s.ruleset().spell_ward_record.is_empty() && s.ruleset().spell_ward_record == spell;
    let target_part = match option.split_once(REALM_SUFFIX) {
        Some((target, realm)) if ward_spell => {
            if realm.parse::<i64>().is_err() {
                return false;
            }
            target
        }
        _ => option,
    };
    if check(s, wizard, rule, target_part).is_err() {
        return false;
    }
    if is_enchant {
        if let Some(target) = enchant_target(target_part) {
            if s.enchantments
                .iter()
                .any(|(_, e)| e.target == target && e.record == spell)
            {
                return false;
            }
        }
    }
    if let Some(pred) = s.phase_rules().spell_target_check(spell) {
        if !pred(s, wizard, target_part) {
            return false;
        }
    }
    true
}

/// Whether `option` is a valid target for the open `spell.target` `decision`.
pub fn is_valid_target(s: &GameState, decision: DecisionId, option: &str) -> bool {
    let Some(row) = s.decisions.get(&decision) else {
        return false;
    };
    let Some(wizard) = caster_of(row) else {
        return false;
    };
    let Some(Value::Text(spell)) = row.c.get(SPELL_KEY) else {
        return false;
    };
    let Some(Value::Text(rule_text)) = row.c.get(RULE_KEY) else {
        return false;
    };
    let Some(rule) = TargetRule::parse(rule_text) else {
        return false;
    };
    is_valid_spell_target(
        s,
        wizard,
        spell,
        rule,
        row.c.contains_key(ENCHANT_KEY),
        option,
    )
}

/// Resumes a cast with the seat's answer. The empty answer cancels the cast (the mana stays
/// spent). Any other answer must meet the rule (`check`), or the command is refused and nothing
/// changes; a legal one completes the spell with `SpellCastDone`.
pub(crate) fn resume(
    tx: &mut Tx,
    decision: DecisionId,
    option: &str,
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    let row = tx
        .state()
        .decisions
        .get(&decision)
        .cloned()
        .ok_or(Reject::UnknownDecision(decision.0))?;
    let wizard = caster_of(&row).ok_or(Reject::UnknownDecision(decision.0))?;
    let spell = match row.c.get(SPELL_KEY) {
        Some(Value::Text(name)) => name.clone(),
        _ => return Err(Reject::UnknownDecision(decision.0)),
    };
    let rule = match row.c.get(RULE_KEY) {
        Some(Value::Text(text)) => {
            TargetRule::parse(text).ok_or(Reject::UnknownDecision(decision.0))?
        }
        _ => return Err(Reject::UnknownDecision(decision.0)),
    };
    let caster = tx
        .state()
        .wizards
        .get(&wizard)
        .cloned()
        .ok_or(Reject::UnknownWizard(wizard.0))?;
    if caster.casting.as_deref() != Some(spell.as_str()) {
        return Err(Reject::NotCasting);
    }
    let spent = caster.cast_spent;
    // Spell Ward names its realm after the city (`city:<id>/realm:<n>`); the rest is the target.
    let ward_spell = !tx.state().ruleset().spell_ward_record.is_empty()
        && tx.state().ruleset().spell_ward_record == spell;
    let (option, ward_pick) = match option.split_once(REALM_SUFFIX) {
        Some((target, realm)) if ward_spell => (
            target,
            Some(realm.parse::<i64>().map_err(|_| refuse(option))?),
        ),
        _ => (option, None),
    };
    if ward_spell && !option.is_empty() && ward_pick.is_none() {
        return Err(refuse(option));
    }
    if !option.is_empty() {
        check(tx.state(), wizard, rule, option)?;
        if row.c.contains_key(ENCHANT_KEY) {
            if let Some(target) = enchant_target(option) {
                if tx
                    .state()
                    .enchantments
                    .iter()
                    .any(|(_, e)| e.target == target && e.record == spell)
                {
                    return Err(Reject::AlreadyInEffect(spell));
                }
            }
        }
    }
    // `spell.beforeCast` (MAG-16): a warded city refuses a curse of the warded realm. The mana
    // stays spent and no enchantment is made.
    let city = match enchant_target(option) {
        Some(TargetRef::City(c)) => Some(c),
        _ => None,
    };
    let warded = city.is_some_and(|c| {
        tx.state()
            .ruleset()
            .spell_realms
            .get(&spell)
            .is_some_and(|r| {
                ward_refuses(tx.state(), c, *r)
                    || (*r < 63
                        && crate::enchant::sum_on(
                            tx.state(),
                            TargetRef::City(c),
                            "city:immuneMask",
                        ) >> *r
                            & 1
                            != 0)
            })
    });
    if warded {
        let mut writer = WizardWriter::new(tx, wizard);
        writer.set_casting(None);
        writer.set_cast_spent(0);
        return Ok(alloc::vec![(
            EventKind::SpellCastCancelled {
                wizard: wizard.0,
                spell,
                spent,
            },
            Visibility::All,
        )]);
    }
    let mut cleansed = alloc::vec::Vec::new();
    if let (false, Some(Value::Int(upkeep)), Some(Value::Int(cost)), Some(target)) = (
        option.is_empty(),
        row.c.get(ENCHANT_KEY),
        row.c.get(ENCHANT_COST_KEY),
        enchant_target(option),
    ) {
        tx.create_enchantment(Enchantment {
            target,
            caster: wizard,
            record: spell.clone(),
            upkeep: *upkeep,
            cost: *cost,
        });
        if let TargetRef::City(c) = target {
            if crate::enchant::has_rule(tx.state(), &spell, "city:cleanse") {
                cleansed = crate::enchant::cleanse_city(tx, c);
            }
        }
    }
    if let (Some(realm), Some(c)) = (ward_pick, city) {
        set_ward(tx, c, Some(realm))?;
    }
    if !option.is_empty() {
        // The spell's own effect on the answered target (T-660), e.g. a relocation.
        if let Some(effect) = tx.state().phase_rules().spell_effect(&spell) {
            effect(tx, wizard, Some(option))?;
        }
        // A relocated target refreshes the caster's vision (, Nature's Eye and friends).
        crate::units::stamp_wizard(tx, wizard)?;
    }
    let mut writer = WizardWriter::new(tx, wizard);
    writer.set_casting(None);
    writer.set_cast_spent(0);
    let kind = if option.is_empty() {
        EventKind::SpellCastCancelled {
            wizard: wizard.0,
            spell,
            spent,
        }
    } else {
        EventKind::SpellCastDone {
            wizard: wizard.0,
            spell,
        }
    };
    let mut events = cleansed;
    events.push((kind, Visibility::All));
    Ok(events)
}
