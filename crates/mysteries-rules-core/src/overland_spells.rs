//! Overland spell effects (T-811, T-813, T-813a, T-813b; MAG-13, UNT-08, WLD-06, WLD-07).
//!
//! A spell record names its overland effect in its `effects` list as `overland:<name>[=<args>]`
//! (summons keep `summon:<unit>`). `parse` reads one string into an [`OverlandEffect`] and
//! `install` registers each bound spell's effect on the phase rules, where the spell-casting phase
//! (untargeted) or the answered target prompt (targeted) runs it. Every number comes from the
//! record's arguments or from content, never from this file.
//!
//! An untargeted effect never returns an error: an error there would stop the whole turn. A
//! targeted effect refuses an answer it cannot use (`InvalidOption`), which rolls back the answer
//! and leaves the seat's prompt open. Randomness comes from the `overlandSpell` stream, keyed by
//! the caster. No state field is added: dead heroes, relations and mana already have homes.

use alloc::collections::BTreeSet;
use alloc::string::{String, ToString};
use alloc::vec::Vec;

use mysteries_core::battle::{FIGURES_KEY, WOUNDS_KEY};
use mysteries_core::state::{CityWriter, GameState, TargetRef, UnitWriter, WizardWriter};
use mysteries_core::tx::Tx;
use mysteries_core::units::tile_of;
use mysteries_core::{conquest, Reject};
use mysteries_map::{flag, FogLayer, LayerKey, TileRef};
use mysteries_std::ids::{CityId, UnitId, WizardId};
use mysteries_std::value::Value;

use crate::combat::{HERO, SUMMONED};
use crate::experience::held_abilities;
use crate::heroes::{HeroPool, PoolEntry};
use crate::setup::{BUILDINGS, FARMERS, FORTRESS, POPULATION, UNIT_TYPE};

/// The RNG stream of every overland spell roll, keyed by the casting wizard.
pub const STREAM: &str = "overlandSpell";
/// The ability that keeps a unit out of overland spells (Magic Immunity).
pub const MAGIC_IMMUNITY: &str = "core:ability/magic-immunity";
/// The Planar Seal global enchantment: while it stands, no unit changes plane (WLD-03).
pub const PLANAR_SEAL: &str = "core:spell/planar-seal";
/// The pool tag a summon-hero draw uses (HER-11), the same as `summoning::HERO_SUMMON_SUBSET`.
const SUMMON_TAG: &str = crate::summoning::HERO_SUMMON_SUBSET;

/// Whose units a resist-or-die spell reaches.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Scope {
    /// The stack of the answered unit.
    Stack,
    /// Every unit a rival wizard owns, on every plane.
    Rivals,
    /// Every summoned (fantastic) unit a rival wizard owns.
    Summoned,
}

/// One overland spell effect, read from a record's `effects`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum OverlandEffect {
    /// `summon:<unit>`: the creature joins the caster's Summoning Circle.
    Summon(String),
    /// `overland:moveCircle`: the answered own city becomes the Summoning Circle.
    MoveCircle,
    /// `overland:summonHero=<from>,<to>`: a random hero among the hero records `from..to`, in
    /// record order (HER-11), joins free.
    SummonHero { from: usize, to: usize },
    /// `overland:summonUnit=<unit>`: this one hero record (Gabriel) joins free.
    SummonUnit(String),
    /// `overland:raiseVolcano`.
    RaiseVolcano,
    /// `overland:corruption`.
    Corruption,
    /// `overland:stackDamage=<hits>`: every unit in the answered unit's stack takes `hits` damage.
    StackDamage { hits: i64 },
    /// `overland:resistOrDie=<scope>,<modifier>`: each unit rolls resistance plus `modifier`
    /// against a d10 and dies on a failure.
    ResistOrDie { scope: Scope, modifier: i64 },
    /// `overland:cityStrike=<unitHits>,<buildingPct>,<populationPct>,<corruptRadius>
    /// [,<unitKillPct>[,<corruptPct>]]` (see [`Strike`]).
    CityStrike(Strike),
    /// `overland:healAll`: every unit the caster owns is whole again.
    HealAll,
    /// `overland:resurrect`: a dead hero of the caster returns on its circle.
    Resurrect,
    /// `overland:reveal=<radius>`: the answered tile's disc becomes explored.
    Reveal { radius: u8 },
    /// `overland:planeShift`.
    PlaneShift,
    /// `overland:recall`.
    Recall,
    /// `overland:moveFortress`.
    MoveFortress,
    /// `overland:transmute=<special>|<special>,...`: the pairs of specials, as map codes.
    Transmute(Vec<(u8, u8)>),
    /// `overland:changeTerrain=<from>|<to>,...`: terrain codes.
    ChangeTerrain(Vec<(u8, u8)>),
    /// `overland:enchantRoad=<radius>`: roads in the disc become enchanted.
    EnchantRoad { radius: u8 },
    /// `overland:drainPower` ().
    DrainPower,
    /// `overland:mindShatter=<pct>`: the target loses `pct` percent of its skill points.
    MindShatter { pct: i64 },
    /// `overland:spellBlast`.
    SpellBlast,
    /// `overland:subversion` ().
    Subversion,
    /// `overland:spellBinding=<strength>`: the dispel strength of the contest.
    SpellBinding { strength: i64 },
    /// `overland:transform=<unit record>`: the answered normal unit becomes that record for good
    /// (Lycanthropy, T-820). Heroes and fantastic units are refused.
    Transform(String),
    /// `overland:undead`: the answered living normal unit becomes undead (Black Channels, T-820):
    /// it no longer heals by location and holds the abilities the record's `combat:ability`
    /// effects name through its enchantment row.
    Undead,
    /// `overland:addBuilding=<building record>`: adds `building` to the answered city if not
    /// already built (e.g. Wall of Stone constructs City Walls).
    AddBuilding(String),
    /// `overland:chaosChannels`: grants one random permanent Chaos Channels mutation (demon wings,
    /// demon skin, or fire breath) to a normal living unit.
    ChaosChannels,
}

/// What the effects need from the content load beyond their own arguments.
#[derive(Clone, Debug, Default)]
pub struct Wiring {
    /// The hero unit records in record order, Gabriel excluded.
    pub heroes: Vec<String>,
    /// The volcano terrain's map code.
    pub volcano: Option<u8>,
    /// The terrain codes of water squares: no volcano, corruption or terrain spell takes them.
    pub water: Vec<u8>,
}

fn num(text: &str) -> Result<i64, String> {
    text.trim()
        .parse::<i64>()
        .map_err(|_| alloc::format!("`{text}` is not a number"))
}

fn small(text: &str) -> Result<u8, String> {
    u8::try_from(num(text)?).map_err(|_| alloc::format!("`{text}` is out of range"))
}

