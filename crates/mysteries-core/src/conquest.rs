//! Conquest of cities (T-072; CTY-18, CMB-31, ECO-14, AT-CTY-15; design to design).
//!
//! A stack that walks onto an enemy city with no units in it captures the city without a battle
//! (CMB-31, `units` calls [`begin`]). A city battle the attacker wins ends the same way
//! (`battle::finish`). [`begin`] asks the attacker to raze or occupy when the wizard's Raze City
//! setting is on; otherwise it occupies at once. The resolution works out the gold, the
//! fame and the owner change from the ruleset's `conquest` numbers, and raises
//! `city.fortressLost` when a fortress falls.

use alloc::string::String;
use alloc::vec::Vec;

use mysteries_map::{flag, LayerKey, TileRef};
use mysteries_std::ids::{CityId, DecisionId, WizardId};
use mysteries_std::value::Value;

use crate::cities::{buildings_of, city_tile, int_of, owner_of};
use crate::decision;
use crate::options::{OptionValue, RAZE_CITY};
use crate::ruleset::ConquestRules;
use crate::state::{
    City, CityWriter, Components, Enchantment, GameState, MetaWriter, TargetRef, WizardWriter,
    BUILD, OWNER, QUEUE,
};
use crate::tx::Tx;
use crate::units::stamp_wizard;
use crate::{EventKind, Reject, Visibility};

/// The decision kind of the raze-or-occupy prompt. `decision::CONTINUATIONS` resumes it.
pub const CONQUEST_KIND: &str = "conquest.razeOrOccupy";
/// Occupy the city: the attacker keeps it and takes the owner's gold share.
pub const OCCUPY: &str = "occupy";
/// Raze the city: it is removed, and its buildings return gold.
pub const RAZE: &str = "raze";
/// The hook raised when a fortress city changes hands (T-087 banishment).
pub const FORTRESS_LOST_HOOK: &str = "city.fortressLost";
/// The hook raised when a wizard loses a city while owning fewer than two (standard banishment).
pub const CITY_LOST_HOOK: &str = "wizard.cityLost";
/// The city's damage counter during a city battle (standard City damage, T-072a). Absent is 0.
pub const DAMAGE_KEY: &str = "core:city/damage";
/// The RNG stream of a city battle's citizen and building losses, keyed by city.
pub const LOSS_STREAM: &str = "conquest.losses";

/// The city the prompt is about, as an `Int`.
pub const CITY_KEY: &str = "core:conquest/city";
/// The attacking wizard, as an `Int`.
pub const WIZARD_KEY: &str = "core:conquest/wizard";

/// The RNG stream a fortress conqueror's random spells draw from, keyed by the conqueror (DIP-10).
pub const LOOT_STREAM: &str = "conquest.loot";

/// The conqueror of a fortress takes a share of the victim's mana and gold, up to `spells_max`
/// random spells the victim knew and the conqueror lacks (and can learn), and the loot fame
/// (DIP-10, T-087a). Reads the victim's reserves before the city's own gold share is taken.
/// Does nothing without loot rules.
fn loot_fortress(tx: &mut Tx, victim: WizardId, attacker: WizardId) -> Result<i64, Reject> {
    let Some(loot) = tx.state().ruleset().loot else {
        return Ok(0);
    };
    let victim_row = tx
        .state()
        .wizards
        .get(&victim)
        .cloned()
        .ok_or(Reject::UnknownWizard(victim.0))?;
    let attacker_row = tx
        .state()
        .wizards
        .get(&attacker)
        .cloned()
        .ok_or(Reject::UnknownWizard(attacker.0))?;
    let mana = victim_row
        .mana
        .checked_mul(loot.mana_share_pct)
        .ok_or(Reject::Overflow)?
        / 100;
    let gold = victim_row
        .gold
        .checked_mul(loot.gold_share_pct)
        .ok_or(Reject::Overflow)?
        / 100;
    let mut spells: Vec<String> = Vec::new();
    {
        let mut pool: Vec<String> = victim_row
            .known
            .iter()
            .filter(|s| !attacker_row.known.contains(*s) && attacker_row.learnable.contains(*s))
            .cloned()
            .collect();
        let want = usize::try_from(loot.spells_max.max(0)).unwrap_or(0);
        while spells.len() < want && !pool.is_empty() {
            let sides = u32::try_from(pool.len()).unwrap_or(u32::MAX);
            let roll = tx.draw_die(LOOT_STREAM, u64::from(attacker.0), sides);
            let index = usize::try_from(roll - 1).unwrap_or(0);
            spells.push(pool.remove(index));
        }
    }
    {
        let mut writer = WizardWriter::new(tx, victim);
        writer.set_mana(victim_row.mana.saturating_sub(mana).max(0));
        writer.set_gold(victim_row.gold.saturating_sub(gold).max(0));
    }
    {
        let mut writer = WizardWriter::new(tx, attacker);
        writer.set_mana(attacker_row.mana.saturating_add(mana));
        writer.set_gold(attacker_row.gold.saturating_add(gold));
        writer.set_fame(attacker_row.fame.saturating_add(loot.fame).max(0));
    }
    for spell in spells {
        // Learns the spell as `research::learn_spell` does: known, off the offered list, and no
        // research left on it.
        let row = tx
            .state()
            .wizards
            .get(&attacker)
            .cloned()
            .ok_or(Reject::UnknownWizard(attacker.0))?;
        let mut writer = WizardWriter::new(tx, attacker);
        let mut known = row.known.clone();
        known.insert(spell.clone());
        writer.set_known(known);
        if row.offered.contains(&spell) {
            let mut offered = row.offered.clone();
            offered.remove(&spell);
            writer.set_offered(offered);
        }
        if row.researching.as_deref() == Some(spell.as_str()) {
            writer.set_researching(None);
            writer.set_research_spent(0);
        }
    }
    Ok(gold)
}

