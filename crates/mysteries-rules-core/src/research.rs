//! Research (T-081; MAG-04 to MAG-07, ECO-11; design to design).
//!
//! A wizard's offered list holds up to eight spells it can learn. The player picks one
//! (`ResearchPick`, design). The research phase moves the turn's banked research points into
//! the spell (ECO-11), with the book and wizard_trait bonuses of design added to the points. A spell
//! whose progress reaches its cost is learned; points beyond the cost, and points with no spell
//! picked, are lost (design, as in core). Research costs are never reduced.
//!
//! Every number comes from the spell records and the rule constants below. Nothing here is stored
//! apart from the wizard's own fields, so the state stays the only source of truth.

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::string::String;
use alloc::sync::Arc;
use alloc::vec::Vec;

use mysteries_core::phase::PhaseEvents;
use mysteries_core::state::{GameState, MetaWriter, Wizard, WizardWriter};
use mysteries_core::{EventKind, PhaseRules, Reject, Tx, Visibility};
use mysteries_rules::{
    Aggregate, ContentId, CtxShape, GroupId, I18nKey, Modifier, Op, Phase, Rules, RulesError,
    SourceRank, StatCtx, StatDef, StatId,
};
use mysteries_std::fixed::{Fx, Rounding};
use mysteries_std::ids::WizardId;

use crate::phase::wizard_order;
use crate::spells::{SpellCatalogue, SpellSpec};

/// The phase name the pipeline uses for research (ECO-11). It runs after `core:power`.
pub const RESEARCH: &str = "core:research";
/// The RNG stream the offered list draws from, keyed by the wizard ID.
pub const RESEARCH_STREAM: &str = "research";
/// The stream a wizard's learnable pool is drawn from, keyed by wizard.
pub const POOL_STREAM: &str = "spellPool";
/// The most spells a wizard is offered at once (MAG-04).
pub const OFFER_SIZE: usize = 8;

/// The ultimate spell, the Spell of Dominion (MAG-18, T-087b). Its record is content; it is offered
/// only when the other research choices run out, and casting it is the magic victory.
pub const ULTIMATE_SPELL: &str = "core:spell/spell-of-dominion";

/// Books in one realm that cut the ultimate spell's research cost (T-087c, standard
/// core rule).
pub const ULTIMATE_BOOK_COUNT: i64 = 11;

/// The research cost taken off the ultimate spell for an 11-book realm (T-087c).
pub const ULTIMATE_BOOK_REDUCTION: i64 = 3_000;

/// The `Meta::accumulators` key prefix of a wizard's ultimate cut (T-087c): the research points
/// taken off the ultimate spell's cost, half the research cost of each spell learned (design,
/// design). The key is the prefix and the wizard ID; it is missing while the cut is zero. It is
/// not a `Wizard` field, so saves from before T-087c keep their hashes.
pub const ULTIMATE_CUT_KEY: &str = "ultimate.cut.";

fn ultimate_cut_key(wizard: WizardId) -> String {
    alloc::format!("{ULTIMATE_CUT_KEY}{}", wizard.0)
}

/// The wizard's ultimate cut (T-087c); zero if none was added.
pub fn ultimate_cut(s: &GameState, wizard: WizardId) -> i64 {
    s.meta()
        .accumulators
        .get(&ultimate_cut_key(wizard))
        .copied()
        .unwrap_or(0)
}

/// Adds `amount` to the wizard's ultimate cut (T-087c). Adding zero writes nothing.
pub fn add_ultimate_cut(tx: &mut Tx, wizard: WizardId, amount: i64) {
    if amount == 0 {
        return;
    }
    let cut = ultimate_cut(tx.state(), wizard).saturating_add(amount);
    let mut all = tx.state().meta().accumulators.clone();
    all.insert(ultimate_cut_key(wizard), cut);
    MetaWriter::new(tx, ()).set_accumulators(all);
}

/// The research cost of `spell` for this wizard (design, T-087c). The ultimate spell takes off
/// `cut` (the wizard's [`ultimate_cut`]) and, with 11 books in any one realm,
/// `ULTIMATE_BOOK_REDUCTION`; the cost floors at zero. Other spells keep `base`.
pub fn research_cost_of(row: &Wizard, cut: i64, spell: &str, base: i64) -> i64 {
    if spell != ULTIMATE_SPELL {
        return base;
    }
    let books = if row.realm_books.values().any(|&n| n == ULTIMATE_BOOK_COUNT) {
        ULTIMATE_BOOK_REDUCTION
    } else {
        0
    };
    base.saturating_sub(cut.min(base))
        .saturating_sub(books)
        .max(0)
}