fn pairs(
    args: &str,
    code: &dyn Fn(&str) -> Option<u8>,
    what: &str,
) -> Result<Vec<(u8, u8)>, String> {
    args.split(',')
        .map(|pair| {
            let (a, b) = pair
                .split_once('|')
                .ok_or_else(|| alloc::format!("`{pair}` is not a `|` pair"))?;
            let look = |id: &str| code(id).ok_or_else(|| alloc::format!("unknown {what} `{id}`"));
            Ok((look(a)?, look(b)?))
        })
        .collect()
}

/// Reads one `effects` string. `Ok(None)` for a string that is not an overland effect (a combat
/// effect, say). `terrain` and `special` map record IDs to their map codes.
pub fn parse(
    effect: &str,
    terrain: &dyn Fn(&str) -> Option<u8>,
    special: &dyn Fn(&str) -> Option<u8>,
) -> Result<Option<OverlandEffect>, String> {
    if let Some(unit) = effect.strip_prefix("summon:") {
        return Ok(Some(OverlandEffect::Summon(unit.to_string())));
    }
    let Some(rest) = effect.strip_prefix("overland:") else {
        return Ok(None);
    };
    let (name, args) = rest.split_once('=').unwrap_or((rest, ""));
    let list: Vec<&str> = args.split(',').collect();
    let arg = |i: usize| {
        list.get(i)
            .copied()
            .ok_or_else(|| alloc::format!("{effect}: missing argument {i}"))
    };
    Ok(Some(match name {
        "moveCircle" => OverlandEffect::MoveCircle,
        "summonHero" => OverlandEffect::SummonHero {
            from: usize::from(small(arg(0)?)?),
            to: usize::from(small(arg(1)?)?),
        },
        "summonUnit" => OverlandEffect::SummonUnit(args.to_string()),
        "raiseVolcano" => OverlandEffect::RaiseVolcano,
        "corruption" => OverlandEffect::Corruption,
        "stackDamage" => OverlandEffect::StackDamage {
            hits: num(arg(0)?)?,
        },
        "resistOrDie" => OverlandEffect::ResistOrDie {
            scope: match arg(0)? {
                "stack" => Scope::Stack,
                "rivals" => Scope::Rivals,
                "summoned" => Scope::Summoned,
                other => return Err(alloc::format!("unknown scope `{other}`")),
            },
            modifier: num(arg(1)?)?,
        },
        "cityStrike" => OverlandEffect::CityStrike(Strike {
            unit_hits: num(arg(0)?)?,
            building_pct: num(arg(1)?)?,
            population_pct: num(arg(2)?)?,
            corrupt_radius: small(arg(3)?)?,
            unit_kill_pct: list.get(4).map_or(Ok(0), |a| num(a))?,
            corrupt_pct: list.get(5).map_or(Ok(100), |a| num(a))?,
        }),
        "healAll" => OverlandEffect::HealAll,
        "resurrect" => OverlandEffect::Resurrect,
        "reveal" => OverlandEffect::Reveal {
            radius: small(arg(0)?)?,
        },
        "planeShift" => OverlandEffect::PlaneShift,
        "recall" => OverlandEffect::Recall,
        "moveFortress" => OverlandEffect::MoveFortress,
        "transmute" => OverlandEffect::Transmute(pairs(args, special, "special")?),
        "changeTerrain" => OverlandEffect::ChangeTerrain(pairs(args, terrain, "terrain")?),
        "enchantRoad" => OverlandEffect::EnchantRoad {
            radius: small(arg(0)?)?,
        },
        "drainPower" => OverlandEffect::DrainPower,
        "mindShatter" => OverlandEffect::MindShatter { pct: num(arg(0)?)? },
        "spellBlast" => OverlandEffect::SpellBlast,
        "subversion" => OverlandEffect::Subversion,
        "transform" => OverlandEffect::Transform(args.to_string()),
        "undead" => OverlandEffect::Undead,
        "addBuilding" => OverlandEffect::AddBuilding(args.to_string()),
        "chaosChannels" => OverlandEffect::ChaosChannels,
        "spellBinding" => OverlandEffect::SpellBinding {
            strength: num(arg(0)?)?,
        },
        other => return Err(alloc::format!("unknown overland effect `{other}`")),
    }))
}

// --- Shared steps ---

fn refuse(option: &str) -> Reject {
    Reject::InvalidOption(option.to_string())
}

fn id_of(option: &str, kind: &str) -> Result<u32, Reject> {
    option
        .strip_prefix(kind)
        .and_then(|rest| rest.strip_prefix(':'))
        .and_then(|n| n.parse().ok())
        .ok_or_else(|| refuse(option))
}

fn answered(option: Option<&str>) -> Result<&str, Reject> {
    option.ok_or_else(|| Reject::InvalidOption(String::new()))
}

/// Whether the city on `tile` wards off the spell (`MAG-16`, Spell Ward).
fn warded(s: &GameState, spell: &str, tile: TileRef) -> bool {
    let (Some(city), Some(realm)) = (
        conquest::city_at(s, tile),
        s.ruleset().spell_realms.get(spell),
    ) else {
        return false;
    };
    mysteries_core::targeting::ward_refuses(s, city, *realm)
}

fn immune(s: &GameState, unit: UnitId) -> bool {
    s.units
        .get(&unit)
        .is_some_and(|u| held_abilities(s, u).iter().any(|a| a == MAGIC_IMMUNITY))
}

fn resistance(s: &GameState, unit: UnitId) -> i64 {
    let Some(u) = s.units.get(&unit) else {
        return 0;
    };
    match u.c.get(UNIT_TYPE) {
        Some(Value::Text(record)) => s
            .ruleset()
            .unit_profiles
            .get(record)
            .map_or(0, |p| i64::from(p.resistance)),
        _ => 0,
    }
}

/// A unit dies. A hero is gone for good and its items are destroyed (HER-06).
fn kill(tx: &mut Tx, id: UnitId) {
    if tx
        .state()
        .units
        .get(&id)
        .is_some_and(|u| u.c.contains_key(HERO))
    {
        crate::offers::mark_hero_dead(tx, id);
        mysteries_core::items::destroy_held(tx, id);
    }
    mysteries_core::transport::lose(tx, id);
}

/// `hits` points of damage to a unit; a unit with no hits left dies.
pub(crate) fn damage(tx: &mut Tx, id: UnitId, hits: i64) {
    let Some(unit) = tx.state().units.get(&id) else {
        return;
    };
    let (h, _) = crate::healing::hits_of(tx.state(), unit);
    let left = h.figures * h.per_figure - h.wounds - hits;
    if left <= 0 {
        kill(tx, id);
        return;
    }
    let figures = (left + h.per_figure - 1) / h.per_figure;
    let mut writer = UnitWriter::new(tx, id);
    writer.set_component(FIGURES_KEY.to_string(), Value::Int(figures));
    writer.set_component(
        WOUNDS_KEY.to_string(),
        Value::Int(figures * h.per_figure - left),
    );
}

