//! Items: item types, hero slots, equipping, and items as effect providers (T-077; ITM-01,
//! ITM-02, AT-ITM-01).
//!
//! An item is a row in `GameState::items`: its item type record, its item power records and the
//! hero unit that holds it. A hero has one slot per slot kind its hero type lists in the
//! `HeroSlots` table (the caller reads it from data). Equipping checks the slot count and writes
//! only the item's `holder`. An equipped item's powers are effect providers on its holder
//! (`item_effects`), the same way unit abilities and enchantments are.
//!
//! Nothing here creates items or prices them: the forge (T-077a) and the vault (T-078) do that.
//! Records are read by the caller into `ItemCatalogue`, as heroes are into `HeroDef`.

use alloc::collections::BTreeMap;
use alloc::string::String;
use alloc::vec::Vec;

use mysteries_core::state::{GameState, Item};
use mysteries_core::Tx;
use mysteries_rules::{ContentId, EffectIndex, Holder, Op, Scope, SourceRank, StatId};
use mysteries_std::fixed::Fx;
use mysteries_std::ids::{ItemId, UnitId, WizardId};

use crate::combat::{HERO, RESISTANCE_VS, TO_HIT, UNIT_DEFENCE, UNIT_MELEE, UNIT_RANGED};
use crate::enchant_effects::modifier;
use crate::setup::UNIT_TYPE;

/// Effect slots per item in an index: the item's effects take `ITEM_SLOTS` slots from its ID.
/// A content bug past this many effects is refused by `item_effects`.
pub const ITEM_SLOTS: u32 = 64;

/// Maps a stat name in an `itemPower` record to its stat. Only the combat stats an item can
/// change are named here; an unknown name is a content error.
pub fn stat_by_name(name: &str) -> Option<StatId> {
    match name {
        "unitMelee" => Some(UNIT_MELEE),
        "unitDefence" => Some(UNIT_DEFENCE),
        "unitRanged" => Some(UNIT_RANGED),
        "toHit" => Some(TO_HIT),
        "unitResistance" => Some(RESISTANCE_VS),
        _ => None,
    }
}

/// The `core:ability/*` ID granted by an equipped item power, when the power is a passive
/// ability effect rather than a pure stat modifier.
pub fn item_power_ability(power: &str) -> Option<&'static str> {
    match power {
        "core:itemPower/cloak-of-fear" => Some(crate::abilities::CAUSE_FEAR_ID),
        "core:itemPower/death" => Some(crate::abilities::DEATH_TOUCH_ID),
        "core:itemPower/flight" => Some(crate::abilities::FLYING_ID),
        "core:itemPower/guardian-wind" => Some(crate::abilities::MISSILE_IMMUNITY_ID),
        "core:itemPower/invisibility" => Some(crate::abilities::INVISIBILITY_ID),
        "core:itemPower/invulnerability" => Some(crate::abilities::WEAPON_IMMUNITY_ID),
        "core:itemPower/lightning" => Some(crate::abilities::ARMOUR_PIERCING_ID),
        "core:itemPower/magic-immunity" => Some(crate::abilities::MAGIC_IMMUNITY_ID),
        "core:itemPower/meld" => Some(crate::abilities::MERGING_ID),
        "core:itemPower/pathfinding" => Some("core:ability/pathfinding"),
        "core:itemPower/mirage" => Some(crate::abilities::ILLUSION_ID),
        "core:itemPower/regeneration" => Some(crate::abilities::REGENERATION_ID),
        "core:itemPower/stoning" => Some(crate::abilities::STONING_GAZE_ID),
        "core:itemPower/true-sight" => Some(crate::abilities::TRUE_SIGHT_ID),
        "core:itemPower/vampiric" => Some(crate::abilities::LIFE_STEAL_ID),
        "core:itemPower/wraithform" => Some(crate::abilities::NON_CORPOREAL_ID),
        _ => None,
    }
}

/// The `core:ability/*` IDs granted to `unit` by its equipped items (`Item::holder == Some(unit)`).
pub fn held_item_abilities(s: &GameState, unit: UnitId) -> Vec<&'static str> {
    let mut out = Vec::new();
    for (_, item) in s.items.iter().filter(|(_, it)| it.holder == Some(unit)) {
        for power in &item.powers {
            if let Some(ability) = item_power_ability(power) {
                if !out.contains(&ability) {
                    out.push(ability);
                }
            }
        }
    }
    out
}

/// An item type as the rules need it: its slot kind and base cost (`itemType`).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ItemTypeDef {
    pub slot: String,
    pub base_cost: u32,
}

/// An item power as the rules need it (`itemPower`). `key` is the content ID its effects are
/// keyed by; `stats` are the bonuses the holder gets.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ItemPowerDef {
    pub key: ContentId,
    pub cost: u32,
    pub realm: Option<String>,
    pub min_books: u32,
    pub stats: Vec<(StatId, i64)>,
}

/// The item records in use, by record ID.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct ItemCatalogue {
    types: BTreeMap<String, ItemTypeDef>,
    powers: BTreeMap<String, ItemPowerDef>,
}

impl ItemCatalogue {
    pub fn new() -> ItemCatalogue {
        ItemCatalogue::default()
    }

