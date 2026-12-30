//! Diplomacy points and temporary relation modifiers (T-095a, DIP-02, DIP-13, design,
//! design). Each AI wizard keeps a `Relation` toward every wizard it has been in contact with.
//! The `core:diplomacy` phase initialises new relations from the personality base, drifts each
//! DP one point a turn toward its base, and recovers the four temporary modifiers ten a turn
//! toward zero. Every number comes from the caller's `ruleConstants` values (`dip.*` keys).

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::string::{String, ToString};
use alloc::sync::Arc;
use alloc::vec::Vec;

use mysteries_core::diplomacy;
use mysteries_core::phase::PhaseEvents;
use mysteries_core::state::{GameState, MetaWriter, Relation, RuleProfile, WizardWriter};
use mysteries_core::{Reject, Tx};
use mysteries_std::ids::WizardId;

use crate::phase::wizard_order;

/// The diplomacy phase's rule name (architecture §7, phase 15).
pub const DIPLOMACY: &str = "core:diplomacy";

/// Key prefix of a personality base in `ruleConstants`; `dip.base.default` is the fallback.
const BASE_PREFIX: &str = "dip.base.";
const DEFAULT_BASE: &str = "default";

/// Numbers the diplomacy phase reads (`ruleConstants`, keys `dip.*`).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DiplomacyConstants {
    /// The DP range: a score is kept within `dp_min..=dp_max`.
    pub dp_min: i64,
    pub dp_max: i64,
    /// DP moves this far a turn toward the base (DIP-13: 1).
    pub drift: i64,
    /// Each temporary modifier moves this far a turn toward zero (DIP-13: 10).
    pub recover: i64,
    /// The base by personality ID.
    pub bases: BTreeMap<String, i64>,
    /// The base of a wizard with no personality, or one the table does not name.
    pub default_base: i64,
    /// Units too close to an AI city (DIP-15, T-096a). `None`: no `dip.near.` key in the table.
    pub near: Option<NearRules>,
    /// The AI's war check (DIP-16, T-096c2). `None`: no `dip.war.` key in the table.
    pub war: Option<WarCheck>,
    /// The AI's hostility levels (AI-07, T-097a). `None`: no `dip.hostility.` key in the table.
    pub hostility: Option<crate::hostility::HostilityRules>,
    /// AI-to-AI treaty evaluation (T-822c). `None`: no `dip.ai.` key in the table.
    pub ai_treaties: Option<AiTreatyRules>,
}

/// AI-to-AI treaty evaluation parameters (`dip.ai.*`, T-822c).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct AiTreatyRules {
    /// 1-in-`check_die` roll per contacted AI pair and turn.
    pub check_die: u32,
    /// Minimum gold reserve before offering tribute to another AI.
    pub tribute_min_gold: i64,
    /// Percent of gold offered as tribute (`1..=100`).
    pub tribute_pct: i64,
    /// DP at or below which an AI formally breaks a Pact or Alliance.
    pub break_dp: i64,
}

/// Key prefix of AI-to-AI treaty evaluation constants.
const AI_PREFIX: &str = "dip.ai.";

/// The AI's war check each turn (DIP-16; standard `AI war check`), keys `dip.war.*`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct WarCheck {
    /// No AI declares war on a human on its own before this turn (100).
    pub start_turn: i64,
    /// A 1-in-`check_die` roll per pair and turn (20).
    pub check_die: u32,
    /// War when the score is at or below this (-150).
    pub threshold: i64,
    /// The army-superiority term's value with no army on the losing side (100) and its offset (50).
    pub superiority_cap: i64,
    pub superiority_offset: i64,
    /// The personality term by personality ID (`dip.war.personality.<p>`); absent: 0.
    pub personality: BTreeMap<String, i64>,
}

/// Key prefix of the war check constants.
const WAR_PREFIX: &str = "dip.war.";
const WAR_PERSONALITY_PREFIX: &str = "dip.war.personality.";

