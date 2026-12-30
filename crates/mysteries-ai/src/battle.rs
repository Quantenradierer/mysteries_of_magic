//! The combat AI (CMB-29, CMB-02; T-094, T-094a, T-094a1): chooses a side's next battle command from
//! the battle as the seat sees it. Target choice and movement come first (T-094), then at most one
//! scored spell per combat turn (T-094a1). The Auto toggle (T-094a) hands a human side to the same
//! function.
//!
//! It never writes state. A candidate act is checked with the core's own validation
//! (`GameState::check_command`), and a spell is also tried on a what-if copy of the view's state
//! with the same rules installed, so a cast the core would refuse (not enough mana after the
//! distance cost, a spell ward) is never sent. Choices draw from no stream: every tie ends in the
//! unit or cell ID, so the same battle gives the same command.

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::vec::Vec;

use mysteries_combat::{adjacent, can_breach, distance, walk, Act, Cell, Combatant};
use mysteries_core::battle::{
    movement_profile, ranged_strength, record_profile, standing, HERO_MARK,
};
use mysteries_core::state::{Battle, GameState, Seat, SeatController, TargetRef, Unit};
use mysteries_core::{Command, CommandEnvelope};
use mysteries_rules::{EffectIndex, Holder, TagId};
use mysteries_rules_core::abilities::{
    battle_index, DEATH_IMMUNITY, FIRE_IMMUNITY, MAGIC_IMMUNITY, WALL_CRUSHER,
};
use mysteries_rules_core::ai_combat::CombatProfile;
use mysteries_rules_core::combat::{
    can_melee, can_ranged, caster_pool, CHARGES_USED, HERO_MANA,
};
use mysteries_rules_core::combat_effects::CHAOS_REALM;
use mysteries_rules_core::combat_spell::{AttackShape, CombatEffect, DispelKind};
use mysteries_rules_core::combat_spells;
use mysteries_rules_core::encounter_sites::DEATH_REALM;
use mysteries_std::ids::{BattleId, SeatId, UnitId, WizardId};
use mysteries_std::value::Value;

/// The command `seat` sends next in battle `id`, or `None` when it is not the seat's side to act
/// (or the battle is gone). A side with units left always gets a command: the last resort is
/// `Done` for a unit, so a caller that keeps asking ends the combat turn.
pub fn next_command(
    state: &GameState,
    seat: SeatId,
    id: BattleId,
    profile: &CombatProfile,
) -> Option<Command> {
    let battle = state.battles.get(&id)?;
    let active = usize::from(battle.active);
    let wizard = battle.sides[active].wizard?;
    if state.wizards.get(&wizard)?.seat != seat {
        return None;
    }
    // Heroes are not bound by the wizard's once-per-turn cast limit (CMB-15, HER-07, ):
    // their casts are tried every combat turn, the wizard's own cast keeps the limit.
    if let Some(cast) = hero_spell(state, seat, id, battle, profile) {
        return Some(cast);
    }
    if battle.sides[active].cast_turn != battle.turn {
        if let Some(cast) = wizard_spell(state, seat, id, battle, profile) {
            return Some(cast);
        }
    }
    let unit = battle.sides[active].units.iter().copied().find(|u| {
        battle
            .combatants
            .get(u)
            .is_some_and(|c| c.figures > 0 && !c.done)
    })?;
    let act = unit_act(state, seat, id, battle, unit);
    Some(Command::BattleAct { battle: id.0, act })
}

fn legal(state: &GameState, seat: SeatId, id: BattleId, act: &Act) -> bool {
    let cmd = Command::BattleAct {
        battle: id.0,
        act: act.clone(),
    };
    match act {
        Act::Melee { .. } | Act::Ranged { .. } | Act::Breach { .. } | Act::Summon { .. } => {
            castable(state, seat, &cmd)
        }
        _ => state.check_command(seat, &cmd).is_ok(),
    }
}

/// Hit points a combatant has left.
pub(crate) fn hit_points(c: &Combatant) -> i64 {
    (i64::from(c.figures) * i64::from(c.hits) - i64::from(c.wounds)).max(1)
}

/// The expected damage of one attack of `strength` points per figure against `foe`: the attacker's
/// figures times its strength times the base chance to hit, in percent of one hit point.
fn expected(state: &GameState, c: &Combatant, strength: i64) -> i64 {
    i64::from(c.figures) * strength * i64::from(state.ruleset().combat_base_chance) / 100
}

/// The score of striking `foe`: kills outrank damage, and among equal outcomes the weaker foe goes
/// first. Higher is better.
fn strike_score(damage: i64, foe: &Combatant) -> i64 {
    let hp = hit_points(foe);
    let dealt = damage.min(hp);
    let kill = i64::from(damage >= hp) * 1000;
    kill + dealt * 100 / hp
}

