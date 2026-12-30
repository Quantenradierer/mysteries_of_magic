//! The core AI's economy planner (T-099; architecture §8, "City production"; AI-02, AI-06).
//!
//! `CoreAi` plays one seat's economy each turn from its view alone: the tax step and the power
//! split its objective prefers, a production pick for every city of the seat that builds nothing
//! (`mysteries_rules_core::ai_build::choose_build`, weighted by the wizard's objective), and its
//! settlers, which walk to the best site in reach and found a city. Every number comes from the
//! `aiProfile` record's `build` block (`BuildProfile`); the planner holds none. Each command is
//! tried on a fork of the view first, because the host ends a seat's window at the first command it
//! refuses. Choices draw from the AI's own stream (`AiView::rng`). Military, magic and diplomacy
//! come with T-100 and T-101: until then `next_battle_action` has nothing to do and `decide` takes
//! the default.

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::string::String;
use alloc::sync::Arc;
use alloc::vec::Vec;

use mysteries_combat::Act;
use mysteries_core::conquest::CONQUEST_KIND;
use mysteries_core::diplomacy::{at_war, hidden_relation, hostility, HOSTILITY_NONE};
use mysteries_core::encounter::ENCOUNTER_KIND;
use mysteries_core::move_costs::layer_for;
use mysteries_core::node::{is_warped, node_at};
use mysteries_core::options::{OptionValue, AI_OBJECTIVE, TAX_RATE};
use mysteries_core::portal::is_cleared;
use mysteries_core::state::OWNER;
use mysteries_core::state::{Decision, BUILD};
use mysteries_core::targeting::SPELL_TARGET_KIND;
use mysteries_core::units::{tile_of, WALKING};
use mysteries_core::{Command, Event};
use mysteries_map::path::IMPASSABLE;
use mysteries_map::{FogLayer, TileRef};
use mysteries_rules_core::ai_build::{
    choose_build, estimate_city_production, is_transport_prereq, is_transport_unit, BuildProfile,
    BuildQuery, Chooser,
};
use mysteries_rules_core::ai_combat::CombatProfile;
use mysteries_rules_core::ai_magic::MagicProfile;
use mysteries_session::battle_view::BattleView;
use mysteries_session::filter::ViewPatch;
use mysteries_std::ids::{BattleId, CityId, UnitId, WizardId};
use mysteries_std::rng::Rng;
use mysteries_std::value::Value;

use crate::magic::{
    decide_offer, decide_target_in_view, next_cast, next_equip, next_proposal, next_research,
    MagicMemory,
};
use crate::military::{
    decide_encounter, decide_raze, move_command, nearest_unexplored_path,
    next_military_command_with_blocked, safe_path, should_retreat, stack_layer, AiFieldCache,
    MilitaryProfile,
};
use crate::{AiError, AiPlayer, AiSetup, AiView, Budget};

/// High-level category of a decision made by [`CoreAi`] during a turn ().
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AiTraceKind {
    Tax,
    Split,
    Build,
    Expand,
    Research,
    Cast,
    Equip,
    Military,
    Diplomacy,
}

/// One recorded AI decision for observability and tuning ().
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AiTrace {
    pub turn: u32,
    pub kind: AiTraceKind,
    pub detail: String,
}

/// The core AI: economy (T-099), military (T-100, T-100a, T-100b), and combat (T-094).
#[derive(Clone, Debug)]
pub struct CoreAi {
    profile: Arc<BuildProfile>,
    /// The weights of combat spell scoring (T-094a1); all zero casts nothing.
    combat: CombatProfile,
    /// Military planner thresholds, site clearing, raze and retreat settings (T-100..T-100b).
    military: MilitaryProfile,
    /// Research, casting and initiative data (`aiProfile.magic`, `aiProfile.initiative`; T-101).
    magic: Arc<MagicProfile>,
    /// Casts that finished or failed and the last proposals (T-101, T-101a).
    memory: MagicMemory,
    view: Option<AiView>,
    /// This AI wizard's own hostility levels toward other wizards (synced by the host/runner).
    hostility: BTreeMap<WizardId, u8>,
    /// This AI wizard's own hidden relations toward other wizards (synced by the host/runner).
    hidden: BTreeMap<WizardId, i64>,
    /// Cities this turn's plan has already picked for.
    planned: BTreeSet<CityId>,
    /// Cities this turn's plan has already tried to rush production for.
    bought: BTreeSet<CityId>,
    taxed: bool,
    split: bool,
    alchemied: bool,
    /// Gold at the start of the previous turn, used to compute net gold per turn.
    prev_gold: Option<i64>,
    /// Net gold change observed between the previous two turn starts (excluding alchemy).
    last_net_gold: Option<i64>,
    /// Gold converted via Alchemy this turn so it isn't miscounted as upkeep deficit.
    alchemy_spent_this_turn: i64,
    /// Last `UnitMove` returned by `next_command`, cleared when `observe` receives a patch.
    pending_move: Option<(Vec<UnitId>, Vec<TileRef>)>,
    /// Directed steps `(from, to)` that were refused by the host, mapped to expiry turn.
    blocked_steps: BTreeMap<(TileRef, TileRef), u32>,
    /// Refusal count per `(unit, tile, moves_left)` mapped to `(expiry_turn, count)`.
    refused_units: BTreeMap<(UnitId, TileRef, u16), (u32, u8)>,
    /// Units (settlers and military stacks) already sent on this turn.
    handled: BTreeSet<UnitId>,
    /// Squares where a founding attempt did not found a city: never tried again.
    bad_sites: BTreeSet<TileRef>,
    /// Committed settle target per settler unit so settlers don't oscillate across turns.
    settler_targets: BTreeMap<UnitId, TileRef>,
    /// Tiles already visited by each settler for its current search, preventing cycles.
    settler_visited: BTreeMap<UnitId, BTreeSet<TileRef>>,
    /// Founding attempts made last turn, checked at the next turn's start.
    tried: Vec<(UnitId, TileRef)>,
    /// Last `(battle, turn)` where a tactical retreat roll was made, so it runs once per combat turn.
    last_retreat_turn: Option<(BattleId, u16)>,
    /// Shared per-turn, per-plane Dijkstra fields for the defence and settler planners (T-833a).
    ///
    /// Rebuilt at the start of every turn (see `begin_turn`) so a stale field can never leak into
    /// a decision, and keyed by movement class and plane so each pass runs exactly once per turn.
    fields: BTreeMap<(&'static str, u8), AiFieldCache>,
    /// Bounded decision log for AI observability ().
    traces: Vec<AiTrace>,
    /// True when the host refreshes the view via `resync` rather than `observe` (so `begin_turn`
    /// must advance `view.turn`).
    resynced: bool,
}

impl CoreAi {
    pub fn new(profile: BuildProfile) -> Self {
        Self {
            profile: Arc::new(profile),
            combat: CombatProfile::default(),
            military: MilitaryProfile::default(),
            magic: Arc::new(MagicProfile::default()),
            memory: MagicMemory::default(),
            view: None,
            hostility: BTreeMap::new(),
            hidden: BTreeMap::new(),
            planned: BTreeSet::new(),
            bought: BTreeSet::new(),
            taxed: false,
            split: false,
            alchemied: false,
            prev_gold: None,
            last_net_gold: None,
            alchemy_spent_this_turn: 0,
            pending_move: None,
            blocked_steps: BTreeMap::new(),
            refused_units: BTreeMap::new(),
            handled: BTreeSet::new(),
            bad_sites: BTreeSet::new(),
            settler_targets: BTreeMap::new(),
            settler_visited: BTreeMap::new(),
            tried: Vec::new(),
            last_retreat_turn: None,
            fields: BTreeMap::new(),
            traces: Vec::new(),
            resynced: false,
        }
    }