/// A wizard's units ending a turn near an AI's city (DIP-15; standard `standard rule`), keys
/// `dip.near.*`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct NearRules {
    /// A unit within this many squares of the city counts (2).
    pub radius: i64,
    /// With no treaty, the chance in percent of a DP loss each turn.
    pub chance_pct: i64,
    /// The DP loss: 1d`die`.
    pub die: u32,
    /// Under a treaty the loss is certain on the first turn; the treaty breaks on this turn (3).
    pub break_turns: i64,
    /// The extra DP loss when the treaty breaks.
    pub break_loss: i64,
}

/// Key prefix of the proximity constants.
const NEAR_PREFIX: &str = "dip.near.";

/// `Meta::accumulators` key prefix of the proximity warning counter: `dip.nearTurns.{ai}.{other}`
/// counts the turns `other`'s units have stood near the AI's cities under a treaty (standard
/// `warning progress`). Missing while zero.
pub const NEAR_TURNS_PREFIX: &str = "dip.nearTurns.";

/// A `ruleConstants` key the diplomacy phase needs and the table lacks, or one out of range.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct MissingDiplomacyConstant(pub &'static str);

impl DiplomacyConstants {
    /// Reads the constants from a `ruleConstants` table.
    pub fn from_values(
        values: &BTreeMap<String, i64>,
    ) -> Result<DiplomacyConstants, MissingDiplomacyConstant> {
        let get = |key: &'static str| {
            values
                .get(key)
                .copied()
                .ok_or(MissingDiplomacyConstant(key))
        };
        let dp_min = get("dip.dpMin")?;
        let dp_max = get("dip.dpMax")?;
        if dp_min > dp_max {
            return Err(MissingDiplomacyConstant("dip.dpMin"));
        }
        let drift = get("dip.drift")?;
        if drift < 0 {
            return Err(MissingDiplomacyConstant("dip.drift"));
        }
        let recover = get("dip.recover")?;
        if recover < 0 {
            return Err(MissingDiplomacyConstant("dip.recover"));
        }
        let default_base = get("dip.base.default")?;
        let bases = values
            .iter()
            .filter_map(|(key, value)| key.strip_prefix(BASE_PREFIX).map(|p| (p, *value)))
            .filter(|(p, _)| *p != DEFAULT_BASE)
            .map(|(p, v)| (p.to_string(), v))
            .collect();
        let near = if values.keys().any(|k| k.starts_with(NEAR_PREFIX)) {
            let die = get("dip.near.die")?;
            Some(NearRules {
                radius: get("dip.near.radius")?,
                chance_pct: get("dip.near.chancePct")?,
                die: u32::try_from(die)
                    .ok()
                    .filter(|d| *d > 0)
                    .ok_or(MissingDiplomacyConstant("dip.near.die"))?,
                break_turns: get("dip.near.breakTurns")?,
                break_loss: get("dip.near.breakLoss")?,
            })
        } else {
            None
        };
        let war = if values.keys().any(|k| k.starts_with(WAR_PREFIX)) {
            let die = get("dip.war.checkDie")?;
            Some(WarCheck {
                start_turn: get("dip.war.startTurn")?,
                check_die: u32::try_from(die)
                    .ok()
                    .filter(|d| *d > 0)
                    .ok_or(MissingDiplomacyConstant("dip.war.checkDie"))?,
                threshold: get("dip.war.threshold")?,
                superiority_cap: get("dip.war.superiorityCap")?,
                superiority_offset: get("dip.war.superiorityOffset")?,
                personality: values
                    .iter()
                    .filter_map(|(k, v)| {
                        k.strip_prefix(WAR_PERSONALITY_PREFIX)
                            .map(|p| (p.to_string(), *v))
                    })
                    .collect(),
            })
        } else {
            None
        };
        let hostility = crate::hostility::HostilityRules::from_values(values)
            .map_err(MissingDiplomacyConstant)?;
        let ai_treaties = if values.keys().any(|k| k.starts_with(AI_PREFIX)) {
            let die = get("dip.ai.checkDie")?;
            let check_die = u32::try_from(die)
                .ok()
                .filter(|d| *d > 0)
                .ok_or(MissingDiplomacyConstant("dip.ai.checkDie"))?;
            let tribute_min_gold = get("dip.ai.tributeMinGold")?;
            if tribute_min_gold < 0 {
                return Err(MissingDiplomacyConstant("dip.ai.tributeMinGold"));
            }
            let tribute_pct = get("dip.ai.tributePct")?;
            if !(1..=100).contains(&tribute_pct) {
                return Err(MissingDiplomacyConstant("dip.ai.tributePct"));
            }
            let break_dp = get("dip.ai.breakDp")?;
            Some(AiTreatyRules {
                check_die,
                tribute_min_gold,
                tribute_pct,
                break_dp,
            })
        } else {
            None
        };
        Ok(DiplomacyConstants {
            dp_min,
            dp_max,
            drift,
            recover,
            bases,
            default_base,
            near,
            war,
            hostility,
            ai_treaties,
        })
    }

    /// The base a wizard with this personality starts from (DIP-02, design).
    pub fn base_of(&self, personality: Option<&str>) -> i64 {
        personality
            .and_then(|p| self.bases.get(p).copied())
            .unwrap_or(self.default_base)
    }
}