/// Whether `unit` holds `tag` in `index`.
fn has_tag(state: &GameState, index: &EffectIndex, unit: UnitId, tag: TagId) -> bool {
    let owner = state
        .units
        .get(&unit)
        .and_then(|u| u.owner)
        .unwrap_or(WizardId(0));
    index
        .has_tag(tag, Holder::Unit { id: unit, owner }, &[])
        .unwrap_or(false)
}

/// Whether `unit` is immune to a spell of `realm` (or `illusion` armour-piercing).
fn is_immune(
    state: &GameState,
    index: &EffectIndex,
    unit: UnitId,
    realm: &str,
    illusion: bool,
) -> bool {
    has_tag(state, index, unit, MAGIC_IMMUNITY)
        || (realm == DEATH_REALM && has_tag(state, index, unit, DEATH_IMMUNITY))
        || (realm == CHAOS_REALM && has_tag(state, index, unit, FIRE_IMMUNITY))
        || (illusion
            && mysteries_rules_core::combat::sees_through_illusion_state(state, index, unit))
}

/// The act of a unit that has not finished: shoot, strike, close in, or finish.
fn unit_act(state: &GameState, seat: SeatId, id: BattleId, battle: &Battle, unit: UnitId) -> Act {
    let done = Act::Done { unit: unit.0 };
    let Some(me) = battle.combatants.get(&unit) else {
        return done;
    };
    let active = usize::from(battle.active);
    let foes: Vec<(UnitId, Combatant)> = battle.sides[1 - active]
        .units
        .iter()
        .filter(|u| standing(battle, **u))
        .filter_map(|u| battle.combatants.get(u).map(|c| (*u, *c)))
        .collect();
    if foes.is_empty() {
        return done;
    }
    let row = state.units.get(&unit);
    let index = battle_index(state, id);
    let can_extra_melee = mysteries_core::battle::has_haste(state, unit) && me.moves > 0;
    if !me.struck {
        // Ranged first: the best target on the field, at any range.
        let shot = row.map_or(0, |u| {
            ranged_strength(u, record_profile(state.ruleset(), u))
        });
        let can_pay_shot = me.ammo > 0
            || row
                .and_then(mysteries_core::battle::mana_pool)
                .is_some_and(|m| m >= row.map_or(0, mysteries_core::battle::shot_mana));
        if shot > 0 && can_pay_shot {
            let mut targets: Vec<(i64, UnitId)> = foes
                .iter()
                .filter(|(f, _)| can_ranged(state, &index, id, unit, *f))
                .map(|(f, c)| (strike_score(expected(state, me, i64::from(shot)), c), *f))
                .collect();
            targets.sort_by_key(|(score, f)| (::core::cmp::Reverse(*score), f.0));
            for (_, target) in targets {
                let act = Act::Ranged {
                    unit: unit.0,
                    target: target.0,
                };
                if legal(state, seat, id, &act) {
                    return act;
                }
            }
        }
    }
    if !me.struck || can_extra_melee {
        // Then the best adjacent foe in melee.
        let mut targets: Vec<(i64, UnitId)> = foes
            .iter()
            .filter(|(f, c)| adjacent(me.at, c.at) && can_melee(state, &index, unit, *f))
            .map(|(f, c)| {
                (
                    strike_score(expected(state, me, i64::from(me.melee)), c),
                    *f,
                )
            })
            .collect();
        targets.sort_by_key(|(score, f)| (::core::cmp::Reverse(*score), f.0));
        for (_, target) in targets {
            let act = Act::Melee {
                unit: unit.0,
                target: target.0,
            };
            if legal(state, seat, id, &act) {
                return act;
            }
        }
    }
    if !me.struck
        && has_tag(
            state,
            &index,
            unit,
            mysteries_rules_core::abilities::CREATURE_SUMMONING,
        )
    {
        let act = Act::Summon { unit: unit.0 };
        if legal(state, seat, id, &act) {
            return act;
        }
    }
    // A unit that has struck holds its ground unless Haste gives it another melee strike; one that
    // has not closes on its nearest foe.
    if !me.struck || can_extra_melee {
        let shot = row.map_or(0, |u| {
            ranged_strength(u, record_profile(state.ruleset(), u))
        });
        let fightable: Vec<(UnitId, Combatant)> = foes
            .iter()
            .copied()
            .filter(|(f, _)| {
                can_melee(state, &index, unit, *f)
                    || (shot > 0 && can_ranged(state, &index, id, unit, *f))
            })
            .collect();
        let is_wall_crusher = has_tag(state, &index, unit, WALL_CRUSHER);
        // A wall-crusher adjacent to an intact wall blocking the direct path to a fightable foe
        // breaches that wall instead of walking sideways around the perimeter.
        if is_wall_crusher && !fightable.is_empty() {
            for dy in -1i16..=1 {
                for dx in -1i16..=1 {
                    let (Ok(x), Ok(y)) = (
                        u8::try_from(i16::from(me.at.x) + dx),
                        u8::try_from(i16::from(me.at.y) + dy),
                    ) else {
                        continue;
                    };
                    let wall = Cell { x, y };
                    if can_breach(&battle.field, me.at, wall)
                        && fightable
                            .iter()
                            .any(|(_, f)| distance(wall, f.at) < distance(me.at, f.at))
                    {
                        let act = Act::Breach {
                            unit: unit.0,
                            target: wall,
                        };
                        if legal(state, seat, id, &act) {
                            return act;
                        }
                    }
                }
            }
        }
        if me.moves > 0 {
            if let Some(path) = approach(state, battle, unit, me, &fightable) {
                let act = Act::Move { unit: unit.0, path };
                if legal(state, seat, id, &act) {
                    return act;
                }
            }
        }
        // Walled in: the first adjacent wall is attacked. A breach costs no movement (CMB-12,
        // ), so a unit with no moves left may still breach.
        if is_wall_crusher {
            for dy in -1i16..=1 {
                for dx in -1i16..=1 {
                    let (Ok(x), Ok(y)) = (
                        u8::try_from(i16::from(me.at.x) + dx),
                        u8::try_from(i16::from(me.at.y) + dy),
                    ) else {
                        continue;
                    };
                    let wall = Cell { x, y };
                    if can_breach(&battle.field, me.at, wall) {
                        let act = Act::Breach {
                            unit: unit.0,
                            target: wall,
                        };
                        if legal(state, seat, id, &act) {
                            return act;
                        }
                    }
                }
            }
        }
    }
    done
}

