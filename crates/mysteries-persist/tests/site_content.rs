//! T-059 acceptance against the core data: the map the core site
//! records make has the counts, power ranges, towers and encounter records the records say.
//! AT-WLD-01, AT-WLD-13, AT-WLD-18. The terrain codes are test values (T-124 gives the real ones).

use crate::common::read_mod_dir;
use std::path::PathBuf;

use mysteries_core::portal::CLEARED;
use mysteries_core::state::{ComponentKey, GameState, Site};
use mysteries_core::tx::transact;
use mysteries_core::units::PLANE;
use mysteries_core::Reject;
use mysteries_map::{MapState, PlaneDef, TileRef};
use mysteries_modhost::{build_content, load_mods, Content, ModSource, Record};
use mysteries_persist::setup::{guardian_tables, site_tables};
use mysteries_rules::Rules;
use mysteries_rules_core::base_mapgen::{BaseGenerator, BaseTables};
use mysteries_rules_core::core_mapgen::CoreGenerator;
use mysteries_rules_core::encounter_sites::{
    BOOK_REALM_KEY, LAIR_TYPE_KEY, REALM_KEY, TREASURE_KEY,
};
use mysteries_rules_core::mapgen::MapGenerator;
use mysteries_rules_core::setup::UNIT_TYPE;
use mysteries_rules_core::site_mapgen::{SiteGenerator, KIND_KEY, POWER_KEY};
use mysteries_std::value::Value as Field;
use semver::Version;
use serde_json::json;

const PLAIN: u8 = 0;
const OCEAN: u8 = 3;
const GRASS: u8 = 7;

fn core_content() -> Content {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content");
    let source = ModSource {
        label: "data/core-content".into(),
        files: read_mod_dir(&dir),
    };
    let loaded = load_mods(vec![source], &Version::new(1, 0, 0)).expect("loads");
    build_content(&loaded).expect("builds")
}

fn record<'a>(content: &'a Content, id: &str) -> &'a mysteries_modhost::Site {
    content
        .entries()
        .iter()
        .find_map(|e| match &e.record {
            Record::Site(s) if s.id == id => Some(s),
            _ => None,
        })
        .expect("site record")
}

fn base() -> BaseGenerator {
    BaseGenerator::new(BaseTables {
        ocean: OCEAN,
        base: vec![(PLAIN, 1)],
        polar: Vec::new(),
        polar_pct: 0,
        polar_rows: 0,
        caps: Vec::new(),
    })
    .expect("valid tables")
}

fn two_planes(seed: u64) -> GameState {
    let mut s = GameState::new(seed, 60, 40);
    let plane = |id: u8| PlaneDef {
        id,
        key: "test:plane/main".into(),
        width: 60,
        height: 40,
        wrap_x: true,
        wrap_y: false,
        temporary: false,
    };
    s.map = MapState::new(vec![plane(0), plane(1)]).expect("two planes");
    s
}

/// The core kinds, read from the core records, on a 60 × 40 two-plane world at 30 per cent
/// land.
fn core_world(seed: u64) -> GameState {
    let content = core_content();
    let tables = site_tables(&content, OCEAN, &|id| {
        (id == "core:terrain/grassland").then_some(GRASS)
    })
    .expect("site tables read from the core records");
    let gen = CoreGenerator::new(base(), SiteGenerator::new(tables).expect("kinds check"));
    let mut s = two_planes(seed);
    let rules = Rules::new();
    transact(&mut s, |tx| {
        gen.generate_steps(&json!({ "landPct": 30 }), &rules, tx, &mut |_| {})
            .map_err(|_| Reject::OutOfBounds)
    })
    .expect("generation succeeds");
    s
}

fn kind(s: &GameState, id: &str) -> Vec<Site> {
    s.sites
        .iter()
        .map(|(_, v)| v.clone())
        .filter(
            |v| matches!(v.c.get(&ComponentKey::from(KIND_KEY)), Some(Field::Text(t)) if t == id),
        )
        .collect()
}