/// Moves `value` toward `target` by at most `step`, never past it.
fn toward(value: i64, target: i64, step: i64) -> i64 {
    if value < target {
        value.saturating_add(step).min(target)
    } else if value > target {
        value.saturating_sub(step).max(target)
    } else {
        value
    }
}

/// One turn of one relation. A new relation takes its base and starts at it.
fn step(rel: &mut Relation, c: &DiplomacyConstants, personality_base: i64, drift_dp: bool) {
    if !rel.initialised {
        rel.base = personality_base;
        rel.dp = personality_base;
        rel.initialised = true;
    }
    rel.base = rel.base.clamp(c.dp_min, c.dp_max);
    if drift_dp {
        rel.dp = toward(rel.dp, rel.base, c.drift).clamp(c.dp_min, c.dp_max);
    }
    rel.treaty = toward(rel.treaty, 0, c.recover);
    rel.peace = toward(rel.peace, 0, c.recover);
    rel.exchange = toward(rel.exchange, 0, c.recover);
    rel.cold_shoulder = toward(rel.cold_shoulder, 0, c.recover);
}

/// The diplomacy phase (DIP-02, DIP-13). Each AI wizard, in wizard order, gets a relation toward
/// every wizard it is in contact with, then each relation takes one turn. Rows are written only
/// when a relation changes.
fn diplomacy_phase(tx: &mut Tx, c: &DiplomacyConstants) -> Result<PhaseEvents, Reject> {
    let mut events = PhaseEvents::new();
    tick_peace_truces(tx);
    let contacts: Vec<(WizardId, WizardId)> = tx.state().meta().contacts.iter().copied().collect();
    for me in wizard_order(tx, DIPLOMACY) {
        let s = tx.state();
        let Some(row) = s.wizards.get(&me) else {
            continue;
        };
        if row.rule_profile != RuleProfile::Ai {
            continue;
        }
        let partners: BTreeSet<WizardId> = contacts
            .iter()
            .filter_map(|&(a, b)| match (a == me, b == me) {
                (true, _) => Some(b),
                (_, true) => Some(a),
                _ => None,
            })
            .collect();
        let mut relations = row.relations.clone();
        for other in partners {
            relations.entry(other).or_default();
        }
        let base = c.base_of(row.personality.as_deref());
        for (other, rel) in relations.iter_mut() {
            // Aura of Majesty (T-812b, `global:relation`): the caster's relation grows each turn.
            // Do not let natural drift toward `rel.base` cancel the aura's per-turn gain.
            let aura = mysteries_core::enchant::world_sum_by(tx.state(), *other, "global:relation");
            let drift_dp =
                aura == 0 || (aura > 0 && rel.dp < rel.base) || (aura < 0 && rel.dp > rel.base);
            step(rel, c, base, drift_dp);
            if aura != 0 {
                rel.dp = rel.dp.saturating_add(aura).clamp(c.dp_min, c.dp_max);
            }
        }
        if relations != row.relations {
            WizardWriter::new(tx, me).set_relations(relations);
        }
        if let Some(near) = c.near {
            near_cities(tx, me, &near, c.ai_treaties.is_some());
        }
        if let Some(ai) = &c.ai_treaties {
            events.extend(ai_diplomacy(tx, me, ai));
        }
        if let Some(war) = &c.war {
            events.extend(war_check(tx, me, war));
        }
        if let Some(hostility) = &c.hostility {
            crate::hostility::reevaluate(tx, me, hostility);
        }
    }
    Ok(events)
}