/// The RNG stream a neutral city's gold share draws from (1d10 per citizen, CTY-18). Keyed by city.
pub const NEUTRAL_STREAM: &str = "conquest";
const NEUTRAL_DIE: u32 = 10;

/// The hook raised when a neutral raider stack takes a city for the neutral player (T-823, design).
pub const NEUTRAL_CAPTURE_HOOK: &str = "city.neutralCapture";

/// Drops the streams keyed by a city once the city is removed (T-162). Call it after the city's
/// last draw and before its row is removed.
pub fn drop_city_streams(tx: &mut Tx, city: CityId) {
    tx.drop_stream(NEUTRAL_STREAM, u64::from(city.0));
    tx.drop_stream(LOSS_STREAM, u64::from(city.0));
}

/// Destroys `city`: drops its city-keyed RNG streams, removes every enchantment targeting
/// `TargetRef::City(city)`, and removes the `City` row itself.
pub fn destroy_city(tx: &mut Tx, city: CityId) {
    drop_city_streams(tx, city);
    let gone: Vec<_> = tx
        .state()
        .enchantments
        .iter()
        .filter(|(_, e)| e.target == TargetRef::City(city))
        .map(|(id, _)| *id)
        .collect();
    for id in gone {
        tx.remove::<Enchantment>(&id);
    }
    tx.remove::<City>(&city);
}

/// The city at `tile`, if one stands there (plane from its component). Reads only.
pub fn city_at(s: &GameState, tile: TileRef) -> Option<CityId> {
    s.cities
        .iter()
        .map(|(id, _)| *id)
        .find(|id| city_tile(s, id.0) == Some(tile))
}

/// The city at `tile` that is not this wizard's own: a wizard's enemy city, and an owner-less
/// (neutral) city, which the stack that reaches it takes (CMB-31, ). Reads only.
pub fn enemy_city_at(s: &GameState, wizard: WizardId, tile: TileRef) -> Option<CityId> {
    city_at(s, tile).filter(|id| owner_of(s, id.0) != Some(wizard))
}

/// Starts the conquest of `city` by `attacker` (CTY-18). A city already the attacker's is left
/// alone. With the Raze City setting on, a decision asks raze or occupy and the city waits for the
/// answer; otherwise the city is occupied now. Refused with `NoRules` if the ruleset has no
/// conquest rules.
pub fn begin(
    tx: &mut Tx,
    city: CityId,
    attacker: WizardId,
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    let s = tx.state();
    if s.ruleset().conquest.is_none() {
        return Err(Reject::NoRules);
    }
    if !s.cities.contains(&city) {
        return Err(Reject::UnknownCity(city.0));
    }
    if owner_of(s, city.0) == Some(attacker) {
        return Ok(Vec::new());
    }
    if has_open_conquest_decision(s, city) {
        return Ok(Vec::new());
    }
    let wizard = s
        .wizards
        .get(&attacker)
        .ok_or(Reject::UnknownWizard(attacker.0))?;
    let seat = wizard.seat;
    let ask = wizard.options.get(RAZE_CITY) == Some(&OptionValue::Bool(true));
    if !ask {
        return resolve(tx, city, attacker, false, None);
    }
    let options: Vec<String> = alloc::vec![String::from(OCCUPY), String::from(RAZE)];
    decision::check_opening(s, seat, CONQUEST_KIND, &options, OCCUPY)?;
    let mut c = Components::new();
    c.insert(CITY_KEY.into(), Value::Int(i64::from(city.0)));
    c.insert(WIZARD_KEY.into(), Value::Int(i64::from(attacker.0)));
    let deadline = tx.state().meta().turn;
    let (_, event) = decision::open(
        tx,
        seat,
        CONQUEST_KIND,
        options,
        String::from(OCCUPY),
        deadline,
        c,
    );
    Ok(alloc::vec![event])
}

