//! Seat views: what one seat may know of the game (architecture §7, "Network model"; WLD-04;
//! AT-MP-03 groundwork).
//!
//! `project` builds a seat's view from state: visible entity rows (a row is the postcard bytes
//! of its view form, keyed by table and postcard ID as in patch ops) and the terrain the seat
//! knows of each explored tile. The filtered patch that keeps a view current is `filter::filter`.
//!
//! Only the tables listed in `project_entity` are projected. Everything else (meta, RNG streams,
//! seats, items, enchantments, conditions) is left out until its visibility is decided. A battle is
//! seen by the seats of its two sides.

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::string::String;
use alloc::vec::Vec;

use mysteries_core::state::{Battle, Decision, GameState, Relation, TableKey, Wizard, OWNER};
use mysteries_core::Command;
use mysteries_map::{FogLayer, LayerKey, TileRef};
use mysteries_rules_core::information;
use mysteries_std::ids::{
    BattleId, CityId, DecisionId, EnchId, ItemId, SeatId, SiteId, UnitId, WizardId,
};
use mysteries_std::value::Value;
use serde::de::DeserializeOwned;
use serde::Serialize;

/// Whose view: one seat, or everything (observers, tests and later spectators; design).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ViewScope {
    Seat(SeatId),
    All,
}

/// A table and the postcard bytes of an ID, as patch ops name them.
pub type EntityKey = (TableKey, Vec<u8>);

/// One seat's copy of the world: visible entity rows and the terrain it knows of each tile.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct SeatView {
    pub entities: BTreeMap<EntityKey, Vec<u8>>,
    /// Tile index to the terrain value the seat knows: current if visible, last seen if
    /// remembered. Unexplored tiles have no entry.
    pub terrain: BTreeMap<u32, u32>,
    /// Tile index to the public tile flags (`ROAD | ENCHANTED_ROAD | CORRUPTED | RIVER`) the
    /// seat knows for explored tiles with non-zero flags (owner bits stay hidden).
    pub flags: BTreeMap<u32, u32>,
}

/// The whole view of `scope` over `s`, with the information effects (MAG-16, T-360) of the
/// Detect Magic and Awareness records the ruleset names (`Ruleset::detect_magic_record`,
/// `awareness_record`). A ruleset that names neither gives the plain view.
pub fn project(s: &GameState, scope: ViewScope) -> SeatView {
    match ruleset_insight(s) {
        Some((detect, awareness)) => project_with_insight(s, scope, detect, awareness),
        None => project_plain(s, scope),
    }
}

/// The Detect Magic and Awareness records of the ruleset, or `None` when it names neither.
pub(crate) fn ruleset_insight(s: &GameState) -> Option<(&str, &str)> {
    let rules = s.ruleset();
    let (detect, awareness) = (
        rules.detect_magic_record.as_str(),
        rules.awareness_record.as_str(),
    );
    (!detect.is_empty() || !awareness.is_empty()).then_some((detect, awareness))
}

/// The view of `scope` with no information effects.
fn project_plain(s: &GameState, scope: ViewScope) -> SeatView {
    let entities = entity_keys(s)
        .into_iter()
        .filter_map(|(table, key)| {
            let row = project_entity(s, scope, table, &key)?;
            Some(((table, key), row))
        })
        .collect();
    let terrain = (0..s.map.total_tiles())
        .filter_map(|index| Some((index, terrain_of(s, scope, index)?)))
        .collect();
    let flags = (0..s.map.total_tiles())
        .filter_map(|index| Some((index, flags_of(s, scope, index)?)))
        .collect();
    SeatView {
        entities,
        terrain,
        flags,
    }
}

/// The seat view with the information effects (MAG-16, T-296): on top of `project`, the rivals'
/// enchantments that Detect Magic reveals and every city that Awareness reveals, as the seat's
/// own wizard sees them. `detect` and `awareness` are the spell records from content. The live
/// patch path is `filter::filter_with_insight`, which takes the same records.
pub fn project_with_insight(
    s: &GameState,
    scope: ViewScope,
    detect: &str,
    awareness: &str,
) -> SeatView {
    let mut view = project_plain(s, scope);
    let Some(insight) = seat_insight(s, scope, detect, awareness) else {
        return view;
    };
    for (table, key) in insight_keys(s) {
        if let Some(row) = insight_row(s, &insight, table, &key) {
            view.entities.insert((table, key), row);
        }
    }
    for index in insight_city_tiles(s, &insight) {
        if let Some(terrain) = s.map.get(LayerKey::Terrain, index) {
            view.terrain.insert(index, terrain);
            if let Some(flags) = flags_of_raw(s, index) {
                view.flags.insert(index, flags);
            }
        }
    }
    view
}

/// Tile indices of cities revealed by `insight` (Awareness).
pub(crate) fn insight_city_tiles(s: &GameState, insight: &information::Insight) -> BTreeSet<u32> {
    insight
        .cities
        .iter()
        .filter_map(|id| s.cities.get(id))
        .filter_map(|c| {
            s.map
                .index(TileRef {
                    plane: plane_of(&c.c),
                    x: c.x,
                    y: c.y,
                })
                .ok()
        })
        .collect()
}