/// Counts every active peace truce down by one turn, removing any that expire (DIP-14, T-096).
fn tick_peace_truces(tx: &mut Tx) {
    let mut acc = tx.state().meta().accumulators.clone();
    let mut changed = false;
    let keys: Vec<String> = acc
        .keys()
        .filter(|k| k.starts_with(diplomacy::PEACE_PREFIX))
        .cloned()
        .collect();
    for key in keys {
        let next = acc.get(&key).copied().unwrap_or(0) - 1;
        if next <= 0 {
            acc.remove(&key);
        } else {
            acc.insert(key, next);
        }
        changed = true;
    }
    if changed {
        MetaWriter::new(tx, ()).set_accumulators(acc);
    }
}

/// The cost of `owner`'s units, those on `plane` only when it is given (standard
/// `core rule` sums unit costs on the defender's fortress landmass; the map
/// keeps no landmass, so the plane stands for it).
fn army_cost(s: &GameState, owner: WizardId, plane: Option<u8>) -> i64 {
    let ruleset = s.ruleset();
    s.units
        .iter()
        .filter(|(_, u)| u.owner == Some(owner))
        .filter(|(_, u)| plane.is_none_or(|p| mysteries_core::units::tile_of(u).plane == p))
        .filter_map(|(_, u)| match u.c.get(&ruleset.unit_type_key) {
            Some(mysteries_std::value::Value::Text(t)) => ruleset.builds.get(t).map(|b| b.cost),
            _ => None,
        })
        .fold(0i64, i64::saturating_add)
}

/// The plane of `wizard`'s fortress city, if the content names a fortress and it has one.
fn fortress_plane(s: &GameState, wizard: WizardId) -> Option<u8> {
    mysteries_core::cities::fortress_tile(s, wizard).map(|t| t.plane)
}

/// The army-superiority term (DIP-16; standard `AI war check`): `invader` is the other wizard,
/// `defender` the AI. Negative when the AI's army is the larger, which makes war likelier.
pub fn superiority(invader: i64, defender: i64, war: &WarCheck) -> i64 {
    if defender > invader {
        if invader <= 0 {
            war.superiority_cap.saturating_neg()
        } else {
            (defender.saturating_mul(100) / invader)
                .saturating_neg()
                .saturating_sub(war.superiority_offset)
        }
    } else if defender <= 0 {
        war.superiority_cap
    } else {
        (invader.saturating_mul(100) / defender).saturating_sub(war.superiority_offset)
    }
}

