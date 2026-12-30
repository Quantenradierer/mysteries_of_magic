//! The offers phase (architecture §7 phase 13; ITM-07, UNT-13, UNT-14, HER-08 to HER-10; T-079).
//!
//! Once a turn, for each wizard in the phase's seat order, the phase rolls a merchant offer
//! (humans only), then a mercenary offer, then a hero offer, each on the `offers` stream keyed by
//! the wizard (standard `core rule`). A wizard with no fortress gets no offer. The chances,
//! caps and doubling come from `ruleConstants` (`core:ruleConstants/offer-chances-per-turn`),
//! never from this file.
//!
//! An offer to a human is a decision (architecture §3): the phase opens it and goes on; `Decide`
//! with `accept` pays and delivers, anything else leaves the gold alone. The phase never waits for
//! the answer. The decision rows carry everything the answer needs, so nothing is added to the
//! state rows and the save format is unchanged. Every number of an offer is fixed when it is made.
//!
//! Merchant (ITM-07): a random prefab item (any of `Ruleset::items.prefabs`) priced at
//! `merchantPriceMult` times its value, and offered only if the wizard holds that full price in
//! gold; a Charismatic wizard then pays `merchantCharismaticPct` percent of it (the core order,
//! standard `core rule`).

use alloc::collections::BTreeMap;
use alloc::string::String;
use alloc::sync::Arc;
use alloc::vec;
use alloc::vec::Vec;

use mysteries_core::options::OptionValue;
use mysteries_core::phase::PhaseEvents;
use mysteries_core::state::{Components, GameState, RuleProfile, Unit, WizardWriter, OWNER};
use mysteries_core::{decision, items, Reject, Tx};
use mysteries_std::ids::{DecisionId, WizardId};
use mysteries_std::value::Value;

use crate::city::MissingConstant;
use crate::combat::{EXPERIENCE, HERO};
use crate::phase::LUNARIUS_PLANE;
use crate::setup::{FORTRESS, UNIT_TYPE};
use crate::world_mapgen::{plane_of, PLANE_KEY};
use mysteries_map::TileRef;

/// Draws a hero offer makes before it gives up (standard `core rule`: 10).
pub const HERO_PICK_TRIES: u32 = 10;
/// The offers phase rule name (architecture §7).
pub const OFFERS: &str = "core:offers";
/// The RNG stream every offer roll draws from, keyed by the wizard (architecture §3).
pub const OFFER_STREAM: &str = "offers";
/// The decision kind of a merchant's item offer.
pub const MERCHANT_KIND: &str = "core:decision/merchant";
/// The decision kind of a mercenary offer.
pub const MERCENARY_KIND: &str = "core:decision/mercenary";
/// The decision kind of a hero offer.
pub const HERO_KIND: &str = "core:decision/hero";
/// The answer that buys the offered item (or hires the offered units).
pub const ACCEPT: &str = "accept";
/// The answer that turns an offer down. It is the default, so a timeout declines.
pub const DECLINE: &str = "decline";
/// The wizard_trait option that doubles the offer chances (ITM-07, UNT-13, HER-08).
pub const RENOWNED_WIZARD_TRAIT: &str = "core:wizardTrait/renowned";
/// The wizard_trait option that halves the prices (ITM-07, UNT-14, HER-10).
pub const CHARISMATIC_WIZARD_TRAIT: &str = "core:wizardTrait/charismatic";

pub const OFFER_WIZARD: &str = "core:offer/wizard";
pub const OFFER_RECORD: &str = "core:offer/record";
pub const OFFER_POWERS: &str = "core:offer/powers";
pub const OFFER_NAME: &str = "core:offer/name";
pub const OFFER_BONUSES: &str = "core:offer/bonuses";
pub const OFFER_SPELL: &str = "core:offer/spell";
pub const OFFER_CHARGES: &str = "core:offer/charges";
pub const OFFER_VALUE: &str = "core:offer/value";
pub const OFFER_PRICE: &str = "core:offer/price";
pub const OFFER_COUNT: &str = "core:offer/count";
pub const OFFER_LEVEL: &str = "core:offer/level";
pub const OFFER_XP: &str = "core:offer/xp";

/// The offer numbers (`ruleConstants`: offer-chances-per-turn, merchant-price).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct OfferConstants {
    /// Merchant chance: `merchant_base_pct + fame / merchant_fame_step * merchant_fame_bonus_pct`.
    pub merchant_base_pct: i64,
    pub merchant_fame_step: i64,
    pub merchant_fame_bonus_pct: i64,
    /// The cap on the merchant chance, after Renowned doubled it.
    pub merchant_max_pct: i64,
    /// Offer chances double for a Renowned wizard.
    pub renowned_multiplier: i64,
    /// The merchant's price is the item's value times this.
    pub merchant_price_mult: i64,
    /// A Charismatic wizard pays this percent of the merchant's price.
    pub merchant_charismatic_pct: i64,
    /// No mercenary offer before this turn (UNT-13: 30).
    pub mercenary_first_turn: i64,
    /// Mercenary chance: `base + fame / fame_step * fame_bonus` percent, doubled by Renowned.
    pub mercenary_base_pct: i64,
    pub mercenary_fame_step: i64,
    pub mercenary_fame_bonus_pct: i64,
    /// The cap on the mercenary chance, before the AI bonus.
    pub mercenary_max_pct: i64,
    /// Points an AI wizard adds to its mercenary and hero chances (UNT-13, HER-08).
    pub ai_bonus_points: i64,
    /// No mercenary or hero offer while this many units or more exist (UNT-13: 947).
    pub offer_unit_limit: i64,
    /// Sides of the quality dice (`mercenaryRollSides`, 100): each die plus fame is compared with
    /// the tier limits.
    pub mercenary_roll_sides: u32,
    /// A roll up to this is the low tier, up to `mercenary_mid_max` the middle tier, above that
    /// the high tier.
    pub mercenary_low_max: i64,
    pub mercenary_mid_max: i64,
    /// Units of each tier (1, 2, 3), lowest first.
    pub mercenary_units: [i64; 3],
    /// Experience of each tier's units (20, 60, 120), lowest first; also what the arrival gets.
    pub mercenary_xp: [i64; 3],
    /// A mercenary's price is `cost * (price_level_offset + level) / price_divisor` a unit
    /// (UNT-14: 3 and 2).
    pub mercenary_price_level_offset: i64,
    pub mercenary_price_divisor: i64,
    /// A Charismatic wizard pays this percent of the mercenary price (50).
    pub mercenary_charismatic_pct: i64,
    /// The unit table's limit: an offer that would fill it is not made (`offerUnitTableLimit`).
    pub unit_table_limit: i64,
    /// An AI wizard takes a mercenary offer from this turn on (standard `mercenary acceptance`: 50)...
    pub ai_mercenary_min_turn: i64,
    /// ...while its gold divided by this covers the price (2).
    pub ai_mercenary_gold_divisor: i64,
    /// Hero chance: `base + fame / fame_step * fame_bonus` percent, doubled by Renowned, capped at
    /// `hero_max_pct`, plus the AI bonus, then divided by
    /// `(heroes owned + owned_offset) / owned_divisor + owned_add` (HER-08).
    pub hero_base_pct: i64,
    pub hero_fame_step: i64,
    pub hero_fame_bonus_pct: i64,
    pub hero_max_pct: i64,
    pub hero_owned_offset: i64,
    pub hero_owned_divisor: i64,
    pub hero_owned_add: i64,
    /// A hero type is eligible when `(cost - fame_cost_base) / fame_cost_step` is at most the
    /// wizard's fame (HER-09: 100 and 10).
    pub hero_fame_cost_base: i64,
    pub hero_fame_cost_step: i64,
    /// An AI wizard hires an offered hero when its cost is at most this percent of its gold
    /// (HER-10: 90).
    pub ai_hero_gold_pct: i64,
    /// A hero's fee is `cost + level * cost / hero_hire_level_divisor` (HER-10: 4).
    pub hero_hire_level_divisor: i64,
    /// A Charismatic wizard pays this percent of the fee (50).
    pub hero_charismatic_pct: i64,
    /// The highest level a skipped offer raises a hero to (HER-10: 4, Champion).
    pub hero_offer_max_level: i64,
}

