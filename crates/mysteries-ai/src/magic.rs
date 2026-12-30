//! Core AI magic and diplomacy initiative (T-101, T-101a; architecture §8; AI-02, DIP-04,
//! DIP-06).
//!
//! Pure over the AI's seat view and a [`MagicProfile`] (the `aiProfile` record's `magic` and
//! `initiative` blocks joined with the spell records): the research pick by category priority, the
//! overland cast by category priority with curses on hostile wizards first, the answers to target
//! and offer decisions, and treaty proposals to human wizards. Every command is checked on a
//! what-if fork first, except a proposal, which needs the host's contact table.

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::string::String;
use alloc::vec::Vec;

use mysteries_core::cities::owner_of;
use mysteries_core::diplomacy::{
    at_war, status, DiploOffer, DiploTerms, TREATY_ALLIANCE, TREATY_NONE, TREATY_PACT,
};
use mysteries_core::items::vault_of;
use mysteries_core::state::{Decision, GameState, RuleProfile, TargetRef, Wizard};
use mysteries_core::targeting::{self, Reach, TargetKind, TargetRule};
use mysteries_core::{Command, EventKind};
use mysteries_rules_core::ai_magic::MagicProfile;
use mysteries_rules_core::combat::HERO;
use mysteries_rules_core::offers::OFFER_PRICE;
use mysteries_rules_core::research::ULTIMATE_SPELL;
use mysteries_std::ids::{UnitId, WizardId};
use mysteries_std::value::Value;

use crate::military::unit_strength;
use crate::{AiView, Budget};

/// What the planner remembers between calls: casts that finished or were stopped, and when it last
/// proposed to each human.
#[derive(Clone, Debug, Default)]
pub struct MagicMemory {
    /// Spells whose cast finished (a `once` spell is not cast again).
    pub done: BTreeSet<String>,
    /// Number of times each spell finished casting.
    pub cast_counts: BTreeMap<String, u32>,
    /// Casts that ended without a spell, by spell: two strikes and the spell is left alone.
    pub failed: BTreeMap<String, u32>,
    /// The curses cast so far, as (spell, target answer): a curse is not cast twice on one target.
    pub cursed: BTreeSet<(String, String)>,
    /// Own targets enchanted so far, as (spell, target answer): an enchantment is not cast twice
    /// on one target even when the seat view omits own enchantments.
    pub enchanted: BTreeSet<(String, String)>,
    /// The turn of the last proposal to each wizard.
    pub proposed: BTreeMap<WizardId, u32>,
    /// `(ally, enemy)` pairs for which `AskJoinWar` was already proposed, so `AiView` (which
    /// omits third-party relations) never repeats the proposal when they are already at war.
    pub asked_join_war: BTreeSet<(WizardId, WizardId)>,
    /// Tracks `(spell, cast_spent, last_progress_turn)` to detect stalled overland casts.
    pub cast_progress: Option<(String, i64, u32)>,
}

impl MagicMemory {
    /// Reads the seat's own cast results from an event batch.
    pub fn note(&mut self, me: Option<WizardId>, events: &[mysteries_core::Event]) {
        let Some(me) = me else {
            return;
        };
        for e in events {
            match &e.kind {
                EventKind::SpellCastDone { wizard, spell } if *wizard == me.0 => {
                    self.done.insert(spell.clone());
                }
                EventKind::SpellCastCancelled { wizard, spell, .. }
                | EventKind::SpellCountered { wizard, spell, .. }
                    if *wizard == me.0 =>
                {
                    *self.failed.entry(spell.clone()).or_default() += 1;
                }
                _ => {}
            }
        }
    }
}

