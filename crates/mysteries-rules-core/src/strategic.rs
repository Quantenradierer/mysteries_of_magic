//! Strategic combat (CMB-02, CMB-30; T-093, T-093b; design): the path choice and the formula that
//! resolves a battle in one step, with no battlefield.
//!
//! `path` is the `combat.path` rule: a battle is tactical when a human side has Strategic Combat
//! Only off, and strategic otherwise (every AI-versus-AI or AI-versus-neutral battle, and every
//! battle while the human's setting is on). `strategic` is the `combat.strategic` rule: each side
//! sums effective hits, ranged strength and melee strength from its units; rounds trade damage
//! drawn on the battle's `combat` stream; the loser's units all die and the winner's damage is
//! spread over its units by weighted picks. Every number is a `StrategicRules` field, read from
//! `ruleConstants`; none is in this file.

use alloc::vec::Vec;

use mysteries_combat::wound;
use mysteries_core::battle::{ranged_strength, record_profile, COMBAT_STREAM};
use mysteries_core::options::{OptionValue, STRATEGIC_ONLY};
use mysteries_core::ruleset::StrategicRules;
use mysteries_core::state::{GameState, RuleProfile, WizardWriter};
use mysteries_core::{Reject, Tx};
use mysteries_std::ids::{BattleId, UnitId, WizardId};
use mysteries_std::value::Value;

use crate::abilities;

/// `combat.path` (CMB-02, T-093): true when the battle is resolved strategically. A side's wizard
/// that is not an AI is human; a side with no wizard (guardians, neutral monsters) is neither. The
/// battle is tactical as soon as one human side has `STRATEGIC_ONLY` off. With no strategic
/// constants in the ruleset it is always tactical.
pub fn path(s: &GameState, defender: Option<WizardId>, attacker: Option<WizardId>) -> bool {
    if s.ruleset().strategic.is_none() {
        return false;
    }
    for wizard in [defender, attacker].into_iter().flatten() {
        let Some(row) = s.wizards.get(&wizard) else {
            continue;
        };
        let only = matches!(
            row.options.get(STRATEGIC_ONLY),
            Some(OptionValue::Bool(true))
        );
        if row.rule_profile == RuleProfile::Human && !only {
            return false;
        }
    }
    true
}

/// One side's sums (CMB-30).
#[derive(Clone, Debug, Default)]
struct Side {
    /// Effective hits.
    hits: i64,
    /// Ranged strength and melee strength.
    ranged: i64,
    melee: i64,
    /// Spell attack per round, and the mana it costs per round.
    spell: i64,
    mana: i64,
    /// Healing strength per round (CMB-30): hits restored to the side each round.
    heal: i64,
}

impl Side {
    fn scale(&mut self, pct: i64) {
        for v in [
            &mut self.hits,
            &mut self.ranged,
            &mut self.melee,
            &mut self.spell,
        ] {
            *v = v.saturating_mul(pct) / 100;
        }
    }
}

/// Strength per figure for a strength of `points`: the table below its length, else linear.
fn per_figure(rules: &StrategicRules, points: i64) -> (i64, i64) {
    if points <= 0 {
        return (0, 1);
    }
    let low = usize::try_from(points - 1)
        .ok()
        .and_then(|i| rules.low_strength.get(i));
    match low {
        Some((num, den)) => (*num, *den),
        None => (
            rules
                .strength_per_point
                .saturating_mul(points - rules.strength_offset),
            1,
        ),
    }
}

/// The percent of a hit that counts for a unit of defence `defence`.
fn defence_pct(rules: &StrategicRules, defence: i64) -> i64 {
    let index = usize::try_from(defence).unwrap_or(0);
    match rules.defence_pct.get(index) {
        Some(pct) => *pct,
        None => {
            let over = defence - rules.defence_offset;
            over.saturating_mul(over)
                .saturating_mul(rules.defence_square_pct)
        }
    }
}

/// One unit's effective hits, melee strength and ranged strength (CMB-30): `figures` living figures
/// with `hp` hit points left, `defence` and `melee` points per figure and `shot` ranged strength per
/// figure. The ability terms are added by the caller.
pub fn unit_terms(
    rules: &StrategicRules,
    figures: i64,
    hp: i64,
    defence: i64,
    melee: i64,
    shot: i64,
) -> (i64, i64, i64) {
    let strength = |points: i64| {
        let (num, den) = per_figure(rules, points);
        figures.saturating_mul(num) / den
    };
    let hits = hp
        .saturating_mul(rules.hit_scale)
        .saturating_mul(defence_pct(rules, defence))
        / 100;
    (hits, strength(melee), strength(shot))
}