/// What `scope`'s own wizard learns from the information globals (MAG-16). `None` for an
/// observer or a seat without a wizard: those see the plain view.
pub(crate) fn seat_insight(
    s: &GameState,
    scope: ViewScope,
    detect: &str,
    awareness: &str,
) -> Option<information::Insight> {
    let ViewScope::Seat(seat) = scope else {
        return None;
    };
    let viewer = s
        .wizards
        .iter()
        .find(|(_, w)| w.seat == seat)
        .map(|(id, _)| *id)?;
    Some(information::insight(s, viewer, detect, awareness))
}

/// The rows an insight reveals for one key: a rival's enchantment or a city (Awareness).
pub(crate) fn insight_row(
    s: &GameState,
    insight: &information::Insight,
    table: TableKey,
    key: &[u8],
) -> Option<Vec<u8>> {
    match table {
        TableKey::Enchantments => {
            let id: EnchId = decode(key)?;
            insight.enchantments.contains(&id).then_some(())?;
            s.enchantments.get(&id).map(encode)
        }
        TableKey::Cities => {
            let id: CityId = decode(key)?;
            insight.cities.contains(&id).then_some(())?;
            s.cities.get(&id).map(encode)
        }
        _ => None,
    }
}

/// Every key an insight can reveal in `s`: enchantments and cities (design keys).
pub(crate) fn insight_keys(s: &GameState) -> Vec<EntityKey> {
    let enchantments = s
        .enchantments
        .iter()
        .map(|(id, _)| (TableKey::Enchantments, encode(id)));
    let cities = s
        .cities
        .iter()
        .map(|(id, _)| (TableKey::Cities, encode(id)));
    enchantments.chain(cities).collect()
}

/// The view form of one entity, or `None` if the scope may not see it. Wizards are public except
/// their private numbers and spellbook rows: gold, mana, power, research, skill points, known
/// spells, the research pick and the overland cast are zeroed, cleared or `None` for other seats
/// (design, ).
pub(crate) fn project_entity(
    s: &GameState,
    scope: ViewScope,
    table: TableKey,
    key: &[u8],
) -> Option<Vec<u8>> {
    match table {
        TableKey::Wizards => {
            let mut w: Wizard = s.wizards.get(&decode::<WizardId>(key)?)?.clone();
            if !owns(scope, w.seat) {
                w.gold = 0;
                w.mana = 0;
                w.power = 0;
                w.research = 0;
                w.skill_points = 0;
                w.known.clear();
                w.researching = None;
                w.casting = None;
                w.relations = mood_for(s, scope, w.relations);
            }
            Some(encode(&w))
        }
        TableKey::Decisions => {
            let d: &Decision = s.decisions.get(&decode::<DecisionId>(key)?)?;
            owns(scope, d.seat).then(|| encode(d))
        }
        TableKey::Cities => {
            let c = s.cities.get(&decode::<CityId>(key)?)?;
            explored_tile(s, scope, plane_of(&c.c), c.x, c.y).then(|| encode(c))
        }
        TableKey::Units => {
            let u = s.units.get(&decode::<UnitId>(key)?)?;
            let id = decode::<UnitId>(key)?;
            (sees_tile(s, scope, plane_of(&u.c), u.x, u.y) && !hidden_from(s, scope, id, u))
                .then(|| encode(u))
        }
        TableKey::Sites => {
            let site = s.sites.get(&decode::<SiteId>(key)?)?;
            explored_tile(s, scope, site.plane, site.x, site.y).then(|| encode(site))
        }
        TableKey::Battles => {
            let battle = s.battles.get(&decode::<BattleId>(key)?)?;
            battle_seen(s, scope, battle).then(|| encode(battle))
        }
        TableKey::Enchantments => {
            let ench = s.enchantments.get(&decode::<EnchId>(key)?)?;
            let visible = matches!(scope, ViewScope::All)
                || s.wizards
                    .get(&ench.caster)
                    .is_some_and(|w| owns(scope, w.seat));
            visible.then(|| encode(ench))
        }
        TableKey::Items => {
            let item = s.items.get(&decode::<ItemId>(key)?)?;
            let visible = matches!(scope, ViewScope::All)
                || item
                    .owner
                    .and_then(|w| s.wizards.get(&w))
                    .is_some_and(|w| owns(scope, w.seat))
                || item
                    .holder
                    .and_then(|u| s.units.get(&u))
                    .and_then(|u| u.owner)
                    .and_then(|w| s.wizards.get(&w))
                    .is_some_and(|w| owns(scope, w.seat));
            visible.then(|| encode(item))
        }
        _ => None,
    }
}

/// The relations of an AI wizard that another seat may see (T-095a, DIP-02, design): only the
/// mood toward that seat's own wizard. Relations toward other wizards stay hidden. An observer
/// sees all of them.
fn mood_for(
    s: &GameState,
    scope: ViewScope,
    relations: BTreeMap<WizardId, Relation>,
) -> BTreeMap<WizardId, Relation> {
    let ViewScope::Seat(seat) = scope else {
        return relations;
    };
    let me = s
        .wizards
        .iter()
        .find(|(_, w)| w.seat == seat)
        .map(|(id, _)| *id);
    relations
        .into_iter()
        .filter(|(other, _)| Some(*other) == me)
        .collect()
}

