//! AT-UNT-01 (mechanic form; UNT-01, NFR-02): every loaded unit's stats equal its data record.
//! The check reads the raw JSON of each unit record and compares it with the loaded struct, so it
//! covers any content pack that is passed in, not only the records named here.

use std::path::PathBuf;

use mysteries_modhost::content::{Combat, Ranged, RangedKind, Unit, UnitClass};
use mysteries_modhost::{build_content, load_mods, ModFiles, ModSource, Record};
use serde_json::Value as Json;

use crate::common::{engine, read_mod_dir};

/// The raw unit objects of every content file in a mod, as JSON.
fn raw_units(files: &ModFiles) -> Vec<Json> {
    let mut out = Vec::new();
    for (path, bytes) in files {
        if !path.starts_with("content/") {
            continue;
        }
        let Json::Array(records) = serde_json::from_slice(bytes).expect("content is JSON") else {
            panic!("{path} is not an array of records");
        };
        out.extend(records.into_iter().filter(|r| r["kind"] == "unit"));
    }
    out
}

fn check_pack(label: &str, files: ModFiles) -> usize {
    let raw = raw_units(&files);
    let source = ModSource {
        label: label.into(),
        files,
    };
    let loaded = load_mods(vec![source], &engine()).expect("pack loads");
    let content = build_content(&loaded).expect("records parse");
    let units: Vec<&Unit> = content
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Unit(u) => Some(u),
            _ => None,
        })
        .collect();
    assert_eq!(units.len(), raw.len(), "{label}: every unit record loads");
    for json in &raw {
        let id = json["id"].as_str().expect("unit has an id");
        let unit = units
            .iter()
            .find(|u| u.id == id)
            .unwrap_or_else(|| panic!("{label}: {id} is loaded"));
        assert_unit_matches(json, unit);
    }
    raw.len()
}

/// Each stat of the loaded unit equals the value its record gives, or the documented default.
fn assert_unit_matches(json: &Json, unit: &Unit) {
    let id = &unit.id;
    assert_eq!(
        json["cost"].as_u64(),
        Some(u64::from(unit.cost)),
        "{id} cost"
    );
    assert_eq!(
        json["moves"].as_u64(),
        Some(u64::from(unit.moves)),
        "{id} moves"
    );
    assert_eq!(json["race"].as_str(), Some(unit.race.as_str()), "{id} race");
    assert_eq!(
        json["resistance"].as_u64().unwrap_or(0),
        u64::from(unit.resistance),
        "{id} resistance"
    );
    assert_eq!(
        json["toHit"].as_u64().unwrap_or(0),
        u64::from(unit.to_hit),
        "{id} to-hit"
    );
    assert_eq!(
        json["toDefend"].as_u64().unwrap_or(0),
        u64::from(unit.to_defend),
        "{id} to-defend"
    );
    assert_eq!(
        json["upkeepFood"].as_u64().unwrap_or(0),
        u64::from(unit.upkeep_food),
        "{id} food upkeep"
    );
    let abilities: Vec<&str> = json["abilities"]
        .as_array()
        .map(|a| a.iter().map(|v| v.as_str().expect("ability ID")).collect())
        .unwrap_or_default();
    let loaded: Vec<&str> = unit.abilities.iter().map(String::as_str).collect();
    assert_eq!(abilities, loaded, "{id} abilities");
    let expected_combat = json.get("combat").map(|c| Combat {
        figures: c["figures"].as_u64().unwrap_or(1) as u8,
        hits: c["hits"].as_u64().unwrap_or(1) as u8,
        melee: c["melee"].as_u64().unwrap_or(0) as u8,
        defence: c["defence"].as_u64().unwrap_or(0) as u8,
    });
    assert_eq!(unit.combat, expected_combat, "{id} combat");
    let expected_ranged = json.get("ranged").map(|r| Ranged {
        kind: match r["kind"].as_str().expect("ranged kind") {
            "missile" => RangedKind::Missile,
            "magic" => RangedKind::Magic,
            "boulder" => RangedKind::Boulder,
            other => panic!("{id}: unknown ranged kind {other}"),
        },
        strength: r["strength"].as_u64().expect("ranged strength") as u8,
        ammo: r["ammo"].as_u64().unwrap_or(0) as u8,
    });
    assert_eq!(unit.ranged, expected_ranged, "{id} ranged");
    assert_eq!(
        unit.class,
        UnitClass::Normal,
        "{id} class defaults to normal"
    );
}

#[test]
fn test_content_units_match_their_records() {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/test-content");
    assert!(check_pack("data/test-content", read_mod_dir(&dir)) >= 1);
}

#[test]
fn ranged_and_ability_fields_load_from_a_record() {
    let mut files = ModFiles::new();
    files.insert(
        "mod.json".into(),
        br#"{"id":"unit-records","version":"0.1.0","tier":"data","engine":"^1.0.0",
            "schemaVersion":1,"affectsSim":true,"content":["content/*.json"]}"#
            .to_vec(),
    );
    files.insert(
        "content/units.json".into(),
        br#"[
          {"kind":"race","id":"test:race/folk","hireCost":3},
          {"kind":"unit","id":"test:unit/archer","cost":30,"moves":1,"race":"test:race/folk",
           "combat":{"figures":1,"hits":1,"melee":1,"defence":0},
           "ranged":{"kind":"missile","strength":3,"ammo":8},
           "resistance":2,"abilities":["test:ability/first-strike"],
           "toHit":2,"toDefend":1,"upkeepFood":1},
          {"kind":"unit","id":"test:unit/mage","cost":40,"moves":1,"race":"test:race/folk",
           "ranged":{"kind":"magic","strength":2}}
        ]"#
        .to_vec(),
    );
    assert_eq!(check_pack("inline", files), 2);
}

#[test]
fn unknown_ranged_kind_is_refused() {
    let mut files = ModFiles::new();
    files.insert(
        "mod.json".into(),
        br#"{"id":"unit-bad","version":"0.1.0","tier":"data","engine":"^1.0.0",
            "schemaVersion":1,"affectsSim":true,"content":["content/*.json"]}"#
            .to_vec(),
    );
    files.insert(
        "content/units.json".into(),
        br#"[{"kind":"race","id":"test:race/folk","hireCost":3},
             {"kind":"unit","id":"test:unit/x","cost":1,"moves":1,"race":"test:race/folk",
              "ranged":{"kind":"laser","strength":1}}]"#
            .to_vec(),
    );
    let source = ModSource {
        label: "bad".into(),
        files,
    };
    let loaded = load_mods(vec![source], &engine());
    let refused = match loaded {
        Err(_) => true,
        Ok(mods) => build_content(&mods).is_err(),
    };
    assert!(
        refused,
        "a ranged kind outside missile, magic, boulder is refused"
    );
}
