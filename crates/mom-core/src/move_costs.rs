//! The terrain-change quirk and the movement-cost layers it chooses between (WLD-08, ADR-0260,
//! ADR-0310).
//!
//! With `classic.terrain-change-keeps-move-cost` on, a profile's stored layer (`MapState::
//! move_costs`, T-012b) is the cost source, and only the callers that rewrite it refresh it
//! (`refresh`). With it off, the layer is derived from terrain on every read, as in T-012, and
//! stored layers are never read. The quirk is game-scoped: its value lives in `Meta::game_options`.

use mom_map::path::{CostLayer, CostTable};

use crate::options::{self, OptionValue, TERRAIN_CHANGE_KEEPS_MOVE_COST};
use crate::state::GameState;
use crate::tx::Tx;
use crate::Reject;

/// Whether terrain changes keep the stored cost layers. Reads the game's own value, falling back
/// to the registry default when the game has no entry.
pub fn terrain_change_keeps_move_cost(s: &GameState) -> bool {
    let value = s
        .meta()
        .game_options
        .get(TERRAIN_CHANGE_KEEPS_MOVE_COST)
        .or_else(|| options::find(TERRAIN_CHANGE_KEEPS_MOVE_COST).map(|def| &def.default));
    matches!(value, Some(OptionValue::Bool(true)))
}

/// The cost layer a search should use for `profile`: the stored layer when the quirk is on and
/// one is stored, otherwise the layer derived from the current terrain.
pub fn layer_for(s: &GameState, table: &CostTable, profile: &str) -> CostLayer {
    if terrain_change_keeps_move_cost(s) {
        if let Some(stored) = s.map.move_cost(profile) {
            return stored.clone();
        }
    }
    CostLayer::build(&s.map, table, profile)
}