/// The research pick: the offered spell whose category stands first in the profile's research list,
/// the cheapest first among equals, the ID last.
pub fn next_research(
    view: &AiView,
    wizard: WizardId,
    p: &MagicProfile,
    budget: &mut Budget,
) -> Option<Command> {
    let row = view.state().wizards.get(&wizard)?;
    if row.researching.is_some() || row.offered.is_empty() || !budget.spend(1) {
        return None;
    }
    let spell = row.offered.iter().min_by_key(|id| {
        (
            p.research_rank.get(*id).copied().unwrap_or(u32::MAX),
            p.research_cost.get(*id).copied().unwrap_or(i64::MAX),
            (*id).clone(),
        )
    })?;
    let cmd = Command::ResearchPick {
        wizard: wizard.0,
        spell: spell.clone(),
    };
    view.check(&cmd).is_ok().then_some(cmd)
}

/// All legal answers to a target prompt for a spell with `rule`, ordered from best to worst.
#[allow(clippy::too_many_arguments)]
fn choose_targets(
    s: &GameState,
    me: WizardId,
    spell: &str,
    rule: TargetRule,
    curse: bool,
    hostile: &dyn Fn(WizardId) -> u8,
    min_hostility: u8,
    skip: &dyn Fn(&str) -> bool,
) -> Vec<String> {
    let foe =
        |w: Option<WizardId>| w.is_some_and(|w| w != me && hostile(w) >= min_hostility.max(1));
    let mut options: Vec<String> = Vec::new();
    match rule.kind {
        TargetKind::Unit if curse => options.extend(
            s.units
                .iter()
                .filter(|(_, u)| foe(u.owner))
                .map(|(id, _)| alloc::format!("unit:{}", id.0)),
        ),
        TargetKind::Unit if rule.reach != Reach::Enemy => {
            let mut units: Vec<(i64, UnitId, String)> = s
                .units
                .iter()
                .filter_map(|(id, u)| {
                    let opt = alloc::format!("unit:{}", id.0);
                    let fallback_ok = s.phase_rules().spell_target_check(spell).is_some()
                        || (spell != "core:spell/lycanthropy"
                            && spell != "core:spell/black-channels")
                        || mysteries_rules_core::overland_spells::is_normal_unit(s, u);
                    (u.owner == Some(me)
                        && !skip(&opt)
                        && fallback_ok
                        && targeting::is_valid_spell_target(
                            s,
                            me,
                            spell,
                            rule,
                            !spell.is_empty(),
                            &opt,
                        ))
                    .then(|| (unit_strength(s, u), *id, opt))
                })
                .collect();
            units.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| a.1.cmp(&b.1)));
            options.extend(units.into_iter().map(|(_, _, opt)| opt));
        }
        TargetKind::City if curse => options.extend(
            s.cities
                .iter()
                .filter(|(id, _)| foe(owner_of(s, id.0)))
                .map(|(id, _)| alloc::format!("city:{}", id.0)),
        ),
        TargetKind::City if rule.reach != Reach::Enemy => options.extend(
            s.cities
                .iter()
                .filter(|(id, _)| {
                    let opt = alloc::format!("city:{}", id.0);
                    owner_of(s, id.0) == Some(me) && !skip(&opt)
                })
                .map(|(id, _)| alloc::format!("city:{}", id.0)),
        ),
        TargetKind::Wizard if curse => options.extend(
            s.wizards
                .iter()
                .filter(|(id, _)| foe(Some(**id)))
                .map(|(id, _)| alloc::format!("wizard:{}", id.0)),
        ),
        TargetKind::Wizard if rule.reach != Reach::Enemy => {
            options.push(alloc::format!("wizard:{}", me.0));
        }
        TargetKind::Enchantment => options.extend(
            s.enchantments
                .iter()
                .filter(|(_, e)| {
                    e.target == TargetRef::World
                        && (rule.reach != Reach::Enemy || foe(Some(e.caster)))
                })
                .map(|(id, _)| alloc::format!("enchantment:{}", id.0)),
        ),
        _ => {}
    }
    options
        .into_iter()
        .filter(|o| {
            !skip(o) && targeting::is_valid_spell_target(s, me, spell, rule, !spell.is_empty(), o)
        })
        .collect()
}