/// A battle is seen by the seats of its two sides, and by no one else. An observer
/// (`ViewScope::All`) sees every battle.
pub(crate) fn battle_seen(s: &GameState, scope: ViewScope, battle: &Battle) -> bool {
    battle.sides.iter().any(|side| {
        side.wizard
            .and_then(|w| s.wizards.get(&w))
            .is_some_and(|w| owns(scope, w.seat))
    })
}

pub(crate) fn unit_keys(s: &GameState) -> Vec<EntityKey> {
    s.units
        .iter()
        .map(|(id, _)| (TableKey::Units, encode(id)))
        .collect()
}

pub(crate) fn positional_keys(s: &GameState) -> Vec<EntityKey> {
    let mut keys = Vec::with_capacity(s.cities.len() + s.units.len() + s.sites.len());
    keys.extend(
        s.cities
            .iter()
            .map(|(id, _)| (TableKey::Cities, encode(id))),
    );
    keys.extend(s.units.iter().map(|(id, _)| (TableKey::Units, encode(id))));
    keys.extend(s.sites.iter().map(|(id, _)| (TableKey::Sites, encode(id))));
    keys
}

pub(crate) fn any_invisible(s: &GameState) -> bool {
    s.units.iter().any(|(id, u)| is_invisible(s, *id, u))
}

pub(crate) fn entity_keys(s: &GameState) -> Vec<EntityKey> {
    let mut keys = Vec::new();
    keys.extend(
        s.wizards
            .iter()
            .map(|(id, _)| (TableKey::Wizards, encode(id))),
    );
    keys.extend(
        s.decisions
            .iter()
            .map(|(id, _)| (TableKey::Decisions, encode(id))),
    );
    keys.extend(
        s.cities
            .iter()
            .map(|(id, _)| (TableKey::Cities, encode(id))),
    );
    keys.extend(s.units.iter().map(|(id, _)| (TableKey::Units, encode(id))));
    keys.extend(s.sites.iter().map(|(id, _)| (TableKey::Sites, encode(id))));
    keys.extend(
        s.battles
            .iter()
            .map(|(id, _)| (TableKey::Battles, encode(id))),
    );
    keys.extend(
        s.enchantments
            .iter()
            .map(|(id, _)| (TableKey::Enchantments, encode(id))),
    );
    keys.extend(s.items.iter().map(|(id, _)| (TableKey::Items, encode(id))));
    keys
}

/// A unit or city a seat sees, with the plane it is on (T-106b; design: the plane component,
/// absent on plane 0).
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "Piece.d.ts")
)]
pub struct Piece {
    pub id: u32,
    /// A city's name (T-844); units and unnamed cities have none.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub name: Option<String>,
    pub x: u16,
    pub y: u16,
    /// Whether the seat owns it.
    pub mine: bool,
    /// The plane it stands on: 0 for Solarius, 1 for Lunarius.
    pub plane: u8,
    /// The record ID of one of the seat's own units (`core:unit/human-spearmen`), so a skin
    /// can draw its own figure. Of a rival's units on one tile only the top draw priority unit
    /// has one (`draw_priority`; lowest unit ID on a tie); the others, a city and an untyped
    /// unit have none.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub record: Option<String>,
}

/// The plane a unit or city row stands on: its plane component, or 0 when it has none.
fn plane_of(c: &mysteries_core::state::Components) -> u8 {
    match c.get(mysteries_core::units::PLANE) {
        Some(Value::Int(p)) => u8::try_from(*p).unwrap_or(0),
        _ => 0,
    }
}

/// What a seat sees of the map pieces (T-043): its units and cities, and the tiles it sees now.
/// Explored-but-unseen tiles are not in `visible`; their terrain comes from the seat view.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "MapPieces.d.ts")
)]
pub struct MapPieces {
    pub units: Vec<Piece>,
    pub cities: Vec<Piece>,
    pub visible: Vec<u32>,
    /// The sites on tiles the seat sees now (T-863): nodes, towers and lairs (with `cleared: true`
    /// once cleared).
    pub sites: Vec<SitePiece>,
    /// What lies on the tiles the seat has explored, as (tile index, flags, special): the road,
    /// enchanted road, corruption and river bits of `mysteries_map::flag`, and the special's code (0 for
    /// none). Tiles with neither are left out. A view core has only the terrain, so it lists none.
    pub marks: Vec<(u32, u32, u32)>,
}

/// A site a seat sees (T-863). `kind` is the renderer's feature kind: `node-<realm>`, `tower` or
/// `lair`. `owner` is the seat that holds a node; `mine` says it is the asking seat.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "SitePiece.d.ts")
)]
pub struct SitePiece {
    pub id: u32,
    pub x: u16,
    pub y: u16,
    pub plane: u8,
    pub kind: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub record: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub lair_type: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub owner: Option<u8>,
    pub mine: bool,
    #[serde(default, skip_serializing_if = "core::ops::Not::not")]
    pub cleared: bool,
    #[serde(default, skip_serializing_if = "core::ops::Not::not")]
    pub warped: bool,
}