fn gap(a: (u16, u16), b: (u16, u16)) -> u16 {
    let dx = a.0.abs_diff(b.0);
    dx.min(60 - dx).max(a.1.abs_diff(b.1))
}

#[test]
fn the_records_read_into_kinds_with_the_record_numbers() {
    let content = core_content();
    let tables = site_tables(&content, OCEAN, &|_| Some(GRASS)).expect("reads");
    let node = tables
        .kinds
        .iter()
        .find(|k| k.id == "core:site/node")
        .unwrap();
    assert_eq!(node.per_plane.len(), 2);
    assert_eq!(
        node.per_plane[0].count,
        record(&content, "core:site/node").per_plane[0].count
    );
    assert_eq!(tables.tower_terrain, GRASS);
}

#[test]
fn a_tower_record_without_a_known_terrain_is_refused() {
    let content = core_content();
    assert!(site_tables(&content, OCEAN, &|_| None).is_err());
}

#[test]
fn node_counts_and_power_ranges_per_plane_match_the_core_records() {
    // AT-WLD-01 against the node record: its per-plane counts and power ranges.
    let content = core_content();
    let node = record(&content, "core:site/node");
    for seed in 1..=3u64 {
        let s = core_world(seed);
        let nodes = kind(&s, "core:site/node");
        for (plane, p) in node.per_plane.iter().enumerate() {
            let here: Vec<&Site> = nodes
                .iter()
                .filter(|n| usize::from(n.plane) == plane)
                .collect();
            assert_eq!(here.len(), p.count as usize, "seed {seed} plane {plane}");
            for n in here {
                let Some(Field::Int(power)) = n.c.get(&ComponentKey::from(POWER_KEY)) else {
                    panic!("node without power");
                };
                assert!(
                    (i64::from(p.power_min)..=i64::from(p.power_max)).contains(power),
                    "power {power} outside {}..={}",
                    p.power_min,
                    p.power_max
                );
            }
        }
    }
}

#[test]
fn towers_are_on_the_same_squares_on_both_planes_and_four_from_nodes() {
    // AT-WLD-13 against the tower record: six towers, the same x and y on both planes.
    let content = core_content();
    let count = record(&content, "core:site/tower").count;
    let s = core_world(4);
    let ends = kind(&s, "core:site/tower");
    assert_eq!(ends.len() as u32, count * 2, "two ends per tower");
    let nodes = kind(&s, "core:site/node");
    for end in ends.iter().filter(|e| e.plane == 0) {
        assert!(
            ends.iter()
                .any(|o| o.plane == 1 && o.x == end.x && o.y == end.y),
            "tower at {:?} on both planes",
            (end.x, end.y)
        );
        for n in &nodes {
            assert!(
                // A relaxed search may place a tower nearer (design, T-836), never below 1.
                gap((end.x, end.y), (n.x, n.y)) >= 1,
                "tower too near a node"
            );
        }
    }
    for end in ends.iter().filter(|e| e.plane == 0) {
        assert_eq!(
            end.portal_to,
            Some(TileRef {
                plane: 1,
                x: end.x,
                y: end.y
            })
        );
    }
}

#[test]
fn encounter_records_per_kind_match_the_core_counts() {
    // AT-WLD-18: 12 tower records (6 towers on 2 planes), 30 nodes, 25 strong and 32 weak lairs.
    let content = core_content();
    let s = core_world(5);
    let towers = record(&content, "core:site/tower").count * 2;
    let nodes: u32 = record(&content, "core:site/node")
        .per_plane
        .iter()
        .map(|p| p.count)
        .sum();
    assert_eq!(kind(&s, "core:site/tower").len() as u32, towers);
    assert_eq!(kind(&s, "core:site/node").len() as u32, nodes);
    assert_eq!(
        kind(&s, "core:site/lair-strong").len() as u32,
        record(&content, "core:site/lair-strong").count
    );
    assert_eq!(
        kind(&s, "core:site/lair-weak").len() as u32,
        record(&content, "core:site/lair-weak").count
    );
    // design: every lair is drawn as one of its kind's seven types, which carries its book realm.
    for id in ["core:site/lair-strong", "core:site/lair-weak"] {
        let types = &record(&content, id).lair_types;
        for lair in kind(&s, id) {
            let drawn = match lair.c.get(&ComponentKey::from(LAIR_TYPE_KEY)) {
                Some(Field::Text(t)) => t.clone(),
                other => panic!("a lair without a type: {other:?}"),
            };
            let ty = types
                .iter()
                .find(|t| t.id == drawn)
                .expect("the drawn type is one of the kind's types");
            let book = lair.c.get(&ComponentKey::from(BOOK_REALM_KEY));
            assert_eq!(
                book.cloned(),
                ty.book_realm.clone().map(Field::Text),
                "a lair's book realm is its type's"
            );
        }
    }
    assert_eq!(s.sites.iter().count(), 99);
}