/// The resistance roll of an overland spell: true when the unit resists (d10 against its
/// resistance plus `modifier`).
fn resists(tx: &mut Tx, caster: WizardId, unit: UnitId, modifier: i64) -> bool {
    let value = resistance(tx.state(), unit) + modifier;
    let roll = tx.draw_die(STREAM, u64::from(caster.0), 10);
    !mysteries_combat::resist_fails(roll, value)
}

fn units_where(
    s: &GameState,
    keep: impl Fn(UnitId, &mysteries_core::state::Unit) -> bool,
) -> Vec<UnitId> {
    s.units
        .iter()
        .filter(|(id, u)| keep(**id, u))
        .map(|(id, _)| *id)
        .collect()
}

fn set_flags(tx: &mut Tx, tile: TileRef, with: impl Fn(u32) -> u32) -> Result<(), Reject> {
    let index = tx
        .state()
        .map
        .index(tile)
        .map_err(|_| Reject::OutOfBounds)?;
    let flags = tx.state().map.get(LayerKey::Flags, index).unwrap_or(0);
    let next = with(flags);
    if next != flags {
        tx.set_tile(tile, LayerKey::Flags, next)?;
    }
    Ok(())
}

fn terrain_at(s: &GameState, tile: TileRef) -> Option<u8> {
    let index = s.map.index(tile).ok()?;
    u8::try_from(s.map.get(LayerKey::Terrain, index)?).ok()
}

// --- Effects ---

/// Whether `row` is a normal unit (not a hero and not a summoned/fantastic creature).
pub fn is_normal_unit(s: &GameState, row: &mysteries_core::state::Unit) -> bool {
    let creature = matches!(
        row.c.get(&s.ruleset().unit_type_key),
        Some(Value::Text(r)) if s.ruleset().unit_realms.contains_key(r)
    );
    !row.c.contains_key(HERO) && !creature
}

fn normal_unit_id(s: &GameState, option: &str) -> Option<UnitId> {
    let target = UnitId(id_of(option, "unit").ok()?);
    let row = s.units.get(&target)?;
    is_normal_unit(s, row).then_some(target)
}

/// The answered unit of an own-unit spell, when it is a normal unit: no hero and no fantastic unit.
fn normal_target(tx: &Tx, option: Option<&str>) -> Result<UnitId, Reject> {
    let opt = answered(option)?;
    normal_unit_id(tx.state(), opt).ok_or_else(|| refuse("unit"))
}

/// Lycanthropy (T-820): the unit's type becomes
/// `record` and its experience is gone; its figures and wounds start afresh. No enchantment stays:
/// the new type's own upkeep applies.
fn transform(tx: &mut Tx, option: Option<&str>, record: &str) -> Result<(), Reject> {
    let target = normal_target(tx, option)?;
    let key = tx.state().ruleset().unit_type_key.clone();
    let mut writer = UnitWriter::new(tx, target);
    writer.set_component(key, Value::Text(record.to_string()));
    writer.remove_component(FIGURES_KEY);
    writer.remove_component(WOUNDS_KEY);
    writer.remove_component(crate::combat::EXPERIENCE);
    Ok(())
}

/// Black Channels (T-820): the living unit becomes undead. It no longer heals by location and
/// holds the Undead and Death Immunity abilities.
fn make_undead(tx: &mut Tx, option: Option<&str>) -> Result<(), Reject> {
    let target = normal_target(tx, option)?;
    grant_abilities(tx, target, &[UNDEAD, DEATH_IMMUNITY]);
    UnitWriter::new(tx, target)
        .set_component(crate::healing::NO_HEAL.to_string(), Value::Bool(true));
    Ok(())
}

/// The components of a unit that rose from the dead after a battle: undead, Death immune, no
/// healing, no experience.
pub(crate) fn make_risen(tx: &mut Tx, target: UnitId) {
    grant_abilities(tx, target, &[UNDEAD, DEATH_IMMUNITY]);
    let mut writer = UnitWriter::new(tx, target);
    for key in [
        crate::healing::NO_HEAL,
        crate::experience::NO_XP,
        crate::battle_damage::RISEN,
    ] {
        writer.set_component(key.to_string(), Value::Bool(true));
    }
}

fn grant_abilities(tx: &mut Tx, target: UnitId, abilities: &[&str]) {
    let mut granted = match tx
        .state()
        .units
        .get(&target)
        .and_then(|u| u.c.get(crate::experience::ABILITIES))
    {
        Some(Value::List(list)) => list.clone(),
        _ => Vec::new(),
    };
    for ability in abilities {
        if !granted
            .iter()
            .any(|v| matches!(v, Value::Text(t) if t == ability))
        {
            granted.push(Value::Text((*ability).to_string()));
        }
    }
    UnitWriter::new(tx, target).set_component(
        crate::experience::ABILITIES.to_string(),
        Value::List(granted),
    );
}

fn chaos_channel_choices(s: &GameState, target: UnitId) -> Option<Vec<u8>> {
    let unit = s.units.get(&target)?;
    let abilities = held_abilities(s, unit);
    let mut choices: Vec<u8> = Vec::new();
    if !abilities.iter().any(|a| a == crate::abilities::FLYING_ID) {
        choices.push(0); // Demon Wings
    }
    if !matches!(
        unit.c.get(crate::combat_effects::DEMON_SKIN_KEY),
        Some(Value::Bool(true))
    ) {
        choices.push(1); // Demon Skin (+3 defence)
    }
    if !abilities.iter().any(|a| a == crate::abilities::BREATH_ID) {
        choices.push(2); // Fire Breath
    }
    Some(choices)
}

/// Chaos Channels: grants one random permanent mutation (demon wings, demon skin, or fire
/// breath) to a normal living unit that does not already have it.
fn chaos_channels(tx: &mut Tx, caster: WizardId, option: Option<&str>) -> Result<(), Reject> {
    let target = normal_target(tx, option)?;
    let choices = chaos_channel_choices(tx.state(), target).ok_or(Reject::UnknownUnit(target.0))?;
    if choices.is_empty() {
        return Err(Reject::AlreadyInEffect(
            "core:spell/chaos-channels".to_string(),
        ));
    }
    let roll = usize::try_from(tx.draw_die(STREAM, u64::from(caster.0), choices.len() as u32))
        .unwrap_or(1)
        .saturating_sub(1);
    match choices[roll.min(choices.len() - 1)] {
        0 => grant_abilities(tx, target, &[crate::abilities::FLYING_ID]),
        1 => {
            UnitWriter::new(tx, target).set_component(
                crate::combat_effects::DEMON_SKIN_KEY.to_string(),
                Value::Bool(true),
            );
        }
        _ => grant_abilities(tx, target, &[crate::abilities::BREATH_ID]),
    }
    Ok(())
}