    pub fn insert_type(&mut self, id: &str, def: ItemTypeDef) {
        self.types.insert(id.into(), def);
    }

    pub fn insert_power(&mut self, id: &str, def: ItemPowerDef) {
        self.powers.insert(id.into(), def);
    }

    pub fn item_type(&self, id: &str) -> Option<&ItemTypeDef> {
        self.types.get(id)
    }

    pub fn power(&self, id: &str) -> Option<&ItemPowerDef> {
        self.powers.get(id)
    }
}

/// The slot kinds of each hero type, by hero unit type ID (the hero's record). A hero with no
/// entry has no slots. Each listed kind is one slot.
pub type HeroSlots = BTreeMap<String, Vec<String>>;

/// The slot kinds a hero of type `hero` has, in the order listed. Empty for an unknown type.
pub fn hero_slots(table: &HeroSlots, hero: &str) -> Vec<String> {
    table.get(hero).cloned().unwrap_or_default()
}

/// Why an item cannot be equipped. Nothing is written when one applies.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum EquipError {
    /// No item row has this ID.
    NoItem(ItemId),
    /// The item's record is not in the catalogue.
    UnknownType(String),
    /// No unit has this ID.
    NoUnit(UnitId),
    /// The unit is not a hero (no `HERO` marker).
    NotAHero(UnitId),
    /// The item is already held by a hero.
    AlreadyHeld(ItemId),
    /// The hero's slots of this kind are all taken (or it has none).
    NoFreeSlot(String),
}

/// The hero unit's type ID, or `None` for a unit with no type.
fn hero_type(s: &GameState, hero: UnitId) -> Option<String> {
    match s.units.get(&hero)?.c.get(UNIT_TYPE) {
        Some(mysteries_std::value::Value::Text(id)) => Some(id.clone()),
        _ => None,
    }
}

/// Equips `item` on `hero`: the hero must be a hero unit with a free slot of the item's kind.
/// Holding is recorded on the item only (`Item::holder`); the slot count is derived from the
/// items that name the hero, so no slot table is stored.
pub fn equip(
    tx: &mut Tx,
    catalogue: &ItemCatalogue,
    slots: &HeroSlots,
    item: ItemId,
    hero: UnitId,
) -> Result<(), EquipError> {
    let s = tx.state();
    let row = s.items.get(&item).ok_or(EquipError::NoItem(item))?;
    let def = catalogue
        .item_type(&row.record)
        .ok_or_else(|| EquipError::UnknownType(row.record.clone()))?;
    if row.holder.is_some() {
        return Err(EquipError::AlreadyHeld(item));
    }
    let unit = s.units.get(&hero).ok_or(EquipError::NoUnit(hero))?;
    if !unit.c.contains_key(HERO) {
        return Err(EquipError::NotAHero(hero));
    }
    let kinds = hero_type(s, hero)
        .map(|t| hero_slots(slots, &t))
        .unwrap_or_default();
    let of_kind = kinds.iter().filter(|k| **k == def.slot).count();
    let taken = s
        .items
        .iter()
        .filter(|(_, it)| it.holder == Some(hero))
        .filter(|(_, it)| {
            catalogue
                .item_type(&it.record)
                .is_some_and(|t| t.slot == def.slot)
        })
        .count();
    if taken >= of_kind {
        return Err(EquipError::NoFreeSlot(def.slot.clone()));
    }
    let slot = def.slot.clone();
    tx.update::<Item, _>(&item, |it| it.holder = Some(hero))
        .ok_or(EquipError::NoFreeSlot(slot))?;
    Ok(())
}

/// The effect index of every equipped item in `s`: each power's stat bonuses are `Add` modifiers
/// on the holder itself (`Scope::Self_`), keyed by the power's content ID. Items with no holder,
/// or a holder that is gone, give nothing. Slots are `item ID * ITEM_SLOTS + n`.
pub fn item_effects(s: &GameState, catalogue: &ItemCatalogue) -> EffectIndex {
    let mut out = EffectIndex::new();
    for (id, item) in s.items.iter() {
        let Some(holder) = item_holder(s, item) else {
            continue;
        };
        let base = id.0 * ITEM_SLOTS;
        let mut n = 0u32;
        for power in &item.powers {
            let Some(def) = catalogue.power(power) else {
                continue;
            };
            for (stat, bonus) in &def.stats {
                let effect = modifier(def.key, *stat, Scope::Self_, Op::Add, Fx::from_int(*bonus));
                if n >= ITEM_SLOTS {
                    panic!(
                        "item {} has more than {ITEM_SLOTS} effects: a content bug",
                        id.0
                    );
                }
                out.insert(holder, base + n, SourceRank(0), effect)
                    .expect("item slots are unique per item");
                n += 1;
            }
        }
    }
    out
}

/// The holder an item's effects attach to: its hero unit, owned by the unit's owner.
fn item_holder(s: &GameState, item: &Item) -> Option<Holder> {
    let id = item.holder?;
    let owner: WizardId = s.units.get(&id)?.owner.unwrap_or(WizardId(0));
    Some(Holder::Unit { id, owner })
}
