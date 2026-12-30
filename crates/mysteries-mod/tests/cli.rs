//! Integration tests for the `mysteries-mod` binary (T-119, architecture §6 Validator, §15).
//! Each test runs the real binary on scratch copies of the neutral test content.

use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Output};

fn mysteries_mod(args: &[&str]) -> Output {
    Command::new(env!("CARGO_BIN_EXE_mysteries-mod"))
        .args(args)
        .output()
        .expect("mysteries-mod runs")
}

fn code(out: &Output) -> i32 {
    out.status.code().expect("exit code")
}

fn stdout(out: &Output) -> String {
    String::from_utf8_lossy(&out.stdout).into_owned()
}

fn stderr(out: &Output) -> String {
    String::from_utf8_lossy(&out.stderr).into_owned()
}

fn test_content() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/test-content")
}

/// A fresh scratch directory under cargo's per-test-target temp dir.
fn scratch(name: &str) -> PathBuf {
    let dir = PathBuf::from(env!("CARGO_TARGET_TMPDIR")).join(format!("mysteries-mod-{name}"));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).expect("scratch dir");
    dir
}

fn copy_dir(src: &Path, dst: &Path) {
    fs::create_dir_all(dst).expect("mkdir");
    for entry in fs::read_dir(src).expect("read_dir") {
        let entry = entry.expect("entry");
        let target = dst.join(entry.file_name());
        if entry.file_type().expect("type").is_dir() {
            copy_dir(&entry.path(), &target);
        } else {
            fs::copy(entry.path(), target).expect("copy");
        }
    }
}

/// A scratch copy of the test mod that the caller can edit.
fn mod_copy(name: &str) -> PathBuf {
    let dir = scratch(name).join("mod");
    copy_dir(&test_content(), &dir);
    dir
}

/// Edit one record of `content/<file>` (found by its `id`) through serde_json.
fn edit_record(dir: &Path, file: &str, id: &str, edit: impl FnOnce(&mut serde_json::Value)) {
    let path = dir.join("content").join(file);
    let mut items: Vec<serde_json::Value> =
        serde_json::from_slice(&fs::read(&path).expect("read")).expect("json array");
    let record = items
        .iter_mut()
        .find(|r| r["id"] == id)
        .unwrap_or_else(|| panic!("no record {id} in {file}"));
    edit(record);
    fs::write(&path, serde_json::to_vec_pretty(&items).expect("serialise")).expect("write");
}

fn arg(path: &Path) -> &str {
    path.to_str().expect("utf-8 path")
}

// ---- validate ---------------------------------------------------------------

#[test]
fn validate_test_content_dir_is_ok() {
    let out = mysteries_mod(&["validate", arg(&test_content())]);
    assert_eq!(code(&out), 0, "stderr: {}", stderr(&out));
    assert!(stdout(&out).starts_with("ok:"), "stdout: {}", stdout(&out));
    assert!(stdout(&out).contains("test-content"));
}

/// The shipped mods validate together, as `mysteries-mod validate data/test-content data/core-content`
/// did as its own step in `pnpm check` and the builder gate (T-441 folded the step into this test).
#[test]
fn validate_the_shipped_mods_together_is_ok() {
    let core = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content");
    let out = mysteries_mod(&["validate", arg(&test_content()), arg(&core)]);
    assert_eq!(code(&out), 0, "stderr: {}", stderr(&out));
    assert!(stdout(&out).starts_with("ok:"), "stdout: {}", stdout(&out));
    assert!(stdout(&out).contains("core-content"));
}

#[test]
fn validate_names_mod_file_and_json_path_on_record_error() {
    let dir = mod_copy("bad-record");
    edit_record(&dir, "units.json", "test:unit/spearman", |r| {
        r["cost"] = serde_json::json!("twenty");
    });
    let out = mysteries_mod(&["validate", arg(&dir)]);
    assert_eq!(code(&out), 1);
    let err = stderr(&out);
    assert!(err.contains("test-content"), "stderr: {err}");
    assert!(err.contains("units.json"), "stderr: {err}");
    assert!(err.contains(".cost"), "stderr: {err}");
    assert!(
        err.contains('['),
        "stderr should carry an index path: {err}"
    );
}

#[test]
fn validate_names_file_and_position_on_invalid_json() {
    let dir = mod_copy("bad-json");
    fs::write(
        dir.join("content/spells.json"),
        "[\n  {\"kind\": \"spell\",\n",
    )
    .expect("write");
    let out = mysteries_mod(&["validate", arg(&dir)]);
    assert_eq!(code(&out), 1);
    let err = stderr(&out);
    assert!(err.contains("test-content"), "stderr: {err}");
    assert!(err.contains("spells.json"), "stderr: {err}");
    assert!(err.contains("line"), "stderr: {err}");
}