/// The Undead ability a unit made undead holds.
const UNDEAD: &str = "core:ability/undead";
/// Death Immunity, which undead units hold.
const DEATH_IMMUNITY: &str = crate::abilities::DEATH_IMMUNITY_ID;

fn stack_damage(tx: &mut Tx, spell: &str, option: Option<&str>, hits: i64) -> Result<(), Reject> {
    let target = UnitId(id_of(answered(option)?, "unit")?);
    let (tile, owner) = {
        let u = tx
            .state()
            .units
            .get(&target)
            .ok_or_else(|| refuse("unit"))?;
        (tile_of(u), u.owner)
    };
    if warded(tx.state(), spell, tile) {
        return Ok(());
    }
    for id in units_where(tx.state(), |_, u| tile_of(u) == tile && u.owner == owner) {
        if !immune(tx.state(), id) {
            damage(tx, id, hits);
        }
    }
    Ok(())
}

fn resist_or_die(
    tx: &mut Tx,
    caster: WizardId,
    spell: &str,
    option: Option<&str>,
    scope: Scope,
    modifier: i64,
) -> Result<(), Reject> {
    let victims: Vec<UnitId> = match scope {
        Scope::Stack => {
            let target = UnitId(id_of(answered(option)?, "unit")?);
            let (tile, owner) = {
                let u = tx
                    .state()
                    .units
                    .get(&target)
                    .ok_or_else(|| refuse("unit"))?;
                (tile_of(u), u.owner)
            };
            if warded(tx.state(), spell, tile) {
                return Ok(());
            }
            units_where(tx.state(), |_, u| tile_of(u) == tile && u.owner == owner)
        }
        Scope::Rivals => units_where(tx.state(), |_, u| u.owner.is_some_and(|w| w != caster)),
        Scope::Summoned => {
            let realms = &tx.state().ruleset().unit_realms;
            units_where(tx.state(), |_, u| {
                let record = match u.c.get(UNIT_TYPE) {
                    Some(Value::Text(r)) => r.as_str(),
                    _ => "",
                };
                u.owner.is_some_and(|w| w != caster)
                    && !u.c.contains_key(HERO)
                    && (u.c.contains_key(SUMMONED) || realms.contains_key(record))
            })
        }
    };
    for id in victims {
        if immune(tx.state(), id) || resists(tx, caster, id, modifier) {
            continue;
        }
        kill(tx, id);
    }
    Ok(())
}

/// The figures of a city strike (design, design; standard `core rule`,
/// `core rule`, `core rule`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Strike {
    /// Hits each unit in the city takes, with no defence roll (Call the Void 10).
    pub unit_hits: i64,
    /// The chance in percent that each building falls.
    pub building_pct: i64,
    /// The chance in percent that each citizen but the first is lost.
    pub population_pct: i64,
    /// The radius of the land the strike may corrupt around the city (0: none).
    pub corrupt_radius: u8,
    /// The chance in percent that each unit in the city that does not fly and is not
    /// non-corporeal dies outright (Earthquake 25, Nature's Wrath 15).
    pub unit_kill_pct: i64,
    /// The chance in percent that each land square within `corrupt_radius` is corrupted.
    pub corrupt_pct: i64,
}

/// Whether `unit` rides out an earthquake: it flies or is non-corporeal.
fn above_ground(s: &GameState, unit: UnitId) -> bool {
    let Some(u) = s.units.get(&unit) else {
        return true;
    };
    let flying = match u.c.get(UNIT_TYPE) {
        Some(Value::Text(record)) => s
            .ruleset()
            .unit_movement
            .get(record)
            .is_some_and(|m| m.profile == mysteries_core::transport::FLYING),
        _ => false,
    } || mysteries_core::enchant::sum_on(s, TargetRef::Unit(unit), "unit:flying") > 0;
    flying
        || held_abilities(s, u)
            .iter()
            .any(|a| a == crate::abilities::NON_CORPOREAL_ID)
}

pub(crate) fn city_strike(
    tx: &mut Tx,
    caster: WizardId,
    option: Option<&str>,
    strike: Strike,
    water: &[u8],
) -> Result<(), Reject> {
    let city = CityId(id_of(answered(option)?, "city")?);
    let tile =
        mysteries_core::cities::city_tile(tx.state(), city.0).ok_or_else(|| refuse("city"))?;
    let owner = mysteries_core::cities::owner_of(tx.state(), city.0);
    let key = u64::from(caster.0);
    if strike.unit_kill_pct > 0 {
        for id in units_where(tx.state(), |_, u| tile_of(u) == tile && u.owner == owner) {
            if above_ground(tx.state(), id) {
                continue;
            }
            if i64::from(tx.draw_die(STREAM, key, 100)) <= strike.unit_kill_pct {
                kill(tx, id);
            }
        }
    }
    if strike.unit_hits > 0 {
        for id in units_where(tx.state(), |_, u| tile_of(u) == tile && u.owner == owner) {
            if !immune(tx.state(), id) {
                damage(tx, id, strike.unit_hits);
            }
        }
    }
    // Buildings (): each ordinary building falls at `building_pct`; this option decides what a
    // hit does to an outpost.
    let hits: Vec<String> = match tx
        .state()
        .cities
        .get(&city)
        .and_then(|c| c.c.get(BUILDINGS))
    {
        Some(Value::List(list)) => list
            .iter()
            .filter_map(|v| match v {
                Value::Text(t) => Some(t.clone()),
                _ => None,
            })
            .collect(),
        _ => Vec::new(),
    };
    let mut fallen = Vec::new();
    for building in hits {
        let special = tx
            .state()
            .ruleset()
            .builds
            .get(&building)
            .is_some_and(|b| b.special);
        if special || strike.building_pct <= 0 {
            continue;
        }
        if i64::from(tx.draw_die(STREAM, key, 100)) <= strike.building_pct {
            fallen.push(building);
        }
    }
    let _ = crate::overland_effects::apply_collateral_damage(tx, city, &fallen)?;
    // Population: each citizen but the first is lost at `population_pct` (standard
    // core rule).
    if strike.population_pct > 0 {
        let (pop, farmers) = match tx.state().cities.get(&city) {
            Some(row) => (
                match row.c.get(POPULATION) {
                    Some(Value::Int(p)) => Some(*p),
                    _ => None,
                },
                match row.c.get(FARMERS) {
                    Some(Value::Int(f)) => *f,
                    _ => 0,
                },
            ),
            None => (None, 0),
        };
        if let Some(pop) = pop {
            let mut lost = 0;
            for _ in 1..pop.max(1) {
                if i64::from(tx.draw_die(STREAM, key, 100)) <= strike.population_pct {
                    lost += 1;
                }
            }
            let left = (pop - lost).max(1);
            let mut writer = CityWriter::new(tx, city);
            writer.set_component(POPULATION.to_string(), Value::Int(left));
            writer.set_component(FARMERS.to_string(), Value::Int(farmers.min(left)));
        }
    }
    // Corruption of the land around the city: each land square at `corrupt_pct`.
    if strike.corrupt_radius > 0 {
        for t in tx.state().map.disc(tile, strike.corrupt_radius) {
            if terrain_at(tx.state(), t).is_some_and(|c| water.contains(&c)) {
                continue;
            }
            if strike.corrupt_pct < 100
                && i64::from(tx.draw_die(STREAM, key, 100)) > strike.corrupt_pct
            {
                continue;
            }
            set_flags(tx, t, |f| f | u32::from(flag::CORRUPTED))?;
        }
    }
    Ok(())
}

