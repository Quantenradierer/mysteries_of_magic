//! The write transaction. Rule code reads through `Tx::state` and writes only through `Tx`,
//! which records every write as a patch op (architecture §2, "Writes, patches and diffs").

use alloc::string::String;
use alloc::vec::Vec;

use mysteries_map::path::CostLayer;
use mysteries_map::{FogLayer, LayerKey, TileRef};
use mysteries_std::ids::{BattleId, DecisionId, EnchId, UnitId, WizardId};
use mysteries_std::rng::Rng;
use serde::Serialize;

use crate::patch::{encode, Patch, PatchOp};
use crate::state::{
    Battle, City, Decision, FieldKey, GameState, MetaWriter, Row, StreamKey, Unit, Wizard,
};
use crate::Reject;

/// Run a rule function that is not a command, in one transaction: map generation at setup
/// (T-029, design). Every write goes through `Tx`, so the returned patch is the whole change.
/// An error rolls back every write made before it. Command handlers write through `apply`
/// instead; this is for the rules crates that drive a setup step.
pub fn transact<T>(
    s: &mut GameState,
    f: impl FnOnce(&mut Tx) -> Result<T, Reject>,
) -> Result<(T, Patch), Reject> {
    let mut tx = Tx::new(s);
    match f(&mut tx) {
        Ok(value) => Ok((value, tx.commit())),
        Err(reject) => {
            tx.rollback();
            Err(reject)
        }
    }
}

pub struct Tx<'a> {
    state: &'a mut GameState,
    ops: Vec<PatchOp>,
    events: Vec<(crate::EventKind, crate::Visibility)>,
}

impl<'a> Tx<'a> {
    pub(crate) fn new(state: &'a mut GameState) -> Self {
        Self {
            state,
            ops: Vec::new(),
            events: Vec::new(),
        }
    }

    pub fn state(&self) -> &GameState {
        self.state
    }

    /// Buffers an event to be emitted when the enclosing command commits.
    pub fn emit(&mut self, kind: crate::EventKind, vis: crate::Visibility) {
        self.events.push((kind, vis));
    }

    /// Drains any events buffered during this transaction.
    pub(crate) fn take_events(&mut self) -> Vec<(crate::EventKind, crate::Visibility)> {
        core::mem::take(&mut self.events)
    }

    /// The patch of everything written so far; the transaction is then finished.
    pub(crate) fn commit(&mut self) -> Patch {
        Patch {
            ops: core::mem::take(&mut self.ops),
        }
    }

    /// Undo everything written so far; used when a command is rejected after writing.
    pub(crate) fn rollback(self) {
        Patch { ops: self.ops }.inverse().apply(self.state);
    }

    /// Insert a row, recording `Create` or `Set` (with the previous row) as appropriate.
    pub fn insert<R: Row>(&mut self, key: R::Key, row: R) {
        let key_bytes = encode(&key);
        let new = encode(&row);
        let op = match R::table_mut(self.state).insert(key, row) {
            Some(old) => PatchOp::Set {
                table: R::TABLE,
                key: key_bytes,
                field: None,
                value: new,
                prev: encode(&old),
            },
            None => PatchOp::Create {
                table: R::TABLE,
                key: key_bytes,
                row: new,
            },
        };
        self.ops.push(op);
    }

    /// Remove a row if present; returns whether one was removed.
    pub fn remove<R: Row>(&mut self, key: &R::Key) -> bool {
        let key_bytes = encode(key);
        match R::table_mut(self.state).remove(key) {
            Some(old) => {
                self.ops.push(PatchOp::Delete {
                    table: R::TABLE,
                    key: key_bytes,
                    prev: encode(&old),
                });
                true
            }
            None => false,
        }
    }

