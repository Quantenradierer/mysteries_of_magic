//! T-102: the `event` record kind (EVT-01, EVT-04, EVT-05, EVT-06). A record loads with every
//! field, and a bad shape is refused with its JSON path. Neutral test content only.

use mysteries_modhost::{build_content, load_mods, EventKind, EventVictim, ModSource, Record};

use crate::common::{engine, read_mod_dir};

fn test_content() -> mysteries_modhost::Content {
    let dir = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/test-content");
    let source = ModSource {
        label: "data/test-content".into(),
        files: read_mod_dir(&dir),
    };
    let loaded = load_mods(vec![source], &engine()).expect("test content loads");
    build_content(&loaded).expect("records parse")
}

#[test]
fn an_event_record_loads_with_all_its_fields() {
    let content = test_content();
    let entry = content
        .get("test:event/instant-bad")
        .expect("event record loads");
    let Record::Event(e) = &entry.record else {
        panic!("not an event record");
    };
    assert_eq!(e.event_kind, EventKind::Instant);
    assert_eq!(e.weight, 10);
    assert!(!e.good);
    assert_eq!(e.victim, EventVictim::Wizard);
    assert_eq!(e.exclusivity_group.as_deref(), Some("test:group/moon"));
    assert_eq!(e.minimum_turn, 5);
    assert_eq!(e.effects.len(), 1);
    assert!(e.end_trigger.is_none());
    assert_eq!(e.name_key.as_deref(), Some("test/event/instant-bad"));

    let Record::Event(c) = &content
        .get("test:event/condition-good")
        .expect("condition loads")
        .record
    else {
        panic!("not an event record");
    };
    assert_eq!(c.event_kind, EventKind::Condition);
    assert_eq!(c.victim, EventVictim::None);
    assert_eq!(c.minimum_turn, 0);
    assert!(c.end_trigger.is_some());
}

#[test]
fn an_unknown_event_member_is_refused_with_its_path() {
    let files = [(
        "content/events.json",
        r#"[{"kind":"event","id":"test:event/bad","eventKind":"instant","weight":1,"good":true,"fire":1}]"#,
    )];
    let mut mod_files = mysteries_modhost::ModFiles::new();
    for (k, v) in files {
        mod_files.insert(k.to_string(), v.as_bytes().to_vec());
    }
    mod_files.insert(
        "mod.json".into(),
        br#"{"id":"bad-events","version":"0.1.0","tier":"data","engine":"^1.0.0","schemaVersion":1,"affectsSim":true,"content":["content/*.json"]}"#.to_vec(),
    );
    let loaded = load_mods(
        vec![ModSource {
            label: "bad".into(),
            files: mod_files,
        }],
        &engine(),
    )
    .expect("mod loads");
    let err = build_content(&loaded).expect_err("unknown member refused");
    assert!(format!("{err:?}").contains("fire"), "{err:?}");
}