/// The legal answer to a target prompt for a spell with `rule`, or `None` when the AI has no
/// target it wants. A curse goes against a wizard at `min_hostility` or above that the AI sees,
/// never twice on the same target (`skip` names the answers already used); anything else goes on
/// the AI's own un-enchanted units, cities or wizard.
#[allow(clippy::too_many_arguments)]
pub fn choose_target(
    s: &GameState,
    me: WizardId,
    spell: &str,
    rule: TargetRule,
    curse: bool,
    hostile: &dyn Fn(WizardId) -> u8,
    min_hostility: u8,
    skip: &dyn Fn(&str) -> bool,
) -> Option<String> {
    choose_targets(s, me, spell, rule, curse, hostile, min_hostility, skip)
        .into_iter()
        .next()
}

fn rule_of(p: &MagicProfile, spell: &str) -> Option<Option<TargetRule>> {
    match p.targets.get(spell) {
        None => Some(None),
        Some(text) => TargetRule::parse(text).map(Some),
    }
}

/// The overland cast: a curse on a hostile wizard when the AI knows one and sees a target, else the
/// best spell of the cast list it can pay for and has a target for.
pub fn next_cast(
    view: &AiView,
    wizard: WizardId,
    p: &MagicProfile,
    memory: &mut MagicMemory,
    hostile: &dyn Fn(WizardId) -> u8,
    budget: &mut Budget,
) -> Option<Command> {
    let s = view.state();
    let row = s.wizards.get(&wizard)?;
    let max_turns_u32 = if p.max_cast_turns == 0 {
        10
    } else {
        p.max_cast_turns
    };
    if let Some(casting) = &row.casting {
        let turn = view.turn();
        let stalled = match &mut memory.cast_progress {
            Some((sp, spent, last_turn)) if sp == casting => {
                if row.cast_spent > *spent {
                    *spent = row.cast_spent;
                    *last_turn = turn;
                    false
                } else {
                    turn.saturating_sub(*last_turn) >= max_turns_u32
                }
            }
            slot => {
                *slot = Some((casting.clone(), row.cast_spent, turn));
                false
            }
        };
        let is_return_spell = mysteries_core::conquest::is_banished(s, wizard)
            && mysteries_core::conquest::return_spell(s).as_deref() == Some(casting.as_str());
        if stalled && !is_return_spell && budget.spend(1) {
            let cmd = Command::SpellCancel { wizard: wizard.0 };
            if view.check(&cmd).is_ok() {
                memory.cast_progress = None;
                return Some(cmd);
            }
        }
        return None;
    }
    memory.cast_progress = None;
    if row.known.is_empty() {
        return None;
    }
    let skill = mysteries_core::magic::skill_of(row.skill_points).max(1);
    let max_turns = i64::from(max_turns_u32);
    let reserve = skill.clamp(10, 25);
    let emergency_budget = row.mana.saturating_add(skill.saturating_mul(max_turns));
    let reserve_budget = row
        .mana
        .saturating_sub(reserve)
        .saturating_add(skill.saturating_mul(max_turns));
    let owned_units = s
        .units
        .iter()
        .filter(|(_, u)| u.owner == Some(wizard))
        .count();
    let mut options: Vec<(u32, u32, u32, i64, &String, bool, i64)> = Vec::new();
    for spell in &row.known {
        let Some(cost) = p.cast_cost.get(spell).copied().filter(|c| *c > 0) else {
            continue;
        };
        let repeat_count = memory.cast_counts.get(spell).copied().unwrap_or(0);
        if row.mana <= 0
            || cost > emergency_budget
            || memory.failed.get(spell).copied().unwrap_or(0) >= 2
            || (p.once.contains(spell)
                && (memory.done.contains(spell)
                    || repeat_count >= 1
                    || s.enchantments
                        .iter()
                        .any(|(_, e)| e.caster == wizard && e.record == *spell)))
        {
            continue;
        }
        let is_melder_spell =
            spell == "core:spell/magic-spirit" || spell == "core:spell/guardian-spirit";
        let is_curse_only = p.curse_rank.contains_key(spell) && !p.cast_rank.contains_key(spell);
        if !p.once.contains(spell)
            && !is_melder_spell
            && !is_curse_only
            && (repeat_count >= 4 || (owned_units >= 40 && repeat_count >= 1))
        {
            continue;
        }
        if let Some(rank) = p.curse_rank.get(spell) {
            options.push((0, *rank, repeat_count, -cost, spell, true, cost));
        }
        if let Some(rank) = p.cast_rank.get(spell) {
            let eff_rank = rank.saturating_add(repeat_count.saturating_mul(2));
            options.push((1, eff_rank, repeat_count, -cost, spell, false, cost));
        }
    }
    options.sort();
    let melders = s
        .units
        .iter()
        .filter(|(_, u)| {
            u.owner == Some(wizard)
                && matches!(
                    u.c.get(&s.ruleset().unit_type_key),
                    Some(Value::Text(r)) if s.ruleset().nodes.melders.contains(r.as_str())
                )
        })
        .count();
    let unmelded_cleared = s
        .sites
        .iter()
        .filter(|(sid, site)| {
            let tile = mysteries_map::TileRef {
                plane: site.plane,
                x: site.x,
                y: site.y,
            };
            mysteries_core::node::node_at(s, tile).is_some()
                && mysteries_core::portal::is_cleared(site)
                && !mysteries_core::node::is_warped(s, **sid, site)
                && site.c.get(mysteries_core::state::OWNER)
                    != Some(&Value::Int(i64::from(wizard.0)))
        })
        .count();
    let melder_cap = unmelded_cleared.clamp(1, 2);
    if unmelded_cleared > 0 && melders == 0 {
        for entry in &mut options {
            if entry.0 == 1
                && (entry.4 == "core:spell/magic-spirit"
                    || entry.4 == "core:spell/guardian-spirit")
            {
                entry.1 = 0;
            } else if entry.0 == 1 {
                entry.1 = entry.1.saturating_add(1);
            }
        }
        options.sort();
    }
    for (_, _, _, _, spell, curse, cost) in options {
        let urgent_melder = unmelded_cleared > 0
            && melders == 0
            && (spell == "core:spell/magic-spirit" || spell == "core:spell/guardian-spirit");
        if !curse
            && !urgent_melder
            && (row.mana < reserve.saturating_add(cost.min(skill)) || cost > reserve_budget)
        {
            continue;
        }
        if (spell == "core:spell/magic-spirit" || spell == "core:spell/guardian-spirit")
            && melders >= melder_cap
        {
            continue;
        }
        if s.enchantments
            .iter()
            .any(|(_, e)| e.target == TargetRef::World && e.caster == wizard && e.record == *spell)
        {
            continue;
        }
        if !budget.spend(1) {
            return None;
        }
        if let Some(rule) = rule_of(p, spell)? {
            let used = |o: &str| {
                let key = (spell.clone(), String::from(o));
                memory.cursed.contains(&key) || memory.enchanted.contains(&key)
            };
            if choose_target(
                s,
                wizard,
                spell,
                rule,
                curse,
                hostile,
                p.curse_hostility,
                &used,
            )
            .is_none()
            {
                continue;
            }
        } else if curse {
            continue;
        }
        let cmd = Command::SpellCast {
            wizard: wizard.0,
            spell: spell.clone(),
            extra_mana: 0,
        };
        if view.check(&cmd).is_ok() {
            *memory.cast_counts.entry(spell.clone()).or_default() += 1;
            return Some(cmd);
        }
    }
    None
}