    /// Mutate a row in place. Returns `None` if the key is absent.
    pub fn update<R: Row, T>(&mut self, key: &R::Key, f: impl FnOnce(&mut R) -> T) -> Option<T> {
        let row = R::table_mut(self.state).get_mut(key)?;
        let prev = encode(row);
        let out = f(row);
        let value = encode(row);
        self.ops.push(PatchOp::Set {
            table: R::TABLE,
            key: encode(key),
            field: None,
            value,
            prev,
        });
        Some(out)
    }

    /// Write one field of a row, recording one `Set` op with the field's previous value.
    /// Generated setters call this (`mysteries-derive`). Returns `false`, and records nothing, if the
    /// row is absent.
    pub fn set_field<R: Row, F: Serialize>(
        &mut self,
        key: &R::Key,
        field: FieldKey,
        slot: fn(&mut R) -> &mut F,
        value: F,
    ) -> bool {
        let Some(row) = R::table_mut(self.state).get_mut(key) else {
            return false;
        };
        let target = slot(row);
        let prev = encode(&*target);
        *target = value;
        let value = encode(&*target);
        self.ops.push(PatchOp::Set {
            table: R::TABLE,
            key: encode(key),
            field: Some(field),
            value,
            prev,
        });
        true
    }

    /// Take the next runtime ID. Counter values are never reused.
    pub(crate) fn next_id(&mut self) -> u32 {
        let id = self.state.meta().next_id;
        MetaWriter::new(self, ()).set_next_id(id + 1);
        id
    }

    pub fn create_unit(&mut self, unit: Unit) -> UnitId {
        let id = UnitId(self.next_id());
        self.insert(id, unit);
        id
    }

    pub fn create_wizard(&mut self, wizard: Wizard) -> WizardId {
        let id = WizardId(self.next_id());
        self.insert(id, wizard);
        id
    }

    pub fn create_decision(&mut self, decision: Decision) -> DecisionId {
        let id = DecisionId(self.next_id());
        self.insert(id, decision);
        id
    }

    pub fn create_battle(&mut self, battle: Battle) -> BattleId {
        let id = BattleId(self.next_id());
        self.insert(id, battle);
        id
    }

    /// Creates an enchantment row with the next ID (MAG-14, T-084). IDs are never reused.
    pub fn create_enchantment(&mut self, enchantment: crate::state::Enchantment) -> EnchId {
        let id = EnchId(self.next_id());
        self.insert(id, enchantment);
        id
    }

    /// Creates an item row with the next ID (ITM-02, T-077a). IDs are never reused.
    pub fn create_item(&mut self, item: crate::state::Item) -> mysteries_std::ids::ItemId {
        let id = mysteries_std::ids::ItemId(self.next_id());
        self.insert(id, item);
        id
    }

    pub fn create_city(&mut self, city: City) -> u32 {
        let id = self.next_id();
        self.insert(mysteries_std::ids::CityId(id), city);
        id
    }

    /// Set one core-layer cell. Rejects a tile off the map or a value too wide for the layer;
    /// a rejected write records nothing.
    pub fn set_tile(&mut self, tile: TileRef, layer: LayerKey, value: u32) -> Result<(), Reject> {
        let index = self
            .state
            .map
            .index(tile)
            .map_err(|_| Reject::OutOfBounds)?;
        let prev = self
            .state
            .map
            .write(layer, index, value)
            .map_err(|_| Reject::OutOfBounds)?;
        self.ops.push(PatchOp::Tile {
            layer,
            index,
            value,
            prev,
        });
        Ok(())
    }

    /// Set one seat's fog cell at a tile. A rejected write records nothing.
    pub fn set_fog(
        &mut self,
        tile: TileRef,
        seat: u8,
        layer: FogLayer,
        value: u32,
    ) -> Result<(), Reject> {
        let index = self
            .state
            .map
            .index(tile)
            .map_err(|_| Reject::OutOfBounds)?;
        let prev = self
            .state
            .map
            .write_fog(layer, seat, index, value)
            .map_err(|_| Reject::OutOfBounds)?;
        self.ops.push(PatchOp::Fog {
            layer,
            seat,
            index,
            value,
            prev,
        });
        Ok(())
    }

