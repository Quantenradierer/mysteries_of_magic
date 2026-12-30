//! Overland casting and the casting skill limit (T-083; MAG-08, MAG-09; AT-MAG-09).
//!
//! A wizard starts a known spell with `SpellCast` (core, `magic.rs`). Each turn the
//! `core:spellCasting` phase spends `min(casting skill, remaining cost, mana)` on it. A spell
//! that reaches its cost resolves at once when it is untargeted; a targeted one opens a target
//! prompt for its seat (T-083a, `mysteries_core::targeting`) and waits until the seat answers. A cancel
//! keeps the mana spent.
//!
//! The skill is `mysteries_core::magic::skill_of` of the wizard's improvement points. The cost is the
//! spell's `overland_cost` from content, after the casting-cost reductions of T-082 (book count,
//! masteries and other wizard_traits the wizard holds; [`CastCosts`], T-186). Integer maths only;
//! nothing is stored beyond the wizard's own casting fields.

use alloc::string::String;
use alloc::sync::Arc;
use alloc::vec::Vec;

use mysteries_core::magic::skill_of;
use mysteries_core::options::OptionValue;
use mysteries_core::phase::PhaseEvents;
use mysteries_core::state::{Enchantment, GameState, TargetRef, Wizard, WizardWriter};
use mysteries_core::targeting;
use mysteries_core::{EventKind, PhaseRules, Reject, Tx, Visibility};
use mysteries_rules::{Explanation, Rules, RulesError, StatCtx};
use mysteries_std::fixed::Rounding;
use mysteries_std::ids::WizardId;

use crate::casting::{
    cast_ctx, core_distance_table, define_cast_stats, define_wizard_trait_labels, distance_base,
    evil_omens, is_summon_category, reduction, reductions, wizard_trait_sources, spell_cost,
    CastConstants, CastKind, WizardTraitReduction, CAST_COST, EVIL_OMENS_REALMS, EVIL_OMENS_RECORD,
};
use crate::defense::CastCheck;
use crate::phase::wizard_order;
use crate::research::ULTIMATE_SPELL;
use crate::spells::SpellCatalogue;

/// The phase name the pipeline uses for overland casting (architecture §7, "spellCasting").
pub const SPELL_CASTING: &str = "core:spellCasting";

/// The mana one turn of casting takes: the casting skill, capped by what is left of the cost and
/// by the mana in reserve (MAG-09). Never negative.
pub fn turn_spend(skill: i64, remaining: i64, mana: i64) -> i64 {
    skill.min(remaining).min(mana).max(0)
}

/// The overland cost of a spell after the casting-cost reductions (T-186, MAG-11, MAG-12, design).
///
/// Built from the content load: the book reduction constants (`None` when `ruleConstants` lacks
/// them, so no book reduction) and the wizard_trait reduction table. A wizard's held wizard_traits are the
/// table's wizard_traits whose option is set on the wizard (`OptionValue::Bool(true)`, keyed by the
/// wizard_trait record ID). Nothing is stored; the cost is evaluated each time it is read, so an
/// explain trace shows each reduction under its wizard_trait's label.
pub struct CastCosts {
    rules: Rules,
    constants: Option<CastConstants>,
    table: Vec<WizardTraitReduction>,
    /// Evil Omens' percent (150 in core), when the ruleset has it. Applied only while an Evil Omens
    /// enchantment is active (`cost`'s `omens_active`).
    evil_omens: Option<i64>,
}

impl CastCosts {
    /// Sets Evil Omens' percent for Life and Nature overland casts (MAG-12).
    pub fn with_evil_omens(mut self, percent: i64) -> CastCosts {
        self.evil_omens = Some(percent);
        self
    }

    /// Reductions from `constants` and `table`. Labels every wizard_trait reduction for explain traces.
    pub fn new(
        constants: Option<CastConstants>,
        table: Vec<WizardTraitReduction>,
    ) -> Result<CastCosts, RulesError> {
        let mut rules = Rules::new();
        define_cast_stats(&mut rules)?;
        define_wizard_trait_labels(&mut rules, &table)?;
        Ok(CastCosts {
            rules,
            constants,
            table,
            evil_omens: None,
        })
    }