/// Nature's Wrath: when a
/// wizard completes an overland Chaos or Death spell while a rival holds `global:natureWrath`, every
/// city of the caster is struck: each unit that does not fly and is not non-corporeal dies at
/// `natureWrathKillPct` and each building falls at `natureWrathBuildingPct`.
pub fn natures_wrath(tx: &mut Tx, caster: WizardId, spell: &str) -> Result<(), Reject> {
    let s = tx.state();
    let realm = s.ruleset().spell_realm_ids.get(spell).cloned();
    if !matches!(
        realm.as_deref(),
        Some("core:realm/chaos") | Some("core:realm/death")
    ) {
        return Ok(());
    }
    if mysteries_core::enchant::world_sum_not_by(s, caster, "global:natureWrath") <= 0 {
        return Ok(());
    }
    let constants = &s.ruleset().cast_constants;
    let strike = Strike {
        unit_hits: 0,
        building_pct: constants
            .get("natureWrathBuildingPct")
            .copied()
            .unwrap_or(5),
        population_pct: 0,
        corrupt_radius: 0,
        unit_kill_pct: constants.get("natureWrathKillPct").copied().unwrap_or(15),
        corrupt_pct: 100,
    };
    let cities: Vec<CityId> = s
        .cities
        .iter()
        .filter(|(id, _)| mysteries_core::cities::owner_of(s, id.0) == Some(caster))
        .map(|(id, _)| *id)
        .collect();
    for city in cities {
        let option = alloc::format!("city:{}", city.0);
        city_strike(tx, caster, Some(&option), strike, &[])?;
    }
    Ok(())
}

fn heal_all(tx: &mut Tx, caster: WizardId) {
    for id in units_where(tx.state(), |_, u| u.owner == Some(caster)) {
        let Some(unit) = tx.state().units.get(&id) else {
            continue;
        };
        let (h, max_total) = crate::healing::hits_of(tx.state(), unit);
        if h.figures * h.per_figure - h.wounds >= max_total {
            continue;
        }
        let figures = (max_total + h.per_figure - 1) / h.per_figure;
        let mut writer = UnitWriter::new(tx, id);
        writer.set_component(FIGURES_KEY.to_string(), Value::Int(figures));
        writer.set_component(WOUNDS_KEY.to_string(), Value::Int(0));
    }
}

fn resurrect(tx: &mut Tx, caster: WizardId) -> Result<(), Reject> {
    let prefix = crate::offers::hero_dead_key(caster, "");
    let dead = tx.state().meta().accumulators.keys().find_map(|k| {
        k.strip_prefix(prefix.as_str())
            .map(|h| (k.clone(), h.to_string()))
    });
    let (key, hero) = match dead {
        Some(found) => found,
        None => return Ok(()),
    };
    let Some(at) = crate::summoning::circle_tile(tx.state(), caster) else {
        return Ok(());
    };
    if crate::heroes::check_hero_capacity(tx.state(), caster, at).is_err() {
        return Ok(());
    }
    let mut all = tx.state().meta().accumulators.clone();
    all.remove(&key);
    mysteries_core::state::MetaWriter::new(tx, ()).set_accumulators(all);
    let def = crate::offers::hero_def(tx.state(), &hero);
    crate::heroes::create_hero(tx, &def, caster, at);
    Ok(())
}

fn reveal(tx: &mut Tx, caster: WizardId, option: Option<&str>, radius: u8) -> Result<(), Reject> {
    let centre = crate::volcano::parse_tile(answered(option)?)?;
    let seat = match tx.state().wizards.get(&caster) {
        Some(w) => u8::try_from(w.seat.0).map_err(|_| Reject::OutOfBounds)?,
        None => return Err(Reject::UnknownWizard(caster.0)),
    };
    if seat >= tx.state().map.seats {
        return Ok(());
    }
    for t in tx.state().map.disc(centre, radius) {
        let index = tx.state().map.index(t).map_err(|_| Reject::OutOfBounds)?;
        let terrain = tx.state().map.get(LayerKey::Terrain, index).unwrap_or(0);
        if tx.state().map.fog(FogLayer::Explored, seat, index) != Some(1) {
            tx.set_fog(t, seat, FogLayer::Explored, 1)?;
        }
        if tx.state().map.fog(FogLayer::Remembered, seat, index) != Some(terrain) {
            tx.set_fog(t, seat, FogLayer::Remembered, terrain)?;
        }
    }
    Ok(())
}

fn can_plane_shift(s: &GameState, caster: WizardId, option: &str) -> Result<Vec<u32>, Reject> {
    let target = UnitId(id_of(option, "unit")?);
    if s.enchantments
        .iter()
        .any(|(_, e)| e.target == TargetRef::World && e.record == PLANAR_SEAL)
    {
        return Err(refuse("planar seal"));
    }
    let tile = {
        let u = s.units.get(&target).ok_or_else(|| refuse("unit"))?;
        tile_of(u)
    };
    let planes = u8::try_from(s.map.planes.len()).unwrap_or(1).max(1);
    let to = TileRef {
        plane: (tile.plane + 1) % planes,
        ..tile
    };
    let stack = units_where(s, |_, u| tile_of(u) == tile && u.owner == Some(caster));
    let ids: Vec<u32> = stack.iter().map(|u| u.0).collect();
    // Ship passengers shift with their ship (), keeping `TRANSPORT` on the co-shifted ship.
    let moved = mysteries_core::transport::with_passengers(s, &ids);
    // A unit in battle holds its ground ().
    if moved
        .iter()
        .any(|id| mysteries_core::battle::engaged(s, UnitId(*id)))
    {
        return Err(refuse("unit in battle"));
    }
    let profile =
        mysteries_core::transport::stack_profile(s, &ids).unwrap_or(mysteries_core::units::WALKING);
    let open = terrain_at(s, to).is_some_and(|c| {
        s.ruleset().move_costs.cost(profile, c) != mysteries_map::path::IMPASSABLE
    });
    let crowded = s
        .units
        .iter()
        .any(|(_, u)| tile_of(u) == to && u.owner != Some(caster));
    // An undefended enemy city on the far square blocks the shift (): the city is held by
    // a rival and nothing the caster shifts arrives beside a defender.
    let enemy_city = conquest::city_at(s, to).is_some_and(|c| {
        mysteries_core::cities::owner_of(s, c.0) != Some(caster)
            && !s
                .units
                .iter()
                .any(|(_, u)| tile_of(u) == to && u.owner == Some(caster))
    });
    // The far square must hold room for the stack (max stack, ).
    if !open || crowded || enemy_city || !has_stack_room(s, caster, to, &moved) {
        return Err(refuse("no room on the other plane"));
    }
    Ok(moved)
}