/// The Arcane realm (no mastery; Runemaster adds to it).
pub const ARCANE_REALM: &str = "core:realm/arcane";
/// WizardTrait options. WizardTrait record IDs follow the `core:wizardTrait/` convention.
pub const LOREMASTER_WIZARD_TRAIT: &str = "core:wizardTrait/loremaster";
pub const RUNEMASTER_WIZARD_TRAIT: &str = "core:wizardTrait/runemaster";
/// Realm masteries that add to research points of their own realm, by realm ID.
pub const MASTERIES: [(&str, &str); 3] = [
    ("core:realm/nature", "core:wizardTrait/nature-mastery"),
    ("core:realm/sorcery", "core:wizardTrait/sorcery-mastery"),
    ("core:realm/chaos", "core:wizardTrait/chaos-mastery"),
];

/// Percent added to research points: Loremaster for every spell.
pub const LOREMASTER_PCT: i64 = 25;
/// Percent added to research points: Runemaster for Arcane spells.
pub const RUNEMASTER_PCT: i64 = 25;
/// Percent added to research points: a realm mastery for spells of its realm.
pub const MASTERY_PCT: i64 = 15;
/// Books in one realm above this count each add `BOOK_PCT` to points of that realm.
pub const BOOK_BONUS_FROM: i64 = 8;
/// Percent added to research points per book from `BOOK_BONUS_FROM` on.
pub const BOOK_PCT: i64 = 10;

/// Whether a wizard_trait option is set on the wizard.
fn wizard_trait(wizard: &Wizard, key: &str) -> bool {
    matches!(
        wizard.options.get(key),
        Some(mysteries_core::options::OptionValue::Bool(true))
    )
}

/// `spell.researchCost`: the spell's research cost. Never reduced.
pub const RESEARCH_COST: StatId = StatId(232);
/// `spell.researchPoints`: the points the spell gets this turn, bonuses included.
pub const RESEARCH_POINTS: StatId = StatId(233);
/// The group that sums every research point bonus.
pub const RESEARCH_BONUS: GroupId = GroupId(233);

/// The spell's own research cost (base phase of `RESEARCH_COST`).
pub const RESEARCH_BASE: ContentId = ContentId(36);
/// The turn's research income for the spell (base phase of `RESEARCH_POINTS`).
pub const RESEARCH_INCOME: ContentId = ContentId(38);
/// Books in the spell's realm above the threshold (research point bonus).
pub const RESEARCH_BOOKS: ContentId = ContentId(39);
/// WizardTrait bonuses to research points, one content ID each (labelled by the wizard_trait record).
pub const RESEARCH_LOREMASTER: ContentId = ContentId(40);
pub const RESEARCH_RUNEMASTER: ContentId = ContentId(41);
/// The realm masteries, in the order of `MASTERIES`.
pub const RESEARCH_MASTERIES: [ContentId; 3] = [ContentId(42), ContentId(43), ContentId(44)];

/// Label of the book bonus in the explain traces.
pub const BOOKS_LABEL: &str = "core:research.books";

/// One research point bonus that applies to a spell.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ResearchBonus {
    /// The content ID the explain trace names the bonus by.
    pub content: ContentId,
    /// The wizard_trait record ID, or the books label for the book bonus.
    pub label: String,
    /// Percent added to the points.
    pub pct: i64,
}

/// Every research point bonus for `spell` that the wizard has, in a fixed order.
pub fn research_bonuses(wizard: &Wizard, spell: &SpellSpec) -> Vec<ResearchBonus> {
    let mut out = Vec::new();
    let mut add = |content: ContentId, label: &str, pct: i64| {
        out.push(ResearchBonus {
            content,
            label: String::from(label),
            pct,
        });
    };
    if wizard_trait(wizard, LOREMASTER_WIZARD_TRAIT) {
        add(RESEARCH_LOREMASTER, LOREMASTER_WIZARD_TRAIT, LOREMASTER_PCT);
    }
    if spell.realm == ARCANE_REALM && wizard_trait(wizard, RUNEMASTER_WIZARD_TRAIT) {
        add(RESEARCH_RUNEMASTER, RUNEMASTER_WIZARD_TRAIT, RUNEMASTER_PCT);
    }
    if let Some(index) = MASTERIES
        .iter()
        .position(|(realm, _)| *realm == spell.realm)
    {
        let key = MASTERIES[index].1;
        if wizard_trait(wizard, key) {
            add(RESEARCH_MASTERIES[index], key, MASTERY_PCT);
        }
    }
    let books = wizard.realm_books.get(&spell.realm).copied().unwrap_or(0);
    if books >= BOOK_BONUS_FROM {
        let pct = (books - BOOK_BONUS_FROM + 1) * BOOK_PCT;
        add(RESEARCH_BOOKS, BOOKS_LABEL, pct);
    }
    out
}

/// The research bonus in whole percent for `spell`: every applicable member summed.
/// Book bonus: from the 8th book of the spell's realm, +10 per book (8 books give +10).
pub fn research_bonus_pct(wizard: &Wizard, spell: &SpellSpec) -> i64 {
    research_bonuses(wizard, spell).iter().map(|b| b.pct).sum()
}