/// The resumed prompt: `raze` or `occupy`. A city that is gone by then is left alone.
pub(crate) fn resume(
    tx: &mut Tx,
    decision: DecisionId,
    option: &str,
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    let s = tx.state();
    let row = s
        .decisions
        .get(&decision)
        .ok_or(Reject::UnknownDecision(decision.0))?;
    let city = match row.c.get(CITY_KEY) {
        Some(Value::Int(n)) => CityId(u32::try_from(*n).map_err(|_| Reject::UnknownCity(0))?),
        _ => return Err(Reject::UnknownCity(0)),
    };
    let attacker = match row.c.get(WIZARD_KEY) {
        Some(Value::Int(n)) => WizardId(u32::try_from(*n).map_err(|_| Reject::UnknownWizard(0))?),
        _ => return Err(Reject::UnknownWizard(0)),
    };
    if !s.cities.contains(&city) {
        return Ok(Vec::new());
    }
    resolve(tx, city, attacker, option == RAZE, Some(decision))
}

fn is_conquest_decision_for(d: &crate::state::Decision, city: CityId) -> bool {
    d.kind == CONQUEST_KIND && d.c.get(CITY_KEY) == Some(&Value::Int(i64::from(city.0)))
}

fn has_open_conquest_decision(s: &GameState, city: CityId) -> bool {
    s.decisions
        .iter()
        .any(|(_, d)| is_conquest_decision_for(d, city))
}

fn close_stale_conquest_decisions(tx: &mut Tx, city: CityId, exclude: Option<DecisionId>) {
    let stale: Vec<DecisionId> = tx
        .state()
        .decisions
        .iter()
        .filter(|(id, d)| Some(**id) != exclude && is_conquest_decision_for(d, city))
        .map(|(id, _)| *id)
        .collect();
    for id in stale {
        tx.remove::<crate::state::Decision>(&id);
    }
}

/// The size category of a city by population: 1 up to the number of floors it reaches. An outpost
/// (no population) is size 0 (standard, T-072a).
fn category(rules: &ConquestRules, population: i64) -> i64 {
    if population <= 0 {
        return 0;
    }
    let reached = rules
        .size_floors
        .iter()
        .filter(|f| population >= **f)
        .count();
    i64::try_from(reached).unwrap_or(i64::MAX).max(1)
}

/// The fame an occupier gains for a category (0 below the table).
fn occupy_fame(rules: &ConquestRules, category: i64) -> i64 {
    usize::try_from(category - 1)
        .ok()
        .and_then(|i| rules.occupy_fame.get(i).copied())
        .unwrap_or(0)
}

/// The population of a city (0 when the component is absent).
fn population_of(s: &GameState, city: u32) -> i64 {
    let key = &s.ruleset().city_keys.population;
    int_of(s, city, key).unwrap_or(0)
}

/// Fame after a change, never below zero (ECO-14).
fn fame_after(fame: i64, change: i64) -> i64 {
    fame.saturating_sub(change).max(0)
}