fn plane_shift(tx: &mut Tx, caster: WizardId, option: Option<&str>) -> Result<(), Reject> {
    let target = UnitId(id_of(answered(option)?, "unit")?);
    let moved = can_plane_shift(tx.state(), caster, answered(option)?)?;
    let tile = tile_of(tx.state().units.get(&target).expect("checked above"));
    let planes = u8::try_from(tx.state().map.planes.len())
        .unwrap_or(1)
        .max(1);
    let to = TileRef {
        plane: (tile.plane + 1) % planes,
        ..tile
    };
    for id in moved {
        mysteries_core::units::teleport(tx, UnitId(id), to);
    }
    mysteries_core::units::stamp_wizard(tx, caster)?;
    Ok(())
}

fn has_stack_room(s: &GameState, caster: WizardId, tile: TileRef, arriving: &[u32]) -> bool {
    let max_stack = usize::from(s.ruleset().max_stack);
    let existing = s
        .units
        .iter()
        .filter(|(id, u)| {
            tile_of(u) == tile && u.owner == Some(caster) && !arriving.contains(&id.0)
        })
        .count();
    existing.saturating_add(arriving.len()) <= max_stack
}

fn can_recall(
    s: &GameState,
    caster: WizardId,
    option: &str,
) -> Result<(TileRef, Vec<u32>, bool), Reject> {
    let target = UnitId(id_of(option, "unit")?);
    let home = crate::offers::fortress_tile(s, caster)
        .ok_or_else(|| Reject::MissingRequirement(String::from("fortress")))?;
    if mysteries_core::battle::engaged(s, target) {
        return Err(refuse("unit in battle"));
    }
    let unit = s.units.get(&target).ok_or_else(|| refuse("unit"))?;
    // A ship recalls with its passengers; a passenger detaches from its ship first, so no
    // `TRANSPORT` link dangles ().
    let is_passenger = mysteries_core::transport::transported_by(unit).is_some();
    let stack = if mysteries_core::transport::is_ship(s, target) {
        mysteries_core::transport::with_passengers(s, &[target.0])
    } else {
        alloc::vec![target.0]
    };
    // The home square must hold room for the stack (max stack, ).
    if !has_stack_room(s, caster, home, &stack) {
        return Err(refuse("no room at home"));
    }
    Ok((home, stack, is_passenger))
}

fn recall(tx: &mut Tx, caster: WizardId, option: Option<&str>) -> Result<(), Reject> {
    let target = UnitId(id_of(answered(option)?, "unit")?);
    let (home, stack, is_passenger) = can_recall(tx.state(), caster, answered(option)?)?;
    if is_passenger {
        UnitWriter::new(tx, target).remove_component(mysteries_core::transport::TRANSPORT);
    }
    for id in stack {
        mysteries_core::units::teleport(tx, UnitId(id), home);
    }
    mysteries_core::units::stamp_wizard(tx, caster)?;
    Ok(())
}

fn move_fortress(tx: &mut Tx, caster: WizardId, option: Option<&str>) -> Result<(), Reject> {
    let city = CityId(id_of(answered(option)?, "city")?);
    if mysteries_core::cities::owner_of(tx.state(), city.0) != Some(caster) {
        return Err(Reject::NotYourCity(city.0));
    }
    let old: Vec<CityId> = tx
        .state()
        .cities
        .iter()
        .filter(|(id, row)| {
            **id != city
                && mysteries_core::cities::is_fortress(row, FORTRESS)
                && mysteries_core::cities::owner_of(tx.state(), id.0) == Some(caster)
        })
        .map(|(id, _)| *id)
        .collect();
    for id in old {
        CityWriter::new(tx, id).remove_component(FORTRESS);
    }
    CityWriter::new(tx, city).set_component(FORTRESS.to_string(), Value::Bool(true));
    Ok(())
}

fn transmute_next(s: &GameState, option: &str, pairs: &[(u8, u8)]) -> Option<(TileRef, u8)> {
    let tile = crate::volcano::parse_tile(option).ok()?;
    let index = s.map.index(tile).ok()?;
    let special = s.map.get(LayerKey::Special, index).unwrap_or(0);
    let next = pairs.iter().find_map(|(a, b)| {
        if u32::from(*a) == special {
            Some(*b)
        } else if u32::from(*b) == special {
            Some(*a)
        } else {
            None
        }
    })?;
    Some((tile, next))
}

fn transmute(tx: &mut Tx, option: Option<&str>, pairs: &[(u8, u8)]) -> Result<(), Reject> {
    let option = answered(option)?;
    let (tile, next) = transmute_next(tx.state(), option, pairs).ok_or_else(|| refuse(option))?;
    tx.set_tile(tile, LayerKey::Special, u32::from(next))
}

fn change_terrain_next(
    s: &GameState,
    option: &str,
    table: &[(u8, u8)],
) -> Option<(TileRef, u8, u8)> {
    let tile = crate::volcano::parse_tile(option).ok()?;
    let from = terrain_at(s, tile)?;
    let to = table.iter().find(|(a, _)| *a == from).map(|(_, b)| *b)?;
    Some((tile, from, to))
}

fn change_terrain(
    tx: &mut Tx,
    option: Option<&str>,
    table: &[(u8, u8)],
    volcano: Option<u8>,
) -> Result<(), Reject> {
    let option = answered(option)?;
    let (tile, from, to) =
        change_terrain_next(tx.state(), option, table).ok_or_else(|| refuse(option))?;
    tx.set_tile(tile, LayerKey::Terrain, u32::from(to))?;
    if Some(from) == volcano {
        // The volcano's owner goes with it.
        set_flags(tx, tile, |f| f & !u32::from(flag::OWNER_MASK))?;
    }
    // The terrain change keeps or refreshes the cost layers by this option, as `move_costs` says;
    // a stored layer is this option's to keep, so nothing is rewritten here.
    Ok(())
}