/// Multi-turn Dijkstra over the whole battlefield toward any reachable fightable foe, returning the
/// farthest reachable prefix within `me.moves` along the shortest path (so units walk around
/// walls, gates, and blocking allies). Falls back to closing distance if all foes are walled off.
fn approach(
    state: &GameState,
    battle: &Battle,
    unit: UnitId,
    me: &Combatant,
    foes: &[(UnitId, Combatant)],
) -> Option<Vec<Cell>> {
    if foes.is_empty() {
        return None;
    }
    let others: Vec<Cell> = battle
        .combatants
        .iter()
        .filter(|(u, c)| **u != unit && c.figures > 0)
        .map(|(_, c)| c.at)
        .collect();
    let costs = &state.ruleset().move_costs;
    let profile = movement_profile(state, unit);
    let mut spent: BTreeMap<Cell, u16> = BTreeMap::new();
    let mut from: BTreeMap<Cell, Cell> = BTreeMap::new();
    spent.insert(me.at, 0);
    let mut frontier = alloc::vec![me.at];
    while !frontier.is_empty() {
        // The cheapest cell first; a plain scan is enough for a field of a few hundred cells.
        frontier.sort_by_key(|c| ::core::cmp::Reverse((spent[c], c.y, c.x)));
        let here = frontier.pop()?;
        let so_far = spent[&here];
        for dy in -1i16..=1 {
            for dx in -1i16..=1 {
                if (dx, dy) == (0, 0) {
                    continue;
                }
                let (Ok(x), Ok(y)) = (
                    u8::try_from(i16::from(here.x) + dx),
                    u8::try_from(i16::from(here.y) + dy),
                ) else {
                    continue;
                };
                let next = Cell { x, y };
                if !battle.field.contains(next) {
                    continue;
                }
                let Ok(step) = walk(
                    &battle.field,
                    battle.active,
                    costs,
                    &profile,
                    &[here, next],
                    &others,
                    u16::MAX,
                ) else {
                    continue;
                };
                let total = so_far.saturating_add(step);
                if spent.get(&next).is_none_or(|old| total < *old) {
                    spent.insert(next, total);
                    from.insert(next, here);
                    if !frontier.contains(&next) {
                        frontier.push(next);
                    }
                }
            }
        }
    }
    let reconstruct = |goal: Cell| -> Option<Vec<Cell>> {
        let mut path = alloc::vec![goal];
        while let Some(prev) = from.get(path.last()?) {
            path.push(*prev);
        }
        path.reverse();
        (path.len() >= 2).then_some(path)
    };
    // Prefer the cheapest reachable cell adjacent to any fightable foe.
    let adj_goal = spent
        .iter()
        .filter(|(c, _)| **c != me.at)
        .filter_map(|(c, s)| {
            foes.iter()
                .filter(|(_, f)| adjacent(*c, f.at))
                .min_by_key(|(fid, _)| fid.0)
                .map(|(fid, _)| (*c, *s, fid.0))
        })
        .min_by_key(|(c, s, fid)| (*s, *fid, c.y, c.x))
        .map(|(c, _, _)| c);
    if let Some(goal) = adj_goal {
        let full = reconstruct(goal)?;
        // Take the farthest prefix whose previous cell is strictly below `me.moves` so `walk`
        // accepts the final step onto the end of the prefix.
        let mut k = 1;
        while k + 1 < full.len() && spent.get(&full[k]).is_some_and(|&s| s < me.moves) {
            k += 1;
        }
        return Some(full[..=k].to_vec());
    }
    // Fallback when no foe is reachable on foot (e.g. behind unbroken walls): step to the
    // reachable cell within `me.moves` that minimizes distance to any fightable foe.
    let min_foe_dist = |c: Cell| {
        foes.iter()
            .map(|(_, f)| distance(c, f.at))
            .min()
            .unwrap_or(u8::MAX)
    };
    let best = spent
        .keys()
        .copied()
        .filter(|c| *c == me.at || from.get(c).is_some_and(|p| spent[p] < me.moves))
        .min_by_key(|c| (min_foe_dist(*c), spent[c], c.y, c.x))?;
    if min_foe_dist(best) >= min_foe_dist(me.at) {
        return None;
    }
    reconstruct(best)
}