/// Resolves a capture (CTY-18, standard; T-072a). The share of gold is the
/// owner's gold times the city's population over the owner's population, or 1d10 per citizen for a
/// neutral city; occupying and razing both pay it, and the owner pays it out. A razed city also
/// returns a tenth of each listed building's cost. The owner loses fame by size on either path; the
/// occupier gains the table value, or loses the size when it razes. A city with no population (an
/// outpost, or any city left with none) is destroyed (standard, T-072a). A captured city takes the
/// content's reset build with no stock.
fn resolve(
    tx: &mut Tx,
    city: CityId,
    attacker: WizardId,
    razed_choice: bool,
    exclude_decision: Option<DecisionId>,
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    let (owner, fortress, size, population, razed, tenth, owner_share, owner_cities, rules) = {
        let s = tx.state();
        let rules = s.ruleset().conquest.clone().ok_or(Reject::NoRules)?;
        let row = s.cities.get(&city).ok_or(Reject::UnknownCity(city.0))?;
        let owner = owner_of(s, city.0);
        let population = population_of(s, city.0);
        let size = category(&rules, population);
        let razed = razed_choice || population <= 0;
        let fortress =
            !rules.fortress_key.is_empty() && crate::cities::is_fortress(row, &rules.fortress_key);
        let mut tenth = 0i64;
        if razed {
            for name in buildings_of(s, city.0) {
                if !rules.raze_tenth.contains(&name) {
                    continue;
                }
                if let Some(build) = s.ruleset().builds.get(&name) {
                    tenth = tenth
                        .checked_add(build.cost / rules.raze_divisor.max(1))
                        .ok_or(Reject::Overflow)?;
                }
            }
        }
        let owner_share = match owner {
            Some(o) => {
                let owner_gold = s.wizards.get(&o).map_or(0, |w| w.gold);
                let empire: i64 = s
                    .cities
                    .iter()
                    .filter(|(id, _)| owner_of(s, id.0) == Some(o))
                    .map(|(id, _)| population_of(s, id.0))
                    .sum();
                if empire <= 0 {
                    0
                } else {
                    owner_gold.checked_mul(population).ok_or(Reject::Overflow)? / empire
                }
            }
            // A neutral city: the share is decided by the dice below.
            None => 0,
        };
        let owner_cities = owner.map_or(0, |o| {
            s.cities
                .iter()
                .filter(|(id, _)| owner_of(s, id.0) == Some(o))
                .count()
        });
        (
            owner,
            fortress,
            size,
            population,
            razed,
            tenth,
            owner_share,
            owner_cities,
            rules,
        )
    };
    // The conqueror of a fortress loots the victim's reserves first (DIP-10, T-087a).
    let loot_gold = if let (true, Some(victim)) = (fortress, owner) {
        loot_fortress(tx, victim, attacker)?
    } else {
        0
    };
    // A neutral city's share pays 1d10 per citizen (CTY-18), drawn on the city's stream.
    let share = if let Some(o) = owner {
        let remaining = tx.state().wizards.get(&o).map_or(0, |w| w.gold.max(0));
        owner_share.min(remaining)
    } else {
        let mut total = 0i64;
        for _ in 0..population.max(0) {
            let roll = tx.draw_die(NEUTRAL_STREAM, u64::from(city.0), NEUTRAL_DIE);
            total = total.saturating_add(i64::from(roll));
        }
        total
    };
    let gold = share.saturating_add(tenth);
    let reported_gold = loot_gold.saturating_add(gold);
    let stock = tx.state().ruleset().city_keys.stock.clone();
    // The owner loses fame by size and pays the share, on either path (a neutral owner has none).
    if let Some(o) = owner {
        if let Some(row) = tx.state().wizards.get(&o).cloned() {
            let mut writer = WizardWriter::new(tx, o);
            writer.set_fame(fame_after(row.fame, size));
            writer.set_gold(row.gold.saturating_sub(share).max(0));
        }
    }
    let (fame, attacker_gold) = {
        let row = tx
            .state()
            .wizards
            .get(&attacker)
            .ok_or(Reject::UnknownWizard(attacker.0))?;
        (row.fame, row.gold)
    };
    // Razing costs the attacker fame by size; occupying gains it by size (CTY-18).
    let fame = if razed {
        fame_after(fame, size)
    } else {
        fame.saturating_add(occupy_fame(&rules, size)).max(0)
    };
    let mut writer = WizardWriter::new(tx, attacker);
    writer.set_gold(attacker_gold.saturating_add(gold));
    writer.set_fame(fame);

    if razed {
        let tile = city_tile(tx.state(), city.0);
        destroy_city(tx, city);
        if let Some(tile) = tile {
            if let Ok(index) = tx.state().map.index(tile) {
                let flags = tx.state().map.get(LayerKey::Flags, index).unwrap_or(0) as u16;
                let road_bits = flag::ROAD | flag::ENCHANTED_ROAD;
                if flags & road_bits != 0 {
                    tx.set_tile(tile, LayerKey::Flags, u32::from(flags & !road_bits))?;
                }
            }
            crate::move_costs::on_city_razed(tx, tile)?;
        }
    } else {
        let farmers_key = tx.state().ruleset().city_keys.farmers.clone();
        let cur_farmers = tx
            .state()
            .cities
            .get(&city)
            .and_then(|row| row.c.get(&farmers_key))
            .and_then(|v| match v {
                Value::Int(n) => Some(*n),
                _ => None,
            })
            .unwrap_or(0);
        {
            let mut c = CityWriter::new(tx, city);
            c.set_component(OWNER.into(), Value::Int(i64::from(attacker.0)));
            // The fortress is destroyed with the city's capture (CTY-19, DIP-07).
            if fortress {
                c.remove_component(&rules.fortress_key);
            }
            if !rules.reset_build.is_empty() {
                c.set_component(BUILD.into(), Value::Text(rules.reset_build.clone()));
            }
            c.remove_component(QUEUE);
            if !stock.is_empty() {
                c.set_component(stock, Value::Int(0));
            }
        }
        // Compute minimum farmers after setting OWNER so the new owner's garrison is counted.
        let min_farmers = i64::from(tx.state().city_rules().farmers_minimum(tx.state(), city))
            .min(population.max(0));
        if !farmers_key.is_empty() && cur_farmers < min_farmers {
            CityWriter::new(tx, city).set_component(farmers_key, Value::Int(min_farmers));
        }
    }
    if !razed {
        strip_enchantments(tx, city, owner, attacker);
    }
    if let Some(o) = owner {
        eliminate_if_empty(tx, o, &rules.summon_key);
        start_return_spell_if_banished(tx, o);
        stamp_wizard(tx, o)?;
    }
    stamp_wizard(tx, attacker)?;

    let mut events = alloc::vec![(
        EventKind::CityCaptured {
            city: city.0,
            wizard: attacker.0,
            razed,
            gold: reported_gold,
            from: owner.map(|o| o.0),
        },
        Visibility::All,
    )];
    if fortress && owner.is_some() {
        events.push((
            EventKind::HookRaised {
                hook: String::from(FORTRESS_LOST_HOOK),
            },
            Visibility::All,
        ));
    }
    if owner.is_some() && owner_cities < 2 {
        events.push((
            EventKind::HookRaised {
                hook: String::from(CITY_LOST_HOOK),
            },
            Visibility::All,
        ));
    }
    // Capturing a wizard's city is an automatic war (DIP-17, T-096c1).
    if let Some(o) = owner {
        events.extend(crate::diplomacy::declare_war(tx, attacker, o));
        if razed {
            crate::diplomacy::on_city_razed(tx, o, attacker);
        }
    }
    close_stale_conquest_decisions(tx, city, exclude_decision);
    events.extend(crate::outcome::after_capture(tx, owner, attacker)?);
    Ok(events)
}

