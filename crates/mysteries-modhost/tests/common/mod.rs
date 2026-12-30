//! Helpers shared by the mysteries-modhost integration tests (one binary, see `tests/main.rs`).
//! Each is defined once here; the bodies are the ones the former test files used, unchanged.
//! Test-specific helpers (sources, patch mods, records) stay in their own file.

use std::fs;
use std::path::{Path, PathBuf};

use mysteries_modhost::{
    apply_patches, build_content, load_mods, Content, LoadedMod, ModError, ModFiles, ModSource,
};
use semver::Version;

/// The engine version the tests load mods against.
pub fn engine() -> Version {
    Version::new(1, 2, 0)
}

/// A mod's files: its manifest with the given extra members, plus `files`.
pub fn mod_files(id: &str, extra: &str, files: &[(&str, &str)]) -> ModFiles {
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

/// Load and patch; the caller sees the patched mods, or the first error.
pub fn run(sources: Vec<ModSource>) -> Result<Vec<LoadedMod>, ModError> {
    let mut mods = load_mods(sources, &engine())?;
    apply_patches(&mut mods)?;
    Ok(mods)
}

/// Every file under `dir`, keyed by its `/`-separated path relative to `dir`.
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

/// The Core data mod, loaded and built.
pub fn core_content() -> Content {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content");
    let source = ModSource {
        label: "data/core-content".into(),
        files: read_mod_dir(&dir),
    };
    let loaded = load_mods(vec![source], &Version::new(1, 0, 0)).expect("loads");
    build_content(&loaded).expect("builds")
}

/// Content-only mods (no patches), as the content and reference tests build them.
pub mod content {
    use mysteries_modhost::{build_content, load_mods, ModError, ModFiles, ModSource};

    use super::engine;

    pub fn mod_files(id: &str, files: &[(&str, &str)]) -> ModFiles {
        let manifest = format!(
            r#"{{"id":"{id}","version":"1.0.0","tier":"data","engine":"^1.0.0","schemaVersion":1,"content":["content/**/*.json"]}}"#
        );
        let mut out = ModFiles::new();
        out.insert("mod.json".into(), manifest.into_bytes());
        for (path, body) in files {
            out.insert((*path).into(), body.as_bytes().to_vec());
        }
        out
    }

    pub fn source(label: &str, id: &str, files: &[(&str, &str)]) -> ModSource {
        ModSource {
            label: label.into(),
            files: mod_files(id, files),
        }
    }

    pub fn build(sources: Vec<ModSource>) -> Result<mysteries_modhost::Content, ModError> {
        let loaded = load_mods(sources, &engine())?;
        build_content(&loaded)
    }
}