/// One scored spell: the spell, its target and its score.
struct Pick {
    score: i64,
    spell: alloc::string::String,
    target: Option<UnitId>,
}

/// The highest-scored castable wizard combat spell, as a command, when its score is above the
/// profile's minimum (CMB-29). The wizard casts through an ordinary unit (`caster_unit`); heroes
/// cast through [`hero_spell`], which the caller tries first.
fn wizard_spell(
    state: &GameState,
    seat: SeatId,
    id: BattleId,
    battle: &Battle,
    profile: &CombatProfile,
) -> Option<Command> {
    let active = usize::from(battle.active);
    let caster_id = battle.sides[active].wizard?;
    let wizard = state.wizards.get(&caster_id)?;
    let ruleset = state.ruleset();
    let index = battle_index(state, id);
    let mut picks: Vec<Pick> = Vec::new();
    for spell in &wizard.known {
        let Some(cost) = ruleset.combat_spell_costs.get(spell) else {
            continue;
        };
        // The price the cast actually takes: the book-, distance- and omen-reduced cost (MAG-11,
        // ), not the raw book cost. A wizard with no fortress falls back to the base cost.
        let price = mysteries_rules_core::combat::battle_cost(
            state,
            caster_id,
            battle.site,
            spell,
            *cost,
        )
        .unwrap_or(*cost);
        if price > wizard.mana {
            continue;
        }
        let effects: Vec<CombatEffect> = ruleset
            .combat_effects
            .get(spell)
            .map(|list| list.iter().filter_map(|e| CombatEffect::parse(e)).collect())
            .unwrap_or_default();
        if effects.is_empty() {
            continue;
        }
        if let Some((score, target)) = score_spell(
            state, battle, &index, active, spell, &effects, price, profile,
        ) {
            picks.push(Pick {
                score,
                spell: spell.clone(),
                target,
            });
        }
    }
    // Highest score first; the spell ID decides a tie.
    picks.sort_by(|a, b| b.score.cmp(&a.score).then_with(|| a.spell.cmp(&b.spell)));
    let caster = caster_unit(state, battle, active)?;
    for pick in picks.into_iter().filter(|p| p.score > profile.min_score) {
        let cmd = Command::BattleCast {
            battle: id.0,
            unit: caster.0,
            spell: pick.spell,
            target: pick.target.map(|u| u.0),
            extra_mana: 0,
        };
        if castable(state, seat, &cmd) {
            return Some(cmd);
        }
    }
    None
}