/// Defines the research stats and the labels of their built-in sources. Both stats
/// are unbounded. The bonuses are one summed group, so the explain shows the group's total.
pub fn define_research_stats(rules: &mut Rules) -> Result<(), RulesError> {
    rules.define_group(RESEARCH_BONUS, Aggregate::Sum)?;
    let stat = |id| StatDef {
        id,
        ctx: CtxShape::Global,
        base: |_, _| Fx::ZERO,
        round: Rounding::Trunc,
        clamp: None,
    };
    rules.define_stat(stat(RESEARCH_COST))?;
    rules.define_stat(stat(RESEARCH_POINTS))?;
    let mut labels: Vec<(ContentId, &str)> = alloc::vec![
        (RESEARCH_BASE, "core:research.cost"),
        (RESEARCH_INCOME, "core:research.income"),
        (RESEARCH_BOOKS, BOOKS_LABEL),
        (RESEARCH_LOREMASTER, LOREMASTER_WIZARD_TRAIT),
        (RESEARCH_RUNEMASTER, RUNEMASTER_WIZARD_TRAIT),
    ];
    for (content, (_, key)) in RESEARCH_MASTERIES.iter().zip(MASTERIES.iter()) {
        labels.push((*content, key));
    }
    for (content, key) in labels {
        rules.define_label(content, I18nKey(String::from(key)))?;
    }
    Ok(())
}

/// The context of `spell.researchCost`: the spell's record cost in the base phase, nothing else.
pub fn research_cost_ctx(cost: i64) -> StatCtx {
    let mut ctx = StatCtx::default();
    ctx.modifiers.push(Modifier {
        phase: Phase::Base,
        priority: 0,
        source: SourceRank(0),
        content: RESEARCH_BASE,
        entity: None,
        stat: RESEARCH_COST,
        op: Op::Add,
        operand: Fx::from_int(cost),
        round: None,
        group: None,
    });
    ctx
}

/// The context of `spell.researchPoints`: the turn's income (clamped at 0) in the base phase, then
/// one summed pct member per bonus in `bonuses`. The bonuses come from
/// [`research_bonuses`] for the wizard and spell being researched.
pub fn research_points_ctx(bonuses: &[ResearchBonus], income: i64) -> StatCtx {
    let mut ctx = StatCtx::default();
    ctx.modifiers.push(Modifier {
        phase: Phase::Base,
        priority: 0,
        source: SourceRank(0),
        content: RESEARCH_INCOME,
        entity: None,
        stat: RESEARCH_POINTS,
        op: Op::Add,
        operand: Fx::from_int(income.max(0)),
        round: None,
        group: None,
    });
    for bonus in bonuses {
        ctx.modifiers.push(Modifier {
            phase: Phase::Pct,
            priority: 0,
            source: SourceRank(0),
            content: bonus.content,
            entity: None,
            stat: RESEARCH_POINTS,
            op: Op::Pct,
            operand: Fx::from_int(bonus.pct),
            round: None,
            group: Some(RESEARCH_BONUS),
        });
    }
    ctx
}

/// Research points with a bonus: `points + trunc(points × pct / 100)`. `None` on
/// overflow.
pub fn points_with_bonus(points: i64, pct: i64) -> Option<i64> {
    let extra = points.checked_mul(pct)? / 100;
    points.checked_add(extra)
}

/// The spells a wizard may be offered now (MAG-04, design): each realm contributes all its
/// learnable spells that are unknown, unoffered and researchable, at the lowest rarity among
/// them. The result is in realm ID order, then spell ID order.
fn candidates(
    spells: &SpellCatalogue,
    learnable: &BTreeSet<String>,
    known: &BTreeSet<String>,
    offered: &BTreeSet<String>,
) -> Vec<String> {
    let mut by_realm: BTreeMap<&str, Vec<&SpellSpec>> = BTreeMap::new();
    for id in learnable {
        if known.contains(id) || offered.contains(id) {
            continue;
        }
        let Some(spell) = spells.spell(id) else {
            continue;
        };
        if spell.research_cost.is_none() {
            continue;
        }
        by_realm
            .entry(spell.realm.as_str())
            .or_default()
            .push(spell);
    }
    let mut out = Vec::new();
    for list in by_realm.values() {
        let Some(lowest) = list.iter().map(|s| s.rarity).min() else {
            continue;
        };
        out.extend(
            list.iter()
                .filter(|s| s.rarity == lowest)
                .map(|s| s.id.clone()),
        );
    }
    out
}

fn wizard_row(tx: &Tx, wizard: WizardId) -> Result<Wizard, Reject> {
    tx.state()
        .wizards
        .get(&wizard)
        .cloned()
        .ok_or(Reject::UnknownWizard(wizard.0))
}