    /// Store one profile's movement-cost layer, or remove it with `None`, recording the layer it
    /// replaces. A layer must have one cost per tile; otherwise nothing is written. Map
    /// generation, road building and city removal are the only callers (WLD-08).
    pub fn set_move_costs(
        &mut self,
        profile: &str,
        layer: Option<CostLayer>,
    ) -> Result<(), Reject> {
        let value = layer.as_ref().map(encode);
        let prev = self
            .state
            .map
            .write_move_cost(profile, layer)
            .map_err(|_| Reject::OutOfBounds)?;
        self.ops.push(PatchOp::MoveCost {
            profile: String::from(profile),
            prev: prev.as_ref().map(encode),
            value,
        });
        Ok(())
    }

    /// Roll a die on a named RNG stream. A stream that does not exist yet is created from
    /// `stream_seed(game seed, name, key)`, which is recorded like any other insert.
    pub fn draw_die(&mut self, name: &str, key: u64, sides: u32) -> u32 {
        let stream = StreamKey {
            name: String::from(name),
            key,
        };
        if !self.state.rng.contains(&stream) {
            let seed = mysteries_std::hash::stream_seed(self.state.meta().seed, name, key);
            self.insert(stream.clone(), Rng::from_seed(seed));
        }
        self.update::<Rng, _>(&stream, |r| r.die(sides))
            .expect("stream was inserted above")
    }

    /// A copy of a named RNG stream, created from `stream_seed(game seed, name, key)` if it does not
    /// exist yet. Pair with `put_stream` to draw outside the transaction (script mods, T-120).
    pub fn stream(&mut self, name: &str, key: u64) -> Rng {
        let stream = StreamKey {
            name: String::from(name),
            key,
        };
        if let Some(rng) = self.state.rng.get(&stream) {
            return rng.clone();
        }
        Rng::from_seed(mysteries_std::hash::stream_seed(
            self.state.meta().seed,
            name,
            key,
        ))
    }

    /// Stores the advanced copy of a stream taken with `stream`, as one recorded write.
    pub fn put_stream(&mut self, name: &str, key: u64, rng: Rng) {
        let stream = StreamKey {
            name: String::from(name),
            key,
        };
        if self.state.rng.contains(&stream) {
            self.update::<Rng, _>(&stream, |r| *r = rng);
        } else {
            self.insert(stream, rng);
        }
    }