/// Answers a `spell.target` prompt of the AI's own cast, validating candidate options against
/// `view.what_if` so refused targets (e.g. spell-specific restrictions) are never submitted.
pub fn decide_target_in_view(
    view: &AiView,
    me: WizardId,
    d: &Decision,
    p: &MagicProfile,
    memory: &mut MagicMemory,
    hostile: &dyn Fn(WizardId) -> u8,
) -> String {
    let s = view.state();
    let text = |key: &str| match d.c.get(key) {
        Some(Value::Text(t)) => Some(t.as_str()),
        _ => None,
    };
    let (Some(spell), Some(rule)) = (
        text(targeting::SPELL_KEY),
        text(targeting::RULE_KEY).and_then(TargetRule::parse),
    ) else {
        return String::new();
    };
    let curse = p.curse_rank.contains_key(spell);
    let used = |o: &str| {
        let key = (String::from(spell), String::from(o));
        memory.cursed.contains(&key) || memory.enchanted.contains(&key)
    };
    let candidates = choose_targets(s, me, spell, rule, curse, hostile, p.curse_hostility, &used);
    let decision_id = s
        .decisions
        .iter()
        .find(|(_, row)| *row == d)
        .map(|(id, _)| *id);
    let pick = candidates.into_iter().find(|opt| {
        if !d.options.is_empty() && !d.options.iter().any(|allowed| allowed == opt) {
            return false;
        }
        match decision_id {
            Some(id) => view
                .what_if(&Command::Decide {
                    decision: id.0,
                    option: opt.clone(),
                })
                .is_ok(),
            None => true,
        }
    });
    if let Some(option) = &pick {
        let key = (String::from(spell), option.clone());
        if curse {
            memory.cursed.insert(key);
        } else {
            memory.enchanted.insert(key);
        }
    }
    pick.unwrap_or_default()
}