/// Adds `spell` to the wizard's known spells, whatever the source: research, a site
/// reward, a trade or conquest. Returns `Ok(false)` and writes nothing if it is already known.
/// Learning it removes it from the offered list and drops research progress on it.
/// It is a core-side helper, not a command: it writes through the caller's `Tx`.
pub fn learn_spell(
    tx: &mut Tx,
    wizard: WizardId,
    spell: &str,
    research_cost: Option<i64>,
) -> Result<bool, Reject> {
    let row = wizard_row(tx, wizard)?;
    if row.known.contains(spell) {
        return Ok(false);
    }
    let mut known = row.known.clone();
    known.insert(String::from(spell));
    let mut writer = WizardWriter::new(tx, wizard);
    writer.set_known(known);
    if row.offered.contains(spell) {
        let mut offered = row.offered.clone();
        offered.remove(spell);
        writer.set_offered(offered);
    }
    if row.researching.as_deref() == Some(spell) {
        writer.set_researching(None);
        writer.set_research_spent(0);
    }
    // design: each learned spell adds half its research cost to the ultimate spell's cut.
    if let Some(cost) = research_cost {
        add_ultimate_cut(tx, wizard, cost / 2);
    }
    Ok(true)
}

/// The RNG stream a site spell reward draws from, keyed by the wizard.
pub const SITE_SPELL_STREAM: &str = "siteSpell";
/// The rule that pays the spell rewards of freshly cleared sites.
pub const SITE_SPELL_RULE: &str = "core:siteSpell";
/// The site component naming the wizard owed the site's spell rewards; removed once paid.
pub const SPELL_CLAIM_KEY: &str = "core:component/spell-claim";
/// Arcane reward draws and the Arcane spells they range over.
const ARCANE_DRAWS: u32 = 40;
const ARCANE_RANGE: usize = 11;

/// Draws and learns the spell a site reward of `rarity` (1 common .. 4 very rare) gives
///. Returns the spell learned, or `None` when every eligible realm gives nothing.
pub fn site_spell_reward(
    tx: &mut Tx,
    spells: &SpellCatalogue,
    wizard: WizardId,
    rarity: u32,
) -> Result<Option<String>, Reject> {
    let row = wizard_row(tx, wizard)?;
    let mut realms: Vec<(String, u32)> = books_of(&row).into_iter().collect();
    if !realms.iter().any(|(r, _)| r == ARCANE_REALM) {
        realms.push((String::from(ARCANE_REALM), 0));
    }
    let key = u64::from(wizard.0);
    let base = usize::try_from(rarity.max(1) - 1).unwrap_or(0);
    while !realms.is_empty() {
        let sides = u32::try_from(realms.len()).map_err(|_| Reject::Overflow)?;
        let at = tx.draw_die(SITE_SPELL_STREAM, key, sides) as usize - 1;
        let (realm, books) = realms.remove(at);
        let known = tx.state().wizards.get(&wizard).map(|w| w.known.clone());
        let known = known.ok_or(Reject::UnknownWizard(wizard.0))?;
        let mut found: Option<&SpellSpec> = None;
        if realm == ARCANE_REALM {
            let list: Vec<&SpellSpec> = spells
                .realm_spells(ARCANE_REALM)
                .into_iter()
                .filter(|s| s.id != ULTIMATE_SPELL)
                .take(ARCANE_RANGE)
                .collect();
            for _ in 0..ARCANE_DRAWS {
                if list.is_empty() {
                    break;
                }
                let sides = u32::try_from(list.len()).map_err(|_| Reject::Overflow)?;
                let pick = list[tx.draw_die(SITE_SPELL_STREAM, key, sides) as usize - 1];
                if !known.contains(&pick.id) {
                    found = Some(pick);
                    break;
                }
            }
        } else {
            let cap = match books {
                0 | 1 => 2,
                2 => 3,
                _ => 4,
            };
            for k in 0..4 {
                let tier = crate::spells::Rarity::ALL[(base + k) % cap];
                let list = spells.tier(&realm, tier);
                if list.is_empty() {
                    continue;
                }
                let sides = u32::try_from(list.len()).map_err(|_| Reject::Overflow)?;
                let start = tx.draw_die(SITE_SPELL_STREAM, key, sides) as usize - 1;
                found = (0..list.len())
                    .map(|i| list[(start + i) % list.len()])
                    .find(|s| !known.contains(&s.id));
                if found.is_some() {
                    break;
                }
            }
        }
        if let Some(spell) = found {
            let id = spell.id.clone();
            learn_spell(tx, wizard, &id, spell.research_cost)?;
            return Ok(Some(id));
        }
    }
    Ok(None)
}