/// Hands `city` to the neutral player after a neutral raider stack wins its battle (T-823,
/// design; standard). The owner is removed and the fortress component is cleared when
/// one stands; the city's race, population and garrison stay as they are. No gold or fame moves:
/// the neutral player has no wizard to pay out to or take from. A razed city is left alone.
pub fn neutral_take(tx: &mut Tx, city: CityId) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    let rules = tx
        .state()
        .ruleset()
        .conquest
        .clone()
        .ok_or(Reject::NoRules)?;
    let (owner, fortress, cities_owned) = {
        let s = tx.state();
        let row = s.cities.get(&city).ok_or(Reject::UnknownCity(city.0))?;
        let owner = owner_of(s, city.0);
        let fortress =
            !rules.fortress_key.is_empty() && crate::cities::is_fortress(row, &rules.fortress_key);
        // Counted before the owner is dropped below, so it includes this city — matching the
        // capture path, where the hook fires only when the wizard owns fewer than two cities in
        // total (i.e. losing this one banishes or eliminates them).
        let cities_owned = owner.map_or(0, |o| cities_owned(s, o));
        (owner, fortress, cities_owned)
    };
    if owner.is_none() {
        return Ok(Vec::new());
    }
    let mut c = CityWriter::new(tx, city);
    c.remove_component(OWNER);
    if fortress {
        c.remove_component(&rules.fortress_key);
    }
    let mut events = alloc::vec![(
        EventKind::HookRaised {
            hook: String::from(NEUTRAL_CAPTURE_HOOK),
        },
        Visibility::All,
    )];
    if fortress {
        events.push((
            EventKind::HookRaised {
                hook: String::from(FORTRESS_LOST_HOOK),
            },
            Visibility::All,
        ));
    }
    if let Some(o) = owner {
        if cities_owned < 2 {
            events.push((
                EventKind::HookRaised {
                    hook: String::from(CITY_LOST_HOOK),
                },
                Visibility::All,
            ));
        }
        eliminate_if_empty(tx, o, &rules.summon_key);
        start_return_spell_if_banished(tx, o);
        stamp_wizard(tx, o)?;
        events.extend(crate::outcome::after_neutral_loss(tx, o)?);
    }
    Ok(events)
}

/// Emits `CityDestroyed` and updates wizard elimination/banishment/outcome after `battle_losses`
/// destroys `city` (population dropped to zero during a city battle).
pub(crate) fn after_battle_razed(
    tx: &mut Tx,
    city: CityId,
    owner: Option<WizardId>,
    attacker: Option<WizardId>,
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    let mut events = alloc::vec![(EventKind::CityDestroyed { city: city.0 }, Visibility::All)];
    if let Some(o) = owner {
        if let Some(rules) = tx.state().ruleset().conquest.clone() {
            eliminate_if_empty(tx, o, &rules.summon_key);
            start_return_spell_if_banished(tx, o);
            stamp_wizard(tx, o)?;
        }
        if let Some(att) = attacker {
            events.extend(crate::outcome::after_capture(tx, Some(o), att)?);
        } else {
            events.extend(crate::outcome::after_neutral_loss(tx, o)?);
        }
    }
    Ok(events)
}

