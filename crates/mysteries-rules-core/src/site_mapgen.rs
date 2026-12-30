//! Map sites (T-059; WLD-11, WLD-19, WLD-24 to WLD-26, WLD-32; design to design).
//!
//! Three steps run after the base steps, in this order: `nodes`, `towers`, `lairs`. Every draw is
//! on the `mapgen` stream. A site is an ordinary `Site` row whose components name its
//! content kind (`KIND_KEY`), and a node also carries its power and type. Distances are the
//! larger of the east–west (wrapping) and north–south gaps, and "at least N apart" means a gap
//! of N or more. Sites stand on non-ocean squares. The numbers come from the `site` records the
//! caller reads from content into `SiteTables`; none is written here.

use alloc::string::String;
use alloc::vec::Vec;

use mysteries_core::state::{ComponentKey, Components, Site};
use mysteries_core::Tx;
use mysteries_map::{LayerKey, PlaneDef, TileRef};
use mysteries_std::value::Value as Field;

use crate::encounter_sites::{self, GuardianTables, LairTypeSpec, BOOK_REALM_KEY, LAIR_TYPE_KEY};
use crate::mapgen::{GenError, MAPGEN_STREAM};

/// Step names, in the order they run after the base steps (WLD-23).
pub const STEP_NODES: &str = "nodes";
pub const STEP_TOWERS: &str = "towers";
pub const STEP_LAIRS: &str = "lairs";
pub const SITE_STEPS: [&str; 3] = [STEP_NODES, STEP_TOWERS, STEP_LAIRS];

/// Component keys of a site. Renaming them changes stored IDs.
pub const KIND_KEY: &str = "core:component/site-kind";
pub const POWER_KEY: &str = "core:component/power";
pub const NODE_TYPE_KEY: &str = "core:component/node-type";

/// Key of the one `mapgen` stream.
pub(crate) const MAPGEN_KEY: u64 = 0;
/// Draws to find each site before the step gives up (a multiple of the plane's squares).
const TRIES_PER_SQUARE: u32 = 8;
/// The spacing a relaxed search keeps from a site of the same role (T-836).
const MIN_RELAX_SPACING: u32 = 2;
/// The spacing a relaxed search keeps from a site of another role (T-836): never the same square.
const MIN_RELAX_CROSS_SPACING: u32 = 1;

/// The relaxation of a kind's own spacing after `failed` failed tries (T-836): one square per
/// `relax_every` tries, none when the kind names none.
fn relax_of(kind: &SiteKind, failed: u32) -> u32 {
    failed.checked_div(kind.relax_every).unwrap_or(0)
}

/// The role of a kind of site (WLD-11, WLD-16).
#[derive(
    Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, serde::Serialize, serde::Deserialize,
)]
pub enum SiteRole {
    Node,
    Tower,
    Lair,
}

/// A plane's share of a node kind (WLD-24, WLD-25). `type_cap` is the most sites of the first
/// type the plane may hold before conversion; `type_floor` is what each other type is raised to.
#[derive(Clone, Debug, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct PlaneSites {
    pub count: u32,
    pub power_min: u32,
    pub power_max: u32,
    pub type_cap: Option<u32>,
    pub type_floor: Option<u32>,
}

/// One kind of site, as the caller read it from a `site` record.
#[derive(Clone, Debug, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct SiteKind {
    pub id: String,
    pub role: SiteRole,
    /// Sites of this kind over the map (towers, lairs).
    pub count: u32,
    /// Per-plane counts and power (nodes), one entry per plane in plane order.
    pub per_plane: Vec<PlaneSites>,
    /// Minimum distance to a site of each role.
    pub spacing: Vec<(SiteRole, u32)>,
    /// Failed tries per square of relaxation of the kind's own spacing; 0 means none.
    pub relax_every: u32,
    /// Squares from the top and bottom edge a site keeps; 0 means none.
    pub edge_min: u32,
    /// Node types with their roll weights, first type first.
    pub types: Vec<(String, u32)>,
    /// A lair kind's types: each lair draws one uniformly. Empty on other kinds.
    pub lair_types: Vec<LairTypeSpec>,
}

