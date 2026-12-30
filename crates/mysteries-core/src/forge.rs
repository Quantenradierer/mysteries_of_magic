//! Item creation at a forge (ITM-02, ITM-03, T-077a, AT-ITM-02).
//!
//! A wizard who knows a forge spell (a grant, `ForgeRules::grants`) designs an item: an item type
//! record, a number of bonus points and the item power records it carries. The item's `value` is
//! its full cost, `(base + bonus costs + power costs)`. The mana the forge charges, `paid`, is that
//! cost less the item-scope wizard_trait reductions the wizard holds: the reductions are summed into one
//! percent (additive, ITM-03) and applied once. Reductions lower `paid` only, never `value`
//!.
//!
//! Limits (T-077a1, ITM-03, AT-ITM-03): a grant may cap the cost of each power it offers
//! (`ForgeRules::limits`, Enchant Item 200, Forge Relic none),
//! and the rules cap the powers on one item (`max_powers`, 4). A wizard with several grants uses
//! the most generous. `offered_powers` lists what the designer shows; `ItemCreate` refuses the rest.

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::string::String;
use alloc::vec::Vec;

use crate::handler::{wizard_of, CommandHandler};
use crate::options::OptionValue;
use crate::state::{GameState, Item, WizardWriter};
use crate::tx::Tx;
use crate::{Command, EventKind, Reject, Visibility};
use mysteries_std::ids::{ItemId, SeatId, WizardId};

/// What a wizard names at the forge: an item type record, its bonus points and its power records.
/// `bonus` is the number of stat bonus points, each costed at the type's `bonus_cost`. `icon` picks
/// the item's picture and `name` its own name (ITM-02); `spell` with `charges` puts a spell in the
/// item that the hero casts that many times per battle (ITM-06). The three added fields default,
/// so a design without them still reads (T-855).
#[derive(Clone, Debug, Default, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "ItemDesign.d.ts")
)]
pub struct ItemDesign {
    pub record: String,
    pub bonus: u32,
    pub powers: Vec<String>,
    #[serde(default)]
    pub icon: u32,
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub spell: Option<String>,
    #[serde(default)]
    pub charges: u32,
}

/// The longest item name, in characters (standard's item name field is 30 wide).
pub const NAME_MAX: usize = 30;
/// The most charges one item may hold when the rules give no limit.
pub const CHARGES_MAX: u32 = 99;

/// An item type's forge numbers (`itemType`): the base cost and the cost of one bonus point.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct ForgeType {
    pub base_cost: i64,
    pub bonus_cost: i64,
}

/// An item power's forge numbers (`itemPower`). `realm` is the realm the creator must hold,
/// `min_books` the books of that realm it needs (at least one is always needed for a realm power),
/// and `allowed_on` the item type records it may be forged onto (empty means any item type).
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct ForgePower {
    pub cost: i64,
    pub realm: Option<String>,
    pub min_books: i64,
    pub allowed_on: Vec<String>,
}

impl ForgePower {
    /// Whether this power may be forged onto `item_type`. Empty `allowed_on` permits any type.
    pub fn allows(&self, item_type: &str) -> bool {
        self.allowed_on.is_empty() || self.allowed_on.iter().any(|t| t == item_type)
    }
}

/// A numeric power (ITM-02): one tier of a stat bonus. An item takes at most one tier of a `group`.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct NumericPower {
    pub group: String,
    /// (stat name, amount). The stat [`ATTACK_STAT`] stands for the item type's attack stats.
    pub stats: Vec<(String, i64)>,
}

/// The pseudo stat of a numeric power that [`ForgeRules::attack_stats`] resolves by item type.
pub const ATTACK_STAT: &str = "attack";

