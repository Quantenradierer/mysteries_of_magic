//! Debug commands (architecture §3, "Settings that change rules, and debug commands"; NFR-08).
//! Test and debug operations that normal games refuse. They run only in a game created with
//! `Meta.debug` (`GameState::new_debug`), and each one writes only through `Tx`, so its patch
//! undoes it exactly. Each accepted op also emits `debug.applied`.

use alloc::boxed::Box;
use alloc::string::String;
use alloc::vec::Vec;

use mysteries_map::TileRef;
use mysteries_std::ids::{CityId, SeatId, UnitId, WizardId};
use mysteries_std::rng::Rng;
use mysteries_std::value::Value;
use serde::{Deserialize, Serialize};

use crate::decision::{self, PROBE_KIND};
use crate::handler::CommandHandler;
use crate::state::{CityWriter, Components, GameState, StreamKey, Unit, UnitWriter, WizardWriter};
use crate::tx::Tx;
use crate::{Command, EventKind, Reject, Visibility};

/// The options and default of the test decision `OpenTestDecision` opens.
const PROBE_OPTIONS: [&str; 2] = ["a", "b"];
const PROBE_DEFAULT: &str = "b";

/// The components of a decision a debug op opens: text, whole-number and text-list entries. Boxed
/// in the op so that `Command` stays small.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "DebugOp.d.ts")
)]
pub struct DecisionParts {
    pub texts: Vec<(String, String)>,
    pub numbers: Vec<(String, u32)>,
    pub lists: Vec<(String, Vec<String>)>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "DebugOp.d.ts")
)]
#[serde(tag = "op")]
pub enum DebugOp {
    /// Sets a wizard's gold (one field write).
    SetWizardGold {
        wizard: u32,
        #[serde(with = "i64_as_string")]
        #[cfg_attr(feature = "ts", ts(type = "string"))]
        gold: i64,
    },
    /// Adds to a wizard's gold; refused if the sum overflows `i64`.
    GiveGold {
        wizard: u32,
        #[serde(with = "i64_as_string")]
        #[cfg_attr(feature = "ts", ts(type = "string"))]
        amount: i64,
    },
    /// Adds a unit on a tile of the test plane.
    AddUnit { x: u16, y: u16 },
    /// Sets one integer component of a unit, for combat profiles in tests (T-037, design).
    SetUnitComponent {
        unit: u32,
        key: String,
        #[serde(with = "i64_as_string")]
        #[cfg_attr(feature = "ts", ts(type = "string"))]
        value: i64,
    },
    /// Gives a unit the type of a unit record (T-047a): the record's ID goes in the ruleset's
    /// `unit_type_key`, and a battle reads the record's combat profile for the unit. Refused for an
    /// ID with no profile in the ruleset.
    SetUnitType { unit: u32, record: String },
    /// Sets the owner of a unit to a wizard, so two seats can fight on the test plane (T-045). Seats
    /// take turns, so a second seat cannot spawn a stack of its own in a test.
    SetUnitOwner { unit: u32, wizard: u32 },
    /// Sets one tile's terrain code on the test plane (T-031; scenarios need terrain to test).
    SetTerrain { x: u16, y: u16, terrain: u32 },
    /// Sets one tile's special code on the test plane (T-067; 0 clears it).
    SetSpecial { x: u16, y: u16, special: u32 },
    /// Replaces one RNG stream with a fresh one seeded from `seed`.
    SetRngStream {
        name: String,
        #[serde(with = "crate::u64_as_string")]
        #[cfg_attr(feature = "ts", ts(type = "string"))]
        key: u64,
        #[serde(with = "crate::u64_as_string")]
        #[cfg_attr(feature = "ts", ts(type = "string"))]
        seed: u64,
    },
    /// Opens a probe decision for a seat, due on the next turn.
    OpenTestDecision { seat: u32 },
    /// Opens a decision of a registered kind for a seat, with the given components (T-111): text,
    /// whole-number and text-list entries. It checks the opening like any rule does, so the kind
    /// must have a continuation. The UI tests use it to raise the prompts a rule would.
    OpenDecision {
        seat: u32,
        kind: String,
        options: Vec<String>,
        default: String,
        parts: Box<DecisionParts>,
    },
    /// Adds a known spell to a wizard without a research pick (T-190 scenario setup). The core does
    /// not check the ID against content.
    LearnSpell { wizard: u32, spell: String },
    /// Sets a wizard's casting skill points (T-190 scenario setup; the power phase is not in the
    /// test pipeline, so skill is otherwise zero).
    SetWizardSkill {
        wizard: u32,
        #[serde(with = "i64_as_string")]
        #[cfg_attr(feature = "ts", ts(type = "string"))]
        points: i64,
    },
    /// Sets or clears one wizard option by ID, without the registry check, so a held wizard_trait (keyed
    /// by its record ID) can be set in a test (T-190 scenario setup).
    SetWizardOption {
        wizard: u32,
        option: String,
        on: bool,
    },
    /// Sets one text component of a city, such as its race, for build tests (T-069).
    SetCityText {
        city: u32,
        key: String,
        value: String,
    },
    /// Sets one whole-number component of a city, such as an outpost's houses (T-068, for tests).
    SetCityInt {
        city: u32,
        key: String,
        #[serde(with = "i64_as_string")]
        #[cfg_attr(feature = "ts", ts(type = "string"))]
        value: i64,
    },
    /// Puts an enchantment on a unit (T-107a, for tests of the unit window). The core does not
    /// check the record against content.
    AddUnitEnchantment {
        unit: u32,
        caster: u32,
        record: String,
        upkeep: u32,
    },
    /// Puts an enchantment on a city (T-108a, for tests of the city screen).
    AddCityEnchantment {
        city: u32,
        caster: u32,
        record: String,
        upkeep: u32,
    },
    /// Sets one stored stock of a wizard: `stat` is `mana`, `research`, `power` or `fame` (T-109,
    /// for tests of the magic screens).
    SetWizardStat {
        wizard: u32,
        stat: String,
        #[serde(with = "i64_as_string")]
        #[cfg_attr(feature = "ts", ts(type = "string"))]
        value: i64,
    },
    /// Completes the cast of the item `wizard` designed (ITM-03), for tests of the item screens:
    /// the test pipeline has no casting phase.
    FinishForge { wizard: u32 },
    /// Adds a spell to a wizard's offered research list (T-109, for tests of the research screen).
    OfferSpell { wizard: u32, spell: String },
    /// Sets what `wizard` keeps toward `other`: the treaty status (`TREATY_*`) and the diplomacy
    /// points; `contact` also records the pair as met (T-109, for tests of the magic screen).
    SetRelation {
        wizard: u32,
        other: u32,
        pact: u8,
        #[serde(with = "i64_as_string")]
        #[cfg_attr(feature = "ts", ts(type = "string"))]
        dp: i64,
        contact: bool,
    },
    /// Puts a global enchantment of `caster` on the world (T-109).
    AddWorldEnchantment {
        caster: u32,
        record: String,
        upkeep: u32,
    },
}