impl OfferConstants {
    /// Reads the constants from a `ruleConstants` table; a missing key is refused by name.
    pub fn from_values(values: &BTreeMap<String, i64>) -> Result<OfferConstants, MissingConstant> {
        let get = |key: &'static str| values.get(key).copied().ok_or(MissingConstant(key));
        Ok(OfferConstants {
            merchant_base_pct: get("merchantBasePct")?,
            merchant_fame_step: get("merchantFameStep")?,
            merchant_fame_bonus_pct: get("merchantFameBonusPct")?,
            merchant_max_pct: get("merchantMaxPct")?,
            renowned_multiplier: get("renownedOfferMultiplier")?,
            merchant_price_mult: get("merchantPriceMult")?,
            merchant_charismatic_pct: get("merchantCharismaticPct")?,
            mercenary_first_turn: get("mercenaryFirstTurn")?,
            mercenary_base_pct: get("mercenaryBasePct")?,
            mercenary_fame_step: get("mercenaryFameStep")?,
            mercenary_fame_bonus_pct: get("mercenaryFameBonusPct")?,
            mercenary_max_pct: get("mercenaryMaxPct")?,
            ai_bonus_points: get("aiOfferBonusPoints")?,
            offer_unit_limit: get("offerUnitLimit")?,
            mercenary_roll_sides: u32::try_from(get("mercenaryRollSides")?)
                .ok()
                .filter(|n| *n > 0)
                .ok_or(MissingConstant("mercenaryRollSides"))?,
            mercenary_low_max: get("mercenaryLowMax")?,
            mercenary_mid_max: get("mercenaryMidMax")?,
            mercenary_units: [
                get("mercenaryLowUnits")?,
                get("mercenaryMidUnits")?,
                get("mercenaryHighUnits")?,
            ],
            mercenary_xp: [
                get("mercenaryLowXp")?,
                get("mercenaryMidXp")?,
                get("mercenaryHighXp")?,
            ],
            mercenary_price_level_offset: get("mercenaryPriceLevelOffset")?,
            mercenary_price_divisor: get("mercenaryPriceDivisor")
                .ok()
                .filter(|n| *n > 0)
                .ok_or(MissingConstant("mercenaryPriceDivisor"))?,
            mercenary_charismatic_pct: get("mercenaryCharismaticPct")?,
            unit_table_limit: get("offerUnitTableLimit")?,
            ai_mercenary_min_turn: get("aiMercenaryMinTurn")?,
            ai_mercenary_gold_divisor: get("aiMercenaryGoldDivisor")
                .ok()
                .filter(|n| *n > 0)
                .ok_or(MissingConstant("aiMercenaryGoldDivisor"))?,
            hero_base_pct: get("heroOfferBasePct")?,
            hero_fame_step: get("heroOfferFameStep")?,
            hero_fame_bonus_pct: get("heroOfferFameBonusPct")?,
            hero_max_pct: get("heroOfferMaxPct")?,
            hero_owned_offset: get("heroOfferOwnedOffset")?,
            hero_owned_divisor: get("heroOfferOwnedDivisor")
                .ok()
                .filter(|n| *n > 0)
                .ok_or(MissingConstant("heroOfferOwnedDivisor"))?,
            hero_owned_add: get("heroOfferOwnedAdd")?,
            hero_fame_cost_base: get("heroFameCostBase")?,
            hero_fame_cost_step: get("heroFameCostStep")
                .ok()
                .filter(|n| *n > 0)
                .ok_or(MissingConstant("heroFameCostStep"))?,
            ai_hero_gold_pct: get("aiHeroGoldPct")?,
            hero_hire_level_divisor: get("heroHireLevelDivisor")
                .ok()
                .filter(|n| *n > 0)
                .ok_or(MissingConstant("heroHireLevelDivisor"))?,
            hero_charismatic_pct: get("heroHireCharismaticPct")?,
            hero_offer_max_level: get("heroOfferMaxLevel")?,
        })
    }
}

/// What the offers phase reads from content, built by the caller (the prefab items come from the
/// ruleset's item rules).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct OfferContent {
    pub constants: OfferConstants,
    /// The unit records a mercenary offer draws from, in ID order (UNT-13): non-fantastic land
    /// units except settlers, ships, heroes and the records marked `noOffer`.
    pub mercenaries: Vec<MercenaryUnit>,
    /// The hero types a hero offer draws from, in ID order (HER-09): every hero record except the
    /// ones marked `noOffer` (Gabriel).
    pub heroes: Vec<HeroOffer>,
    /// The experience a hero starts a level at, lowest level first (level 0 is 0): the hero
    /// `experienceTable`. A skipped hero comes back at its raised level with that experience.
    pub hero_level_xp: Vec<i64>,
}