#[test]
fn validate_reports_a_missing_manifest_as_an_error() {
    let dir = mod_copy("no-manifest");
    fs::remove_file(dir.join("mod.json")).expect("remove");
    let out = mysteries_mod(&["validate", arg(&dir)]);
    assert_eq!(code(&out), 1);
    assert!(
        stderr(&out).contains("mod.json is missing"),
        "stderr: {}",
        stderr(&out)
    );
}

#[test]
fn balance_lint_is_a_warning_not_an_error() {
    let dir = mod_copy("lint-zero-cost");
    edit_record(&dir, "units.json", "test:unit/spearman", |r| {
        r["cost"] = serde_json::json!(0);
        r["upkeepGold"] = serde_json::json!(1);
    });
    let out = mysteries_mod(&["validate", arg(&dir)]);
    assert_eq!(code(&out), 0, "warnings must not fail: {}", stderr(&out));
    let err = stderr(&out);
    assert!(err.contains("warning"), "stderr: {err}");
    assert!(err.contains("test:unit/spearman"), "stderr: {err}");
    assert!(err.contains("units.json"), "stderr: {err}");
    assert!(
        stdout(&out).contains("1 warning"),
        "stdout: {}",
        stdout(&out)
    );
}

#[test]
fn validate_accepts_a_zip_of_the_mod() {
    let dir = mod_copy("zip-input");
    let zip = scratch("zip-input-out").join("test-content.zip");
    let packed = mysteries_mod(&["pack", arg(&dir), "-o", arg(&zip)]);
    assert_eq!(code(&packed), 0, "stderr: {}", stderr(&packed));
    let out = mysteries_mod(&["validate", arg(&zip)]);
    assert_eq!(code(&out), 0, "stderr: {}", stderr(&out));
    assert!(stdout(&out).contains("test-content"));
}

#[test]
fn validate_rejects_a_path_that_does_not_exist() {
    let out = mysteries_mod(&["validate", "/nonexistent/mysteries-mod-test-path"]);
    assert_eq!(code(&out), 1);
    assert!(stderr(&out).contains("/nonexistent/mysteries-mod-test-path"));
}

// ---- pack -------------------------------------------------------------------

#[test]
fn pack_writes_a_zip_that_validates_and_is_byte_stable() {
    let dir = mod_copy("pack");
    let out_dir = scratch("pack-out");
    let first = out_dir.join("first.zip");
    let second = out_dir.join("second.zip");
    assert_eq!(
        code(&mysteries_mod(&["pack", arg(&dir), "-o", arg(&first)])),
        0
    );
    assert_eq!(
        code(&mysteries_mod(&["pack", arg(&dir), "-o", arg(&second)])),
        0
    );
    assert_eq!(
        fs::read(&first).expect("read"),
        fs::read(&second).expect("read")
    );

    let mut archive = zip::ZipArchive::new(fs::File::open(&first).expect("open")).expect("zip");
    let mut names: Vec<String> = (0..archive.len())
        .map(|i| {
            archive
                .by_index(i)
                .expect("entry")
                .name()
                .expect("name")
                .to_string()
        })
        .collect();
    names.sort();
    assert!(
        names.contains(&"mod.json".to_string()),
        "entries: {names:?}"
    );
    assert!(
        names.contains(&"content/units.json".to_string()),
        "entries: {names:?}"
    );
    let mut manifest = String::new();
    archive
        .by_name("mod.json")
        .expect("mod.json")
        .read_to_string(&mut manifest)
        .expect("read");
    assert!(manifest.contains("test-content"));
}

#[test]
fn pack_default_output_is_id_and_version() {
    let dir = mod_copy("pack-default");
    let cwd = scratch("pack-default-cwd");
    let out = Command::new(env!("CARGO_BIN_EXE_mysteries-mod"))
        .current_dir(&cwd)
        .args(["pack", arg(&dir)])
        .output()
        .expect("runs");
    assert_eq!(code(&out), 0, "stderr: {}", stderr(&out));
    assert!(cwd.join("test-content-0.1.0.zip").is_file());
}

#[test]
fn pack_refuses_an_invalid_mod_and_writes_nothing() {
    let dir = mod_copy("pack-invalid");
    edit_record(&dir, "units.json", "test:unit/spearman", |r| {
        r["cost"] = serde_json::json!("twenty");
    });
    let zip = scratch("pack-invalid-out").join("out.zip");
    let out = mysteries_mod(&["pack", arg(&dir), "-o", arg(&zip)]);
    assert_eq!(code(&out), 1);
    assert!(
        stderr(&out).contains("units.json"),
        "stderr: {}",
        stderr(&out)
    );
    assert!(!zip.exists());
}

// ---- schema -----------------------------------------------------------------

#[test]
fn schema_writes_one_file_per_kind_matching_the_modhost_schemas() {
    let out_dir = scratch("schema-out").join("schemas");
    let out = mysteries_mod(&["schema", "--out", arg(&out_dir)]);
    assert_eq!(code(&out), 0, "stderr: {}", stderr(&out));
    let expected = mysteries_modhost::schema_files();
    for (name, text) in expected {
        let written = fs::read_to_string(out_dir.join(name)).expect("schema file");
        assert_eq!(
            written, text,
            "{name} differs from mysteries_modhost::schema_files"
        );
        serde_json::from_str::<serde_json::Value>(&written).expect("schema is JSON");
    }
}

