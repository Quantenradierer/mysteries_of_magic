//! The view-mode core of an online seat (T-046c, design, design): the seat's Worker holds the
//! seat's view, built from the server's snapshot and kept current by its batches, and answers the
//! map's `mapPieces` and `pathPreview` locally. The server stays the only authority: this core
//! applies what the server sends and runs no command.
//!
//! The view is a replica `GameState` with the seat's rows, the terrain the seat knows, its explored
//! and visible fog, and the online walking costs, so the answers come from the same
//! core functions the server uses (`mysteries_session::view`). Units, cities and paths are plane 0 only; the planes share its size (T-849).
//! Sites and decisions are not needed for these answers and are not kept.
//!
//! Frames are the server's `ServerMsg` MessagePack bytes (named fields, `t` tag). The fields this
//! core reads are declared here; the server's other fields are ignored.

use std::collections::BTreeMap;

use mysteries_core::ruleset::{RoadCosts, UnitMovement};
use mysteries_core::state::{
    Battle, City, Enchantment, GameState, Item, Site, TableKey, Unit, Wizard,
};
use mysteries_core::transport::{FORESTER, MOUNTAINEER};
use mysteries_core::units::WALKING;
use mysteries_map::path::IMPASSABLE;
use mysteries_map::{FogLayer, LayerKey, MapState, PlaneDef};
use mysteries_session::battle_view::{battle_view, legal_acts, BattleView, LegalActs};
use mysteries_session::filter::{ViewOp, ViewPatch};
use mysteries_session::u64_as_string;
use mysteries_session::view::{
    map_pieces, path_preview, path_preview_to, seat_summary, stack_path_preview,
    stack_path_preview_to, MapPieces, PathPreview, SeatSummary, ViewScope,
};
use mysteries_std::ids::{BattleId, CityId, EnchId, ItemId, SeatId, SiteId, UnitId, WizardId};
use serde::de::DeserializeOwned;
use serde::Deserialize;
use wasm_bindgen::prelude::*;

/// The online walking costs in half points for plain, forest and mountain. Copied from
/// `mysteries_persist`'s online ruleset; `tests/view_core.rs` in mysteries-server checks the two agree.
const WALKING_COSTS: [(u32, u32); 3] = [(0, 2), (1, 4), (2, 6)];

#[derive(Deserialize)]
#[serde(tag = "t")]
#[allow(clippy::large_enum_variant)]
enum Frame {
    Snapshot(SnapshotFrame),
    Batch(BatchFrame),
}

#[derive(Deserialize)]
struct SnapshotFrame {
    seat: u32,
    /// The game's turn at the snapshot.
    turn: u32,
    #[serde(with = "u64_as_string")]
    seq: u64,
    entities: Vec<(TableKey, Vec<u8>, Vec<u8>)>,
    terrain: Vec<(u32, u32)>,
    #[serde(default)]
    flags: Option<Vec<(u32, u32)>>,
    width: u16,
    height: u16,
    wrap_x: bool,
    wrap_y: bool,
    /// The number of planes (T-849); all share plane 0's size.
    planes: u8,
    visible: Vec<u32>,
    #[serde(default)]
    move_costs: Option<BTreeMap<String, Vec<u8>>>,
    #[serde(default)]
    road_costs: Option<(u8, u8)>,
    #[serde(default)]
    unit_type_key: Option<String>,
    #[serde(default)]
    unit_move_profiles: Option<BTreeMap<String, String>>,
    #[serde(default)]
    unit_move_capacities: Option<BTreeMap<String, u8>>,
    #[serde(default)]
    unit_terrain_abilities: Option<BTreeMap<String, Vec<String>>>,
    #[serde(default)]
    site_kind_key: Option<String>,
    #[serde(default)]
    node_kind: Option<String>,
    #[serde(default)]
    lair_kinds: Option<Vec<String>>,
    #[serde(default)]
    tower_kinds: Option<Vec<String>>,
    #[serde(default)]
    unit_abilities: Option<BTreeMap<String, Vec<String>>>,
    #[serde(default)]
    non_corporeal_ability: Option<String>,
    #[serde(default)]
    wind_walking_ability: Option<String>,
    #[serde(default)]
    pathfinding_ability: Option<String>,
    #[serde(default)]
    planar_travel_ability: Option<String>,
    #[serde(default)]
    enchant_rules: Option<BTreeMap<String, Vec<(String, i64)>>>,
    #[serde(default)]
    enchant_modifiers: Option<BTreeMap<String, Vec<(String, i64)>>>,
    #[serde(default)]
    enchant_abilities: Option<BTreeMap<String, Vec<String>>>,
    #[serde(default)]
    has_city_battles: bool,
}

#[derive(Deserialize)]
struct BatchFrame {
    #[serde(with = "u64_as_string")]
    seq: u64,
    patch: ViewPatch,
    visible: Vec<u32>,
    events: Vec<EventTurn>,
}

/// The one field of an event the view core reads: the turn it happened in.
#[derive(Deserialize)]
struct EventTurn {
    turn: u32,
}

/// One seat's view core: the replica state and the seq of the next batch it expects.
pub struct ViewCore {
    seat: SeatId,
    state: GameState,
    next_seq: u64,
    visible: Vec<u32>,
    /// The game's turn as the seat last heard it: the snapshot's, then each batch's events'.
    turn: u32,
}