/// Removes the enchantments on a captured city (CTY-18, standard): both the old owner's and
/// the conqueror's own enchantments on that city.
fn strip_enchantments(tx: &mut Tx, city: CityId, old_owner: Option<WizardId>, attacker: WizardId) {
    let gone: Vec<_> = tx
        .state()
        .enchantments
        .iter()
        .filter(|(_, e)| e.target == TargetRef::City(city))
        .filter(|(_, e)| Some(e.caster) == old_owner || e.caster == attacker)
        .map(|(id, _)| *id)
        .collect();
    for id in gone {
        tx.remove::<Enchantment>(&id);
    }
}

/// The cities a wizard owns.
fn cities_owned(s: &GameState, wizard: WizardId) -> usize {
    s.cities
        .iter()
        .filter(|(id, _)| owner_of(s, id.0) == Some(wizard))
        .count()
}

/// Whether a wizard is banished (DIP-07, DIP-08, MAG-13): it owns cities but none is its fortress.
/// Content with no fortress key never banishes anyone.
pub fn is_banished(s: &GameState, wizard: WizardId) -> bool {
    let Some(rules) = s.ruleset().conquest.as_ref() else {
        return false;
    };
    if rules.fortress_key.is_empty() || !s.wizards.contains(&wizard) {
        return false;
    }
    let owned = s
        .cities
        .iter()
        .filter(|(id, _)| owner_of(s, id.0) == Some(wizard));
    let mut any = false;
    for (_, row) in owned {
        any = true;
        if crate::cities::is_fortress(row, &rules.fortress_key) {
            return false;
        }
    }
    any
}

/// Whether a wizard is eliminated (DIP-07, WIN): it is known and owns no city.
pub fn is_eliminated(s: &GameState, wizard: WizardId) -> bool {
    s.wizards.contains(&wizard) && cities_owned(s, wizard) == 0
}

/// Whether a banished wizard may cast `spell`: only the spells the content lists as returns.
pub fn may_cast_banished(s: &GameState, spell: &str) -> bool {
    magic_victor(s).is_none()
        && s.ruleset()
            .conquest
            .as_ref()
            .is_some_and(|r| r.return_spells.contains(spell))
}

/// The accumulator key that records the wizard who won by the ultimate spell (T-087b). It holds
/// the winner's ID plus one; a missing key means no magic victory yet. Banishment by it is
/// permanent: no return spell or fortress restore runs after it.
pub const MAGIC_VICTOR: &str = "victory.magic";

/// The wizard who completed the ultimate spell, if any (T-087b).
pub fn magic_victor(s: &GameState) -> Option<WizardId> {
    let raw = *s.meta().accumulators.get(MAGIC_VICTOR)?;
    u32::try_from(raw - 1).ok().map(WizardId)
}

/// Banishes every wizard but `caster` for good (MAG-19, T-087b): each of their cities loses the
/// fortress component, so they are banished, and the victory is recorded under [`MAGIC_VICTOR`].
/// Returns the banished wizards in ID order. Nothing is done when the content has no fortress key.
pub fn banish_rivals(tx: &mut Tx, caster: WizardId) -> Result<Vec<WizardId>, Reject> {
    let Some(key) = tx
        .state()
        .ruleset()
        .conquest
        .as_ref()
        .map(|r| r.fortress_key.clone())
        .filter(|k| !k.is_empty())
    else {
        return Ok(Vec::new());
    };
    let mut rivals: alloc::collections::BTreeSet<WizardId> = alloc::collections::BTreeSet::new();
    let mut fortresses: Vec<CityId> = Vec::new();
    for (id, row) in tx.state().cities.iter() {
        let Some(owner) = owner_of(tx.state(), id.0) else {
            continue;
        };
        if owner == caster {
            continue;
        }
        rivals.insert(owner);
        if crate::cities::is_fortress(row, &key) {
            fortresses.push(*id);
        }
    }
    for city in fortresses {
        CityWriter::new(tx, city).remove_component(&key);
    }
    let raw = i64::from(caster.0) + 1;
    let mut all = tx.state().meta().accumulators.clone();
    all.insert(String::from(MAGIC_VICTOR), raw);
    MetaWriter::new(tx, ()).set_accumulators(all);
    for &rival in &rivals {
        crate::targeting::close_for(tx, rival);
        crate::magic::set_extra_mana(tx, rival.0, 0);
    }
    Ok(rivals.into_iter().collect())
}

/// Queues the content's return spell immediately when `wizard` is banished, so `casting` is
/// populated right away instead of remaining `None` until the next upkeep (DIP-08, MAG-13).
fn start_return_spell_if_banished(tx: &mut Tx, wizard: WizardId) {
    if is_banished(tx.state(), wizard) {
        crate::targeting::close_for(tx, wizard);
        crate::magic::set_extra_mana(tx, wizard.0, 0);
        if let Some(ret) = return_spell(tx.state()) {
            let mut w = WizardWriter::new(tx, wizard);
            w.set_casting(Some(ret));
            w.set_cast_spent(0);
        }
    }
}