    /// No reductions: the cost is the spell's own overland cost.
    pub fn plain() -> CastCosts {
        CastCosts::new(None, Vec::new()).expect("the cast stats define once on an empty rule set")
    }

    /// The reduction modifiers of a cast in `realm` by `wizard` (MAG-12): the book count, the
    /// wizard_traits the wizard holds, and Evil Omens when it is active.
    fn reduction_mods(
        &self,
        wizard: &Wizard,
        realm: &str,
        omens_active: bool,
        summon: bool,
        capped: bool,
    ) -> Vec<mysteries_rules::Modifier> {
        let held: Vec<String> = self
            .table
            .iter()
            .filter(|r| matches!(wizard.options.get(&r.wizard_trait), Some(OptionValue::Bool(true))))
            .map(|r| r.wizard_trait.clone())
            .collect();
        let sources = wizard_trait_sources(
            &self.table,
            &held,
            CastKind {
                realm,
                summon,
                item: false,
            },
        );
        let mut mods = match &self.constants {
            Some(c) => {
                let books = wizard
                    .realm_books
                    .get(realm)
                    .copied()
                    .and_then(|n| u32::try_from(n).ok())
                    .unwrap_or(0);
                if capped && c.reduction_cap.is_none() {
                    let fixed = CastConstants {
                        reduction_cap: Some(FIXED_REDUCTION_CAP_PCT),
                        ..c.clone()
                    };
                    reductions(&fixed, books, &sources)
                } else {
                    reductions(c, books, &sources)
                }
            }
            None => sources.iter().map(|(c, p)| reduction(*c, *p)).collect(),
        };
        // Evil Omens raises every wizard's overland Life and Nature casts, caster included (MAG-12).
        if let (true, Some(pct)) = (omens_active, self.evil_omens) {
            mods.extend(evil_omens(pct, realm));
        }
        mods
    }

    /// The stat context of a cast of `mana` in `realm` by `wizard`: the spell's cost, the
    /// reductions the wizard's books and wizard_traits give, and no distance multiplier (overland).
    fn ctx(
        &self,
        wizard: &Wizard,
        realm: &str,
        mana: i64,
        omens_active: bool,
        summon: bool,
        capped: bool,
    ) -> StatCtx {
        let mods = self.reduction_mods(wizard, realm, omens_active, summon, capped);
        cast_ctx(&self.rules, spell_cost(mana), mods, None)
    }

    /// The battle cost of a combat cast by `wizard` (MAG-11, MAG-12, T-814): the spell's combat
    /// cost `mana` after the wizard's book and wizard_trait reductions, times the distance multiplier
    /// of `distance` tiles from the fortress (or the other plane's), which a Ley-Weaver caps at
    /// `ley_weaver_cap` percent. `omens` is Evil Omens' percent where it applies.
    #[allow(clippy::too_many_arguments)]
    pub fn battle_cost_for(
        &self,
        wizard: &Wizard,
        realm: &str,
        mana: i64,
        distance: u32,
        other_plane: bool,
        omens: Option<i64>,
        summon: bool,
        table: &crate::casting::DistanceTable,
        ley_weaver_cap: Option<i64>,
    ) -> i64 {
        let mut mods = self.reduction_mods(wizard, realm, false, summon, false);
        if let Some(modifier) = omens.and_then(|pct| evil_omens(pct, EVIL_OMENS_REALMS[0])) {
            mods.push(modifier);
        }
        let mut dist = alloc::vec![distance_base(table, distance, other_plane)];
        if let Some(pct) = ley_weaver_cap {
            dist.push(crate::casting::distance_cap(
                crate::casting::LEY_WEAVER_CAP,
                pct,
            ));
        }
        let ctx = cast_ctx(&self.rules, spell_cost(mana), mods, Some(dist));
        self.rules
            .stat(CAST_COST, &ctx)
            .to_int(Rounding::Trunc)
            .max(0)
    }

    /// The overland cost in mana after reductions, never negative, with the reductions uncapped as
    /// in core unless the data sets a cap (MAG-12).
    pub fn cost(
        &self,
        wizard: &Wizard,
        realm: &str,
        mana: i64,
        omens_active: bool,
        summon: bool,
    ) -> i64 {
        self.cost_with(wizard, realm, mana, omens_active, summon, false)
    }

