//! Movement-cost layers derived from the current terrain.

use mysteries_map::path::{CostLayer, CostTable, IMPASSABLE};
use mysteries_map::{flag, LayerKey, TileRef};

use crate::state::GameState;
use crate::tx::Tx;
use crate::Reject;

/// The cost of entering the tile at `index` when its terrain costs `cost` (WLD-07, design). A
/// closed tile stays closed; an enchanted road costs the enchanted cost, a road the lower of the
/// road cost and the terrain. Without road costs in the ruleset, roads change nothing.
pub fn with_roads(s: &GameState, index: u32, cost: u8) -> u8 {
    let Some(roads) = s.ruleset().road_costs else {
        return cost;
    };
    if cost == IMPASSABLE {
        return cost;
    }
    let flags = s.map.get(LayerKey::Flags, index).unwrap_or(0) as u16;
    if flags & flag::ENCHANTED_ROAD != 0 {
        roads.enchanted
    } else if flags & flag::ROAD != 0 {
        cost.min(roads.road)
    } else {
        cost
    }
}

/// The derived cost layer of `profile`: the terrain costs with roads overlaid.
pub fn build_layer(s: &GameState, table: &CostTable, profile: &str) -> CostLayer {
    let mut layer = CostLayer::build(&s.map, table, profile);
    if let Some(roads) = s.ruleset().road_costs {
        for (i, &flags) in s.map.flags.iter().enumerate() {
            if flags & (flag::ROAD | flag::ENCHANTED_ROAD) == 0 {
                continue;
            }
            let index = i as u32;
            let cost = layer.cost_at(index);
            if cost == IMPASSABLE {
                continue;
            }
            let next = if flags & flag::ENCHANTED_ROAD != 0 {
                roads.enchanted
            } else {
                cost.min(roads.road)
            };
            layer.set_cost(index, next);
        }
    }
    layer
}

/// The cost layer a search should use for `profile`, derived from the current terrain.
pub fn layer_for(s: &GameState, table: &CostTable, profile: &str) -> CostLayer {
    build_layer(s, table, profile)
}

/// No-op: movement-cost layers are always derived from current terrain.
pub fn refresh(_tx: &mut Tx, _table: &CostTable, _profile: &str) -> Result<(), Reject> {
    Ok(())
}

/// No-op: movement-cost layers are always derived from current terrain.
pub fn update_tile(_tx: &mut Tx, _table: &CostTable, _tile: TileRef) -> Result<(), Reject> {
    Ok(())
}

/// No-op: movement-cost layers are always derived from current terrain.
pub fn on_city_razed(_tx: &mut Tx, _tile: TileRef) -> Result<(), Reject> {
    Ok(())
}

/// Setup only (T-131b): stores `profile`'s layer built from the current terrain, as map generation
/// does with this option on, so a scenario can test the stored layer. It is not a command: it runs
/// before the game's log starts.
pub fn store_current_layer(s: &mut GameState, profile: &str) -> Result<(), Reject> {
    let layer = build_layer(&*s, &s.ruleset().move_costs, profile);
    let mut tx = Tx::new(s);
    tx.set_move_costs(profile, Some(layer))?;
    tx.commit();
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::tx::Tx;
    use crate::GameState;
    use mysteries_map::{LayerKey, TileRef};

    /// Grass (terrain 0) costs 2 half points; every other terrain is closed.
    fn walk_table() -> CostTable {
        let mut table = CostTable::default();
        table.set("walk", 0, 2);
        table
    }

    fn tile(x: u16, y: u16) -> TileRef {
        TileRef { plane: 0, x, y }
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
    fn the_read_follows_terrain_and_ignores_a_stored_layer() {
        let mut s = GameState::new(7, 10, 10);
        let stale = CostLayer::build(&s.map, &walk_table(), "walk");
        store(&mut s, stale.clone());
        write_terrain(&mut s, tile(3, 3), 1);
        let derived = CostLayer::build(&s.map, &walk_table(), "walk");
        assert_ne!(derived, stale, "the terrain change moved the derived layer");
        assert_eq!(layer_for(&s, &walk_table(), "walk"), derived);
    }

    #[test]
    fn refresh_writes_nothing() {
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
}