/// One hero type a hero offer can draw.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct HeroOffer {
    /// The hero's unit record ID.
    pub id: String,
    /// The record's cost: the fame it needs and its fee come from it (HER-09, HER-10).
    pub cost: i64,
    /// Books of each realm the wizard must hold (Life or Death for some heroes).
    pub books: BTreeMap<String, i64>,
}

/// One unit record a mercenary offer can draw.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct MercenaryUnit {
    /// The unit record's ID.
    pub id: String,
    /// The record's cost (UNT-14 prices from it).
    pub cost: i64,
    /// A Lunarias race's unit: offered only to a wizard with a unit or city on Lunarius, or a tower.
    pub lunarias: bool,
}

/// `base + fame / step * bonus` percent, in integers; a zero step adds no fame term.
fn fame_pct(base: i64, fame: i64, step: i64, bonus: i64) -> i64 {
    let steps = if step > 0 { fame.max(0) / step } else { 0 };
    base.saturating_add(steps.saturating_mul(bonus))
}

/// The merchant's chance in percent for a wizard of `fame` (ITM-07): doubled by Renowned, then
/// capped.
pub fn merchant_chance(c: &OfferConstants, fame: i64, renowned: bool) -> i64 {
    let mut pct = fame_pct(
        c.merchant_base_pct,
        fame,
        c.merchant_fame_step,
        c.merchant_fame_bonus_pct,
    );
    if renowned {
        pct = pct.saturating_mul(c.renowned_multiplier);
    }
    pct.min(c.merchant_max_pct)
}

fn wizard_trait(s: &GameState, wizard: WizardId, key: &str) -> bool {
    s.wizards
        .get(&wizard)
        .is_some_and(|w| matches!(w.options.get(key), Some(OptionValue::Bool(true))))
}

/// `pct` percent of `amount`, rounded down.
fn scale(amount: i64, pct: i64) -> i64 {
    amount.saturating_mul(pct) / 100
}

/// Whether `wizard` owns a city with the fortress component (no fortress, no offers).
pub fn has_fortress(s: &GameState, wizard: WizardId) -> bool {
    s.cities.iter().any(|(id, row)| {
        mysteries_core::cities::is_fortress(row, FORTRESS)
            && mysteries_core::cities::owner_of(s, id.0) == Some(wizard)
    })
}

/// One `1..=100` roll against `pct`: true at or below it (standard `Random(100) <= pct`). Always
/// draws, so a chance of zero costs the same roll.
fn rolls_under(tx: &mut Tx, wizard: WizardId, pct: i64) -> bool {
    i64::from(tx.draw_die(OFFER_STREAM, u64::from(wizard.0), 100)) <= pct
}

/// Rolls a merchant offer for `wizard` (ITM-07), after its chance roll has hit: draws a random
/// prefab item, and if the wizard holds the full price (before any Charismatic halving) opens the
/// merchant decision at the price it will pay. Nothing is offered, and nothing but the item draw
/// is spent, when the wizard is short or the ruleset has no prefab items.
pub fn offer_merchant(
    tx: &mut Tx,
    content: &OfferContent,
    wizard: WizardId,
) -> Result<PhaseEvents, Reject> {
    let (seat, gold, prefab) = {
        let s = tx.state();
        let row = s
            .wizards
            .get(&wizard)
            .ok_or(Reject::UnknownWizard(wizard.0))?;
        let prefabs = s
            .ruleset()
            .items
            .as_ref()
            .map(|r| r.prefabs.len())
            .unwrap_or(0);
        (row.seat, row.gold, prefabs)
    };
    if prefab == 0 {
        return Ok(Vec::new());
    }
    let sides = u32::try_from(prefab).map_err(|_| Reject::Overflow)?;
    let index = tx.draw_die(OFFER_STREAM, u64::from(wizard.0), sides) - 1;
    let pick = tx
        .state()
        .ruleset()
        .items
        .as_ref()
        .and_then(|r| r.prefabs.get(index as usize))
        .cloned()
        .ok_or(Reject::Overflow)?;
    let c = &content.constants;
    let full = i64::from(pick.value).saturating_mul(c.merchant_price_mult);
    let price = if wizard_trait(tx.state(), wizard, CHARISMATIC_WIZARD_TRAIT) {
        scale(full, c.merchant_charismatic_pct)
    } else {
        full
    };
    // The offer is only made if the wizard can afford the full price, even with Charismatic (T-818).
    if gold < full {
        return Ok(Vec::new());
    }
    let mut comps = Components::new();
    comps.insert(OFFER_WIZARD.into(), Value::Int(i64::from(wizard.0)));
    comps.insert(OFFER_RECORD.into(), Value::Text(pick.record));
    comps.insert(
        OFFER_POWERS.into(),
        Value::List(pick.powers.into_iter().map(Value::Text).collect()),
    );
    if let Some(name) = pick.name {
        comps.insert(OFFER_NAME.into(), Value::Text(name));
    }
    if !pick.bonuses.is_empty() {
        comps.insert(
            OFFER_BONUSES.into(),
            Value::Map(
                pick.bonuses
                    .into_iter()
                    .map(|(k, v)| (k, Value::Int(v)))
                    .collect(),
            ),
        );
    }
    if let (Some(spell), charges) = (pick.spell, pick.charges) {
        if charges > 0 {
            comps.insert(OFFER_SPELL.into(), Value::Text(spell));
            comps.insert(OFFER_CHARGES.into(), Value::Int(i64::from(charges)));
        }
    }
    comps.insert(OFFER_VALUE.into(), Value::Int(i64::from(pick.value)));
    comps.insert(OFFER_PRICE.into(), Value::Int(price));
    Ok(open_offer(tx, seat, MERCHANT_KIND, comps))
}

/// The mercenary chance in percent (UNT-13): `base + fame / step * bonus`, doubled by Renowned and
/// capped, then plus the AI bonus for an AI wizard.
pub fn mercenary_chance(c: &OfferConstants, fame: i64, renowned: bool, profile: RuleProfile) -> i64 {
    let mut pct = fame_pct(
        c.mercenary_base_pct,
        fame,
        c.mercenary_fame_step,
        c.mercenary_fame_bonus_pct,
    );
    if renowned {
        pct = pct.saturating_mul(c.renowned_multiplier);
    }
    pct = pct.min(c.mercenary_max_pct);
    if profile == RuleProfile::Ai {
        pct = pct.saturating_add(c.ai_bonus_points);
    }
    pct
}

