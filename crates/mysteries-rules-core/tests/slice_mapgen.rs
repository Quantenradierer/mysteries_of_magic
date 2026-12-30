//! Slice map generator (T-029): seeded, land share in band, mapgen stream only, rollback on
//! refusal. Terrain codes are test values; the real IDs come from data/test-content in the
//! `terrain_codes_come_from_test_content` test.

use mysteries_core::tx::transact;
use mysteries_core::{GameState, Reject};
use mysteries_rules::Rules;
use mysteries_rules_core::mapgen::{map_hash, GenError, MapGenerator, SliceGenerator};

const PLAIN: u8 = 0;
const FOREST: u8 = 1;
const MOUNTAIN: u8 = 2;
const OCEAN: u8 = 3;

fn generator() -> SliceGenerator {
    SliceGenerator::new(OCEAN, vec![PLAIN, FOREST, MOUNTAIN]).expect("valid terrains")
}

/// A fresh game with a `width` × `height` plane and the generator run over it.
fn run(
    seed: u64,
    width: u16,
    height: u16,
    params: serde_json::Value,
) -> Result<GameState, GenError> {
    let mut s = GameState::new(seed, width, height);
    let rules = Rules::new();
    let gen = generator();
    let mut failure = None;
    let written = transact(&mut s, |tx| {
        gen.generate(&params, &rules, tx, &mut |_| {}).map_err(|e| {
            failure = Some(e);
            Reject::OutOfBounds
        })
    });
    match (written, failure) {
        (Ok(_), _) => Ok(s),
        (Err(_), Some(e)) => Err(e),
        (Err(_), None) => panic!("transact failed without a generator error"),
    }
}

fn default_params() -> serde_json::Value {
    serde_json::json!({})
}

fn land_tiles(s: &GameState) -> usize {
    s.map.terrain.iter().filter(|&&t| t != OCEAN).count()
}

#[test]
fn same_seed_gives_the_same_map_hash() {
    let a = run(7, 30, 20, default_params()).unwrap();
    let b = run(7, 30, 20, default_params()).unwrap();
    assert_eq!(map_hash(&a), map_hash(&b));
    assert_eq!(a.map.terrain, b.map.terrain);
}

#[test]
fn different_seeds_give_different_maps() {
    let hashes: Vec<u64> = (1..=20)
        .map(|seed| map_hash(&run(seed, 30, 20, default_params()).unwrap()))
        .collect();
    for (i, a) in hashes.iter().enumerate() {
        for b in &hashes[i + 1..] {
            assert_ne!(a, b, "two of twenty seeds gave the same map");
        }
    }
}

#[test]
fn default_size_is_thirty_by_twenty() {
    let s = run(1, 30, 20, default_params()).unwrap();
    assert_eq!(s.map.planes[0].width, 30);
    assert_eq!(s.map.planes[0].height, 20);
    assert_eq!(s.map.terrain.len(), 600);
}

#[test]
fn land_share_stays_in_the_configured_band_over_twenty_seeds() {
    let params = serde_json::json!({ "landMinPct": 30, "landMaxPct": 50 });
    for seed in 1..=20u64 {
        let s = run(seed, 30, 20, params.clone()).unwrap();
        let total = s.map.terrain.len();
        let pct = land_tiles(&s) * 100 / total;
        assert!(
            (30..=50).contains(&pct),
            "seed {seed}: land share {pct}% outside 30..=50"
        );
    }
}

#[test]
fn only_the_configured_terrains_are_written() {
    let s = run(3, 30, 20, default_params()).unwrap();
    assert!(s
        .map
        .terrain
        .iter()
        .all(|t| [PLAIN, FOREST, MOUNTAIN, OCEAN].contains(t)));
    assert!(s.map.terrain.contains(&OCEAN));
    assert!(s.map.terrain.iter().any(|&t| t != OCEAN));
}

#[test]
fn generation_draws_only_from_the_mapgen_stream() {
    let s = run(5, 30, 20, default_params()).unwrap();
    assert!(s.rng.iter().next().is_some(), "the mapgen stream was used");
    assert!(
        s.rng.iter().all(|(key, _)| key.name == "mapgen"),
        "no other stream is touched"
    );
}

#[test]
fn progress_is_reported_and_ends_at_one_hundred() {
    let mut s = GameState::new(9, 30, 20);
    let rules = Rules::new();
    let gen = generator();
    let mut seen = Vec::new();
    transact(&mut s, |tx| {
        gen.generate(&default_params(), &rules, tx, &mut |p| seen.push(p))
            .map_err(|_| Reject::Overflow)
    })
    .unwrap();
    assert_eq!(seen.last(), Some(&100));
    assert!(
        seen.windows(2).all(|w| w[0] <= w[1]),
        "progress never goes back"
    );
}

#[test]
fn a_size_other_than_the_plane_is_refused_and_changes_nothing() {
    let mut s = GameState::new(4, 30, 20);
    let before = s.hash();
    let rules = Rules::new();
    let gen = generator();
    let params = serde_json::json!({ "width": 40, "height": 20 });
    let result = transact(&mut s, |tx| {
        gen.generate(&params, &rules, tx, &mut |_| {})
            .map_err(|_| Reject::OutOfBounds)
    });
    assert!(result.is_err());
    assert_eq!(s.hash(), before);
}

#[test]
fn unknown_params_and_a_backwards_band_are_refused() {
    let unknown = run(1, 30, 20, serde_json::json!({ "colour": "green" }));
    assert!(matches!(unknown, Err(GenError::Params(_))));
    let backwards = run(
        1,
        30,
        20,
        serde_json::json!({ "landMinPct": 60, "landMaxPct": 40 }),
    );
    assert!(matches!(backwards, Err(GenError::Params(_))));
}

#[test]
fn a_generator_needs_land_terrains_that_are_not_ocean() {
    assert!(SliceGenerator::new(OCEAN, vec![]).is_err());
    assert!(SliceGenerator::new(OCEAN, vec![OCEAN]).is_err());
}

#[test]
fn the_schema_names_every_param() {
    let schema = serde_json::to_value(generator().params_schema()).unwrap();
    let props = &schema["properties"];
    for key in ["width", "height", "landMinPct", "landMaxPct"] {
        assert!(props.get(key).is_some(), "schema lists {key}");
    }
}

#[test]
fn terrain_codes_come_from_test_content() {
    use mysteries_modhost::{build_content, load_mods, ModFiles, ModSource, Record};
    use std::path::PathBuf;
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/test-content");
    let mut files = ModFiles::new();
    let mut stack = vec![dir.clone()];
    while let Some(d) = stack.pop() {
        for entry in std::fs::read_dir(&d).unwrap() {
            let path = entry.unwrap().path();
            if path.is_dir() {
                stack.push(path);
            } else {
                let rel = path
                    .strip_prefix(&dir)
                    .unwrap()
                    .to_string_lossy()
                    .replace('\\', "/");
                files.insert(rel, std::fs::read(&path).unwrap());
            }
        }
    }
    let loaded = load_mods(
        vec![ModSource {
            label: "data/test-content".into(),
            files,
        }],
        &semver::Version::new(1, 2, 0),
    )
    .unwrap();
    let content = build_content(&loaded).unwrap();
    let mut terrains: Vec<&str> = content
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Terrain(t) => Some(t.id.as_str()),
            _ => None,
        })
        .collect();
    terrains.sort_unstable();
    assert_eq!(
        terrains,
        [
            "test:terrain/forest",
            "test:terrain/mountain",
            "test:terrain/ocean",
            "test:terrain/plain"
        ]
    );
}