fn can_enchant_road(s: &GameState, option: &str) -> Option<TileRef> {
    let tile = crate::volcano::parse_tile(option).ok()?;
    let index = s.map.index(tile).ok()?;
    let road = u32::from(flag::ROAD | flag::ENCHANTED_ROAD);
    (s.map.get(LayerKey::Flags, index).unwrap_or(0) & road != 0).then_some(tile)
}

fn enchant_road(tx: &mut Tx, option: Option<&str>, radius: u8) -> Result<(), Reject> {
    let option = answered(option)?;
    let tile = can_enchant_road(tx.state(), option).ok_or_else(|| refuse(option))?;
    let road = u32::from(flag::ROAD | flag::ENCHANTED_ROAD);
    for t in tx.state().map.disc(tile, radius) {
        let i = tx.state().map.index(t).map_err(|_| Reject::OutOfBounds)?;
        let flags = tx.state().map.get(LayerKey::Flags, i).unwrap_or(0);
        if flags & road != 0 && flags & u32::from(flag::ENCHANTED_ROAD) == 0 {
            tx.set_tile(t, LayerKey::Flags, flags | u32::from(flag::ENCHANTED_ROAD))?;
        }
    }
    // Enchanting rewrites only the changed tiles across stored profiles (), so unrelated
    // stored overrides survive.
    let table = tx.state().ruleset().move_costs.clone();
    for t in tx.state().map.disc(tile, radius) {
        mysteries_core::move_costs::update_tile(tx, &table, t)?;
    }
    Ok(())
}

fn target_wizard(tx: &Tx, option: Option<&str>) -> Result<WizardId, Reject> {
    let id = WizardId(id_of(answered(option)?, "wizard")?);
    tx.state()
        .wizards
        .contains(&id)
        .then_some(id)
        .ok_or(Reject::UnknownWizard(id.0))
}

fn mind_shatter(tx: &mut Tx, option: Option<&str>, pct: i64) -> Result<(), Reject> {
    let target = target_wizard(tx, option)?;
    let points = tx
        .state()
        .wizards
        .get(&target)
        .map_or(0, |w| w.skill_points);
    WizardWriter::new(tx, target).set_skill_points(points - points * pct.clamp(0, 100) / 100);
    Ok(())
}

fn spell_blast(tx: &mut Tx, caster: WizardId, option: Option<&str>) -> Result<(), Reject> {
    let target = target_wizard(tx, option)?;
    let (casting, spent) = match tx.state().wizards.get(&target) {
        Some(w) => (w.casting.is_some(), w.cast_spent),
        None => return Ok(()),
    };
    let mana = tx.state().wizards.get(&caster).map_or(0, |w| w.mana);
    // The blast pays the progress of the spell it cancels; short of that, it fizzles.
    if !casting || mana < spent {
        return Ok(());
    }
    WizardWriter::new(tx, caster).set_mana(mana - spent);
    let mut writer = WizardWriter::new(tx, target);
    writer.set_casting(None);
    writer.set_cast_spent(0);
    mysteries_core::targeting::close_for(tx, target);
    Ok(())
}

fn spell_binding(tx: &mut Tx, caster: WizardId, strength: i64) -> Result<(), Reject> {
    // The rival global of the highest casting cost (the lowest ID on a tie) that the caster does
    // not already have in effect.
    let mine: BTreeSet<String> = tx
        .state()
        .enchantments
        .iter()
        .filter(|(_, e)| e.target == TargetRef::World && e.caster == caster)
        .map(|(_, e)| e.record.clone())
        .collect();
    let pick = tx
        .state()
        .enchantments
        .iter()
        .filter(|(_, e)| {
            e.target == TargetRef::World && e.caster != caster && !mine.contains(&e.record)
        })
        .fold(
            None::<(mysteries_std::ids::EnchId, i64)>,
            |best, (id, e)| match best {
                Some((_, cost)) if cost >= e.cost => best,
                _ => Some((*id, e.cost)),
            },
        );
    let Some((id, _)) = pick else {
        return Ok(());
    };
    let Some(row) = tx.state().enchantments.get(&id).cloned() else {
        return Ok(());
    };
    let Some(pct) = mysteries_core::dispel::chance_percent(strength, row.cost, 1) else {
        return Ok(());
    };
    let roll = tx.draw_die(mysteries_core::dispel::DISPEL_STREAM, u64::from(id.0), 100);
    if roll > pct {
        return Ok(());
    }
    mysteries_core::enchant::remove(tx, id, false);
    tx.create_enchantment(mysteries_core::state::Enchantment { caster, ..row });
    Ok(())
}

// --- Installation ---