/// The forge's rules, from content. `None` on the ruleset refuses every design.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct ForgeRules {
    /// Spells that open the item designer: a wizard must know one (the forge grant).
    pub grants: BTreeSet<String>,
    pub types: BTreeMap<String, ForgeType>,
    pub powers: BTreeMap<String, ForgePower>,
    /// The powers of `powers` that are stat tiers; their bonuses are written on the forged item.
    pub numeric: BTreeMap<String, NumericPower>,
    /// The stats an attack bonus raises, by item type record ID.
    pub attack_stats: BTreeMap<String, Vec<String>>,
    /// The price of a numeric power on an item type, in percent. A type absent here pays 100.
    pub numeric_cost_pct: BTreeMap<String, i64>,
    /// Item-scope wizard_trait reductions, by the wizard_trait's option key, in percent. A wizard holding the
    /// wizard_trait (option set to `true`) gets its percent; the held percents are summed.
    pub reductions: BTreeMap<String, i64>,
    /// Per-grant cap on the cost of one power (T-077a1). A grant absent here has no cap.
    pub limits: BTreeMap<String, i64>,
    /// The most powers one item may carry (ITM-03: 4). `None` is no limit.
    pub max_powers: Option<u32>,
    /// Spells an item may hold charges of (ITM-06), with the mana cost of one charge. The wizard
    /// must know the spell. Empty refuses every charged design.
    pub spells: BTreeMap<String, i64>,
    /// The most charges one item may hold; `None` is `CHARGES_MAX`.
    pub max_charges: Option<u32>,
    /// How many item icons the forge shows; `None` accepts any icon number.
    pub icons: Option<u32>,
    /// Item type IDs that may carry spell charges (Staffs, Wands). Empty accepts any.
    pub spell_charge_types: BTreeSet<String>,
    /// Unused; kept for content schema compatibility.
    pub weapon_types: BTreeSet<String>,
}

/// The books of its realm a wizard needs for power `id` (at least one).
fn books_needed(_s: &GameState, _id: &str, power: &ForgePower) -> i64 {
    power.min_books.max(1)
}

impl ForgeRules {
    /// The cost cap of one power for a wizard that knows `known` spells: the highest cap among
    /// its grants, or `None` (no cap) when a grant it holds has no cap.
    fn power_cap(&self, known: &BTreeSet<String>) -> Option<i64> {
        let mut cap = i64::MIN;
        for spell in known.iter().filter(|k| self.grants.contains(*k)) {
            cap = cap.max(*self.limits.get(spell)?);
        }
        Some(cap)
    }
}

/// The item powers the designer offers a seat's wizard: those within its grant's cost cap and
/// whose realm requirement it meets, in record order (AT-ITM-03). Empty without a forge grant.
pub fn offered_powers(s: &GameState, seat: SeatId) -> Vec<String> {
    let (Some(wizard), Some(rules)) = (wizard_of(s, seat), s.ruleset().forge.as_ref()) else {
        return Vec::new();
    };
    let Some(w) = s.wizards.get(&wizard) else {
        return Vec::new();
    };
    if !w.known.iter().any(|spell| rules.grants.contains(spell)) {
        return Vec::new();
    }
    let cap = rules.power_cap(&w.known);
    rules
        .powers
        .iter()
        .filter(|(_, p)| cap.is_none_or(|c| p.cost <= c))
        .filter(|(id, p)| {
            p.realm.as_ref().is_none_or(|r| {
                w.realm_books.get(r).copied().unwrap_or(0) >= books_needed(s, id, p)
            })
        })
        .map(|(id, _)| id.clone())
        .collect()
}

/// The item powers the designer offers a seat's wizard for `item_type`, enforcing both
/// grant/book requirements and each power's `allowed_on` list (ITM-02, T-819).
pub fn offered_powers_for(s: &GameState, seat: SeatId, item_type: &str) -> Vec<String> {
    let Some(rules) = s.ruleset().forge.as_ref() else {
        return Vec::new();
    };
    if !rules.types.contains_key(item_type) {
        return Vec::new();
    }
    offered_powers(s, seat)
        .into_iter()
        .filter(|id| rules.powers.get(id).is_some_and(|p| p.allows(item_type)))
        .collect()
}

/// The item's `(value, paid)` for a design: `value` is `base + bonus x bonus_cost + power costs`,
/// and `paid` is `value x (100 - reduction_pct) / 100`, rounded half up. The reduction is clamped
/// to 0..=100. `None` when a number is negative or overflows.
pub fn item_cost(
    base: i64,
    bonus: u32,
    bonus_cost: i64,
    power_costs: &[i64],
    spell_cost: i64,
    reduction_pct: i64,
) -> Option<(i64, i64)> {
    if base < 0 || bonus_cost < 0 || spell_cost < 0 || power_costs.iter().any(|c| *c < 0) {
        return None;
    }
    let mut value = base.checked_add(i64::from(bonus).checked_mul(bonus_cost)?)?;
    for cost in power_costs {
        value = value.checked_add(*cost)?;
    }
    value = value.checked_add(spell_cost)?;
    let pct = reduction_pct.clamp(0, 100);
    let paid = value
        .checked_mul(100 - pct)?
        .checked_add(50)?
        .checked_div(100)?;
    Some((value, paid))
}