/// The AI `me`'s war check toward each wizard it keeps a relation with (DIP-16, AT-DIP-08). Not
/// at war and no treaty in force (standard's treaty branch needs the objectives and difficulty,
/// T-097); never against a human before `start_turn`. On a 1-in-`check_die` roll the AI declares
/// war when DP + hidden relation + army superiority + personality term is at or below the
/// threshold. The roll is drawn on the AI's `diplomacy` stream.
fn war_check(tx: &mut Tx, me: WizardId, war: &WarCheck) -> PhaseEvents {
    let mut events = PhaseEvents::new();
    let (partners, personality) = {
        let s = tx.state();
        let Some(row) = s.wizards.get(&me) else {
            return events;
        };
        let personality = row
            .personality
            .as_ref()
            .and_then(|p| war.personality.get(p).copied())
            .unwrap_or(0);
        (
            row.relations.keys().copied().collect::<Vec<_>>(),
            personality,
        )
    };
    for other in partners {
        let s = tx.state();
        if diplomacy::status(s, me, other) != diplomacy::TREATY_NONE
            || diplomacy::peace_turns(s, me, other) > 0
        {
            continue;
        }
        let human = s
            .wizards
            .get(&other)
            .is_some_and(|w| w.rule_profile == RuleProfile::Human);
        if human && i64::from(s.meta().turn) < war.start_turn {
            continue;
        }
        let roll = tx.draw_die(diplomacy::DIPLOMACY_STREAM, u64::from(me.0), war.check_die);
        if roll != 1 {
            continue;
        }
        let s = tx.state();
        let Some(dp) = s
            .wizards
            .get(&me)
            .and_then(|w| w.relations.get(&other))
            .map(|r| r.dp)
        else {
            continue;
        };
        let plane = fortress_plane(s, me);
        let term = superiority(army_cost(s, other, plane), army_cost(s, me, plane), war);
        let score = dp
            .saturating_add(diplomacy::hidden_relation(s, me, other))
            .saturating_add(term)
            .saturating_add(personality);
        if score <= war.threshold {
            events.extend(diplomacy::declare_war(tx, me, other));
        }
    }
    events
}

/// Adds `by` to the AI `me`'s DP toward `other`, if it keeps that relation.
fn change_dp(tx: &mut Tx, me: WizardId, other: WizardId, by: i64) {
    let Some(row) = tx.state().wizards.get(&me) else {
        return;
    };
    let mut relations = row.relations.clone();
    let Some(rel) = relations.get_mut(&other) else {
        return;
    };
    rel.dp = rel.dp.saturating_add(by);
    WizardWriter::new(tx, me).set_relations(relations);
}

fn set_counter(tx: &mut Tx, key: String, value: i64) {
    let mut acc = tx.state().meta().accumulators.clone();
    let changed = if value == 0 {
        acc.remove(&key).is_some()
    } else {
        acc.insert(key, value) != Some(value)
    };
    if changed {
        MetaWriter::new(tx, ()).set_accumulators(acc);
    }
}

/// AI-to-AI treaty, tribute, join-war and treaty-break evaluation (T-822c, DIP-04, DIP-14,
/// DIP-16, DIP-17). Processes contacted AI partners in `WizardId` order using `propose_to_ai`.
fn ai_diplomacy(tx: &mut Tx, me: WizardId, ai: &AiTreatyRules) -> PhaseEvents {
    let mut events = PhaseEvents::new();
    let Some(rules) = tx.state().ruleset().diplomacy.clone() else {
        return events;
    };
    let partners: Vec<WizardId> = {
        let s = tx.state();
        if mysteries_core::outcome::is_defeated(s, me) {
            return events;
        }
        let Some(row) = s.wizards.get(&me) else {
            return events;
        };
        row.relations
            .keys()
            .copied()
            .filter(|other| {
                *other != me
                    && !mysteries_core::outcome::is_defeated(s, *other)
                    && diplomacy::in_contact(s, me, *other)
                    && s.wizards.get(other).is_some_and(|r| {
                        r.rule_profile == RuleProfile::Ai
                            && r.relations.get(&me).is_some_and(|rel| rel.initialised)
                    })
            })
            .collect()
    };
    for other in partners {
        let roll = tx.draw_die(diplomacy::DIPLOMACY_STREAM, u64::from(me.0), ai.check_die);
        if roll != 1 {
            continue;
        }
        let s = tx.state();
        let Some(my_row) = s.wizards.get(&me) else {
            continue;
        };
        let Some(my_rel) = my_row.relations.get(&other) else {
            continue;
        };
        let my_dp = my_rel.dp;
        let my_gold = my_row.gold;
        let status = diplomacy::status(s, me, other);
        let proposal = if status == diplomacy::TREATY_WAR {
            rules.peace.map(|_| {
                (
                    mysteries_core::DiploOffer::Peace,
                    mysteries_core::DiploTerms::default(),
                )
            })
        } else if status == diplomacy::TREATY_PACT || status == diplomacy::TREATY_ALLIANCE {
            if my_dp <= ai.break_dp && rules.offers.is_some() {
                Some((
                    mysteries_core::DiploOffer::BreakAlliance,
                    mysteries_core::DiploTerms::default(),
                ))
            } else if status == diplomacy::TREATY_ALLIANCE && rules.offers.is_some() {
                s.wizards
                    .iter()
                    .map(|(id, _)| *id)
                    .find(|&third| {
                        third != me
                            && third != other
                            && !mysteries_core::outcome::is_defeated(s, third)
                            && diplomacy::at_war(s, me, third)
                            && !diplomacy::at_war(s, other, third)
                    })
                    .map(|third| {
                        (
                            mysteries_core::DiploOffer::AskJoinWar,
                            mysteries_core::DiploTerms {
                                third: Some(third.0),
                                ..Default::default()
                            },
                        )
                    })
            } else if status == diplomacy::TREATY_PACT && my_dp >= rules.alliance_min_dp {
                Some((
                    mysteries_core::DiploOffer::Alliance,
                    mysteries_core::DiploTerms::default(),
                ))
            } else {
                None
            }
        } else if my_dp >= rules.pact_min_dp {
            Some((
                mysteries_core::DiploOffer::Pact,
                mysteries_core::DiploTerms::default(),
            ))
        } else if let Some(offers) = rules.offers {
            if my_gold >= ai.tribute_min_gold
                && my_dp > ai.break_dp
                && diplomacy::peace_turns(s, me, other) == 0
            {
                let gold = (my_gold.saturating_mul(ai.tribute_pct) / 100)
                    .max(offers.tribute_gold_per_dp)
                    .min(my_gold);
                (gold > 0).then_some((
                    mysteries_core::DiploOffer::Tribute,
                    mysteries_core::DiploTerms {
                        gold,
                        ..Default::default()
                    },
                ))
            } else {
                None
            }
        } else {
            None
        };
        if let Some((offer, terms)) = proposal {
            if let Ok((_, ev)) = diplomacy::propose_to_ai(tx, me, other, offer, &terms) {
                events.extend(ev);
            }
        }
    }
    events
}