    /// [`CastCosts::cost`] with the reduction cap as the game's option decides: `capped` holds the
    /// summed reductions at [`FIXED_REDUCTION_CAP_PCT`] when the data sets no cap of its own.
    pub fn cost_with(
        &self,
        wizard: &Wizard,
        realm: &str,
        mana: i64,
        omens_active: bool,
        summon: bool,
        capped: bool,
    ) -> i64 {
        let ctx = self.ctx(wizard, realm, mana, omens_active, summon, capped);
        self.rules
            .stat(CAST_COST, &ctx)
            .to_int(Rounding::Trunc)
            .max(0)
    }

    /// The battle cost of a combat cast of `mana` (the spell's `combatCost`) made `distance` tiles
    /// from the fortress, or on the other plane (MAG-11, T-091). The reductions of the wizard's
    /// books and wizard_traits are not applied in battle yet.
    pub fn battle_cost(&self, mana: i64, distance: u32, other_plane: bool) -> i64 {
        self.battle_cost_with(mana, distance, other_plane, None)
    }

    /// [`CastCosts::battle_cost`] with Evil Omens' `omens` percent applied to a Life or Nature
    /// cast (MAG-12, T-200); `None`: no Evil Omens on this cast.
    pub fn battle_cost_with(
        &self,
        mana: i64,
        distance: u32,
        other_plane: bool,
        omens: Option<i64>,
    ) -> i64 {
        let omens: Vec<_> = omens
            .and_then(|pct| evil_omens(pct, EVIL_OMENS_REALMS[0]))
            .into_iter()
            .collect();
        let mods = alloc::vec![distance_base(
            &core_distance_table(),
            distance,
            other_plane
        )];
        let ctx = cast_ctx(&self.rules, spell_cost(mana), omens, Some(mods));
        self.rules
            .stat(CAST_COST, &ctx)
            .to_int(Rounding::Trunc)
            .max(0)
    }

    /// The explain trace of [`CastCosts::cost`], each reduction under its wizard_trait's ID.
    pub fn explain(
        &self,
        wizard: &Wizard,
        realm: &str,
        mana: i64,
        omens_active: bool,
        summon: bool,
    ) -> Explanation {
        let ctx = self.ctx(wizard, realm, mana, omens_active, summon, false);
        self.rules.explain(CAST_COST, &ctx)
    }
}

/// Whether an Evil Omens enchantment is active in the world (T-082a). Its row names the record.
pub fn evil_omens_active(s: &GameState) -> bool {
    s.enchantments
        .iter()
        .any(|(_, e)| e.record == EVIL_OMENS_RECORD)
}

/// The summed cast-cost reductions' cap in percent (MAG-12). 90 keeps a spell from being free.
/// Data may set its own `castCostReductionCap`, which wins.
pub const FIXED_REDUCTION_CAP_PCT: i64 = 90;

/// Whether the cast-cost reductions are held at a cap in this game.
pub fn reductions_capped(_s: &GameState) -> bool {
    true
}

/// Whether an active Evil Omens raises `wizard`'s overland cast costs (MAG-12): the caster
/// pays the plain cost.
pub fn evil_omens_applies(s: &GameState, wizard: WizardId) -> bool {
    s.enchantments
        .iter()
        .any(|(_, e)| e.record == EVIL_OMENS_RECORD && e.caster != wizard)
}

/// The turns a cost takes at a casting skill (MAG-09): the cost divided by the skill, rounded up.
/// `None` when the skill is zero, so the spell never finishes. A cost of zero or less takes none.
pub fn casting_turns(cost: i64, skill: i64) -> Option<i64> {
    if cost <= 0 {
        return Some(0);
    }
    if skill <= 0 {
        return None;
    }
    // `cost > 0` and `skill > 0` here, so the sum cannot overflow past `i64::MAX` in practice;
    // `checked_add` keeps it honest.
    let up = cost.checked_add(skill - 1)?;
    Some(up / skill)
}