/// Whether `hero` has an immediate free kill (adjacent melee or payable ranged shot whose
/// expected damage meets or exceeds a standing enemy's remaining hit points).
fn hero_has_free_kill(
    state: &GameState,
    id: BattleId,
    battle: &Battle,
    index: &EffectIndex,
    active: usize,
    hero: UnitId,
) -> bool {
    let Some(me) = battle.combatants.get(&hero) else {
        return false;
    };
    let row = state.units.get(&hero);
    let shot = row.map_or(0, |u| {
        ranged_strength(u, record_profile(state.ruleset(), u))
    });
    let can_pay_shot = me.ammo > 0
        || row
            .and_then(mysteries_core::battle::mana_pool)
            .is_some_and(|m| m >= row.map_or(0, mysteries_core::battle::shot_mana));
    battle.sides[1 - active]
        .units
        .iter()
        .filter(|u| standing(battle, **u))
        .filter_map(|u| battle.combatants.get(u).map(|c| (*u, c)))
        .any(|(f, c)| {
            let hp = hit_points(c);
            (adjacent(me.at, c.at)
                && can_melee(state, index, hero, f)
                && expected(state, me, i64::from(me.melee)) >= hp)
                || (shot > 0
                    && can_pay_shot
                    && can_ranged(state, index, id, hero, f)
                    && expected(state, me, i64::from(shot)) >= hp)
        })
}

/// Spells for which `hero` still has at least one unused item charge in this battle.
fn hero_item_spells(state: &GameState, hero: UnitId) -> BTreeSet<alloc::string::String> {
    let mut out = BTreeSet::new();
    let Some(row) = state.units.get(&hero) else {
        return out;
    };
    let ruleset = state.ruleset();
    let used = match row.c.get(CHARGES_USED) {
        Some(Value::Map(m)) => Some(m),
        _ => None,
    };
    for (item_id, it) in state.items.iter().filter(|(_, it)| it.holder == Some(hero)) {
        let spent = match used.and_then(|m| m.get(&alloc::format!("{}", item_id.0))) {
            Some(Value::Int(n)) => *n,
            _ => 0,
        };
        let mut counts: BTreeMap<alloc::string::String, u32> = BTreeMap::new();
        if let Some(spell) = &it.spell {
            if it.charges > 0 {
                *counts.entry(spell.clone()).or_default() += it.charges;
            }
        }
        for power in &it.powers {
            if let Some((spell, count)) = ruleset.item_charges.get(power) {
                if *count > 0 {
                    *counts.entry(spell.clone()).or_default() += *count;
                }
            }
        }
        for (spell, total) in counts {
            if i64::from(total) > spent {
                out.insert(spell);
            }
        }
    }
    out
}

/// A combat cast from a standing, un-struck hero using either a held item charge or its own
/// `caster_pool` / `HERO_MANA` pool (T-822a, HER-04, ITM-06).
fn hero_spell(
    state: &GameState,
    seat: SeatId,
    id: BattleId,
    battle: &Battle,
    profile: &CombatProfile,
) -> Option<Command> {
    let active = usize::from(battle.active);
    let wizard = state.wizards.get(&battle.sides[active].wizard?)?;
    let ruleset = state.ruleset();
    let index = battle_index(state, id);
    let mut heroes: Vec<UnitId> = battle.sides[active]
        .units
        .iter()
        .copied()
        .filter(|u| {
            battle
                .combatants
                .get(u)
                .is_some_and(|c| c.figures > 0 && !c.done && !c.struck)
                && state
                    .units
                    .get(u)
                    .is_some_and(|row| row.c.contains_key(HERO_MARK))
        })
        .collect();
    heroes.sort_by_key(|u| u.0);
    for hero in heroes {
        let row = state.units.get(&hero)?;
        let pool = match row.c.get(HERO_MANA) {
            Some(Value::Int(n)) => *n,
            _ => caster_pool(state, hero),
        };
        let item_spells = hero_item_spells(state, hero);
        let mut candidates: BTreeMap<alloc::string::String, i64> = BTreeMap::new();
        if pool > 0 {
            for spell in &wizard.known {
                if let Some(&cost) = ruleset.combat_spell_costs.get(spell) {
                    if cost <= pool {
                        candidates.insert(spell.clone(), cost);
                    }
                }
            }
        }
        // Item charges spend no hero or wizard mana, so price them at 0 mana.
        for spell in item_spells {
            if ruleset.combat_spell_costs.contains_key(&spell) {
                candidates.insert(spell, 0);
            }
        }
        let min_score = if hero_has_free_kill(state, id, battle, &index, active, hero) {
            profile.min_score.max(49)
        } else {
            profile.min_score
        };
        let mut picks: Vec<Pick> = Vec::new();
        for (spell, mana_cost) in candidates {
            let effects: Vec<CombatEffect> = ruleset
                .combat_effects
                .get(&spell)
                .map(|list| list.iter().filter_map(|e| CombatEffect::parse(e)).collect())
                .unwrap_or_default();
            if effects.is_empty() {
                continue;
            }
            if let Some((score, target)) = score_spell(
                state, battle, &index, active, &spell, &effects, mana_cost, profile,
            ) {
                picks.push(Pick {
                    score,
                    spell,
                    target,
                });
            }
        }
        picks.sort_by(|a, b| b.score.cmp(&a.score).then_with(|| a.spell.cmp(&b.spell)));
        for pick in picks.into_iter().filter(|p| p.score > min_score) {
            let cmd = Command::BattleCast {
                battle: id.0,
                unit: hero.0,
                spell: pick.spell,
                target: pick.target.map(|u| u.0),
                extra_mana: 0,
            };
            if castable(state, seat, &cmd) {
                return Some(cmd);
            }
        }
    }
    None
}