/// The return spell a banished wizard starts on its own (the first one the content lists).
pub fn return_spell(s: &GameState) -> Option<String> {
    if magic_victor(s).is_some() {
        return None;
    }
    s.ruleset()
        .conquest
        .as_ref()
        .and_then(|r| r.return_spells.iter().next().cloned())
}

/// Removes the summons of a wizard that owns no city any more (DIP-07, T-087 elimination).
fn eliminate_if_empty(tx: &mut Tx, wizard: WizardId, summon_key: &str) {
    if summon_key.is_empty() || cities_owned(tx.state(), wizard) > 0 {
        return;
    }
    let summons: Vec<_> = tx
        .state()
        .units
        .iter()
        .filter(|(_, u)| u.owner == Some(wizard) && u.c.contains_key(summon_key))
        .map(|(id, _)| *id)
        .collect();
    for id in summons {
        tx.remove::<crate::state::Unit>(&id);
    }
}

/// Puts the fortress back in the wizard's first own city (the Rite of Recall, DIP-08). The
/// choice of city is not asked yet (see the ticket notes). Returns whether a city took it.
pub fn restore_fortress(tx: &mut Tx, wizard: WizardId) -> Result<bool, Reject> {
    if magic_victor(tx.state()).is_some() {
        return Ok(false);
    }
    let Some(key) = tx
        .state()
        .ruleset()
        .conquest
        .as_ref()
        .map(|r| r.fortress_key.clone())
        .filter(|k| !k.is_empty())
    else {
        return Ok(false);
    };
    let first = tx
        .state()
        .cities
        .iter()
        .find(|(id, _)| owner_of(tx.state(), id.0) == Some(wizard))
        .map(|(id, _)| *id);
    let Some(city) = first else {
        return Ok(false);
    };
    CityWriter::new(tx, city).set_component(key, Value::Bool(true));
    Ok(true)
}

/// Whether a battle square is inside the city area of the combat grid (standard: x 5 to 8, y 10 to
/// 13). Until T-088 defines walls, the whole city battle counts it.
pub fn in_city_area(x: u8, y: u8) -> bool {
    (5..=8).contains(&x) && (10..=13).contains(&y)
}

/// Adds `by` to the city's damage counter (standard, T-072a).
pub fn add_damage(tx: &mut Tx, city: CityId, by: i64) {
    if by <= 0 {
        return;
    }
    let now = take_damage_peek(tx.state(), city);
    CityWriter::new(tx, city).set_component(DAMAGE_KEY.into(), Value::Int(now.saturating_add(by)));
}

fn take_damage_peek(s: &GameState, city: CityId) -> i64 {
    match s.cities.get(&city).and_then(|row| row.c.get(DAMAGE_KEY)) {
        Some(Value::Int(n)) => *n,
        _ => 0,
    }
}

/// Reads the city's damage counter and clears it (the counter is 0 after every battle).
pub fn take_damage(tx: &mut Tx, city: CityId) -> i64 {
    let now = take_damage_peek(tx.state(), city);
    CityWriter::new(tx, city).remove_component(DAMAGE_KEY);
    now
}

/// The component marking a unit as Fantastic (standard standard rule). Rampaging monsters carry it:
/// standard draws them from the Fantastic range (core rule). Set by the neutral phase.
pub const FANTASTIC_KEY: &str = "core:unit/fantastic";

/// Who won a city battle, for the loss terms (standard). A neutral winner is a
/// rampage when its first unit is Fantastic (standard, the +50 citizens bonus).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Victor {
    /// The city's own side held the field.
    Defender,
    /// A wizard's army took the field.
    Player,
    /// A neutral stack took the field; `rampage` when its first unit is Fantastic.
    Neutral { rampage: bool },
}

/// The explain label of the damage term (2 x damage for citizens, damage for buildings).
pub const TERM_DAMAGE: &str = "conquest.loss.damage";
/// The explain label of the attacker-won term (+10 for a player winner).
pub const TERM_ATTACKER_WON: &str = "conquest.loss.attacker-won";
/// The explain label of the neutral-won term (+50 on buildings; standard's `destruction_chance`).
pub const TERM_NEUTRAL_WON: &str = "conquest.loss.neutral-won";
/// The explain label of the rampage term (+50 on citizens, a Fantastic neutral winner only).
pub const TERM_RAMPAGE: &str = "conquest.loss.rampage";

/// One labelled term of a loss chance, in percent.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct LossTerm {
    /// The explain label (one of the `TERM_` constants).
    pub label: &'static str,
    /// The percentage points it adds.
    pub points: i64,
}