/// Everything the site steps read: the ocean code, the tower's terrain code and the kinds.
#[derive(Clone, Debug, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct SiteTables {
    pub ocean: u8,
    pub tower_terrain: u8,
    pub kinds: Vec<SiteKind>,
    /// The magic setting's node power percentage (SET-05, `SetupPlan::node_power_pct`): 50, 100
    /// or 150. Each node's rolled power is scaled by it at generation.
    pub node_power_pct: u32,
}

/// A node's power under the magic setting: `base` times `pct` percent, rounded half up.
pub fn scaled_power(base: u32, pct: u32) -> u32 {
    (base * pct + 50) / 100
}

/// The site generator. `new` checks the kinds once.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SiteGenerator {
    tables: SiteTables,
    node: usize,
    tower: usize,
    /// Guardians for the tower and lair kinds that have a spec (T-063a). `None` places none, so
    /// maps made without guardian content draw no extra dice.
    guardians: Option<GuardianTables>,
}

/// A site placed so far, for the spacing checks.
#[derive(Clone, Copy)]
struct Placed {
    role: SiteRole,
    plane: u8,
    x: u16,
    y: u16,
}

/// A node chosen but not yet written: its kind index, type index, base power and scaled power.
#[derive(Clone, Copy)]
struct NodeRec {
    plane: u8,
    x: u16,
    y: u16,
    base_power: u32,
    power: u32,
    realm: usize,
}

pub fn gap(width: u16, a: (u16, u16), b: (u16, u16)) -> u32 {
    let dx = mysteries_core::cities::axis_gap(a.0, b.0, width, true) as u32;
    dx.max(u32::from(a.1.abs_diff(b.1)))
}

impl SiteGenerator {
    /// Checks the kinds: exactly one node kind (with planes, types and power ranges), exactly one
    /// tower kind, lairs with no planes, and a tower terrain that is not ocean.
    pub fn new(tables: SiteTables) -> Result<Self, GenError> {
        let nodes: Vec<usize> = kinds_with(&tables, SiteRole::Node);
        let towers: Vec<usize> = kinds_with(&tables, SiteRole::Tower);
        let node_ok = match nodes.as_slice() {
            [n] => {
                let k = &tables.kinds[*n];
                !k.per_plane.is_empty()
                    && !k.types.is_empty()
                    && k.types.iter().all(|(_, w)| *w > 0)
                    && k.per_plane.iter().all(|p| p.power_min <= p.power_max)
            }
            _ => false,
        };
        let tower_ok = match towers.as_slice() {
            [t] => tables.kinds[*t].per_plane.is_empty(),
            _ => false,
        };
        let lairs_ok = tables
            .kinds
            .iter()
            .filter(|k| k.role == SiteRole::Lair)
            .all(|k| k.per_plane.is_empty());
        let pct_ok = (1..=1000).contains(&tables.node_power_pct);
        if !(node_ok && tower_ok && lairs_ok && pct_ok) || tables.tower_terrain == tables.ocean {
            return Err(GenError::Sites);
        }
        Ok(Self {
            node: nodes[0],
            tower: towers[0],
            tables,
            guardians: None,
        })
    }

    /// Places guardians and treasure records on towers (both ends) and lairs (T-063a).
    pub fn with_guardians(mut self, guardians: GuardianTables) -> Self {
        self.guardians = Some(guardians);
        self
    }

    /// Runs the three site steps and returns their names in order.
    pub fn steps(&self, tx: &mut Tx) -> Result<Vec<&'static str>, GenError> {
        let planes: Vec<PlaneDef> = tx.state().map.planes.clone();
        let width = planes.first().map(|p| p.width).ok_or(GenError::Sites)?;
        let height = planes[0].height;
        if planes
            .iter()
            .any(|p| p.width != width || p.height != height)
        {
            return Err(GenError::Sites);
        }
        let mut placed: Vec<Placed> = Vec::new();
        let mut log = Vec::with_capacity(SITE_STEPS.len());