/// The renderer's feature kind of a site, or `None` for a site the map does not draw (a portal
/// end or a kind the ruleset does not know).
fn site_kind(s: &GameState, site: &mysteries_core::state::Site) -> Option<String> {
    let nodes = &s.ruleset().nodes;
    let founding = &s.ruleset().founding;
    let Some(Value::Text(kind)) = site.c.get(&nodes.kind_key) else {
        return None;
    };
    if !nodes.kind.is_empty() && *kind == nodes.kind {
        let Some(Value::Text(realm)) = site
            .c
            .get(mysteries_rules_core::site_mapgen::NODE_TYPE_KEY)
        else {
            return None;
        };
        let name = realm.rsplit('/').next().unwrap_or(realm);
        return matches!(name, "sorcery" | "nature" | "chaos")
            .then(|| alloc::format!("node-{name}"));
    }
    if founding.towers.contains(kind) {
        return Some(String::from("tower"));
    }
    if founding.lairs.contains(kind) {
        return Some(String::from("lair"));
    }
    None
}

/// The ability a unit holds to be unseen on the overland map.
const INVISIBILITY_ABILITY: &str = "core:ability/invisibility";
/// The unit enchantment spell of the same effect.
const INVISIBILITY_SPELL: &str = "core:spell/invisibility";
/// The item power of the same effect.
const INVISIBILITY_POWER: &str = "core:itemPower/invisibility";
/// Unit abilities that reveal invisible rival units within vision range (T-897).
const TRUE_SIGHT_ABILITY: &str = mysteries_rules_core::abilities::TRUE_SIGHT_ID;
const ILLUSION_IMMUNITY_ABILITY: &str = mysteries_rules_core::abilities::ILLUSION_IMMUNITY_ID;
const COMBINED_ILLUSION_IMMUNITY_ABILITY: &str =
    "core:ability/fire-cold-poison-stoning-death-illusion-immunity";
/// The True Sight unit enchantment spell.
const TRUE_SIGHT_SPELL: &str = "core:spell/true-sight";
/// The True Sight item power.
const TRUE_SIGHT_POWER: &str = "core:itemPower/true-sight";

/// Whether `u` has an overland effect from one of `abilities`, unit enchantment `spell`, or held
/// item `power`.
fn unit_has_overland_effect(
    s: &GameState,
    id: UnitId,
    u: &mysteries_core::state::Unit,
    abilities: &[&str],
    spell: &str,
    power: &str,
) -> bool {
    mysteries_rules_core::experience::held_abilities(s, u)
        .iter()
        .any(|a| abilities.contains(&a.as_str()))
        || s.enchantments.iter().any(|(_, e)| {
            e.target == mysteries_core::state::TargetRef::Unit(id) && e.record == spell
        })
        || s.items
            .iter()
            .any(|(_, i)| i.holder == Some(id) && i.powers.iter().any(|p| p == power))
}

/// Whether `u` has invisibility from its abilities, a unit enchantment, or a held item.
fn is_invisible(s: &GameState, id: UnitId, u: &mysteries_core::state::Unit) -> bool {
    unit_has_overland_effect(
        s,
        id,
        u,
        &[INVISIBILITY_ABILITY],
        INVISIBILITY_SPELL,
        INVISIBILITY_POWER,
    )
}

/// Whether unit `(id, u)` holds True Sight or Illusion Immunity (ability, True Sight unit
/// enchantment, or held True Sight item power).
fn unit_reveals_invisibility(s: &GameState, id: UnitId, u: &mysteries_core::state::Unit) -> bool {
    unit_has_overland_effect(
        s,
        id,
        u,
        &[
            TRUE_SIGHT_ABILITY,
            ILLUSION_IMMUNITY_ABILITY,
            COMBINED_ILLUSION_IMMUNITY_ABILITY,
        ],
        TRUE_SIGHT_SPELL,
        TRUE_SIGHT_POWER,
    )
}

/// Whether `(plane, x, y)` lies inside `v`'s overland Chebyshev vision square on the same plane.
fn within_unit_vision(
    s: &GameState,
    v: &mysteries_core::state::Unit,
    plane: u8,
    x: u16,
    y: u16,
) -> bool {
    let unit_tile = mysteries_map::TileRef {
        plane: plane_of(&v.c),
        x: v.x,
        y: v.y,
    };
    let target_tile = mysteries_map::TileRef { plane, x, y };
    s.map
        .chebyshev_distance(unit_tile, target_tile)
        .is_some_and(|d| d <= u16::from(s.ruleset().vision_radius))
}

/// Whether `seat` has at least one unit within vision range of `(plane, x, y)` that holds True
/// Sight or Illusion Immunity (T-897).
fn revealed_to(s: &GameState, seat: SeatId, plane: u8, x: u16, y: u16) -> bool {
    s.units.iter().any(|(vid, v)| {
        v.owner
            .and_then(|w| s.wizards.get(&w))
            .is_some_and(|w| w.seat == seat)
            && within_unit_vision(s, v, plane, x, y)
            && unit_reveals_invisibility(s, *vid, v)
    })
}