/// T-063a, T-126d1: the guardian tables read the unit records with a realm and a cost, and the
/// guardian specs of the four core kinds. A summoned creature's cost is its summon spell's.
#[test]
fn guardian_tables_read_the_realm_units_and_the_guardian_kinds() {
    let core = guardian_tables(&core_content(), 2);
    let kinds: Vec<&str> = core.kinds.iter().map(|k| k.kind.as_str()).collect();
    assert_eq!(
        kinds,
        [
            "core:site/lair-strong",
            "core:site/lair-weak",
            "core:site/node",
            "core:site/tower"
        ]
    );
    let by_id = |id: &str| core.creatures.iter().find(|c| c.id == id);
    let sprites = by_id("core:unit/sprites").expect("a summoned creature is a guardian");
    assert_eq!(
        (sprites.realm.as_str(), sprites.cost),
        ("core:realm/nature", 100)
    );
    assert_eq!(core.difficulty, 2);
    // design: the record's guardianCost wins over the summon spell
    // (Rift Fiend: spell 500, table 400), gives creatures with no summon spell a cost
    // (Werewolves 250), and a transport is never a guardian (Sky Isle).
    let cost = |id: &str| by_id(id).map(|c| c.cost);
    assert_eq!(cost("core:unit/rift-fiend"), Some(400));
    assert_eq!(cost("core:unit/guardian-spirit"), Some(50));
    assert_eq!(cost("core:unit/werewolves"), Some(250));
    assert_eq!(cost("core:unit/sky-isle"), None);

    let test_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/test-content");
    let source = ModSource {
        label: "data/test-content".into(),
        files: read_mod_dir(&test_dir),
    };
    let loaded = load_mods(vec![source], &Version::new(1, 0, 0)).expect("loads");
    let content = build_content(&loaded).expect("builds");
    let tables = guardian_tables(&content, 0);
    let creature = tables
        .creatures
        .iter()
        .find(|c| c.id == "test:unit/spearman")
        .expect("a unit with a realm is a creature");
    assert_eq!(creature.realm, "test:realm/death");
    assert_eq!(creature.cost, 20);
    assert!(
        tables
            .creatures
            .iter()
            .all(|c| c.id != "test:unit/swordsman"),
        "a unit with no realm is never a guardian"
    );
}

/// design: a core lair kind has seven types, each with a book realm. Across the
/// seven, the guardian realm split is Death 9, Life 3, Nature 16 out of 28 (WLD-34).
#[test]
fn core_lair_types_carry_their_book_realm_and_the_realm_split() {
    let content = core_content();
    for id in ["core:site/lair-strong", "core:site/lair-weak"] {
        let types = &record(&content, id).lair_types;
        assert_eq!(types.len(), 7, "a d7 over seven types");
        assert!(types.iter().all(|t| t.book_realm.is_some()));
        let (mut death, mut life, mut nature) = (0, 0, 0);
        for t in types {
            for w in &t.realms {
                match w.id.as_str() {
                    "core:realm/death" => death += w.weight,
                    "core:realm/life" => life += w.weight,
                    "core:realm/nature" => nature += w.weight,
                    other => panic!("unexpected guardian realm {other}"),
                }
            }
        }
        assert_eq!((death, life, nature), (9, 3, 16), "{id}");
    }
    let types = &record(&content, "core:site/lair-strong").lair_types;
    let book = |id: &str| {
        types
            .iter()
            .find(|t| t.id == id)
            .and_then(|t| t.book_realm.clone())
    };
    assert_eq!(
        book("core:lair/ancient-temple").as_deref(),
        Some("core:realm/life")
    );
    assert_eq!(
        book("core:lair/fallen-temple").as_deref(),
        Some("core:realm/life")
    );
    assert_eq!(
        book("core:lair/dungeon").as_deref(),
        Some("core:realm/death")
    );
    assert_eq!(
        book("core:lair/monster-lair").as_deref(),
        Some("uniform")
    );
    assert_eq!(
        book("core:lair/mysterious-cave").as_deref(),
        Some("uniform")
    );
}