/// The fame an offer roll reads for `wizard` (UNT-13, HER-08).
pub fn offer_fame(s: &GameState, wizard: WizardId) -> i64 {
    s.wizards
        .get(&wizard)
        .map(|w| w.fame + enchant_fame(s, wizard))
        .unwrap_or(0)
}

/// The fame the wizard's global enchantments add (Noble Cause, `global:fame`; standard `core rule`).
pub fn enchant_fame(s: &GameState, wizard: WizardId) -> i64 {
    mysteries_core::enchant::world_sum_by(s, wizard, "global:fame")
        .saturating_add(crate::abilities::hero_fame(s, wizard))
}

/// Whether the wizard has a unit or city on Solarius (`.0`) and on Lunarius (`.1`); an owned tower
/// counts for both planes (UNT-13).
pub fn planes_held(s: &GameState, wizard: WizardId) -> (bool, bool) {
    let (mut solarius, mut lunarius) = (false, false);
    let mut note = |plane: u8| {
        if plane == LUNARIUS_PLANE {
            lunarius = true;
        } else {
            solarius = true;
        }
    };
    for (_, unit) in s.units.iter().filter(|(_, u)| u.owner == Some(wizard)) {
        note(plane_of(&unit.c));
    }
    for (id, city) in s.cities.iter() {
        if mysteries_core::cities::owner_of(s, id.0) == Some(wizard) {
            note(plane_of(&city.c));
        }
    }
    let rules = &s.ruleset().founding;
    let owns_tower = s.sites.iter().any(|(_, site)| {
        matches!(site.c.get(OWNER), Some(Value::Int(w)) if *w == i64::from(wizard.0))
            && matches!(site.c.get(&rules.kind_key),
                Some(Value::Text(kind)) if rules.towers.contains(kind.as_str()))
    });
    if owns_tower {
        return (true, true);
    }
    (solarius, lunarius)
}

/// A mercenary offer as rolled: which unit, how many, and their tier (1 Regular, 2 Veteran,
/// 3 Elite). Its price is T-079a1's.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct MercenaryRoll {
    /// The unit record's ID.
    pub unit: String,
    /// The record's cost.
    pub cost: i64,
    /// The tier, 1 to 3.
    pub level: i64,
    /// The number of units, 1 to 3.
    pub count: i64,
    /// The experience each arrives with.
    pub xp: i64,
}

/// One quality roll (UNT-13): a die plus the wizard's fame, as a tier index 0 to 2.
fn quality_tier(tx: &mut Tx, wizard: WizardId, c: &OfferConstants, fame: i64) -> usize {
    let roll = i64::from(tx.draw_die(OFFER_STREAM, u64::from(wizard.0), c.mercenary_roll_sides))
        .saturating_add(fame);
    if roll <= c.mercenary_low_max {
        0
    } else if roll <= c.mercenary_mid_max {
        1
    } else {
        2
    }
}

/// Rolls the mercenaries `wizard` is offered (UNT-12, UNT-13; standard `core rule`), after
/// its chance roll has hit. `None`, and no draw, before `mercenaryFirstTurn`, when the wizard
/// holds nothing on either plane, or when no unit record fits its planes. Otherwise: the first
/// quality roll gives the level, one unit is drawn uniformly from the records the wizard's planes
/// allow (Solarius races need a unit or city on Solarius, Lunarias races one on Lunarius; a tower counts
/// for both), and a second quality roll gives the count.
pub fn roll_mercenaries(
    tx: &mut Tx,
    content: &OfferContent,
    wizard: WizardId,
    fame: i64,
) -> Option<MercenaryRoll> {
    let c = &content.constants;
    if i64::from(tx.state().meta().turn) < c.mercenary_first_turn {
        return None;
    }
    let (solarius, lunarius) = planes_held(tx.state(), wizard);
    let pool: Vec<&MercenaryUnit> = content
        .mercenaries
        .iter()
        .filter(|u| if u.lunarias { lunarius } else { solarius })
        .collect();
    if pool.is_empty() {
        return None;
    }
    let level = quality_tier(tx, wizard, c, fame);
    let sides = u32::try_from(pool.len()).ok()?;
    let unit = pool[(tx.draw_die(OFFER_STREAM, u64::from(wizard.0), sides) - 1) as usize];
    let count = quality_tier(tx, wizard, c, fame);
    Some(MercenaryRoll {
        unit: unit.id.clone(),
        cost: unit.cost,
        level: i64::try_from(level).ok()? + 1,
        count: c.mercenary_units[count],
        xp: c.mercenary_xp[level],
    })
}

/// What an offer costs (UNT-14, HER-10): a mercenary price or a hero fee.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct MercenaryPrice {
    /// The price before any Charismatic halving: what the wizard must hold to be offered the units
    /// (the core bug, `core.charismatic-mercenary-full-price`).
    pub full: i64,
    /// What the wizard pays: `full`, or the Charismatic share of it.
    pub pay: i64,
}

/// The price of `count` units of `cost` at `level` (UNT-14, AT-UNT-13): the unit price
/// `cost * (3 + level) / 2` rounded down, times the count; a Charismatic wizard pays half of that
/// but is offered the units only if it holds the full price.
pub fn mercenary_price(
    c: &OfferConstants,
    cost: i64,
    level: i64,
    count: i64,
    charismatic: bool,
) -> MercenaryPrice {
    let each = cost.saturating_mul(c.mercenary_price_level_offset.saturating_add(level))
        / c.mercenary_price_divisor;
    let full = each.saturating_mul(count);
    let pay = if charismatic {
        scale(full, c.mercenary_charismatic_pct)
    } else {
        full
    };
    MercenaryPrice { full, pay }
}

/// The tile (and plane) of the wizard's fortress: its lowest-ID owned city that holds the
/// fortress component.
pub fn fortress_tile(s: &GameState, wizard: WizardId) -> Option<TileRef> {
    mysteries_core::cities::fortress_tile_by_key(s, wizard, FORTRESS)
}