/// Pays the spell rewards of every cleared site that names a claimant.
fn pay_site_spells(tx: &mut Tx, spells: &SpellCatalogue) -> Result<(), Reject> {
    let owed: Vec<(mysteries_std::ids::SiteId, WizardId, u32)> = tx
        .state()
        .sites
        .iter()
        .filter_map(|(id, s)| {
            let Some(mysteries_std::value::Value::Int(w)) = s.c.get(SPELL_CLAIM_KEY) else {
                return None;
            };
            let rarities = crate::encounter_sites::spell_rarities(s);
            Some(
                rarities
                    .into_iter()
                    .map(|r| (*id, WizardId(u32::try_from(*w).unwrap_or(0)), r))
                    .collect::<Vec<_>>(),
            )
        })
        .flatten()
        .collect();
    let mut sites: Vec<mysteries_std::ids::SiteId> = owed.iter().map(|(id, _, _)| *id).collect();
    sites.dedup();
    for (_, wizard, rarity) in owed {
        site_spell_reward(tx, spells, wizard, rarity)?;
    }
    for id in sites {
        tx.update::<mysteries_core::state::Site, _>(&id, |row| {
            row.c.remove(SPELL_CLAIM_KEY);
        });
    }
    Ok(())
}

/// The site component naming the wizard owed the site's wizard_trait reward; removed once paid.
pub const WIZARD_TRAIT_CLAIM_KEY: &str = "core:component/wizard_trait-claim";
/// The rule that pays the wizard_trait rewards of freshly cleared sites.
pub const SITE_WIZARD_TRAIT_RULE: &str = "core:siteWizardTrait";
/// The RNG stream a wizard_trait reward draws from, keyed by the wizard.
pub const SITE_WIZARD_TRAIT_STREAM: &str = "siteWizardTrait";
/// The wizard_trait a site reward never gives.
pub const LUNARIAS_WIZARD_TRAIT: &str = "core:wizardTrait/lunarias";
/// Uniform draws a wizard_trait reward makes before it gives nothing.
const WIZARD_TRAIT_DRAWS: u32 = 100;

/// Gives the wizard the wizard_traits of a site reward worth `picks` picks: each pick makes
/// up to 100 uniform draws among `wizard_traits` (ID, picks). A draw is taken if the wizard lacks it,
/// it is not Lunarias, and it costs one pick, or two picks as the first pick of a 2-pick reward,
/// which ends the reward. Each given wizard_trait is written as the wizard's option the wizard_trait's
/// effects read. A pick with no taken draw ends the reward. Returns the wizard_traits given.
pub fn site_wizard_trait_reward(
    tx: &mut Tx,
    wizard_traits: &[(String, u32)],
    wizard: WizardId,
    picks: u32,
) -> Result<Vec<String>, Reject> {
    let mut given = Vec::new();
    if wizard_traits.is_empty() {
        return Ok(given);
    }
    let sides = u32::try_from(wizard_traits.len()).map_err(|_| Reject::Overflow)?;
    let key = u64::from(wizard.0);
    for pick in 0..picks {
        let mut taken: Option<(String, u32)> = None;
        for _ in 0..WIZARD_TRAIT_DRAWS {
            let at = tx.draw_die(SITE_WIZARD_TRAIT_STREAM, key, sides) as usize - 1;
            let (id, cost) = &wizard_traits[at];
            let held = matches!(
                wizard_row(tx, wizard)?.options.get(id),
                Some(mysteries_core::options::OptionValue::Bool(true))
            );
            let allowed = *cost == 1 || (*cost == 2 && pick == 0 && picks == 2);
            if held || id == LUNARIAS_WIZARD_TRAIT || !allowed {
                continue;
            }
            taken = Some((id.clone(), *cost));
            break;
        }
        let Some((id, cost)) = taken else {
            break;
        };
        WizardWriter::new(tx, wizard)
            .set_option(id.clone(), mysteries_core::options::OptionValue::Bool(true));
        given.push(id);
        if cost == 2 {
            break;
        }
    }
    Ok(given)
}

/// Pays the wizard_trait rewards of every cleared site that names a claimant. The pick
/// count is the site's `WizardTrait` reward (1 when absent).
fn pay_site_wizard_traits(tx: &mut Tx, wizard_traits: &[(String, u32)]) -> Result<(), Reject> {
    let owed: Vec<(mysteries_std::ids::SiteId, WizardId, u32)> = tx
        .state()
        .sites
        .iter()
        .filter_map(|(id, s)| match s.c.get(WIZARD_TRAIT_CLAIM_KEY) {
            Some(mysteries_std::value::Value::Int(w)) => {
                let picks =
                    s.c.get(crate::encounter_sites::TREASURE_KEY)
                        .map(crate::encounter_sites::wizard_trait_picks)
                        .unwrap_or(1);
                Some((*id, WizardId(u32::try_from(*w).unwrap_or(0)), picks))
            }
            _ => None,
        })
        .collect();
    for (_, wizard, picks) in &owed {
        site_wizard_trait_reward(tx, wizard_traits, *wizard, *picks)?;
    }
    for (id, _, _) in owed {
        tx.update::<mysteries_core::state::Site, _>(&id, |row| {
            row.c.remove(WIZARD_TRAIT_CLAIM_KEY);
        });
    }
    Ok(())
}

