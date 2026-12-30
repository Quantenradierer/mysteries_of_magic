//! The item vault, equipping and the anvil (ITM-05, T-078), and item arrival (ITM-04, HER-06).
//!
//! An item row belongs to a wizard (`Item::owner`). A loose item with no holder is in that
//! wizard's vault, which holds `ItemRules::vault_cap` items (4). An item held by a hero unit
//! fills one of the hero's slots; the slot kinds come from `ItemRules::hero_slots` and an item
//! type's kind from `ItemRules::slot_of`. Every item that comes into a wizard's hands (a forge,
//! a site reward, a fallen enemy hero) arrives through [`grant`]: with room in the vault it goes
//! there, otherwise it opens the `core:decision/item-vault` decision and the new item is made
//! only when the answer says where it goes: `discard`, `equip:<hero unit>` (a hero with a free
//! slot of its kind) or `drop:<vault item>` (that item is destroyed to make room).
//!
//! The anvil (`Command::ItemBreak`) destroys an item and pays `anvil_pct` percent of its stored
//! `value` as mana (rounded down). Sending an item to a hero away from the wizard's fortress
//! costs `send_mana` (ITM-05).

use alloc::collections::BTreeMap;
use alloc::string::String;
use alloc::vec::Vec;

use mysteries_std::ids::{DecisionId, ItemId, SeatId, UnitId, WizardId};
use mysteries_std::value::Value;

use crate::decision;
use crate::handler::{wizard_of, CommandHandler};
use crate::state::{Components, GameState, Item, Unit, WizardWriter};
use crate::tx::Tx;
use crate::{Command, EventKind, Reject, Visibility};

/// The decision kind of an arrival at a full vault.
pub const VAULT_KIND: &str = "core:decision/item-vault";
/// The decision answer that drops the arriving item.
pub const DISCARD: &str = "discard";

const WIZARD_KEY: &str = "core:item/wizard";
/// The arriving item's record, in the vault decision.
pub const RECORD_KEY: &str = "core:item/record";
/// The arriving item's powers, in the vault decision.
pub const POWERS_KEY: &str = "core:item/powers";
const VALUE_KEY: &str = "core:item/value";
const PAID_KEY: &str = "core:item/paid";
pub const ICON_KEY: &str = "core:item/icon";
pub const NAME_KEY: &str = "core:item/name";
pub const SPELL_KEY: &str = "core:item/spell";
pub const CHARGES_KEY: &str = "core:item/charges";
pub const PREGENERATED_KEY: &str = "core:item/pregenerated";
pub const BONUSES_KEY: &str = "core:item/bonuses";

/// A premade item that site rewards draw from (standard prefab list). `books` are the
/// books of a realm the wizard must hold for the item to be offered to it.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct PrefabItem {
    pub record: String,
    pub powers: Vec<String>,
    pub value: u32,
    pub books: BTreeMap<String, i64>,
    pub spell: Option<String>,
    pub charges: u32,
    pub name: Option<String>,
    pub bonuses: BTreeMap<String, i64>,
}

/// Vault, equip and anvil numbers, from content. `None` on the ruleset refuses every item command
/// and gives the vault no limit.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct ItemRules {
    /// Spare items a vault holds (ITM-05: 4).
    pub vault_cap: u32,
    /// Percent of an item's `value` the anvil pays as mana (ITM-05: 50).
    pub anvil_pct: u32,
    /// Mana to send an item to a hero away from the fortress (ITM-05: 20).
    pub send_mana: i64,
    /// The slot kind of each item type record.
    pub slot_of: BTreeMap<String, String>,
    /// The slot kinds of each hero unit type, one entry a slot. A unit type not listed is no hero.
    pub hero_slots: BTreeMap<String, Vec<String>>,
    /// The premade items site rewards draw from, in record order.
    pub prefabs: Vec<PrefabItem>,
}

/// An item that is about to come into a wizard's hands.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct NewItem {
    pub record: String,
    pub powers: Vec<String>,
    pub value: u32,
    pub paid: u32,
    /// The forge's icon, name and spell charges (T-855); empty for site and shop items.
    pub icon: u32,
    pub name: Option<String>,
    pub spell: Option<String>,
    pub charges: u32,
    pub pregenerated: bool,
    pub bonuses: BTreeMap<String, i64>,
}