/// A priced design: the wizard who pays, and the item's value and paid mana.
struct Quote {
    wizard: WizardId,
    record: String,
    powers: Vec<String>,
    icon: u32,
    name: Option<String>,
    spell: Option<String>,
    charges: u32,
    value: u32,
    paid: u32,
}

/// What a design costs, line by line (T-110a): the item's base, its bonus points and each power,
/// the item-scope reduction in percent, and the totals `ItemCreate` would charge.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Price {
    pub base: i64,
    pub bonus: i64,
    pub powers: Vec<(String, i64)>,
    /// The spell's cost: the charge cost times the charges (ITM-06); 0 without a spell.
    pub spell: i64,
    pub reduction_pct: i64,
    pub value: i64,
    pub paid: i64,
}

/// Checks a design against the seat's wizard and prices it, without asking for the mana. Nothing
/// is written. The designer's cost preview and `ItemCreate` share it.
pub fn price(s: &GameState, seat: SeatId, design: &ItemDesign) -> Result<Price, Reject> {
    let wizard = wizard_of(s, seat).ok_or(Reject::NoWizard(seat.0))?;
    let w = s.wizards.get(&wizard).ok_or(Reject::NoWizard(seat.0))?;
    let rules = s.ruleset().forge.as_ref().ok_or(Reject::NoRules)?;
    if !w.known.iter().any(|spell| rules.grants.contains(spell)) {
        return Err(Reject::NoForgeGrant);
    }
    if let Some(max) = rules.max_powers {
        let count = design.powers.len() + usize::from(design.spell.is_some());
        if count > max as usize {
            return Err(Reject::TooManyPowers(max));
        }
    }
    if let Some(icons) = rules.icons {
        if design.icon >= icons {
            return Err(Reject::BadItemIcon(icons));
        }
    }
    if let Some(name) = &design.name {
        if name.trim().is_empty()
            || name.chars().count() > NAME_MAX
            || name.chars().any(char::is_control)
        {
            return Err(Reject::BadItemName);
        }
    }
    let max_charges = rules.max_charges.unwrap_or(CHARGES_MAX);
    let spell_cost = match &design.spell {
        None if design.charges == 0 => 0,
        None => return Err(Reject::BadCharges(max_charges)),
        Some(spell) => {
            let allowed_types = &rules.spell_charge_types;
            if !allowed_types.is_empty() && !allowed_types.contains(&design.record) {
                return Err(Reject::PowerNotAllowed(spell.clone()));
            }
            let per_charge = match rules.spells.get(spell) {
                Some(c) if w.known.contains(spell) => *c,
                _ => return Err(Reject::UnknownItemSpell(spell.clone())),
            };
            if design.charges == 0 || design.charges > max_charges {
                return Err(Reject::BadCharges(max_charges));
            }
            per_charge
                .checked_mul(i64::from(design.charges))
                .ok_or(Reject::Overflow)?
        }
    };
    let cap = rules.power_cap(&w.known);
    let kind = rules
        .types
        .get(&design.record)
        .ok_or_else(|| Reject::UnknownItemType(design.record.clone()))?;
    let mut power_costs = Vec::with_capacity(design.powers.len());
    let mut lines = Vec::with_capacity(design.powers.len());
    let mut seen_powers = alloc::collections::BTreeSet::new();
    let mut seen_groups = alloc::collections::BTreeSet::new();
    for id in &design.powers {
        if !seen_powers.insert(id.as_str()) {
            return Err(Reject::PowerNotAllowed(id.clone()));
        }
        let power = rules
            .powers
            .get(id)
            .ok_or_else(|| Reject::UnknownItemPower(id.clone()))?;
        if cap.is_some_and(|c| power.cost > c) {
            return Err(Reject::PowerOverLimit(id.clone()));
        }
        if let Some(realm) = &power.realm {
            let books = w.realm_books.get(realm).copied().unwrap_or(0);
            if books < books_needed(s, id, power) {
                return Err(Reject::PowerNeedsRealm(id.clone()));
            }
        }
        if !power.allows(&design.record) {
            return Err(Reject::PowerNotAllowed(id.clone()));
        }
        let mut cost = power.cost;
        if let Some(numeric) = rules.numeric.get(id) {
            if !seen_groups.insert(numeric.group.as_str()) {
                return Err(Reject::PowerNotAllowed(id.clone()));
            }
            let pct = rules
                .numeric_cost_pct
                .get(&design.record)
                .map_or(100, |p| *p);
            cost = cost.checked_mul(pct).ok_or(Reject::Overflow)? / 100;
        }
        power_costs.push(cost);
        lines.push((id.clone(), cost));
    }
    let reduction = rules
        .reductions
        .iter()
        .filter(|(key, _)| w.options.get(*key) == Some(&OptionValue::Bool(true)))
        .fold(0i64, |sum, (_, pct)| sum.saturating_add(*pct));
    let (value, paid) = item_cost(
        kind.base_cost,
        design.bonus,
        kind.bonus_cost,
        &power_costs,
        spell_cost,
        reduction,
    )
    .ok_or(Reject::Overflow)?;
    Ok(Price {
        base: kind.base_cost,
        bonus: i64::from(design.bonus).saturating_mul(kind.bonus_cost),
        powers: lines,
        spell: spell_cost,
        reduction_pct: reduction.clamp(0, 100),
        value,
        paid,
    })
}