/// Fills the offered list up to `OFFER_SIZE`. Each slot takes one uniform draw from
/// the wizard's research stream, and the candidates are rebuilt after each draw. Does
/// nothing while the wizard researches a spell.
pub fn refill_offers(tx: &mut Tx, spells: &SpellCatalogue, wizard: WizardId) -> Result<(), Reject> {
    let row = wizard_row(tx, wizard)?;
    if row.researching.is_some() {
        return Ok(());
    }
    let mut offered = row.offered.clone();
    while offered.len() < OFFER_SIZE {
        let pool = candidates(spells, &row.learnable, &row.known, &offered);
        if pool.is_empty() {
            break;
        }
        let sides = u32::try_from(pool.len()).map_err(|_| Reject::Overflow)?;
        let pick = tx.draw_die(RESEARCH_STREAM, u64::from(wizard.0), sides) as usize - 1;
        offered.insert(pool[pick].clone());
    }
    // The ultimate spell takes one empty slot once the other spells run out (MAG-18, design).
    if offered.len() < OFFER_SIZE
        && !row.known.contains(ULTIMATE_SPELL)
        && spells
            .spell(ULTIMATE_SPELL)
            .is_some_and(|s| s.research_cost.is_some())
    {
        offered.insert(String::from(ULTIMATE_SPELL));
    }
    if offered != row.offered {
        WizardWriter::new(tx, wizard).set_offered(offered);
    }
    Ok(())
}

/// The wizard's offered spells sorted by turns to research, as a query: the
/// stored `offered` set is not changed. Turns are the cost still to pay, `cost - spent`, over the
/// points per turn with the wizard's bonuses, rounded up. `income` is the turn's research income
/// the caller computes (the power phase's share, buildings and heroes). A spell whose points are
/// zero sorts after every other, by its remaining cost. Ties keep the ID order of `offered`.
pub fn offered_by_turns(
    s: &GameState,
    spells: &SpellCatalogue,
    wizard: WizardId,
    income: i64,
) -> Result<Vec<String>, Reject> {
    let Some(row) = s.wizards.get(&wizard) else {
        return Ok(Vec::new());
    };
    let cut = ultimate_cut(s, wizard);
    let mut keyed: Vec<((u8, i64, i64), String)> = Vec::new();
    for id in &row.offered {
        let Some(spec) = spells.spell(id) else {
            continue;
        };
        let Some(base) = spec.research_cost else {
            continue;
        };
        let cost = research_cost_of(row, cut, id, base);
        let remaining = cost.saturating_sub(row.research_spent).max(0);
        let points = points_with_bonus(income.max(0), research_bonus_pct(row, spec))
            .ok_or(Reject::Overflow)?;
        let key = if points > 0 {
            // Ceiling division: a partial turn still takes a turn.
            (0, remaining.saturating_add(points - 1) / points, remaining)
        } else {
            (1, 0, remaining)
        };
        keyed.push((key, id.clone()));
    }
    keyed.sort_by_key(|(key, _)| *key);
    Ok(keyed.into_iter().map(|(_, id)| id).collect())
}

/// The research phase (ECO-11, design) for every wizard, in `wizard_order`. Points banked by the power
/// phase go into the picked spell with its bonus; the spell is learned when its progress reaches
/// the cost. Banked points with no spell picked are lost. Then the offered list is refilled, and a
/// wizard with offers and no pick gets `ResearchPickRequired` (owner only). The phase never waits
/// for the pick.
pub fn research_phase(tx: &mut Tx, spells: &SpellCatalogue) -> Result<PhaseEvents, Reject> {
    let mut events: PhaseEvents = Vec::new();
    for id in wizard_order(tx, "research") {
        let row = wizard_row(tx, id)?;
        let points = row.research;
        WizardWriter::new(tx, id).set_research(0);
        if let Some(name) = row.researching.as_deref() {
            if let Some(spec) = spells.spell(name) {
                if let Some(base) = spec.research_cost {
                    let cost = research_cost_of(&row, ultimate_cut(tx.state(), id), name, base);
                    let gained = points_with_bonus(points, research_bonus_pct(&row, spec))
                        .ok_or(Reject::Overflow)?;
                    let spent = row
                        .research_spent
                        .checked_add(gained)
                        .ok_or(Reject::Overflow)?;
                    if spent >= cost {
                        learn_spell(tx, id, name, spec.research_cost)?;
                    } else {
                        WizardWriter::new(tx, id).set_research_spent(spent);
                    }
                }
            }
        }
        refill_offers(tx, spells, id)?;
        let after = wizard_row(tx, id)?;
        if after.researching.is_none() && !after.offered.is_empty() {
            events.push((
                EventKind::ResearchPickRequired { wizard: id.0 },
                Visibility::Owner(id),
            ));
        }
    }
    Ok(events)
}

/// The books of a wizard row per realm, as the spell rules read them.
fn books_of(row: &Wizard) -> BTreeMap<String, u32> {
    row.realm_books
        .iter()
        .filter(|(_, n)| **n > 0)
        .map(|(realm, n)| (realm.clone(), u32::try_from(*n).unwrap_or(u32::MAX)))
        .collect()
}