/// Whether a rival's unit is unseen by `scope` on the overland map: invisible by ability, unit
/// enchantment or a held item, and not revealed by a friendly unit with True Sight or Illusion
/// Immunity within vision range (T-897). Own units and the all-seeing scope are never hidden.
pub(crate) fn hidden_from(
    s: &GameState,
    scope: ViewScope,
    id: UnitId,
    u: &mysteries_core::state::Unit,
) -> bool {
    let ViewScope::Seat(me) = scope else {
        return false;
    };
    if u.owner
        .and_then(|w| s.wizards.get(&w))
        .is_some_and(|w| w.seat == me)
    {
        return false;
    }
    is_invisible(s, id, u) && !revealed_to(s, me, plane_of(&u.c), u.x, u.y)
}

/// A unit's overland draw priority (standard `core rule`): melee plus ranged attack,
/// at least 1; 50 for a transport; -1 for a unit with no owner. Priority 0 or less is not drawn.
pub(crate) fn draw_priority(s: &GameState, id: UnitId, u: &mysteries_core::state::Unit) -> i32 {
    if mysteries_core::transport::is_ship(s, id) {
        return 50;
    }
    let ruleset = s.ruleset();
    let attack = match u.c.get(ruleset.unit_type_key.as_str()) {
        Some(Value::Text(r)) => ruleset
            .unit_profiles
            .get(r)
            .map_or(0, |p| i32::from(p.melee) + i32::from(p.ranged)),
        _ => 0,
    };
    attack.max(1)
}

/// The map pieces of `scope` over `s`.
pub fn map_pieces(s: &GameState, scope: ViewScope) -> MapPieces {
    let piece = |id: u32, x: u16, y: u16, plane: u8, owner: Option<SeatId>| Piece {
        id,
        name: None,
        record: None,
        x,
        y,
        plane,
        mine: matches!((scope, owner), (ViewScope::Seat(me), Some(seat)) if me == seat),
    };
    let type_key = s.ruleset().unit_type_key.clone();
    let mut units: Vec<Piece> = Vec::new();
    // The rival unit to draw per tile: (priority, unit ID), highest priority first, lowest ID on
    // a tie (standard `core rule`).
    let mut tops: BTreeMap<(u8, u16, u16), (i32, u32)> = BTreeMap::new();
    for (id, u) in s.units.iter() {
        let plane = plane_of(&u.c);
        if !sees_tile(s, scope, plane, u.x, u.y) || hidden_from(s, scope, *id, u) {
            continue;
        }
        let owner = u.owner.and_then(|w| s.wizards.get(&w)).map(|w| w.seat);
        let p = piece(id.0, u.x, u.y, plane, owner);
        let typed = match u.c.get(type_key.as_str()) {
            Some(Value::Text(r)) if !type_key.is_empty() => Some(r.clone()),
            _ => None,
        };
        let record = if p.mine {
            typed
        } else {
            // A rival's unit competes for its tile; only the winner shows its type.
            if typed.is_some() {
                let prio = draw_priority(s, *id, u);
                if prio > 0 {
                    let top = tops.entry((plane, u.x, u.y)).or_insert((prio, id.0));
                    if prio > top.0 {
                        *top = (prio, id.0);
                    }
                }
            }
            None
        };
        units.push(Piece { record, ..p });
    }
    for p in units.iter_mut().filter(|p| !p.mine) {
        if tops
            .get(&(p.plane, p.x, p.y))
            .is_some_and(|&(_, id)| id == p.id)
        {
            if let Some(Value::Text(r)) = s
                .units
                .get(&UnitId(p.id))
                .and_then(|u| u.c.get(type_key.as_str()))
            {
                p.record = Some(r.clone());
            }
        }
    }
    let revealed_cities: BTreeSet<CityId> = ruleset_insight(s)
        .and_then(|(detect, awareness)| seat_insight(s, scope, detect, awareness))
        .map(|i| i.cities.into_iter().collect())
        .unwrap_or_default();
    let cities = s
        .cities
        .iter()
        .filter(|(id, c)| {
            revealed_cities.contains(id) || explored_tile(s, scope, plane_of(&c.c), c.x, c.y)
        })
        .map(|(id, c)| {
            // A city's owner is the wizard in its OWNER component; no owner, no seat.
            let owner = match c.c.get(OWNER) {
                Some(Value::Int(n)) => u32::try_from(*n).ok().map(WizardId),
                _ => None,
            };
            let seat = owner.and_then(|w| s.wizards.get(&w)).map(|w| w.seat);
            Piece {
                name: mysteries_core::cities::city_name(s, id.0),
                ..piece(id.0, c.x, c.y, plane_of(&c.c), seat)
            }
        })
        .collect();
    let sites = s
        .sites
        .iter()
        .filter(|(_, site)| explored_tile(s, scope, site.plane, site.x, site.y))
        .filter_map(|(id, site)| {
            let kind = site_kind(s, site)?;
            let record = match site.c.get(&s.ruleset().nodes.kind_key) {
                Some(Value::Text(k)) if !k.is_empty() => Some(k.clone()),
                _ => None,
            };
            let lair_type = match site
                .c
                .get(mysteries_rules_core::encounter_sites::LAIR_TYPE_KEY)
            {
                Some(Value::Text(t)) if !t.is_empty() => Some(t.clone()),
                _ => None,
            };
            let owner = match site.c.get(OWNER) {
                Some(Value::Int(n)) => u32::try_from(*n).ok().map(WizardId),
                _ => None,
            };
            let seat = owner.and_then(|w| s.wizards.get(&w)).map(|w| w.seat);
            Some(SitePiece {
                id: id.0,
                x: site.x,
                y: site.y,
                plane: site.plane,
                kind,
                record,
                lair_type,
                owner: seat.and_then(|q| u8::try_from(q.0).ok()),
                mine: matches!((scope, seat), (ViewScope::Seat(me), Some(q)) if me == q),
                cleared: mysteries_core::portal::is_cleared(site),
                warped: mysteries_core::node::is_warped(s, *id, site),
            })
        })
        .collect();
    MapPieces {
        units,
        cities,
        visible: visible_tiles(s, scope),
        sites,
        marks: tile_marks(s, scope),
    }
}

