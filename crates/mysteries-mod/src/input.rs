//! Reads a mod from a folder or a zip into the loader's in-memory file map.

use std::fs;
use std::io::{Cursor, Read};
use std::path::Path;

use mysteries_modhost::{ModFiles, ModSource};

/// The manifest name; the mod root is the folder or zip root that holds it.
const MANIFEST: &str = "mod.json";

/// Read a folder (recursively) or a zip file as one mod. The label is the path as given.
pub fn read_source(path: &Path) -> Result<ModSource, String> {
    let label = path.display().to_string();
    let files = if path.is_dir() {
        let mut files = ModFiles::new();
        read_folder(path, path, &mut files)?;
        files
    } else if path.is_file() {
        let bytes = fs::read(path).map_err(|e| format!("cannot read {label}: {e}"))?;
        read_zip(&label, &bytes)?
    } else {
        return Err(format!("{label}: no such file or folder"));
    };
    Ok(ModSource { label, files })
}

fn read_folder(root: &Path, dir: &Path, files: &mut ModFiles) -> Result<(), String> {
    let entries = fs::read_dir(dir).map_err(|e| format!("cannot read {}: {e}", dir.display()))?;
    for entry in entries {
        let entry = entry.map_err(|e| format!("cannot read {}: {e}", dir.display()))?;
        let path = entry.path();
        if path.is_dir() {
            read_folder(root, &path, files)?;
        } else {
            let relative = path
                .strip_prefix(root)
                .map_err(|e| format!("{}: {e}", path.display()))?;
            let key = relative
                .components()
                .map(|c| c.as_os_str().to_string_lossy().into_owned())
                .collect::<Vec<_>>()
                .join("/");
            let bytes =
                fs::read(&path).map_err(|e| format!("cannot read {}: {e}", path.display()))?;
            files.insert(key, bytes);
        }
    }
    Ok(())
}

/// Read a zip. Its root is the zip root, or the single top-level folder that holds `mod.json`.
pub fn read_zip(label: &str, bytes: &[u8]) -> Result<ModFiles, String> {
    let mut archive = zip::ZipArchive::new(Cursor::new(bytes))
        .map_err(|e| format!("{label}: not a zip file: {e}"))?;
    let mut names = Vec::new();
    for i in 0..archive.len() {
        let file = archive.by_index(i).map_err(|e| format!("{label}: {e}"))?;
        if file.is_dir() {
            continue;
        }
        let name = file
            .enclosed_name()
            .ok_or_else(|| {
                let raw = file.name().map(|n| n.into_owned()).unwrap_or_default();
                format!("{label}: unsafe path in zip: {raw}")
            })?
            .to_string_lossy()
            .replace('\\', "/");
        names.push((i, name));
    }

    let prefix = if names.iter().any(|(_, n)| n == MANIFEST) {
        String::new()
    } else {
        let folders: Vec<&str> = names
            .iter()
            .filter_map(|(_, n)| n.strip_suffix(&format!("/{MANIFEST}")))
            .filter(|folder| !folder.contains('/'))
            .collect();
        match folders.as_slice() {
            [one] => format!("{one}/"),
            _ => return Err(format!("{label}: mod.json is missing")),
        }
    };

    let mut files = ModFiles::new();
    for (i, name) in names {
        let Some(key) = name.strip_prefix(&prefix) else {
            continue;
        };
        let mut data = Vec::new();
        archive
            .by_index(i)
            .map_err(|e| format!("{label}: {e}"))?
            .read_to_end(&mut data)
            .map_err(|e| format!("{label}: cannot read {name}: {e}"))?;
        files.insert(key.to_string(), data);
    }
    Ok(files)
}