        log.push(STEP_NODES);
        self.nodes(tx, &planes, width, height, &mut placed)?;
        log.push(STEP_TOWERS);
        self.towers(tx, &planes, width, height, &mut placed)?;
        log.push(STEP_LAIRS);
        self.lairs(tx, &planes, width, height, &mut placed)?;
        Ok(log)
    }

    fn nodes(
        &self,
        tx: &mut Tx,
        planes: &[PlaneDef],
        width: u16,
        height: u16,
        placed: &mut Vec<Placed>,
    ) -> Result<(), GenError> {
        let kind = &self.tables.kinds[self.node];
        if kind.per_plane.len() != planes.len() {
            return Err(GenError::Sites);
        }
        let mut all: Vec<NodeRec> = Vec::new();
        for (plane, pp) in planes.iter().zip(&kind.per_plane) {
            let budget = plane.tiles().saturating_mul(TRIES_PER_SQUARE);
            let mut here: Vec<NodeRec> = Vec::new();
            let mut failed = 0u32;
            while (here.len() as u32) < pp.count {
                if failed >= budget {
                    return Err(GenError::Unreachable);
                }
                let (x, y) = draw_square(tx, width, height);
                // On a small land mass the spacing relaxes as the search struggles (WLD-26,
                // design), so node placement succeeds on every land size (T-836).
                let relax = relax_of(kind, failed);
                if self.clear(tx, kind, &[plane.id], x, y, relax, placed, height) {
                    let span = pp.power_max - pp.power_min + 1;
                    let rolled = pp.power_min + tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, span) - 1;
                    let power = scaled_power(rolled, self.tables.node_power_pct);
                    let realm = self.pick_type(tx, &kind.types);
                    here.push(NodeRec {
                        plane: plane.id,
                        x,
                        y,
                        base_power: rolled,
                        power,
                        realm,
                    });
                    placed.push(Placed {
                        role: SiteRole::Node,
                        plane: plane.id,
                        x,
                        y,
                    });
                } else {
                    failed += 1;
                }
            }
            rebalance(&mut here, pp, kind.types.len());
            all.extend(here);
        }
        let lunarius_plane = planes.get(1).map(|p| p.id);
        for node in all {
            let mut c = Components::new();
            put_text(&mut c, KIND_KEY, &kind.id);
            put_int(&mut c, POWER_KEY, node.power);
            put_text(&mut c, NODE_TYPE_KEY, &kind.types[node.realm].0);
            let id = tx.create_site(Site {
                x: node.x,
                y: node.y,
                plane: node.plane,
                portal_to: None,
                c,
            })?;
            if let Some(g) = &self.guardians {
                let tile = TileRef {
                    plane: node.plane,
                    x: node.x,
                    y: node.y,
                };
                encounter_sites::place_node(
                    tx,
                    g,
                    &kind.id,
                    &kind.types[node.realm].0,
                    node.base_power,
                    self.tables.node_power_pct,
                    id,
                    tile,
                    Some(node.plane) == lunarius_plane,
                )?;
            }
        }
        Ok(())
    }

    /// The node type with the highest roll: each type rolls its weight as a die; ties go to the
    /// earlier type.
    fn pick_type(&self, tx: &mut Tx, types: &[(String, u32)]) -> usize {
        let mut best = 0usize;
        let mut best_roll = 0u32;
        for (i, (_, weight)) in types.iter().enumerate() {
            let roll = tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, *weight);
            if roll > best_roll {
                best = i;
                best_roll = roll;
            }
        }
        best
    }

    fn towers(
        &self,
        tx: &mut Tx,
        planes: &[PlaneDef],
        width: u16,
        height: u16,
        placed: &mut Vec<Placed>,
    ) -> Result<(), GenError> {
        let kind = &self.tables.kinds[self.tower];
        if kind.count == 0 {
            return Ok(());
        }
        if planes.len() < 2 {
            return Err(GenError::Sites);
        }
        let ids: Vec<u8> = planes.iter().map(|p| p.id).collect();
        let budget = planes[0].tiles().saturating_mul(TRIES_PER_SQUARE);
        let mut squares: Vec<(u16, u16)> = Vec::new();
        for _ in 0..kind.count {
            // Try strict spacing (`relax = 0`) first with enough draws for two-plane overlap,
            // then scan at `relax = 0` before relaxing (WLD-26, design).
            let strict_budget = planes[0].tiles().max(400);
            let mut placed_sq = None;
            for _ in 0..strict_budget {
                let (x, y) = draw_square(tx, width, height);
                if self.clear(tx, kind, &ids, x, y, 0, placed, height) {
                    placed_sq = Some((x, y));
                    break;
                }
            }
            if placed_sq.is_none() {
                placed_sq = self.scan_tower_square(tx, kind, &ids, width, height, 0, placed, false);
            }
            if placed_sq.is_none() && kind.relax_every == 0 {
                placed_sq = self.scan_tower_square(tx, kind, &ids, width, height, 0, placed, true);
            }
            if placed_sq.is_none() && kind.relax_every > 0 {
                let mut failed = 0u32;
                while failed < budget {
                    let (x, y) = draw_square(tx, width, height);
                    let relax = 1 + failed / kind.relax_every;
                    if self.clear(tx, kind, &ids, x, y, relax, placed, height) {
                        placed_sq = Some((x, y));
                        break;
                    }
                    failed += 1;
                }
                if placed_sq.is_none() {
                    placed_sq = self.scan_tower_square(
                        tx,
                        kind,
                        &ids,
                        width,
                        height,
                        u32::MAX,
                        placed,
                        false,
                    );
                }
                // Last resort on small/crowded worlds: allow a square that is land on at least
                // one plane (towers set `tower_terrain` on both planes).
                if placed_sq.is_none() {
                    placed_sq = self.scan_tower_square(
                        tx,
                        kind,
                        &ids,
                        width,
                        height,
                        u32::MAX,
                        placed,
                        true,
                    );
                }
            }
            let Some((x, y)) = placed_sq else {
                return Err(GenError::Unreachable);
            };
            squares.push((x, y));
            for &plane in &ids {
                placed.push(Placed {
                    role: SiteRole::Tower,
                    plane,
                    x,
                    y,
                });
            }
        }
        for &(x, y) in &squares {
            for &plane in &ids {
                tx.set_tile(
                    TileRef { plane, x, y },
                    LayerKey::Terrain,
                    u32::from(self.tables.tower_terrain),
                )?;
            }
            for pair in ids.windows(2) {
                let a = TileRef {
                    plane: pair[0],
                    x,
                    y,
                };
                let b = TileRef {
                    plane: pair[1],
                    x,
                    y,
                };
                let (ea, eb) = tx.create_portal(a, b)?;
                for end in [ea, eb] {
                    tx.update::<Site, _>(&end, |s| {
                        put_text(&mut s.c, KIND_KEY, &kind.id);
                    });
                }
                // WLD-19: a Planar Tower has one shared set of guardians and treasure
                // across both planes, placed on the Solarius end.
                if let Some(g) = &self.guardians {
                    encounter_sites::place(tx, g, &kind.id, None, ea, a, false)?;
                }
            }
        }
        Ok(())
    }

    fn lairs(
        &self,
        tx: &mut Tx,
        planes: &[PlaneDef],
        width: u16,
        height: u16,
        placed: &mut Vec<Placed>,
    ) -> Result<(), GenError> {
        let tiles = planes[0].tiles().saturating_mul(planes.len() as u32);
        let budget = tiles.saturating_mul(TRIES_PER_SQUARE);
        for kind in self
            .tables
            .kinds
            .iter()
            .filter(|k| k.role == SiteRole::Lair)
        {
            for _ in 0..kind.count {
                let mut failed = 0u32;
                loop {
                    if failed >= budget {
                        return Err(GenError::Unreachable);
                    }
                    let pick = tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, planes.len() as u32) - 1;
                    let plane = planes[pick as usize].id;
                    let (x, y) = draw_square(tx, width, height);
                    // The spacing relaxes as the search struggles, as for nodes and towers
                    // (WLD-26, design), so a small land mass still places every lair (T-836).
                    let relax = relax_of(kind, failed);
                    if self.clear(tx, kind, &[plane], x, y, relax, placed, height) {
                        let lair = draw_lair_type(tx, kind);
                        let mut c = Components::new();
                        put_text(&mut c, KIND_KEY, &kind.id);
                        if let Some(t) = &lair {
                            put_text(&mut c, LAIR_TYPE_KEY, &t.id);
                            if let Some(book) = &t.book_realm {
                                put_text(&mut c, BOOK_REALM_KEY, book);
                            }
                        }
                        let id = tx.create_site(Site {
                            x,
                            y,
                            plane,
                            portal_to: None,
                            c,
                        })?;
                        if let Some(g) = &self.guardians {
                            let tile = TileRef { plane, x, y };
                            encounter_sites::place(
                                tx,
                                g,
                                &kind.id,
                                lair.as_ref(),
                                id,
                                tile,
                                plane != planes[0].id,
                            )?;
                        }
                        placed.push(Placed {
                            role: SiteRole::Lair,
                            plane,
                            x,
                            y,
                        });
                        break;
                    }
                    failed += 1;
                }
            }
        }
        Ok(())
    }

    fn role_idx(role: SiteRole) -> usize {
        match role {
            SiteRole::Node => 0,
            SiteRole::Tower => 1,
            SiteRole::Lair => 2,
        }
    }

    fn required_spacings(kind: &SiteKind, relax: u32) -> [u32; 3] {
        let mut mins: [Option<u32>; 3] = [None; 3];
        for &(role, min) in &kind.spacing {
            let slot = &mut mins[Self::role_idx(role)];
            if slot.is_none() {
                *slot = Some(min);
            }
        }
        let mut out = [0u32; 3];
        for (idx, role) in [SiteRole::Node, SiteRole::Tower, SiteRole::Lair]
            .into_iter()
            .enumerate()
        {
            if let Some(min) = mins[idx] {
                let floor = if role == kind.role {
                    MIN_RELAX_SPACING
                } else {
                    MIN_RELAX_CROSS_SPACING
                };
                out[idx] = min.saturating_sub(relax).max(floor.min(min));
            }
        }
        out
    }

    /// Whether `kind` may stand at `(x, y)` on each plane in `check`: non-ocean, inside the edge
    /// margin, and at least the spacing from every placed site of each role. The kind's own role
    /// is relaxed by `relax` squares (WLD-26).
    #[allow(clippy::too_many_arguments)]
    fn clear(
        &self,
        tx: &Tx,
        kind: &SiteKind,
        check: &[u8],
        x: u16,
        y: u16,
        relax: u32,
        placed: &[Placed],
        height: u16,
    ) -> bool {
        let edge = kind.edge_min;
        if u32::from(y) < edge || u32::from(y) + edge >= u32::from(height) {
            return false;
        }
        let width = tx.state().map.planes.first().map_or(0, |p| p.width);
        for &plane in check {
            let Ok(index) = tx.state().map.index(TileRef { plane, x, y }) else {
                return false;
            };
            if tx.state().map.get(LayerKey::Terrain, index) == Some(u32::from(self.tables.ocean)) {
                return false;
            }
        }
        let reqs = Self::required_spacings(kind, relax);
        placed.iter().all(|p| {
            let required = reqs[Self::role_idx(p.role)];
            required == 0 || !check.contains(&p.plane) || gap(width, (p.x, p.y), (x, y)) >= required
        })
    }

    #[allow(clippy::too_many_arguments)]
    fn scan_tower_square(
        &self,
        tx: &mut Tx,
        kind: &SiteKind,
        ids: &[u8],
        width: u16,
        height: u16,
        relax: u32,
        placed: &[Placed],
        allow_single_plane_land: bool,
    ) -> Option<(u16, u16)> {
        let reqs = Self::required_spacings(kind, relax);
        let start_x = (tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, u32::from(width)) - 1) as u16;
        let start_y = (tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, u32::from(height)) - 1) as u16;
        let mut fallback: Option<(u16, u16)> = None;
        for dy in 0..height {
            let y = (start_y + dy) % height;
            if u32::from(y) < kind.edge_min || u32::from(y) + kind.edge_min >= u32::from(height) {
                continue;
            }
            for dx in 0..width {
                let x = (start_x + dx) % width;
                let mut land_planes = 0usize;
                let mut ocean_is_coastal = true;
                for &plane in ids {
                    let tile = TileRef { plane, x, y };
                    let is_land = tx
                        .state()
                        .map
                        .index(tile)
                        .ok()
                        .and_then(|idx| tx.state().map.get(LayerKey::Terrain, idx))
                        != Some(u32::from(self.tables.ocean));
                    if is_land {
                        land_planes += 1;
                    } else if allow_single_plane_land {
                        let has_adj_land =
                            [(0, -1), (1, 0), (0, 1), (-1, 0)].iter().any(|&(ox, oy)| {
                                tx.state().map.step(tile, ox, oy).is_some_and(|nb| {
                                    tx.state()
                                        .map
                                        .index(nb)
                                        .ok()
                                        .and_then(|idx| tx.state().map.get(LayerKey::Terrain, idx))
                                        != Some(u32::from(self.tables.ocean))
                                })
                            });
                        if !has_adj_land {
                            ocean_is_coastal = false;
                        }
                    }
                }
                let land_ok = if allow_single_plane_land {
                    land_planes > 0
                } else {
                    land_planes == ids.len()
                };
                if !land_ok {
                    continue;
                }
                let spacing_ok = placed.iter().all(|p| {
                    let required = reqs[Self::role_idx(p.role)];
                    required == 0
                        || !ids.contains(&p.plane)
                        || gap(width, (p.x, p.y), (x, y)) >= required
                });
                if spacing_ok {
                    if !allow_single_plane_land || ocean_is_coastal {
                        return Some((x, y));
                    }
                    if fallback.is_none() {
                        fallback = Some((x, y));
                    }
                }
            }
        }
        fallback
    }
}