/// The turns until an in-progress cast finishes (), simulating the real loop turn by turn:
/// the mana income lands in the pool (floored at 0), then [`turn_spend`] pays the least of the
/// skill, what is left of the cost and the pool. `None` when the skill is zero or the income
/// cannot close the gap, so the cast never finishes. A `remaining` of zero or less takes none.
pub fn cast_turns_with(remaining: i64, mana: i64, skill: i64, income: i64) -> Option<i64> {
    if remaining <= 0 {
        return Some(0);
    }
    if skill <= 0 {
        return None;
    }
    let mut pool = mana.max(0);
    let mut rem = remaining;
    let mut turns = 0i64;
    while rem > 0 {
        // Hard cap: bounds the loop for pathological content (no income, tiny pool).
        if turns >= 1_000_000 {
            return None;
        }
        pool = (pool + income).max(0);
        let spend = turn_spend(skill, rem, pool);
        if spend == 0 && income <= 0 {
            // The pool is empty and no income lands: the cast idles forever.
            return None;
        }
        pool -= spend;
        rem -= spend;
        turns += 1;
    }
    Some(turns)
}

/// One line of the spellbook query (MAG-08): a known spell that can be cast overland, its cost
/// and the turns it takes at the wizard's casting skill (`None` when the skill is zero).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SpellbookEntry {
    pub spell: String,
    pub cost: i64,
    pub turns: Option<i64>,
}

/// The relation each turn of the ultimate spell lowers every rival's relation with the caster
/// by (MAG-18: −50 / 2 before personality modifiers).
pub const ULTIMATE_RELATION_PENALTY: i64 = 25;

/// The chance, in percent, that an AI rival declares war on the Spell of Dominion's caster each
/// turn of casting (MAG-18: the intended 10 percent war roll). Fires only with the core option
/// `core.mastery-war-roll-dead` off.
pub const ULTIMATE_WAR_CHANCE_PCT: u32 = 10;

/// Lowers each other wizard's relation toward `caster` by `by`, where that wizard holds one
/// (AI wizards, T-095a). Writes only through the wizard rows. With `core.mastery-war-roll-dead`
/// off (the fixed rule) each AI rival then rolls [`ULTIMATE_WAR_CHANCE_PCT`] and declares war on
/// a hit; the `WarDeclared` events are returned. Under core the roll never fires.
fn lower_relations_toward(tx: &mut Tx, caster: WizardId, by: i64) -> Vec<(EventKind, Visibility)> {
    let mut events = Vec::new();
    let rivals: Vec<WizardId> = tx
        .state()
        .wizards
        .iter()
        .map(|(id, _)| *id)
        .filter(|w| *w != caster)
        .collect();
    for rival in rivals {
        let Some(row) = tx.state().wizards.get(&rival) else {
            continue;
        };
        // A rival with no relation row (a human, T-087c) gets one at zero, then loses `by`.
        let mut relations = row.relations.clone();
        let rel = relations.entry(caster).or_default();
        rel.dp = rel.dp.saturating_sub(by);
        WizardWriter::new(tx, rival).set_relations(relations);
        let ai = tx
            .state()
            .wizards
            .get(&rival)
            .is_some_and(|w| w.rule_profile == mysteries_core::state::RuleProfile::Ai);
        if ai && tx.draw_die("magic", u64::from(rival.0), 100) <= ULTIMATE_WAR_CHANCE_PCT {
            events.extend(mysteries_core::diplomacy::declare_war(tx, rival, caster));
        }
    }
    events
}

/// The overland spells the wizard can cast now, in ID order, with cost after reductions and turns
/// (MAG-08). A known spell with no overland cost is not listed. Paging by category is left to the
/// UI.
pub fn spellbook(
    spells: &SpellCatalogue,
    costs: &CastCosts,
    wizard: &Wizard,
    omens_active: bool,
) -> Vec<SpellbookEntry> {
    spellbook_with(spells, costs, wizard, omens_active, false)
}

/// [`spellbook`] with the reduction cap as the game's option decides (see [`CastCosts::cost_with`]).
pub fn spellbook_with(
    spells: &SpellCatalogue,
    costs: &CastCosts,
    wizard: &Wizard,
    omens_active: bool,
    capped: bool,
) -> Vec<SpellbookEntry> {
    let skill = skill_of(wizard.skill_points);
    wizard
        .known
        .iter()
        .filter_map(|id| {
            let spec = spells.spell(id)?;
            let base = spec.overland_cost?;
            let summon = is_summon_category(&spec.category);
            let cost = costs.cost_with(wizard, &spec.realm, base, omens_active, summon, capped);
            Some(SpellbookEntry {
                spell: id.clone(),
                cost,
                turns: casting_turns(cost, skill),
            })
        })
        .collect()
}