/// T-126d1: a seeded core map with guardians places them from the realms WLD-34 names: towers
/// from the five realms, lairs from Death, Life and Nature, each guardian unit of the site's realm.
#[test]
fn a_seeded_core_map_places_guardians_from_the_wld_34_realms() {
    let content = core_content();
    let tables = site_tables(&content, OCEAN, &|id| {
        (id == "core:terrain/grassland").then_some(GRASS)
    })
    .expect("site tables");
    let guardians = guardian_tables(&content, 2);
    let gen = CoreGenerator::new(
        base(),
        SiteGenerator::new(tables)
            .expect("kinds check")
            .with_guardians(guardians.clone()),
    );
    let mut s = two_planes(7);
    let rules = Rules::new();
    transact(&mut s, |tx| {
        gen.generate_steps(&json!({ "landPct": 30 }), &rules, tx, &mut |_| {})
            .map_err(|_| Reject::OutOfBounds)
    })
    .expect("generation succeeds");

    let realm_of = |site: &Site| match site.c.get(&ComponentKey::from(REALM_KEY)) {
        Some(Field::Text(t)) => Some(t.clone()),
        _ => None,
    };
    let (mut towers, mut lairs) = (0, 0);
    for (id, allowed) in [
        (
            "core:site/tower",
            &[
                "core:realm/death",
                "core:realm/chaos",
                "core:realm/life",
                "core:realm/nature",
                "core:realm/sorcery",
            ][..],
        ),
        (
            "core:site/lair-strong",
            &[
                "core:realm/death",
                "core:realm/chaos",
                "core:realm/life",
                "core:realm/nature",
            ][..],
        ),
        (
            "core:site/lair-weak",
            &[
                "core:realm/death",
                "core:realm/chaos",
                "core:realm/life",
                "core:realm/nature",
            ][..],
        ),
    ] {
        for site in kind(&s, id) {
            let Some(realm) = realm_of(&site) else {
                continue;
            };
            assert!(allowed.contains(&realm.as_str()), "{id}: realm {realm}");
            // Every guardian on the square is a creature of that realm and has no owner.
            let guards: Vec<_> = s
                .units
                .iter()
                .filter(|(_, u)| {
                    let plane = match u.c.get(&ComponentKey::from(PLANE)) {
                        Some(Field::Int(p)) => *p,
                        _ => 0,
                    };
                    (u.x, u.y, plane) == (site.x, site.y, i64::from(site.plane))
                        && u.owner.is_none()
                })
                .collect();
            if guards.is_empty() {
                // The budget bought nothing: the treasure waits for the first stack to enter.
                assert!(!site.c.contains_key(CLEARED), "{id}");
                assert!(site.c.contains_key(TREASURE_KEY), "{id}");
                continue;
            }
            if id == "core:site/tower" {
                towers += 1;
            } else {
                lairs += 1;
            }
            for (_, u) in guards {
                let Some(Field::Text(ty)) = u.c.get(&ComponentKey::from(UNIT_TYPE)) else {
                    panic!("guardian without a unit type");
                };
                let creature = guardians
                    .creatures
                    .iter()
                    .find(|c| &c.id == ty)
                    .expect("a guardian is a listed creature");
                assert_eq!(creature.realm, realm, "{id}");
            }
        }
    }
    assert!(towers > 0, "towers hold guardians");
    assert!(lairs > 0, "lairs hold guardians");
}