/// The roads, rivers, corruption and specials on the tiles `scope` has explored, in ascending
/// order (see [`MapPieces::marks`]). The square owner bits stay hidden.
fn tile_marks(s: &GameState, scope: ViewScope) -> Vec<(u32, u32, u32)> {
    (0..s.map.total_tiles())
        .filter_map(|index| {
            let flags = flags_of(s, scope, index).unwrap_or(0);
            let special = s.map.get(LayerKey::Special, index).unwrap_or(0);
            if flags == 0 && special == 0 {
                return None;
            }
            terrain_of(s, scope, index)?;
            Some((index, flags, special))
        })
        .collect()
}

/// The tile indices `scope` sees now, in ascending order (T-046c: a seat's view core keeps its
/// own visible list from the server, so the server sends this list with each batch).
pub fn visible_tiles(s: &GameState, scope: ViewScope) -> Vec<u32> {
    (0..s.map.total_tiles())
        .filter(|&index| match scope {
            ViewScope::All => true,
            ViewScope::Seat(seat) => u8::try_from(seat.0)
                .is_ok_and(|seat| s.map.fog(FogLayer::Visible, seat, index) == Some(1)),
        })
        .collect()
}

/// The shortest walking path a seat's unit may take to a tile, and its cost in half points
/// (T-043, design). The wire form of a preview.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "PathPreview.d.ts")
)]
pub struct PathPreview {
    pub path: Vec<TileRef>,
    pub cost: u32,
}

/// The path preview for `unit` to `(x, y)` on the unit's current plane, for `seat` (see `mysteries_core::units::path_preview`).
pub fn path_preview(
    s: &GameState,
    seat: SeatId,
    unit: UnitId,
    x: u16,
    y: u16,
) -> Option<PathPreview> {
    let plane = s
        .units
        .get(&unit)
        .map(mysteries_core::units::tile_of)
        .map_or(0, |t| t.plane);
    path_preview_to(s, seat, unit, plane, x, y)
}

/// The path preview for `unit` to `(plane, x, y)`, for `seat` (see `mysteries_core::units::path_preview`).
pub fn path_preview_to(
    s: &GameState,
    seat: SeatId,
    unit: UnitId,
    plane: u8,
    x: u16,
    y: u16,
) -> Option<PathPreview> {
    let to = TileRef { plane, x, y };
    mysteries_core::units::path_preview(s, seat, unit, to)
        .map(|(path, cost)| PathPreview { path, cost })
}

/// The path preview for a stack of `units` to `(x, y)` on the stack's current plane, for `seat`
/// (see `mysteries_core::units::stack_path_preview`).
pub fn stack_path_preview(
    s: &GameState,
    seat: SeatId,
    units: &[u32],
    x: u16,
    y: u16,
) -> Option<PathPreview> {
    let first = units.first().copied()?;
    let plane = s
        .units
        .get(&UnitId(first))
        .map(mysteries_core::units::tile_of)
        .map_or(0, |t| t.plane);
    stack_path_preview_to(s, seat, units, plane, x, y)
}

/// The path preview for a stack of `units` to `(plane, x, y)`, for `seat`
/// (see `mysteries_core::units::stack_path_preview`).
pub fn stack_path_preview_to(
    s: &GameState,
    seat: SeatId,
    units: &[u32],
    plane: u8,
    x: u16,
    y: u16,
) -> Option<PathPreview> {
    let to = TileRef { plane, x, y };
    mysteries_core::units::stack_path_preview(s, seat, units, to)
        .map(|(path, cost)| PathPreview { path, cost })
}

pub(crate) fn owns(scope: ViewScope, seat: SeatId) -> bool {
    match scope {
        ViewScope::All => true,
        ViewScope::Seat(own) => own == seat,
    }
}

/// Whether the scope can see a tile right now. Units and cities carry no plane yet, so they are
/// placed on plane 0 by the caller.
pub(crate) fn sees_tile(s: &GameState, scope: ViewScope, plane: u8, x: u16, y: u16) -> bool {
    match scope {
        ViewScope::All => true,
        ViewScope::Seat(seat) => {
            let Ok(seat) = u8::try_from(seat.0) else {
                return false;
            };
            s.map
                .index(TileRef { plane, x, y })
                .ok()
                .is_some_and(|i| s.map.fog(FogLayer::Visible, seat, i) == Some(1))
        }
    }
}