/// Whether the cast goes through on a what-if copy of the state with the same rules installed.
fn castable(state: &GameState, seat: SeatId, cmd: &Command) -> bool {
    let mut fork = state.clone();
    if !fork.seats.contains(&seat) {
        fork.seats.insert(
            seat,
            Seat {
                controller: SeatController::AiProfile {
                    profile: alloc::string::String::new(),
                },
            },
        );
    }
    fork.apply_envelope_unhashed(&CommandEnvelope {
        seq: 0,
        seat,
        turn: state.meta().turn,
        client_ref: None,
        cmd: cmd.clone(),
    })
    .is_ok()
}

/// The unit whose strike a wizard cast uses as proxy: the live unit of the side that has not
/// struck, is not a hero, and has no own mana pool (since heroes and mana-pool casters are treated
/// as own-casters by `BattleCast`), preferring fewest hit points then lowest ID.
fn caster_unit(state: &GameState, battle: &Battle, active: usize) -> Option<UnitId> {
    battle.sides[active]
        .units
        .iter()
        .filter_map(|u| battle.combatants.get(u).map(|c| (*u, c)))
        .filter(|(u, c)| {
            c.figures > 0
                && !c.done
                && !c.struck
                && !state.units.get(u).is_some_and(|row: &Unit| {
                    row.c.contains_key(HERO_MARK)
                        || mysteries_core::battle::mana_pool(row).is_some()
                })
        })
        .min_by_key(|(u, c)| (hit_points(c), u.0))
        .map(|(u, _)| u)
}