    /// Recent decisions recorded by this AI ().
    pub fn traces(&self) -> &[AiTrace] {
        &self.traces
    }

    /// Clears recorded decision traces.
    pub fn clear_traces(&mut self) {
        self.traces.clear();
    }

    fn record_trace(&mut self, turn: u32, kind: AiTraceKind, detail: String) {
        const MAX_TRACES: usize = 512;
        if self.traces.len() >= MAX_TRACES {
            let drop_n = self.traces.len() - MAX_TRACES + 1;
            self.traces.drain(..drop_n);
        }
        self.traces.push(AiTrace { turn, kind, detail });
    }

    /// Gives the AI its combat spell weights (`aiProfile.combat`, T-094a1).
    pub fn with_combat(mut self, combat: CombatProfile) -> Self {
        self.combat = combat;
        self
    }

    /// Gives the AI its military planner thresholds, raze table and retreat settings (T-100..T-100b).
    pub fn with_military(mut self, military: MilitaryProfile) -> Self {
        self.military = military;
        self
    }

    /// Gives the AI its research and casting priority lists, hire rules and proposal rules
    /// (`aiProfile.magic` and `aiProfile.initiative`, T-101, T-101a).
    pub fn with_magic(mut self, magic: MagicProfile) -> Self {
        self.magic = Arc::new(magic);
        self
    }

    pub fn view(&self) -> Option<&AiView> {
        self.view.as_ref()
    }

    fn me(view: &AiView) -> Option<WizardId> {
        view.state()
            .wizards
            .iter()
            .find(|(_, w)| w.seat == view.seat())
            .map(|(id, _)| *id)
    }
}

fn objective(view: &AiView, wizard: WizardId) -> Option<usize> {
    match view
        .state()
        .wizards
        .get(&wizard)?
        .options
        .get(AI_OBJECTIVE)?
    {
        OptionValue::Int(i) => usize::try_from(*i).ok(),
        _ => None,
    }
}

fn has_coastal_city(s: &mysteries_core::GameState, wizard: WizardId, plane: u8) -> bool {
    s.cities.iter().any(|(cid, _)| {
        mysteries_core::cities::owner_of(s, cid.0) == Some(wizard)
            && mysteries_core::cities::city_tile(s, cid.0)
                .is_some_and(|t| t.plane == plane && is_coastal_tile(s, t))
    })
}

/// The land squares and fertile squares (`cost <= 3`) in the 21-square catchment of `tile`
/// the seat has explored (the corners of the 5 x 5 square are left out).
fn catchment_quality(
    view: &AiView,
    layer: &mysteries_map::path::CostLayer,
    tile: TileRef,
) -> Option<(i64, i64, i64)> {
    let s = view.state();
    s.map.plane(tile.plane)?;
    let seat = u8::try_from(view.seat().0).ok()?;
    let food_table = &s.ruleset().terrain_food_tenths;
    let mut land = 0;
    let mut fertile = 0;
    let mut food_tenths = 0;
    for dy in -2i32..=2 {
        for dx in -2i32..=2 {
            if dx.abs() == 2 && dy.abs() == 2 {
                continue;
            }
            let Some(at) = s.map.step(tile, dx, dy) else {
                continue;
            };
            let Ok(index) = s.map.index(at) else {
                continue;
            };
            let cost = layer.cost_at(index);
            if s.map.fog(FogLayer::Explored, seat, index) == Some(1) && cost != IMPASSABLE {
                land += 1;
                let food = s
                    .map
                    .get(mysteries_map::LayerKey::Terrain, index)
                    .and_then(|code| u8::try_from(code).ok())
                    .and_then(|code| food_table.get(&code))
                    .copied()
                    .unwrap_or(0);
                food_tenths += food;
                if food_table.is_empty() {
                    if cost <= 3 {
                        fertile += 1;
                    }
                } else if food >= 10 {
                    fertile += 1;
                }
            }
        }
    }
    Some((land, fertile, food_tenths))
}

impl CoreAi {
    /// Refreshes the seat's view from a fresh snapshot without resetting the AI's memory,
    /// hostility, hidden relations or per-turn plan state (T-807). The AI's own rng stream
    /// carries over, so its choices stay continuous across turns instead of restarting every
    /// turn the way a second `init` would.
    pub fn resync(&mut self, setup: &AiSetup) -> Result<(), AiError> {
        let mut view = AiView::from_setup(setup)?;
        if let Some(old) = self.view.as_mut() {
            *view.rng() = old.rng().clone();
            view.set_turn(old.turn());
        }
        self.view = Some(view);
        self.resynced = true;
        Ok(())
    }

    /// The best square for a city within the settler's reach, or `None` when the profile has no
    /// settle rules or no square qualifies.
    fn best_site(&mut self, view: &AiView, wizard: WizardId, unit: UnitId) -> Option<TileRef> {
        let from = tile_of(view.state().units.get(&unit)?);
        let committed = self.settler_targets.get(&unit).copied();
        let chosen = self.find_best_settle_site(view, wizard, from, committed, true);
        if let Some(tile) = chosen {
            if committed != Some(tile) {
                self.settler_visited.remove(&unit);
            }
            self.settler_targets.insert(unit, tile);
        } else {
            self.settler_targets.remove(&unit);
        }
        chosen
    }