impl ViewCore {
    /// The view of a snapshot frame. Errors name the first thing the frame gets wrong.
    pub fn from_snapshot(frame: &[u8]) -> Result<Self, String> {
        let Frame::Snapshot(snap) = decode_frame(frame)? else {
            return Err("the first frame is not a snapshot".into());
        };
        let seat = SeatId(snap.seat);
        // Fog slots are per seat and the replica holds only this seat's slot.
        let slots = u8::try_from(snap.seat)
            .ok()
            .and_then(|s| s.checked_add(1))
            .ok_or("the seat has no fog slot")?;
        // `new` makes the meta row the core reads; the seed is not used by any answer here.
        let mut state = GameState::new(0, snap.width, snap.height);
        if snap.has_city_battles {
            state
                .battle_rules_mut()
                .set_city(Some(mysteries_core::battle::CityBattle {
                    block_x: 4,
                    block_y: 4,
                    block_size: 3,
                    walls: String::new(),
                    wall_defence: 3,
                    city_defence: 3,
                    breach_pct: 50,
                    breach_ranged_pct: 25,
                }));
        }
        state.battle_rules_mut().register_act_check(
            mysteries_core::battle::ACT_CHECK_RULE,
            mysteries_rules_core::combat::act_check,
        );
        state.map = MapState::with_seats(
            (0..snap.planes.max(1))
                .map(|id| PlaneDef {
                    id,
                    key: format!("test:plane/{id}"),
                    width: snap.width,
                    height: snap.height,
                    wrap_x: snap.wrap_x,
                    wrap_y: snap.wrap_y,
                    temporary: false,
                })
                .collect(),
            slots,
        )
        .map_err(|_| "the map write failed")?;
        if let Some(move_costs) = snap.move_costs.as_ref().filter(|m| !m.is_empty()) {
            for (profile, row) in move_costs {
                for (terrain, &cost) in row.iter().enumerate() {
                    if cost != IMPASSABLE {
                        if let Ok(code) = u8::try_from(terrain) {
                            state.ruleset_mut().move_costs.set(profile, code, cost);
                        }
                    }
                }
            }
        } else {
            for (tile, cost) in WALKING_COSTS {
                state
                    .ruleset_mut()
                    .move_costs
                    .set(WALKING, tile as u8, cost as u8);
            }
        }
        state.ruleset_mut().road_costs = snap
            .road_costs
            .map(|(road, enchanted)| RoadCosts { road, enchanted });
        if let Some(key) = snap.unit_type_key.filter(|k| !k.is_empty()) {
            state.ruleset_mut().unit_type_key = key;
        }
        if let Some(profiles) = snap.unit_move_profiles {
            for (record, profile) in profiles {
                state.ruleset_mut().unit_movement.insert(
                    record,
                    UnitMovement {
                        profile,
                        capacity: 0,
                        moves: None,
                    },
                );
            }
        }
        if let Some(capacities) = snap.unit_move_capacities {
            for (record, capacity) in capacities {
                let entry = state
                    .ruleset_mut()
                    .unit_movement
                    .entry(record)
                    .or_insert_with(|| UnitMovement {
                        profile: String::from(WALKING),
                        capacity: 0,
                        moves: None,
                    });
                entry.capacity = capacity;
            }
        }
        // An undead settler founds no city: the replica refuses the order as the host does.
        state.ruleset_mut().undead_ability = String::from("core:ability/undead");
        state.ruleset_mut().granted_abilities_key = String::from("core:component/abilities");
        if let Some(abilities) = snap.unit_terrain_abilities.filter(|a| !a.is_empty()) {
            let ruleset = state.ruleset_mut();
            ruleset.forester_ability = String::from(FORESTER);
            ruleset.mountaineer_ability = String::from(MOUNTAINEER);
            ruleset.unit_abilities = abilities;
        }
        if let Some(abilities) = snap.unit_abilities.filter(|a| !a.is_empty()) {
            let ruleset = state.ruleset_mut();
            for (record, list) in abilities {
                let entry = ruleset.unit_abilities.entry(record).or_default();
                for ab in list {
                    if !entry.contains(&ab) {
                        entry.push(ab);
                    }
                }
            }
        }
        if let Some(ability) = snap.non_corporeal_ability.filter(|a| !a.is_empty()) {
            state.ruleset_mut().non_corporeal_ability = ability;
        }
        if let Some(ability) = snap.wind_walking_ability.filter(|a| !a.is_empty()) {
            state.ruleset_mut().wind_walking_ability = ability;
        }
        if let Some(ability) = snap.pathfinding_ability.filter(|a| !a.is_empty()) {
            state.ruleset_mut().pathfinding_ability = ability;
        }
        if let Some(ability) = snap.planar_travel_ability.filter(|a| !a.is_empty()) {
            state.ruleset_mut().planar_travel_ability = ability;
        }
        if let Some(rules) = snap.enchant_rules.filter(|r| !r.is_empty()) {
            state.ruleset_mut().enchant_rules = rules;
        }
        if let Some(modifiers) = snap.enchant_modifiers.filter(|m| !m.is_empty()) {
            state.ruleset_mut().enchant_modifiers = modifiers
                .into_iter()
                .map(|(k, v)| {
                    (
                        k,
                        v.into_iter()
                            .map(|(stat, amount)| mysteries_core::ruleset::EnchantBonus {
                                stat,
                                amount,
                            })
                            .collect(),
                    )
                })
                .collect();
        }
        if let Some(abilities) = snap.enchant_abilities.filter(|a| !a.is_empty()) {
            state.ruleset_mut().enchant_abilities = abilities;
        }
        {
            let ruleset = state.ruleset_mut();
            if let Some(key) = snap.site_kind_key.filter(|k| !k.is_empty()) {
                ruleset.nodes.kind_key = key.clone();
                ruleset.founding.kind_key = key;
            }
            if let Some(kind) = snap.node_kind.filter(|k| !k.is_empty()) {
                ruleset.nodes.kind = kind;
                ruleset.founding.node = ruleset.nodes.kind.clone();
            }
            if let Some(lairs) = snap.lair_kinds {
                ruleset.founding.lairs = lairs.into_iter().collect();
            }
            if let Some(towers) = snap.tower_kinds {
                ruleset.founding.towers = towers.into_iter().collect();
            }
        }
        let mut core = Self {
            seat,
            state,
            next_seq: snap.seq,
            visible: Vec::new(),
            turn: snap.turn,
        };
        for (table, key, row) in &snap.entities {
            core.put(*table, key, row)?;
        }
        for (index, value) in &snap.terrain {
            core.set_tile(*index, Some(*value))?;
        }
        if let Some(flags) = &snap.flags {
            for (index, value) in flags {
                core.set_tile_flags(*index, Some(*value))?;
            }
        }
        core.set_visible(snap.visible)?;
        Ok(core)
    }

    /// Applies one batch frame. A batch out of sequence is refused and changes nothing.
    pub fn apply(&mut self, frame: &[u8]) -> Result<(), String> {
        let Frame::Batch(batch) = decode_frame(frame)? else {
            return Err("the frame is not a batch".into());
        };
        if batch.seq != self.next_seq {
            return Err(format!(
                "batch {} is out of sequence, expected {}",
                batch.seq, self.next_seq
            ));
        }
        let saved = self.state.clone();
        for op in &batch.patch.ops {
            let step = match op {
                ViewOp::Put { table, key, row } => self.put(*table, key, row),
                ViewOp::Remove { table, key } => self.remove(*table, key),
                ViewOp::Tile { index, value } => self.set_tile(*index, *value),
                ViewOp::TileFlags { index, value } => self.set_tile_flags(*index, *value),
            };
            if let Err(err) = step {
                self.state = saved;
                return Err(err);
            }
        }
        if let Err(err) = self.set_visible(batch.visible) {
            self.state = saved;
            return Err(err);
        }
        if let Some(turn) = batch.events.iter().map(|e| e.turn).max() {
            self.turn = self.turn.max(turn);
        }
        self.next_seq += 1;
        Ok(())
    }

    /// The seat's units, cities and visible tiles (the same answer as `mysteries_session::view`).
    pub fn map_pieces(&self) -> MapPieces {
        map_pieces(&self.state, ViewScope::Seat(self.seat))
    }

    /// The seat's path for `unit` to a tile and its cost, or `None` (the same answer as the server).
    pub fn path_preview(&self, unit: u32, x: u16, y: u16) -> Option<PathPreview> {
        path_preview(&self.state, self.seat, UnitId(unit), x, y)
    }

    /// The seat's path for `unit` to `(plane, x, y)` and its cost, or `None`.
    pub fn path_preview_to(&self, unit: u32, plane: u8, x: u16, y: u16) -> Option<PathPreview> {
        path_preview_to(&self.state, self.seat, UnitId(unit), plane, x, y)
    }

    /// The seat's path for a stack of `units` to a tile and its cost, or `None`.
    pub fn stack_path_preview(&self, units: &[u32], x: u16, y: u16) -> Option<PathPreview> {
        stack_path_preview(&self.state, self.seat, units, x, y)
    }

    /// The seat's path for a stack of `units` to `(plane, x, y)` and its cost, or `None`.
    pub fn stack_path_preview_to(
        &self,
        units: &[u32],
        plane: u8,
        x: u16,
        y: u16,
    ) -> Option<PathPreview> {
        stack_path_preview_to(&self.state, self.seat, units, plane, x, y)
    }

    /// The battle the seat leads a side of, or `None` (the same answer as the server, T-046b).
    pub fn battle_view(&self) -> Option<BattleView> {
        battle_view(&self.state, self.seat)
    }

    /// The seat's own state in brief: turn, wizard and gold, units and cities.
    pub fn seat_summary(&self) -> SeatSummary {
        seat_summary(&self.state, self.seat, self.turn)
    }

    /// The seat's legal battle acts and movable units, from the core's own checks.
    pub fn legal_acts(&self) -> LegalActs {
        legal_acts(&self.state, self.seat)
    }