/// The score of a spell and its best target, from its effects and the weights (CMB-29). `None`
/// when the spell has nothing to hit or no use. Unit value is figures; hurt units draw damage.
#[allow(clippy::too_many_arguments)]
fn score_spell(
    state: &GameState,
    battle: &Battle,
    index: &EffectIndex,
    active: usize,
    spell: &str,
    effects: &[CombatEffect],
    cost: i64,
    profile: &CombatProfile,
) -> Option<(i64, Option<UnitId>)> {
    let side = |side_index: usize| -> Vec<(UnitId, &Combatant)> {
        battle.sides[side_index]
            .units
            .iter()
            .filter_map(|u| battle.combatants.get(u).map(|c| (*u, c)))
            .filter(|(_, c)| c.figures > 0)
            .collect()
    };
    let (mine, theirs) = (side(active), side(1 - active));
    let wizard = battle.sides[active].wizard;
    let realm = state
        .ruleset()
        .spell_realm_ids
        .get(spell)
        .map(alloc::string::String::as_str)
        .unwrap_or("");
    let has_unit_ench = |unit: UnitId| {
        state
            .enchantments
            .iter()
            .any(|(_, e)| e.target == TargetRef::Unit(unit) && e.record == spell)
    };
    let has_tile_ench = || {
        state
            .enchantments
            .iter()
            .any(|(_, e)| e.target == TargetRef::Tile(battle.site) && e.record == spell)
    };
    // The attacking side is the one that moves second (side 1); the defender favours buffs.
    let defending = active == 0;
    let mut total = 0i64;
    let mut target: Option<(i64, UnitId)> = None;
    let consider = |score: i64, unit: UnitId, target: &mut Option<(i64, UnitId)>| {
        if target.is_none_or(|(best, id)| score > best || (score == best && unit.0 < id.0)) {
            *target = Some((score, unit));
        }
    };
    for effect in effects {
        // The foes this effect can touch: Star Fires only burns Death and Chaos creatures.
        let mut theirs = theirs.clone();
        theirs.retain(|(unit, _)| combat_spells::reaches(state, effects, effect, *unit));
        match effect {
            CombatEffect::Damage(n) => damage(
                state,
                index,
                realm,
                false,
                i64::from(*n),
                &theirs,
                profile,
                &mut target,
                &consider,
            ),
            CombatEffect::Attack(a) => {
                let strength = i64::from(a.strength);
                let illusion = a.shape == AttackShape::Illusion;
                match a.shape {
                    AttackShape::All => {
                        for (unit, c) in &theirs {
                            if is_immune(state, index, *unit, realm, false) {
                                continue;
                            }
                            let hp = hit_points(c);
                            total += strength.min(hp) * profile.damage / 2;
                            if strength >= hp {
                                total += profile.kill * i64::from(c.figures) / 2;
                            }
                        }
                    }
                    AttackShape::Nearest => {
                        let nearest = theirs
                            .iter()
                            .filter(|(u, _)| !is_immune(state, index, *u, realm, false))
                            .min_by_key(|(u, c)| {
                                let d = mine
                                    .iter()
                                    .map(|(_, m)| distance(m.at, c.at))
                                    .min()
                                    .unwrap_or(u8::MAX);
                                (d, u.0)
                            });
                        if let Some((_, c)) = nearest {
                            let hp = hit_points(c);
                            total += strength.min(hp) * profile.damage / 2;
                            if strength >= hp {
                                total += profile.kill * i64::from(c.figures) / 2;
                            }
                        }
                    }
                    _ => damage(
                        state,
                        index,
                        realm,
                        illusion,
                        strength,
                        &theirs,
                        profile,
                        &mut target,
                        &consider,
                    ),
                }
            }
            CombatEffect::Resist(r) => {
                // Each figure fails about half the time at an average resistance: worth about
                // half its figures killed.
                for (unit, c) in &theirs {
                    if is_immune(state, index, *unit, realm, false) {
                        continue;
                    }
                    let score = profile.kill * i64::from(c.figures) / 2;
                    if r.all {
                        total += score;
                    } else {
                        consider(score, *unit, &mut target);
                    }
                }
            }
            CombatEffect::Disintegrate => {
                for (unit, c) in &theirs {
                    if is_immune(state, index, *unit, realm, false) {
                        continue;
                    }
                    consider(profile.kill * i64::from(c.figures) / 2, *unit, &mut target);
                }
            }
            CombatEffect::Heal(n) => {
                for (unit, c) in &mine {
                    if c.wounds == 0 {
                        continue;
                    }
                    let healed = i64::from(*n).min(i64::from(c.wounds));
                    consider(healed * profile.damage, *unit, &mut target);
                }
            }
            CombatEffect::Raise { .. } => total += profile.summon,
            CombatEffect::Chaos => total += profile.damage * 3,
            CombatEffect::Recall => {
                for (unit, c) in &mine {
                    let is_hero = state
                        .units
                        .get(unit)
                        .is_some_and(|r| r.c.contains_key(HERO_MARK));
                    if !is_hero || c.wounds == 0 {
                        continue;
                    }
                    let max_hp = (i64::from(c.figures) * i64::from(c.hits)).max(1);
                    if hit_points(c) * 10 <= max_hp * 3 {
                        consider(profile.kill * 2, *unit, &mut target);
                    }
                }
            }
            CombatEffect::Breach => {
                if !defending && !theirs.is_empty() && battle.field.walls.iter().any(|&w| w != 0) {
                    total += profile.damage * 3;
                }
            }
            CombatEffect::Special(name) => match name.as_str() {
                "warp-creature" => {
                    for (unit, c) in &theirs {
                        if has_unit_ench(*unit) || is_immune(state, index, *unit, realm, false) {
                            continue;
                        }
                        consider(
                            profile.debuff * i64::from(c.figures) * 2,
                            *unit,
                            &mut target,
                        );
                    }
                }
                "life-drain" => {
                    for (unit, c) in &theirs {
                        if is_immune(state, index, *unit, realm, false) {
                            continue;
                        }
                        consider(profile.kill * i64::from(c.figures) / 3, *unit, &mut target);
                    }
                }
                "mass-healing" => {
                    let healed: i64 = mine
                        .iter()
                        .filter(|(_, c)| c.wounds > 0)
                        .map(|(_, c)| i64::from(c.wounds).min(5) * profile.damage)
                        .sum();
                    total += healed;
                }
                "torment" => {
                    let wrack_score: i64 = theirs
                        .iter()
                        .filter(|(u, _)| !is_immune(state, index, *u, realm, false))
                        .map(|(_, c)| profile.damage * i64::from(c.figures))
                        .sum();
                    total += wrack_score;
                }
                _ => {}
            },
            CombatEffect::DrainAmmo => {
                for (unit, c) in &theirs {
                    if c.ammo == 0 {
                        continue;
                    }
                    consider(i64::from(c.ammo) * profile.debuff, *unit, &mut target);
                }
            }
            CombatEffect::Dispel { kind, .. } => match kind {
                DispelKind::Unit => {
                    for (unit, _) in mine.iter().chain(theirs.iter()) {
                        let enemy_enchs = state
                            .enchantments
                            .iter()
                            .filter(|(_, e)| {
                                e.target == TargetRef::Unit(*unit) && Some(e.caster) != wizard
                            })
                            .count();
                        if enemy_enchs > 0 {
                            consider(
                                i64::try_from(enemy_enchs).unwrap_or(i64::MAX) * profile.debuff,
                                *unit,
                                &mut target,
                            );
                        }
                    }
                }
                DispelKind::Area | DispelKind::Global => {
                    let count = state
                        .enchantments
                        .iter()
                        .filter(|(_, e)| {
                            Some(e.caster) != wizard
                                && match e.target {
                                    TargetRef::Tile(t) => t == battle.site,
                                    TargetRef::Unit(u) => {
                                        mine.iter().any(|(m, _)| *m == u)
                                            || theirs.iter().any(|(t, _)| *t == u)
                                    }
                                    _ => false,
                                }
                        })
                        .count();
                    if count > 0 {
                        total += i64::try_from(count).unwrap_or(i64::MAX) * profile.debuff;
                    }
                }
            },
            CombatEffect::Only { .. } => {}
            CombatEffect::Status(_) => {
                if theirs.iter().any(|(u, _)| !has_unit_ench(*u)) {
                    total += profile.debuff;
                }
            }
            CombatEffect::Modifier { amount, .. } => {
                // A buff goes to the strongest friend, a debuff to the strongest foe.
                let (pool, weight) = if *amount >= 0 {
                    (&mine, profile.buff)
                } else {
                    (&theirs, profile.debuff)
                };
                for (unit, c) in pool {
                    if has_unit_ench(*unit) {
                        continue;
                    }
                    let mut score = amount.abs() * weight * i64::from(c.figures);
                    if *amount >= 0 && defending {
                        score += score * profile.defending_pct / 100;
                    }
                    consider(score, *unit, &mut target);
                }
            }
            CombatEffect::Ability(_) | CombatEffect::Enchant => {
                for (unit, c) in &mine {
                    if has_unit_ench(*unit) {
                        continue;
                    }
                    let mut score = profile.ability * i64::from(c.figures);
                    if defending {
                        score += score * profile.defending_pct / 100;
                    }
                    consider(score, *unit, &mut target);
                }
            }
            CombatEffect::Curse { .. } => {
                for (unit, c) in &theirs {
                    if has_unit_ench(*unit) {
                        continue;
                    }
                    let score = profile.debuff * i64::from(c.figures);
                    consider(score, *unit, &mut target);
                }
            }
            CombatEffect::Mud => {
                for (unit, c) in &theirs {
                    if c.moves > 0 && !mysteries_rules_core::battle_enchant::flies(state, *unit)
                    {
                        let score = profile.debuff * i64::from(c.figures);
                        consider(score, *unit, &mut target);
                    }
                }
            }
            CombatEffect::Battlefield => {
                if has_tile_ench() {
                    return None;
                }
                total += profile.battlefield;
            }
            CombatEffect::Summon(unit) => {
                let worth = i64::from(state.ruleset().unit_costs.get(unit).copied().unwrap_or(0));
                total += worth / 10 * profile.summon;
            }
        }
    }
    let needs_target = effects.iter().any(CombatEffect::needs_target);
    let picked = match (needs_target, target) {
        (true, None) => return None,
        (true, Some((score, unit))) => {
            total += score;
            Some(unit)
        }
        (false, _) => None,
    };
    Some((total - cost * profile.mana, picked))
}

/// Scores a damage of `hits` against each non-immune foe and offers the best to `consider`.
#[allow(clippy::too_many_arguments)]
fn damage(
    state: &GameState,
    index: &EffectIndex,
    realm: &str,
    illusion: bool,
    hits: i64,
    theirs: &[(UnitId, &Combatant)],
    profile: &CombatProfile,
    target: &mut Option<(i64, UnitId)>,
    consider: &impl Fn(i64, UnitId, &mut Option<(i64, UnitId)>),
) {
    for (unit, c) in theirs {
        if is_immune(state, index, *unit, realm, illusion) {
            continue;
        }
        let hp = hit_points(c);
        let dealt = hits.min(hp);
        let hurt = i64::from(c.wounds) * 100 / (i64::from(c.hits).max(1));
        let mut score = dealt * profile.damage;
        score += score * profile.damaged_pct * hurt / 10_000;
        if hits >= hp {
            score += profile.kill * i64::from(c.figures);
        }
        consider(score, *unit, target);
    }
}
