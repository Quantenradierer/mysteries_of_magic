//! Core AI military planner (T-100, T-100a, T-100b; architecture §8; AI-02, AI-08, DIP-06).
//!
//! Pure over the AI's seat view: every move is checked on a what-if fork first, and every choice
//! with dice (raze-or-keep, combat retreat) draws from the caller's stream (`AiView::rng`).
//!
//! - **T-100 (Target selection, garrisons, stack assembly):** reads hostility levels (None,
//!   Annoyed, Warlike, Jihad) and strength ratios from [`MilitaryProfile`]. None never attacks
//!   another wizard; Annoyed attacks units when stronger and cities only with at least 2x the
//!   garrison; Warlike attacks at even odds or better; Jihad ignores other enemies and pulls
//!   troops from city garrisons. Scattered mobile stacks rally before attacking a stronger target.
//! - **T-100a (Site clearing):** targets uncleared sites within `site_radius` of an own city when
//!   available strength beats the guardian estimate by `site_clear_pct`, and answers
//!   `encounter.enter` prompts accordingly.
//! - **T-100b (Raze-or-keep & retreat):** answers `conquest.razeOrOccupy` via
//!   `mysteries_rules_core::raze::ai_razes_with` on the AI's stream, and checks tactical combat
//!   retreat (`Act::Flee`) once per combat turn when outnumbered below `retreat_pct`.

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::string::String;
use alloc::vec::Vec;

use mysteries_combat::Combatant;
use mysteries_core::battle::{
    engaged, guardians_at, ranged_strength, record_profile, units_at, DEFENCE_KEY, FIGURES_KEY,
    HERO_MARK, HITS_KEY, MELEE_KEY,
};
use mysteries_core::cities::{chebyshev_distance as chebyshev, city_tile, fortress_tile, owner_of};
use mysteries_core::conquest::{city_at, CITY_KEY, OCCUPY, RAZE, WIZARD_KEY};
use mysteries_core::diplomacy::{
    at_war, peace_turns, status, HOSTILITY_ANNOYED, HOSTILITY_JIHAD, HOSTILITY_NONE,
    HOSTILITY_WARLIKE, TREATY_NONE,
};
use mysteries_core::encounter::{NO, SITE_KEY, UNITS_KEY, YES};
use mysteries_core::move_costs::layer_for;
use mysteries_core::portal::is_cleared;
use mysteries_core::state::{BattleKind, Decision, GameState, Unit};
use mysteries_core::transport::{
    capacity, is_ship, passengers, stack_profile, transported_by, SAILING,
};
use mysteries_core::units::{tile_of, WALKING};
use mysteries_core::Command;
use mysteries_map::dijkstra::DijkstraMap;
use mysteries_map::path::{find_path, CostLayer, IMPASSABLE};
use mysteries_map::{FogLayer, TileRef};
pub use mysteries_rules_core::ai_military::MilitaryProfile;
use mysteries_rules_core::combat::{caster_pool, CHARGES_USED, HERO_MANA};
use mysteries_rules_core::raze::{ai_razes_with, Personality, RazeCase};
use mysteries_std::ids::{BattleId, CityId, UnitId, WizardId};
use mysteries_std::value::Value;

use crate::{AiView, Budget};

/// Whether `u` is a combat unit (excludes settlers, road builders and transports).
pub fn is_combat_unit(s: &GameState, u: &Unit) -> bool {
    let r = s.ruleset();
    let Some(Value::Text(record)) = u.c.get(r.unit_type_key.as_str()) else {
        return true;
    };
    if r.builds.get(record).is_some_and(|b| b.founds_city) {
        return false;
    }
    if r.builders.contains(record) {
        return false;
    }
    if r.nodes.melders.contains(record) {
        return false;
    }
    if r.unit_movement.get(record).is_some_and(|m| m.capacity > 0) {
        return false;
    }
    true
}

fn stat_i64(u: &Unit, key: &str, fallback: u8) -> i64 {
    match u.c.get(key) {
        Some(Value::Int(n)) => (*n).max(0),
        _ => i64::from(fallback),
    }
}

/// Deterministic integer combat strength estimate for one overland unit.
pub fn unit_strength(s: &GameState, u: &Unit) -> i64 {
    let typed = record_profile(s.ruleset(), u);
    let figures = stat_i64(u, FIGURES_KEY, typed.map_or(1, |p| p.figures)).max(1);
    let hits = stat_i64(u, HITS_KEY, typed.map_or(1, |p| p.hits)).max(1);
    let melee = stat_i64(u, MELEE_KEY, typed.map_or(1, |p| p.melee));
    let defence = stat_i64(u, DEFENCE_KEY, typed.map_or(1, |p| p.defence));
    let ranged = i64::from(ranged_strength(u, typed));
    let offence = melee.max(ranged) + ranged / 2;
    figures * (hits * (defence + 1) + offence * 2)
}

/// Total estimated strength of a slice of units.
pub fn stack_strength(s: &GameState, units: &[UnitId]) -> i64 {
    units
        .iter()
        .filter_map(|id| s.units.get(id))
        .map(|u| unit_strength(s, u))
        .fold(0i64, i64::saturating_add)
}

/// Remaining combat strength of one live combatant on a battlefield.
pub fn combatant_strength(s: &GameState, id: UnitId, c: &Combatant) -> i64 {
    if c.figures == 0 {
        return 0;
    }
    let figures = i64::from(c.figures);
    let hp = crate::battle::hit_points(c);
    let melee = i64::from(c.melee);
    let defence = i64::from(c.defence);
    let ranged = s.units.get(&id).map_or(0, |u| {
        i64::from(ranged_strength(u, record_profile(s.ruleset(), u)))
    });
    let offence = melee.max(ranged) + ranged / 2;
    hp * (defence + 1) + figures * offence * 2
}