/// Lists the indices of the kinds with `role`, in record order.
/// The type of a lair kind's new lair: a uniform draw over the kind's types on the
/// `mapgen` stream (a d7 for the seven core types). `None` when the kind has no types, and no
/// die is drawn.
fn draw_lair_type(tx: &mut Tx, kind: &SiteKind) -> Option<LairTypeSpec> {
    let n = u32::try_from(kind.lair_types.len()).ok()?;
    if n == 0 {
        return None;
    }
    let index = tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, n) - 1;
    kind.lair_types.get(index as usize).cloned()
}

fn kinds_with(tables: &SiteTables, role: SiteRole) -> Vec<usize> {
    tables
        .kinds
        .iter()
        .enumerate()
        .filter(|(_, k)| k.role == role)
        .map(|(i, _)| i)
        .collect()
}

fn draw_square(tx: &mut Tx, width: u16, height: u16) -> (u16, u16) {
    let x = tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, u32::from(width)) - 1;
    let y = tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, u32::from(height)) - 1;
    (x as u16, y as u16)
}

/// WLD-25: when a plane holds more of the first type than its cap, the first-type nodes are
/// converted, in placement order, to the other types until each reaches the floor.
fn rebalance(nodes: &mut [NodeRec], pp: &PlaneSites, types: usize) {
    let Some(cap) = pp.type_cap else {
        return;
    };
    let floor = pp.type_floor.unwrap_or(0) as usize;
    if count_type(nodes, 0) <= cap as usize {
        return;
    }
    for t in 1..types {
        while count_type(nodes, t) < floor {
            let Some(node) = nodes.iter_mut().find(|n| n.realm == 0) else {
                return;
            };
            node.realm = t;
        }
    }
}

fn count_type(nodes: &[NodeRec], t: usize) -> usize {
    nodes.iter().filter(|n| n.realm == t).count()
}

fn put_text(c: &mut Components, key: &str, text: &str) {
    c.insert(ComponentKey::from(key), Field::Text(String::from(text)));
}

fn put_int(c: &mut Components, key: &str, value: u32) {
    c.insert(ComponentKey::from(key), Field::Int(i64::from(value)));
}