/// Sums the flat bonus for `stat` across all items currently held by `unit`.
pub fn item_bonus_sum(s: &GameState, unit: UnitId, stat: &str) -> i64 {
    s.items
        .iter()
        .map(|(_, it)| it)
        .filter(|it| it.holder == Some(unit))
        .filter_map(|it| it.bonuses.get(stat))
        .copied()
        .sum()
}

/// Whether `unit` currently holds any equipped item carrying `power`.
pub fn unit_holds_power(s: &GameState, unit: UnitId, power: &str) -> bool {
    s.items
        .iter()
        .any(|(_, it)| it.holder == Some(unit) && it.powers.iter().any(|p| p == power))
}

fn rules_of(s: &GameState) -> Option<&ItemRules> {
    s.ruleset().items.as_ref()
}

/// The items in `wizard`'s vault, in ID order.
pub fn vault_of(s: &GameState, wizard: WizardId) -> Vec<ItemId> {
    s.items
        .iter()
        .filter(|(_, it)| it.owner == Some(wizard) && it.holder.is_none())
        .map(|(id, _)| *id)
        .collect()
}

/// The hero's unit type record, or `None` for a unit with no type.
fn unit_type(s: &GameState, unit: &Unit) -> Option<String> {
    match unit.c.get(&s.ruleset().unit_type_key)? {
        Value::Text(t) => Some(t.clone()),
        _ => None,
    }
}

/// The slot kinds of `hero`, or `None` when the unit is not a hero.
fn slots_of(s: &GameState, rules: &ItemRules, hero: UnitId) -> Option<Vec<String>> {
    let unit = s.units.get(&hero)?;
    rules.hero_slots.get(&unit_type(s, unit)?).cloned()
}

fn kind_of<'a>(rules: &'a ItemRules, record: &str) -> Option<&'a String> {
    rules.slot_of.get(record)
}

/// Whether `hero` has a free slot of `kind`, not counting the items in `ignore` as held.
fn slot_free(
    s: &GameState,
    rules: &ItemRules,
    hero: UnitId,
    kind: &str,
    ignore: &[ItemId],
) -> bool {
    let Some(slots) = slots_of(s, rules, hero) else {
        return false;
    };
    let total = slots.iter().filter(|k| *k == kind).count();
    let taken = s
        .items
        .iter()
        .filter(|(id, it)| it.holder == Some(hero) && !ignore.contains(id))
        .filter(|(_, it)| kind_of(rules, &it.record).is_some_and(|k| k == kind))
        .count();
    taken < total
}

/// Whether `hero` is away from `wizard`'s fortress: not on a city of the wizard that holds the
/// fortress component (ITM-05).
fn away_from_fortress(s: &GameState, wizard: WizardId, hero: UnitId) -> bool {
    let Some(unit) = s.units.get(&hero) else {
        return true;
    };
    let Some(key) = s.ruleset().conquest.as_ref().map(|c| &c.fortress_key) else {
        return true;
    };
    if key.is_empty() {
        return true;
    }
    !s.cities.iter().any(|(id, city)| {
        city.x == unit.x
            && city.y == unit.y
            && crate::cities::is_fortress(city, key)
            && crate::cities::owner_of(s, id.0) == Some(wizard)
            && crate::cities::plane_of(s, city) == crate::units::tile_of(unit).plane
    })
}