/// Whether `attacker_str` meets `required_pct` percent of `defender_str`.
pub fn meets_ratio(attacker_str: i64, defender_str: i64, required_pct: i64) -> bool {
    if attacker_str <= 0 {
        return false;
    }
    if defender_str <= 0 {
        return true;
    }
    attacker_str.saturating_mul(100) >= defender_str.saturating_mul(required_pct)
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum TargetKind {
    EnemyCity,
    EnemyStack,
    EncounterSite,
    UnguardedSite,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct Target {
    tile: TileRef,
    kind: TargetKind,
    strength: i64,
    required_pct: i64,
    priority: i64,
}

fn is_boxed_in(s: &GameState, me: WizardId) -> bool {
    let own_cities = s
        .cities
        .iter()
        .filter(|(id, _)| owner_of(s, id.0) == Some(me))
        .count();
    if own_cities == 0 || own_cities > 2 {
        return false;
    }
    let combat_units = s
        .units
        .iter()
        .filter(|(id, u)| u.owner == Some(me) && is_combat_unit(s, u) && !engaged(s, **id))
        .count();
    combat_units >= 11
}

fn effective_hostility(
    s: &GameState,
    me: WizardId,
    other: WizardId,
    boxed_in: bool,
    hostility_of: &impl Fn(WizardId) -> u8,
) -> u8 {
    let base = hostility_of(other);
    if at_war(s, me, other) {
        base.max(HOSTILITY_WARLIKE)
    } else if boxed_in
        && base == HOSTILITY_NONE
        && status(s, me, other) == TREATY_NONE
        && peace_turns(s, me, other) == 0
    {
        HOSTILITY_WARLIKE
    } else {
        base
    }
}

fn required_pct_for(profile: &MilitaryProfile, hostility: u8, is_city: bool) -> Option<i64> {
    match hostility {
        HOSTILITY_ANNOYED => Some(if is_city {
            profile.annoyed_city_pct
        } else {
            profile.annoyed_unit_pct
        }),
        HOSTILITY_WARLIKE => Some(profile.warlike_pct),
        HOSTILITY_JIHAD => Some(profile.jihad_pct),
        _ => None,
    }
}

/// Collects candidate enemy and site targets visible to `me`, along with whether any Jihad target
/// is active (which suspends garrisons and ignores other enemies per AI-08).
fn gather_targets(
    s: &GameState,
    me: WizardId,
    seat: Option<u8>,
    profile: &MilitaryProfile,
    hostility_of: &impl Fn(WizardId) -> u8,
) -> (Vec<Target>, bool) {
    let boxed_in = is_boxed_in(s, me);
    let mut any_jihad = false;
    for (&other, _) in s.wizards.iter() {
        if other == me {
            continue;
        }
        if effective_hostility(s, me, other, false, hostility_of) == HOSTILITY_JIHAD {
            let visible_city = s
                .cities
                .iter()
                .any(|(id, _)| owner_of(s, id.0) == Some(other));
            let visible_unit = s.units.iter().any(|(_, u)| u.owner == Some(other));
            if visible_city || visible_unit {
                any_jihad = true;
                break;
            }
        }
    }

    let mut targets: Vec<Target> = Vec::new();
    let mut enemy_city_tiles: BTreeSet<TileRef> = BTreeSet::new();
    let capital_tile = fortress_tile(s, me);

    // 1. Enemy and neutral cities.
    for (id, _) in s.cities.iter() {
        let Some(tile) = city_tile(s, id.0) else {
            continue;
        };
        let Some(other) = owner_of(s, id.0) else {
            if !any_jihad {
                let discovered = seat.is_none_or(|st| {
                    s.map.index(tile).ok().is_some_and(|idx| {
                        s.map.fog(FogLayer::Visible, st, idx) == Some(1)
                            || s.map.fog(FogLayer::Explored, st, idx) == Some(1)
                    })
                });
                if !discovered {
                    continue;
                }
                enemy_city_tiles.insert(tile);
                let garrison: i64 = s
                    .units
                    .iter()
                    .filter(|(_, u)| u.owner.is_none() && tile_of(u) == tile)
                    .map(|(_, u)| unit_strength(s, u))
                    .fold(0i64, i64::saturating_add);
                let undefended_bonus = if garrison == 0 { 5 } else { 0 };
                targets.push(Target {
                    tile,
                    kind: TargetKind::EnemyCity,
                    strength: garrison,
                    required_pct: if boxed_in {
                        100
                    } else {
                        profile.site_clear_pct.max(100)
                    },
                    priority: (if boxed_in { 32 } else { 22 }) + undefended_bonus,
                });
            }
            continue;
        };
        if other == me {
            continue;
        }
        enemy_city_tiles.insert(tile);
        let h = effective_hostility(s, me, other, boxed_in, hostility_of);
        if any_jihad && h != HOSTILITY_JIHAD {
            continue;
        }
        let Some(mut required_pct) = required_pct_for(profile, h, true) else {
            continue;
        };
        if boxed_in && h == HOSTILITY_ANNOYED {
            required_pct = required_pct.min(profile.warlike_pct.max(120));
        }
        let garrison: i64 = s
            .units
            .iter()
            .filter(|(_, u)| u.owner == Some(other) && tile_of(u) == tile)
            .map(|(_, u)| unit_strength(s, u))
            .fold(0i64, i64::saturating_add);
        let banished_bonus = if mysteries_core::conquest::is_banished(s, other) {
            8
        } else {
            0
        };
        let undefended_bonus = if garrison == 0 { 3 } else { 0 };
        let priority =
            (if h == HOSTILITY_JIHAD { 40 } else { 30 }) + banished_bonus + undefended_bonus;
        targets.push(Target {
            tile,
            kind: TargetKind::EnemyCity,
            strength: garrison,
            required_pct,
            priority,
        });
    }

    // 2. Enemy and neutral field stacks (grouped by tile; tiles with an enemy/neutral city or
    // uncleared site are handled separately).
    let uncleared_site_tiles: BTreeSet<TileRef> = s
        .sites
        .iter()
        .filter(|(_, site)| !is_cleared(site))
        .map(|(_, site)| TileRef {
            plane: site.plane,
            x: site.x,
            y: site.y,
        })
        .collect();
    let mut field_stacks: BTreeMap<TileRef, (Option<WizardId>, i64)> = BTreeMap::new();
    for (_, u) in s.units.iter() {
        if u.owner == Some(me) {
            continue;
        }
        let tile = tile_of(u);
        if enemy_city_tiles.contains(&tile) {
            continue;
        }
        if u.owner.is_none() && uncleared_site_tiles.contains(&tile) {
            continue;
        }
        let entry = field_stacks.entry(tile).or_insert((u.owner, 0));
        entry.1 = entry.1.saturating_add(unit_strength(s, u));
    }
    for (tile, (other, strength)) in field_stacks {
        let threatens_capital = capital_tile.is_some_and(|cap| {
            tile.plane == cap.plane && chebyshev(s, cap, tile).is_some_and(|d| d <= 8)
        });
        if let Some(other) = other {
            let h = effective_hostility(s, me, other, boxed_in, hostility_of);
            if any_jihad && h != HOSTILITY_JIHAD && !threatens_capital {
                continue;
            }
            let Some(mut required_pct) = required_pct_for(profile, h, false) else {
                continue;
            };
            let priority = if threatens_capital {
                required_pct = required_pct.min(100);
                55
            } else if h == HOSTILITY_JIHAD {
                35
            } else {
                25
            };
            targets.push(Target {
                tile,
                kind: TargetKind::EnemyStack,
                strength,
                required_pct,
                priority,
            });
        } else if !any_jihad || threatens_capital {
            let own_cities_near = s
                .cities
                .iter()
                .filter(|(id, _)| owner_of(s, id.0) == Some(me))
                .filter_map(|(id, _)| city_tile(s, id.0))
                .any(|c| chebyshev(s, c, tile).is_some_and(|d| d <= profile.site_radius));
            if threatens_capital || own_cities_near {
                targets.push(Target {
                    tile,
                    kind: TargetKind::EnemyStack,
                    strength,
                    required_pct: if threatens_capital {
                        100
                    } else {
                        profile.site_clear_pct.max(100)
                    },
                    priority: if threatens_capital { 50 } else { 18 },
                });
            }
        }
    }

    // 3. Encounter sites and unguarded sites near own cities (T-100a, AI-08).
    if !any_jihad {
        let own_cities: Vec<TileRef> = s
            .cities
            .iter()
            .filter(|(id, _)| owner_of(s, id.0) == Some(me))
            .filter_map(|(id, _)| city_tile(s, id.0))
            .collect();
        if !own_cities.is_empty() {
            for (_, site) in s.sites.iter() {
                if is_cleared(site) {
                    continue;
                }
                let tile = TileRef {
                    plane: site.plane,
                    x: site.x,
                    y: site.y,
                };
                let min_dist = own_cities
                    .iter()
                    .filter_map(|c| chebyshev(s, *c, tile))
                    .min();
                let near = min_dist.is_some_and(|d| d <= profile.site_radius);
                let wide = min_dist.is_some_and(|d| d <= profile.site_radius.saturating_mul(2));
                if !wide {
                    continue;
                }
                // Skip if another wizard holds the site square.
                let rival_here = s
                    .units
                    .iter()
                    .any(|(_, u)| u.owner.is_some_and(|o| o != me) && tile_of(u) == tile);
                if rival_here {
                    continue;
                }
                let guards = guardians_at(s, tile);
                if !guards.is_empty() {
                    let strength = stack_strength(s, &guards);
                    let close = min_dist.is_some_and(|d| d <= 4);
                    targets.push(Target {
                        tile,
                        kind: TargetKind::EncounterSite,
                        strength,
                        required_pct: profile.site_clear_pct,
                        priority: if close {
                            32
                        } else if near {
                            20
                        } else {
                            10
                        },
                    });
                } else {
                    // Unguarded node/tower/site not yet owned or occupied by us (AI-08).
                    // Only treat as unguarded when the tile is currently visible so we don't
                    // walk a lone scout into fogged guardians.
                    let visible = seat.is_none_or(|st| {
                        s.map
                            .index(tile)
                            .ok()
                            .and_then(|idx| s.map.fog(FogLayer::Visible, st, idx))
                            == Some(1)
                    });
                    let owned_by_me = matches!(
                        site.c.get(mysteries_core::state::OWNER),
                        Some(Value::Int(n)) if *n == i64::from(me.0)
                    );
                    let my_unit_here = s
                        .units
                        .iter()
                        .any(|(_, u)| u.owner == Some(me) && tile_of(u) == tile);
                    if visible && !owned_by_me && !my_unit_here {
                        targets.push(Target {
                            tile,
                            kind: TargetKind::UnguardedSite,
                            strength: 0,
                            required_pct: 100,
                            priority: if near { 15 } else { 8 },
                        });
                    }
                }
            }
        }
    }

    (targets, any_jihad)
}

/// Mobile (non-garrison, non-engaged, non-embarked, combat) units of `me`, grouped by tile.
fn mobile_stacks(
    s: &GameState,
    me: WizardId,
    profile: &MilitaryProfile,
    any_jihad: bool,
) -> BTreeMap<TileRef, Vec<UnitId>> {
    let mut by_tile: BTreeMap<TileRef, Vec<UnitId>> = BTreeMap::new();
    for (id, u) in s.units.iter() {
        if u.owner != Some(me)
            || !is_combat_unit(s, u)
            || engaged(s, *id)
            || transported_by(u).is_some()
        {
            continue;
        }
        by_tile.entry(tile_of(u)).or_default().push(*id);
    }
    if any_jihad {
        return by_tile;
    }
    let fortress_key = s
        .ruleset()
        .conquest
        .as_ref()
        .map(|c| c.fortress_key.as_str())
        .unwrap_or("");
    for (city_id, row) in s.cities.iter() {
        if owner_of(s, city_id.0) != Some(me) {
            continue;
        }
        let Some(tile) = city_tile(s, city_id.0) else {
            continue;
        };
        let Some(units) = by_tile.get_mut(&tile) else {
            continue;
        };
        let is_fortress =
            !fortress_key.is_empty() && mysteries_core::cities::is_fortress(row, fortress_key);
        let keep = if is_fortress {
            profile.capital_garrison_min
        } else {
            profile.garrison_min
        };
        let keep = usize::try_from(keep).unwrap_or(usize::MAX);
        if units.len() <= keep {
            units.clear();
        } else {
            // Keep the lowest-strength (tie: lowest ID) units as garrison; send surplus out.
            units.sort_by_key(|id| (s.units.get(id).map_or(0, |u| unit_strength(s, u)), id.0));
            units.drain(..keep);
            units.sort();
        }
    }
    by_tile.retain(|_, v| !v.is_empty());
    by_tile
}

/// Finds a walking path from `from` to `to`, closing every intermediate tile held by an enemy or
/// guardian so the stack never walks into an unintended battle.
pub(crate) fn safe_path(
    s: &GameState,
    base: &CostLayer,
    me: WizardId,
    from: TileRef,
    to: TileRef,
) -> Option<Vec<TileRef>> {
    safe_path_avoiding(s, base, me, from, to, &BTreeSet::new())
}

pub(crate) fn safe_layer(
    s: &GameState,
    base: &CostLayer,
    me: WizardId,
    from: TileRef,
    goal: Option<TileRef>,
) -> CostLayer {
    let mut layer = base.clone();
    for (_, u) in s.units.iter() {
        if u.owner == Some(me) {
            continue;
        }
        let tile = tile_of(u);
        if tile != from && goal != Some(tile) {
            if let Ok(index) = s.map.index(tile) {
                layer.close(index);
            }
        }
    }
    for (cid, _) in s.cities.iter() {
        if owner_of(s, cid.0) == Some(me) {
            continue;
        }
        let Some(tile) = city_tile(s, cid.0) else {
            continue;
        };
        if tile != from && goal != Some(tile) {
            if let Ok(index) = s.map.index(tile) {
                layer.close(index);
            }
        }
    }
    layer
}

pub(crate) fn safe_path_avoiding(
    s: &GameState,
    base: &CostLayer,
    me: WizardId,
    from: TileRef,
    to: TileRef,
    blocked_steps: &BTreeSet<(TileRef, TileRef)>,
) -> Option<Vec<TileRef>> {
    if from == to {
        return None;
    }
    let mut layer = safe_layer(s, base, me, from, Some(to));
    for &(step_from, step_to) in blocked_steps {
        if step_from == from && step_to != to {
            if let Ok(index) = s.map.index(step_to) {
                layer.close(index);
            }
        }
    }
    find_path(&s.map, &layer, from, to)
}

/// Movement layer (`profile`, `CostLayer`) matching `units`'s joint transport capability
/// (Flying, Swimming, Walking) so flyers and swimmers cross water/mountains directly.
pub(crate) fn stack_layer(s: &GameState, units: &[UnitId]) -> (&'static str, CostLayer) {
    let ids: Vec<u32> = units.iter().map(|u| u.0).collect();
    let profile = stack_profile(s, &ids).unwrap_or(WALKING);
    (profile, layer_for(s, &s.ruleset().move_costs, profile))
}

/// Subset of `units` that can individually fly or swim across water/mountains.
fn non_walking_units(s: &GameState, units: &[UnitId]) -> Vec<UnitId> {
    units
        .iter()
        .copied()
        .filter(|id| stack_layer(s, &[*id]).0 != WALKING)
        .collect()
}

fn cleared_portals_to(s: &GameState, from_plane: u8, to_plane: u8) -> Vec<(TileRef, TileRef)> {
    let mut out = Vec::new();
    for (_, site) in s.sites.iter() {
        let Some(dest) = site.portal_to else {
            continue;
        };
        if site.plane == from_plane && dest.plane == to_plane && is_cleared(site) {
            out.push((
                TileRef {
                    plane: site.plane,
                    x: site.x,
                    y: site.y,
                },
                dest,
            ));
        }
    }
    out.sort();
    out
}

/// Path for a stack at `from` toward a cleared planar tower leading to `target_plane`, or stepping
/// across the tower once standing on it.
fn step_toward_plane(
    s: &GameState,
    layer: &CostLayer,
    wizard: WizardId,
    from: TileRef,
    target_plane: u8,
) -> Option<Vec<TileRef>> {
    if from.plane == target_plane {
        return None;
    }
    let mut portals = cleared_portals_to(s, from.plane, target_plane);
    portals.sort_by_key(|&(pt, _)| (chebyshev(s, from, pt).unwrap_or(i64::MAX), pt));
    for (pt, dest) in portals {
        if from == pt {
            return Some(alloc::vec![from, dest]);
        }
        if let Some(path) = safe_path(s, layer, wizard, from, pt) {
            return Some(path);
        }
    }
    None
}

fn neighbors(s: &GameState, tile: TileRef) -> Vec<TileRef> {
    s.map.neighbours(tile)
}

/// Finds a walking path from `from` to `ship_tile`, allowing the final step onto `ship_tile`
/// even when `ship_tile` is water (`IMPASSABLE` on `walking_layer`).
pub(crate) fn path_to_ship(
    s: &GameState,
    walking_layer: &CostLayer,
    wizard: WizardId,
    from: TileRef,
    ship_tile: TileRef,
) -> Option<Vec<TileRef>> {
    if from == ship_tile || from.plane != ship_tile.plane {
        return None;
    }
    if neighbors(s, from).contains(&ship_tile) {
        return Some(alloc::vec![from, ship_tile]);
    }
    if s.map
        .index(ship_tile)
        .ok()
        .is_some_and(|idx| walking_layer.cost_at(idx) != IMPASSABLE)
    {
        if let Some(path) = safe_path(s, walking_layer, wizard, from, ship_tile) {
            return Some(path);
        }
    }
    let mut adj: Vec<(i64, TileRef)> = neighbors(s, ship_tile)
        .into_iter()
        .filter(|t| {
            s.map
                .index(*t)
                .ok()
                .is_some_and(|idx| walking_layer.cost_at(idx) != IMPASSABLE)
        })
        .filter_map(|t| Some((chebyshev(s, from, t)?, t)))
        .collect();
    adj.sort_by_key(|(d, t)| (*d, *t));
    for (_, land) in adj {
        if let Some(mut path) = safe_path(s, walking_layer, wizard, from, land) {
            path.push(ship_tile);
            return Some(path);
        }
    }
    None
}

/// Attempts to board `unit` onto any owned ship with spare capacity on the same plane.
pub(crate) fn board_ship_command(
    view: &AiView,
    wizard: WizardId,
    unit: UnitId,
    walking_layer: &CostLayer,
) -> Option<Command> {
    let s = view.state();
    let row = s.units.get(&unit)?;
    if row.moves_left == 0 || transported_by(row).is_some() {
        return None;
    }
    let from = tile_of(row);
    for (ship, ship_row) in s.units.iter() {
        if ship_row.owner != Some(wizard) || !is_ship(s, *ship) {
            continue;
        }
        let ship_tile = tile_of(ship_row);
        if ship_tile.plane != from.plane {
            continue;
        }
        let room = usize::from(capacity(s, ship_row)).saturating_sub(passengers(s, *ship).len());
        if room == 0 {
            continue;
        }
        if let Some(path) = path_to_ship(s, walking_layer, wizard, from, ship_tile) {
            if let Some(cmd) = move_command(view, &[unit], path) {
                return Some(cmd);
            }
        }
    }
    None
}

/// Naval transport planning (T-822a, UNT-09): disembarks carried passengers next to a target,
/// sails loaded ships toward a coastal landing next to the highest-priority target, or marches
/// land-locked stacks to board an owned ship with spare capacity.
fn ship_transport_command(
    view: &AiView,
    wizard: WizardId,
    stacks: &BTreeMap<TileRef, Vec<UnitId>>,
    max_stack: usize,
    handled: &mut BTreeSet<UnitId>,
    targets: &[Target],
) -> Option<Command> {
    let s = view.state();
    let walking_layer = layer_for(s, &s.ruleset().move_costs, WALKING);
    let sailing_layer = layer_for(s, &s.ruleset().move_costs, SAILING);

    // 1. Loaded ships sail toward a coastal landing near a target or unload adjacent to land.
    let ships: Vec<UnitId> = s
        .units
        .iter()
        .filter(|(id, u)| u.owner == Some(wizard) && is_ship(s, **id))
        .map(|(id, _)| *id)
        .collect();
    for &ship in &ships {
        // one missing/stale ship row must not abort transport planning for every
        // other ship; skip it instead.
        let Some(row) = s.units.get(&ship) else {
            continue;
        };
        let carried = passengers(s, ship);
        if carried.is_empty() {
            continue;
        }
        let ship_tile = tile_of(row);
        let plane_targets: Vec<&Target> = targets
            .iter()
            .filter(|t| t.tile.plane == ship_tile.plane)
            .collect();
        let best_target = plane_targets
            .iter()
            .max_by_key(|t| {
                (
                    t.priority,
                    ::core::cmp::Reverse(chebyshev(s, ship_tile, t.tile).unwrap_or(i64::MAX)),
                )
            })
            .copied();

        let carried_settler = carried.iter().any(|id| {
            s.units.get(id).is_some_and(|u| {
                matches!(
                    u.c.get(s.ruleset().unit_type_key.as_str()),
                    Some(Value::Text(r)) if s.ruleset().builds.get(r).is_some_and(|b| b.founds_city)
                )
            })
        });
        let movable: Vec<UnitId> = carried
            .into_iter()
            .filter(|id| !handled.contains(id) && s.units.get(id).is_some_and(|u| u.moves_left > 0))
            .collect();
        if !movable.is_empty() && !carried_settler {
            let mut land_steps: Vec<(i64, TileRef)> = neighbors(s, ship_tile)
                .into_iter()
                .filter(|t| {
                    s.map
                        .index(*t)
                        .ok()
                        .is_some_and(|idx| walking_layer.cost_at(idx) != IMPASSABLE)
                })
                .map(|t| {
                    let dist = best_target
                        .and_then(|tgt| chebyshev(s, t, tgt.tile))
                        .unwrap_or(0);
                    (dist, t)
                })
                .collect();
            land_steps.sort_by_key(|(d, t)| (*d, *t));
            let ship_dist = best_target
                .and_then(|tgt| chebyshev(s, ship_tile, tgt.tile))
                .unwrap_or(i64::MAX);
            for (dist, land) in land_steps {
                if dist <= ship_dist {
                    if let Some(cmd) = move_command(view, &movable, alloc::vec![ship_tile, land]) {
                        for id in movable {
                            handled.insert(id);
                        }
                        return Some(cmd);
                    }
                }
            }
        }

        if row.moves_left > 0 && !handled.contains(&ship) {
            if carried_settler {
                // Sail a carried settler toward unexplored waters first so it reaches new
                // landmasses rather than immediately stepping back onto its origin shore.
                if let Ok(seat) = u8::try_from(view.seat().0) {
                    if let Some(path) =
                        nearest_unexplored_path(s, &sailing_layer, wizard, seat, ship_tile)
                    {
                        if let Some(cmd) = move_command(view, &[ship], path) {
                            handled.insert(ship);
                            return Some(cmd);
                        }
                    }
                }
                let adjacent_settle_shore = neighbors(s, ship_tile).into_iter().any(|land| {
                    s.map
                        .index(land)
                        .ok()
                        .is_some_and(|idx| walking_layer.cost_at(idx) != IMPASSABLE)
                        && mysteries_core::cities::founding_blocker(s, land).is_none()
                });
                if !adjacent_settle_shore {
                    if let Some(plane) = s.map.plane(ship_tile.plane) {
                        let mut shores: Vec<(i64, TileRef)> = Vec::new();
                        for y in 0..plane.height {
                            for x in 0..plane.width {
                                let land = TileRef {
                                    plane: ship_tile.plane,
                                    x,
                                    y,
                                };
                                let Ok(idx) = s.map.index(land) else {
                                    continue;
                                };
                                if walking_layer.cost_at(idx) == IMPASSABLE
                                    || mysteries_core::cities::founding_blocker(s, land).is_some()
                                {
                                    continue;
                                }
                                for water in neighbors(s, land) {
                                    if water != ship_tile
                                        && mysteries_core::transport::is_water(s, water)
                                        && s.map.index(water).ok().is_some_and(|w_idx| {
                                            sailing_layer.cost_at(w_idx) != IMPASSABLE
                                        })
                                    {
                                        if let Some(d) = chebyshev(s, ship_tile, water) {
                                            shores.push((d, water));
                                        }
                                    }
                                }
                            }
                        }
                        shores.sort_by_key(|(d, t)| (*d, *t));
                        shores.dedup_by_key(|(_, t)| *t);
                        for (_, goal) in shores.into_iter().take(16) {
                            if let Some(path) =
                                safe_path(s, &sailing_layer, wizard, ship_tile, goal)
                            {
                                if let Some(cmd) = move_command(view, &[ship], path) {
                                    handled.insert(ship);
                                    return Some(cmd);
                                }
                            }
                        }
                    }
                }
            } else if let Some(tgt) = best_target {
                let mut coastal: Vec<(i64, TileRef)> = neighbors(s, tgt.tile)
                    .into_iter()
                    .chain(::core::iter::once(tgt.tile))
                    .flat_map(|land| neighbors(s, land))
                    .filter(|water| {
                        *water != ship_tile
                            && s.map
                                .index(*water)
                                .ok()
                                .is_some_and(|idx| sailing_layer.cost_at(idx) != IMPASSABLE)
                    })
                    .filter_map(|water| Some((chebyshev(s, ship_tile, water)?, water)))
                    .collect();
                coastal.sort_by_key(|(d, t)| (*d, *t));
                for (_, goal) in coastal {
                    if let Some(path) = safe_path(s, &sailing_layer, wizard, ship_tile, goal) {
                        if let Some(cmd) = move_command(view, &[ship], path) {
                            handled.insert(ship);
                            return Some(cmd);
                        }
                    }
                }
            } else if let Ok(seat) = u8::try_from(view.seat().0) {
                if let Some(path) =
                    nearest_unexplored_path(s, &sailing_layer, wizard, seat, ship_tile)
                {
                    if let Some(cmd) = move_command(view, &[ship], path) {
                        handled.insert(ship);
                        return Some(cmd);
                    }
                }
            }
        }
        // If a carried settler has nowhere left to sail, disembark onto a valid settle shore.
        if carried_settler && !movable.is_empty() {
            for land in neighbors(s, ship_tile) {
                if s.map
                    .index(land)
                    .ok()
                    .is_some_and(|idx| walking_layer.cost_at(idx) != IMPASSABLE)
                    && mysteries_core::cities::founding_blocker(s, land).is_none()
                {
                    if let Some(cmd) = move_command(view, &movable, alloc::vec![ship_tile, land]) {
                        for id in movable {
                            handled.insert(id);
                        }
                        return Some(cmd);
                    }
                }
            }
        }
    }

    // 2. Board an owned ship with spare capacity when a strong walking stack cannot reach targets on foot.
    for target in targets {
        for (&from, units) in stacks {
            if from.plane != target.tile.plane {
                continue;
            }
            let movable: Vec<UnitId> = units
                .iter()
                .copied()
                .filter(|id| {
                    !handled.contains(id) && s.units.get(id).is_some_and(|u| u.moves_left > 0)
                })
                .take(max_stack)
                .collect();
            if movable.is_empty()
                || !meets_ratio(
                    stack_strength(s, &movable),
                    target.strength,
                    target.required_pct,
                )
            {
                continue;
            }
            let (_, stack_cost_layer) = stack_layer(s, &movable);
            if safe_path(s, &stack_cost_layer, wizard, from, target.tile).is_some() {
                continue;
            }
            for &ship in &ships {
                let Some(ship_row) = s.units.get(&ship) else {
                    continue;
                };
                let ship_tile = tile_of(ship_row);
                if ship_tile.plane != from.plane {
                    continue;
                }
                let room =
                    usize::from(capacity(s, ship_row)).saturating_sub(passengers(s, ship).len());
                if room == 0 {
                    continue;
                }
                let boarders: Vec<UnitId> = movable.iter().copied().take(room).collect();
                if let Some(path) = path_to_ship(s, &walking_layer, wizard, from, ship_tile) {
                    if let Some(cmd) = move_command(view, &boarders, path) {
                        for id in boarders {
                            handled.insert(id);
                        }
                        return Some(cmd);
                    }
                }
            }
        }
    }

    // 3. Sail an empty ship toward a coastal tile next to a stranded walking stack so it can board.
    for target in targets {
        for (&from, units) in stacks {
            if from.plane != target.tile.plane {
                continue;
            }
            let movable: Vec<UnitId> = units
                .iter()
                .copied()
                .filter(|id| {
                    !handled.contains(id) && s.units.get(id).is_some_and(|u| u.moves_left > 0)
                })
                .take(max_stack)
                .collect();
            if movable.is_empty()
                || !meets_ratio(
                    stack_strength(s, &movable),
                    target.strength,
                    target.required_pct,
                )
            {
                continue;
            }
            let (_, stack_cost_layer) = stack_layer(s, &movable);
            if safe_path(s, &stack_cost_layer, wizard, from, target.tile).is_some() {
                continue;
            }
            for &ship in &ships {
                let Some(ship_row) = s.units.get(&ship) else {
                    continue;
                };
                if ship_row.moves_left == 0
                    || handled.contains(&ship)
                    || !passengers(s, ship).is_empty()
                {
                    continue;
                }
                let ship_tile = tile_of(ship_row);
                if ship_tile.plane != from.plane {
                    continue;
                }
                let mut coastal: Vec<(i64, TileRef)> = neighbors(s, from)
                    .into_iter()
                    .filter(|water| {
                        *water != ship_tile
                            && s.map
                                .index(*water)
                                .ok()
                                .is_some_and(|idx| sailing_layer.cost_at(idx) != IMPASSABLE)
                    })
                    .filter_map(|water| Some((chebyshev(s, ship_tile, water)?, water)))
                    .collect();
                coastal.sort_by_key(|(d, t)| (*d, *t));
                for (_, goal) in coastal {
                    if let Some(path) = safe_path(s, &sailing_layer, wizard, ship_tile, goal) {
                        if let Some(cmd) = move_command(view, &[ship], path) {
                            handled.insert(ship);
                            return Some(cmd);
                        }
                    }
                }
            }
        }
    }

    // 4. When no overseas targets are known yet (e.g. island-locked), board an idle combat stack
    // onto an empty ship on water before it sails out to explore, or step an empty ship off a
    // coastal city tile into adjacent water so units can board it.
    if let Ok(seat) = u8::try_from(view.seat().0) {
        for &ship in &ships {
            let Some(ship_row) = s.units.get(&ship) else {
                continue;
            };
            let ship_tile = tile_of(ship_row);
            let room = usize::from(capacity(s, ship_row)).saturating_sub(passengers(s, ship).len());
            if room == 0 {
                continue;
            }
            if mysteries_core::transport::is_water(s, ship_tile) {
                for (&from, units) in stacks {
                    if from.plane != ship_tile.plane {
                        continue;
                    }
                    let movable: Vec<UnitId> = units
                        .iter()
                        .copied()
                        .filter(|id| {
                            !handled.contains(id)
                                && s.units.get(id).is_some_and(|u| u.moves_left > 0)
                        })
                        .take(room)
                        .collect();
                    if movable.is_empty() {
                        continue;
                    }
                    let (_, stack_cost_layer) = stack_layer(s, &movable);
                    if nearest_unexplored_path(s, &stack_cost_layer, wizard, seat, from).is_some() {
                        continue;
                    }
                    if let Some(path) = path_to_ship(s, &walking_layer, wizard, from, ship_tile) {
                        if let Some(cmd) = move_command(view, &movable, path) {
                            for id in movable {
                                handled.insert(id);
                            }
                            return Some(cmd);
                        }
                    }
                }
            } else if ship_row.moves_left > 0
                && !handled.contains(&ship)
                && passengers(s, ship).is_empty()
                && stacks.keys().any(|t| t.plane == ship_tile.plane)
            {
                for water in neighbors(s, ship_tile) {
                    if mysteries_core::transport::is_water(s, water)
                        && s.map
                            .index(water)
                            .ok()
                            .is_some_and(|idx| sailing_layer.cost_at(idx) != IMPASSABLE)
                    {
                        if let Some(cmd) =
                            move_command(view, &[ship], alloc::vec![ship_tile, water])
                        {
                            handled.insert(ship);
                            return Some(cmd);
                        }
                    }
                }
            }
        }
    }
    None
}

/// One shared per-turn, per-wizard, per-movement-class, **per-plane** distance field (T-833a,
/// architecture §14).
///
/// A single reverse Dijkstra pass from *all* candidate targets of one movement class on one plane
/// replaces the N×M individual `find_path` searches that N stacks × M targets used to cost: every
/// stack then answers "how far is the nearest target?" and "which way do I step?" in O(1) via
/// [`DijkstraMap::cost_from`] / [`DijkstraMap::next_step`].
///
/// Costs are mathematically identical to A* (integer-only, deterministic tie-breaking by flat tile
/// index), so AI turns stay bit-identical across platforms and WASM/native builds.
#[derive(Clone, Debug)]
pub struct AiFieldCache {
    /// Movement class this field was built for (`walking`, `sailing`, `flying`).
    layer_key: &'static str,
    /// The single plane this field covers.
    plane: u8,
    /// Target tiles the field was built from (ascending, deterministic, all on `plane`).
    targets: Vec<TileRef>,
    field: DijkstraMap,
}

impl AiFieldCache {
    /// Whether this entry can answer queries for `layer_key` / `plane` / `targets`.
    fn matches(&self, layer_key: &str, plane: u8, targets: &[TileRef]) -> bool {
        self.layer_key == layer_key && self.plane == plane && self.targets == targets
    }

    /// The plane this field covers.
    pub fn plane(&self) -> u8 {
        self.plane
    }

    /// The movement class this field was built for.
    pub fn layer_key(&self) -> &'static str {
        self.layer_key
    }

    /// The target tiles this field was built from, in deterministic ascending order.
    pub fn targets(&self) -> &[TileRef] {
        &self.targets
    }

    /// Exact O(1) shortest-path cost from `tile` to the nearest cached target.
    pub fn cost_from(&self, s: &GameState, tile: TileRef) -> Option<u32> {
        self.field.cost_from(&s.map, tile)
    }

    /// O(1) first step from `tile` toward the nearest cached target.
    pub fn next_step(&self, s: &GameState, tile: TileRef) -> Option<TileRef> {
        self.field.next_step(&s.map, tile)
    }

    /// Walks the field's gradient from `tile` to `goal` and materialises the path.
    ///
    /// Returns `None` when the field cannot reach `goal` from `tile` (the caller then falls back to
    /// an exact `find_path`).
    pub fn path(&self, s: &GameState, tile: TileRef, goal: TileRef) -> Option<Vec<TileRef>> {
        let mut path = Vec::new();
        let mut at = tile;
        // Bounded by the number of tiles on the plane: the gradient is acyclic by construction.
        let limit = s.map.planes.len().saturating_mul(1 << 20);
        while at != goal {
            let next = self.field.next_step(&s.map, at)?;
            if next == at || path.len() >= limit {
                return None;
            }
            path.push(next);
            at = next;
        }
        // The loop exits with `at == goal`, and the final `next` pushed *was* the goal, so the
        // goal is already the last element — pushing it again would emit a redundant
        // `[step1, goal, goal]` move. Only seed the goal when we started on it.
        if path.is_empty() {
            path.push(goal);
        }
        Some(path)
    }

    /// Number of tiles that can reach at least one target (diagnostics / perf tests).
    pub fn reachable_count(&self) -> usize {
        self.field.reachable_count()
    }
}

/// The per-plane set of shared Dijkstra fields for one movement class of one wizard's turn.
///
/// Exactly one `DijkstraMap` pass is built per plane that has targets (architecture §14: "one pass
/// per movement class — walking, sailing, flying — and plane"), keyed by plane id in a `BTreeMap`
/// so iteration order — and therefore every derived decision — is deterministic.
#[derive(Clone, Debug, Default)]
pub struct AiFieldSet {
    layer_key: &'static str,
    fields: BTreeMap<u8, AiFieldCache>,
}

impl AiFieldSet {
    /// An empty set for movement class `layer_key`.
    pub fn new(layer_key: &'static str) -> Self {
        Self {
            layer_key,
            fields: BTreeMap::new(),
        }
    }

    /// Builds (or reuses) the field for `plane` over `targets`.
    ///
    /// `targets` must already be sorted, deduplicated and restricted to `plane` by the caller so
    /// the field — and therefore every query answered from it — is deterministic. An empty target
    /// list builds nothing.
    pub fn field(
        &mut self,
        s: &GameState,
        plane: u8,
        layer: &CostLayer,
        targets: &[TileRef],
    ) -> Option<&AiFieldCache> {
        if targets.is_empty() {
            return None;
        }
        if !self
            .fields
            .get(&plane)
            .is_some_and(|c| c.matches(self.layer_key, plane, targets))
        {
            let built = AiFieldCache {
                layer_key: self.layer_key,
                plane,
                targets: targets.to_vec(),
                field: DijkstraMap::to_targets(&s.map, layer, targets),
            };
            self.fields.insert(plane, built);
        }
        self.fields.get(&plane)
    }

    /// The field covering `tile`'s plane, if one was built.
    pub fn get(&self, tile: TileRef) -> Option<&AiFieldCache> {
        self.fields.get(&tile.plane)
    }

    /// Exact O(1) shortest-path cost from `tile` to the nearest target on its own plane.
    pub fn cost_from(&self, s: &GameState, tile: TileRef) -> Option<u32> {
        self.get(tile)?.cost_from(s, tile)
    }

    /// O(1) first step from `tile` toward the nearest target on its own plane.
    pub fn next_step(&self, s: &GameState, tile: TileRef) -> Option<TileRef> {
        self.get(tile)?.next_step(s, tile)
    }

    /// Number of planes with a built field.
    pub fn plane_count(&self) -> usize {
        self.fields.len()
    }

    /// Total tiles reachable across every built field (diagnostics / perf tests).
    pub fn reachable_count(&self) -> usize {
        self.fields
            .values()
            .map(AiFieldCache::reachable_count)
            .sum()
    }
}

/// Ascending, deduplicated target tiles for one movement class, in deterministic order.
fn sorted_target_tiles(targets: &[Target]) -> Vec<TileRef> {
    let mut tiles: Vec<TileRef> = targets.iter().map(|t| t.tile).collect();
    tiles.sort_unstable();
    tiles.dedup();
    tiles
}

/// Ascending, deduplicated target tiles restricted to one plane, in deterministic order.
pub fn plane_targets(targets: &[TileRef], plane: u8) -> Vec<TileRef> {
    let mut tiles: Vec<TileRef> = targets
        .iter()
        .copied()
        .filter(|t| t.plane == plane)
        .collect();
    tiles.sort_unstable();
    tiles.dedup();
    tiles
}

/// Builds the single shared Dijkstra field for `targets` on `plane` under movement class
/// `layer_key` (T-833a).
///
/// `targets` must already be sorted, deduplicated and restricted to `plane`; returns `None` when
/// there is nothing to build. This is the one-pass-per-(movement class, plane) primitive the
/// defence, settler and military planners share.
pub fn build_field(
    s: &GameState,
    layer_key: &'static str,
    layer: &CostLayer,
    plane: u8,
    targets: &[TileRef],
) -> Option<AiFieldCache> {
    if targets.is_empty() {
        return None;
    }
    Some(AiFieldCache {
        layer_key,
        plane,
        targets: targets.to_vec(),
        field: DijkstraMap::to_targets(&s.map, layer, targets),
    })
}

/// Builds the per-plane shared field set for `targets` under movement class `layer_key`.
///
/// One pass per plane that actually has targets (architecture §14). Returns the set even when no
/// plane has targets, so callers can query it unconditionally.
pub fn build_field_set(
    s: &GameState,
    layer_key: &'static str,
    layer: &CostLayer,
    targets: &[TileRef],
) -> AiFieldSet {
    let mut set = AiFieldSet::new(layer_key);
    let all = {
        let mut t: Vec<TileRef> = targets.to_vec();
        t.sort_unstable();
        t.dedup();
        t
    };
    for plane in 0..s.map.planes.len() {
        let Ok(p) = u8::try_from(plane) else {
            break;
        };
        let on_plane = plane_targets(&all, p);
        if !on_plane.is_empty() {
            set.field(s, p, layer, &on_plane);
        }
    }
    set
}

/// Builds a legal `UnitMove` command along `path`: tries the full path first (engaging `target`
/// when in reach this turn), else walks back to the longest legal prefix this turn's movement
/// points allow.
fn move_command_ex(
    view: &AiView,
    units: &[UnitId],
    path: Vec<TileRef>,
    truncate_fog: bool,
) -> Option<(Command, bool)> {
    if units.is_empty() || path.len() < 2 {
        return None;
    }
    let seat = view.seat();
    let s = view.state();
    // Never include a 0-move non-cargo unit in `UnitMove` (avoids `Core(NoMovePoints)`).
    if units.iter().any(|id| {
        s.units.get(id).is_none_or(|u| {
            let carried = transported_by(u).is_some_and(|ship| units.contains(&ship));
            !carried && u.moves_left == 0
        })
    }) {
        return None;
    }
    let ids: Vec<u32> = units.iter().map(|u| u.0).collect();
    // Non-combat stacks (e.g. unescorted settlers) must never step onto a tile with a foreign
    // unit or city, which would start a suicidal battle (Round 9 #14).
    let non_combat_only = units
        .iter()
        .all(|id| s.units.get(id).is_some_and(|u| !is_combat_unit(s, u)));
    let mut max_len = if non_combat_only {
        let owner = s.units.get(&units[0]).and_then(|u| u.owner);
        let blocked = (1..path.len()).find(|&i| {
            let tile = path[i];
            s.units
                .iter()
                .any(|(_, u)| u.owner != owner && tile_of(u) == tile)
                || s.cities.iter().any(|(cid, _)| {
                    owner_of(s, cid.0) != owner && city_tile(s, cid.0) == Some(tile)
                })
        });
        blocked.unwrap_or(path.len())
    } else {
        path.len()
    };
    // Truncate before any explored-but-unscouted intermediate tile (`i >= 2`) so a fog-hidden
    // enemy on `path[i]` (`2 <= i < max_len - 1`) can never trigger `Core(EnemyOnPath(i))` on
    // the host. (`path[1]` is adjacent to `path[0]` and visible for any unit with sight >= 1;
    // unexplored tiles are already truncated safely by the core without `EnemyOnPath`.)
    let mut fog_truncated = false;
    if truncate_fog {
        if let Ok(seat_u8) = u8::try_from(seat.0) {
            if let Some(first_unscouted) = (2..max_len.saturating_sub(1)).find(|&i| {
                s.map.index(path[i]).ok().is_some_and(|idx| {
                    s.map.fog(FogLayer::Explored, seat_u8, idx) == Some(1)
                        && s.map.fog(FogLayer::Visible, seat_u8, idx) != Some(1)
                })
            }) {
                fog_truncated = true;
                max_len = first_unscouted;
            }
        }
    }
    if max_len < 2 {
        return None;
    }
    let capped_path = &path[..max_len];
    let full = Command::UnitMove {
        units: ids.clone(),
        path: capped_path.to_vec(),
    };
    if s.check_command(seat, &full).is_ok() {
        let mut sim = view.fork();
        if sim.apply(&full).is_ok() {
            let started_battle = sim.state().battles.len() != s.battles.len();
            let opened_decision = sim.state().decisions.len() != s.decisions.len();
            let end_tile = sim.state().units.get(&units[0]).map(tile_of);
            if started_battle || opened_decision || end_tile == capped_path.last().copied() {
                return Some((full, fog_truncated && !started_battle && !opened_decision));
            }
            if let Some(end_tile) = end_tile {
                if let Some(i) = capped_path.iter().rposition(|t| *t == end_tile) {
                    if i >= 1 && i + 1 < capped_path.len() {
                        let trimmed = Command::UnitMove {
                            units: ids.clone(),
                            path: capped_path[..=i].to_vec(),
                        };
                        if s.check_command(seat, &trimmed).is_ok() {
                            return Some((trimmed, false));
                        }
                    }
                }
            }
        }
    }
    for end in (2..capped_path.len()).rev() {
        let prefix = Command::UnitMove {
            units: ids.clone(),
            path: capped_path[..end].to_vec(),
        };
        if s.check_command(seat, &prefix).is_ok() {
            let mut psim = view.fork();
            if psim.apply(&prefix).is_ok() {
                let started_battle = psim.state().battles.len() != s.battles.len();
                let opened_decision = psim.state().decisions.len() != s.decisions.len();
                let end_tile = psim.state().units.get(&units[0]).map(tile_of);
                if started_battle || opened_decision || end_tile == Some(capped_path[end - 1]) {
                    return Some((prefix, false));
                }
                if let Some(end_tile) = end_tile {
                    if let Some(i) = capped_path[..end].iter().rposition(|t| *t == end_tile) {
                        if i >= 1 {
                            let trimmed = Command::UnitMove {
                                units: ids.clone(),
                                path: capped_path[..=i].to_vec(),
                            };
                            if s.check_command(seat, &trimmed).is_ok() {
                                return Some((trimmed, false));
                            }
                        }
                    }
                }
                break;
            }
        }
    }
    None
}

pub(crate) fn move_command(view: &AiView, units: &[UnitId], path: Vec<TileRef>) -> Option<Command> {
    move_command_ex(view, units, path, true).map(|(cmd, _)| cmd)
}

/// Filters `units` to the subset that can individually take the first step `path[0] -> path[1]`.
fn step_capable_units(view: &AiView, units: &[UnitId], path: &[TileRef]) -> Vec<UnitId> {
    if path.len() < 2 {
        return Vec::new();
    }
    let step = [path[0], path[1]];
    let seat = view.seat();
    let s = view.state();
    units
        .iter()
        .copied()
        .filter(|id| {
            let cmd = Command::UnitMove {
                units: alloc::vec![id.0],
                path: step.to_vec(),
            };
            s.check_command(seat, &cmd).is_ok()
        })
        .collect()
}

/// Picks the next military command for `wizard` (T-100 target attack / stack assembly, T-100a
/// site clearing), or `None` when no valid military move remains this turn.
/// BFS from `from` over passable tiles (avoiding enemy-occupied tiles) to the nearest
/// unexplored tile (`Explored == 0`) or passable tile adjacent to an unexplored tile.
pub(crate) fn nearest_unexplored_path(
    s: &GameState,
    layer: &CostLayer,
    wizard: WizardId,
    seat: u8,
    from: TileRef,
) -> Option<Vec<TileRef>> {
    nearest_fog_path(s, layer, wizard, seat, from, FogLayer::Explored)
}

/// BFS from `from` over passable tiles to the nearest walkable tile where `Explored == 0`
/// (does not target impassable ocean frontier tiles).
pub(crate) fn nearest_unexplored_walkable_path(
    s: &GameState,
    layer: &CostLayer,
    wizard: WizardId,
    seat: u8,
    from: TileRef,
) -> Option<Vec<TileRef>> {
    nearest_fog_path_seeded(s, layer, wizard, seat, from, FogLayer::Explored, 0, false)
}

/// BFS from `from` over passable tiles (avoiding enemy-occupied tiles) to the nearest tile
/// where `fog_layer == 0`.
pub(crate) fn nearest_fog_path(
    s: &GameState,
    layer: &CostLayer,
    wizard: WizardId,
    seat: u8,
    from: TileRef,
    fog_layer: FogLayer,
) -> Option<Vec<TileRef>> {
    nearest_fog_path_seeded(s, layer, wizard, seat, from, fog_layer, 0, true)
}

#[allow(clippy::too_many_arguments)]
fn nearest_fog_path_seeded(
    s: &GameState,
    layer: &CostLayer,
    wizard: WizardId,
    seat: u8,
    from: TileRef,
    fog_layer: FogLayer,
    seed: usize,
    include_frontier: bool,
) -> Option<Vec<TileRef>> {
    use alloc::collections::VecDeque;
    let start_idx = s.map.index(from).ok()?;
    let total = s.map.total_tiles() as usize;
    let mut enemy_tile = alloc::vec![false; total];
    for (_, u) in s.units.iter() {
        if u.owner != Some(wizard) {
            if let Ok(ui) = s.map.index(tile_of(u)) {
                enemy_tile[ui as usize] = true;
            }
        }
    }
    let mut visited = alloc::vec![false; total];
    let mut parent = alloc::vec![u32::MAX; total];
    let mut coords: Vec<Option<TileRef>> = alloc::vec![None; total];
    let mut queue = VecDeque::new();
    visited[start_idx as usize] = true;
    coords[start_idx as usize] = Some(from);
    queue.push_back((start_idx, from));

    let mut frontier_goal: Option<u32> = None;
    let mut explored_goal: Option<u32> = None;

    while let Some((cur_idx, cur)) = queue.pop_front() {
        let mut nbrs = neighbors(s, cur);
        if fog_layer == FogLayer::Visible && !nbrs.is_empty() {
            let rot = seed % nbrs.len();
            nbrs.rotate_left(rot);
        }
        for next in nbrs {
            let Ok(idx) = s.map.index(next) else {
                continue;
            };
            let ui = idx as usize;
            if visited[ui] {
                continue;
            }
            visited[ui] = true;
            if layer.cost_at(idx) == IMPASSABLE {
                // An impassable unexplored neighbor (e.g. ocean from coast) makes `cur` a frontier.
                if include_frontier
                    && fog_layer == FogLayer::Explored
                    && cur != from
                    && frontier_goal.is_none()
                    && s.map.fog(fog_layer, seat, idx) == Some(0)
                {
                    frontier_goal = Some(cur_idx);
                }
                continue;
            }
            if enemy_tile[ui] {
                continue;
            }
            parent[ui] = cur_idx;
            coords[ui] = Some(next);
            if s.map.fog(fog_layer, seat, idx) == Some(0) {
                explored_goal = Some(idx);
                break;
            }
            queue.push_back((idx, next));
        }
        if explored_goal.is_some() {
            break;
        }
    }

    let goal = explored_goal.or(frontier_goal)?;
    let mut path = Vec::new();
    let mut cur = goal;
    while cur != start_idx {
        path.push(coords[cur as usize]?);
        cur = parent[cur as usize];
        if cur == u32::MAX {
            return None;
        }
    }
    path.push(from);
    path.reverse();
    (path.len() >= 2).then_some(path)
}

/// Sends idle mobile stacks or ships to explore unexplored tiles so the AI discovers sites,
/// neutral cities, and rival wizards instead of sitting at home ().
fn explore_command(
    view: &AiView,
    wizard: WizardId,
    stacks: &BTreeMap<TileRef, Vec<UnitId>>,
    max_stack: usize,
    handled: &mut BTreeSet<UnitId>,
    blocked_steps: &BTreeSet<(TileRef, TileRef)>,
    budget: &mut Budget,
) -> Option<Command> {
    let s = view.state();
    let seat = u8::try_from(view.seat().0).ok()?;
    let walking_layer = layer_for(s, &s.ruleset().move_costs, WALKING);
    let sailing_layer = layer_for(s, &s.ruleset().move_costs, SAILING);

    // 1. Land / flying stacks explore toward the nearest unexplored tile.
    let mut stack_list: Vec<(usize, TileRef, Vec<UnitId>)> = stacks
        .iter()
        .filter_map(|(&from, units)| {
            let movable: Vec<UnitId> = units
                .iter()
                .copied()
                .filter(|id| {
                    !handled.contains(id) && s.units.get(id).is_some_and(|u| u.moves_left > 0)
                })
                .take(max_stack)
                .collect();
            (!movable.is_empty()).then_some((movable.len(), from, movable))
        })
        .collect();
    // Prefer smaller stacks as scouts first.
    stack_list.sort_by_key(|(len, from, _)| (*len, *from));

    for (_, from, movable) in &stack_list {
        if !budget.spend(1) {
            return None;
        }
        let (profile, layer) = stack_layer(s, movable);
        let attempt = nearest_unexplored_path(s, &layer, wizard, seat, *from)
            .map(|p| (movable.as_slice(), p));
        let flyers;
        let attempt = if attempt.is_some() || profile != WALKING {
            attempt
        } else {
            flyers = non_walking_units(s, movable);
            if flyers.is_empty() {
                None
            } else {
                let (_, fly_layer) = stack_layer(s, &flyers);
                nearest_unexplored_path(s, &fly_layer, wizard, seat, *from)
                    .map(|p| (flyers.as_slice(), p))
            }
        };
        if let Some((active, path)) = attempt {
            if !(path.len() >= 2 && blocked_steps.contains(&(path[0], path[1]))) {
                if let Some((cmd, fog_cut)) = move_command_ex(view, active, path.clone(), true) {
                    if !fog_cut {
                        for id in active {
                            handled.insert(*id);
                        }
                    }
                    return Some(cmd);
                }
            }
            let subset = step_capable_units(view, active, &path);
            if !subset.is_empty() && subset.len() < active.len() {
                if let Some((cmd, fog_cut)) = move_command_ex(view, &subset, path, true) {
                    if !fog_cut {
                        for id in subset {
                            handled.insert(id);
                        }
                    }
                    return Some(cmd);
                }
            }
        }
    }

    // 2. Ships explore unexplored water/coast and unload onto unexplored land.
    let ships: Vec<UnitId> = s
        .units
        .iter()
        .filter(|(id, u)| u.owner == Some(wizard) && is_ship(s, **id))
        .map(|(id, _)| *id)
        .collect();
    for &ship in &ships {
        let Some(row) = s.units.get(&ship) else {
            continue;
        };
        let ship_tile = tile_of(row);
        let carried = passengers(s, ship);
        let movable_passengers: Vec<UnitId> = carried
            .into_iter()
            .filter(|id| !handled.contains(id) && s.units.get(id).is_some_and(|u| u.moves_left > 0))
            .collect();
        if !movable_passengers.is_empty() {
            for land in neighbors(s, ship_tile) {
                let Ok(idx) = s.map.index(land) else {
                    continue;
                };
                if walking_layer.cost_at(idx) != IMPASSABLE
                    && s.map.fog(FogLayer::Explored, seat, idx) == Some(0)
                {
                    if let Some(cmd) =
                        move_command(view, &movable_passengers, alloc::vec![ship_tile, land])
                    {
                        for id in movable_passengers {
                            handled.insert(id);
                        }
                        return Some(cmd);
                    }
                }
            }
        }
        if row.moves_left > 0 && !handled.contains(&ship) && budget.spend(1) {
            if let Some(path) = nearest_unexplored_path(s, &sailing_layer, wizard, seat, ship_tile)
            {
                if let Some(cmd) = move_command(view, &[ship], path) {
                    handled.insert(ship);
                    return Some(cmd);
                }
            }
        }
    }

    // 3. Board an empty ship if our continent is fully explored so we can cross the sea.
    for (_, from, movable) in &stack_list {
        for &ship in &ships {
            let Some(ship_row) = s.units.get(&ship) else {
                continue;
            };
            let ship_tile = tile_of(ship_row);
            if ship_tile.plane != from.plane {
                continue;
            }
            let room = usize::from(capacity(s, ship_row)).saturating_sub(passengers(s, ship).len());
            if room == 0 {
                continue;
            }
            let boarders: Vec<UnitId> = movable.iter().copied().take(room).collect();
            if let Some(path) = safe_path(s, &walking_layer, wizard, *from, ship_tile) {
                if let Some(cmd) = move_command(view, &boarders, path) {
                    for id in boarders {
                        handled.insert(id);
                    }
                    return Some(cmd);
                }
            }
        }
    }

    // 4. Patrol toward unseen (`Visible == 0`) tiles if the landmass is already explored so
    // scouts still discover newly founded rival cities or moving stacks. Rotate by turn so
    // frontier stacks (not just the lowest-coordinate corner stacks) patrol.
    if !stack_list.is_empty() {
        let offset = usize::try_from(s.meta().turn).unwrap_or(0) % stack_list.len();
        for i in 0..stack_list.len().min(4) {
            let (_, from, movable) = &stack_list[(offset + i) % stack_list.len()];
            if !budget.spend(1) {
                return None;
            }
            let (profile, layer) = stack_layer(s, movable);
            let patrol_for = |who: &[UnitId], l: &CostLayer| {
                nearest_fog_path_seeded(
                    s,
                    l,
                    wizard,
                    seat,
                    *from,
                    FogLayer::Visible,
                    usize::try_from(who[0].0).unwrap_or(0),
                    false,
                )
            };
            let attempt = patrol_for(movable, &layer).map(|p| (movable.as_slice(), p));
            let flyers;
            let attempt = if attempt.is_some() || profile != WALKING {
                attempt
            } else {
                flyers = non_walking_units(s, movable);
                if flyers.is_empty() {
                    None
                } else {
                    let (_, fly_layer) = stack_layer(s, &flyers);
                    patrol_for(&flyers, &fly_layer).map(|p| (flyers.as_slice(), p))
                }
            };
            if let Some((active, path)) = attempt {
                if !(path.len() >= 2 && blocked_steps.contains(&(path[0], path[1]))) {
                    if let Some((cmd, _)) = move_command_ex(view, active, path, false) {
                        for id in active {
                            handled.insert(*id);
                        }
                        return Some(cmd);
                    }
                }
            }
        }
    }

    None
}

pub fn next_military_command(
    view: &AiView,
    wizard: WizardId,
    profile: &MilitaryProfile,
    handled: &mut BTreeSet<UnitId>,
    budget: &mut Budget,
    hostility_of: impl Fn(WizardId) -> u8,
) -> Option<Command> {
    next_military_command_with_blocked(
        view,
        wizard,
        profile,
        handled,
        budget,
        &BTreeSet::new(),
        hostility_of,
    )
}

pub(crate) fn next_military_command_with_blocked(
    view: &AiView,
    wizard: WizardId,
    profile: &MilitaryProfile,
    handled: &mut BTreeSet<UnitId>,
    budget: &mut Budget,
    blocked_steps: &BTreeSet<(TileRef, TileRef)>,
    hostility_of: impl Fn(WizardId) -> u8,
) -> Option<Command> {
    if profile.max_stack == 0 {
        return None;
    }
    let s = view.state();
    let seat = u8::try_from(view.seat().0).ok();
    let (mut targets, any_jihad) = gather_targets(s, wizard, seat, profile, &hostility_of);
    let stacks = mobile_stacks(s, wizard, profile, any_jihad);
    let max_stack = usize::from(s.ruleset().max_stack.min(profile.max_stack).max(1));
    if targets.is_empty() {
        return reinforce_capital_command(
            view,
            wizard,
            profile,
            &stacks,
            max_stack,
            handled,
            blocked_steps,
        )
        .or_else(|| ship_transport_command(view, wizard, &stacks, max_stack, handled, &targets))
        .or_else(|| {
            explore_command(
                view,
                wizard,
                &stacks,
                max_stack,
                handled,
                blocked_steps,
                budget,
            )
        });
    }
    if stacks.is_empty() {
        return ship_transport_command(view, wizard, &stacks, max_stack, handled, &targets)
            .or_else(|| {
                explore_command(
                    view,
                    wizard,
                    &stacks,
                    max_stack,
                    handled,
                    blocked_steps,
                    budget,
                )
            });
    }
    let base_layer = layer_for(s, &s.ruleset().move_costs, WALKING);

    // T-833a: one shared reverse Dijkstra pass *per plane* over all candidate targets replaces the
    // N×M individual `find_path` searches (N mobile stacks × M targets). Every stack then scores a
    // target with an O(1) `cost_from` lookup instead of a fresh A* search.
    let all_target_tiles = sorted_target_tiles(&targets);
    let field = build_field_set(s, "walking", &base_layer, &all_target_tiles);

    // Order targets deterministically: highest priority, then nearest mobile stack, then tile.
    let nearest_dist = |target: TileRef| -> i64 {
        stacks
            .keys()
            .filter_map(|&from| {
                // O(1) exact movement cost from the shared per-plane field; Chebyshev is only a
                // fallback for stacks the field cannot reach (e.g. blocked by enemy units).
                field
                    .cost_from(s, from)
                    .map(i64::from)
                    .or_else(|| chebyshev(s, from, target))
            })
            .min()
            .unwrap_or(i64::MAX)
    };
    targets.sort_by_key(|t| (::core::cmp::Reverse(t.priority), nearest_dist(t.tile), t.tile));

    // Phase 1: a single existing mobile stack is already strong enough to engage a target
    // (same plane via stack movement class, or another plane via a cleared planar tower).
    for target in &targets {
        if !budget.spend(1) {
            return None;
        }
        let mut candidates: Vec<(u8, i64, TileRef, Vec<UnitId>)> = Vec::new();
        for (&from, units) in &stacks {
            let cross_plane = from.plane != target.tile.plane;
            if cross_plane && cleared_portals_to(s, from.plane, target.tile.plane).is_empty() {
                continue;
            }
            let movable: Vec<UnitId> = units
                .iter()
                .copied()
                .filter(|id| {
                    !handled.contains(id) && s.units.get(id).is_some_and(|u| u.moves_left > 0)
                })
                .take(max_stack)
                .collect();
            if movable.is_empty() || (target.priority < 15 && movable.len() < 2) {
                continue;
            }
            let str = stack_strength(s, &movable);
            if meets_ratio(str, target.strength, target.required_pct) {
                let rank = if cross_plane {
                    cleared_portals_to(s, from.plane, target.tile.plane)
                        .into_iter()
                        .filter_map(|(pt, _)| chebyshev(s, from, pt))
                        .min()
                        .unwrap_or(i64::MAX)
                } else {
                    let dist = chebyshev(s, from, target.tile).unwrap_or(i64::MAX);
                    field.cost_from(s, from).map_or(dist, i64::from)
                };
                candidates.push((u8::from(cross_plane), rank, from, movable));
            }
        }
        candidates.sort_by_key(|(cross, d, from, _)| (*cross, *d, *from));
        for (cross, _, from, movable) in candidates {
            let (profile, layer) = stack_layer(s, &movable);
            let path_for = |l: &CostLayer| {
                if cross == 0 {
                    safe_path_avoiding(s, l, wizard, from, target.tile, blocked_steps)
                } else {
                    step_toward_plane(s, l, wizard, from, target.tile.plane)
                }
            };
            let mut active = movable.clone();
            let mut path = path_for(&layer);
            if path.is_none() && profile == WALKING {
                let flyers = non_walking_units(s, &movable);
                if !flyers.is_empty()
                    && meets_ratio(
                        stack_strength(s, &flyers),
                        target.strength,
                        target.required_pct,
                    )
                {
                    let (_, fly_layer) = stack_layer(s, &flyers);
                    if let Some(fly_path) = path_for(&fly_layer) {
                        active = flyers;
                        path = Some(fly_path);
                    }
                }
            }
            let Some(path) = path else {
                continue;
            };
            if path.len() >= 2 && blocked_steps.contains(&(path[0], path[1])) {
                continue;
            }
            let truncate_fog = target.kind != TargetKind::EncounterSite;
            if let Some((cmd, fog_cut)) = move_command_ex(view, &active, path.clone(), truncate_fog)
            {
                if !fog_cut {
                    for id in active {
                        handled.insert(id);
                    }
                }
                return Some(cmd);
            }
            let subset = step_capable_units(view, &active, &path);
            if !subset.is_empty()
                && subset.len() < active.len()
                && meets_ratio(
                    stack_strength(s, &subset),
                    target.strength,
                    target.required_pct,
                )
            {
                if let Some((cmd, fog_cut)) = move_command_ex(view, &subset, path, truncate_fog) {
                    if !fog_cut {
                        for id in subset {
                            handled.insert(id);
                        }
                    }
                    return Some(cmd);
                }
            }
        }
    }

    // Phase 2: stack assembly — combine scattered mobile stacks toward a rally point when their
    // combined strength (up to `max_stack` units) can beat the target. Only rally for high-priority
    // targets (priority >= 20) so distant/minor targets don't pull scouts away from exploring.
    for target in &targets {
        if target.priority < 20 {
            continue;
        }
        if !budget.spend(1) {
            return None;
        }
        let mut plane_stacks: Vec<(i64, i64, TileRef, Vec<UnitId>)> = stacks
            .iter()
            .filter_map(|(&from, units)| {
                let dist = chebyshev(s, from, target.tile)?;
                // T-833a: prefer the exact O(1) movement cost from the shared field.
                let rank = field.cost_from(s, from).map_or(dist, i64::from);
                let str = stack_strength(s, units);
                Some((rank, str, from, units.clone()))
            })
            .collect();
        if plane_stacks.len() < 2 {
            continue;
        }
        // Check if combining up to `max_stack` strongest units across stacks reaches the threshold.
        let mut all_units: Vec<(i64, UnitId)> = plane_stacks
            .iter()
            .flat_map(|(_, _, _, us)| us.iter().copied())
            .map(|id| (s.units.get(&id).map_or(0, |u| unit_strength(s, u)), id))
            .collect();
        all_units.sort_by_key(|(str, id)| (::core::cmp::Reverse(*str), id.0));
        let combined: i64 = all_units
            .iter()
            .take(max_stack)
            .map(|(str, _)| *str)
            .fold(0i64, i64::saturating_add);
        if !meets_ratio(combined, target.strength, target.required_pct) {
            continue;
        }
        // Rally at the strongest stack that still has stack room (tie-break: closest to target,
        // then tile). If the strongest stack is already full (e.g. a capital with garrisons +
        // mobile units), rallying at a field stack lets the mobile units merge up to `max_stack`.
        plane_stacks.sort_by_key(|(dist, str, from, _)| (::core::cmp::Reverse(*str), *dist, *from));
        let Some(rally_idx) = plane_stacks
            .iter()
            .position(|(_, _, tile, _)| units_at(s, *tile).len() < max_stack)
        else {
            continue;
        };
        let rally_tile = plane_stacks[rally_idx].2;
        let rally_units = plane_stacks[rally_idx].3.clone();
        let on_rally = units_at(s, rally_tile).len();
        let room = max_stack.saturating_sub(on_rally);
        // T-833a: one shared per-plane field to the rally tile answers every contributing stack's
        // distance and first step in O(1), instead of one `find_path` per stack.
        let rally_field = build_field_set(s, "walking", &base_layer, &[rally_tile]);
        for (idx, (_, _, from, units)) in plane_stacks.into_iter().enumerate() {
            if idx == rally_idx {
                continue;
            }
            let movable: Vec<UnitId> = units
                .iter()
                .copied()
                .filter(|id| {
                    !handled.contains(id) && s.units.get(id).is_some_and(|u| u.moves_left > 0)
                })
                .take(room)
                .collect();
            if movable.is_empty() || (target.priority < 15 && movable.len() < 2) {
                continue;
            }
            // O(1) gradient step toward the rally point for walking stacks; non-walking stacks
            // path directly with their own layer so flyers/swimmers can rally across oceans.
            let (layer_key, stack_cost) = stack_layer(s, &movable);
            let stepped = if layer_key == WALKING {
                rally_field.next_step(s, from).and_then(|next| {
                    safe_path_avoiding(s, &stack_cost, wizard, from, next, blocked_steps)
                })
            } else {
                None
            };
            let path = stepped.unwrap_or_else(|| {
                safe_path_avoiding(s, &stack_cost, wizard, from, rally_tile, blocked_steps)
                    .unwrap_or_default()
            });
            if path.len() >= 2 && blocked_steps.contains(&(path[0], path[1])) {
                continue;
            }
            if let Some((cmd, fog_cut)) = move_command_ex(view, &movable, path.clone(), true) {
                if !fog_cut {
                    for id in movable {
                        handled.insert(id);
                    }
                    for id in rally_units {
                        handled.insert(id);
                    }
                }
                return Some(cmd);
            }
            let subset = step_capable_units(view, &movable, &path);
            if !subset.is_empty()
                && subset.len() < movable.len()
                && meets_ratio(
                    stack_strength(s, &subset),
                    target.strength,
                    target.required_pct,
                )
            {
                if let Some((cmd, fog_cut)) = move_command_ex(view, &subset, path, true) {
                    if !fog_cut {
                        for id in subset {
                            handled.insert(id);
                        }
                        for id in rally_units {
                            handled.insert(id);
                        }
                    }
                    return Some(cmd);
                }
            }
        }
    }

    reinforce_capital_command(
        view,
        wizard,
        profile,
        &stacks,
        max_stack,
        handled,
        blocked_steps,
    )
    .or_else(|| ship_transport_command(view, wizard, &stacks, max_stack, handled, &targets))
    .or_else(|| {
        explore_command(
            view,
            wizard,
            &stacks,
            max_stack,
            handled,
            blocked_steps,
            budget,
        )
    })
}

/// Sends nearby mobile units to reinforce an under-garrisoned Fortress (capital) city.
fn reinforce_capital_command(
    view: &AiView,
    wizard: WizardId,
    profile: &MilitaryProfile,
    stacks: &BTreeMap<TileRef, Vec<UnitId>>,
    max_stack: usize,
    handled: &mut BTreeSet<UnitId>,
    blocked_steps: &BTreeSet<(TileRef, TileRef)>,
) -> Option<Command> {
    let s = view.state();
    let cap = fortress_tile(s, wizard)?;
    let capital_keep = usize::try_from(profile.capital_garrison_min.max(2)).unwrap_or(2);
    let cap_garrison = units_at(s, cap)
        .into_iter()
        .filter(|id| {
            s.units
                .get(id)
                .is_some_and(|u| u.owner == Some(wizard) && is_combat_unit(s, u))
        })
        .count();
    let total_at_cap = units_at(s, cap).len();
    if cap_garrison >= capital_keep || total_at_cap >= max_stack {
        return None;
    }
    let need = (capital_keep - cap_garrison).min(max_stack - total_at_cap);
    let mut candidates: Vec<(i64, TileRef, Vec<UnitId>)> = stacks
        .iter()
        .filter(|(&from, _)| from.plane == cap.plane && from != cap)
        .filter_map(|(&from, units)| {
            let movable: Vec<UnitId> = units
                .iter()
                .copied()
                .filter(|id| {
                    !handled.contains(id) && s.units.get(id).is_some_and(|u| u.moves_left > 0)
                })
                .take(need)
                .collect();
            if movable.is_empty() {
                return None;
            }
            let dist = chebyshev(s, from, cap)?;
            Some((dist, from, movable))
        })
        .collect();
    candidates.sort_by_key(|(d, from, _)| (*d, *from));
    for (_, from, send) in candidates {
        let (_, stack_cost) = stack_layer(s, &send);
        let Some(path) = safe_path_avoiding(s, &stack_cost, wizard, from, cap, blocked_steps)
        else {
            continue;
        };
        if path.len() >= 2 && blocked_steps.contains(&(path[0], path[1])) {
            continue;
        }
        if let Some((cmd, fog_cut)) = move_command_ex(view, &send, path, true) {
            if !fog_cut {
                for id in send {
                    handled.insert(id);
                }
            }
            return Some(cmd);
        }
    }
    None
}

/// Answers an `encounter.enter` decision (T-100a): enters (`"yes"`) only when the attacking stack
/// meets `profile.site_clear_pct` of the guardians' estimated strength.
pub fn decide_encounter(s: &GameState, d: &Decision, profile: &MilitaryProfile) -> String {
    let units: Vec<UnitId> = match d.c.get(UNITS_KEY) {
        Some(Value::List(items)) => items
            .iter()
            .filter_map(|v| match v {
                Value::Int(n) => u32::try_from(*n).ok().map(UnitId),
                _ => None,
            })
            .collect(),
        _ => Vec::new(),
    };
    let site = match d.c.get(SITE_KEY) {
        Some(Value::List(parts)) => match parts.as_slice() {
            [Value::Int(plane), Value::Int(x), Value::Int(y)] => Some(TileRef {
                plane: u8::try_from(*plane).ok().unwrap_or(0),
                x: u16::try_from(*x).ok().unwrap_or(0),
                y: u16::try_from(*y).ok().unwrap_or(0),
            }),
            _ => None,
        },
        _ => None,
    };
    let Some(site) = site else {
        return d.default.clone();
    };
    let ours = stack_strength(s, &units);
    let guards = stack_strength(s, &guardians_at(s, site));
    let want = if meets_ratio(ours, guards, profile.site_clear_pct) {
        YES
    } else {
        NO
    };
    if d.options.iter().any(|o| o == want) {
        String::from(want)
    } else {
        d.default.clone()
    }
}

/// Answers a `conquest.razeOrOccupy` decision (T-100b, design) using `ai_razes_with` on the AI's
/// own stream. Neutral cities are never razed; unknown personality defaults to occupy.
pub fn decide_raze(
    s: &GameState,
    d: &Decision,
    hidden_of: impl Fn(WizardId, WizardId) -> i64,
    profile: &MilitaryProfile,
    draw: &mut dyn FnMut(u32) -> u32,
) -> String {
    let city = match d.c.get(CITY_KEY) {
        Some(Value::Int(n)) => u32::try_from(*n).ok().map(CityId),
        _ => None,
    };
    let attacker = match d.c.get(WIZARD_KEY) {
        Some(Value::Int(n)) => u32::try_from(*n).ok().map(WizardId),
        _ => None,
    };
    let (Some(city), Some(attacker)) = (city, attacker) else {
        return d.default.clone();
    };
    let Some(personality) = s
        .wizards
        .get(&attacker)
        .and_then(|w| w.personality.as_deref())
        .and_then(Personality::from_key)
    else {
        return pick_option(d, OCCUPY);
    };
    let owner = owner_of(s, city.0);
    let survivors = city_tile(s, city.0).map_or(0u32, |tile| {
        let count = s
            .units
            .iter()
            .filter(|(_, u)| u.owner == Some(attacker) && tile_of(u) == tile)
            .count();
        u32::try_from(count).unwrap_or(u32::MAX)
    });
    let hidden_relation = owner.map_or(0, |o| hidden_of(attacker, o));
    let case = RazeCase {
        personality,
        hidden_relation,
        survivors,
    };
    let razes = ai_razes_with(owner, &profile.raze, &case, draw);
    pick_option(d, if razes { RAZE } else { OCCUPY })
}

fn pick_option(d: &Decision, want: &str) -> String {
    if d.options.iter().any(|o| o == want) {
        String::from(want)
    } else {
        d.default.clone()
    }
}

/// Whether the active side has castable combat magic on turn 1 (wizard with >= 20 mana and a
/// castable known combat spell before casting this turn, or a standing hero with a spell/charge).
fn has_turn1_combat_magic(
    s: &GameState,
    battle: &mysteries_core::state::Battle,
    active: usize,
) -> bool {
    let Some(wiz_id) = battle.sides[active].wizard else {
        return false;
    };
    let Some(wizard) = s.wizards.get(&wiz_id) else {
        return false;
    };
    let ruleset = s.ruleset();
    if battle.sides[active].cast_turn != battle.turn
        && wizard.mana >= 20
        && wizard.known.iter().any(|sp| {
            ruleset
                .combat_spell_costs
                .get(sp)
                .is_some_and(|&c| c <= wizard.mana)
        })
    {
        return true;
    }
    battle.sides[active].units.iter().any(|&u| {
        let standing_hero = battle
            .combatants
            .get(&u)
            .is_some_and(|c| c.figures > 0 && !c.done && !c.struck)
            && s.units.get(&u).is_some_and(|r| r.c.contains_key(HERO_MARK));
        if !standing_hero {
            return false;
        }
        let Some(row) = s.units.get(&u) else {
            return false;
        };
        let pool = match row.c.get(HERO_MANA) {
            Some(Value::Int(n)) => *n,
            _ => caster_pool(s, u),
        };
        if pool > 0
            && wizard.known.iter().any(|sp| {
                ruleset
                    .combat_spell_costs
                    .get(sp)
                    .is_some_and(|&c| c <= pool)
            })
        {
            return true;
        }
        let used = match row.c.get(CHARGES_USED) {
            Some(Value::Map(m)) => Some(m),
            _ => None,
        };
        s.items
            .iter()
            .filter(|(_, it)| it.holder == Some(u))
            .any(|(item_id, it)| {
                let spent = match used.and_then(|m| m.get(&alloc::format!("{}", item_id.0))) {
                    Some(Value::Int(n)) => *n,
                    _ => 0,
                };
                let spell_charges = it
                    .spell
                    .as_ref()
                    .filter(|sp| ruleset.combat_spell_costs.contains_key(*sp))
                    .map_or(0, |_| it.charges);
                let power_charges: u32 = it
                    .powers
                    .iter()
                    .filter_map(|p| ruleset.item_charges.get(p))
                    .filter(|(sp, _)| ruleset.combat_spell_costs.contains_key(sp))
                    .map(|(_, n)| *n)
                    .sum();
                i64::from(spell_charges + power_charges) > spent
            })
    })
}

/// Tactical combat retreat check (`retreat check`, architecture §8, T-100b). Returns the
/// standing unit that triggers `Act::Flee` when the active side is losing below `retreat_pct` and
/// the retreat roll succeeds on the AI's own stream. Never retreats when defending own fortress.
pub fn should_retreat(
    s: &GameState,
    id: BattleId,
    profile: &MilitaryProfile,
    draw: &mut dyn FnMut(u32) -> u32,
) -> Option<UnitId> {
    if profile.retreat_chance_pct <= 0 || profile.retreat_pct <= 0 {
        return None;
    }
    let battle = s.battles.get(&id)?;
    let active = usize::from(battle.active);
    // Never abandon a defended fortress city.
    if active == 0 && battle.kind == BattleKind::City {
        if let Some(fortress_key) = s
            .ruleset()
            .conquest
            .as_ref()
            .map(|c| c.fortress_key.as_str())
            .filter(|k| !k.is_empty())
        {
            if let Some(city) = city_at(s, battle.site) {
                if s.cities
                    .get(&city)
                    .is_some_and(|c| mysteries_core::cities::is_fortress(c, fortress_key))
                {
                    return None;
                }
            }
        }
    }
    // Do not flee on turn 1 before casting if the wizard or heroes have castable combat magic.
    if battle.turn == 1 && has_turn1_combat_magic(s, battle, active) {
        return None;
    }
    let side_strength = |side: usize| -> i64 {
        battle.sides[side]
            .units
            .iter()
            .filter_map(|u| battle.combatants.get(u).map(|c| (*u, c)))
            .map(|(u, c)| combatant_strength(s, u, c))
            .fold(0i64, i64::saturating_add)
    };
    let ours = side_strength(active);
    let theirs = side_strength(1 - active);
    if ours <= 0 || theirs <= 0 {
        return None;
    }
    // Do not abandon a defended city with intact walls just because raw melee strength is
    // slightly below `retreat_pct` (walls provide major defensive advantage).
    let has_intact_walls = active == 0
        && battle.kind == BattleKind::City
        && battle.field.walls.iter().any(|&w| w != 0);
    let threshold_ours = if has_intact_walls {
        ours.saturating_mul(200)
    } else {
        ours.saturating_mul(100)
    };
    if threshold_ours >= theirs.saturating_mul(profile.retreat_pct) {
        return None;
    }
    if i64::from(draw(100)) > profile.retreat_chance_pct {
        return None;
    }
    battle.sides[active].units.iter().copied().find(|u| {
        battle
            .combatants
            .get(u)
            .is_some_and(|c| c.figures > 0 && !c.done)
    })
}