/// Arcane spells researchable by every wizard (MAG-02): all Arcane spells except the Spell of
/// Mastery (which enters offers only once fewer than 8 other spells remain, `refill_offers`).
fn arcane_learnable(spells: &SpellCatalogue) -> Vec<String> {
    spells
        .realm_spells(ARCANE_REALM)
        .into_iter()
        .filter(|s| s.id != ULTIMATE_SPELL && s.research_cost.is_some())
        .map(|s| s.id.clone())
        .collect()
}

/// Draws the learnable pool of every wizard that has books and no pool yet (MAG-02, design),
/// from the wizard's `spellPool` stream; a wizard with a pool gets it grown to its books. The starting picks are the wizard's known spells, as
/// `SetStartingSpells` wrote them, and must fit the books (SET-11). A wizard already holding a
/// pool is only grown, so the rule is safe to run once per wizard in setup.
pub fn draw_pools(tx: &mut Tx, spells: &SpellCatalogue) -> Result<(), Reject> {
    let arcane = arcane_learnable(spells);
    let ids: Vec<WizardId> = tx.state().wizards.iter().map(|(id, _)| *id).collect();
    for id in ids {
        let row = wizard_row(tx, id)?;
        let books = books_of(&row);
        if books.is_empty() && arcane.is_empty() {
            continue;
        }
        if !row.learnable.is_empty() {
            // A book gained since the pool was drawn grows it (WLD-37, design); a pool that
            // already holds its rows' counts adds nothing.
            let mut pool = row.learnable.clone();
            pool.extend(arcane.iter().cloned());
            for (realm, &n) in &books {
                let added = spells
                    .extend_pool(realm, n, &pool, &mut |sides| {
                        tx.draw_die(POOL_STREAM, u64::from(id.0), sides)
                    })
                    .map_err(|e| Reject::SpellPool(alloc::format!("{e:?}")))?;
                pool.extend(added);
            }
            if pool != row.learnable {
                WizardWriter::new(tx, id).set_learnable(pool);
            }
            refill_offers(tx, spells, id)?;
            continue;
        }
        // WizardTrait-granted starting spells (e.g. Artificer's Enchant Item / Forge Relic) and
        // Magic Spirit (known by every wizard from the start, design docs)
        // bypass book-count checks in `check_starting` even when their realm has no books.
        let mut granted: BTreeSet<String> = BTreeSet::new();
        for (key, val) in &row.options {
            if matches!(val, mysteries_core::options::OptionValue::Bool(true)) {
                for sp in spells.wizard_trait_start_spells(key) {
                    granted.insert(sp.clone());
                }
            }
        }
        const MAGIC_SPIRIT: &str = "core:spell/magic-spirit";
        let mut known = row.known.clone();
        if spells.spell(MAGIC_SPIRIT).is_some() {
            granted.insert(MAGIC_SPIRIT.into());
            if known.insert(MAGIC_SPIRIT.into()) {
                WizardWriter::new(tx, id).set_known(known.clone());
            }
        }
        let picks: Vec<String> = known
            .iter()
            .filter(|sp| !granted.contains(*sp))
            .cloned()
            .collect();
        let mut pool: BTreeSet<String> = spells
            .learnable_pool_with(&books, &picks, &mut |sides| {
                tx.draw_die(POOL_STREAM, u64::from(id.0), sides)
            })
            .map_err(|e| Reject::SpellPool(alloc::format!("{e:?}")))?
            .into_iter()
            .collect();
        pool.extend(arcane.iter().cloned());
        pool.extend(
            granted
                .into_iter()
                .filter(|sp| spells.spell(sp).is_some_and(|s| s.research_cost.is_some())),
        );
        WizardWriter::new(tx, id).set_learnable(pool);
        refill_offers(tx, spells, id)?;
    }
    Ok(())
}

/// Registers the research phase on `rules`, over the spell catalogue of the content load, and the
/// setup rule that draws the learnable pools (`SetStartingSpells`).
pub fn register(rules: &mut PhaseRules, spells: Arc<SpellCatalogue>) {
    let pools = Arc::clone(&spells);
    rules.register(mysteries_core::handler::SPELL_POOL_RULE, move |tx| {
        draw_pools(tx, &pools)
    });
    let sites = Arc::clone(&spells);
    rules.register(SITE_SPELL_RULE, move |tx| pay_site_spells(tx, &sites));
    rules.register_events(RESEARCH, move |tx| research_phase(tx, &spells));
}

/// Registers the wizard_trait reward rule over the wizard_trait catalogue (`ID`, picks) of the content load.
pub fn register_wizard_traits(rules: &mut PhaseRules, wizard_traits: Arc<Vec<(String, u32)>>) {
    rules.register(SITE_WIZARD_TRAIT_RULE, move |tx| pay_site_wizard_traits(tx, &wizard_traits));
}