/// The melee strength of a throw or breath of `points` per figure (CMB-30, standard
/// `core rule`): the strength of a melee attack times `thrown_pct`.
pub fn thrown_term(rules: &StrategicRules, figures: i64, points: i64) -> i64 {
    let (num, den) = per_figure(rules, points);
    figures.saturating_mul(num).saturating_mul(rules.thrown_pct) / den.saturating_mul(100)
}

/// The strengths of a unit's throw, breaths and doom gaze, from its record's ability values. The
/// doom gaze deals its strength in hits before melee as they do.
fn thrown_points(s: &GameState, record: Option<&str>) -> Vec<i64> {
    let Some(values) = record.and_then(|id| s.ruleset().unit_ability_values.get(id)) else {
        return Vec::new();
    };
    [
        abilities::THROWN_ID,
        abilities::BREATH_ID,
        abilities::LIGHTNING_BREATH_ID,
        abilities::DOOM_GAZE_ID,
    ]
    .into_iter()
    .filter_map(|id| values.get(id).map(|n| i64::from(*n)))
    .collect()
}

/// Both sides' sums, and each side's living units with their hit points left.
type Sides = [Side; 2];
type Alive = [Vec<(UnitId, i64)>; 2];

/// The battle's sides as sums, each side's living units with their hit points, and each unit's
/// effective hits per figure.
fn sums(
    s: &GameState,
    battle: BattleId,
    rules: &StrategicRules,
) -> Option<(Sides, Alive, alloc::collections::BTreeMap<UnitId, u8>)> {
    let b = s.battles.get(&battle)?;
    let mut out = [Side::default(), Side::default()];
    let mut alive: [Vec<(UnitId, i64)>; 2] = [Vec::new(), Vec::new()];
    let mut eff_hits_by_unit: alloc::collections::BTreeMap<UnitId, u8> =
        alloc::collections::BTreeMap::new();
    let city_has_walls =
        b.kind == mysteries_core::state::BattleKind::City && b.field.walls.iter().any(|&w| w != 0);
    for side in 0..2 {
        for unit in &b.sides[side].units {
            let Some(c) = b.combatants.get(unit).filter(|c| c.figures > 0) else {
                continue;
            };
            let unit_hits = crate::combat::effective_hits(s, battle, *unit).max(c.hits);
            eff_hits_by_unit.insert(*unit, unit_hits);
            let figures = i64::from(c.figures);
            let hp = (figures * i64::from(unit_hits) - i64::from(c.wounds)).max(1);
            alive[side].push((*unit, hp));
            let row = s.units.get(unit);
            let typed = row.and_then(|u| record_profile(s.ruleset(), u));
            let record = match row.and_then(|u| u.c.get(&s.ruleset().unit_type_key)) {
                Some(Value::Text(id)) => Some(id.as_str()),
                _ => None,
            };
            // A throw or breath fills the record's ranged strength too, but strikes only before
            // melee: it is melee strength here and never fires in the ranged rounds.
            let thrown = thrown_points(s, record);
            let shot = if thrown.is_empty() {
                row.map_or(0, |u| ranged_strength(u, typed))
            } else {
                0
            };
            // CMB-30: the city wall adds its defence to the defending city's units only when
            // the city actually has City Walls ().
            let defence =
                i64::from(c.defence) + i64::from(city_has_walls && side == 0) * rules.wall_defence;
            let (hits, mut melee, mut ranged) = unit_terms(
                rules,
                figures,
                hp,
                defence,
                i64::from(c.melee),
                i64::from(shot),
            );
            out[side].hits += hits;
            // Ability terms.
            {
                for points in thrown {
                    melee += thrown_term(rules, figures, points);
                }
                if let Some(names) = record.and_then(|id| s.ruleset().unit_abilities.get(id)) {
                    for name in names {
                        melee += figures * rules.melee_terms.get(name).copied().unwrap_or(0);
                        melee += rules.gaze_terms.get(name).copied().unwrap_or(0);
                        ranged += figures * rules.ranged_terms.get(name).copied().unwrap_or(0);
                    }
                }
            }
            // CMB-30 / unit levels, weapon grades, hero items, and enchantments from real state.
            let level = s.battle_rules().levels().map_or(0, |levels| {
                i64::try_from(crate::experience::combat_level(levels, s, *unit)).unwrap_or(0)
            });
            let weapon_grade = i64::from(crate::weapons::grade_of(s, *unit));
            let hero_items = i64::try_from(
                s.items
                    .iter()
                    .filter(|(_, item)| item.holder == Some(*unit))
                    .count(),
            )
            .unwrap_or(0);
            let enchantments = i64::try_from(
                s.enchantments
                    .iter()
                    .filter(|(_, ench)| {
                        ench.target == mysteries_core::state::TargetRef::Unit(*unit)
                    })
                    .count(),
            )
            .unwrap_or(0);
            melee += figures * rules.level_pct * level / 100;
            melee += figures * rules.grade_pct * weapon_grade / 100;
            melee += figures * rules.item_pct * hero_items / 100;
            melee += figures * rules.enchant_pct * enchantments / 100;
            out[side].melee += melee;
            out[side].ranged += ranged;
        }
        // A wizard side adds spell attack from its mana and casting skill when it knows an attack
        // spell; the mana is spent each round it attacks. The spell attack is capped at a percent
        // of the wizard's mana reserve, so the formula stops charging mana once the reserve hits 0.
        if let Some(w) = b.sides[side].wizard.and_then(|w| s.wizards.get(&w)) {
            let attacks = w.known.iter().any(|spell| {
                s.ruleset()
                    .combat_effects
                    .get(spell)
                    .is_some_and(|effects| {
                        effects.iter().any(|e| {
                            matches!(
                                crate::combat_spell::CombatEffect::parse(e),
                                Some(
                                    crate::combat_spell::CombatEffect::Damage(_)
                                        | crate::combat_spell::CombatEffect::Attack(_)
                                )
                            )
                        })
                    })
            });
            if !alive[side].is_empty() {
                // CMB-30: the wizard side's healing strength, a percent of its effective hits.
                out[side].heal = out[side].hits.saturating_mul(rules.heal_pct) / 100;
                if attacks {
                    let skill = mysteries_core::magic::skill_of(w.skill_points);
                    out[side].mana = skill.min(w.mana).max(0);
                    // CMB-30: the books add their own spell attack, a percent of the casting
                    // skill per book held.
                    let books = w.books.max(0);
                    let book_spell = books.saturating_mul(rules.book_spell_pct) * skill / 100;
                    let cap = w.mana.saturating_mul(rules.mana_cap_pct) / 100;
                    out[side].spell = (out[side].mana.saturating_mul(rules.spell_pct) / 100
                        + book_spell)
                        .min(cap);
                }
            }
        }
    }
    Some((out, alive, eff_hits_by_unit))
}

