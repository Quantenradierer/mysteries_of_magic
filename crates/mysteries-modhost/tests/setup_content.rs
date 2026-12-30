//! T-056: the setup data (difficulty and banner records, setup constants) lives in
//! `data/core-content` and loads through the public loader.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::PathBuf;

use mysteries_modhost::Record;

use crate::common::core_content;

#[test]
fn difficulty_records_hold_the_starting_gold_in_index_order() {
    let content = core_content();
    let mut levels: Vec<(u32, String, i64)> = content
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Difficulty(d) => Some((d.index, d.id.clone(), d.starting_gold)),
            _ => None,
        })
        .collect();
    levels.sort();
    let gold: Vec<i64> = levels.iter().map(|l| l.2).collect();
    assert_eq!(gold, vec![125, 100, 75, 50, 25]);
    let ids: Vec<&str> = levels.iter().map(|l| l.1.as_str()).collect();
    assert_eq!(
        ids,
        vec![
            "core:difficulty/intro",
            "core:difficulty/easy",
            "core:difficulty/normal",
            "core:difficulty/hard",
            "core:difficulty/impossible",
        ]
    );
}

#[test]
fn banners_are_fourteen_unique_colours_with_the_spec_names_first() {
    let content = core_content();
    let mut banners: Vec<(u32, String, String)> = content
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Banner(b) => Some((b.index, b.id.clone(), b.colour.clone())),
            _ => None,
        })
        .collect();
    banners.sort();
    assert_eq!(
        banners.len(),
        14,
        "the palette holds the 14 wizards of NFR-01"
    );
    let indexes: Vec<u32> = banners.iter().map(|b| b.0).collect();
    assert_eq!(indexes, (0..14).collect::<Vec<u32>>());
    let colours: BTreeSet<&str> = banners.iter().map(|b| b.2.as_str()).collect();
    assert_eq!(colours.len(), 14, "every banner colour is unique");
    let spec: Vec<&str> = banners.iter().take(5).map(|b| b.1.as_str()).collect();
    assert_eq!(
        spec,
        vec![
            "core:banner/blue",
            "core:banner/green",
            "core:banner/purple",
            "core:banner/red",
            "core:banner/yellow",
        ]
    );
    for b in &banners {
        assert!(b.2.starts_with('#') && b.2.len() == 7, "{} is #rrggbb", b.2);
    }
}

#[test]
fn setup_constants_hold_the_spec_limits() {
    let content = core_content();
    let setup = content
        .get("core:ruleConstants/setup")
        .expect("setup constants");
    let Record::RuleConstants(setup) = &setup.record else {
        panic!("not a ruleConstants record");
    };
    assert_eq!(setup.values["maxWizards"], 14);
    assert_eq!(setup.values["maxMapWidth"], 240);
    assert_eq!(setup.values["maxMapHeight"], 160);
    assert_eq!(setup.values["capitalSpacing"], 10);
    assert_eq!(setup.values["defaultMapWidth"], 60);
    assert_eq!(setup.values["defaultMapHeight"], 40);
    assert_eq!(setup.values["aiStartingGold"], 150);
    assert_eq!(setup.values["magicWeakPct"], 50);
    assert_eq!(setup.values["magicNormalPct"], 100);
    assert_eq!(setup.values["magicPowerfulPct"], 150);

    // T-058: the land shares are WLD-22's values.
    let Record::RuleConstants(land) = &content
        .get("core:ruleConstants/land")
        .expect("land shares")
        .record
    else {
        panic!("not a ruleConstants record");
    };
    assert_eq!(land.values["landSmallPct"], 20);
    assert_eq!(land.values["landMediumPct"], 30);
    assert_eq!(land.values["landLargePct"], 40);

    let climate = content
        .get("core:ruleConstants/climate")
        .expect("climate limits");
    let Record::RuleConstants(climate) = &climate.record else {
        panic!("not a ruleConstants record");
    };
    assert_eq!(climate.values["polarRows"], 7);
    assert_eq!(climate.values["majorDesertMax"], 8);
    assert_eq!(climate.values["majorSwampMax"], 8);

    let _mapgen = content
        .get("core:ruleConstants/mapgen")
        .expect("generator placeholders");
}

#[test]
fn every_setup_record_names_its_catalogue_keys() {
    let catalogue: BTreeMap<String, String> = serde_json::from_str(
        &fs::read_to_string(
            PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../packages/i18n/en.json"),
        )
        .expect("read en.json"),
    )
    .expect("en.json is a JSON object of strings");
    let content = core_content();
    for entry in content.entries() {
        let (name, desc) = match &entry.record {
            Record::Difficulty(r) => (&r.name_key, &r.desc_key),
            Record::Banner(r) => (&r.name_key, &r.desc_key),
            Record::RuleConstants(r) => (&r.name_key, &r.desc_key),
            _ => continue,
        };
        for key in [name, desc] {
            let key = key.as_deref().expect("keys are set");
            assert!(catalogue.contains_key(key), "{key} is not in en.json");
        }
    }
}
