//! T-059: the `site` record kind. The core site records load through the public
//! loader with the numbers of the spec tabs (WLD-24 to WLD-26, WLD-32).

use mysteries_modhost::{Content, Record, SiteRole};

use crate::common::core_content;

fn site(content: &Content, id: &str) -> mysteries_modhost::Site {
    content
        .entries()
        .iter()
        .find_map(|e| match &e.record {
            Record::Site(s) if s.id == id => Some(s.clone()),
            _ => None,
        })
        .unwrap_or_else(|| panic!("site record {id} loads"))
}

#[test]
fn the_core_node_record_holds_the_counts_and_power_ranges_per_plane() {
    let s = site(&core_content(), "core:site/node");
    assert_eq!(s.role, SiteRole::Node);
    // WLD-24: 16 Solarius nodes of power 5 to 10, 14 Lunarius nodes of power 10 to 20.
    let planes: Vec<(u32, u32, u32)> = s
        .per_plane
        .iter()
        .map(|p| (p.count, p.power_min, p.power_max))
        .collect();
    assert_eq!(planes, vec![(16, 5, 10), (14, 10, 20)]);
    // WLD-25: Sorcery d25 against Chaos d15 and Nature d15; rebalance floors 6 and 3.
    let types: Vec<(&str, u32)> = s.types.iter().map(|t| (t.id.as_str(), t.weight)).collect();
    assert_eq!(
        types,
        vec![
            ("core:realm/sorcery", 25),
            ("core:realm/chaos", 15),
            ("core:realm/nature", 15)
        ]
    );
    assert_eq!(s.per_plane[0].type_cap, Some(9));
    assert_eq!(s.per_plane[1].type_cap, Some(4));
    assert_eq!(s.per_plane[0].type_floor, Some(6));
    assert_eq!(s.per_plane[1].type_floor, Some(3));
}

#[test]
fn the_tower_and_lair_records_hold_their_counts_and_spacing() {
    let content = core_content();
    // WLD-26: 6 towers, at least 10 apart (relaxed every 50 failed tries), 4 from nodes.
    let tower = site(&content, "core:site/tower");
    assert_eq!(tower.role, SiteRole::Tower);
    assert_eq!(tower.count, 6);
    assert_eq!(tower.relax_every, Some(50));
    assert_eq!(tower.terrain.as_deref(), Some("core:terrain/grassland"));
    // WLD-32: 25 strong lairs and 32 weak lairs.
    assert_eq!(site(&content, "core:site/lair-strong").count, 25);
    assert_eq!(site(&content, "core:site/lair-weak").count, 32);
}

#[test]
fn the_records_of_the_core_data_mod_are_all_site_records() {
    let content = core_content();
    let sites: Vec<&Record> = content
        .entries()
        .iter()
        .map(|e| &e.record)
        .filter(|r| matches!(r, Record::Site(_)))
        .collect();
    assert_eq!(sites.len(), 4, "node, tower, strong and weak lair");
}

#[test]
fn the_lunarius_node_power_range_is_twice_the_solarius_range() {
    // AT-WLD-08 (WLD-11): Lunarius nodes give twice the Solarius output, so each bound doubles.
    let s = site(&core_content(), "core:site/node");
    let (solarius, lunarius) = (&s.per_plane[0], &s.per_plane[1]);
    assert_eq!(lunarius.power_min, 2 * solarius.power_min);
    assert_eq!(lunarius.power_max, 2 * solarius.power_max);
}