/// Rebuild `profile`'s layer from the current terrain and store it through `Tx::set_move_costs`.
/// Map generation, road building and city removal are the callers that may rewrite a stored
/// layer. With the quirk off nothing is stored, so this writes nothing and returns `Ok`.
pub fn refresh(tx: &mut Tx, table: &CostTable, profile: &str) -> Result<(), Reject> {
    if !terrain_change_keeps_move_cost(tx.state()) {
        return Ok(());
    }
    let layer = CostLayer::build(&tx.state().map, table, profile);
    tx.set_move_costs(profile, Some(layer))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::options::OptionValue;
    use crate::state::MetaWriter;
    use crate::tx::Tx;
    use crate::{Command, GameState};
    use mom_map::{LayerKey, TileRef};

    /// Grass (terrain 0) costs 2 half points; every other terrain is closed.
    fn walk_table() -> CostTable {
        let mut table = CostTable::default();
        table.set("walk", 0, 2);
        table
    }

    fn tile(x: u16, y: u16) -> TileRef {
        TileRef { plane: 0, x, y }
    }

    fn set_quirk(s: &mut GameState, on: bool) {
        let mut tx = Tx::new(s);
        let mut map = tx.state().meta().game_options.clone();
        map.insert(TERRAIN_CHANGE_KEEPS_MOVE_COST.into(), OptionValue::Bool(on));
        MetaWriter::new(&mut tx, ()).set_game_options(map);
        tx.commit();
    }

    fn write_terrain(s: &mut GameState, at: TileRef, terrain: u32) {
        let mut tx = Tx::new(s);
        tx.set_tile(at, LayerKey::Terrain, terrain).unwrap();
        tx.commit();
    }

    fn store(s: &mut GameState, layer: CostLayer) {
        let mut tx = Tx::new(s);
        tx.set_move_costs("walk", Some(layer)).unwrap();
        tx.commit();
    }

    #[test]
    fn the_quirk_is_off_by_default_and_stored_on_the_game() {
        let s = GameState::new(7, 10, 10);
        assert!(!terrain_change_keeps_move_cost(&s));
        assert_eq!(
            s.meta().game_options.get(TERRAIN_CHANGE_KEEPS_MOVE_COST),
            Some(&OptionValue::Bool(false))
        );
    }

    #[test]
    fn with_the_quirk_on_a_terrain_change_leaves_the_stored_layer_as_the_read_source() {
        let mut s = GameState::new(7, 10, 10);
        set_quirk(&mut s, true);
        assert!(terrain_change_keeps_move_cost(&s));
        {
            let mut tx = Tx::new(&mut s);
            refresh(&mut tx, &walk_table(), "walk").unwrap();
            tx.commit();
        }
        let stored = s
            .map
            .move_cost("walk")
            .cloned()
            .expect("refresh stored a layer");
        write_terrain(&mut s, tile(3, 3), 1);
        assert_eq!(layer_for(&s, &walk_table(), "walk"), stored);
        assert_ne!(
            CostLayer::build(&s.map, &walk_table(), "walk"),
            stored,
            "the derived layer would have changed at the tile"
        );
    }

    #[test]
    fn with_the_quirk_off_the_read_follows_terrain_and_ignores_a_stored_layer() {
        let mut s = GameState::new(7, 10, 10);
        let stale = CostLayer::build(&s.map, &walk_table(), "walk");
        store(&mut s, stale.clone());
        write_terrain(&mut s, tile(3, 3), 1);
        let derived = CostLayer::build(&s.map, &walk_table(), "walk");
        assert_ne!(derived, stale, "the terrain change moved the derived layer");
        assert_eq!(layer_for(&s, &walk_table(), "walk"), derived);
    }

    #[test]
    fn with_no_stored_layer_the_read_is_derived_whatever_the_quirk() {
        let mut s = GameState::new(7, 10, 10);
        set_quirk(&mut s, true);
        assert_eq!(
            layer_for(&s, &walk_table(), "walk"),
            CostLayer::build(&s.map, &walk_table(), "walk")
        );
    }

    #[test]
    fn refresh_with_the_quirk_off_writes_nothing() {
        let mut s = GameState::new(7, 10, 10);
        let before = s.hash();
        {
            let mut tx = Tx::new(&mut s);
            refresh(&mut tx, &walk_table(), "walk").unwrap();
            assert!(tx.commit().ops.is_empty());
        }
        assert_eq!(s.hash(), before);
        assert_eq!(s.map.move_cost("walk"), None);
    }

    #[test]
    fn refresh_with_the_quirk_on_stores_the_derived_layer_and_its_inverse_restores_the_hash() {
        let mut s = GameState::new(7, 10, 10);
        set_quirk(&mut s, true);
        let before = s.hash();
        let patch = {
            let mut tx = Tx::new(&mut s);
            refresh(&mut tx, &walk_table(), "walk").unwrap();
            tx.commit()
        };
        assert_eq!(
            s.map.move_cost("walk"),
            Some(&CostLayer::build(&s.map, &walk_table(), "walk"))
        );
        patch.inverse().apply(&mut s);
        assert_eq!(s.hash(), before);
    }

    #[test]
    fn a_refresh_rolled_back_restores_the_hash() {
        let mut s = GameState::new(7, 10, 10);
        set_quirk(&mut s, true);
        let before = s.hash();
        let mut tx = Tx::new(&mut s);
        refresh(&mut tx, &walk_table(), "walk").unwrap();
        tx.rollback();
        assert_eq!(s.hash(), before);
    }

    #[test]
    fn setting_the_quirk_is_hashed_and_its_inverse_restores_the_hash() {
        let mut s = GameState::new(7, 10, 10);
        let before = s.hash();
        let patch = {
            let mut tx = Tx::new(&mut s);
            let mut map = tx.state().meta().game_options.clone();
            map.insert(
                TERRAIN_CHANGE_KEEPS_MOVE_COST.into(),
                OptionValue::Bool(true),
            );
            MetaWriter::new(&mut tx, ()).set_game_options(map);
            tx.commit()
        };
        assert_ne!(
            s.hash(),
            before,
            "the game option is part of the state hash"
        );
        patch.inverse().apply(&mut s);
        assert_eq!(s.hash(), before);
        assert!(!terrain_change_keeps_move_cost(&s));
    }

    #[test]
    fn set_option_cannot_change_a_game_option_and_a_rejection_changes_nothing() {
        let mut s = GameState::new(7, 10, 10);
        s.apply(&Command::SetSeat {
            seat: mom_std::ids::SeatId(0),
            controller: crate::state::SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard {
            seat: mom_std::ids::SeatId(0),
        })
        .unwrap();
        let before = s.hash();
        let result = s.apply(&Command::SetOption {
            wizard: 1,
            option: TERRAIN_CHANGE_KEEPS_MOVE_COST.into(),
            value: OptionValue::Bool(true),
        });
        assert_eq!(
            result,
            Err(Reject::UnknownOption(TERRAIN_CHANGE_KEEPS_MOVE_COST.into()))
        );
        assert_eq!(s.hash(), before);
        assert!(!terrain_change_keeps_move_cost(&s));
    }
}