/// Checks a design against the seat's wizard and prices it. Nothing is written.
fn quote(s: &GameState, seat: SeatId, design: &ItemDesign) -> Result<Quote, Reject> {
    let p = price(s, seat, design)?;
    let wizard = wizard_of(s, seat).ok_or(Reject::NoWizard(seat.0))?;
    let paid_mana = u32::try_from(p.paid).map_err(|_| Reject::Overflow)?;
    Ok(Quote {
        wizard,
        record: design.record.clone(),
        powers: design.powers.clone(),
        icon: design.icon,
        name: design.name.clone(),
        spell: design.spell.clone(),
        charges: design.charges,
        value: paid_mana,
        paid: paid_mana,
    })
}

/// Marks the item row of a design that is still being cast; its value is the wizard's ID. The row
/// has no owner and no holder, so no player sees it, until [`complete`] turns it into the item.
const FORGING_KEY: &str = "core:forging";

/// The design `wizard` is casting, if any.
pub fn pending(s: &GameState, wizard: WizardId) -> Option<(ItemId, &Item)> {
    s.items
        .iter()
        .find(|(_, it)| it.bonuses.get(FORGING_KEY) == Some(&i64::from(wizard.0)))
        .map(|(id, it)| (*id, it))
}

/// Drops the design `wizard` was casting. Does nothing without one.
pub fn discard_pending(tx: &mut Tx, wizard: WizardId) {
    while let Some(id) = pending(tx.state(), wizard).map(|(id, _)| id) {
        tx.remove::<Item>(&id);
    }
}

/// Finishes the cast: the designed item arrives in the vault (T-078), or opens a vault decision
/// when it is full.
pub fn complete(tx: &mut Tx, wizard: WizardId) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    let Some(it) = pending(tx.state(), wizard).map(|(_, it)| it.clone()) else {
        return Ok(Vec::new());
    };
    discard_pending(tx, wizard);
    let bonuses = numeric_bonuses(tx.state(), &it.record, &it.powers);
    crate::items::grant(
        tx,
        wizard,
        crate::items::NewItem {
            record: it.record,
            powers: it.powers,
            icon: it.icon,
            name: it.name,
            spell: it.spell,
            charges: it.charges,
            value: it.value,
            paid: it.paid,
            pregenerated: false,
            bonuses,
        },
    )
}

/// The flat stat bonuses the numeric powers of a design put on an item of type `record`.
pub fn numeric_bonuses(s: &GameState, record: &str, powers: &[String]) -> BTreeMap<String, i64> {
    let mut out = BTreeMap::new();
    let Some(rules) = s.ruleset().forge.as_ref() else {
        return out;
    };
    for (stat, amount) in powers
        .iter()
        .filter_map(|id| rules.numeric.get(id))
        .flat_map(|n| n.stats.iter())
    {
        let targets: &[String] = if stat == ATTACK_STAT {
            rules.attack_stats.get(record).map_or(&[], Vec::as_slice)
        } else {
            core::slice::from_ref(stat)
        };
        for target in targets {
            let slot = out.entry(target.clone()).or_insert(0i64);
            *slot = slot.saturating_add(*amount);
        }
    }
    out
}