/// Whether the scope has explored or currently sees a tile (sites stay remembered once explored).
pub(crate) fn explored_tile(s: &GameState, scope: ViewScope, plane: u8, x: u16, y: u16) -> bool {
    match scope {
        ViewScope::All => true,
        ViewScope::Seat(seat) => {
            let Ok(seat) = u8::try_from(seat.0) else {
                return false;
            };
            s.map.index(TileRef { plane, x, y }).ok().is_some_and(|i| {
                s.map.fog(FogLayer::Visible, seat, i) == Some(1)
                    || s.map.fog(FogLayer::Explored, seat, i) == Some(1)
            })
        }
    }
}

pub(crate) fn terrain_of(s: &GameState, scope: ViewScope, index: u32) -> Option<u32> {
    match scope {
        ViewScope::All => s.map.get(LayerKey::Terrain, index),
        ViewScope::Seat(seat) => {
            let seat = u8::try_from(seat.0).ok()?;
            s.map.seen_terrain(seat, index).map(u32::from)
        }
    }
}

pub(crate) fn flags_of_raw(s: &GameState, index: u32) -> Option<u32> {
    use mysteries_map::flag::{CORRUPTED, ENCHANTED_ROAD, RIVER, ROAD};
    let shown = u32::from(ROAD | ENCHANTED_ROAD | CORRUPTED | RIVER);
    let flags = s.map.get(LayerKey::Flags, index).unwrap_or(0) & shown;
    (flags != 0).then_some(flags)
}

pub(crate) fn flags_of(s: &GameState, scope: ViewScope, index: u32) -> Option<u32> {
    terrain_of(s, scope, index)?;
    flags_of_raw(s, index)
}

/// One of the seat's units, as the seat's own play-test summary lists it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "SeatSummary.d.ts")
)]
pub struct UnitSummary {
    pub id: u32,
    pub plane: u8,
    pub x: u16,
    pub y: u16,
    /// Half movement points left this turn.
    pub moves_left: u16,
    #[cfg_attr(feature = "ts", ts(optional))]
    pub turn_order: Option<mysteries_core::units::Order>,
    #[cfg_attr(feature = "ts", ts(optional))]
    pub standing_order: Option<mysteries_core::units::Order>,
    /// The context actions the core would accept for this unit now (UI-07, T-106a), in panel order.
    /// Empty in a view core's summary, which cannot validate commands (see `seat_summary_with_actions`).
    pub actions: Vec<UnitAction>,
    /// Why a settler cannot found a city on this square (CTY-01), so the panel can say it on the
    /// order itself. Absent for every other unit, and where founding is allowed.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub build_blocker: Option<mysteries_core::Reject>,
    /// Whether this unit's record can found cities, regardless of moves left or tile legality.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub founds_city: Option<bool>,
}

/// A context action of the unit panel (UI-07): the one extra button a unit's grants and tile allow.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "SeatSummary.d.ts")
)]
#[serde(tag = "t")]
pub enum UnitAction {
    /// Found a city with a settler (`UnitFoundCity`).
    Build,
    /// Clean corrupted land (`UnitOrder` Purify).
    Purify,
    /// A spirit melds with the node it stands on (`Meld`).
    Meld,
    /// Engineers build a road on the square they stand on (`UnitOrder` BuildRoad).
    BuildRoad,
    /// Engineers automatically build roads between towns (`UnitOrder` AutoRoad).
    AutoRoad,
}

/// The actions the core accepts for the seat's unit, from the commands' own validation.
fn unit_actions(s: &GameState, seat: SeatId, unit: UnitId) -> Vec<UnitAction> {
    let tries = [
        (UnitAction::Build, Command::UnitFoundCity { unit: unit.0 }),
        (
            UnitAction::Purify,
            Command::UnitOrder {
                units: alloc::vec![unit.0],
                order: mysteries_core::units::Order::Purify,
            },
        ),
        (UnitAction::Meld, Command::Meld { unit: unit.0 }),
        (
            UnitAction::BuildRoad,
            Command::UnitOrder {
                units: alloc::vec![unit.0],
                order: mysteries_core::units::Order::BuildRoad,
            },
        ),
        (
            UnitAction::AutoRoad,
            Command::UnitOrder {
                units: alloc::vec![unit.0],
                order: mysteries_core::units::Order::AutoRoad,
            },
        ),
    ];
    tries
        .into_iter()
        .filter(|(_, cmd)| s.check_command(seat, cmd).is_ok())
        .map(|(action, _)| action)
        .collect()
}

/// What refuses a settler's city on the square it stands on: the square's own reasons only, so a
/// unit that is no settler, has no movement left or fights has none.
fn build_blocker(s: &GameState, seat: SeatId, unit: UnitId) -> Option<mysteries_core::Reject> {
    use mysteries_core::Reject::{FoundingBlocked, NotLand, TooCloseToCity};
    s.check_command(seat, &Command::UnitFoundCity { unit: unit.0 })
        .err()
        .filter(|r| matches!(r, FoundingBlocked(_) | NotLand(_) | TooCloseToCity(_)))
}

fn is_settler(s: &GameState, u: &mysteries_core::state::Unit) -> bool {
    let ruleset = s.ruleset();
    matches!(
        u.c.get(ruleset.unit_type_key.as_str()),
        Some(Value::Text(record))
            if ruleset.builds.get(record.as_str()).is_some_and(|spec| spec.founds_city)
    )
}