impl DebugOp {
    /// The name `debug.applied` carries.
    pub fn name(&self) -> &'static str {
        match self {
            DebugOp::SetWizardGold { .. } => "set_wizard_gold",
            DebugOp::GiveGold { .. } => "give_gold",
            DebugOp::AddUnit { .. } => "add_unit",
            DebugOp::SetUnitComponent { .. } => "set_unit_component",
            DebugOp::SetUnitType { .. } => "set_unit_type",
            DebugOp::SetTerrain { .. } => "set_terrain",
            DebugOp::SetSpecial { .. } => "set_special",
            DebugOp::SetRngStream { .. } => "set_rng_stream",
            DebugOp::SetUnitOwner { .. } => "set_unit_owner",
            DebugOp::OpenTestDecision { .. } => "open_test_decision",
            DebugOp::OpenDecision { .. } => "open_decision",
            DebugOp::LearnSpell { .. } => "learn_spell",
            DebugOp::SetWizardSkill { .. } => "set_wizard_skill",
            DebugOp::SetWizardOption { .. } => "set_wizard_option",
            DebugOp::SetCityText { .. } => "set_city_text",
            DebugOp::SetCityInt { .. } => "set_city_int",
            DebugOp::AddUnitEnchantment { .. } => "add_unit_enchantment",
            DebugOp::AddCityEnchantment { .. } => "add_city_enchantment",
            DebugOp::SetWizardStat { .. } => "set_wizard_stat",
            DebugOp::FinishForge { .. } => "finish_forge",
            DebugOp::OfferSpell { .. } => "offer_spell",
            DebugOp::SetRelation { .. } => "set_relation",
            DebugOp::AddWorldEnchantment { .. } => "add_world_enchantment",
        }
    }
}