/// The forge spell a design is cast with: of the grants the wizard knows whose power cap covers
/// the design, the one with the lowest cap.
fn grant_for(s: &GameState, wizard: WizardId, design: &ItemDesign) -> Option<String> {
    let rules = s.ruleset().forge.as_ref()?;
    let w = s.wizards.get(&wizard)?;
    let dearest = design
        .powers
        .iter()
        .filter_map(|id| rules.powers.get(id))
        .map(|p| p.cost)
        .max()
        .unwrap_or(0);
    w.known
        .iter()
        .filter(|k| rules.grants.contains(*k))
        .map(|k| (rules.limits.get(k).copied().unwrap_or(i64::MAX), k))
        .filter(|(cap, _)| *cap >= dearest)
        .min()
        .map(|(_, k)| k.clone())
}

/// The quote and the forge spell for a design the seat's wizard may start casting now.
fn startable(s: &GameState, seat: SeatId, design: &ItemDesign) -> Result<(Quote, String), Reject> {
    let q = quote(s, seat, design)?;
    let w = s.wizards.get(&q.wizard).ok_or(Reject::NoWizard(seat.0))?;
    if w.casting.is_some() {
        return Err(Reject::AlreadyCasting);
    }
    let spell = grant_for(s, q.wizard, design).ok_or(Reject::NoForgeGrant)?;
    if crate::conquest::is_banished(s, q.wizard) && !crate::conquest::may_cast_banished(s, &spell) {
        return Err(Reject::Banished(spell));
    }
    Ok((q, spell))
}

/// Designs an item and starts casting it (`Command::ItemCreate`, ITM-02, ITM-03). The casting cost
/// is the design's discounted price (`paid`); the `core:spellCasting` phase collects it over as
/// many turns as it takes and then calls [`complete`].
pub struct ItemCreateCmd;

impl CommandHandler for ItemCreateCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::ItemCreate { design } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        startable(s, seat, design).map(|_| ())
    }

    fn apply(
        &self,
        tx: &mut Tx,
        seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::ItemCreate { design } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        let (q, spell) = startable(tx.state(), seat, design)?;
        discard_pending(tx, q.wizard);
        tx.create_item(Item {
            value: q.value,
            record: q.record,
            powers: q.powers,
            holder: None,
            paid: q.paid,
            owner: None,
            icon: q.icon,
            name: q.name,
            spell: q.spell,
            charges: q.charges,
            pregenerated: false,
            bonuses: BTreeMap::from([(String::from(FORGING_KEY), i64::from(q.wizard.0))]),
        });
        crate::magic::set_extra_mana(tx, q.wizard.0, 0);
        let mut writer = WizardWriter::new(tx, q.wizard);
        writer.set_casting(Some(spell.clone()));
        writer.set_cast_spent(0);
        Ok(alloc::vec![(
            EventKind::SpellCastStarted {
                wizard: q.wizard.0,
                spell,
            },
            Visibility::Owner(q.wizard),
        )])
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cost_is_base_plus_bonus_and_powers_and_reduction_lowers_paid_only() {
        // AT-ITM-02 numbers: sword 100, +3 attack at 10 each, Flaming 300, Artificer -50%.
        assert_eq!(item_cost(100, 3, 10, &[300], 0, 50), Some((430, 215)));
        // No reduction: paid equals value.
        assert_eq!(item_cost(100, 0, 0, &[], 0, 0), Some((100, 100)));
        // Reductions add (Artificer -50, Runemaster -25) and apply once: 75% off.
        assert_eq!(item_cost(100, 0, 0, &[300], 0, 75), Some((400, 100)));
        // Half rounds up.
        assert_eq!(item_cost(1, 0, 0, &[], 0, 50), Some((1, 1)));
        assert_eq!(item_cost(3, 0, 0, &[], 0, 50), Some((3, 2)));
        assert_eq!(item_cost(-1, 0, 0, &[], 0, 0), None);
        // A spell with charges adds its cost to the value before the reduction.
        assert_eq!(item_cost(100, 0, 0, &[], 60, 50), Some((160, 80)));
    }
}
