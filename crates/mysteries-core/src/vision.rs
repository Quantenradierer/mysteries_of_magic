//! Vision stamping (architecture §9, "Pathfinding and vision"; WLD-04). The caller passes the
//! vision sources; this module turns them into one seat's fog through `Tx`, writing only the
//! cells that change.

use mysteries_map::{FogLayer, LayerKey, TileRef};

use crate::{Reject, Tx};

/// A place that gives a seat current sight: a tile and a radius in tile steps.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct VisionSource {
    pub tile: TileRef,
    pub radius: u8,
}

/// Stamp one seat's vision from `sources`. Every tile in a source's square (Chebyshev radius,
/// diagonals included, WLD-04) is visible now. The
/// stamp scans the whole map and writes only what differs: visible bits that flip, explored
/// bits that turn on, and remembered terrain on each tile seen now. Tiles that leave sight keep
/// their remembered terrain. Refused before any write if the seat is not on the map.
pub fn stamp_vision(tx: &mut Tx, seat: u8, sources: &[VisionSource]) -> Result<(), Reject> {
    let map = &tx.state().map;
    if seat >= map.seats {
        return Err(Reject::OutOfBounds);
    }
    let total = map.total_tiles() as usize;
    let mut seen = alloc::vec![false; total];
    if !crate::options::fog_of_war_on(tx.state()) {
        seen.fill(true);
    } else {
        for source in sources {
            for t in map.square(source.tile, source.radius) {
                let i = map.index(t).map_err(|_| Reject::OutOfBounds)?;
                seen[i as usize] = true;
            }
        }
    }

    // Plan every write from a read-only view first, then apply them through `Tx`.
    let mut writes: alloc::vec::Vec<(TileRef, FogLayer, u32)> = alloc::vec::Vec::new();
    for (i, &now) in seen.iter().enumerate() {
        let i = i as u32;
        let tile = map.tile_at(i).ok_or(Reject::OutOfBounds)?;
        let was_visible = map.fog(FogLayer::Visible, seat, i) == Some(1);
        if now != was_visible {
            writes.push((tile, FogLayer::Visible, u32::from(now)));
        }
        if now {
            if map.fog(FogLayer::Explored, seat, i) != Some(1) {
                writes.push((tile, FogLayer::Explored, 1));
            }
            let terrain = map.get(LayerKey::Terrain, i).ok_or(Reject::OutOfBounds)?;
            if map.fog(FogLayer::Remembered, seat, i) != Some(terrain) {
                writes.push((tile, FogLayer::Remembered, terrain));
            }
        }
    }

    for (tile, layer, value) in writes {
        tx.set_fog(tile, seat, layer, value)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::patch::Patch;
    use crate::GameState;
    use mysteries_map::MapState;

    const SEAT: u8 = 0;

    /// One 60 × 40 plane that wraps east–west, with two seats.
    fn state() -> GameState {
        let mut s = GameState::new(1, 60, 40);
        s.map = MapState::with_seats(s.map.planes.clone(), 2).unwrap();
        s
    }

    fn tile(x: u16, y: u16) -> TileRef {
        TileRef { plane: 0, x, y }
    }

    fn index(s: &GameState, t: TileRef) -> u32 {
        s.map.index(t).unwrap()
    }

    fn visible(s: &GameState, seat: u8, t: TileRef) -> bool {
        s.map.fog(FogLayer::Visible, seat, index(s, t)) == Some(1)
    }

    fn set_terrain(s: &mut GameState, t: TileRef, value: u32) {
        let mut tx = Tx::new(s);
        tx.set_tile(t, LayerKey::Terrain, value).unwrap();
        tx.commit();
    }

    /// Stamp `sources` for `seat` in one transaction and return the patch.
    fn stamp(s: &mut GameState, seat: u8, sources: &[VisionSource]) -> Patch {
        let mut tx = Tx::new(s);
        stamp_vision(&mut tx, seat, sources).unwrap();
        tx.commit()
    }

    /// Stamp, then check the forward patch reproduces the hash on a copy and the inverse
    /// restores the previous hash on the original.
    fn stamp_round_trip(s: &mut GameState, seat: u8, sources: &[VisionSource]) {
        let before = s.hash();
        let patch = stamp(s, seat, sources);
        let after = s.hash();
        let mut copy = s.clone();
        patch.apply(&mut copy);
        assert_eq!(copy.hash(), after, "forward patch reproduces the state");
        patch.inverse().apply(s);
        assert_eq!(s.hash(), before, "inverse restores the previous hash");
        stamp(s, seat, sources);
    }

    fn at(x: u16, y: u16) -> VisionSource {
        VisionSource {
            tile: tile(x, y),
            radius: 2,
        }
    }

    #[test]
    fn stamping_marks_the_square_visible_and_explored() {
        let mut s = state();
        stamp(&mut s, SEAT, &[at(10, 10)]);
        assert!(visible(&s, SEAT, tile(10, 10)));
        assert!(visible(&s, SEAT, tile(12, 10)));
        assert!(!visible(&s, SEAT, tile(13, 10)));
        assert_eq!(
            s.map.fog(FogLayer::Explored, SEAT, index(&s, tile(12, 10))),
            Some(1)
        );
        assert!(!visible(&s, 1, tile(10, 10)), "other seats see nothing");
    }

    /// WLD-04: sight is the whole square of the radius, diagonals included (Chebyshev), not a
    /// round disc. A radius-2 source at (10, 10) sees all 25 tiles of the 5 × 5 square.
    #[test]
    fn sight_is_the_full_square_with_diagonals() {
        let mut s = state();
        stamp(&mut s, SEAT, &[at(10, 10)]);
        for dy in -2i32..=2 {
            for dx in -2i32..=2 {
                let t = tile((10 + dx) as u16, (10 + dy) as u16);
                assert!(
                    visible(&s, SEAT, t),
                    "tile ({}, {}) is inside the radius-2 square",
                    10 + dx,
                    10 + dy
                );
            }
        }
        // Just outside the square on every side, including the diagonal corners.
        for t in [
            tile(7, 10),
            tile(13, 10),
            tile(10, 7),
            tile(10, 13),
            tile(7, 7),
            tile(13, 13),
        ] {
            assert!(!visible(&s, SEAT, t), "tile {:?} is outside the square", t);
        }
    }

    #[test]
    fn unexplored_tiles_report_unknown_after_stamping() {
        let mut s = state();
        stamp(&mut s, SEAT, &[at(10, 10)]);
        assert_eq!(s.map.seen_terrain(SEAT, index(&s, tile(40, 20))), None);
    }

    #[test]
    fn a_tile_seen_then_left_shows_the_terrain_it_had_when_last_seen() {
        let mut s = state();
        set_terrain(&mut s, tile(10, 10), 3);
        stamp(&mut s, SEAT, &[at(10, 10)]);
        assert_eq!(s.map.seen_terrain(SEAT, index(&s, tile(10, 10))), Some(3));

        stamp(&mut s, SEAT, &[]);
        assert!(!visible(&s, SEAT, tile(10, 10)));
        set_terrain(&mut s, tile(10, 10), 9);
        stamp(&mut s, SEAT, &[]);
        assert_eq!(
            s.map.seen_terrain(SEAT, index(&s, tile(10, 10))),
            Some(3),
            "left tiles keep the last-seen terrain"
        );
        assert_eq!(
            s.map.fog(FogLayer::Explored, SEAT, index(&s, tile(10, 10))),
            Some(1),
            "leaving sight never clears explored"
        );
    }

    #[test]
    fn a_tile_still_in_sight_shows_its_current_terrain() {
        let mut s = state();
        stamp(&mut s, SEAT, &[at(10, 10)]);
        set_terrain(&mut s, tile(10, 10), 9);
        stamp(&mut s, SEAT, &[at(10, 10)]);
        assert_eq!(s.map.seen_terrain(SEAT, index(&s, tile(10, 10))), Some(9));
    }

    #[test]
    fn vision_on_a_wrapped_edge_stamps_across_the_seam() {
        let mut s = state();
        stamp(&mut s, SEAT, &[at(0, 5)]);
        assert!(visible(&s, SEAT, tile(59, 5)));
        assert!(visible(&s, SEAT, tile(58, 5)));
        assert!(!visible(&s, SEAT, tile(57, 5)));
        assert!(visible(&s, SEAT, tile(2, 5)));
    }

    #[test]
    fn restamping_unchanged_vision_records_no_ops() {
        let mut s = state();
        stamp(&mut s, SEAT, &[at(10, 10)]);
        let again = stamp(&mut s, SEAT, &[at(10, 10)]);
        assert!(again.ops.is_empty());
    }

    #[test]
    fn each_stamp_patch_inverse_restores_the_hash() {
        let mut s = state();
        stamp_round_trip(&mut s, SEAT, &[at(10, 10), at(0, 5)]);
        stamp_round_trip(&mut s, SEAT, &[at(12, 10)]);
        stamp_round_trip(&mut s, SEAT, &[]);
    }

    #[test]
    fn a_seat_outside_the_map_is_refused_and_records_nothing() {
        let mut s = state();
        let mut tx = Tx::new(&mut s);
        assert_eq!(
            stamp_vision(&mut tx, 2, &[at(10, 10)]),
            Err(Reject::OutOfBounds)
        );
        assert!(tx.commit().ops.is_empty());
    }

    #[test]
    fn fog_of_war_off_reveals_every_tile_for_the_seat() {
        let mut s = state();
        crate::options::set_game_option(
            &mut s,
            crate::options::FOG_OF_WAR_OFF,
            crate::options::OptionValue::Bool(true),
        );
        let mut tx = Tx::new(&mut s);
        stamp_vision(&mut tx, SEAT, &[at(0, 0)]).unwrap();
        let _ = tx.commit();
        for i in 0..s.map.total_tiles() {
            assert_eq!(s.map.fog(FogLayer::Visible, SEAT, i), Some(1));
            assert_eq!(s.map.fog(FogLayer::Explored, SEAT, i), Some(1));
        }
    }
}
