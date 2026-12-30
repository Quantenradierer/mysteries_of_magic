//! T-123 acceptance (native half): change a test unit's melee in a mod, the preview returns the new
//! value with its explain trace, and the exported zip validates. The WASM half is
//! `packages/client-web/test/editor-wasm.test.ts` over the same operations.

use std::collections::BTreeMap;
use std::io::Read;
use std::path::{Path, PathBuf};

use mysteries_editor::{export_zip, preview_unit, validate, Bytes, Project, Source};

const SPEARMAN: &str = "test:unit/spearman";

fn root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../data/test-content")
}

fn read_folder(dir: &Path, prefix: &str, out: &mut BTreeMap<String, Bytes>) {
    for entry in std::fs::read_dir(dir).unwrap() {
        let path = entry.unwrap().path();
        let name = format!("{prefix}{}", path.file_name().unwrap().to_str().unwrap());
        if path.is_dir() {
            read_folder(&path, &format!("{name}/"), out);
        } else {
            out.insert(name, Bytes(std::fs::read(&path).unwrap()));
        }
    }
}

/// The test content mod's files.
fn files() -> BTreeMap<String, Bytes> {
    let mut out = BTreeMap::new();
    read_folder(&root(), "", &mut out);
    out
}

fn project(files: BTreeMap<String, Bytes>) -> Vec<Source> {
    vec![Source {
        label: "test-content".into(),
        files,
    }]
}

/// The mod with the spearman's melee set to `melee` in `content/units.json`.
fn with_melee(melee: u8) -> BTreeMap<String, Bytes> {
    let mut files = files();
    let units = files.get_mut("content/units.json").expect("units file");
    let text = String::from_utf8(units.0.clone()).unwrap();
    let edited = text.replacen("\"melee\": 1", &format!("\"melee\": {melee}"), 1);
    assert_ne!(text, edited, "the spearman's melee is in the file");
    units.0 = edited.into_bytes();
    files
}

fn melee_of(sources: &[Source]) -> (i64, Vec<String>) {
    let preview = preview_unit(sources, SPEARMAN).expect("the unit previews");
    let melee = preview
        .stats
        .iter()
        .find(|s| s.stat == "melee")
        .expect("melee");
    let labels = melee
        .explanation
        .steps
        .iter()
        .map(|step| step.label.0.clone())
        .collect();
    (melee.points, labels)
}

#[test]
fn the_unchanged_test_content_validates_and_previews_its_melee() {
    let sources = project(files());
    let report = validate(&Project {
        sources: sources.clone(),
    });
    assert!(report.ok, "{:?}", report.problems);
    assert_eq!(report.mods, vec!["test-content".to_string()]);
    let (points, labels) = melee_of(&sources);
    assert_eq!(points, 1);
    assert!(
        labels.iter().any(|l| l == "core:combat.unit-base"),
        "the trace names the record's base: {labels:?}"
    );
}

#[test]
fn a_changed_melee_previews_with_its_trace_and_the_exported_zip_validates() {
    let changed = with_melee(3);
    let sources = project(changed.clone());
    let (points, labels) = melee_of(&sources);
    assert_eq!(points, 3, "the preview returns the new melee");
    assert!(!labels.is_empty(), "with its explain trace");
    let preview = preview_unit(&sources, SPEARMAN).unwrap();
    let melee = &preview.stats[0].explanation;
    assert_eq!(melee.value, 3000, "fixed point at scale 3");
    assert_eq!(melee.steps.last().map(|s| s.result), Some(3000));

    // The exported zip holds the same files and validates when read back.
    let zip_bytes = export_zip(&changed).expect("the zip writes");
    let mut archive = zip::ZipArchive::new(std::io::Cursor::new(zip_bytes.clone())).unwrap();
    let mut read = BTreeMap::new();
    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).unwrap();
        let mut data = Vec::new();
        entry.read_to_end(&mut data).unwrap();
        read.insert(entry.name().unwrap().to_string(), Bytes(data));
    }
    assert_eq!(read, changed, "the zip holds exactly the files");
    let report = validate(&Project {
        sources: project(read.clone()),
    });
    assert!(report.ok, "{:?}", report.problems);
    assert_eq!(melee_of(&project(read)).0, 3, "and still previews melee 3");
    assert_eq!(
        export_zip(&changed).unwrap(),
        zip_bytes,
        "the same files give the same bytes"
    );
}

#[test]
fn an_invalid_edit_is_reported_with_its_mod_file_and_path() {
    let mut broken = files();
    let units = broken.get_mut("content/units.json").unwrap();
    let text = String::from_utf8(units.0.clone()).unwrap();
    units.0 = text
        .replacen("\"melee\": 1", "\"melee\": \"many\"", 1)
        .into_bytes();
    let report = validate(&Project {
        sources: project(broken.clone()),
    });
    assert!(!report.ok);
    let problem = &report.problems[0];
    assert_eq!(problem.mod_id, "test-content");
    assert_eq!(problem.file, "content/units.json");
    assert!(problem.path.contains("melee"), "path: {}", problem.path);
    assert!(preview_unit(&project(broken), SPEARMAN).is_err());
}

#[test]
fn an_unknown_unit_does_not_preview() {
    let err = preview_unit(&project(files()), "test:unit/nobody").unwrap_err();
    assert!(err.contains("no unit"), "{err}");
}