fn wizard_row(tx: &Tx, wizard: WizardId) -> Result<Wizard, Reject> {
    tx.state()
        .wizards
        .get(&wizard)
        .cloned()
        .ok_or(Reject::UnknownWizard(wizard.0))
}

/// The spell-casting phase (MAG-09, T-083) for every wizard, in `wizard_order`. A running cast
/// spends up to the casting skill from the wizard's mana. An untargeted spell that reaches its
/// cost resolves and emits `SpellCastDone`; a targeted one opens its target prompt (T-083a,
/// MAG-10) and holds until the seat answers. A spell with no overland cost in content is dropped
/// with `SpellCastCancelled`.
pub fn spell_casting_phase(
    tx: &mut Tx,
    spells: &SpellCatalogue,
    costs: &CastCosts,
) -> Result<PhaseEvents, Reject> {
    let mut events: PhaseEvents = Vec::new();
    for id in wizard_order(tx, "spellCasting") {
        let mut row = wizard_row(tx, id)?;
        // A banished wizard casts only the Rite of Recall, which starts on its own (DIP-08,
        // MAG-13, T-087). Any other cast in progress is replaced.
        if mysteries_core::conquest::is_banished(tx.state(), id) {
            if let Some(ret) = mysteries_core::conquest::return_spell(tx.state()) {
                if row.casting.as_deref() != Some(ret.as_str()) {
                    WizardWriter::new(tx, id).set_casting(Some(ret.clone()));
                    WizardWriter::new(tx, id).set_cast_spent(0);
                    row.casting = Some(ret);
                    row.cast_spent = 0;
                }
            }
        }
        let Some(name) = row.casting.clone() else {
            continue;
        };
        let spec = spells.spell(&name);
        // A forge spell costs what its design costs (ITM-03); content gives it no cost.
        let forged = mysteries_core::forge::pending(tx.state(), id)
            .filter(|_| {
                let forge = tx.state().ruleset().forge.as_ref();
                forge.is_some_and(|f| f.grants.contains(&name))
            })
            .map(|(_, item)| i64::from(item.paid));
        let Some(base) = forged.or_else(|| spec.and_then(|s| s.overland_cost)) else {
            WizardWriter::new(tx, id).set_casting(None);
            WizardWriter::new(tx, id).set_cast_spent(0);
            events.push((
                EventKind::SpellCastCancelled {
                    wizard: id.0,
                    spell: name,
                    spent: row.cast_spent,
                },
                Visibility::All,
            ));
            continue;
        };
        if name == ULTIMATE_SPELL && mysteries_core::conquest::magic_victor(tx.state()).is_none() {
            // The ultimate spell (MAG-18): each turn of casting lowers every rival's relation
            // with the caster. No war is declared (core bug). The start notice is raised by the
            // spell-cast command (T-087c).
            events.extend(lower_relations_toward(tx, id, ULTIMATE_RELATION_PENALTY));
        }
        let omens = evil_omens_applies(tx.state(), id);
        let capped = reductions_capped(tx.state());
        let cost = spec.filter(|_| forged.is_none()).map_or(base, |s| {
            let summon = is_summon_category(&s.category);
            costs.cost_with(&row, &s.realm, base, omens, summon, capped)
        });
        // The design's price already carries its discounts and takes no extra mana.
        let cost = cost.saturating_add(mysteries_core::magic::extra_mana(tx.state(), id.0));
        let remaining = cost.saturating_sub(row.cast_spent).max(0);
        let spend = turn_spend(skill_of(row.skill_points), remaining, row.mana);
        if spend > 0 {
            WizardWriter::new(tx, id).set_mana(row.mana - spend);
        }
        let spent = row.cast_spent.checked_add(spend).ok_or(Reject::Overflow)?;
        if spent < cost {
            WizardWriter::new(tx, id).set_cast_spent(spent);
            continue;
        }
        // Counter-magic (MAG-16, T-510): a rival's Suppress Magic may stop the completed spell
        // before it resolves or asks for a target. The mana is already spent.
        let ruleset = tx.state().ruleset();
        let suppress = ruleset.suppress_magic_record.clone();
        let strength = ruleset.suppress_magic_strength;
        let mut check = crate::defense::before_cast(tx, id, cost, &suppress, strength, None);
        if check == CastCheck::Proceed {
            // Life Force and Tranquility (T-812c) check the spell's realm too.
            if let Some(by) = crate::defense::realm_counter(tx, id, cost, &name, strength) {
                check = CastCheck::Countered(by);
            }
        }
        if let CastCheck::Countered(by) = check {
            WizardWriter::new(tx, id).set_casting(None);
            WizardWriter::new(tx, id).set_cast_spent(0);
            mysteries_core::forge::discard_pending(tx, id);
            events.push((
                EventKind::SpellCountered {
                    wizard: id.0,
                    spell: name,
                    by: by.0,
                },
                Visibility::All,
            ));
            continue;
        }
        if forged.is_some() {
            WizardWriter::new(tx, id).set_casting(None);
            WizardWriter::new(tx, id).set_cast_spent(0);
            events.extend(mysteries_core::forge::complete(tx, id)?);
            continue;
        }
        if let Some(rule) = spec.and_then(|s| s.target) {
            // Full progress. The seat is asked for the target once; until it answers, the cast
            // holds here (T-083a).
            WizardWriter::new(tx, id).set_cast_spent(spent);
            if !targeting::is_awaiting(tx.state(), id) {
                // Nature's Wrath strikes the cities of a rival who completes a Chaos or Death
                // spell (design, standard).
                crate::overland_spells::natures_wrath(tx, id, &name)?;
                let enchant = spec
                    .filter(|s| s.enchantment)
                    .map(|s| (s.upkeep.unwrap_or(0), cost));
                events.push(targeting::open_for_cast(
                    tx, row.seat, id, &name, rule, enchant,
                )?);
            }
            continue;
        }
        WizardWriter::new(tx, id).set_casting(None);
        WizardWriter::new(tx, id).set_cast_spent(0);
        crate::overland_spells::natures_wrath(tx, id, &name)?;
        // A completed untargeted spell with an effect (T-660, e.g. a summon) runs it now.
        if let Some(effect) = tx.state().phase_rules().spell_effect(&name) {
            if spec.is_some_and(|s| s.target.is_none()) {
                effect(tx, id, None)?;
            }
        }
        // A completed global spell (MAG-16, MAG-17) goes through `defense::cast_global`. A global
        // already in effect goes to a dispel contest when another wizard owns it (MAG-17); a lost
        // contest, or the caster's own copy, ends with `SpellCastCancelled` and no row is made.
        if let Some(global) = spec.filter(|s| s.global) {
            let upkeep = global.upkeep.unwrap_or(0);
            let mut cast = crate::defense::cast_global(tx, id, &name, cost, upkeep);
            if matches!(cast, Err(Reject::AlreadyInEffect(_))) {
                let (won, contest) = crate::defense::contest_duplicate(tx, id, &name, cost)?;
                events.extend(contest);
                cast = if won {
                    crate::defense::cast_global(tx, id, &name, cost, upkeep)
                } else {
                    Err(Reject::AlreadyInEffect(name.clone()))
                };
            }
            match cast {
                Ok(announced) => events.extend(announced),
                Err(Reject::AlreadyInEffect(_)) => {
                    events.push((
                        EventKind::SpellCastCancelled {
                            wizard: id.0,
                            spell: name,
                            spent,
                        },
                        Visibility::All,
                    ));
                    continue;
                }
                Err(other) => return Err(other),
            }
        }
        // A completed Time Stop creates its turn-skip enchantment on the world (T-084c, SYS-07)
        // when it is not already marked `global` (in which case `cast_global` above created it).
        let time_stop = tx.state().ruleset().time_stop_record.clone();
        if !time_stop.is_empty() && name == time_stop && spec.is_none_or(|s| !s.global) {
            let upkeep = tx.state().ruleset().time_stop_upkeep;
            tx.create_enchantment(Enchantment {
                target: TargetRef::World,
                caster: id,
                record: name.clone(),
                upkeep,
                cost,
            });
        }
        // A completed untargeted enchantment spell (MAG-14) sits on the world. A targeted one
        // creates its row when the seat answers (`targeting::resume`).
        if let Some(s) = spec.filter(|s| s.enchantment && !s.global) {
            tx.create_enchantment(Enchantment {
                target: TargetRef::World,
                caster: id,
                record: name.clone(),
                upkeep: s.upkeep.unwrap_or(0),
                cost,
            });
        }
        // A completed Rite of Recall re-creates the fortress (DIP-08). The city is the first own
        // city for now (T-087 notes).
        if mysteries_core::conquest::may_cast_banished(tx.state(), &name) {
            mysteries_core::conquest::restore_fortress(tx, id)?;
        }
        let ultimate = name == ULTIMATE_SPELL;
        events.push((
            EventKind::SpellCastDone {
                wizard: id.0,
                spell: name,
            },
            Visibility::All,
        ));
        if ultimate {
            // The Spell of Dominion banishes every rival for good and wins the game (MAG-19, WIN-02).
            mysteries_core::conquest::banish_rivals(tx, id)?;
            events.push((EventKind::VictoryMagic { wizard: id.0 }, Visibility::All));
        }
    }
    events.extend(mysteries_core::outcome::after_magic(tx)?);
    Ok(events)
}