/// The terms of a citizen loss chance (standard, population_loss_percent): 2 x damage,
/// then +50 for a rampage or +10 for a player winner. A neutral winner that is not a rampage adds
/// nothing. Capped at 50 by [`loss_chance`].
pub fn citizen_loss_terms(damage: i64, winner: Victor) -> Vec<LossTerm> {
    let mut terms = alloc::vec![LossTerm {
        label: TERM_DAMAGE,
        points: 2 * damage,
    }];
    match winner {
        Victor::Defender => {}
        Victor::Player => terms.push(LossTerm {
            label: TERM_ATTACKER_WON,
            points: 10,
        }),
        Victor::Neutral { rampage: true } => terms.push(LossTerm {
            label: TERM_RAMPAGE,
            points: 50,
        }),
        Victor::Neutral { rampage: false } => {}
    }
    terms
}

/// The terms of a building loss chance (standard, destruction_chance): the damage, then
/// +50 for a neutral winner or +10 for a player winner. Capped at 75 by [`loss_chance`].
pub fn building_loss_terms(damage: i64, winner: Victor) -> Vec<LossTerm> {
    let mut terms = alloc::vec![LossTerm {
        label: TERM_DAMAGE,
        points: damage,
    }];
    match winner {
        Victor::Defender => {}
        Victor::Player => terms.push(LossTerm {
            label: TERM_ATTACKER_WON,
            points: 10,
        }),
        Victor::Neutral { .. } => terms.push(LossTerm {
            label: TERM_NEUTRAL_WON,
            points: 50,
        }),
    }
    terms
}

/// The sum of the terms, capped (standard SETMAX on the percentage).
pub fn loss_chance(terms: &[LossTerm], cap: i64) -> i64 {
    terms.iter().map(|t| t.points).sum::<i64>().min(cap)
}

/// The buildings that survive a damage roll (standard with core rule).
/// `rolls[i]` is the roll for `listed[i]`; a roll at or under `chance` removes the building, unless
/// a building still standing needs it (its `requires` names it), which keeps it. Removals take
/// effect at once, so a building removed earlier no longer protects the ones it needed.
pub fn surviving_buildings(
    listed: &[String],
    rolls: &[i64],
    chance: i64,
    requires: impl Fn(&str, &str) -> bool,
) -> Vec<String> {
    // Positions, not names: a city may list the same building twice (two halls).
    let mut standing = alloc::vec![true; listed.len()];
    for (i, roll) in rolls.iter().enumerate() {
        if *roll > chance {
            continue;
        }
        let name = &listed[i];
        let needed = listed
            .iter()
            .enumerate()
            .any(|(j, other)| j != i && standing[j] && requires(other, name));
        if !needed {
            standing[i] = false;
        }
    }
    listed
        .iter()
        .zip(standing)
        .filter(|(_, kept)| *kept)
        .map(|(name, _)| name.clone())
        .collect()
}

/// Citizen and building losses of a city battle (CTY-18, standard and
/// core rule; T-072a, design; T-148, design and design). Runs whoever wins.
/// Citizens: each of population - 1 rolls against [`citizen_loss_terms`]. Buildings: each rolls
/// against [`building_loss_terms`], and a building a standing one needs is kept. A city left with
/// no population is destroyed. Returns whether the city was destroyed.
pub fn battle_losses(
    tx: &mut Tx,
    city: CityId,
    damage: i64,
    winner: Victor,
) -> Result<bool, Reject> {
    if !tx.state().cities.contains(&city) || (damage <= 0 && winner == Victor::Defender) {
        return Ok(false);
    }
    let population = population_of(tx.state(), city.0);
    if population != 0 {
        let chance = loss_chance(&citizen_loss_terms(damage, winner), 50);
        let rolls = (population - 1).max(0);
        let mut lost = 0i64;
        for _ in 0..rolls {
            if i64::from(tx.draw_die(LOSS_STREAM, u64::from(city.0), 100)) <= chance {
                lost += 1;
            }
        }
        if lost > 0 {
            let key = tx.state().ruleset().city_keys.population.clone();
            CityWriter::new(tx, city).set_component(key, Value::Int(population - lost));
        }
    }
    let chance = loss_chance(&building_loss_terms(damage, winner), 75);
    let listed = buildings_of(tx.state(), city.0);
    let rolls: Vec<i64> = listed
        .iter()
        .map(|_| i64::from(tx.draw_die(LOSS_STREAM, u64::from(city.0), 100)))
        .collect();
    let kept = surviving_buildings(&listed, &rolls, chance, |by, building| {
        tx.state()
            .ruleset()
            .builds
            .get(by)
            .is_some_and(|spec| spec.requires.iter().any(|r| r == building))
    });
    if kept.len() != listed.len() {
        let key = tx.state().ruleset().city_keys.buildings.clone();
        let items = kept.into_iter().map(Value::Text).collect();
        CityWriter::new(tx, city).set_component(key, Value::List(items));
    }
    if population_of(tx.state(), city.0) < 1 {
        destroy_city(tx, city);
        return Ok(true);
    }
    Ok(false)
}