    fn has_valid_settle_site_from(
        &mut self,
        view: &AiView,
        wizard: WizardId,
        from: TileRef,
    ) -> bool {
        self.find_best_settle_site(view, wizard, from, None, false)
            .is_some()
    }

    /// Whether a city on `wizard`'s plane should be allowed to build a settler: true when there is
    /// a coastal city or transport on that plane, or a valid settle site reachable from the city.
    fn can_settle_or_embark(
        &mut self,
        view: &AiView,
        wizard: WizardId,
        city: CityId,
        pop: i64,
    ) -> bool {
        if pop <= 2 {
            return true;
        }
        let s = view.state();
        let Some(from) = mysteries_core::cities::city_tile(s, city.0) else {
            return false;
        };
        if has_coastal_city(s, wizard, from.plane) {
            return true;
        }
        let type_key = s.ruleset().unit_type_key.as_str();
        let has_transport = s.units.iter().any(|(_, u)| {
            u.owner == Some(wizard)
                && tile_of(u).plane == from.plane
                && matches!(
                    u.c.get(type_key),
                    Some(Value::Text(r)) if is_transport_unit(s.ruleset(), r)
                )
        });
        if has_transport {
            return true;
        }
        self.has_valid_settle_site_from(view, wizard, from)
    }

    fn find_best_settle_site(
        &mut self,
        view: &AiView,
        wizard: WizardId,
        from: TileRef,
        committed: Option<TileRef>,
        allow_clear_bad_sites: bool,
    ) -> Option<TileRef> {
        let rules = self.profile.settle?;
        let s = view.state();
        let plane = s.map.plane(from.plane)?;
        let layer = layer_for(s, &s.ruleset().move_costs, WALKING);
        let poor = objective(view, wizard)
            .and_then(|o| self.profile.poor_sites.get(o))
            .copied()
            .unwrap_or(false);
        let need = if poor {
            rules.poor_min_land
        } else {
            rules.min_land
        };
        let reach = i32::try_from(rules.radius).unwrap_or(0);

        // T-833a: score every candidate square with the shared per-plane Dijkstra field instead of
        // a per-square `find_path`. The field is built once per (movement class, plane) per turn
        // from *all* the squares this settler could found on, so N candidate squares cost one pass
        // rather than N searches.
        let w_half = i32::from(plane.width) / 2;
        let h_span = i32::from(plane.height) - 1;
        let plane_tiles = plane.tiles() as usize;
        let plane_offset = s
            .map
            .index(TileRef {
                plane: from.plane,
                x: 0,
                y: 0,
            })
            .unwrap_or(0);
        let mut foreign_here_mask = alloc::vec![false; plane_tiles];
        for (_, u) in s.units.iter() {
            if u.owner != Some(wizard) {
                let ut = tile_of(u);
                if ut.plane == from.plane {
                    if let Ok(idx) = s.map.index(ut) {
                        foreign_here_mask[(idx - plane_offset) as usize] = true;
                    }
                }
            }
        }
        let mut quality_cache: Vec<Option<Option<(i64, i64)>>> = alloc::vec![None; plane_tiles];
        let mut blocked_cache: Vec<Option<bool>> = alloc::vec![None; plane_tiles];
        let safe_layer = crate::military::safe_layer(s, &layer, wizard, from, None);
        let has_food_table = !s.ruleset().terrain_food_tenths.is_empty();
        let ideal_food = if has_food_table { 40 } else { 0 };
        let min_food = if has_food_table { 20 } else { 0 };
        let mut collect_candidates = |search_reach: i32,
                                      min_land: i64,
                                      min_food_tenths: i64,
                                      ignore_bad: bool|
         -> Vec<TileRef> {
            let rx = search_reach.min(w_half);
            let ry = search_reach.min(h_span);
            let mut seen = alloc::vec![false; plane_tiles];
            let mut found = Vec::new();
            for dy in -ry..=ry {
                for dx in -rx..=rx {
                    let Some(at) = s.map.step(from, dx, dy) else {
                        continue;
                    };
                    let Ok(index) = s.map.index(at) else {
                        continue;
                    };
                    let local = (index - plane_offset) as usize;
                    if seen[local] {
                        continue;
                    }
                    seen[local] = true;
                    if !ignore_bad && self.bad_sites.contains(&at) {
                        continue;
                    }
                    let is_blocked = *blocked_cache[local].get_or_insert_with(|| {
                        layer.cost_at(index) == IMPASSABLE
                            || foreign_here_mask[local]
                            || mysteries_core::cities::founding_blocker(s, at).is_some()
                    });
                    if is_blocked {
                        continue;
                    }
                    let qual = *quality_cache[local].get_or_insert_with(|| {
                        catchment_quality(view, &layer, at).map(|(l, _, f)| (l, f))
                    });
                    let Some((land, food_tenths)) = qual else {
                        continue;
                    };
                    if land < min_land || food_tenths < min_food_tenths {
                        continue;
                    }
                    found.push(at);
                }
            }
            found
        };

        let plane_reach = i32::from(plane.width.max(plane.height));
        let mut candidates = collect_candidates(reach, need, ideal_food, false);
        if candidates.is_empty() && plane_reach > reach {
            candidates = collect_candidates(plane_reach, need, ideal_food, false);
        }
        if candidates.is_empty() && ideal_food > min_food {
            candidates = collect_candidates(plane_reach.max(reach), need, min_food, false);
        }
        if candidates.is_empty() && rules.poor_min_land < need {
            candidates =
                collect_candidates(plane_reach.max(reach), rules.poor_min_land, min_food, false);
        }
        if candidates.is_empty() && allow_clear_bad_sites && !self.bad_sites.is_empty() {
            candidates = collect_candidates(
                plane_reach.max(reach),
                rules.poor_min_land.min(need),
                min_food,
                true,
            );
            self.bad_sites.clear();
        }
        if candidates.is_empty() {
            return None;
        }
        candidates.sort_unstable();
        candidates.dedup();
        // T-833a: one shared per-plane field seeded at the settler's own tile gives the exact
        // walking distance to every candidate square in O(1) (a multi-source field would report 0
        // for each candidate, since they are the sources).
        let field = self.settle_field(view, from.plane, &safe_layer, &[from])?;

        let has_coastal_city = has_coastal_city(s, wizard, from.plane);

        let mut best: Option<(i64, TileRef)> = None;
        let mut committed_score: Option<(i64, TileRef)> = None;
        for at in &candidates {
            let Some(cost) = field.cost_from(s, *at) else {
                continue;
            };
            let Some((land, fertile, food_tenths)) = catchment_quality(view, &layer, *at) else {
                continue;
            };
            // O(1) exact walking distance from the settler to the square (T-833a).
            let dist = i64::from(cost);
            let coastal_bonus = if !has_coastal_city && is_coastal_tile(s, *at) {
                40
            } else {
                0
            };
            let score = land * 4 + (food_tenths / 5) * 3 + fertile * 4 + coastal_bonus - dist;
            if committed == Some(*at) {
                committed_score = Some((score, *at));
            }
            if best.is_none_or(|(b, _)| score > b) {
                best = Some((score, *at));
            }
        }
        match (committed_score, best) {
            (Some((c_score, c_tile)), Some((b_score, b_tile))) if b_score <= c_score + 25 => {
                let _ = b_tile;
                Some(c_tile)
            }
            (_, Some((_, b_tile))) => Some(b_tile),
            (Some((_, c_tile)), None) => Some(c_tile),
            (None, None) => None,
        }
    }