/// Registers the spell-casting phase on `rules`, over the spell catalogue and casting costs of the
/// content load.
pub fn register(rules: &mut PhaseRules, spells: Arc<SpellCatalogue>, costs: Arc<CastCosts>) {
    rules.register_events(SPELL_CASTING, move |tx| {
        spell_casting_phase(tx, &spells, &costs)
    });
}

/// Installs the spell-casting phase on `state`. The pipeline names it; content wires that.
pub fn install(state: &mut GameState, spells: SpellCatalogue, costs: CastCosts) {
    register(state.phase_rules_mut(), Arc::new(spells), Arc::new(costs));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_turn_spends_the_least_of_skill_remaining_and_mana() {
        assert_eq!(turn_spend(20, 50, 100), 20);
        assert_eq!(turn_spend(20, 10, 100), 10);
        assert_eq!(turn_spend(20, 50, 7), 7);
        assert_eq!(turn_spend(20, 50, -3), 0);
    }

    #[test]
    fn turns_round_the_cost_up_over_the_skill() {
        // AT-MAG-09: skill 20, cost 50 takes 3 turns.
        assert_eq!(casting_turns(50, 20), Some(3));
        assert_eq!(casting_turns(40, 20), Some(2));
        assert_eq!(casting_turns(50, 0), None);
        assert_eq!(casting_turns(0, 0), Some(0));
    }

    #[test]
    fn cast_turns_simulate_the_pool_and_income() {
        // ticket case: cost 50, spent 12, skill 30, mana 0, 3 mana/turn income.
        assert_eq!(cast_turns_with(38, 0, 30, 3), Some(13));
        // The old view's answer when the pool can pay the whole rest in two turns.
        assert_eq!(cast_turns_with(38, 0, 30, 30), Some(2));
        assert_eq!(cast_turns_with(50, 0, 30, 30), Some(2));
        // No skill, no income and no pool: never finishes.
        assert_eq!(cast_turns_with(38, 0, 0, 3), None);
        assert_eq!(cast_turns_with(38, 0, 30, 0), None);
        // A pool alone pays regardless of income.
        assert_eq!(cast_turns_with(38, 50, 30, 0), Some(2));
        assert_eq!(cast_turns_with(38, 100, 30, 3), Some(2));
        // Nothing left takes no turns; negative income never drains below the floor.
        assert_eq!(cast_turns_with(0, 10, 30, 3), Some(0));
        assert_eq!(cast_turns_with(-5, 0, 30, 3), Some(0));
        assert_eq!(cast_turns_with(10, 0, 5, -2), None);
        // Income below the skill still finishes: 2/turn over 10 left.
        assert_eq!(cast_turns_with(10, 0, 30, 2), Some(5));
    }
}