/// Brings `item` into `wizard`'s hands: into the vault if it has room (or no limit), else opens
/// the vault decision for the wizard's seat. Returns the events the arrival raises. Refused when
/// the wizard is unknown or the decision cannot open.
pub fn grant(
    tx: &mut Tx,
    wizard: WizardId,
    item: NewItem,
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    let s = tx.state();
    let seat = s
        .wizards
        .get(&wizard)
        .ok_or(Reject::UnknownWizard(wizard.0))?
        .seat;
    let full = rules_of(s).is_some_and(|r| vault_of(s, wizard).len() >= r.vault_cap as usize);
    if !full {
        let id = create(tx, wizard, &item, None);
        return Ok(alloc::vec![(
            EventKind::ItemCreated {
                item: id.0,
                wizard: wizard.0,
            },
            Visibility::Owner(wizard),
        )]);
    }
    let mut options = alloc::vec![String::from(DISCARD)];
    if let Some(rules) = rules_of(s) {
        if let Some(kind) = kind_of(rules, &item.record) {
            for (id, unit) in s.units.iter() {
                if unit.owner == Some(wizard) && slot_free(s, rules, *id, kind, &[]) {
                    options.push(alloc::format!("equip:{}", id.0));
                }
            }
        }
        for id in vault_of(s, wizard) {
            options.push(alloc::format!("drop:{}", id.0));
        }
    }
    decision::check_opening(s, seat, VAULT_KIND, &options, DISCARD)?;
    let mut c = Components::new();
    c.insert(WIZARD_KEY.into(), Value::Int(i64::from(wizard.0)));
    c.insert(RECORD_KEY.into(), Value::Text(item.record));
    c.insert(
        POWERS_KEY.into(),
        Value::List(item.powers.into_iter().map(Value::Text).collect()),
    );
    c.insert(VALUE_KEY.into(), Value::Int(i64::from(item.value)));
    c.insert(PAID_KEY.into(), Value::Int(i64::from(item.paid)));
    c.insert(ICON_KEY.into(), Value::Int(i64::from(item.icon)));
    c.insert(CHARGES_KEY.into(), Value::Int(i64::from(item.charges)));
    if let Some(name) = item.name {
        c.insert(NAME_KEY.into(), Value::Text(name));
    }
    if let Some(spell) = item.spell {
        c.insert(SPELL_KEY.into(), Value::Text(spell));
    }
    if item.pregenerated {
        c.insert(PREGENERATED_KEY.into(), Value::Bool(true));
    }
    if !item.bonuses.is_empty() {
        c.insert(
            BONUSES_KEY.into(),
            Value::List(
                item.bonuses
                    .into_iter()
                    .map(|(k, v)| Value::Text(alloc::format!("{k}={v}")))
                    .collect(),
            ),
        );
    }
    let deadline = tx.state().meta().turn;
    let (_, event) = decision::open(
        tx,
        seat,
        VAULT_KIND,
        options,
        String::from(DISCARD),
        deadline,
        c,
    );
    Ok(alloc::vec![event])
}

fn create(tx: &mut Tx, wizard: WizardId, item: &NewItem, holder: Option<UnitId>) -> ItemId {
    tx.create_item(Item {
        value: item.value,
        record: item.record.clone(),
        powers: item.powers.clone(),
        holder,
        paid: item.paid,
        owner: Some(wizard),
        icon: item.icon,
        name: item.name.clone(),
        spell: item.spell.clone(),
        charges: item.charges,
        pregenerated: item.pregenerated,
        bonuses: item.bonuses.clone(),
    })
}

