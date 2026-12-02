//! Loading pipeline: discovery, file globs, JSON parse and hand-off, in load order
//! (architecture §6, "Classic content: sources and the original data files").

use mom_modhost::{glob_match, load_mods, LoadedMod, ModError, ModFiles, ModSource};
use semver::Version;

fn engine() -> Version {
    Version::new(1, 2, 0)
}

/// A mod's files: its manifest with the given `dependsOn`/`loadAfter` members, plus `files`.
fn mod_files(id: &str, extra: &str, files: &[(&str, &str)]) -> ModFiles {
    let manifest = format!(
        r#"{{"id":"{id}","version":"1.0.0","tier":"data","engine":"^1.0.0","schemaVersion":1,"content":["content/**/*.json"],"patches":["patches/*.json"]{extra}}}"#
    );
    let mut out = ModFiles::new();
    out.insert("mod.json".into(), manifest.into_bytes());
    for (path, body) in files {
        out.insert((*path).into(), body.as_bytes().to_vec());
    }
    out
}

fn source(label: &str, files: ModFiles) -> ModSource {
    ModSource {
        label: label.into(),
        files,
    }
}

fn ids(loaded: &[LoadedMod]) -> Vec<&str> {
    loaded.iter().map(|m| m.manifest.id.as_str()).collect()
}

fn three_sources() -> Vec<ModSource> {
    vec![
        source(
            "a-folder",
            mod_files("alpha", "", &[("content/units.json", r#"[{"id":"a1"}]"#)]),
        ),
        source(
            "b-folder",
            mod_files(
                "beta",
                r#","dependsOn":{"alpha":"^1.0.0"}"#,
                &[
                    ("content/b.json", "{}"),
                    ("content/deep/c.json", "[1,2]"),
                    ("patches/fix.json", "[]"),
                ],
            ),
        ),
        source(
            "c-folder",
            mod_files("gamma", "", &[("content/g.json", r#""gamma""#)]),
        ),
    ]
}

#[test]
fn same_mods_in_any_input_order_give_the_same_handoff() {
    let reference = load_mods(three_sources(), &engine()).expect("loads");
    assert_eq!(ids(&reference), vec!["alpha", "beta", "gamma"]);

    // Every rotation and the reverse of the input.
    let base = three_sources();
    for shift in 0..base.len() {
        let mut rotated = base.clone();
        rotated.rotate_left(shift);
        assert_eq!(load_mods(rotated.clone(), &engine()).unwrap(), reference);
        rotated.reverse();
        assert_eq!(load_mods(rotated, &engine()).unwrap(), reference);
    }
}

#[test]
fn content_is_handed_over_as_parsed_json_in_path_order() {
    let loaded = load_mods(three_sources(), &engine()).expect("loads");
    let beta = &loaded[1];
    let paths: Vec<&str> = beta.content.iter().map(|c| c.path.as_str()).collect();
    assert_eq!(paths, vec!["content/b.json", "content/deep/c.json"]);
    assert_eq!(beta.content[1].value, serde_json::json!([1, 2]));
    assert_eq!(loaded[0].source, "a-folder");
}

#[test]
fn a_content_file_that_is_not_json_stops_the_load_and_names_mod_and_file() {
    let bad = source(
        "bad-folder",
        mod_files("frost", "", &[("content/bad.json", "{\n  oops}")]),
    );
    let err = load_mods(vec![bad], &engine()).expect_err("must stop");
    match &err {
        ModError::Content {
            source,
            mod_id,
            file,
            line,
            column,
            ..
        } => {
            assert_eq!(source, "bad-folder");
            assert_eq!(mod_id, "frost");
            assert_eq!(file, "content/bad.json");
            assert_eq!((*line, *column), (2, 3));
        }
        other => panic!("expected a content error, got {other:?}"),
    }
    let text = err.to_string();
    assert!(text.contains("frost") && text.contains("content/bad.json"));
}

#[test]
fn a_folder_without_mod_json_is_a_manifest_error_with_its_label() {
    let mut files = mod_files("x", "", &[]);
    files.remove("mod.json");
    let err = load_mods(vec![source("loose-folder", files)], &engine()).unwrap_err();
    assert_eq!(
        err,
        ModError::Manifest {
            source: "loose-folder".into(),
            mod_id: String::new(),
            message: "mod.json is missing".into(),
        }
    );
}

#[test]
fn a_broken_manifest_names_its_source() {
    let mut files = mod_files("x", "", &[]);
    files.insert("mod.json".into(), b"{".to_vec());
    let err = load_mods(vec![source("broken.zip", files)], &engine()).unwrap_err();
    assert!(matches!(
        &err,
        ModError::Manifest { source, .. } if source == "broken.zip"
    ));
}

#[test]
fn globs_select_only_the_mods_own_matching_files() {
    let alpha = source(
        "a",
        mod_files(
            "alpha",
            "",
            &[
                ("content/a.json", "{}"),
                ("content/deep/b.json", "{}"),
                ("content/readme.txt", "not data"),
                ("patches/p.json", "[]"),
                ("patches/old/q.json", "[]"),
                ("elsewhere/e.json", "{}"),
            ],
        ),
    );
    // Its files must never leak into another mod's selection.
    let beta = source("b", mod_files("beta", "", &[("content/z.json", "{}")]));
    let loaded = load_mods(vec![alpha, beta], &engine()).expect("loads");

    let a = &loaded[0];
    let content: Vec<&str> = a.content.iter().map(|c| c.path.as_str()).collect();
    let patches: Vec<&str> = a.patches.iter().map(|p| p.path.as_str()).collect();
    assert_eq!(content, vec!["content/a.json", "content/deep/b.json"]);
    assert_eq!(patches, vec!["patches/p.json"]);
    assert_eq!(loaded[1].content.len(), 1);
    assert_eq!(loaded[1].content[0].path, "content/z.json");
}

#[test]
fn patch_bytes_are_handed_over_unparsed() {
    let raw = "this is not JSON, and that is fine for a patch";
    let s = source("p", mod_files("pat", "", &[("patches/raw.json", raw)]));
    let loaded = load_mods(vec![s], &engine()).expect("loads");
    assert!(loaded[0].content.is_empty());
    assert_eq!(loaded[0].patches[0].path, "patches/raw.json");
    assert_eq!(loaded[0].patches[0].bytes, raw.as_bytes());
}

#[test]
fn glob_star_question_and_double_star() {
    // `**` spans any number of segments, `*` and `?` stay inside one segment.
    assert!(glob_match("content/**/*.json", "content/units.json"));
    assert!(glob_match("content/**/*.json", "content/a/b/c.json"));
    assert!(glob_match("**/*.json", "x/y.json"));
    assert!(glob_match("content/**", "content/a/b.txt"));
    assert!(!glob_match("content/**", "content"));
    assert!(glob_match("patches/*.json", "patches/p.json"));
    assert!(!glob_match("patches/*.json", "patches/old/q.json"));
    assert!(!glob_match("content/**/*.json", "content/a/readme.txt"));
    assert!(!glob_match("content/**/*.json", "other/content/x.json"));
    assert!(glob_match("units-?.json", "units-1.json"));
    assert!(!glob_match("units-?.json", "units-12.json"));
    assert!(!glob_match("units-?.json", "units-.json"));
    assert!(glob_match("*.json", "a.json"));
    assert!(!glob_match("*.json", "a/b.json"));
}