/// Rolls and prices a mercenary offer for `wizard` (UNT-12 to UNT-14; standard `core rule`),
/// after its chance roll has hit. Nothing is offered when the roll finds none, when the units would
/// fill the unit table, or when the wizard does not hold the full price. A human is asked
/// (`MERCENARY_KIND`); an AI wizard decides by itself, from `aiMercenaryMinTurn` on and while half
/// its gold covers the price (standard `mercenary acceptance`), and the units arrive at once.
pub fn offer_mercenaries(
    tx: &mut Tx,
    content: &OfferContent,
    wizard: WizardId,
) -> Result<PhaseEvents, Reject> {
    let c = &content.constants;
    let fame = offer_fame(tx.state(), wizard);
    let Some(roll) = roll_mercenaries(tx, content, wizard, fame) else {
        return Ok(Vec::new());
    };
    let (seat, gold, profile) = {
        let row = tx
            .state()
            .wizards
            .get(&wizard)
            .ok_or(Reject::UnknownWizard(wizard.0))?;
        (row.seat, row.gold, row.rule_profile)
    };
    let held = i64::try_from(tx.state().units.len()).unwrap_or(i64::MAX);
    if held.saturating_add(roll.count) >= c.unit_table_limit {
        return Ok(Vec::new());
    }
    let Some(at) = fortress_tile(tx.state(), wizard) else {
        return Ok(Vec::new());
    };
    if fortress_stack_room(tx.state(), wizard, at) == Some(0) {
        return Ok(Vec::new());
    }
    let charismatic = wizard_trait(tx.state(), wizard, CHARISMATIC_WIZARD_TRAIT);
    let price = mercenary_price(c, roll.cost, roll.level, roll.count, charismatic);
    let needed = price.pay;
    if gold < needed {
        return Ok(Vec::new());
    }
    if profile == RuleProfile::Ai {
        let turn = i64::from(tx.state().meta().turn);
        if turn < c.ai_mercenary_min_turn
            || gold / c.ai_mercenary_gold_divisor < price.pay
            || gold.saturating_sub(price.pay) < 50
        {
            return Ok(Vec::new());
        }
        deliver_mercenaries(tx, wizard, &roll.unit, roll.count, roll.xp, price.pay)?;
        return Ok(Vec::new());
    }
    let mut comps = Components::new();
    comps.insert(OFFER_WIZARD.into(), Value::Int(i64::from(wizard.0)));
    comps.insert(OFFER_RECORD.into(), Value::Text(roll.unit));
    comps.insert(OFFER_COUNT.into(), Value::Int(roll.count));
    comps.insert(OFFER_LEVEL.into(), Value::Int(roll.level));
    comps.insert(OFFER_XP.into(), Value::Int(roll.xp));
    comps.insert(OFFER_PRICE.into(), Value::Int(price.pay));
    Ok(open_offer(tx, seat, MERCENARY_KIND, comps))
}

/// The components of an offered mercenary of record `unit`, as it will arrive (UNT-14), but for its
/// place.
pub fn offered_mercenary(unit: &str, xp: i64) -> Components {
    let mut c = Components::new();
    c.insert(String::from(UNIT_TYPE), Value::Text(String::from(unit)));
    c.insert(String::from(EXPERIENCE), Value::Int(xp));
    c
}

/// The components of an offered hero of record `id` at `level` (HER-10), but for its place and the
/// abilities it draws when it is hired. The level's experience is the ruleset's hero threshold.
pub fn offered_hero(s: &GameState, id: &str, level: i64) -> Components {
    let xp = usize::try_from(level - 1)
        .ok()
        .and_then(|l| s.battle_rules().levels()?.hero_thresholds.get(l).copied())
        .filter(|xp| *xp < i64::MAX)
        .unwrap_or(0);
    let mut c = offered_mercenary(id, xp);
    c.insert(String::from(HERO), Value::Bool(true));
    c
}

/// Remaining unit slots on `wizard`'s fortress tile `at` before hitting `max_stack`, or
/// `None` when `max_stack == 0` (unset in test rulesets).
fn fortress_stack_room(s: &GameState, wizard: WizardId, at: TileRef) -> Option<usize> {
    let max_stack = usize::from(s.ruleset().max_stack);
    if max_stack == 0 {
        return None;
    }
    let existing = crate::heroes::stack_size(s, wizard, at);
    Some(max_stack.saturating_sub(existing))
}

/// Takes `price` from the wizard and creates `count` units of `unit` on its fortress, each with
/// `xp` experience and its movement (UNT-14; standard `core rule`). Refused, and nothing
/// changes, when the gold is short or the wizard has no fortress. The stack is capped at the
/// ruleset's `max_stack` (9) on the fortress tile (T-818).
pub fn deliver_mercenaries(
    tx: &mut Tx,
    wizard: WizardId,
    unit: &str,
    count: i64,
    xp: i64,
    price: i64,
) -> Result<(), Reject> {
    let at = fortress_tile(tx.state(), wizard)
        .ok_or_else(|| Reject::MissingRequirement(String::from("fortress")))?;
    let to_create = match fortress_stack_room(tx.state(), wizard, at) {
        None => count as usize,
        Some(room) => (count as usize).min(room),
    };
    if count > 0 && to_create == 0 {
        return Err(Reject::MissingRequirement(String::from("fortress-full")));
    }
    pay(tx, wizard, price)?;
    for _ in 0..to_create {
        let mut c = offered_mercenary(unit, xp);
        c.insert(String::from(PLANE_KEY), Value::Int(i64::from(at.plane)));
        let moves_left = mysteries_core::units::record_move_points(tx.state(), &c);
        tx.create_unit(Unit {
            x: at.x,
            y: at.y,
            c,
            owner: Some(wizard),
            moves_left,
        });
    }
    Ok(())
}

/// The answer to a mercenary offer (`Decide`): `accept` pays and the units arrive at the fortress;
/// anything else changes nothing.
fn mercenary_resume(
    tx: &mut Tx,
    decision: DecisionId,
    option: &str,
) -> Result<PhaseEvents, Reject> {
    if option != ACCEPT {
        return Ok(Vec::new());
    }
    let comps = tx
        .state()
        .decisions
        .get(&decision)
        .ok_or(Reject::UnknownDecision(decision.0))?
        .c
        .clone();
    let wizard =
        WizardId(u32::try_from(int_of(&comps, OFFER_WIZARD)?).map_err(|_| Reject::Overflow)?);
    let unit = match comps.get(OFFER_RECORD) {
        Some(Value::Text(t)) => t.clone(),
        _ => return Err(Reject::InvalidOption(String::from(OFFER_RECORD))),
    };
    deliver_mercenaries(
        tx,
        wizard,
        &unit,
        int_of(&comps, OFFER_COUNT)?,
        int_of(&comps, OFFER_XP)?,
        int_of(&comps, OFFER_PRICE)?,
    )?;
    Ok(Vec::new())
}