/// Resumes an arrival at a full vault with the chosen answer (`decision::CONTINUATIONS`). A hero
/// or vault item that is no longer valid refuses the answer and the decision stays open.
pub(crate) fn resume(
    tx: &mut Tx,
    decision: DecisionId,
    option: &str,
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    if option == DISCARD {
        return Ok(Vec::new());
    }
    let (wizard, item) = {
        let row = tx
            .state()
            .decisions
            .get(&decision)
            .ok_or(Reject::UnknownDecision(decision.0))?;
        let c = &row.c;
        let int = |k: &str| match c.get(k) {
            Some(Value::Int(n)) => Ok(*n),
            _ => Err(Reject::InvalidOption(option.into())),
        };
        let powers = match c.get(POWERS_KEY) {
            Some(Value::List(l)) => l
                .iter()
                .filter_map(|v| match v {
                    Value::Text(t) => Some(t.clone()),
                    _ => None,
                })
                .collect(),
            _ => Vec::new(),
        };
        let record = match c.get(RECORD_KEY) {
            Some(Value::Text(t)) => t.clone(),
            _ => return Err(Reject::InvalidOption(option.into())),
        };
        let to_u32 = |n: i64| u32::try_from(n).map_err(|_| Reject::Overflow);
        let text = |k: &str| match c.get(k) {
            Some(Value::Text(t)) => Some(t.clone()),
            _ => None,
        };
        let opt_u32 = |k: &str| match c.get(k) {
            Some(Value::Int(n)) => to_u32(*n),
            _ => Ok(0),
        };
        let pregenerated = matches!(c.get(PREGENERATED_KEY), Some(Value::Bool(true)));
        let bonuses = match c.get(BONUSES_KEY) {
            Some(Value::List(l)) => l
                .iter()
                .filter_map(|v| match v {
                    Value::Text(t) => {
                        let (k, val) = t.split_once('=')?;
                        Some((String::from(k), val.parse::<i64>().ok()?))
                    }
                    _ => None,
                })
                .collect(),
            _ => BTreeMap::new(),
        };
        (
            WizardId(to_u32(int(WIZARD_KEY)?)?),
            NewItem {
                record,
                powers,
                value: to_u32(int(VALUE_KEY)?)?,
                paid: to_u32(int(PAID_KEY)?)?,
                icon: opt_u32(ICON_KEY)?,
                name: text(NAME_KEY),
                spell: text(SPELL_KEY),
                charges: opt_u32(CHARGES_KEY)?,
                pregenerated,
                bonuses,
            },
        )
    };
    let bad = || Reject::InvalidOption(option.into());
    if let Some(n) = option.strip_prefix("equip:") {
        let hero = UnitId(n.parse().map_err(|_| bad())?);
        let s = tx.state();
        let rules = rules_of(s).ok_or(Reject::NoRules)?;
        let kind = kind_of(rules, &item.record).ok_or_else(bad)?;
        let mine = s.units.get(&hero).is_some_and(|u| u.owner == Some(wizard));
        if !mine || !slot_free(s, rules, hero, kind, &[]) {
            return Err(bad());
        }
        create(tx, wizard, &item, Some(hero));
    } else if let Some(n) = option.strip_prefix("drop:") {
        let old = ItemId(n.parse().map_err(|_| bad())?);
        if !vault_of(tx.state(), wizard).contains(&old) {
            return Err(bad());
        }
        tx.remove::<Item>(&old);
        create(tx, wizard, &item, None);
    } else {
        return Err(bad());
    }
    Ok(Vec::new())
}

/// The wizard of `seat` and the item `id`, which the wizard must own.
fn owned(s: &GameState, seat: SeatId, id: u32) -> Result<(WizardId, Item), Reject> {
    let wizard = wizard_of(s, seat).ok_or(Reject::NoWizard(seat.0))?;
    let item = s.items.get(&ItemId(id)).ok_or(Reject::UnknownItem(id))?;
    if item.owner != Some(wizard) {
        return Err(Reject::NotYourItem(id));
    }
    Ok((wizard, item.clone()))
}

/// The mana to send an item to `hero`: `send_mana` when the hero is away from the fortress.
fn send_cost(s: &GameState, rules: &ItemRules, wizard: WizardId, hero: UnitId) -> i64 {
    if away_from_fortress(s, wizard, hero) {
        rules.send_mana
    } else {
        0
    }
}

fn check_mana(s: &GameState, wizard: WizardId, price: i64) -> Result<(), Reject> {
    let mana = s.wizards.get(&wizard).map_or(0, |w| w.mana);
    if mana < price {
        return Err(Reject::InsufficientMana { price, mana });
    }
    Ok(())
}

fn pay(tx: &mut Tx, wizard: WizardId, price: i64) {
    if price > 0 {
        let mana = tx.state().wizards.get(&wizard).map_or(0, |w| w.mana);
        WizardWriter::new(tx, wizard).set_mana(mana - price);
    }
}

/// A hero of `wizard` that the command names.
fn hero_of(
    s: &GameState,
    rules: &ItemRules,
    wizard: WizardId,
    hero: u32,
) -> Result<UnitId, Reject> {
    let id = UnitId(hero);
    let unit = s.units.get(&id).ok_or(Reject::UnknownUnit(hero))?;
    if unit.owner != Some(wizard) {
        return Err(Reject::NotYourUnit(hero));
    }
    if slots_of(s, rules, id).is_none() {
        return Err(Reject::NotAHero(hero));
    }
    if crate::battle::engaged(s, id) {
        return Err(Reject::Engaged(hero));
    }
    Ok(id)
}

/// What a swap writes: each item's new holder and the mana it costs.
struct SwapPlan {
    wizard: WizardId,
    a: (ItemId, Option<UnitId>),
    b: (ItemId, Option<UnitId>),
    price: i64,
}