/// Wizard `other`'s units ending a turn near the AI `me`'s cities (DIP-15, AT-DIP-07; standard
/// `standard rule`). Checks humans always and AI partners when `include_ai` is true (T-822c).
fn near_cities(tx: &mut Tx, me: WizardId, near: &NearRules, include_ai: bool) {
    let partners: Vec<WizardId> = {
        let s = tx.state();
        let Some(row) = s.wizards.get(&me) else {
            return;
        };
        row.relations
            .keys()
            .copied()
            .filter(|w| {
                *w != me
                    && s.wizards
                        .get(w)
                        .is_some_and(|r| r.rule_profile == RuleProfile::Human || include_ai)
            })
            .collect()
    };
    for other in partners {
        let key = alloc::format!("{NEAR_TURNS_PREFIX}{}.{}", me.0, other.0);
        let s = tx.state();
        let treaty = diplomacy::status(s, me, other);
        if treaty == diplomacy::TREATY_WAR {
            continue;
        }
        if !diplomacy::units_near_cities(s, other, me, near.radius) {
            set_counter(tx, key, 0);
            continue;
        }
        let stream = u64::from(me.0);
        if treaty == diplomacy::TREATY_PACT || treaty == diplomacy::TREATY_ALLIANCE {
            let turns = s.meta().accumulators.get(&key).copied().unwrap_or(0);
            if turns == 0 {
                let loss = tx.draw_die(diplomacy::DIPLOMACY_STREAM, stream, near.die);
                change_dp(tx, me, other, -i64::from(loss));
                set_counter(tx, key, 1);
            } else if turns.saturating_add(1) < near.break_turns {
                set_counter(tx, key, turns + 1);
            } else {
                set_counter(tx, key, 0);
                change_dp(tx, me, other, near.break_loss.saturating_neg());
                diplomacy::break_treaties(tx, me, other);
                diplomacy::break_treaties(tx, other, me);
            }
        } else {
            set_counter(tx, key, 0);
            let roll = tx.draw_die(diplomacy::DIPLOMACY_STREAM, stream, 100);
            if i64::from(roll) <= near.chance_pct {
                let loss = tx.draw_die(diplomacy::DIPLOMACY_STREAM, stream, near.die);
                change_dp(tx, me, other, -i64::from(loss));
            }
        }
    }
}