/// One of the seat's cities.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "SeatSummary.d.ts")
)]
pub struct CitySummary {
    pub id: u32,
    pub plane: u8,
    pub x: u16,
    pub y: u16,
}

/// The seat's own state in brief (design, T-151): its turn, its wizard and gold, its units with
/// their orders and its cities. Only the seat's own rows: foes are in `MapPieces`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "SeatSummary.d.ts")
)]
pub struct SeatSummary {
    pub seat: u32,
    pub turn: u32,
    /// The seat's wizard (the lowest ID), or none before its wizard is created.
    #[cfg_attr(feature = "ts", ts(optional))]
    pub wizard: Option<u32>,
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub gold: i64,
    /// The mana the seat's wizard holds (UI-01, T-106b); zero before the wizard exists.
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub mana: i64,
    /// How many planes the world has (1 or 2); the plane toggle needs two.
    pub planes: u8,
    /// The world's width and height in tiles (every plane has the same size): the map view's size
    /// comes from the game, not from the page (T-828).
    pub width: u16,
    pub height: u16,
    /// How many seats the game has (the wizards' distinct seats), so the page drives every local seat.
    pub seats: u8,
    pub units: Vec<UnitSummary>,
    pub cities: Vec<CitySummary>,
}

/// The seat's summary over `s` at `turn`. Reads the replica the seat's view core holds
/// (or the server's state); changes nothing. Its units list no context actions: those need the
/// core's command validation, which the small view build does not carry; see
/// [`seat_summary_with_actions`].
pub fn seat_summary(s: &GameState, seat: SeatId, turn: u32) -> SeatSummary {
    summary(s, seat, turn, |_| (Vec::new(), None))
}

/// The seat's summary with each unit's context actions (UI-07, T-106a): what the single-player game
/// session answers, since it holds the whole core.
pub fn seat_summary_with_actions(s: &GameState, seat: SeatId, turn: u32) -> SeatSummary {
    summary(s, seat, turn, |id| {
        (unit_actions(s, seat, id), build_blocker(s, seat, id))
    })
}

// Generic over the action lookup, so the view build's copy carries no command validation.
fn summary(
    s: &GameState,
    seat: SeatId,
    turn: u32,
    actions: impl Fn(UnitId) -> (Vec<UnitAction>, Option<mysteries_core::Reject>),
) -> SeatSummary {
    let own_wizard = |w: &WizardId| s.wizards.get(w).is_some_and(|wz| wz.seat == seat);
    let wizard = s
        .wizards
        .iter()
        .find(|(_, w)| w.seat == seat)
        .map(|(id, _)| id.0);
    let gold = s
        .wizards
        .iter()
        .filter(|(_, w)| w.seat == seat)
        .map(|(_, w)| w.gold)
        .sum::<i64>();
    let mana = s
        .wizards
        .iter()
        .filter(|(_, w)| w.seat == seat)
        .map(|(_, w)| w.mana)
        .sum::<i64>();
    let units = s
        .units
        .iter()
        .filter(|(_, u)| u.owner.as_ref().is_some_and(own_wizard))
        .map(|(id, u)| (id, u, actions(*id)))
        .map(|(id, u, (actions, build_blocker))| UnitSummary {
            id: id.0,
            plane: mysteries_core::units::tile_of(u).plane,
            x: u.x,
            y: u.y,
            moves_left: u.moves_left,
            turn_order: mysteries_core::units::turn_order(s, *id),
            standing_order: mysteries_core::units::standing_order(s, *id),
            actions,
            build_blocker,
            founds_city: is_settler(s, u).then_some(true),
        })
        .collect();
    let cities = s
        .cities
        .iter()
        .filter(|(_, c)| match c.c.get(OWNER) {
            Some(Value::Int(n)) => u32::try_from(*n)
                .ok()
                .map(WizardId)
                .is_some_and(|w| own_wizard(&w)),
            _ => false,
        })
        .map(|(id, c)| CitySummary {
            id: id.0,
            plane: plane_of(&c.c),
            x: c.x,
            y: c.y,
        })
        .collect();
    SeatSummary {
        seat: seat.0,
        turn,
        wizard,
        gold,
        mana,
        planes: u8::try_from(s.map.planes.len()).unwrap_or(u8::MAX),
        width: s.map.planes.first().map_or(0, |p| p.width),
        height: s.map.planes.first().map_or(0, |p| p.height),
        seats: {
            let mut seen: alloc::collections::BTreeSet<u32> = alloc::collections::BTreeSet::new();
            for (_, w) in s.wizards.iter() {
                seen.insert(w.seat.0);
            }
            u8::try_from(seen.len()).unwrap_or(u8::MAX)
        },
        units,
        cities,
    }
}

fn encode<T: Serialize>(value: &T) -> Vec<u8> {
    postcard::to_allocvec(value).expect("view rows and IDs encode")
}

fn decode<T: DeserializeOwned>(key: &[u8]) -> Option<T> {
    postcard::from_bytes(key).ok()
}

/// Whether a table holds positional rows (units, cities, sites): the rows that enter and leave
/// sight with the seat's fog.
pub(crate) fn is_positional(table: TableKey) -> bool {
    matches!(table, TableKey::Cities | TableKey::Units | TableKey::Sites)
}