fn plan_equip(s: &GameState, seat: SeatId, item: u32, hero: u32) -> Result<SwapPlan, Reject> {
    let rules = rules_of(s).ok_or(Reject::NoRules)?;
    let (wizard, it) = owned(s, seat, item)?;
    let hero = hero_of(s, rules, wizard, hero)?;
    if it.holder.is_some() {
        return Err(Reject::ItemHeld(item));
    }
    let kind = kind_of(rules, &it.record).ok_or(Reject::NoItemSlot(hero.0))?;
    if !slot_free(s, rules, hero, kind, &[]) {
        return Err(Reject::NoItemSlot(hero.0));
    }
    let price = send_cost(s, rules, wizard, hero);
    check_mana(s, wizard, price)?;
    Ok(SwapPlan {
        wizard,
        a: (ItemId(item), Some(hero)),
        b: (ItemId(item), Some(hero)),
        price,
    })
}

fn plan_swap(s: &GameState, seat: SeatId, item: u32, other: u32) -> Result<SwapPlan, Reject> {
    let rules = rules_of(s).ok_or(Reject::NoRules)?;
    let (wizard, a) = owned(s, seat, item)?;
    let (_, b) = owned(s, seat, other)?;
    if a.holder == b.holder {
        return Err(Reject::NothingToSwap);
    }
    let (ida, idb) = (ItemId(item), ItemId(other));
    // `a` takes b's place and `b` takes a's: each hero must have a slot for the new item.
    let mut price = 0;
    for (new, spot, gone) in [(&a, b.holder, idb), (&b, a.holder, ida)] {
        let Some(hero) = spot else { continue };
        if crate::battle::engaged(s, hero) {
            return Err(Reject::Engaged(hero.0));
        }
        let kind = kind_of(rules, &new.record).ok_or(Reject::NoItemSlot(hero.0))?;
        if !slot_free(s, rules, hero, kind, &[gone]) {
            return Err(Reject::NoItemSlot(hero.0));
        }
        price += send_cost(s, rules, wizard, hero);
    }
    check_mana(s, wizard, price)?;
    Ok(SwapPlan {
        wizard,
        a: (ida, b.holder),
        b: (idb, a.holder),
        price,
    })
}

fn write_plan(tx: &mut Tx, plan: &SwapPlan) {
    pay(tx, plan.wizard, plan.price);
    for (id, holder) in [plan.a, plan.b] {
        tx.update::<Item, _>(&id, |it| it.holder = holder);
    }
}

/// `Command::ItemEquip`: a vault item goes into a free slot of one of the wizard's heroes.
pub struct EquipCmd;

impl CommandHandler for EquipCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::ItemEquip { item, hero } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        plan_equip(s, seat, *item, *hero).map(|_| ())
    }

    fn apply(
        &self,
        tx: &mut Tx,
        seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::ItemEquip { item, hero } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        let plan = plan_equip(tx.state(), seat, *item, *hero)?;
        write_plan(tx, &plan);
        Ok(Vec::new())
    }
}

/// `Command::ItemUnequip`: a held item goes back to the vault, which must have room.
pub struct UnequipCmd;

fn plan_unequip(s: &GameState, seat: SeatId, item: u32) -> Result<WizardId, Reject> {
    let rules = rules_of(s).ok_or(Reject::NoRules)?;
    let (wizard, it) = owned(s, seat, item)?;
    let Some(hero) = it.holder else {
        return Err(Reject::NothingToSwap);
    };
    if crate::battle::engaged(s, hero) {
        return Err(Reject::Engaged(hero.0));
    }
    if vault_of(s, wizard).len() >= rules.vault_cap as usize {
        return Err(Reject::VaultFull);
    }
    Ok(wizard)
}

impl CommandHandler for UnequipCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::ItemUnequip { item } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        plan_unequip(s, seat, *item).map(|_| ())
    }

    fn apply(
        &self,
        tx: &mut Tx,
        seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::ItemUnequip { item } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        plan_unequip(tx.state(), seat, *item)?;
        tx.update::<Item, _>(&ItemId(*item), |it| it.holder = None);
        Ok(Vec::new())
    }
}

/// `Command::ItemSwap`: two items trade places, each in the vault or in a hero's slot.
pub struct SwapCmd;

impl CommandHandler for SwapCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::ItemSwap { item, other } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        plan_swap(s, seat, *item, *other).map(|_| ())
    }

    fn apply(
        &self,
        tx: &mut Tx,
        seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::ItemSwap { item, other } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        let plan = plan_swap(tx.state(), seat, *item, *other)?;
        write_plan(tx, &plan);
        Ok(Vec::new())
    }
}