    /// The shared per-plane walking field over `targets`, built at most once per turn (T-833a).
    fn settle_field(
        &mut self,
        view: &AiView,
        plane: u8,
        layer: &mysteries_map::path::CostLayer,
        targets: &[TileRef],
    ) -> Option<AiFieldCache> {
        let s = view.state();
        let key = (WALKING, plane);
        if let Some(c) = self.fields.get(&key) {
            if c.targets() == targets {
                return Some(c.clone());
            }
        }
        let built = crate::military::build_field(s, WALKING, layer, plane, targets)?;
        self.fields.insert(key, built.clone());
        Some(built)
    }

    /// The settler step: found a city where the settler stands if it is the chosen site, else
    /// walk toward the chosen site.
    fn settle(
        &mut self,
        view: &mut AiView,
        wizard: WizardId,
        budget: &mut Budget,
    ) -> Option<Command> {
        let mut settlers: Vec<UnitId> = Vec::new();
        {
            let s = view.state();
            for (id, u) in s.units.iter() {
                if u.owner != Some(wizard)
                    || self.handled.contains(id)
                    || mysteries_core::transport::transported_by(u).is_some()
                {
                    continue;
                }
                let record = match u.c.get(s.ruleset().unit_type_key.as_str()) {
                    Some(Value::Text(r)) => r.as_str(),
                    _ => continue,
                };
                if s.ruleset()
                    .builds
                    .get(record)
                    .is_some_and(|b| b.founds_city)
                    && !mysteries_core::cities::is_undead(s, *id)
                {
                    settlers.push(*id);
                }
            }
        }
        for unit in settlers {
            if !budget.spend(1) {
                return None;
            }
            self.handled.insert(unit);
            let here = tile_of(view.state().units.get(&unit)?);
            let Some(site) = self.best_site(view, wizard, unit) else {
                let s = view.state();
                if s.units.get(&unit).is_some_and(|u| u.moves_left > 0) {
                    if let Ok(seat) = u8::try_from(view.seat().0) {
                        let layer = layer_for(s, &s.ruleset().move_costs, WALKING);
                        if let Some(path) = crate::military::nearest_unexplored_walkable_path(
                            s, &layer, wizard, seat, here,
                        ) {
                            if let Some(cmd) = move_command(view, &[unit], path) {
                                let dest = match &cmd {
                                    Command::UnitMove { path, .. } => path.last().copied(),
                                    _ => None,
                                };
                                let visited = self.settler_visited.entry(unit).or_default();
                                if let Some(d) = dest {
                                    if !visited.contains(&d) {
                                        visited.insert(here);
                                        return Some(cmd);
                                    }
                                }
                            }
                        }
                        if let Some(cmd) =
                            crate::military::board_ship_command(view, wizard, unit, &layer)
                        {
                            return Some(cmd);
                        }
                    }
                }
                continue;
            };
            if site == here {
                let cmd = Command::UnitFoundCity { unit: unit.0 };
                if view.check(&cmd).is_ok() {
                    self.tried.push((unit, here));
                    self.settler_targets.remove(&unit);
                    return Some(cmd);
                }
                self.bad_sites.insert(here);
                self.settler_targets.remove(&unit);
                continue;
            }
            let s = view.state();
            if s.units.get(&unit).is_none_or(|u| u.moves_left == 0) {
                continue;
            }
            let layer = layer_for(s, &s.ruleset().move_costs, WALKING);
            // T-833a: walk the O(1) gradient of the shared per-plane field toward the chosen site
            // instead of running a fresh `find_path` per settler. The field is seeded at the site,
            // so its gradient leads back to the settler; the exact safe search stays as fallback.
            let safe_layer = crate::military::safe_layer(s, &layer, wizard, here, Some(site));
            let stepped = self
                .settle_field(view, here.plane, &safe_layer, &[site])
                .and_then(|f| f.path(s, here, site));
            let mut path = match stepped {
                Some(steps) => {
                    let mut full = alloc::vec![here];
                    full.extend(steps);
                    full
                }
                None => Vec::new(),
            };
            let has_foreign = path.iter().skip(1).any(|tile| {
                s.units
                    .iter()
                    .any(|(_, u)| u.owner != Some(wizard) && tile_of(u) == *tile)
                    || s.cities.iter().any(|(cid, _)| {
                        mysteries_core::cities::owner_of(s, cid.0) != Some(wizard)
                            && mysteries_core::cities::city_tile(s, cid.0) == Some(*tile)
                    })
            });
            let refused = path.len() < 2
                || has_foreign
                || view
                    .check(&Command::UnitMove {
                        units: alloc::vec![unit.0],
                        path: path.clone(),
                    })
                    .is_err();
            if refused {
                match safe_path(s, &layer, wizard, here, site) {
                    Some(exact) => path = exact,
                    None => {
                        self.bad_sites.insert(site);
                        self.settler_targets.remove(&unit);
                        continue;
                    }
                }
            }
            if let Some(cmd) = move_command(view, &[unit], path) {
                let dest = match &cmd {
                    Command::UnitMove { path, .. } => path.last().copied(),
                    _ => None,
                };
                if let Some(d) = dest {
                    let visited = self.settler_visited.entry(unit).or_default();
                    if visited.contains(&d) && d != site {
                        self.bad_sites.insert(site);
                        self.settler_targets.remove(&unit);
                        self.settler_visited.remove(&unit);
                        continue;
                    }
                    visited.insert(here);
                }
                return Some(cmd);
            }
            self.bad_sites.insert(site);
            self.settler_targets.remove(&unit);
            if let Ok(seat) = u8::try_from(view.seat().0) {
                if let Some(path) =
                    crate::military::nearest_unexplored_walkable_path(s, &layer, wizard, seat, here)
                {
                    if let Some(cmd) = move_command(view, &[unit], path) {
                        return Some(cmd);
                    }
                }
            }
        }
        None
    }