/// The hero chance in percent (HER-08): `base + fame / step * bonus`, doubled by Renowned, capped,
/// plus the AI bonus, then divided by `(heroes owned + offset) / divisor + add` in integers.
pub fn hero_chance(
    c: &OfferConstants,
    fame: i64,
    renowned: bool,
    profile: RuleProfile,
    heroes_owned: i64,
) -> i64 {
    let mut pct = fame_pct(
        c.hero_base_pct,
        fame,
        c.hero_fame_step,
        c.hero_fame_bonus_pct,
    );
    if renowned {
        pct = pct.saturating_mul(c.renowned_multiplier);
    }
    pct = pct.min(c.hero_max_pct);
    if profile == RuleProfile::Ai {
        pct = pct.saturating_add(c.ai_bonus_points);
    }
    let divisor = heroes_owned
        .saturating_add(c.hero_owned_offset)
        .saturating_div(c.hero_owned_divisor)
        .saturating_add(c.hero_owned_add);
    if divisor > 0 {
        pct / divisor
    } else {
        pct
    }
}

/// The accumulator key that marks a hero type as dead for a wizard (HER-06, HER-09): a hero killed
/// in battle is gone for good, so it is never offered to that wizard again. Absent while alive, so
/// a game with no hero death keeps its bytes.
pub fn hero_dead_key(wizard: WizardId, hero: &str) -> String {
    alloc::format!("core:offers/hero-dead/{}/{hero}", wizard.0)
}

/// The accumulator key of a hero type's stored offer level for a wizard (HER-10): the level it
/// will be offered at, raised by one each time an offer is skipped. Absent means level 0.
pub fn hero_level_key(wizard: WizardId, hero: &str) -> String {
    alloc::format!("core:offers/hero-level/{}/{hero}", wizard.0)
}

fn write_accumulator(tx: &mut Tx, key: String, value: i64) {
    let mut all = tx.state().meta().accumulators.clone();
    all.insert(key, value);
    mysteries_core::state::MetaWriter::new(tx, ()).set_accumulators(all);
}

/// Marks the hero unit `unit` as dead for its owner (HER-06), before the battle end removes it.
/// A unit that is not an owned hero changes nothing.
pub fn mark_hero_dead(tx: &mut Tx, unit: mysteries_std::ids::UnitId) {
    let found = tx.state().units.get(&unit).and_then(|u| {
        let kind = match u.c.get(UNIT_TYPE) {
            Some(Value::Text(t)) => t.clone(),
            _ => return None,
        };
        u.c.contains_key(HERO).then_some(())?;
        Some((u.owner?, kind))
    });
    if let Some((wizard, kind)) = found {
        write_accumulator(tx, hero_dead_key(wizard, &kind), 1);
    }
}

/// The stored offer level of the hero type `hero` for `wizard` (HER-10).
pub fn hero_level(s: &GameState, wizard: WizardId, hero: &str) -> i64 {
    s.meta()
        .accumulators
        .get(&hero_level_key(wizard, hero))
        .copied()
        .unwrap_or(0)
}

/// Whether the hero type can be offered to `wizard` of `fame` (HER-09; standard `core rule`):
/// it is alive and not already held, `(cost - 100) / 10` is at most the fame, and the wizard holds
/// the books its record needs.
pub fn hero_eligible(
    c: &OfferConstants,
    s: &GameState,
    wizard: WizardId,
    fame: i64,
    hero: &HeroOffer,
) -> bool {
    let needed = hero.cost.saturating_sub(c.hero_fame_cost_base) / c.hero_fame_cost_step;
    if needed > fame {
        return false;
    }
    if s.meta()
        .accumulators
        .contains_key(&hero_dead_key(wizard, &hero.id))
    {
        return false;
    }
    let Some(row) = s.wizards.get(&wizard) else {
        return false;
    };
    if !hero
        .books
        .iter()
        .all(|(realm, n)| row.realm_books.get(realm).copied().unwrap_or(0) >= *n)
    {
        return false;
    }
    !s.units.iter().any(|(_, u)| {
        u.owner == Some(wizard)
            && u.c.contains_key(HERO)
            && matches!(u.c.get(UNIT_TYPE), Some(Value::Text(t)) if *t == hero.id)
    })
}

/// The hero types eligible for `wizard` now (HER-09), in record order.
pub fn eligible_heroes<'a>(
    s: &GameState,
    content: &'a OfferContent,
    wizard: WizardId,
    fame: i64,
) -> Vec<&'a HeroOffer> {
    content
        .heroes
        .iter()
        .filter(|h| hero_eligible(&content.constants, s, wizard, fame, h))
        .collect()
}

/// Whether the wizard has a free hero slot (HER-01: at most `maxHeroes`, 6).
pub fn hero_slot_free(s: &GameState, wizard: WizardId) -> bool {
    crate::heroes::held_heroes(s, wizard) < usize::from(s.ruleset().max_heroes)
}

/// Draws the hero type for an offer (HER-08, HER-09; standard `core rule`): up to
/// `HERO_PICK_TRIES` uniform draws from the hero types, the first eligible one wins. `None` when
/// none of the draws is eligible.
pub fn pick_hero<'a>(
    tx: &mut Tx,
    content: &'a OfferContent,
    wizard: WizardId,
    fame: i64,
) -> Option<&'a HeroOffer> {
    let sides = u32::try_from(content.heroes.len())
        .ok()
        .filter(|n| *n > 0)?;
    for _ in 0..HERO_PICK_TRIES {
        let pick =
            &content.heroes[(tx.draw_die(OFFER_STREAM, u64::from(wizard.0), sides) - 1) as usize];
        if hero_eligible(&content.constants, tx.state(), wizard, fame, pick) {
            return Some(pick);
        }
    }
    None
}

/// What a hero of `cost` at `level` charges (HER-10; standard `core rule`): the fee
/// `cost + level * cost / 4`, and what is paid, which is the fee or its Charismatic share. The
/// wizard must hold the full fee either way (core).
pub fn hero_fee(c: &OfferConstants, cost: i64, level: i64, charismatic: bool) -> MercenaryPrice {
    let full = cost.saturating_add(level.saturating_mul(cost) / c.hero_hire_level_divisor);
    let pay = if charismatic {
        scale(full, c.hero_charismatic_pct)
    } else {
        full
    };
    MercenaryPrice { full, pay }
}