/// Installs the diplomacy phase on `state`. A pipeline that names [`DIPLOMACY`] needs
/// it before it runs.
pub fn install_diplomacy_phase(state: &mut GameState, constants: DiplomacyConstants) {
    let constants = Arc::new(constants);
    state
        .phase_rules_mut()
        .register_events(DIPLOMACY, move |tx| diplomacy_phase(tx, &constants));
}

/// Reads the treaty thresholds (DIP-14) and threat effects (DIP-16) from the caller's
/// `ruleConstants` (`dip.pact.*`, `dip.alliance.*`, `dip.threat.*`). The ruleset's `diplomacy` is
/// set from the result by the caller (T-096).
pub fn treaty_rules_from_values(
    values: &BTreeMap<String, i64>,
) -> Result<mysteries_core::ruleset::DiploRules, MissingDiplomacyConstant> {
    let get = |key: &'static str| {
        values
            .get(key)
            .copied()
            .ok_or(MissingDiplomacyConstant(key))
    };
    let default_base = values.get("dip.base.default").copied().unwrap_or(0);
    let mut bases = BTreeMap::new();
    for (key, value) in values {
        if let Some(p) = key.strip_prefix(BASE_PREFIX) {
            if p != DEFAULT_BASE {
                bases.insert(p.to_string(), *value);
            }
        }
    }
    Ok(mysteries_core::ruleset::DiploRules {
        pact_min_dp: get("dip.pact.minDp")?,
        pact_gain: get("dip.pact.gain")?,
        alliance_min_dp: get("dip.alliance.minDp")?,
        alliance_gain: get("dip.alliance.gain")?,
        threat_temp: get("dip.threat.temp")?,
        threat_core: get("dip.threat.core")?,
        breaking: break_rules_from_values(values)?,
        peace: peace_rules_from_values(values)?,
        offers: offer_rules_from_values(values)?,
        default_base,
        bases,
    })
}

/// Key prefix of the live diplomacy offer constants (T-822b).
const OFFER_PREFIX: &str = "dip.offer.";

/// Reads the live offer parameters (`dip.offer.*` plus `dip.favourableExchange` and
/// `dip.exchange.*`). `None` when the table has no `dip.offer.` key; refused by name when it has
/// some but not all.
pub fn offer_rules_from_values(
    values: &BTreeMap<String, i64>,
) -> Result<Option<mysteries_core::ruleset::OfferRules>, MissingDiplomacyConstant> {
    if !values.keys().any(|k| k.starts_with(OFFER_PREFIX)) {
        return Ok(None);
    }
    let get = |key: &'static str| {
        values
            .get(key)
            .copied()
            .ok_or(MissingDiplomacyConstant(key))
    };
    Ok(Some(mysteries_core::ruleset::OfferRules {
        tribute_gold_per_dp: get("dip.offer.tributeGoldPerDp")?,
        threat_payout_pct: get("dip.offer.threatPayoutPct")?,
        exchange_min_dp: get("dip.offer.exchangeMinDp")?,
        exchange_roll_base: get("dip.offer.exchangeRollBase")?,
        exchange_gain: get("dip.favourableExchange")?,
        exchange_temp: get("dip.exchange.temp")?,
        exchange_fail: get("dip.exchange.failedTemp")?,
        join_war_min_dp: get("dip.offer.joinWarMinDp")?,
        join_war_gain: get("dip.offer.joinWarGain")?,
    }))
}

