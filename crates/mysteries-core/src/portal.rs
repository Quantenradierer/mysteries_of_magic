//! Portal ends as site entities (architecture §9, "Links between planes are data"; WLD-19).
//!
//! A portal is two ordinary `Site` rows, one on each tile, each with `portal_to` naming the
//! other tile. Each end is its own row, so each end's inverse is a plain insert or delete.

use alloc::vec::Vec;

use mysteries_map::TileRef;
use mysteries_std::ids::SiteId;

use crate::state::{Components, GameState, Site};
use crate::tx::Tx;
use crate::Reject;

/// The component a portal end carries once its tower is cleared (T-061, design). A unit may
/// cross from an end only when the end has it; the encounter rules that clear it come later
/// (T-063).
pub const CLEARED: &str = "core:site/cleared";

/// Whether a portal end is cleared, so units may cross it (WLD-03).
pub fn is_cleared(site: &Site) -> bool {
    site.c.contains_key(CLEARED)
}

impl Tx<'_> {
    /// Create both ends of a portal through `Tx`. Both tiles must be on the map; otherwise the
    /// call is rejected before anything is written.
    pub fn create_portal(&mut self, a: TileRef, b: TileRef) -> Result<(SiteId, SiteId), Reject> {
        let map = &self.state().map;
        map.index(a).map_err(|_| Reject::OutOfBounds)?;
        map.index(b).map_err(|_| Reject::OutOfBounds)?;
        let end_a = SiteId(self.next_id());
        self.insert(end_a, site_at(a, b));
        let end_b = SiteId(self.next_id());
        self.insert(end_b, site_at(b, a));
        Ok((end_a, end_b))
    }
}

fn site_at(tile: TileRef, leads_to: TileRef) -> Site {
    Site {
        x: tile.x,
        y: tile.y,
        plane: tile.plane,
        portal_to: Some(leads_to),
        c: Components::new(),
    }
}

impl Tx<'_> {
    /// Create a site (a node, tower or lair, or any point of interest) through `Tx`. The tile must
    /// be on the map; otherwise the site is refused and nothing is recorded (architecture §9).
    pub fn create_site(&mut self, site: Site) -> Result<SiteId, Reject> {
        let tile = TileRef {
            plane: site.plane,
            x: site.x,
            y: site.y,
        };
        self.state()
            .map
            .index(tile)
            .map_err(|_| Reject::OutOfBounds)?;
        let id = SiteId(self.next_id());
        self.insert(id, site);
        Ok(id)
    }
}

impl GameState {
    /// The portal ends on a tile, with the tile each one leads to, in ID order.
    pub fn portals_at(&self, tile: TileRef) -> Vec<(SiteId, TileRef)> {
        self.sites
            .iter()
            .filter_map(|(id, site)| {
                let here = TileRef {
                    plane: site.plane,
                    x: site.x,
                    y: site.y,
                };
                match site.portal_to {
                    Some(to) if here == tile => Some((*id, to)),
                    _ => None,
                }
            })
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use crate::state::{ComponentKey, Components, GameState, Site};
    use crate::tx::Tx;
    use crate::Reject;
    use mysteries_map::TileRef;
    use mysteries_std::ids::SiteId;
    use mysteries_std::value::Value;

    fn tile(plane: u8, x: u16, y: u16) -> TileRef {
        TileRef { plane, x, y }
    }

    fn state() -> GameState {
        GameState::new(1, 60, 40)
    }

    #[test]
    fn a_portal_is_found_from_either_end_and_an_empty_tile_has_none() {
        let mut s = state();
        let a = tile(0, 1, 1);
        let b = tile(0, 5, 2);
        let (ea, eb) = {
            let mut tx = Tx::new(&mut s);
            let ends = tx.create_portal(a, b).unwrap();
            tx.commit();
            ends
        };
        assert_eq!(s.portals_at(a), alloc::vec![(ea, b)]);
        assert_eq!(s.portals_at(b), alloc::vec![(eb, a)]);
        assert!(s.portals_at(tile(0, 9, 9)).is_empty());
    }

    #[test]
    fn a_portal_to_a_tile_off_the_map_is_rejected_and_records_nothing() {
        let mut s = state();
        let before = s.hash();
        let mut tx = Tx::new(&mut s);
        let on = tile(0, 1, 1);
        assert_eq!(
            tx.create_portal(on, tile(0, 60, 0)),
            Err(Reject::OutOfBounds)
        );
        assert_eq!(
            tx.create_portal(tile(0, 0, 40), on),
            Err(Reject::OutOfBounds)
        );
        assert_eq!(
            tx.create_portal(on, tile(1, 0, 0)),
            Err(Reject::OutOfBounds),
            "no plane 1"
        );
        assert!(
            tx.commit().ops.is_empty(),
            "a rejected portal records nothing"
        );
        assert_eq!(s.hash(), before);
    }

    #[test]
    fn a_site_with_components_is_found_and_its_inverse_restores_the_hash() {
        let mut s = state();
        let before = s.hash();
        let mut c = Components::new();
        c.insert(
            ComponentKey::from("test:component/kind"),
            Value::Text("test:site/node".into()),
        );
        let site = Site {
            x: 4,
            y: 5,
            plane: 0,
            portal_to: None,
            c,
        };
        let patch = {
            let mut tx = Tx::new(&mut s);
            tx.create_site(site.clone()).unwrap();
            tx.commit()
        };
        assert_ne!(s.hash(), before);
        let found: alloc::vec::Vec<&Site> = s.sites.iter().map(|(_, v)| v).collect();
        assert_eq!(found, alloc::vec![&site]);
        patch.inverse().apply(&mut s);
        assert_eq!(s.hash(), before, "inverse restores the previous hash");
    }

    #[test]
    fn a_site_off_the_map_is_refused_and_records_nothing() {
        let mut s = state();
        let before = s.hash();
        let off = Site {
            x: 60,
            y: 0,
            plane: 0,
            portal_to: None,
            c: Components::new(),
        };
        {
            let mut tx = Tx::new(&mut s);
            assert_eq!(tx.create_site(off), Err(Reject::OutOfBounds));
        }
        assert_eq!(s.hash(), before);
    }

    #[test]
    fn the_inverse_of_a_portal_restores_the_hash() {
        let mut s = state();
        let before = s.hash();
        let patch = {
            let mut tx = Tx::new(&mut s);
            tx.create_portal(tile(0, 1, 1), tile(0, 5, 2)).unwrap();
            tx.commit()
        };
        assert_eq!(
            patch.ops.len(),
            4,
            "each end: one id counter write and one create"
        );
        let after = s.hash();
        assert_ne!(after, before);

        let mut copy = state();
        patch.apply(&mut copy);
        assert_eq!(copy.hash(), after, "forward patch reproduces the state");

        patch.inverse().apply(&mut s);
        assert_eq!(s.hash(), before, "inverse restores the previous hash");
        assert!(s.portals_at(tile(0, 1, 1)).is_empty());
    }

    #[test]
    fn portals_at_lists_ends_in_id_order() {
        let mut s = state();
        let here = tile(0, 3, 3);
        let ids: alloc::vec::Vec<SiteId> = {
            let mut tx = Tx::new(&mut s);
            let first = tx.create_portal(here, tile(0, 10, 10)).unwrap().0;
            let second = tx.create_portal(here, tile(0, 20, 20)).unwrap().0;
            tx.commit();
            alloc::vec![first, second]
        };
        let found: alloc::vec::Vec<SiteId> =
            s.portals_at(here).into_iter().map(|(id, _)| id).collect();
        assert_eq!(found, ids);
        assert!(ids[0] < ids[1]);
    }
}