/// Offers `wizard` a hero (HER-01, HER-08, HER-09; standard `core rule`), after its chance roll
/// has hit: nothing without a free hero slot or an eligible hero type (the pick reads the wizard's
/// own fame); otherwise a human is asked (`HERO_KIND`) at the hero's fee.
pub fn offer_hero(
    tx: &mut Tx,
    content: &OfferContent,
    wizard: WizardId,
) -> Result<PhaseEvents, Reject> {
    if !hero_slot_free(tx.state(), wizard) {
        return Ok(Vec::new());
    }
    let (seat, fame, gold, profile) = {
        let row = tx
            .state()
            .wizards
            .get(&wizard)
            .ok_or(Reject::UnknownWizard(wizard.0))?;
        (row.seat, row.fame, row.gold, row.rule_profile)
    };
    let fame = fame + enchant_fame(tx.state(), wizard);
    let Some(hero) = pick_hero(tx, content, wizard, fame) else {
        return Ok(Vec::new());
    };
    if profile == RuleProfile::Ai {
        // An AI wizard pays the base cost only, halved for Charismatic, and hires when that is at
        // most `aiHeroGoldPct` percent of its gold (HER-10; standard `hero acceptance`), while small
        // 1-2 city AIs stop at 3 heroes so upkeep does not starve their economy.
        let cities_owned = tx
            .state()
            .cities
            .iter()
            .filter(|(id, _)| mysteries_core::cities::owner_of(tx.state(), id.0) == Some(wizard))
            .count();
        let hero_count = crate::heroes::held_heroes(tx.state(), wizard);
        let cost = if wizard_trait(tx.state(), wizard, CHARISMATIC_WIZARD_TRAIT) {
            scale(hero.cost, content.constants.hero_charismatic_pct)
        } else {
            hero.cost
        };
        let id = hero.id.clone();
        if !(cities_owned <= 2 && hero_count >= 3)
            && scale(gold, content.constants.ai_hero_gold_pct) >= cost
            && fortress_tile(tx.state(), wizard)
                .is_some_and(|at| fortress_stack_room(tx.state(), wizard, at) != Some(0))
        {
            deliver_hero(tx, content, wizard, &id, 0, cost)?;
        }
        return Ok(Vec::new());
    }
    let level = hero_level(tx.state(), wizard, &hero.id);
    let charismatic = wizard_trait(tx.state(), wizard, CHARISMATIC_WIZARD_TRAIT);
    let fee = hero_fee(&content.constants, hero.cost, level, charismatic);
    let needed = fee.pay;
    if gold < needed {
        // The offer is skipped and the hero comes back one level higher, up to Champion (HER-10).
        if level < content.constants.hero_offer_max_level {
            let key = hero_level_key(wizard, &hero.id);
            write_accumulator(tx, key, level + 1);
        }
        return Ok(Vec::new());
    }
    let mut comps = Components::new();
    comps.insert(OFFER_WIZARD.into(), Value::Int(i64::from(wizard.0)));
    comps.insert(OFFER_RECORD.into(), Value::Text(hero.id.clone()));
    comps.insert(OFFER_LEVEL.into(), Value::Int(level));
    comps.insert(OFFER_PRICE.into(), Value::Int(fee.pay));
    Ok(open_offer(tx, seat, HERO_KIND, comps))
}

/// The hero record of `id` as a hire builds it: the record's fixed abilities and random draw, as a
/// freed prisoner's (T-076c).
pub fn hero_def(s: &GameState, id: &str) -> crate::heroes::HeroDef {
    let r = s.ruleset();
    let draw = r.hero_random.get(id).cloned().unwrap_or_default();
    crate::heroes::HeroDef {
        id: String::from(id),
        fame: 0,
        fixed: r.unit_abilities.get(id).cloned().unwrap_or_default(),
        random_table: draw.table,
        random_picks: draw.picks,
    }
}

/// Takes `price` from the wizard and puts the hero `id` on its fortress at `level` (HER-01, HER-10). Refused, and
/// nothing changes, when the gold is short, the hero limit is reached or there is no fortress.
pub fn deliver_hero(
    tx: &mut Tx,
    content: &OfferContent,
    wizard: WizardId,
    id: &str,
    level: i64,
    price: i64,
) -> Result<(), Reject> {
    let at = fortress_tile(tx.state(), wizard)
        .ok_or_else(|| Reject::MissingRequirement(String::from("fortress")))?;
    if !hero_slot_free(tx.state(), wizard) {
        return Err(Reject::HeroLimit(wizard.0));
    }
    if fortress_stack_room(tx.state(), wizard, at) == Some(0) {
        return Err(Reject::StackTooLarge(tx.state().ruleset().max_stack));
    }
    pay(tx, wizard, price)?;
    let def = hero_def(tx.state(), id);
    let hero = crate::heroes::create_hero(tx, &def, wizard, at);
    // A hero skipped before arrives at its raised level (HER-10).
    let xp = usize::try_from(level)
        .ok()
        .and_then(|l| content.hero_level_xp.get(l))
        .copied()
        .unwrap_or(0);
    if xp > 0 {
        mysteries_core::state::UnitWriter::new(tx, hero)
            .set_component(String::from(EXPERIENCE), Value::Int(xp));
    }
    Ok(())
}

/// The answer to a hero offer (`Decide`): `accept` pays the fee and the hero joins at the
/// fortress; anything else changes nothing.
fn hero_resume(
    tx: &mut Tx,
    content: &OfferContent,
    decision: DecisionId,
    option: &str,
) -> Result<PhaseEvents, Reject> {
    if option != ACCEPT {
        return Ok(Vec::new());
    }
    let comps = tx
        .state()
        .decisions
        .get(&decision)
        .ok_or(Reject::UnknownDecision(decision.0))?
        .c
        .clone();
    let wizard =
        WizardId(u32::try_from(int_of(&comps, OFFER_WIZARD)?).map_err(|_| Reject::Overflow)?);
    let id = match comps.get(OFFER_RECORD) {
        Some(Value::Text(t)) => t.clone(),
        _ => return Err(Reject::InvalidOption(String::from(OFFER_RECORD))),
    };
    deliver_hero(
        tx,
        content,
        wizard,
        &id,
        int_of(&comps, OFFER_LEVEL)?,
        int_of(&comps, OFFER_PRICE)?,
    )?;
    Ok(Vec::new())
}