    /// Moves spirit/melder units toward cleared, unwarped nodes and melds them when on site.
    fn meld(
        &mut self,
        view: &mut AiView,
        wizard: WizardId,
        budget: &mut Budget,
        hostile_of: impl Fn(&AiView, WizardId) -> u8,
    ) -> Option<Command> {
        let melders: Vec<UnitId> = {
            let s = view.state();
            s.units
                .iter()
                .filter(|(id, u)| {
                    if u.owner != Some(wizard) || self.handled.contains(id) {
                        return false;
                    }
                    matches!(
                        u.c.get(s.ruleset().unit_type_key.as_str()),
                        Some(Value::Text(r)) if s.ruleset().nodes.melders.contains(r.as_str())
                    )
                })
                .map(|(id, _)| *id)
                .collect()
        };
        for unit in melders {
            if !budget.spend(1) {
                return None;
            }
            self.handled.insert(unit);
            let here = tile_of(view.state().units.get(&unit)?);
            let meld_cmd = Command::Meld { unit: unit.0 };
            if view.check(&meld_cmd).is_ok() {
                let allow = node_at(view.state(), here)
                    .and_then(|sid| view.state().sites.get(&sid))
                    .and_then(|site| match site.c.get(OWNER) {
                        Some(Value::Int(n)) => u32::try_from(*n).ok().map(WizardId),
                        _ => None,
                    })
                    .is_none_or(|other| {
                        at_war(view.state(), wizard, other)
                            || hostile_of(view, other) > HOSTILITY_NONE
                    });
                if allow {
                    return Some(meld_cmd);
                }
            }
            let s = view.state();
            if s.units.get(&unit).is_none_or(|u| u.moves_left == 0) {
                continue;
            }
            let seat = u8::try_from(view.seat().0).ok()?;
            let (_, layer) = stack_layer(s, &[unit]);
            let mut nodes: Vec<(u16, TileRef)> = s
                .sites
                .iter()
                .filter_map(|(sid, site)| {
                    if site.plane != here.plane || !is_cleared(site) || is_warped(s, *sid, site) {
                        return None;
                    }
                    let tile = TileRef {
                        plane: site.plane,
                        x: site.x,
                        y: site.y,
                    };
                    node_at(s, tile)?;
                    let owner = match site.c.get(OWNER) {
                        Some(Value::Int(n)) => u32::try_from(*n).ok().map(WizardId),
                        _ => None,
                    };
                    if owner == Some(wizard) {
                        return None;
                    }
                    if let Some(other) = owner {
                        if !at_war(s, wizard, other) && hostile_of(view, other) == HOSTILITY_NONE {
                            return None;
                        }
                    }
                    let plane = s.map.planes.get(usize::from(here.plane));
                    let dx = plane.map_or_else(
                        || i64::from(here.x.abs_diff(tile.x)),
                        |p| mysteries_core::cities::axis_gap(here.x, tile.x, p.width, p.wrap_x),
                    );
                    let dy = plane.map_or_else(
                        || i64::from(here.y.abs_diff(tile.y)),
                        |p| mysteries_core::cities::axis_gap(here.y, tile.y, p.height, p.wrap_y),
                    );
                    let dist = u16::try_from(dx.max(dy)).unwrap_or(u16::MAX);
                    Some((dist, tile))
                })
                .collect();
            nodes.sort_unstable();
            for (_, tile) in nodes {
                if let Some(path) = safe_path(s, &layer, wizard, here, tile) {
                    if let Some(cmd) = move_command(view, &[unit], path) {
                        return Some(cmd);
                    }
                }
            }
            if let Some(path) = nearest_unexplored_path(s, &layer, wizard, seat, here) {
                if let Some(cmd) = move_command(view, &[unit], path) {
                    return Some(cmd);
                }
            }
        }
        None
    }
}

impl AiPlayer for CoreAi {
    fn id(&self) -> &'static str {
        "core"
    }

    fn init(&mut self, setup: &AiSetup) -> Result<(), AiError> {
        self.view = Some(AiView::from_setup(setup)?);
        self.resynced = false;
        Ok(())
    }

    fn observe(&mut self, events: &[Event], patch: &ViewPatch) -> Result<(), AiError> {
        self.pending_move = None;
        self.resynced = false;
        match self.view.as_mut() {
            Some(view) => {
                view.observe(events, patch)?;
                let me = Self::me(view);
                self.memory.note(me, events);
                Ok(())
            }
            None => Err(AiError::NoPlane),
        }
    }

    fn begin_turn(&mut self, turn_seed: u128) {
        self.fields.clear();
        if let Some(view) = self.view.as_mut() {
            view.rng = Rng::from_seed(turn_seed);
            let turn = if self.resynced {
                let next = view.turn().saturating_add(1);
                view.set_turn(next);
                next
            } else {
                view.turn()
            };
            if let Some((units, path)) = self.pending_move.take() {
                if path.len() >= 2 {
                    self.blocked_steps
                        .insert((path[0], path[1]), turn.saturating_add(6));
                }
                for unit in units {
                    if let Some(row) = view.state().units.get(&unit) {
                        let key = (unit, tile_of(row), row.moves_left);
                        let count = self
                            .refused_units
                            .get(&key)
                            .map_or(0, |(_, c)| *c)
                            .saturating_add(1);
                        self.refused_units
                            .insert(key, (turn.saturating_add(4), count));
                    }
                }
            }
            self.blocked_steps.retain(|_, exp| *exp > turn);
            self.refused_units.retain(|_, (exp, _)| *exp > turn);
            // A settler that was told to found a city and still stands at that square did not
            // found one (e.g. a fog-hidden rival city was within `city_spacing`). Mark the square
            // and its immediate neighbours bad so the settler does not step one tile over and retry
            // into the same hidden city radius.
            for (unit, tile) in ::core::mem::take(&mut self.tried) {
                if view
                    .state()
                    .units
                    .get(&unit)
                    .is_some_and(|u| tile_of(u) == tile)
                {
                    self.settler_targets.remove(&unit);
                    self.bad_sites.insert(tile);
                    if view.state().map.plane(tile.plane).is_some() {
                        for dy in -1..=1 {
                            for dx in -1..=1 {
                                if let Some(adj) = view.state().map.step(tile, dx, dy) {
                                    self.bad_sites.insert(adj);
                                }
                            }
                        }
                    }
                }
            }
            if let Some(wizard) = Self::me(view) {
                if let Some(gold_now) = view.state().wizards.get(&wizard).map(|w| w.gold) {
                    if let Some(pg) = self.prev_gold {
                        self.last_net_gold = Some(
                            gold_now
                                .saturating_add(self.alchemy_spent_this_turn)
                                .saturating_sub(pg),
                        );
                    }
                    self.prev_gold = Some(gold_now);
                }
            }
        }
        self.planned.clear();
        self.bought.clear();
        self.handled.clear();
        self.taxed = false;
        self.split = false;
        self.alchemied = false;
        self.alchemy_spent_this_turn = 0;
    }