/// Installs the live diplomacy offer hooks on `state` (T-822b, design):
/// - `exchange_accepted`: `overland_effects::exchange_accepted` ();
/// - `pay_after_threat`: `overland_effects::pay_after_threat` ();
/// - `spell_receivable`: checks `spells` for researchability (`research_cost.is_some()`, excluding
///   Spell of Dominion) and rejects realms listed in `exclusive_realms` of any realm where the
///   receiving wizard already owns at least one book.
pub fn install_diplomacy_hooks(
    state: &mut GameState,
    spells: Arc<crate::spells::SpellCatalogue>,
    exclusive_realms: BTreeMap<String, Vec<String>>,
) {
    let spell_receivable = Arc::new(move |s: &GameState, wizard: WizardId, id: &str| -> bool {
        if id == crate::research::ULTIMATE_SPELL {
            return false;
        }
        let Some(spec) = spells.spell(id) else {
            return false;
        };
        if spec.research_cost.is_none() {
            return false;
        }
        let Some(row) = s.wizards.get(&wizard) else {
            return false;
        };
        let excluded = exclusive_realms.get(&spec.realm).is_some_and(|opposites| {
            opposites
                .iter()
                .any(|other| row.realm_books.get(other).copied().unwrap_or(0) > 0)
        });
        !excluded
    });
    state
        .phase_rules_mut()
        .set_diplo_hooks(mysteries_core::DiploHooks {
            exchange_accepted: Some(crate::overland_effects::exchange_accepted),
            pay_after_threat: Some(crate::overland_effects::pay_after_threat),
            spell_receivable: Some(spell_receivable),
        });
}

/// Key prefix of the peace treaty constants (DIP-14, T-096).
const PEACE_PREFIX: &str = "dip.peace.";

/// Reads the peace treaty constants (DIP-14) from `dip.peace.*`. `None` when the table has no
/// `dip.peace.` key; refused by name when it has some but not all.
pub fn peace_rules_from_values(
    values: &BTreeMap<String, i64>,
) -> Result<Option<mysteries_core::ruleset::PeaceRules>, MissingDiplomacyConstant> {
    if !values.keys().any(|k| k.starts_with(PEACE_PREFIX)) {
        return Ok(None);
    }
    let get = |key: &'static str| {
        values
            .get(key)
            .copied()
            .ok_or(MissingDiplomacyConstant(key))
    };
    let die = get("dip.peace.durationDie")?;
    let duration_die = u32::try_from(die)
        .ok()
        .filter(|d| *d > 0)
        .ok_or(MissingDiplomacyConstant("dip.peace.durationDie"))?;
    Ok(Some(mysteries_core::ruleset::PeaceRules {
        gain: get("dip.peace.gain")?,
        duration_base: get("dip.peace.durationBase")?,
        duration_die,
    }))
}

/// Key prefix of the treaty-breaking constants (DIP-15, T-096a).
const BREAK_PREFIX: &str = "dip.break.";
/// Key prefix of a personality's oath-breaker multiplier: `dip.break.oathFactor.<personality>`.
const OATH_FACTOR_PREFIX: &str = "dip.break.oathFactor.";

/// Reads the treaty-breaking penalties (DIP-15) from `dip.break.*`. `None` when the table has no
/// `dip.break.` key; refused by name when it has some but not all.
pub fn break_rules_from_values(
    values: &BTreeMap<String, i64>,
) -> Result<Option<mysteries_core::ruleset::BreakRules>, MissingDiplomacyConstant> {
    if !values.keys().any(|k| k.starts_with(BREAK_PREFIX)) {
        return Ok(None);
    }
    let get = |key: &'static str| {
        values
            .get(key)
            .copied()
            .ok_or(MissingDiplomacyConstant(key))
    };
    let die = get("dip.break.relationDie")?;
    let relation_die =
        u32::try_from(die).map_err(|_| MissingDiplomacyConstant("dip.break.relationDie"))?;
    let oath_factors = values
        .iter()
        .filter_map(|(k, v)| {
            k.strip_prefix(OATH_FACTOR_PREFIX)
                .map(|p| (p.to_string(), *v))
        })
        .collect();
    Ok(Some(mysteries_core::ruleset::BreakRules {
        relation_die,
        modifier: get("dip.break.modifier")?,
        others: get("dip.break.others")?,
        oath_pact: get("dip.break.oathPact")?,
        oath_alliance: get("dip.break.oathAlliance")?,
        oath_factors,
    }))
}
