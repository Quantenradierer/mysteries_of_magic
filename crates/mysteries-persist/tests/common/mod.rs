//! Helpers shared by the mysteries-persist integration tests (one binary, see `tests/main.rs`).
//! Each is defined once here; the bodies are the ones the former test files used, unchanged.
//! Test-specific helpers stay in their own file.

use std::collections::BTreeMap;
use std::fs;
use std::path::Path;

use mysteries_modhost::{ModFiles, RulesetLock};
use mysteries_persist::SaveMeta;

pub fn read_mod_dir(dir: &Path) -> ModFiles {
    fn walk(root: &Path, dir: &Path, out: &mut ModFiles) {
        for entry in fs::read_dir(dir).expect("read mod dir") {
            let path = entry.expect("dir entry").path();
            if path.is_dir() {
                walk(root, &path, out);
            } else {
                let rel = path.strip_prefix(root).expect("under root");
                let key = rel.to_string_lossy().replace('\\', "/");
                out.insert(key, fs::read(&path).expect("read file"));
            }
        }
    }
    let mut out = ModFiles::new();
    walk(dir, dir, &mut out);
    out
}

pub fn meta(title: &str) -> SaveMeta {
    SaveMeta {
        title: title.into(),
        saved_at: "2026-12-03T10:00:00Z".into(),
        lock: RulesetLock {
            engine: "0.0.1".into(),
            mods: Vec::new(),
            options: BTreeMap::new(),
        },
    }
}