    /// Drop a named RNG stream once the entity it was keyed by is gone (T-162). Returns whether a
    /// row was removed. A stream that was never drawn on is absent, so this is then a no-op.
    pub fn drop_stream(&mut self, name: &str, key: u64) -> bool {
        self.remove::<Rng>(&StreamKey {
            name: String::from(name),
            key,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::state::{Battle, FieldKey, MetaWriter, RuleProfile, UnitWriter};
    use mysteries_map::path::{CostLayer, CostTable};
    use mysteries_map::TileRef;
    use mysteries_std::ids::{BattleId, SeatId, WizardId};
    use mysteries_std::value::Value;

    /// Run `f` in one transaction, check the patch inverse restores the hash, and that
    /// applying the patch to a copy reproduces the forward hash.
    fn round_trip(s: &mut GameState, f: impl FnOnce(&mut Tx) -> Patch) -> Patch {
        let before = s.hash();
        let patch = {
            let mut tx = Tx::new(s);
            f(&mut tx)
        };
        let after = s.hash();
        let mut copy = s.clone();
        patch.apply(&mut copy);
        assert_eq!(copy.hash(), after, "forward patch reproduces the state");
        patch.inverse().apply(s);
        assert_eq!(s.hash(), before, "inverse restores the previous hash");
        patch
    }

    fn base() -> GameState {
        let mut s = GameState::new(1, 60, 40);
        let mut tx = Tx::new(&mut s);
        tx.create_unit(Unit {
            x: 3,
            y: 4,
            c: Default::default(),
            owner: None,
            moves_left: 0,
        });
        let p = tx.commit();
        assert_eq!(p.ops.len(), 2, "id counter plus the unit");
        s
    }

    #[test]
    fn inverse_of_create_restores_hash() {
        let mut s = base();
        let p = round_trip(&mut s, |tx| {
            tx.create_unit(Unit {
                x: 9,
                y: 9,
                c: Default::default(),
                owner: None,
                moves_left: 0,
            });
            tx.commit()
        });
        assert!(p.ops.iter().any(|op| matches!(op, PatchOp::Create { .. })));
    }

    #[test]
    fn generated_setter_records_one_set_op_whose_inverse_restores_the_field() {
        let mut s = base();
        let p = round_trip(&mut s, |tx| {
            assert!(UnitWriter::new(tx, UnitId(1)).set_x(7));
            tx.commit()
        });
        assert_eq!(p.ops.len(), 1, "one setter call is one Set op");
        assert!(matches!(
            p.ops[0],
            PatchOp::Set {
                field: Some(FieldKey(0)),
                ..
            }
        ));
        let unit = s.units.get(&UnitId(1)).unwrap();
        assert_eq!((unit.x, unit.y), (3, 4));
    }

    #[test]
    fn set_component_records_one_set_op_whose_inverse_restores_the_map() {
        let mut s = base();
        {
            let mut tx = Tx::new(&mut s);
            assert!(UnitWriter::new(&mut tx, UnitId(1))
                .set_component(String::from("test:c/a"), Value::Int(1)));
            tx.commit();
        }
        let before = s.units.get(&UnitId(1)).unwrap().c.clone();
        assert_eq!(before.len(), 1);
        let p = round_trip(&mut s, |tx| {
            assert!(UnitWriter::new(tx, UnitId(1))
                .set_component(String::from("test:c/b"), Value::Bool(true)));
            tx.commit()
        });
        assert_eq!(p.ops.len(), 1, "one set_component call is one Set op");
        assert!(matches!(
            p.ops[0],
            PatchOp::Set {
                field: Some(FieldKey(2)),
                ..
            }
        ));
        assert_eq!(
            s.units.get(&UnitId(1)).unwrap().c,
            before,
            "the inverse restores the previous component map"
        );
    }

    #[test]
    fn set_component_on_an_absent_row_returns_false_and_records_nothing() {
        let mut s = base();
        let mut tx = Tx::new(&mut s);
        assert!(!UnitWriter::new(&mut tx, UnitId(99))
            .set_component(String::from("test:c/a"), Value::Int(1)));
        assert!(tx.commit().ops.is_empty());
    }

    #[test]
    fn fog_writes_are_patched_and_their_inverse_restores_the_hash() {
        let mut s = base();
        s.map = mysteries_map::MapState::with_seats(s.map.planes.clone(), 2).unwrap();
        let tile = TileRef {
            plane: 0,
            x: 3,
            y: 4,
        };
        let p = round_trip(&mut s, |tx| {
            tx.set_fog(tile, 1, FogLayer::Explored, 1).unwrap();
            tx.set_fog(tile, 1, FogLayer::Remembered, 9).unwrap();
            tx.commit()
        });
        assert_eq!(p.ops.len(), 2);
        assert_eq!(
            s.map.seen_terrain(1, s.map.index(tile).unwrap()),
            None,
            "explored with no visible bit: remembered terrain is what seat 1 last saw"
        );
        let mut tx = Tx::new(&mut s);
        assert!(
            tx.set_fog(tile, 2, FogLayer::Visible, 1).is_err(),
            "no seat 2"
        );
        assert!(
            tx.commit().ops.is_empty(),
            "a rejected fog write records nothing"
        );
    }

    #[test]
    fn setter_on_an_absent_row_returns_false_and_records_nothing() {
        let mut s = base();
        let mut tx = Tx::new(&mut s);
        assert!(!UnitWriter::new(&mut tx, UnitId(99)).set_y(1));
        assert!(tx.commit().ops.is_empty());
    }

    #[test]
    fn tracked_fields_are_numbered_in_declaration_order() {
        assert_eq!(UnitWriter::FIELD_X, FieldKey(0));
        assert_eq!(UnitWriter::FIELD_Y, FieldKey(1));
        assert_eq!(UnitWriter::FIELD_C, FieldKey(2));
        assert_eq!(MetaWriter::FIELD_SEED, FieldKey(0));
        assert_eq!(MetaWriter::FIELD_TURN, FieldKey(1));
    }

    #[test]
    fn inverse_of_delete_restores_hash() {
        let mut s = base();
        let p = round_trip(&mut s, |tx| {
            assert!(tx.remove::<Unit>(&UnitId(1)));
            tx.commit()
        });
        assert!(p.ops.iter().any(|op| matches!(op, PatchOp::Delete { .. })));
    }

    #[test]
    fn inverse_of_tile_restores_hash() {
        let mut s = base();
        let p = round_trip(&mut s, |tx| {
            tx.set_tile(
                TileRef {
                    plane: 0,
                    x: 5,
                    y: 0,
                },
                LayerKey::Terrain,
                42,
            )
            .unwrap();
            tx.commit()
        });
        assert!(p.ops.iter().any(|op| matches!(op, PatchOp::Tile { .. })));
    }

    #[test]
    fn inverse_of_a_mixed_transaction_restores_hash() {
        let mut s = base();
        round_trip(&mut s, |tx| {
            MetaWriter::new(tx, ()).set_turn(5);
            MetaWriter::new(tx, ()).set_counter(-3);
            let id = tx.create_unit(Unit {
                x: 1,
                y: 1,
                c: Default::default(),
                owner: None,
                moves_left: 0,
            });
            UnitWriter::new(tx, id).set_x(2);
            UnitWriter::new(tx, id).set_y(2);
            tx.remove::<Unit>(&UnitId(1));
            tx.draw_die("combat", 7, 10);
            tx.insert(
                WizardId(1),
                Wizard {
                    gold: 50,
                    power: 0,
                    mana: 0,
                    research: 0,
                    skill_points: 0,
                    split: Default::default(),
                    seat: SeatId(0),
                    rule_profile: RuleProfile::Human,
                    options: Default::default(),
                    fame: 0,
                    books: 0,
                    realm_books: Default::default(),
                    learnable: Default::default(),
                    known: Default::default(),
                    researching: None,
                    research_spent: 0,
                    offered: Default::default(),
                    personality: None,
                    relations: Default::default(),
                    casting: None,
                    cast_spent: 0,
                },
            );
            tx.commit()
        });
    }

    #[test]
    fn rollback_undoes_writes_made_before_a_rejection() {
        let mut s = base();
        let before = s.hash();
        let mut tx = Tx::new(&mut s);
        MetaWriter::new(&mut tx, ()).set_counter(99);
        tx.draw_die("core", 0, 6);
        tx.rollback();
        assert_eq!(s.hash(), before);
    }

    #[test]
    fn set_tile_rejects_cells_outside_the_map() {
        let mut s = base();
        let mut tx = Tx::new(&mut s);
        let t = |plane, x, y| TileRef { plane, x, y };
        assert_eq!(
            tx.set_tile(t(1, 0, 0), LayerKey::Terrain, 1),
            Err(Reject::OutOfBounds)
        );
        assert_eq!(
            tx.set_tile(t(0, 0, 40), LayerKey::Terrain, 1),
            Err(Reject::OutOfBounds)
        );
        // A value wider than the layer is refused and records nothing.
        assert_eq!(
            tx.set_tile(t(0, 0, 0), LayerKey::Terrain, 256),
            Err(Reject::OutOfBounds)
        );
        assert!(tx.commit().ops.is_empty());
    }

    #[test]
    fn ids_are_never_reused() {
        let mut s = base();
        let mut tx = Tx::new(&mut s);
        let first = tx.create_unit(Unit {
            x: 0,
            y: 0,
            c: Default::default(),
            owner: None,
            moves_left: 0,
        });
        tx.remove::<Unit>(&first);
        let second = tx.create_unit(Unit {
            x: 0,
            y: 0,
            c: Default::default(),
            owner: None,
            moves_left: 0,
        });
        assert!(second > first);
    }

    #[test]
    fn drawing_from_one_stream_does_not_change_another() {
        let mut alone = GameState::new(5, 60, 40);
        let mut busy = GameState::new(5, 60, 40);
        {
            let mut tx = Tx::new(&mut busy);
            for battle in 0..5u64 {
                for _ in 0..10 {
                    tx.draw_die("combat", battle, 100);
                }
            }
            tx.commit();
        }
        let a = Tx::new(&mut alone).draw_die("mapgen", 0, 1000);
        let b = Tx::new(&mut busy).draw_die("mapgen", 0, 1000);
        assert_eq!(a, b);
        // Drawing from the other stream also leaves 'mapgen' where it was.
        let a2 = Tx::new(&mut alone).draw_die("mapgen", 0, 1000);
        let b2 = Tx::new(&mut busy).draw_die("mapgen", 0, 1000);
        assert_eq!(a2, b2);
    }

    #[test]
    fn battle_rows_round_trip_through_a_patch() {
        let mut s = GameState::new(1, 60, 40);
        let before = s.hash();
        let mut tx = Tx::new(&mut s);
        tx.insert(
            BattleId(3),
            Battle {
                site: TileRef {
                    plane: 0,
                    x: 0,
                    y: 0,
                },
                kind: crate::state::BattleKind::Field,
                turn: 1,
                active: 0,
                sides: [
                    crate::state::BattleSide {
                        wizard: Some(WizardId(0)),
                        units: Vec::new(),
                        cast_turn: 0,
                    },
                    crate::state::BattleSide {
                        wizard: Some(WizardId(1)),
                        units: Vec::new(),
                        cast_turn: 0,
                    },
                ],
                field: mysteries_combat::Field::uniform(2, 2, 0),
                combatants: Default::default(),
            },
        );
        let patch = tx.commit();
        patch.inverse().apply(&mut s);
        assert_eq!(s.hash(), before);
    }

    /// A walking layer for `s`'s map: grass costs 2 half points, every other terrain is closed.
    fn walk_table() -> CostTable {
        let mut table = CostTable::default();
        table.set("walk", 0, 2);
        table
    }

    fn walk_layer(s: &GameState) -> CostLayer {
        CostLayer::build(&s.map, &walk_table(), "walk")
    }

    fn tile(x: u16, y: u16) -> TileRef {
        TileRef { plane: 0, x, y }
    }

    #[test]
    fn a_cost_layer_is_state_and_enters_the_hash() {
        let mut s = GameState::new(7, 10, 10);
        let layer = walk_layer(&s);
        let before = s.hash();
        {
            let mut tx = Tx::new(&mut s);
            tx.set_move_costs("walk", Some(layer.clone())).unwrap();
            tx.commit();
        }
        assert_eq!(s.map.move_cost("walk"), Some(&layer));
        assert_ne!(s.hash(), before);
    }

    #[test]
    fn terrain_change_through_tx_keeps_the_stored_cost_layer() {
        // When stored (WLD-08): the layer is stored, so a terrain write must not refresh it. The
        // derived layer would now be closed at that tile, so the test tells the two apart.
        let mut s = GameState::new(7, 10, 10);
        let layer = walk_layer(&s);
        {
            let mut tx = Tx::new(&mut s);
            tx.set_move_costs("walk", Some(layer.clone())).unwrap();
            tx.commit();
        }
        let with_layer = s.hash();
        {
            let mut tx = Tx::new(&mut s);
            tx.set_tile(tile(3, 3), LayerKey::Terrain, 1).unwrap();
            tx.commit();
        }
        assert_eq!(s.map.terrain[33], 1, "the terrain did change");
        assert_eq!(s.map.move_cost("walk"), Some(&layer));
        assert_ne!(s.hash(), with_layer, "the terrain is hashed too");
        assert_ne!(
            CostLayer::build(&s.map, &walk_table(), "walk"),
            layer,
            "a derived layer would have changed"
        );
    }

    #[test]
    fn inverse_of_a_cost_write_restores_the_hash() {
        let mut s = GameState::new(7, 10, 10);
        let layer = walk_layer(&s);
        let before = s.hash();
        let patch = {
            let mut tx = Tx::new(&mut s);
            tx.set_move_costs("walk", Some(layer)).unwrap();
            tx.commit()
        };
        patch.inverse().apply(&mut s);
        assert_eq!(s.hash(), before);
        assert_eq!(s.map.move_cost("walk"), None);
    }

    #[test]
    fn rollback_of_a_cost_write_restores_the_hash() {
        let mut s = GameState::new(7, 10, 10);
        let layer = walk_layer(&s);
        let before = s.hash();
        let mut tx = Tx::new(&mut s);
        tx.set_move_costs("walk", Some(layer)).unwrap();
        tx.rollback();
        assert_eq!(s.hash(), before);
    }

    #[test]
    fn a_layer_of_the_wrong_size_is_refused_and_writes_nothing() {
        let mut s = GameState::new(7, 10, 10);
        let small = walk_layer(&GameState::new(7, 4, 4));
        let before = s.hash();
        {
            let mut tx = Tx::new(&mut s);
            assert_eq!(
                tx.set_move_costs("walk", Some(small)),
                Err(Reject::OutOfBounds)
            );
            assert!(tx.commit().ops.is_empty());
        }
        assert_eq!(s.hash(), before);
        assert_eq!(s.map.move_cost("walk"), None);
    }

    #[test]
    fn a_stored_cost_layer_survives_a_serialisation_round_trip() {
        let mut s = GameState::new(7, 10, 10);
        let layer = walk_layer(&s);
        {
            let mut tx = Tx::new(&mut s);
            tx.set_move_costs("walk", Some(layer.clone())).unwrap();
            tx.commit();
        }
        let bytes = postcard::to_allocvec(&s).unwrap();
        let back: GameState = postcard::from_bytes(&bytes).unwrap();
        assert_eq!(back.map.move_cost("walk"), Some(&layer));
        assert_eq!(back.hash(), s.hash());
    }
}

#[cfg(test)]
mod transact_tests {
    use super::*;
    use mysteries_map::TileRef;

    fn tile() -> TileRef {
        TileRef {
            plane: 0,
            x: 1,
            y: 1,
        }
    }

    #[test]
    fn a_refused_rule_rolls_back_every_write_it_made() {
        let mut s = GameState::new(1, 4, 4);
        let before = s.hash();
        let result = transact(&mut s, |tx| {
            tx.set_tile(tile(), LayerKey::Terrain, 5)?;
            Err::<(), _>(Reject::OutOfBounds)
        });
        assert_eq!(result.unwrap_err(), Reject::OutOfBounds);
        assert_eq!(s.hash(), before, "the refused write left no trace");
    }

    #[test]
    fn an_accepted_rule_returns_a_patch_that_reproduces_its_hash() {
        let mut s = GameState::new(1, 4, 4);
        let before = s.clone();
        let ((), patch) =
            transact(&mut s, |tx| tx.set_tile(tile(), LayerKey::Terrain, 5)).expect("accepted");
        let after = s.hash();
        assert_ne!(after, before.hash());
        let mut replay = before;
        patch.apply(&mut replay);
        assert_eq!(replay.hash(), after);
    }
}