#[test]
fn schema_without_out_prints_one_json_object() {
    let out = mysteries_mod(&["schema"]);
    assert_eq!(code(&out), 0, "stderr: {}", stderr(&out));
    let value: serde_json::Value = serde_json::from_str(&stdout(&out)).expect("JSON on stdout");
    let object = value.as_object().expect("object");
    assert!(object.contains_key("unit.json"));
    assert!(object.contains_key("record.json"));
    assert_eq!(object.len(), mysteries_modhost::schema_files().len());
}

// ---- usage ------------------------------------------------------------------

#[test]
fn no_arguments_is_a_usage_error() {
    let out = mysteries_mod(&[]);
    assert_eq!(code(&out), 2);
    assert!(stderr(&out).contains("usage"), "stderr: {}", stderr(&out));
}

#[test]
fn unknown_subcommand_is_a_usage_error() {
    let out = mysteries_mod(&["frobnicate"]);
    assert_eq!(code(&out), 2);
    assert!(stderr(&out).contains("usage"));
}

#[test]
fn validate_without_a_path_is_a_usage_error() {
    let out = mysteries_mod(&["validate"]);
    assert_eq!(code(&out), 2);
}

// ---- test -------------------------------------------------------------------

/// Writes `tests/<name>` into a scratch copy of the test mod.
fn write_scenario(dir: &Path, name: &str, text: &str) {
    let tests = dir.join("tests");
    fs::create_dir_all(&tests).expect("mkdir tests");
    fs::write(tests.join(name), text).expect("write scenario");
}

#[test]
fn test_runs_the_test_content_scenarios_green() {
    let out = mysteries_mod(&["test", arg(&test_content())]);
    assert_eq!(code(&out), 0, "stderr: {}", stderr(&out));
    assert!(
        stdout(&out).contains("ok: 1 data scenario (3 steps)"),
        "stdout: {}",
        stdout(&out)
    );
}

#[test]
fn test_names_mod_file_and_step_path_when_a_step_fails() {
    let dir = mod_copy("scenario-step-fails");
    // Wizard 999 does not exist, so the host refuses it, but the step expects it accepted.
    write_scenario(
        &dir,
        "bad-step.json",
        r#"{"schemaVersion": 1, "id": "test:scenario/bad", "setup": {"seed": 7, "seats": 1},
            "steps": [{"seat": 0, "command": {"t": "Debug", "op": {"op": "GiveGold", "wizard": 999, "amount": "1"}}}]}"#,
    );
    let out = mysteries_mod(&["test", arg(&dir)]);
    assert_eq!(code(&out), 1);
    let err = stderr(&out);
    assert!(err.contains("scenario-step-fails"), "stderr: {err}");
    assert!(err.contains("tests/bad-step.json"), "stderr: {err}");
    assert!(err.contains("steps[0]"), "stderr: {err}");
}

#[test]
fn test_names_file_and_json_path_on_a_bad_field() {
    let dir = mod_copy("scenario-bad-field");
    write_scenario(
        &dir,
        "bad-field.json",
        r#"{"schemaVersion": 1, "id": "test:scenario/bad", "setup": {"seed": 7, "seats": "two"}, "steps": []}"#,
    );
    let out = mysteries_mod(&["test", arg(&dir)]);
    assert_eq!(code(&out), 1);
    let err = stderr(&out);
    assert!(err.contains("tests/bad-field.json"), "stderr: {err}");
    assert!(err.contains("setup.seats"), "stderr: {err}");
}

#[test]
fn test_rejects_an_unknown_scenario_schema_version() {
    let dir = mod_copy("scenario-version");
    write_scenario(
        &dir,
        "future.json",
        r#"{"schemaVersion": 2, "id": "test:scenario/future", "setup": {"seed": 7, "seats": 1}}"#,
    );
    let out = mysteries_mod(&["test", arg(&dir)]);
    assert_eq!(code(&out), 1);
    assert!(
        stderr(&out).contains("schemaVersion"),
        "stderr: {}",
        stderr(&out)
    );
}

#[test]
fn test_with_no_scenarios_is_ok() {
    let dir = mod_copy("scenario-none");
    let _ = fs::remove_dir_all(dir.join("tests"));
    let out = mysteries_mod(&["test", arg(&dir)]);
    assert_eq!(code(&out), 0, "stderr: {}", stderr(&out));
    assert!(stdout(&out).contains("ok: 0 data scenarios (0 steps)"));
}

#[test]
fn test_without_a_mod_is_a_usage_error() {
    let out = mysteries_mod(&["test"]);
    assert_eq!(code(&out), 2);
}