    fn next_command(&mut self, budget: &mut Budget) -> Option<Command> {
        let mut view = self.view.take()?;
        let cmd = self.plan(&mut view, budget);
        if let Some(Command::UnitMove { units, path }) = &cmd {
            self.pending_move = Some((units.iter().copied().map(UnitId).collect(), path.clone()));
        }
        self.view = Some(view);
        cmd
    }

    fn decide(&mut self, d: &Decision, budget: &mut Budget) -> String {
        if !budget.spend(1) {
            return d.default.clone();
        }
        let Some(mut view) = self.view.take() else {
            return d.default.clone();
        };
        let answer = if d.kind == ENCOUNTER_KIND {
            decide_encounter(view.state(), d, &self.military)
        } else if d.kind == CONQUEST_KIND {
            let hidden_map = self.hidden.clone();
            let mut rng = view.rng.clone();
            let out = decide_raze(
                view.state(),
                d,
                |me, other| {
                    hidden_map
                        .get(&other)
                        .copied()
                        .unwrap_or_else(|| hidden_relation(view.state(), me, other))
                },
                &self.military,
                &mut |sides| rng.die(sides),
            );
            view.rng = rng;
            out
        } else if d.kind == SPELL_TARGET_KIND {
            let map = self.hostility.clone();
            Self::me(&view).map_or_else(String::new, |me| {
                decide_target_in_view(&view, me, d, &self.magic, &mut self.memory, &|other| {
                    map.get(&other)
                        .copied()
                        .unwrap_or_else(|| hostility(view.state(), me, other))
                })
            })
        } else if let Some(me) = Self::me(&view).filter(|_| self.magic.hero_gold_pct > 0) {
            decide_offer(view.state(), me, d, &self.magic)
        } else {
            d.default.clone()
        };
        self.view = Some(view);
        answer
    }

    fn next_battle_action(&mut self, v: &BattleView, budget: &mut Budget) -> Option<Command> {
        // One unit of work per call; a spent budget has the AI end the host's wait with nothing.
        if !budget.spend(1) {
            return None;
        }
        let mut view = self.view.take()?;
        let id = BattleId(v.battle);
        let cmd = {
            let turn = view.state().battles.get(&id).map(|b| b.turn);
            let mut flee_cmd = None;
            if let Some(turn) = turn {
                if self.last_retreat_turn != Some((id, turn)) {
                    self.last_retreat_turn = Some((id, turn));
                    let mut rng = view.rng.clone();
                    let flee = should_retreat(view.state(), id, &self.military, &mut |sides| {
                        rng.die(sides)
                    });
                    view.rng = rng;
                    if let Some(unit) = flee {
                        let candidate = Command::BattleAct {
                            battle: id.0,
                            act: Act::Flee { unit: unit.0 },
                        };
                        if view.state().check_command(view.seat(), &candidate).is_ok() {
                            flee_cmd = Some(candidate);
                        }
                    }
                }
            }
            flee_cmd.or_else(|| {
                crate::battle::next_command(view.state(), view.seat(), id, &self.combat)
            })
        };
        self.view = Some(view);
        cmd
    }

    fn sync_attitudes(
        &mut self,
        hostility: &BTreeMap<WizardId, u8>,
        hidden: &BTreeMap<WizardId, i64>,
    ) {
        self.hostility = hostility.clone();
        self.hidden = hidden.clone();
    }
}