/// Answers a `spell.target` prompt of the AI's own cast: the target `choose_target` finds, else the
/// empty answer, which cancels the cast.
pub fn decide_target(
    s: &GameState,
    me: WizardId,
    d: &Decision,
    p: &MagicProfile,
    memory: &mut MagicMemory,
    hostile: &dyn Fn(WizardId) -> u8,
) -> String {
    let text = |key: &str| match d.c.get(key) {
        Some(Value::Text(t)) => Some(t.as_str()),
        _ => None,
    };
    let (Some(spell), Some(rule)) = (
        text(targeting::SPELL_KEY),
        text(targeting::RULE_KEY).and_then(TargetRule::parse),
    ) else {
        return String::new();
    };
    let curse = p.curse_rank.contains_key(spell);
    let used = |o: &str| {
        let key = (String::from(spell), String::from(o));
        memory.cursed.contains(&key) || memory.enchanted.contains(&key)
    };
    let pick = choose_target(s, me, spell, rule, curse, hostile, p.curse_hostility, &used);
    if let Some(option) = &pick {
        let key = (String::from(spell), option.clone());
        if curse {
            memory.cursed.insert(key);
        } else {
            memory.enchanted.insert(key);
        }
    }
    pick.unwrap_or_default()
}

/// Answers a hero or mercenary offer a seat the AI plays is asked (HER-10, UNT-14): a hero when its
/// fee is within `hero_gold_pct` of the gold, mercenaries from `mercenary_min_turn` on while the
/// gold divided by `mercenary_gold_divisor` covers the price. Anything else is declined.
pub fn decide_offer(s: &GameState, me: WizardId, d: &Decision, p: &MagicProfile) -> String {
    use mysteries_rules_core::offers::{HERO_KIND, MERCENARY_KIND, MERCHANT_KIND};
    let price = match d.c.get(OFFER_PRICE) {
        Some(Value::Int(n))
            if [HERO_KIND, MERCENARY_KIND, MERCHANT_KIND].contains(&d.kind.as_str()) =>
        {
            *n
        }
        _ => {
            // never return an empty answer — an empty string is not a valid decision,
            // the offer would stay open and be re-emitted forever. Decline explicitly unless the
            // decision carries a usable default.
            return if d.default.is_empty() {
                String::from(mysteries_rules_core::offers::DECLINE)
            } else {
                d.default.clone()
            };
        }
    };
    let gold = s.wizards.get(&me).map_or(0, |w| w.gold);
    let cities_owned = s
        .cities
        .iter()
        .filter(|(id, _)| owner_of(s, id.0) == Some(me))
        .count();
    let hero_count = s
        .units
        .iter()
        .filter(|(_, u)| u.owner == Some(me) && u.c.contains_key(HERO))
        .count();
    let small_empire_hero_cap = cities_owned <= 2 && hero_count >= 3;
    let vault_full = s.ruleset().items.as_ref().is_some_and(|r| {
        vault_of(s, me).len() >= usize::try_from(r.vault_cap).unwrap_or(usize::MAX)
    });
    let hire = if d.kind == HERO_KIND {
        p.hero_gold_pct > 0
            && !small_empire_hero_cap
            && gold.saturating_sub(price) >= 50
            && price.saturating_mul(100) <= gold.saturating_mul(p.hero_gold_pct)
    } else if d.kind == MERCENARY_KIND {
        p.mercenary_gold_divisor > 0
            && !small_empire_hero_cap
            && gold.saturating_sub(price) >= 50
            && s.meta().turn >= p.mercenary_min_turn
            && gold / p.mercenary_gold_divisor >= price
    } else if d.kind == MERCHANT_KIND {
        p.merchant_gold_pct > 0
            && !vault_full
            && price.saturating_mul(100) <= gold.saturating_mul(p.merchant_gold_pct)
    } else {
        false
    };
    String::from(if hire {
        mysteries_rules_core::offers::ACCEPT
    } else {
        mysteries_rules_core::offers::DECLINE
    })
}