/// Registers the effect of each `(spell, effect)` binding on `state`. Summons are registered
/// together with the Summoning Circle's own relocation. A spell that already has an effect keeps
/// it.
pub fn install(state: &mut GameState, wiring: &Wiring, bindings: &[(String, OverlandEffect)]) {
    let mut circle = String::new();
    let mut summons: Vec<(&str, &str)> = Vec::new();
    for (spell, effect) in bindings {
        match effect {
            OverlandEffect::MoveCircle => circle = spell.clone(),
            OverlandEffect::Summon(unit) => summons.push((spell.as_str(), unit.as_str())),
            _ => {}
        }
    }
    crate::summoning::install_casts_with_water(state, &circle, &summons, &wiring.water);
    let raise = bindings
        .iter()
        .find(|(_, e)| *e == OverlandEffect::RaiseVolcano)
        .map(|(s, _)| s.as_str());
    let corrupt = bindings
        .iter()
        .find(|(_, e)| *e == OverlandEffect::Corruption)
        .map(|(s, _)| s.as_str());
    if let (Some(volcano), Some(raise), Some(corrupt)) = (wiring.volcano, raise, corrupt) {
        crate::volcano::install_casts_on_land(state, raise, corrupt, volcano, &wiring.water);
    }
    for (spell, effect) in bindings {
        let name = spell.clone();
        let rules = state.phase_rules_mut();
        match effect.clone() {
            OverlandEffect::Summon(_)
            | OverlandEffect::MoveCircle
            | OverlandEffect::RaiseVolcano
            | OverlandEffect::Corruption => {}
            OverlandEffect::SummonHero { from, to } => {
                let end = to.min(wiring.heroes.len());
                let pool = HeroPool::new(
                    wiring.heroes[from.min(end)..end]
                        .iter()
                        .map(|id| PoolEntry {
                            id: id.clone(),
                            tags: alloc::vec![SUMMON_TAG.to_string()],
                        })
                        .collect(),
                );
                hero_cast(state, &name, pool);
            }
            OverlandEffect::SummonUnit(unit) => {
                let pool = HeroPool::new(alloc::vec![PoolEntry {
                    id: unit,
                    tags: alloc::vec![SUMMON_TAG.to_string()],
                }]);
                hero_cast(state, &name, pool);
            }
            OverlandEffect::Transform(record) => {
                rules.register_spell_target_check(spell, |s, _, opt| {
                    normal_unit_id(s, opt).is_some()
                });
                rules.register_spell_effect(spell, move |tx, _, option| {
                    transform(tx, option, &record)
                });
            }
            OverlandEffect::Undead => {
                rules.register_spell_target_check(spell, |s, _, opt| {
                    normal_unit_id(s, opt).is_some()
                });
                rules.register_spell_effect(spell, |tx, _, option| make_undead(tx, option));
            }
            OverlandEffect::StackDamage { hits } => {
                rules.register_spell_effect(spell, move |tx, _, option| {
                    stack_damage(tx, &name, option, hits)
                });
            }
            OverlandEffect::ResistOrDie { scope, modifier } => {
                rules.register_spell_effect(spell, move |tx, caster, option| {
                    resist_or_die(tx, caster, &name, option, scope, modifier)
                });
            }
            OverlandEffect::CityStrike(strike) => {
                let water = wiring.water.clone();
                rules.register_spell_effect(spell, move |tx, caster, option| {
                    city_strike(tx, caster, option, strike, &water)
                });
            }
            OverlandEffect::HealAll => {
                rules.register_spell_effect(spell, |tx, caster, _| {
                    heal_all(tx, caster);
                    Ok(())
                });
            }
            OverlandEffect::Resurrect => {
                rules.register_spell_effect(spell, |tx, caster, _| resurrect(tx, caster));
            }
            OverlandEffect::Reveal { radius } => {
                rules.register_spell_effect(spell, move |tx, caster, option| {
                    reveal(tx, caster, option, radius)
                });
            }
            OverlandEffect::PlaneShift => {
                rules.register_spell_target_check(spell, |s, caster, opt| {
                    can_plane_shift(s, caster, opt).is_ok()
                });
                rules.register_spell_effect(spell, plane_shift);
            }
            OverlandEffect::Recall => {
                rules.register_spell_target_check(spell, |s, caster, opt| {
                    can_recall(s, caster, opt).is_ok()
                });
                rules.register_spell_effect(spell, recall);
            }
            OverlandEffect::MoveFortress => {
                rules.register_spell_effect(spell, move_fortress);
            }
            OverlandEffect::Transmute(pairs) => {
                let pairs_check = pairs.clone();
                rules.register_spell_target_check(spell, move |s, _, opt| {
                    transmute_next(s, opt, &pairs_check).is_some()
                });
                rules.register_spell_effect(spell, move |tx, _, option| {
                    transmute(tx, option, &pairs)
                });
            }
            OverlandEffect::ChangeTerrain(table) => {
                let volcano = wiring.volcano;
                let table_check = table.clone();
                rules.register_spell_target_check(spell, move |s, _, opt| {
                    change_terrain_next(s, opt, &table_check).is_some()
                });
                rules.register_spell_effect(spell, move |tx, _, option| {
                    change_terrain(tx, option, &table, volcano)
                });
            }
            OverlandEffect::EnchantRoad { radius } => {
                rules.register_spell_target_check(spell, |s, _, opt| {
                    can_enchant_road(s, opt).is_some()
                });
                rules.register_spell_effect(spell, move |tx, _, option| {
                    enchant_road(tx, option, radius)
                });
            }
            OverlandEffect::DrainPower => {
                rules.register_spell_effect(spell, |tx, _, option| {
                    let target = target_wizard(tx, option)?;
                    crate::overland_effects::apply_drain_power(tx, target).map(|_| ())
                });
            }
            OverlandEffect::MindShatter { pct } => {
                rules.register_spell_effect(spell, move |tx, _, option| {
                    mind_shatter(tx, option, pct)
                });
            }
            OverlandEffect::SpellBlast => {
                rules.register_spell_effect(spell, spell_blast);
            }
            OverlandEffect::Subversion => {
                rules.register_spell_effect(spell, |tx, caster, option| {
                    let target = target_wizard(tx, option)?;
                    crate::overland_effects::apply_subversion(tx, caster, target).map(|_| ())
                });
            }
            OverlandEffect::SpellBinding { strength } => {
                rules.register_spell_effect(spell, move |tx, caster, _| {
                    spell_binding(tx, caster, strength)
                });
            }
            OverlandEffect::AddBuilding(building) => {
                let building_check = building.clone();
                rules.register_spell_target_check(spell, move |s, _, opt| {
                    id_of(opt, "city").ok().is_some_and(|id| {
                        !mysteries_core::cities::buildings_of(s, id)
                            .iter()
                            .any(|b| b == &building_check)
                    })
                });
                rules.register_spell_effect(spell, move |tx, _, option| {
                    add_building(tx, option, &name, &building)
                });
            }
            OverlandEffect::ChaosChannels => {
                rules.register_spell_target_check(spell, |s, _, opt| {
                    normal_unit_id(s, opt)
                        .and_then(|id| chaos_channel_choices(s, id))
                        .is_some_and(|c| !c.is_empty())
                });
                rules.register_spell_effect(spell, |tx, caster, option| {
                    chaos_channels(tx, caster, option)
                });
            }
        }
    }
}

/// Adds `building` to the answered city, refusing with `AlreadyInEffect` if it is already built.
pub(crate) fn add_building(
    tx: &mut Tx,
    option: Option<&str>,
    spell: &str,
    building: &str,
) -> Result<(), Reject> {
    let city = CityId(id_of(answered(option)?, "city")?);
    let key = tx.state().ruleset().city_keys.buildings.clone();
    let mut built = mysteries_core::cities::buildings_of(tx.state(), city.0);
    if built.iter().any(|b| b == building) {
        return Err(Reject::AlreadyInEffect(spell.to_string()));
    }
    built.push(building.to_string());
    let list: Vec<Value> = built.into_iter().map(Value::Text).collect();
    CityWriter::new(tx, city).set_component(key, Value::List(list));
    Ok(())
}

/// A summon-hero spell: the hero comes from `pool`, built from its unit record as a hire builds it.
fn hero_cast(state: &mut GameState, spell: &str, pool: HeroPool) {
    state
        .phase_rules_mut()
        .register_spell_effect(spell, move |tx, wizard, _| {
            let defs: alloc::collections::BTreeMap<String, crate::heroes::HeroDef> = pool
                .ids()
                .into_iter()
                .map(|id| (id.to_string(), crate::offers::hero_def(tx.state(), id)))
                .collect();
            crate::summoning::fizzle_hero_summon(crate::summoning::call_champion(
                tx, wizard, &pool, &defs,
            ))
        });
}