/// Gold crosses the boundary as a decimal string, so a value past 2^53 survives JavaScript.
mod i64_as_string {
    use alloc::string::String;
    use serde::{Deserialize, Deserializer, Serializer};

    pub fn serialize<S: Serializer>(v: &i64, s: S) -> Result<S::Ok, S::Error> {
        s.collect_str(v)
    }

    pub fn deserialize<'de, D: Deserializer<'de>>(d: D) -> Result<i64, D::Error> {
        let text = String::deserialize(d)?;
        text.parse().map_err(serde::de::Error::custom)
    }
}

fn probe_options() -> Vec<String> {
    PROBE_OPTIONS.iter().map(|o| String::from(*o)).collect()
}

pub(crate) struct DebugCmd;

impl CommandHandler for DebugCmd {
    fn validate(&self, s: &GameState, _seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::Debug { op } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        if !s.meta().debug {
            return Err(Reject::DebugDisabled);
        }
        match op {
            DebugOp::SetWizardGold { wizard, .. } => wizard_gold(s, *wizard).map(|_| ()),
            DebugOp::GiveGold { wizard, amount } => {
                let gold = wizard_gold(s, *wizard)?;
                gold.checked_add(*amount)
                    .map(|_| ())
                    .ok_or(Reject::Overflow)
            }
            DebugOp::AddUnit { x, y } => s
                .map
                .index(TileRef {
                    plane: 0,
                    x: *x,
                    y: *y,
                })
                .map(|_| ())
                .map_err(|_| Reject::OutOfBounds),
            DebugOp::SetTerrain { x, y, .. } | DebugOp::SetSpecial { x, y, .. } => s
                .map
                .index(TileRef {
                    plane: 0,
                    x: *x,
                    y: *y,
                })
                .map(|_| ())
                .map_err(|_| Reject::OutOfBounds),
            DebugOp::SetUnitComponent { unit, .. } => {
                if s.units.contains(&UnitId(*unit)) {
                    Ok(())
                } else {
                    Err(Reject::UnknownUnit(*unit))
                }
            }
            DebugOp::SetUnitType { unit, record } => {
                if !s.units.contains(&UnitId(*unit)) {
                    return Err(Reject::UnknownUnit(*unit));
                }
                if !s.ruleset().unit_profiles.contains_key(record) {
                    return Err(Reject::UnknownUnitType(record.clone()));
                }
                Ok(())
            }
            DebugOp::SetUnitOwner { unit, wizard } => {
                if !s.units.contains(&UnitId(*unit)) {
                    return Err(Reject::UnknownUnit(*unit));
                }
                if s.wizards.get(&WizardId(*wizard)).is_none() {
                    return Err(Reject::UnknownWizard(*wizard));
                }
                Ok(())
            }
            DebugOp::SetRngStream { .. } => Ok(()),
            DebugOp::SetCityText { city, .. } | DebugOp::SetCityInt { city, .. } => {
                if s.cities.contains(&CityId(*city)) {
                    Ok(())
                } else {
                    Err(Reject::UnknownCity(*city))
                }
            }
            DebugOp::AddUnitEnchantment { unit, caster, .. } => {
                wizard_gold(s, *caster)?;
                if s.units.contains(&UnitId(*unit)) {
                    Ok(())
                } else {
                    Err(Reject::UnknownUnit(*unit))
                }
            }
            DebugOp::AddCityEnchantment { city, caster, .. } => {
                wizard_gold(s, *caster)?;
                if s.cities.contains(&CityId(*city)) {
                    Ok(())
                } else {
                    Err(Reject::UnknownCity(*city))
                }
            }
            DebugOp::SetRelation { wizard, other, .. } => {
                wizard_gold(s, *other)?;
                wizard_gold(s, *wizard).map(|_| ())
            }
            DebugOp::AddWorldEnchantment { caster, .. } => wizard_gold(s, *caster).map(|_| ()),
            DebugOp::FinishForge { wizard } => {
                wizard_gold(s, *wizard)?;
                match crate::forge::pending(s, WizardId(*wizard)) {
                    Some(_) => Ok(()),
                    None => Err(Reject::UnknownOption(String::from("no item is being cast"))),
                }
            }
            DebugOp::SetWizardStat { wizard, stat, .. } => {
                wizard_gold(s, *wizard)?;
                if ["mana", "research", "power", "fame"].contains(&stat.as_str()) {
                    Ok(())
                } else {
                    Err(Reject::UnknownOption(stat.clone()))
                }
            }
            DebugOp::OfferSpell { wizard, .. }
            | DebugOp::LearnSpell { wizard, .. }
            | DebugOp::SetWizardSkill { wizard, .. }
            | DebugOp::SetWizardOption { wizard, .. } => wizard_gold(s, *wizard).map(|_| ()),
            DebugOp::OpenTestDecision { seat } => decision::check_opening(
                s,
                SeatId(*seat),
                PROBE_KIND,
                &probe_options(),
                PROBE_DEFAULT,
            ),
            DebugOp::OpenDecision {
                seat,
                kind,
                options,
                default,
                ..
            } => decision::check_opening(s, SeatId(*seat), kind, options, default),
        }
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::Debug { op } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        let mut events = Vec::new();
        match op {
            DebugOp::SetWizardGold { wizard, gold } => set_gold(tx, *wizard, *gold)?,
            DebugOp::GiveGold { wizard, amount } => {
                let gold = wizard_gold(tx.state(), *wizard)?;
                let total = gold.checked_add(*amount).ok_or(Reject::Overflow)?;
                set_gold(tx, *wizard, total)?;
            }
            DebugOp::AddUnit { x, y } => {
                tx.create_unit(Unit {
                    x: *x,
                    y: *y,
                    c: Default::default(),
                    owner: None,
                    moves_left: 0,
                });
            }
            DebugOp::SetUnitComponent { unit, key, value } => {
                let mut writer = crate::state::UnitWriter::new(tx, UnitId(*unit));
                writer.set_component(key.clone(), mysteries_std::value::Value::Int(*value));
            }
            DebugOp::SetUnitType { unit, record } => {
                let key = tx.state().ruleset().unit_type_key.clone();
                UnitWriter::new(tx, UnitId(*unit)).set_component(key, Value::Text(record.clone()));
            }
            DebugOp::SetUnitOwner { unit, wizard } => {
                UnitWriter::new(tx, UnitId(*unit)).set_owner(Some(WizardId(*wizard)));
            }
            DebugOp::SetTerrain { x, y, terrain } => {
                let tile = TileRef {
                    plane: 0,
                    x: *x,
                    y: *y,
                };
                tx.set_tile(tile, mysteries_map::LayerKey::Terrain, *terrain)?;
            }
            DebugOp::SetSpecial { x, y, special } => {
                let tile = TileRef {
                    plane: 0,
                    x: *x,
                    y: *y,
                };
                tx.set_tile(tile, mysteries_map::LayerKey::Special, *special)?;
            }
            DebugOp::SetRngStream { name, key, seed } => {
                let stream = StreamKey {
                    name: name.clone(),
                    key: *key,
                };
                tx.insert(stream, Rng::from_seed(u128::from(*seed)));
            }
            DebugOp::SetCityText { city, key, value } => {
                CityWriter::new(tx, CityId(*city))
                    .set_component(key.clone(), Value::Text(value.clone()));
            }
            DebugOp::SetCityInt { city, key, value } => {
                CityWriter::new(tx, CityId(*city)).set_component(key.clone(), Value::Int(*value));
            }
            DebugOp::AddUnitEnchantment {
                unit,
                caster,
                record,
                upkeep,
            } => {
                tx.create_enchantment(crate::state::Enchantment {
                    target: crate::state::TargetRef::Unit(UnitId(*unit)),
                    caster: WizardId(*caster),
                    record: record.clone(),
                    upkeep: i64::from(*upkeep),
                    cost: 0,
                });
            }
            DebugOp::AddCityEnchantment {
                city,
                caster,
                record,
                upkeep,
            } => {
                tx.create_enchantment(crate::state::Enchantment {
                    target: crate::state::TargetRef::City(CityId(*city)),
                    caster: WizardId(*caster),
                    record: record.clone(),
                    upkeep: i64::from(*upkeep),
                    cost: 0,
                });
            }
            DebugOp::SetWizardStat {
                wizard,
                stat,
                value,
            } => {
                let mut writer = WizardWriter::new(tx, WizardId(*wizard));
                match stat.as_str() {
                    "mana" => writer.set_mana(*value),
                    "research" => writer.set_research(*value),
                    "power" => writer.set_power(*value),
                    _ => writer.set_fame((*value).max(0)),
                };
            }
            DebugOp::FinishForge { wizard } => {
                WizardWriter::new(tx, WizardId(*wizard)).set_casting(None);
                events.extend(crate::forge::complete(tx, WizardId(*wizard))?);
            }
            DebugOp::OfferSpell { wizard, spell } => {
                let mut offered = wizard_row(tx, *wizard)?.offered;
                offered.insert(spell.clone());
                WizardWriter::new(tx, WizardId(*wizard)).set_offered(offered);
            }
            DebugOp::SetRelation {
                wizard,
                other,
                pact,
                dp,
                contact,
            } => {
                let mut relations = wizard_row(tx, *wizard)?.relations;
                let rel = relations.entry(WizardId(*other)).or_default();
                rel.pact = *pact;
                rel.dp = *dp;
                WizardWriter::new(tx, WizardId(*wizard)).set_relations(relations);
                if *contact {
                    let (a, b) = (WizardId(*wizard), WizardId(*other));
                    let mut contacts = tx.state().meta().contacts.clone();
                    contacts.insert(if a <= b { (a, b) } else { (b, a) });
                    crate::state::MetaWriter::new(tx, ()).set_contacts(contacts);
                }
            }
            DebugOp::AddWorldEnchantment {
                caster,
                record,
                upkeep,
            } => {
                tx.create_enchantment(crate::state::Enchantment {
                    target: crate::state::TargetRef::World,
                    caster: WizardId(*caster),
                    record: record.clone(),
                    upkeep: i64::from(*upkeep),
                    cost: 0,
                });
            }
            DebugOp::LearnSpell { wizard, spell } => {
                let mut known = wizard_row(tx, *wizard)?.known;
                known.insert(spell.clone());
                WizardWriter::new(tx, WizardId(*wizard)).set_known(known);
            }
            DebugOp::SetWizardSkill { wizard, points } => {
                WizardWriter::new(tx, WizardId(*wizard)).set_skill_points(*points);
            }
            DebugOp::SetWizardOption { wizard, option, on } => {
                WizardWriter::new(tx, WizardId(*wizard))
                    .set_option(option.clone(), crate::options::OptionValue::Bool(*on));
            }
            DebugOp::OpenDecision {
                seat,
                kind,
                options,
                default,
                parts,
            } => {
                let DecisionParts {
                    texts,
                    numbers,
                    lists,
                } = &**parts;
                let mut c = Components::new();
                for (key, text) in texts {
                    c.insert(key.clone(), Value::Text(text.clone()));
                }
                for (key, n) in numbers {
                    c.insert(key.clone(), Value::Int(i64::from(*n)));
                }
                for (key, items) in lists {
                    let items = items.iter().map(|t| Value::Text(t.clone())).collect();
                    c.insert(key.clone(), Value::List(items));
                }
                let deadline = tx.state().meta().turn + 1;
                let (_, event) = decision::open(
                    tx,
                    SeatId(*seat),
                    kind,
                    options.clone(),
                    default.clone(),
                    deadline,
                    c,
                );
                events.push(event);
            }
            DebugOp::OpenTestDecision { seat } => {
                let deadline = tx.state().meta().turn + 1;
                let (_, event) = decision::open(
                    tx,
                    SeatId(*seat),
                    PROBE_KIND,
                    probe_options(),
                    String::from(PROBE_DEFAULT),
                    deadline,
                    Components::new(),
                );
                events.push(event);
            }
        }
        events.insert(
            0,
            (
                EventKind::DebugApplied {
                    op: String::from(op.name()),
                },
                Visibility::All,
            ),
        );
        Ok(events)
    }
}

fn wizard_gold(s: &GameState, wizard: u32) -> Result<i64, Reject> {
    s.wizards
        .get(&WizardId(wizard))
        .map(|w| w.gold)
        .ok_or(Reject::UnknownWizard(wizard))
}

fn wizard_row(tx: &Tx, wizard: u32) -> Result<crate::state::Wizard, Reject> {
    tx.state()
        .wizards
        .get(&WizardId(wizard))
        .cloned()
        .ok_or(Reject::UnknownWizard(wizard))
}

fn set_gold(tx: &mut Tx, wizard: u32, gold: i64) -> Result<(), Reject> {
    if WizardWriter::new(tx, WizardId(wizard)).set_gold(gold) {
        Ok(())
    } else {
        Err(Reject::UnknownWizard(wizard))
    }
}