/// Equips the first vault item that fits any of `wizard`'s heroes in deterministic ID order.
pub fn next_equip(view: &AiView, wizard: WizardId) -> Option<Command> {
    let s = view.state();
    let vault = vault_of(s, wizard);
    if vault.is_empty() {
        return None;
    }
    let heroes: Vec<UnitId> = s
        .units
        .iter()
        .filter(|(_, u)| u.owner == Some(wizard) && u.c.contains_key(HERO))
        .map(|(id, _)| *id)
        .collect();
    for item in vault {
        for &hero in &heroes {
            let cmd = Command::ItemEquip {
                item: item.0,
                hero: hero.0,
            };
            if view.check(&cmd).is_ok() {
                return Some(cmd);
            }
        }
    }
    None
}

fn spell_receivable(
    s: &GameState,
    receiver_id: WizardId,
    receiver: &Wizard,
    p: &MagicProfile,
    spell: &str,
) -> bool {
    if let Some(hook) = s.phase_rules().diplo_hooks().spell_receivable.as_ref() {
        return hook(s, receiver_id, spell);
    }
    if spell == ULTIMATE_SPELL || !p.research_cost.contains_key(spell) {
        return false;
    }
    let Some(realm) = s.ruleset().spell_realm_ids.get(spell) else {
        return true;
    };
    realm.is_empty() || receiver.realm_books.get(realm).copied().unwrap_or(0) > 0
}

/// The spell pair of an exchange proposal. A rival's spellbook is private to its seat (,
/// design), so the AI never reads `other.known`: `give` is one of the AI's own spells the
/// rival's realm books can receive, and `take` is a spell the AI still wants — a research
/// candidate it does not know yet. The core re-checks both against the true state when the
/// proposal is applied, so a wrong guess is a plain rejection, never a rules breach.
fn pick_exchange(
    s: &GameState,
    me_id: WizardId,
    me: &Wizard,
    other_id: WizardId,
    other: &Wizard,
    p: &MagicProfile,
) -> Option<(String, String)> {
    if other.known.is_empty() {
        return None;
    }
    for take in p.research_cost.keys() {
        if me.known.contains(take)
            || !other.known.contains(take)
            || !spell_receivable(s, me_id, me, p, take)
        {
            continue;
        }
        for give in &me.known {
            if spell_receivable(s, other_id, other, p, give) {
                return Some((give.clone(), take.clone()));
            }
        }
    }
    None
}