/// Opens an accept/decline decision for `seat` with the offer's components.
fn open_offer(
    tx: &mut Tx,
    seat: mysteries_std::ids::SeatId,
    kind: &str,
    comps: Components,
) -> PhaseEvents {
    let deadline = tx.state().meta().turn.saturating_add(1);
    let options = vec![String::from(ACCEPT), String::from(DECLINE)];
    let (_, event) = decision::open(
        tx,
        seat,
        kind,
        options,
        String::from(DECLINE),
        deadline,
        comps,
    );
    vec![event]
}

fn int_of(c: &Components, key: &str) -> Result<i64, Reject> {
    match c.get(key) {
        Some(Value::Int(n)) => Ok(*n),
        _ => Err(Reject::InvalidOption(String::from(key))),
    }
}

/// The answer to a merchant offer (`Decide`): `accept` pays the price and delivers the item
/// through `items::grant` (a full vault asks its own question); anything else changes nothing.
fn merchant_resume(tx: &mut Tx, decision: DecisionId, option: &str) -> Result<PhaseEvents, Reject> {
    if option != ACCEPT {
        return Ok(Vec::new());
    }
    let comps = tx
        .state()
        .decisions
        .get(&decision)
        .ok_or(Reject::UnknownDecision(decision.0))?
        .c
        .clone();
    let wizard =
        WizardId(u32::try_from(int_of(&comps, OFFER_WIZARD)?).map_err(|_| Reject::Overflow)?);
    let price = int_of(&comps, OFFER_PRICE)?;
    let value = u32::try_from(int_of(&comps, OFFER_VALUE)?).map_err(|_| Reject::Overflow)?;
    let record = match comps.get(OFFER_RECORD) {
        Some(Value::Text(t)) => t.clone(),
        _ => return Err(Reject::InvalidOption(String::from(OFFER_RECORD))),
    };
    let powers = match comps.get(OFFER_POWERS) {
        Some(Value::List(l)) => l
            .iter()
            .filter_map(|v| match v {
                Value::Text(t) => Some(t.clone()),
                _ => None,
            })
            .collect(),
        _ => Vec::new(),
    };
    let name = match comps.get(OFFER_NAME) {
        Some(Value::Text(t)) => Some(t.clone()),
        _ => None,
    };
    let bonuses = match comps.get(OFFER_BONUSES) {
        Some(Value::Map(m)) => m
            .iter()
            .filter_map(|(k, v)| match v {
                Value::Int(n) => Some((k.clone(), *n)),
                _ => None,
            })
            .collect(),
        _ => BTreeMap::new(),
    };
    let spell = match comps.get(OFFER_SPELL) {
        Some(Value::Text(t)) => Some(t.clone()),
        _ => None,
    };
    let charges = match comps.get(OFFER_CHARGES) {
        Some(Value::Int(n)) if *n > 0 => u32::try_from(*n).map_err(|_| Reject::Overflow)?,
        _ => 0,
    };
    pay(tx, wizard, price)?;
    items::grant(
        tx,
        wizard,
        items::NewItem {
            record,
            powers,
            value,
            paid: value,
            name,
            spell,
            charges,
            pregenerated: true,
            bonuses,
            ..Default::default()
        },
    )
}

/// Takes `price` gold from the wizard, or refuses with `InsufficientGold` and changes nothing.
fn pay(tx: &mut Tx, wizard: WizardId, price: i64) -> Result<(), Reject> {
    let gold = tx
        .state()
        .wizards
        .get(&wizard)
        .ok_or(Reject::UnknownWizard(wizard.0))?
        .gold;
    if gold < price {
        return Err(Reject::InsufficientGold { price, gold });
    }
    WizardWriter::new(tx, wizard).set_gold(gold - price);
    Ok(())
}

/// The offers phase for every wizard (architecture §7 phase 13).
pub fn offers_phase(tx: &mut Tx, content: &OfferContent) -> Result<PhaseEvents, Reject> {
    let mut events: PhaseEvents = Vec::new();
    for wizard in crate::phase::wizard_order(tx, "offers") {
        if !has_fortress(tx.state(), wizard) {
            continue;
        }
        let (fame, profile) = {
            let row = tx
                .state()
                .wizards
                .get(&wizard)
                .ok_or(Reject::UnknownWizard(wizard.0))?;
            (row.fame, row.rule_profile)
        };
        let fame = fame + enchant_fame(tx.state(), wizard);
        if profile == RuleProfile::Human {
            let renowned = wizard_trait(tx.state(), wizard, RENOWNED_WIZARD_TRAIT);
            let pct = merchant_chance(&content.constants, fame, renowned);
            if rolls_under(tx, wizard, pct) {
                events.extend(offer_merchant(tx, content, wizard)?);
            }
        }
        // No mercenary or hero offer while the unit table is nearly full (UNT-13).
        if i64::try_from(tx.state().units.len()).unwrap_or(i64::MAX)
            >= content.constants.offer_unit_limit
        {
            continue;
        }
        let renowned = wizard_trait(tx.state(), wizard, RENOWNED_WIZARD_TRAIT);
        let fame = offer_fame(tx.state(), wizard);
        let pct = mercenary_chance(&content.constants, fame, renowned, profile);
        if rolls_under(tx, wizard, pct) {
            events.extend(offer_mercenaries(tx, content, wizard)?);
        }
        let owned =
            i64::try_from(crate::heroes::held_heroes(tx.state(), wizard)).unwrap_or(i64::MAX);
        let pct = hero_chance(&content.constants, fame, renowned, profile, owned);
        if rolls_under(tx, wizard, pct) {
            events.extend(offer_hero(tx, content, wizard)?);
        }
    }
    Ok(events)
}

/// Registers the offers phase and the decision continuations on `rules` (T-079).
pub fn register(rules: &mut mysteries_core::PhaseRules, content: OfferContent) {
    let content = Arc::new(content);
    let phase = Arc::clone(&content);
    rules.register_events(OFFERS, move |tx| offers_phase(tx, &phase));
    rules.register_decision(MERCHANT_KIND, merchant_resume);
    rules.register_decision(MERCENARY_KIND, mercenary_resume);
    let hire = Arc::clone(&content);
    rules.register_decision(HERO_KIND, move |tx, decision, option| {
        hero_resume(tx, &hire, decision, option)
    });
}

/// Installs the offers phase on a game's state (T-079). Call it where the other phases are
/// installed, before a pipeline that names [`OFFERS`] runs.
pub fn install_offers_phase(state: &mut GameState, content: OfferContent) {
    register(state.phase_rules_mut(), content);
}