/// `Command::ItemBreak` (the anvil): destroys an owned item and pays `anvil_pct` percent of its
/// `value` as mana, rounded down (ITM-05).
pub struct BreakCmd;

fn plan_break(s: &GameState, seat: SeatId, item: u32) -> Result<(WizardId, i64), Reject> {
    let rules = rules_of(s).ok_or(Reject::NoRules)?;
    let (wizard, it) = owned(s, seat, item)?;
    if let Some(hero) = it.holder {
        if crate::battle::engaged(s, hero) {
            return Err(Reject::Engaged(hero.0));
        }
    }
    let back = i64::from(it.value) * i64::from(rules.anvil_pct) / 100;
    Ok((wizard, back))
}

impl CommandHandler for BreakCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::ItemBreak { item } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        plan_break(s, seat, *item).map(|_| ())
    }

    fn apply(
        &self,
        tx: &mut Tx,
        seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::ItemBreak { item } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        let (wizard, back) = plan_break(tx.state(), seat, *item)?;
        tx.remove::<Item>(&ItemId(*item));
        let mana = tx.state().wizards.get(&wizard).map_or(0, |w| w.mana);
        WizardWriter::new(tx, wizard).set_mana(mana.saturating_add(back));
        Ok(Vec::new())
    }
}

/// Destroys every item `hero` holds (a hero that dies by an item-destroying effect, HER-06).
pub fn destroy_held(tx: &mut Tx, hero: UnitId) {
    for id in held_by(tx.state(), hero) {
        tx.remove::<Item>(&id);
    }
}

fn into_new_item(it: &Item) -> NewItem {
    NewItem {
        record: it.record.clone(),
        powers: it.powers.clone(),
        value: it.value,
        paid: it.paid,
        icon: it.icon,
        name: it.name.clone(),
        spell: it.spell.clone(),
        charges: it.charges,
        pregenerated: it.pregenerated,
        bonuses: it.bonuses.clone(),
    }
}

/// Unequips every item `hero` holds back to its owner's vault (`holder = None`), or opens the
/// `core:decision/item-vault` overflow decision via [`grant`] when the owner's vault is already at
/// `vault_cap`. Returns any events emitted (such as `DecisionRequired` on overflow).
pub fn unequip_held_with_events(tx: &mut Tx, hero: UnitId) -> Vec<(EventKind, Visibility)> {
    let mut events = Vec::new();
    for id in held_by(tx.state(), hero) {
        let Some(it) = tx.state().items.get(&id).cloned() else {
            continue;
        };
        let Some(owner) = it.owner else {
            tx.remove::<Item>(&id);
            continue;
        };
        let full = rules_of(tx.state())
            .is_some_and(|r| vault_of(tx.state(), owner).len() >= r.vault_cap as usize);
        if !full {
            tx.update::<Item, _>(&id, |row| row.holder = None);
            continue;
        }
        let new = into_new_item(&it);
        tx.remove::<Item>(&id);
        if let Ok(granted) = grant(tx, owner, new) {
            events.extend(granted);
        }
    }
    events
}

/// Unequips every item `hero` holds back to its owner's vault (`holder = None`), routing overflow
/// through [`grant`] when the vault is at `vault_cap`.
pub fn unequip_held(tx: &mut Tx, hero: UnitId) {
    let _ = unequip_held_with_events(tx, hero);
}

/// Hands every item `hero` holds to `winner` (HER-06): each goes through [`grant`], so a full
/// vault asks the winner. The winner takes the items as loose ones, not in slots.
pub fn transfer_held(
    tx: &mut Tx,
    hero: UnitId,
    winner: WizardId,
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    let mut events = Vec::new();
    for id in held_by(tx.state(), hero) {
        let Some(it) = tx.state().items.get(&id) else {
            continue;
        };
        let new = into_new_item(it);
        tx.remove::<Item>(&id);
        events.extend(grant(tx, winner, new)?);
    }
    Ok(events)
}

/// The items `hero` holds, in ID order.
pub fn held_by(s: &GameState, hero: UnitId) -> Vec<ItemId> {
    s.items
        .iter()
        .filter(|(_, it)| it.holder == Some(hero))
        .map(|(id, _)| *id)
        .collect()
}