    fn put(&mut self, table: TableKey, key: &[u8], row: &[u8]) -> Result<(), String> {
        match table {
            TableKey::Wizards => {
                self.state
                    .wizards
                    .insert(de::<WizardId>(key)?, de::<Wizard>(row)?);
            }
            TableKey::Cities => {
                self.state
                    .cities
                    .insert(de::<CityId>(key)?, de::<City>(row)?);
            }
            TableKey::Units => {
                self.state
                    .units
                    .insert(de::<UnitId>(key)?, de::<Unit>(row)?);
            }
            TableKey::Battles => {
                self.state
                    .battles
                    .insert(de::<BattleId>(key)?, de::<Battle>(row)?);
            }
            TableKey::Sites => {
                self.state
                    .sites
                    .insert(de::<SiteId>(key)?, de::<Site>(row)?);
            }
            TableKey::Items => {
                self.state
                    .items
                    .insert(de::<ItemId>(key)?, de::<Item>(row)?);
            }
            TableKey::Enchantments => {
                self.state
                    .enchantments
                    .insert(de::<EnchId>(key)?, de::<Enchantment>(row)?);
            }
            TableKey::Decisions => {}
            _ => return Err(String::from("table is not in a seat view")),
        }
        Ok(())
    }

    fn remove(&mut self, table: TableKey, key: &[u8]) -> Result<(), String> {
        match table {
            TableKey::Wizards => {
                self.state.wizards.remove(&de::<WizardId>(key)?);
            }
            TableKey::Cities => {
                self.state.cities.remove(&de::<CityId>(key)?);
            }
            TableKey::Units => {
                self.state.units.remove(&de::<UnitId>(key)?);
            }
            TableKey::Battles => {
                self.state.battles.remove(&de::<BattleId>(key)?);
            }
            TableKey::Sites => {
                self.state.sites.remove(&de::<SiteId>(key)?);
            }
            TableKey::Items => {
                self.state.items.remove(&de::<ItemId>(key)?);
            }
            TableKey::Enchantments => {
                self.state.enchantments.remove(&de::<EnchId>(key)?);
            }
            TableKey::Decisions => {}
            _ => return Err(String::from("table is not in a seat view")),
        }
        Ok(())
    }

    /// The terrain the seat knows of a tile, which makes the tile explored; `None` forgets it.
    fn set_tile(&mut self, index: u32, value: Option<u32>) -> Result<(), String> {
        let seat = u8::try_from(self.seat.0).map_err(|_| "the seat has no fog slot")?;
        let (terrain, explored) = match value {
            Some(v) => (v, 1),
            None => (0, 0),
        };
        self.state
            .map
            .write(LayerKey::Terrain, index, terrain)
            .map_err(|_| "the map write failed")?;
        self.state
            .map
            .write_fog(FogLayer::Explored, seat, index, explored)
            .map_err(|_| "the map write failed")?;
        Ok(())
    }

    fn set_tile_flags(&mut self, index: u32, value: Option<u32>) -> Result<(), String> {
        self.state
            .map
            .write(LayerKey::Flags, index, value.unwrap_or(0))
            .map_err(|_| "the map write failed")?;
        Ok(())
    }

    /// Replaces the visible tiles with the server's list.
    fn set_visible(&mut self, visible: Vec<u32>) -> Result<(), String> {
        let seat = u8::try_from(self.seat.0).map_err(|_| "the seat has no fog slot")?;
        for &index in &self.visible {
            self.state
                .map
                .write_fog(FogLayer::Visible, seat, index, 0)
                .map_err(|_| "the map write failed")?;
        }
        for &index in &visible {
            self.state
                .map
                .write_fog(FogLayer::Visible, seat, index, 1)
                .map_err(|_| "the map write failed")?;
        }
        self.visible = visible;
        Ok(())
    }
}

fn decode_frame(frame: &[u8]) -> Result<Frame, String> {
    rmp_serde::from_slice(frame).map_err(|_| String::from("bad server frame"))
}

fn de<T: DeserializeOwned>(bytes: &[u8]) -> Result<T, String> {
    postcard::from_bytes(bytes).map_err(|_| String::from("bad row or key"))
}

/// The view core as the Worker holds it. Answers are MessagePack bytes; a missing path is nil.
#[wasm_bindgen]
pub struct ViewHandle {
    core: ViewCore,
}

#[wasm_bindgen]
impl ViewHandle {
    /// Builds the seat's view from a snapshot frame (the server's first frame to a seat).
    #[wasm_bindgen(js_name = fromSnapshot)]
    pub fn from_snapshot(frame: &[u8]) -> Result<ViewHandle, JsError> {
        ViewCore::from_snapshot(frame)
            .map(|core| ViewHandle { core })
            .map_err(|e| JsError::new(&e))
    }

    /// Applies a batch frame. Throws, and keeps the view, when the batch is out of sequence.
    pub fn apply(&mut self, frame: &[u8]) -> Result<(), JsError> {
        self.core.apply(frame).map_err(|e| JsError::new(&e))
    }

    /// MessagePack `MapPieces`: the seat's units, cities and visible tiles.
    #[wasm_bindgen(js_name = mapPieces)]
    pub fn map_pieces(&self) -> Vec<u8> {
        rmp_serde::to_vec_named(&self.core.map_pieces()).expect("map pieces serialise")
    }

    /// MessagePack `PathPreview`, or nil when the seat has no path to the tile.
    #[wasm_bindgen(js_name = pathPreview)]
    pub fn path_preview(&self, unit: u32, x: u16, y: u16) -> Vec<u8> {
        rmp_serde::to_vec_named(&self.core.path_preview(unit, x, y))
            .expect("a path preview serialises")
    }

    /// MessagePack `PathPreview` to `(plane, x, y)`, or nil when the seat has no path.
    #[wasm_bindgen(js_name = pathPreviewTo)]
    pub fn path_preview_to(&self, unit: u32, plane: u8, x: u16, y: u16) -> Vec<u8> {
        rmp_serde::to_vec_named(&self.core.path_preview_to(unit, plane, x, y))
            .expect("a path preview serialises")
    }

    /// MessagePack `PathPreview` for a stack of units, or nil when the seat has no path.
    #[wasm_bindgen(js_name = stackPathPreview)]
    pub fn stack_path_preview(&self, units: &[u32], x: u16, y: u16) -> Vec<u8> {
        rmp_serde::to_vec_named(&self.core.stack_path_preview(units, x, y))
            .expect("a stack path preview serialises")
    }

    /// MessagePack `PathPreview` for a stack of units to `(plane, x, y)`, or nil when no path.
    #[wasm_bindgen(js_name = stackPathPreviewTo)]
    pub fn stack_path_preview_to(&self, units: &[u32], plane: u8, x: u16, y: u16) -> Vec<u8> {
        rmp_serde::to_vec_named(&self.core.stack_path_preview_to(units, plane, x, y))
            .expect("a stack path preview serialises")
    }

    /// MessagePack `BattleView` of the battle the seat leads a side of, or nil (T-046b).
    #[wasm_bindgen(js_name = battleView)]
    pub fn battle_view(&self) -> Vec<u8> {
        rmp_serde::to_vec_named(&self.core.battle_view()).expect("a battle view serialises")
    }

    /// MessagePack `SeatSummary` for `seat`, which must be this view's seat.
    #[wasm_bindgen(js_name = seatSummary)]
    pub fn seat_summary(&self, seat: u32) -> Result<Vec<u8>, JsError> {
        if seat != self.core.seat.0 {
            return Err(JsError::new("this view is for another seat"));
        }
        Ok(rmp_serde::to_vec_named(&self.core.seat_summary()).expect("a seat summary serialises"))
    }