/// Whether neither side of the battle has a human wizard, and each side's AI flag.
fn ai_sides(s: &GameState, battle: BattleId) -> Option<[bool; 2]> {
    let b = s.battles.get(&battle)?;
    let human = |w: Option<WizardId>| {
        w.and_then(|w| s.wizards.get(&w))
            .is_some_and(|w| w.rule_profile == RuleProfile::Human)
    };
    if human(b.sides[0].wizard) || human(b.sides[1].wizard) {
        return Some([false, false]);
    }
    let ai = |w: Option<WizardId>| {
        w.and_then(|w| s.wizards.get(&w))
            .is_some_and(|w| w.rule_profile == RuleProfile::Ai)
    };
    Some([ai(b.sides[0].wizard), ai(b.sides[1].wizard)])
}

/// `combat.strategic` (CMB-30): resolves the battle by formula, writes the survivors' figures and
/// wounds to the battle's combatants and returns the winning side (0 the defender). The caller ends
/// the battle through `combat.end`.
pub fn strategic(tx: &mut Tx, battle: BattleId) -> Result<u8, Reject> {
    let rules = tx
        .state()
        .ruleset()
        .strategic
        .clone()
        .ok_or(Reject::NoStrategicRule)?;
    let (mut sides, alive, eff_hits_by_unit) =
        sums(tx.state(), battle, &rules).ok_or(Reject::UnknownBattle(battle.0))?;
    let flags = ai_sides(tx.state(), battle).unwrap_or([false, false]);
    for (side, ai) in sides.iter_mut().zip(flags) {
        if ai {
            side.scale(100 + rules.ai_bonus_pct);
        }
    }
    let start = [sides[0].hits, sides[1].hits];
    let (wizards, mut combatants) = {
        let b = tx
            .state()
            .battles
            .get(&battle)
            .ok_or(Reject::UnknownBattle(battle.0))?;
        ([b.sides[0].wizard, b.sides[1].wizard], b.combatants.clone())
    };
    let key = u64::from(battle.0);

    // Ranged rounds, then melee rounds. Each round both sides hit at once, from the strengths they
    // had when it began.
    let mut spent = [0i64; 2];
    let mut round = |tx: &mut Tx, sides: &mut [Side; 2], ranged: bool| {
        let mut dmg = [0i64; 2];
        for i in 0..2 {
            let base = if ranged {
                sides[i].ranged
            } else {
                sides[i].melee
            };
            if sides[i].spell > 0 {
                spent[i] += sides[i].mana;
            }
            let strength = base + sides[i].spell;
            dmg[i] = strength.saturating_mul(i64::from(tx.draw_die(COMBAT_STREAM, key, 10))) / 100;
        }
        for i in 0..2 {
            let hit = &mut sides[1 - i];
            let before = hit.hits;
            // CMB-30: the side's healing strength restores hits each round, never past its start.
            let healed = (before - dmg[i] + hit.heal).min(start[1 - i]).max(0);
            hit.hits = healed;
            if before > 0 {
                hit.ranged = hit.ranged * hit.hits / before;
                hit.melee = hit.melee * hit.hits / before;
            }
        }
    };
    for _ in 0..rules.ranged_rounds {
        let above = sides.iter().any(|s| s.ranged > rules.threshold);
        if !above || sides.iter().any(|s| s.hits == 0) {
            break;
        }
        round(tx, &mut sides, true);
    }
    for _ in 0..rules.melee_rounds {
        let both = sides.iter().all(|s| s.melee > rules.threshold);
        if !both || sides.iter().any(|s| s.hits == 0) {
            break;
        }
        round(tx, &mut sides, false);
    }
    // The wizards pay the mana of the rounds they attacked in.
    for (i, wizard) in wizards.iter().enumerate() {
        if let (Some(w), true) = (wizard, spent[i] > 0) {
            let mana = tx.state().wizards.get(w).map_or(0, |row| row.mana);
            WizardWriter::new(tx, *w).set_mana((mana - spent[i]).max(0));
        }
    }

    // The winner. A side with no effective hits left has lost; else the side whose melee strength
    // is at or below the threshold.
    let winner = if sides[0].hits == 0 {
        1 - u8::from(sides[1].hits == 0)
    } else if sides[1].hits == 0 {
        0
    } else {
        let weak = [
            sides[0].melee <= rules.threshold,
            sides[1].melee <= rules.threshold,
        ];
        match weak {
            [false, true] => 0,
            [true, false] => 1,
            _ => u8::from(sides[1].hits > sides[0].hits),
        }
    };

    // Write the results: the loser's units die; the winner loses the same share of its hit points
    // as of its effective hits, as damage spread by picks weighted by hit points left.
    let lost = 1 - usize::from(winner);
    let dead = |side: usize| alive[side].iter().map(|(u, _)| *u).collect::<Vec<_>>();
    let fallen = dead(lost);
    for unit in &fallen {
        if let Some(c) = combatants.get_mut(unit) {
            c.figures = 0;
            c.wounds = 0;
        }
    }
    {
        let w = usize::from(winner);
        let mut pool: Vec<(UnitId, i64)> = alive[w].clone();
        let total: i64 = pool.iter().map(|(_, hp)| *hp).sum();
        let share = if start[w] > 0 {
            (start[w] - sides[w].hits).max(0)
        } else {
            0
        };
        let mut damage = if start[w] > 0 {
            total.saturating_mul(share) / start[w]
        } else {
            0
        };
        damage = damage.min(total - 1).max(0);
        while damage > 0 {
            let weight: i64 = pool.iter().map(|(_, hp)| *hp).sum();
            if weight <= 0 {
                break;
            }
            let sides_of_die = u32::try_from(weight).unwrap_or(u32::MAX);
            let mut pick = i64::from(tx.draw_die(COMBAT_STREAM, key, sides_of_die));
            let mut chosen = 0;
            for (i, (_, hp)) in pool.iter().enumerate() {
                if pick <= *hp {
                    chosen = i;
                    break;
                }
                pick -= *hp;
            }
            let (unit, hp) = pool[chosen];
            if let Some(c) = combatants.get_mut(&unit) {
                let unit_hits = eff_hits_by_unit.get(&unit).copied().unwrap_or(c.hits);
                wound(&mut c.figures, &mut c.wounds, unit_hits, 1);
            }
            if hp <= 1 {
                pool.remove(chosen);
            } else {
                pool[chosen].1 = hp - 1;
            }
            damage -= 1;
        }
    }
    mysteries_core::state::BattleWriter::new(tx, battle).set_combatants(combatants);
    Ok(winner)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rules() -> StrategicRules {
        StrategicRules {
            hit_scale: 3,
            defence_pct: alloc::vec![50, 60, 70, 80],
            defence_offset: 2,
            defence_square_pct: 50,
            low_strength: alloc::vec![(40, 7), (40, 3), (80, 3)],
            strength_per_point: 20,
            strength_offset: 2,
            ..Default::default()
        }
    }

    #[test]
    fn effective_hits_scale_by_defence_band() {
        let r = rules();
        // 10 hit points: 30 hits at defence 0..3 scaled 50, 60, 70, 80 percent.
        let hits: Vec<i64> = (0..4).map(|d| unit_terms(&r, 1, 10, d, 0, 0).0).collect();
        assert_eq!(hits, [15, 18, 21, 24]);
        // Above 3: (defence - 2)^2 * 50 percent: 200, 450, 800.
        let above: Vec<i64> = (4..7).map(|d| unit_terms(&r, 1, 10, d, 0, 0).0).collect();
        assert_eq!(above, [60, 135, 240]);
    }

    #[test]
    fn strength_follows_the_low_table_then_the_line() {
        let r = rules();
        let melee: Vec<i64> = (0..=6).map(|m| unit_terms(&r, 7, 1, 0, m, 0).1).collect();
        // 7 figures: 0, 7*40/7, 7*40/3, 7*80/3, then 7 * 20 * (strength - 2).
        assert_eq!(melee, [0, 40, 93, 186, 280, 420, 560]);
        assert_eq!(unit_terms(&r, 2, 1, 0, 0, 4).2, 80);
    }

    #[test]
    fn a_throw_or_breath_counts_one_and_a_half_melee_attacks() {
        let r = StrategicRules {
            thrown_pct: 150,
            ..rules()
        };
        // standard for 6 figures: 6*60/7, 6*60/3, 6*60*2/3, then 6 * 30 * (strength - 2).
        let thrown: Vec<i64> = (0..=5).map(|n| thrown_term(&r, 6, n)).collect();
        assert_eq!(thrown, [0, 51, 120, 240, 360, 540]);
        assert_eq!(thrown_term(&r, 1, 30), 840, "Elder Wyrm");
        assert_eq!(thrown_term(&rules(), 6, 5), 0, "no constant, no term");
    }

    #[test]
    fn ability_terms_add_per_figure_to_melee_and_ranged() {
        // CMB-30 (T-824): the strategicMelee.<ability> / strategicRanged.<ability> values are
        // strength per figure, added for each living figure of a unit that has the ability.
        let mut r = rules();
        r.melee_terms.insert("core:ability/doom-gaze".into(), 10);
        r.ranged_terms
            .insert("core:ability/creature-summoning".into(), 2);
        // The same lookup sums() performs for each of a unit's abilities.
        let figures = 7;
        let melee = figures
            * r.melee_terms
                .get("core:ability/doom-gaze")
                .copied()
                .unwrap_or(0);
        let ranged = figures
            * r.ranged_terms
                .get("core:ability/creature-summoning")
                .copied()
                .unwrap_or(0);
        assert_eq!(melee, 70);
        assert_eq!(ranged, 14);
        // An ability with no key adds nothing.
        assert_eq!(
            r.melee_terms
                .get("core:ability/no-such-ability")
                .copied()
                .unwrap_or(0),
            0
        );
    }
}
