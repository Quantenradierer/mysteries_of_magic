//! T-030a: the capital spec is a `startingCity` content record. It loads through the public
//! loader like any record; unknown members are refused. Neutral test content only.

use std::path::PathBuf;

use mysteries_modhost::{build_content, load_mods, Content, ModFiles, ModSource, Record};
use semver::Version;

use crate::common::read_mod_dir;

fn engine() -> Version {
    Version::parse("1.0.0").expect("valid version")
}

fn load(sources: Vec<ModSource>) -> Result<Content, String> {
    let loaded = load_mods(sources, &engine()).map_err(|e| format!("{e:?}"))?;
    build_content(&loaded).map_err(|e| format!("{e:?}"))
}

fn source_with_content(content: &str) -> ModSource {
    let manifest = r#"{"id":"city-mod","version":"0.1.0","tier":"data","engine":"^1.0.0","schemaVersion":1,"content":["content/*.json"],"patches":[]}"#;
    let mut files = ModFiles::new();
    files.insert("mod.json".into(), manifest.as_bytes().to_vec());
    files.insert("content/city.json".into(), content.as_bytes().to_vec());
    ModSource {
        label: "city-mod".into(),
        files,
    }
}

#[test]
fn test_content_has_a_starting_city_record() {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/test-content");
    let content = load(vec![ModSource {
        label: "data/test-content".into(),
        files: read_mod_dir(&dir),
    }])
    .expect("test content loads");
    let entry = content
        .get("test:startingCity/capital")
        .expect("the capital spec is in test content");
    let Record::StartingCity(city) = &entry.record else {
        panic!("not a startingCity record: {:?}", entry.record);
    };
    assert_eq!(city.population, 4);
    assert_eq!(city.farmers, 3);
    assert!(city.fortress);
    assert_eq!(city.buildings.len(), 2);
    assert_eq!(city.units.len(), 2);
}

#[test]
fn starting_city_refuses_unknown_members() {
    let text = r#"[{"kind":"startingCity","id":"city-mod:startingCity/x","population":4,
        "farmers":3,"fortress":true,"buildings":[],"units":[],"smithy":true}]"#;
    let err = load(vec![source_with_content(text)]).expect_err("unknown member is refused");
    assert!(err.contains("smithy"), "error names the member: {err}");
}

#[test]
fn starting_city_id_must_name_its_kind() {
    let text = r#"[{"kind":"startingCity","id":"city-mod:race/x","population":4,
        "farmers":3,"fortress":true,"buildings":[],"units":[]}]"#;
    assert!(load(vec![source_with_content(text)]).is_err());
}