    /// MessagePack `LegalActs` for `seat`, which must be this view's seat.
    #[wasm_bindgen(js_name = legalActs)]
    pub fn legal_acts(&self, seat: u32) -> Result<Vec<u8>, JsError> {
        if seat != self.core.seat.0 {
            return Err(JsError::new("this view is for another seat"));
        }
        Ok(rmp_serde::to_vec_named(&self.core.legal_acts()).expect("legal acts serialise"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use mysteries_core::state::{Components, Unit};
    use serde::Serialize;

    #[derive(Serialize)]
    struct TestSnapshotMsg {
        t: &'static str,
        seat: u32,
        turn: u32,
        seq: &'static str,
        entities: Vec<(TableKey, Vec<u8>, Vec<u8>)>,
        terrain: Vec<(u32, u32)>,
        width: u16,
        height: u16,
        wrap_x: bool,
        wrap_y: bool,
        planes: u8,
        visible: Vec<u32>,
        move_costs: Option<BTreeMap<String, Vec<u8>>>,
        road_costs: Option<(u8, u8)>,
    }

    fn unit_snapshot(
        move_costs: Option<BTreeMap<String, Vec<u8>>>,
        road_costs: Option<(u8, u8)>,
        terrains: Vec<(u32, u32)>,
    ) -> ViewCore {
        use mysteries_core::state::SeatController;
        use mysteries_core::Command;

        let mut tmp = GameState::new(1, 5, 5);
        tmp.apply(&Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        tmp.apply(&Command::CreateWizard { seat: SeatId(0) })
            .unwrap();
        let (&wizard_id, wizard) = tmp.wizards.iter().next().unwrap();
        let wizard = wizard.clone();
        let unit_id = UnitId(1);
        let unit = Unit {
            owner: Some(wizard_id),
            x: 1,
            y: 1,
            moves_left: 2,
            c: Components::new(),
        };
        let mut visible: Vec<u32> = terrains.iter().map(|(i, _)| *i).collect();
        visible.sort_unstable();
        visible.dedup();
        let frame = rmp_serde::to_vec_named(&TestSnapshotMsg {
            t: "Snapshot",
            seat: 0,
            turn: 1,
            seq: "1",
            entities: vec![
                (
                    TableKey::Wizards,
                    postcard::to_allocvec(&wizard_id).unwrap(),
                    postcard::to_allocvec(&wizard).unwrap(),
                ),
                (
                    TableKey::Units,
                    postcard::to_allocvec(&unit_id).unwrap(),
                    postcard::to_allocvec(&unit).unwrap(),
                ),
            ],
            terrain: terrains,
            width: 5,
            height: 5,
            wrap_x: false,
            wrap_y: false,
            planes: 1,
            visible,
            move_costs,
            road_costs,
        })
        .unwrap();
        ViewCore::from_snapshot(&frame).expect("snapshot decodes")
    }

    #[test]
    fn t949_view_core_installs_snapshot_move_costs_for_every_walkable_terrain() {
        let mut row = vec![IMPASSABLE; 256];
        // Sorted Core-like codes: 0 desert(2), 1 forest(4), 2 grassland(2), 3 hills(4),
        // 4 mountains(6), 5 ocean(IMPASSABLE), 9 tundra(4).
        let walkable = [(0u8, 2u8), (1, 4), (2, 2), (3, 4), (4, 6), (9, 4)];
        for (code, cost) in walkable {
            row[usize::from(code)] = cost;
        }
        let mut table = BTreeMap::new();
        table.insert(WALKING.to_string(), row);

        for (code, expected) in walkable {
            let core = unit_snapshot(
                Some(table.clone()),
                Some((1, 0)),
                vec![(6, 2), (7, u32::from(code))],
            );
            let preview = core
                .path_preview(1, 2, 1)
                .unwrap_or_else(|| panic!("terrain code {code} should be walkable"));
            assert_eq!(preview.cost, u32::from(expected), "terrain code {code}");
        }

        let ocean_core = unit_snapshot(Some(table), Some((1, 0)), vec![(6, 2), (7, 5)]);
        assert!(
            ocean_core.path_preview(1, 2, 1).is_none(),
            "ocean code 5 must stay impassable for walking"
        );
    }

    #[test]
    fn t949_view_core_falls_back_to_slice_costs_when_snapshot_move_costs_empty() {
        let core = unit_snapshot(None, None, vec![(6, 0), (7, 2)]);
        let preview = core
            .path_preview(1, 2, 1)
            .expect("slice mountain code 2 reachable via fallback");
        assert_eq!(preview.cost, 6);
    }

    #[test]
    fn t957_view_core_uses_unit_profiles_and_abilities_on_lunarius_and_ocean() {
        use mysteries_core::state::SeatController;
        use mysteries_core::transport::{FLYING, MOUNTAINEER};
        use mysteries_core::units::PLANE;
        use mysteries_core::Command;
        use mysteries_std::value::Value;

        #[derive(Serialize)]
        struct ExtendedSnapshotMsg {
            t: &'static str,
            seat: u32,
            turn: u32,
            seq: &'static str,
            entities: Vec<(TableKey, Vec<u8>, Vec<u8>)>,
            terrain: Vec<(u32, u32)>,
            width: u16,
            height: u16,
            wrap_x: bool,
            wrap_y: bool,
            planes: u8,
            visible: Vec<u32>,
            move_costs: Option<BTreeMap<String, Vec<u8>>>,
            road_costs: Option<(u8, u8)>,
            unit_type_key: Option<String>,
            unit_move_profiles: Option<BTreeMap<String, String>>,
            unit_terrain_abilities: Option<BTreeMap<String, Vec<String>>>,
        }

        let mut tmp = GameState::new(1, 5, 5);
        tmp.apply(&Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        tmp.apply(&Command::CreateWizard { seat: SeatId(0) })
            .unwrap();
        let (&wizard_id, wizard) = tmp.wizards.iter().next().unwrap();
        let wizard = wizard.clone();

        let mut c_fly = Components::new();
        c_fly.insert(
            "core:component/unit-type".into(),
            Value::Text("core:unit/drakes-spearmen".into()),
        );
        let fly_id = UnitId(1);
        let flyer = Unit {
            owner: Some(wizard_id),
            x: 1,
            y: 1,
            moves_left: 4,
            c: c_fly,
        };

        let mut c_dwarf = Components::new();
        c_dwarf.insert(
            "core:component/unit-type".into(),
            Value::Text("core:unit/dwarves-swordsmen".into()),
        );
        c_dwarf.insert(PLANE.into(), Value::Int(1));
        let dwarf_id = UnitId(2);
        let dwarf = Unit {
            owner: Some(wizard_id),
            x: 1,
            y: 1,
            moves_left: 2,
            c: c_dwarf,
        };

        let mut walk_row = vec![IMPASSABLE; 256];
        walk_row[0] = 2; // grass
        walk_row[1] = 6; // mountain
        let mut mnt_row = walk_row.clone();
        mnt_row[1] = 2; // mountaineer pays 2 on mountain
        let mut fly_row = vec![2; 256];
        fly_row[2] = 2; // flying pays 2 on ocean

        let mut move_costs = BTreeMap::new();
        move_costs.insert(WALKING.to_string(), walk_row);
        move_costs.insert(MOUNTAINEER.to_string(), mnt_row);
        move_costs.insert(FLYING.to_string(), fly_row);

        let mut unit_move_profiles = BTreeMap::new();
        unit_move_profiles.insert("core:unit/drakes-spearmen".into(), FLYING.into());

        let mut unit_terrain_abilities = BTreeMap::new();
        unit_terrain_abilities.insert(
            "core:unit/dwarves-swordsmen".into(),
            vec![MOUNTAINEER.into()],
        );

        // Plane 0: (1,1)=6 grass, (2,1)=7 ocean(2). Plane 1: (1,1)=31 grass, (2,1)=32 mountain(1).
        let terrain = vec![(6, 0), (7, 2), (31, 0), (32, 1)];
        let visible = vec![6, 7, 31, 32];
        let frame = rmp_serde::to_vec_named(&ExtendedSnapshotMsg {
            t: "Snapshot",
            seat: 0,
            turn: 1,
            seq: "1",
            entities: vec![
                (
                    TableKey::Wizards,
                    postcard::to_allocvec(&wizard_id).unwrap(),
                    postcard::to_allocvec(&wizard).unwrap(),
                ),
                (
                    TableKey::Units,
                    postcard::to_allocvec(&fly_id).unwrap(),
                    postcard::to_allocvec(&flyer).unwrap(),
                ),
                (
                    TableKey::Units,
                    postcard::to_allocvec(&dwarf_id).unwrap(),
                    postcard::to_allocvec(&dwarf).unwrap(),
                ),
            ],
            terrain,
            width: 5,
            height: 5,
            wrap_x: false,
            wrap_y: false,
            planes: 2,
            visible,
            move_costs: Some(move_costs),
            road_costs: Some((1, 0)),
            unit_type_key: Some("core:component/unit-type".into()),
            unit_move_profiles: Some(unit_move_profiles),
            unit_terrain_abilities: Some(unit_terrain_abilities),
        })
        .unwrap();

        let core = ViewCore::from_snapshot(&frame).expect("snapshot decodes");
        assert_eq!(core.path_preview(1, 2, 1).map(|p| p.cost), Some(2));
        assert_eq!(core.path_preview(2, 2, 1).map(|p| p.cost), Some(2));
    }

    #[test]
    fn non_corporeal_unit_previews_path_across_ocean() {
        use mysteries_core::state::SeatController;
        use mysteries_core::transport::FLYING;
        use mysteries_core::Command;
        use mysteries_std::value::Value;

        #[derive(Serialize)]
        struct NonCorporealSnapshotMsg {
            t: &'static str,
            seat: u32,
            turn: u32,
            seq: &'static str,
            entities: Vec<(TableKey, Vec<u8>, Vec<u8>)>,
            terrain: Vec<(u32, u32)>,
            width: u16,
            height: u16,
            wrap_x: bool,
            wrap_y: bool,
            planes: u8,
            visible: Vec<u32>,
            move_costs: Option<BTreeMap<String, Vec<u8>>>,
            unit_type_key: Option<String>,
            unit_abilities: Option<BTreeMap<String, Vec<String>>>,
            non_corporeal_ability: Option<String>,
        }

        let mut tmp = GameState::new(1, 5, 5);
        tmp.apply(&Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        tmp.apply(&Command::CreateWizard { seat: SeatId(0) })
            .unwrap();
        let (&wizard_id, wizard) = tmp.wizards.iter().next().unwrap();
        let wizard = wizard.clone();

        let mut c_spirit = Components::new();
        c_spirit.insert(
            "core:component/unit-type".into(),
            Value::Text("core:unit/magic-spirit".into()),
        );
        let spirit_id = UnitId(1);
        let spirit = Unit {
            owner: Some(wizard_id),
            x: 1,
            y: 1,
            moves_left: 4,
            c: c_spirit,
        };

        let mut walk_row = vec![IMPASSABLE; 256];
        walk_row[0] = 2; // grass
        let mut fly_row = vec![2; 256];
        fly_row[2] = 2; // ocean

        let mut move_costs = BTreeMap::new();
        move_costs.insert(WALKING.to_string(), walk_row);
        move_costs.insert(FLYING.to_string(), fly_row);

        let mut unit_abilities = BTreeMap::new();
        unit_abilities.insert(
            "core:unit/magic-spirit".into(),
            vec!["core:ability/non-corporeal".into()],
        );

        let frame = rmp_serde::to_vec_named(&NonCorporealSnapshotMsg {
            t: "Snapshot",
            seat: 0,
            turn: 1,
            seq: "1",
            entities: vec![
                (
                    TableKey::Wizards,
                    postcard::to_allocvec(&wizard_id).unwrap(),
                    postcard::to_allocvec(&wizard).unwrap(),
                ),
                (
                    TableKey::Units,
                    postcard::to_allocvec(&spirit_id).unwrap(),
                    postcard::to_allocvec(&spirit).unwrap(),
                ),
            ],
            terrain: vec![(6, 0), (7, 2)],
            width: 5,
            height: 5,
            wrap_x: false,
            wrap_y: false,
            planes: 1,
            visible: vec![6, 7],
            move_costs: Some(move_costs),
            unit_type_key: Some("core:component/unit-type".into()),
            unit_abilities: Some(unit_abilities),
            non_corporeal_ability: Some("core:ability/non-corporeal".into()),
        })
        .unwrap();

        let core = ViewCore::from_snapshot(&frame).expect("snapshot decodes");
        let preview = core
            .path_preview(1, 2, 1)
            .expect("non-corporeal unit must preview path onto ocean");
        assert_eq!(preview.cost, 2);
    }

    #[test]
    fn water_walking_enchantment_allows_land_unit_to_preview_ocean_path() {
        use mysteries_core::state::{SeatController, TargetRef};
        use mysteries_core::transport::SWIMMING;
        use mysteries_core::Command;

        #[derive(Serialize)]
        struct WaterWalkingSnapshotMsg {
            t: &'static str,
            seat: u32,
            turn: u32,
            seq: &'static str,
            entities: Vec<(TableKey, Vec<u8>, Vec<u8>)>,
            terrain: Vec<(u32, u32)>,
            width: u16,
            height: u16,
            wrap_x: bool,
            wrap_y: bool,
            planes: u8,
            visible: Vec<u32>,
            move_costs: Option<BTreeMap<String, Vec<u8>>>,
            enchant_rules: Option<BTreeMap<String, Vec<(String, i64)>>>,
        }

        let mut tmp = GameState::new(1, 5, 5);
        tmp.apply(&Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        tmp.apply(&Command::CreateWizard { seat: SeatId(0) })
            .unwrap();
        let (&wizard_id, wizard) = tmp.wizards.iter().next().unwrap();
        let wizard = wizard.clone();

        let unit_id = UnitId(1);
        let unit = Unit {
            owner: Some(wizard_id),
            x: 1,
            y: 1,
            moves_left: 4,
            c: Components::new(),
        };
        let ench_id = EnchId(10);
        let ench = Enchantment {
            caster: wizard_id,
            target: TargetRef::Unit(unit_id),
            record: "core:spell/water-walking".into(),
            upkeep: 1,
            cost: 0,
        };

        let mut walk_row = vec![IMPASSABLE; 256];
        walk_row[0] = 2; // grass
        let mut swim_row = vec![IMPASSABLE; 256];
        swim_row[0] = 2;
        swim_row[2] = 2; // ocean

        let mut move_costs = BTreeMap::new();
        move_costs.insert(WALKING.to_string(), walk_row);
        move_costs.insert(SWIMMING.to_string(), swim_row);

        let mut enchant_rules = BTreeMap::new();
        enchant_rules.insert(
            "core:spell/water-walking".to_string(),
            vec![("unit:swimming".to_string(), 1)],
        );

        let frame = rmp_serde::to_vec_named(&WaterWalkingSnapshotMsg {
            t: "Snapshot",
            seat: 0,
            turn: 1,
            seq: "1",
            entities: vec![
                (
                    TableKey::Wizards,
                    postcard::to_allocvec(&wizard_id).unwrap(),
                    postcard::to_allocvec(&wizard).unwrap(),
                ),
                (
                    TableKey::Units,
                    postcard::to_allocvec(&unit_id).unwrap(),
                    postcard::to_allocvec(&unit).unwrap(),
                ),
                (
                    TableKey::Enchantments,
                    postcard::to_allocvec(&ench_id).unwrap(),
                    postcard::to_allocvec(&ench).unwrap(),
                ),
            ],
            terrain: vec![(6, 0), (7, 2)],
            width: 5,
            height: 5,
            wrap_x: false,
            wrap_y: false,
            planes: 1,
            visible: vec![6, 7],
            move_costs: Some(move_costs),
            enchant_rules: Some(enchant_rules),
        })
        .unwrap();

        let core = ViewCore::from_snapshot(&frame).expect("snapshot decodes");
        let preview = core
            .path_preview(1, 2, 1)
            .expect("water-walking unit must preview path onto ocean");
        assert_eq!(preview.cost, 2);
    }

    #[test]
    fn items_put_and_remove_in_batch_succeed() {
        #[derive(Serialize)]
        struct BatchMsg {
            t: &'static str,
            seq: &'static str,
            patch: ViewPatch,
            visible: Vec<u32>,
            events: Vec<u32>,
        }

        let mut core = unit_snapshot(None, None, vec![]);
        let item_id = ItemId(42);
        let item = Item {
            name: Some("Shield of Dawn".into()),
            ..Default::default()
        };
        let key = postcard::to_allocvec(&item_id).unwrap();
        let row = postcard::to_allocvec(&item).unwrap();

        let put_batch = rmp_serde::to_vec_named(&BatchMsg {
            t: "Batch",
            seq: "1",
            patch: ViewPatch {
                ops: vec![ViewOp::Put {
                    table: TableKey::Items,
                    key: key.clone(),
                    row,
                }],
            },
            visible: vec![],
            events: vec![],
        })
        .unwrap();
        core.apply(&put_batch).expect("put item succeeds");
        assert_eq!(core.state.items.get(&item_id), Some(&item));

        let remove_batch = rmp_serde::to_vec_named(&BatchMsg {
            t: "Batch",
            seq: "2",
            patch: ViewPatch {
                ops: vec![ViewOp::Remove {
                    table: TableKey::Items,
                    key,
                }],
            },
            visible: vec![],
            events: vec![],
        })
        .unwrap();
        core.apply(&remove_batch).expect("remove item succeeds");
        assert!(!core.state.items.contains(&item_id));
    }

    #[test]
    fn enchantments_put_and_remove_in_batch_succeed() {
        #[derive(Serialize)]
        struct BatchMsg {
            t: &'static str,
            seq: &'static str,
            patch: ViewPatch,
            visible: Vec<u32>,
            events: Vec<u32>,
        }

        let mut core = unit_snapshot(None, None, vec![]);
        let ench_id = EnchId(77);
        let ench = Enchantment {
            caster: WizardId(2),
            target: mysteries_core::state::TargetRef::Unit(UnitId(10)),
            record: "resist_elements".into(),
            upkeep: 0,
            cost: 0,
        };
        let key = postcard::to_allocvec(&ench_id).unwrap();
        let row = postcard::to_allocvec(&ench).unwrap();

        let put_batch = rmp_serde::to_vec_named(&BatchMsg {
            t: "Batch",
            seq: "1",
            patch: ViewPatch {
                ops: vec![ViewOp::Put {
                    table: TableKey::Enchantments,
                    key: key.clone(),
                    row,
                }],
            },
            visible: vec![],
            events: vec![],
        })
        .unwrap();
        core.apply(&put_batch).expect("put enchantment succeeds");
        assert_eq!(core.state.enchantments.get(&ench_id), Some(&ench));

        let remove_batch = rmp_serde::to_vec_named(&BatchMsg {
            t: "Batch",
            seq: "2",
            patch: ViewPatch {
                ops: vec![ViewOp::Remove {
                    table: TableKey::Enchantments,
                    key,
                }],
            },
            visible: vec![],
            events: vec![],
        })
        .unwrap();
        core.apply(&remove_batch)
            .expect("remove enchantment succeeds");
        assert!(!core.state.enchantments.contains(&ench_id));
    }

    #[test]
    fn view_act_check_rejects_melee_from_ground_unit_against_flying_target() {
        let mut core = unit_snapshot(None, None, vec![]);
        let rules = core.state.ruleset_mut();
        rules.unit_type_key = "core:component/unit-type".into();
        rules.unit_movement.insert(
            "core:unit/paladins".into(),
            UnitMovement {
                profile: "walking".into(),
                capacity: 0,
                moves: None,
            },
        );
        rules.unit_movement.insert(
            "core:unit/wraiths".into(),
            UnitMovement {
                profile: "flying".into(),
                capacity: 0,
                moves: None,
            },
        );

        let mut ground_c = Components::new();
        ground_c.insert(
            "core:component/unit-type".into(),
            mysteries_std::value::Value::Text("core:unit/paladins".into()),
        );
        let mut fly_c = Components::new();
        fly_c.insert(
            "core:component/unit-type".into(),
            mysteries_std::value::Value::Text("core:unit/wraiths".into()),
        );

        let ground_id = UnitId(10);
        let fly_id = UnitId(20);
        core.state.units.insert(
            ground_id,
            Unit {
                owner: Some(WizardId(1)),
                x: 0,
                y: 0,
                moves_left: 2,
                c: ground_c,
            },
        );
        core.state.units.insert(
            fly_id,
            Unit {
                owner: Some(WizardId(2)),
                x: 0,
                y: 0,
                moves_left: 4,
                c: fly_c,
            },
        );

        let check = core
            .state
            .battle_rules()
            .act_check(mysteries_core::battle::ACT_CHECK_RULE)
            .expect("view_act_check must be registered even without city battles");
        let ground_vs_fly = check(
            &core.state,
            BattleId(1),
            ground_id,
            &mysteries_core::battle::Act::Melee {
                unit: ground_id.0,
                target: fly_id.0,
            },
        );
        assert_eq!(
            ground_vs_fly,
            Err(mysteries_core::Reject::NotAnEnemy(fly_id.0))
        );

        let fly_vs_ground = check(
            &core.state,
            BattleId(1),
            fly_id,
            &mysteries_core::battle::Act::Melee {
                unit: fly_id.0,
                target: ground_id.0,
            },
        );
        assert_eq!(fly_vs_ground, Ok(()));
    }

    #[test]
    fn view_core_applies_road_and_enchanted_road_flags_to_path_preview() {
        #[derive(Serialize)]
        struct BatchMsg {
            t: &'static str,
            seq: &'static str,
            patch: ViewPatch,
            visible: Vec<u32>,
            events: Vec<u32>,
        }

        let mut core = unit_snapshot(None, Some((1, 0)), vec![(6, 0), (7, 0)]);
        assert_eq!(
            core.path_preview(1, 2, 1).map(|p| p.cost),
            Some(2),
            "plain grassland costs 2 half-points before road"
        );

        let road_batch = rmp_serde::to_vec_named(&BatchMsg {
            t: "Batch",
            seq: "1",
            patch: ViewPatch {
                ops: vec![ViewOp::TileFlags {
                    index: 7,
                    value: Some(u32::from(mysteries_map::flag::ROAD)),
                }],
            },
            visible: vec![6, 7],
            events: vec![],
        })
        .unwrap();
        core.apply(&road_batch).expect("road batch applies");
        assert_eq!(
            core.path_preview(1, 2, 1).map(|p| p.cost),
            Some(1),
            "plain road reduces cost to 1 half-point (0.5 MP)"
        );

        let enchanted_batch = rmp_serde::to_vec_named(&BatchMsg {
            t: "Batch",
            seq: "2",
            patch: ViewPatch {
                ops: vec![ViewOp::TileFlags {
                    index: 7,
                    value: Some(u32::from(mysteries_map::flag::ENCHANTED_ROAD)),
                }],
            },
            visible: vec![6, 7],
            events: vec![],
        })
        .unwrap();
        core.apply(&enchanted_batch)
            .expect("enchanted road batch applies");
        assert_eq!(
            core.path_preview(1, 2, 1).map(|p| p.cost),
            Some(0),
            "enchanted road reduces cost to 0 half-points"
        );

        let clear_batch = rmp_serde::to_vec_named(&BatchMsg {
            t: "Batch",
            seq: "3",
            patch: ViewPatch {
                ops: vec![ViewOp::TileFlags {
                    index: 7,
                    value: None,
                }],
            },
            visible: vec![6, 7],
            events: vec![],
        })
        .unwrap();
        core.apply(&clear_batch).expect("clear batch applies");
        assert_eq!(
            core.path_preview(1, 2, 1).map(|p| p.cost),
            Some(2),
            "clearing road restores terrain cost"
        );
    }

    #[test]
    fn path_preview_to_crosses_cleared_portal_between_planes() {
        use mysteries_core::state::{SeatController, Site};
        use mysteries_core::Command;

        let mut tmp = GameState::new(2, 4, 4);
        tmp.apply(&Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        tmp.apply(&Command::CreateWizard { seat: SeatId(0) })
            .unwrap();
        let (&wizard_id, wizard) = tmp.wizards.iter().next().unwrap();
        let wizard = wizard.clone();
        let unit_id = UnitId(1);
        let unit = Unit {
            owner: Some(wizard_id),
            x: 1,
            y: 1,
            moves_left: 4,
            c: Components::new(),
        };
        let mut portal_0_c = Components::new();
        portal_0_c.insert(
            mysteries_core::portal::CLEARED.into(),
            mysteries_std::value::Value::Bool(true),
        );
        let portal_0 = Site {
            plane: 0,
            x: 1,
            y: 1,
            portal_to: Some(mysteries_map::TileRef {
                plane: 1,
                x: 1,
                y: 1,
            }),
            c: portal_0_c.clone(),
        };
        let portal_1 = Site {
            plane: 1,
            x: 1,
            y: 1,
            portal_to: Some(mysteries_map::TileRef {
                plane: 0,
                x: 1,
                y: 1,
            }),
            c: portal_0_c,
        };
        // Plane 0: index 5 = (0, 1, 1); Plane 1: index 16 + 5 = 21 = (1, 1, 1), 22 = (1, 2, 1)
        let terrains = vec![(5, 0), (21, 0), (22, 0)];
        let visible = vec![5, 21, 22];
        let frame = rmp_serde::to_vec_named(&TestSnapshotMsg {
            t: "Snapshot",
            seat: 0,
            turn: 1,
            seq: "1",
            entities: vec![
                (
                    TableKey::Wizards,
                    postcard::to_allocvec(&wizard_id).unwrap(),
                    postcard::to_allocvec(&wizard).unwrap(),
                ),
                (
                    TableKey::Units,
                    postcard::to_allocvec(&unit_id).unwrap(),
                    postcard::to_allocvec(&unit).unwrap(),
                ),
                (
                    TableKey::Sites,
                    postcard::to_allocvec(&mysteries_std::ids::SiteId(10)).unwrap(),
                    postcard::to_allocvec(&portal_0).unwrap(),
                ),
                (
                    TableKey::Sites,
                    postcard::to_allocvec(&mysteries_std::ids::SiteId(11)).unwrap(),
                    postcard::to_allocvec(&portal_1).unwrap(),
                ),
            ],
            terrain: terrains,
            width: 4,
            height: 4,
            wrap_x: false,
            wrap_y: false,
            planes: 2,
            visible,
            move_costs: None,
            road_costs: None,
        })
        .unwrap();
        let core = ViewCore::from_snapshot(&frame).expect("snapshot decodes");
        let preview = core
            .path_preview_to(1, 1, 1, 1)
            .expect("cross-plane portal path preview");
        assert_eq!(
            preview.path,
            vec![
                mysteries_map::TileRef {
                    plane: 0,
                    x: 1,
                    y: 1
                },
                mysteries_map::TileRef {
                    plane: 1,
                    x: 1,
                    y: 1
                },
            ]
        );
        let stack_preview = core
            .stack_path_preview_to(&[1], 1, 2, 1)
            .expect("cross-plane stack path preview");
        assert_eq!(stack_preview.path.len(), 3);
        assert_eq!(
            stack_preview.path.last().copied(),
            Some(mysteries_map::TileRef {
                plane: 1,
                x: 2,
                y: 1
            })
        );
    }

    #[test]
    fn view_core_snapshot_decodes_enchant_modifiers() {
        #[derive(serde::Serialize)]
        struct EnchantSnapMsg<'a> {
            t: &'a str,
            seat: u32,
            turn: u32,
            seq: &'a str,
            entities: Vec<(TableKey, Vec<u8>, Vec<u8>)>,
            terrain: Vec<(u32, u32)>,
            width: u16,
            height: u16,
            wrap_x: bool,
            wrap_y: bool,
            planes: u8,
            visible: Vec<u32>,
            enchant_modifiers: BTreeMap<String, Vec<(String, i64)>>,
        }

        let mut mod_map = BTreeMap::new();
        mod_map.insert(
            String::from("core:spell/giant-strength"),
            vec![(String::from("unitMelee"), 1)],
        );
        let frame = rmp_serde::to_vec_named(&EnchantSnapMsg {
            t: "Snapshot",
            seat: 0,
            turn: 1,
            seq: "1",
            entities: vec![],
            terrain: vec![],
            width: 4,
            height: 4,
            wrap_x: false,
            wrap_y: false,
            planes: 1,
            visible: vec![],
            enchant_modifiers: mod_map,
        })
        .unwrap();
        let core = ViewCore::from_snapshot(&frame).expect("snapshot decodes");
        assert_eq!(
            core.state
                .ruleset()
                .enchant_modifiers
                .get("core:spell/giant-strength"),
            Some(&vec![mysteries_core::ruleset::EnchantBonus {
                stat: String::from("unitMelee"),
                amount: 1,
            }])
        );
    }

    #[test]
    fn view_core_previews_boarding_floating_island_on_ocean() {
        use mysteries_core::state::SeatController;
        use mysteries_core::transport::SAILING;
        use mysteries_core::Command;

        #[derive(serde::Serialize)]
        struct BoardSnap<'a> {
            t: &'a str,
            seat: u32,
            turn: u32,
            seq: &'a str,
            entities: Vec<(TableKey, Vec<u8>, Vec<u8>)>,
            terrain: Vec<(u32, u32)>,
            width: u16,
            height: u16,
            wrap_x: bool,
            wrap_y: bool,
            planes: u8,
            visible: Vec<u32>,
            move_costs: BTreeMap<String, Vec<u8>>,
            unit_type_key: &'a str,
            unit_move_profiles: BTreeMap<String, String>,
            unit_move_capacities: BTreeMap<String, u8>,
        }

        let mut tmp = GameState::new(1, 4, 4);
        tmp.apply(&Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        tmp.apply(&Command::CreateWizard { seat: SeatId(0) })
            .unwrap();
        let (&wizard_id, wizard) = tmp.wizards.iter().next().unwrap();

        let mut walk_row = vec![IMPASSABLE; 10];
        walk_row[0] = 2;
        let mut sail_row = vec![IMPASSABLE; 10];
        sail_row[5] = 2;
        let mut move_costs = BTreeMap::new();
        move_costs.insert(WALKING.to_string(), walk_row);
        move_costs.insert(SAILING.to_string(), sail_row);

        let mut unit_move_profiles = BTreeMap::new();
        unit_move_profiles.insert("core:unit/sky-isle".into(), SAILING.into());
        let mut unit_move_capacities = BTreeMap::new();
        unit_move_capacities.insert("core:unit/sky-isle".into(), 8);

        let mut land_c = Components::new();
        land_c.insert(
            "core:component/unit-type".into(),
            mysteries_std::value::Value::Text("core:unit/orcs-spearmen".into()),
        );
        let mut island_c = Components::new();
        island_c.insert(
            "core:component/unit-type".into(),
            mysteries_std::value::Value::Text("core:unit/sky-isle".into()),
        );

        let entities = vec![
            (
                TableKey::Wizards,
                postcard::to_allocvec(&wizard_id).unwrap(),
                postcard::to_allocvec(wizard).unwrap(),
            ),
            (
                TableKey::Units,
                postcard::to_allocvec(&UnitId(1)).unwrap(),
                postcard::to_allocvec(&Unit {
                    x: 1,
                    y: 1,
                    owner: Some(wizard_id),
                    moves_left: 2,
                    c: land_c,
                })
                .unwrap(),
            ),
            (
                TableKey::Units,
                postcard::to_allocvec(&UnitId(2)).unwrap(),
                postcard::to_allocvec(&Unit {
                    x: 2,
                    y: 1,
                    owner: Some(wizard_id),
                    moves_left: 4,
                    c: island_c,
                })
                .unwrap(),
            ),
        ];
        // Tile (2, 1) on 4x4 map is index 6 -> ocean (terrain 5).
        let terrain = (0..16u32)
            .map(|i| (i, if i == 6 { 5 } else { 0 }))
            .collect();
        let frame = rmp_serde::to_vec_named(&BoardSnap {
            t: "Snapshot",
            seat: 0,
            turn: 1,
            seq: "1",
            entities,
            terrain,
            width: 4,
            height: 4,
            wrap_x: false,
            wrap_y: false,
            planes: 1,
            visible: (0..16u32).collect(),
            move_costs,
            unit_type_key: "core:component/unit-type",
            unit_move_profiles,
            unit_move_capacities,
        })
        .unwrap();

        let core = ViewCore::from_snapshot(&frame).expect("snapshot decodes");
        let single = core
            .path_preview_to(1, 0, 2, 1)
            .expect("path_preview_to must offer boarding Sky Isle");
        assert_eq!(single.path.len(), 2);
        let stack = core
            .stack_path_preview_to(&[1], 0, 2, 1)
            .expect("stack_path_preview_to must offer boarding Sky Isle");
        assert_eq!(stack.path, single.path);
    }

    #[test]
    fn view_core_wind_walking_tundra_matches_unit_move() {
        use mysteries_core::state::{Seat, SeatController};
        use mysteries_core::transport::FLYING;
        use mysteries_core::Command;

        #[derive(serde::Serialize)]
        struct WindSnap<'a> {
            t: &'a str,
            seat: u32,
            turn: u32,
            seq: &'a str,
            entities: Vec<(TableKey, Vec<u8>, Vec<u8>)>,
            terrain: Vec<(u32, u32)>,
            width: u16,
            height: u16,
            wrap_x: bool,
            wrap_y: bool,
            planes: u8,
            visible: Vec<u32>,
            move_costs: BTreeMap<String, Vec<u8>>,
            unit_type_key: &'a str,
            enchant_rules: BTreeMap<String, Vec<(String, i64)>>,
        }

        let mut tmp = GameState::new(1, 5, 1);
        tmp.apply(&Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        tmp.apply(&Command::CreateWizard { seat: SeatId(0) })
            .unwrap();
        let (&wizard_id, wizard) = tmp.wizards.iter().next().unwrap();

        let mut walk_row = vec![IMPASSABLE; 10];
        walk_row[0] = 2;
        walk_row[9] = 4; // tundra
        let fly_row = vec![2; 10];
        let mut move_costs = BTreeMap::new();
        move_costs.insert(WALKING.to_string(), walk_row);
        move_costs.insert(FLYING.to_string(), fly_row);

        let mut enchant_rules = BTreeMap::new();
        enchant_rules.insert(
            String::from("core:spell/wind-walking"),
            vec![(String::from("unit:windWalking"), 1)],
        );

        let mut unit_c = Components::new();
        unit_c.insert(
            "core:component/unit-type".into(),
            mysteries_std::value::Value::Text("core:unit/steppefolk-spearmen".into()),
        );
        let entities = vec![
            (
                TableKey::Wizards,
                postcard::to_allocvec(&wizard_id).unwrap(),
                postcard::to_allocvec(wizard).unwrap(),
            ),
            (
                TableKey::Units,
                postcard::to_allocvec(&UnitId(1)).unwrap(),
                postcard::to_allocvec(&Unit {
                    x: 0,
                    y: 0,
                    owner: Some(wizard_id),
                    moves_left: 2,
                    c: unit_c,
                })
                .unwrap(),
            ),
            (
                TableKey::Enchantments,
                postcard::to_allocvec(&mysteries_std::ids::EnchId(1)).unwrap(),
                postcard::to_allocvec(&mysteries_core::state::Enchantment {
                    record: String::from("core:spell/wind-walking"),
                    caster: wizard_id,
                    target: mysteries_core::state::TargetRef::Unit(UnitId(1)),
                    cost: 250,
                    upkeep: 10,
                })
                .unwrap(),
            ),
        ];
        // All tundra (9) on 5x1 map.
        let terrain = (0..5u32).map(|i| (i, 9)).collect();
        let frame = rmp_serde::to_vec_named(&WindSnap {
            t: "Snapshot",
            seat: 0,
            turn: 1,
            seq: "1",
            entities,
            terrain,
            width: 5,
            height: 1,
            wrap_x: false,
            wrap_y: false,
            planes: 1,
            visible: (0..5u32).collect(),
            move_costs,
            unit_type_key: "core:component/unit-type",
            enchant_rules,
        })
        .unwrap();

        let core = ViewCore::from_snapshot(&frame).expect("snapshot decodes");
        let pp = core
            .path_preview_to(1, 0, 3, 0)
            .expect("wind-walking preview across tundra");
        assert_eq!(pp.cost, 6, "3 flying steps cost 6 half-points");
        assert_eq!(pp.path.len(), 4);

        // Execute UnitMove on the replica state with moves_left: 2 to verify agreement:
        // empty destination advances 1 step (2 half-points) rather than rejecting.
        let mut s = core.state.clone();
        s.ruleset_mut().max_stack = 9;
        s.seats.insert(
            SeatId(0),
            Seat {
                controller: SeatController::LocalHuman,
            },
        );
        let cmd = mysteries_core::CommandEnvelope {
            seq: 1,
            seat: SeatId(0),
            turn: 1,
            client_ref: None,
            cmd: mysteries_core::Command::UnitMove {
                units: vec![1],
                path: pp.path.clone(),
            },
        };
        s.apply_envelope(&cmd).expect("UnitMove advances 1 step");
        let u = s.units.get(&UnitId(1)).unwrap();
        assert_eq!((u.x, u.y), (1, 0));
        assert_eq!(u.moves_left, 0);
    }
}