/// A treaty or diplomatic offer proposal (DIP-04, T-101a, T-822a): proposes Pact/Alliance to a
/// human wizard once DP reaches `min_dp + margin`, or Tribute / ExchangeSpells / AskJoinWar to a
/// contacted AI wizard in sight. At most every `proposal_cooldown` turns per target.
pub fn next_proposal(
    view: &AiView,
    wizard: WizardId,
    p: &MagicProfile,
    memory: &mut MagicMemory,
    hostile: &dyn Fn(WizardId) -> u8,
) -> Option<Command> {
    if p.proposal_cooldown == 0 {
        return None;
    }
    let s = view.state();
    let rules = s.ruleset().diplomacy.as_ref()?;
    let me = s.wizards.get(&wizard)?;
    let turn = view.turn();
    for (other, row) in s.wizards.iter() {
        if *other == wizard || hostile(*other) != 0 {
            continue;
        }
        if memory
            .proposed
            .get(other)
            .is_some_and(|t| turn < t.saturating_add(p.proposal_cooldown))
        {
            continue;
        }
        if row.rule_profile != RuleProfile::Ai {
            let Some(rel) = me.relations.get(other) else {
                continue;
            };
            let offer = match rel.pact {
                TREATY_NONE if rel.dp >= rules.pact_min_dp.saturating_add(p.proposal_margin) => {
                    DiploOffer::Pact
                }
                TREATY_PACT
                    if rel.dp >= rules.alliance_min_dp.saturating_add(p.proposal_margin) =>
                {
                    DiploOffer::Alliance
                }
                _ => continue,
            };
            memory.proposed.insert(*other, turn);
            return Some(Command::DiploPropose { to: other.0, offer });
        }
        let Some(offers) = rules.offers else {
            continue;
        };
        if at_war(s, wizard, *other) {
            continue;
        }
        let Some(other_rel) = row.relations.get(&wizard).filter(|r| r.initialised) else {
            continue;
        };
        if status(s, wizard, *other) == TREATY_ALLIANCE && other_rel.dp >= offers.join_war_min_dp {
            if let Some(third) = s.wizards.iter().map(|(id, _)| *id).find(|third| {
                *third != wizard
                    && *third != *other
                    && at_war(s, wizard, *third)
                    && !at_war(s, *other, *third)
                    && !memory.asked_join_war.contains(&(*other, *third))
            }) {
                memory.asked_join_war.insert((*other, third));
                memory.proposed.insert(*other, turn);
                return Some(Command::DiploProposeTerms {
                    to: other.0,
                    offer: DiploOffer::AskJoinWar,
                    terms: DiploTerms {
                        third: Some(third.0),
                        ..Default::default()
                    },
                });
            }
        }
        if other_rel.dp >= offers.exchange_min_dp {
            if let Some((give, take)) = pick_exchange(s, wizard, me, *other, row, p) {
                memory.proposed.insert(*other, turn);
                return Some(Command::DiploProposeTerms {
                    to: other.0,
                    offer: DiploOffer::ExchangeSpells,
                    terms: DiploTerms {
                        give: Some(give),
                        take: Some(take),
                        ..Default::default()
                    },
                });
            }
        }
        if me.gold >= 200 && other_rel.dp < rules.pact_min_dp {
            let gold = (me.gold / 10).max(offers.tribute_gold_per_dp).min(me.gold);
            if gold > 0 {
                memory.proposed.insert(*other, turn);
                return Some(Command::DiploProposeTerms {
                    to: other.0,
                    offer: DiploOffer::Tribute,
                    terms: DiploTerms {
                        gold,
                        ..Default::default()
                    },
                });
            }
        }
    }
    None
}