impl CoreAi {
    fn plan(&mut self, view: &mut AiView, budget: &mut Budget) -> Option<Command> {
        if mysteries_core::outcome::is_ended(view.state()) {
            return None;
        }
        let wizard = Self::me(view)?;
        let turn = view.turn();
        for ((unit, tile, moves), (_, count)) in &self.refused_units {
            if *count >= 2
                && view
                    .state()
                    .units
                    .get(unit)
                    .is_some_and(|u| tile_of(u) == *tile && u.moves_left == *moves)
            {
                self.handled.insert(*unit);
            }
        }
        if !self.taxed {
            self.taxed = true;
            if let Some(cmd) = self.tax(view, wizard) {
                self.record_trace(turn, AiTraceKind::Tax, alloc::format!("{cmd:?}"));
                return Some(cmd);
            }
        }
        if !self.split {
            if let Some(cmd) = self.split_step(view, wizard) {
                self.record_trace(turn, AiTraceKind::Split, alloc::format!("{cmd:?}"));
                return Some(cmd);
            }
            self.split = true;
        }
        if !self.alchemied {
            self.alchemied = true;
            if let Some(cmd) = self.mana_alchemy(view, wizard) {
                if let Command::AlchemyConvert { amount, .. } = &cmd {
                    self.alchemy_spent_this_turn =
                        self.alchemy_spent_this_turn.saturating_add(*amount);
                }
                self.record_trace(turn, AiTraceKind::Cast, alloc::format!("{cmd:?}"));
                return Some(cmd);
            }
        }
        let cities: Vec<CityId> = view
            .state()
            .cities
            .iter()
            .map(|(id, _)| *id)
            .filter(|id| mysteries_core::cities::owner_of(view.state(), id.0) == Some(wizard))
            .filter(|id| !self.planned.contains(id))
            .collect();
        for city in cities {
            self.planned.insert(city);
            // A city on Trade Goods or Housing looks for something better with a chance of 1 in 6 a
            // turn (standard `core rule`); any other build runs to completion.
            let current = match view.state().cities.get(&city).and_then(|c| c.c.get(BUILD)) {
                Some(Value::Text(item)) => Some(item.clone()),
                _ => None,
            };
            let pop = match view.state().cities.get(&city).and_then(|c| {
                c.c.get(view.state().ruleset().city_keys.population.as_str())
            }) {
                Some(Value::Int(n)) => *n,
                _ => 0,
            };
            if let Some(item) = &current {
                let is_trade = self.profile.trade_goods.as_ref() == Some(item);
                let is_housing = self.profile.housing.as_ref() == Some(item);
                if (!is_trade && !is_housing) || (is_housing && pop > 1 && view.rng().die(6) != 1) {
                    continue;
                }
            }
            if !budget.spend(1) {
                return None;
            }
            let allow_settler = self.can_settle_or_embark(view, wizard, city, pop);
            let q = BuildQuery {
                profile: &self.profile,
                objective: objective(view, wizard),
                turn: view.turn(),
                chooser: Chooser::Computer,
                allow_settler,
            };
            let mut rng = view.rng.clone();
            let pick = choose_build(view.state(), city, &q, &mut |sides| rng.die(sides));
            view.rng = rng;
            let Some(item) = pick else {
                continue;
            };
            if current.as_deref() == Some(item.as_str()) {
                continue;
            }
            let cmd = Command::CitySetBuild { city: city.0, item };
            if view.check(&cmd).is_ok() {
                self.record_trace(turn, AiTraceKind::Build, alloc::format!("{cmd:?}"));
                return Some(cmd);
            }
        }
        if let Some(cmd) = self.rush_production(view, wizard) {
            self.record_trace(turn, AiTraceKind::Build, alloc::format!("{cmd:?}"));
            return Some(cmd);
        }
        if let Some(cmd) = self.settle(view, wizard, budget) {
            self.record_trace(turn, AiTraceKind::Expand, alloc::format!("{cmd:?}"));
            return Some(cmd);
        }
        let hostility_map = self.hostility.clone();
        let hostile = |view: &AiView, other: WizardId| {
            hostility_map
                .get(&other)
                .copied()
                .unwrap_or_else(|| hostility(view.state(), wizard, other))
        };
        if let Some(cmd) = self.meld(view, wizard, budget, hostile) {
            self.record_trace(turn, AiTraceKind::Expand, alloc::format!("{cmd:?}"));
            return Some(cmd);
        }
        if let Some(cmd) = next_research(view, wizard, &self.magic, budget) {
            self.record_trace(turn, AiTraceKind::Research, alloc::format!("{cmd:?}"));
            return Some(cmd);
        }
        if let Some(cmd) = next_cast(
            view,
            wizard,
            &self.magic,
            &mut self.memory,
            &|other| hostile(view, other),
            budget,
        ) {
            self.record_trace(turn, AiTraceKind::Cast, alloc::format!("{cmd:?}"));
            return Some(cmd);
        }
        if let Some(cmd) = next_equip(view, wizard) {
            self.record_trace(turn, AiTraceKind::Equip, alloc::format!("{cmd:?}"));
            return Some(cmd);
        }
        let blocked_set: BTreeSet<(TileRef, TileRef)> =
            self.blocked_steps.keys().copied().collect();
        if let Some(cmd) = next_military_command_with_blocked(
            view,
            wizard,
            &self.military,
            &mut self.handled,
            budget,
            &blocked_set,
            |other| hostile(view, other),
        ) {
            self.record_trace(turn, AiTraceKind::Military, alloc::format!("{cmd:?}"));
            return Some(cmd);
        }
        if let Some(cmd) = self.adjust_farmers(view, wizard) {
            self.record_trace(turn, AiTraceKind::Build, alloc::format!("{cmd:?}"));
            return Some(cmd);
        }
        if let Some(cmd) = next_proposal(view, wizard, &self.magic, &mut self.memory, &|other| {
            hostile(view, other)
        }) {
            self.record_trace(turn, AiTraceKind::Diplomacy, alloc::format!("{cmd:?}"));
            return Some(cmd);
        }
        None
    }

    /// Raises farmers in any owned city whose current farmer count is below the minimum needed
    /// to avoid negative food (clamped to `farmers_maximum` so rebels are respected).
    fn adjust_farmers(&self, view: &AiView, wizard: WizardId) -> Option<Command> {
        let s = view.state();
        let keys = &s.ruleset().city_keys;
        let rules = s.city_rules();
        for (city, row) in s.cities.iter() {
            if mysteries_core::cities::owner_of(s, city.0) != Some(wizard) {
                continue;
            }
            let pop = match row.c.get(keys.population.as_str()) {
                Some(Value::Int(n)) => u32::try_from((*n).max(0)).unwrap_or(0),
                _ => continue,
            };
            let cur_farmers = match row.c.get(keys.farmers.as_str()) {
                Some(Value::Int(n)) => u32::try_from((*n).max(0)).unwrap_or(0),
                _ => continue,
            };
            let min_from_rules = rules.farmers_minimum(s, *city);
            let min_farmers = if min_from_rules > 0 {
                min_from_rules
            } else {
                let normal_units = mysteries_rules_core::city::CityFacts::read(
                    s,
                    *city,
                    &mysteries_rules_core::catchment::Reading::default(),
                )
                .map_or(0, |f| f.normal_units);
                let eaten = pop.saturating_add(normal_units);
                eaten.saturating_add(1) / 2
            };
            let max_farmers = rules.farmers_maximum(s, *city).min(pop);
            let famine = mysteries_core::enchant::sum_on(
                s,
                mysteries_core::state::TargetRef::City(*city),
                "city:farmerFoodMulPct",
            ) > 0;
            let desired = if famine {
                min_farmers.saturating_mul(2)
            } else {
                min_farmers
            };
            let target = desired.min(max_farmers);
            if cur_farmers >= target {
                continue;
            }
            let cmd = Command::CitySetFarmers {
                city: city.0,
                farmers: target,
            };
            if view.check(&cmd).is_ok() {
                return Some(cmd);
            }
        }
        None
    }