/// Installs the wizard_trait reward rule on `state` from the content's wizard_trait list.
pub fn install_wizard_traits(state: &mut GameState, wizard_traits: Vec<(String, u32)>) {
    register_wizard_traits(state.phase_rules_mut(), Arc::new(wizard_traits));
}

/// Installs the research phase on `state` (not yet named by a pipeline; see the T-081 report).
pub fn install(state: &mut GameState, spells: SpellCatalogue) {
    register(state.phase_rules_mut(), Arc::new(spells));
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::spells::{RankRow, Rarity, SpellContent};
    use alloc::vec;
    use mysteries_core::state::RuleProfile;
    use mysteries_std::ids::SeatId;

    fn spell(id: &str, realm: &str, rarity: Rarity, cost: Option<i64>) -> SpellSpec {
        SpellSpec {
            category: String::new(),
            id: String::from(id),
            realm: String::from(realm),
            rarity,
            research_cost: cost,
            overland_cost: None,
            target: None,
            global: false,
            enchantment: false,
            upkeep: None,
        }
    }

    fn catalogue() -> SpellCatalogue {
        SpellCatalogue::new(SpellContent {
            spells: vec![
                spell("life/c1", "core:realm/life", Rarity::Common, Some(20)),
                spell("life/c2", "core:realm/life", Rarity::Common, Some(30)),
                spell("life/u1", "core:realm/life", Rarity::Uncommon, Some(300)),
                spell("death/c1", "core:realm/death", Rarity::Common, Some(40)),
                spell("death/x", "core:realm/death", Rarity::Common, None),
                spell("arc/c1", ARCANE_REALM, Rarity::Common, Some(25)),
            ],
            rows: vec![RankRow {
                books: 1,
                counts: [2, 1, 0, 0],
                starts: [0; 4],
            }],
        })
        .unwrap()
    }

    fn blank_wizard() -> Wizard {
        Wizard {
            gold: 0,
            power: 0,
            mana: 0,
            research: 0,
            skill_points: 0,
            split: Default::default(),
            seat: SeatId(0),
            rule_profile: RuleProfile::Human,
            options: Default::default(),
            fame: 0,
            books: 0,
            realm_books: Default::default(),
            learnable: Default::default(),
            known: Default::default(),
            researching: None,
            research_spent: 0,
            offered: Default::default(),
            personality: None,
            relations: Default::default(),
            casting: None,
            cast_spent: 0,
        }
    }

    fn set(names: &[&str]) -> BTreeSet<String> {
        names.iter().map(|s| String::from(*s)).collect()
    }

    #[test]
    fn bonus_adds_loremaster_and_book_steps() {
        // design: a Loremaster adds 25; 9 Life books add (9 - 8 + 1) * 10 = 20.
        let mut w = blank_wizard();
        w.options.insert(
            String::from(LOREMASTER_WIZARD_TRAIT),
            mysteries_core::options::OptionValue::Bool(true),
        );
        let life = spell("life/c1", "core:realm/life", Rarity::Common, Some(20));
        assert_eq!(research_bonus_pct(&w, &life), 25);
        w.realm_books.insert(String::from("core:realm/life"), 9);
        assert_eq!(research_bonus_pct(&w, &life), 45);
        w.realm_books.insert(String::from("core:realm/life"), 7);
        assert_eq!(research_bonus_pct(&w, &life), 25);
    }

    #[test]
    fn mastery_and_runemaster_apply_to_their_realm_only() {
        let mut w = blank_wizard();
        w.options.insert(
            String::from(RUNEMASTER_WIZARD_TRAIT),
            mysteries_core::options::OptionValue::Bool(true),
        );
        let arcane = spell("arc/c1", ARCANE_REALM, Rarity::Common, Some(25));
        let life = spell("life/c1", "core:realm/life", Rarity::Common, Some(20));
        assert_eq!(research_bonus_pct(&w, &arcane), 25);
        assert_eq!(research_bonus_pct(&w, &life), 0);
    }

    #[test]
    fn points_with_bonus_truncates() {
        assert_eq!(points_with_bonus(10, 15), Some(11));
        assert_eq!(points_with_bonus(7, 25), Some(8));
        assert_eq!(points_with_bonus(i64::MAX, 100), None);
    }

    #[test]
    fn candidates_take_each_realms_lowest_rarity_and_skip_known_or_offered() {
        // MAG-04: life has commons left; death's rare-cost spell is not researchable.
        let cat = catalogue();
        let learnable = set(&[
            "life/c1", "life/c2", "life/u1", "death/c1", "death/x", "arc/c1",
        ]);
        let got = candidates(&cat, &learnable, &BTreeSet::new(), &BTreeSet::new());
        assert_eq!(got, vec!["arc/c1", "death/c1", "life/c1", "life/c2"]);
        let known = set(&["life/c1", "life/c2"]);
        let got = candidates(&cat, &learnable, &known, &BTreeSet::new());
        assert_eq!(got, vec!["arc/c1", "death/c1", "life/u1"]);
    }
}