    /// Converts surplus gold to mana via Alchemy when banished with an active Rite of Recall or
    /// when mana-starved (`mana == 0`, or casting with `mana < skill`) and holding surplus gold,
    /// preventing a permanent 0-mana soft-lock (DIP-08).
    fn mana_alchemy(&self, view: &AiView, wizard: WizardId) -> Option<Command> {
        let s = view.state();
        let banished = mysteries_core::conquest::is_banished(s, wizard);
        let row = s.wizards.get(&wizard)?;
        let skill = mysteries_core::magic::skill_of(row.skill_points).max(1);
        let gold_reserve = if banished {
            row.casting.as_ref()?;
            0
        } else {
            let starved =
                (view.turn() >= 20 && row.mana == 0) || (row.casting.is_some() && row.mana < skill);
            if !starved || row.gold < 200 {
                return None;
            }
            150
        };
        let alchemy = s.ruleset().alchemy?;
        let ratio = mysteries_core::magic::gold_per_mana(
            alchemy,
            mysteries_core::magic::has_alchemy_wizard_trait(&row.options),
        );
        let available_gold = row.gold.saturating_sub(gold_reserve);
        if available_gold < ratio {
            return None;
        }
        let ench_upkeep = mysteries_core::enchant::mana_upkeep(s, wizard);
        let target_mana = skill.saturating_add(ench_upkeep);
        if row.mana >= target_mana {
            return None;
        }
        let need_mana = target_mana - row.mana;
        let max_convertible = (available_gold / ratio) * ratio;
        let amount = need_mana.saturating_mul(ratio).min(max_convertible);
        if amount < ratio {
            return None;
        }
        let cmd = Command::AlchemyConvert {
            wizard: wizard.0,
            from: "gold".into(),
            amount,
        };
        view.check(&cmd).is_ok().then_some(cmd)
    }

    fn tax(&self, view: &AiView, wizard: WizardId) -> Option<Command> {
        let plan = self.profile.tax?;
        let row = view.state().wizards.get(&wizard)?;
        let net_gold = self.last_net_gold.unwrap_or(0);
        let step = plan.step_for_net(row.gold, net_gold);
        if row.options.get(TAX_RATE) == Some(&OptionValue::Int(step)) {
            return None;
        }
        let cmd = Command::WizardSetTax {
            wizard: wizard.0,
            half_gold: step,
        };
        view.check(&cmd).is_ok().then_some(cmd)
    }

    /// Moves the sliders to the objective's split (or a mana-recovery split when mana-starved),
    /// one command a call. The sliders are linked, so it sets mana, locks it, sets research (skill
    /// takes the rest exactly) and unlocks mana.
    fn split_step(&self, view: &AiView, wizard: WizardId) -> Option<Command> {
        let base = self
            .profile
            .splits
            .get(objective(view, wizard).unwrap_or(0))
            .copied()
            .flatten()?;
        let row = view.state().wizards.get(&wizard)?;
        let skill = mysteries_core::magic::skill_of(row.skill_points).max(1);
        let mana_starved =
            (view.turn() >= 20 && row.mana == 0) || (row.casting.is_some() && row.mana < skill);
        let want = if mana_starved && base[0] < 600 {
            [600, 200, 200]
        } else {
            base
        };
        let now = &row.split;
        let w = wizard.0;
        let cmd = if now.mana != want[0] && !now.lock_mana {
            Command::MagicSetSplit {
                wizard: w,
                slider: "mana".into(),
                share: want[0],
            }
        } else if now.mana == want[0] && !now.lock_mana && now.research != want[1] {
            Command::MagicSetLock {
                wizard: w,
                slider: "mana".into(),
                locked: true,
            }
        } else if now.lock_mana && now.research != want[1] {
            Command::MagicSetSplit {
                wizard: w,
                slider: "research".into(),
                share: want[1],
            }
        } else if now.lock_mana {
            Command::MagicSetLock {
                wizard: w,
                slider: "mana".into(),
                locked: false,
            }
        } else {
            return None;
        };
        view.check(&cmd).is_ok().then_some(cmd)
    }

    /// Rushes production with `Command::CityBuy` when gold is well above a 150g reserve and a city
    /// is building an early settler (`cities_owned < 3`) or a high-value item (transport, transport
    /// prereq, or non-special building) taking at least 15 turns.
    fn rush_production(&mut self, view: &AiView, wizard: WizardId) -> Option<Command> {
        let s = view.state();
        let gold = s.wizards.get(&wizard).map_or(0, |w| w.gold);
        if gold <= 150 {
            return None;
        }
        let cities_owned = s
            .cities
            .iter()
            .filter(|(id, _)| mysteries_core::cities::owner_of(s, id.0) == Some(wizard))
            .count();
        let ruleset = s.ruleset();
        let stock_key = &ruleset.city_keys.stock;
        let mut candidates: Vec<(i64, CityId)> = Vec::new();
        for (city, row) in s.cities.iter() {
            if self.bought.contains(city)
                || mysteries_core::cities::owner_of(s, city.0) != Some(wizard)
            {
                continue;
            }
            let Some(Value::Text(item)) = row.c.get(BUILD) else {
                continue;
            };
            let Some(spec) = ruleset.builds.get(item.as_str()) else {
                continue;
            };
            if spec.special {
                continue;
            }
            let early_settler = spec.founds_city && cities_owned < 3;
            let high_value = early_settler
                || is_transport_unit(ruleset, item)
                || is_transport_prereq(ruleset, item)
                || !spec.unit;
            if !high_value {
                continue;
            }
            let stock = match row.c.get(stock_key.as_str()) {
                Some(Value::Int(n)) => *n,
                _ => 0,
            };
            let remaining = spec.cost.saturating_sub(stock);
            let prod = estimate_city_production(s, *city);
            if !early_settler && remaining < prod.saturating_mul(15) {
                continue;
            }
            let Ok(price) = mysteries_core::cities::buy_price(s, city.0) else {
                continue;
            };
            if price <= 0 || gold < price.saturating_add(150) {
                continue;
            }
            let priority = if early_settler {
                3
            } else if is_transport_unit(ruleset, item) {
                2
            } else if is_transport_prereq(ruleset, item) {
                1
            } else {
                0
            };
            let turns = remaining / prod.max(1);
            candidates.push((priority * 10_000 + turns, *city));
        }
        candidates.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| a.1.cmp(&b.1)));
        for (_, city) in candidates {
            self.bought.insert(city);
            let cmd = Command::CityBuy { city: city.0 };
            if view.check(&cmd).is_ok() {
                return Some(cmd);
            }
        }
        None
    }
}

fn is_coastal_tile(s: &mysteries_core::GameState, tile: TileRef) -> bool {
    (-1..=1).any(|dy| {
        (-1..=1).any(|dx| {
            (dx != 0 || dy != 0)
                && s.map
                    .step(tile, dx, dy)
                    .is_some_and(|nt| mysteries_core::transport::is_water(s, nt))
        })
    })
}
