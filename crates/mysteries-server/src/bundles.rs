//! Mod bundles by content hash (T-122, architecture §6 "Versions and save compatibility", LP-02).
//!
//! A bundle is the zip `mysteries-mod pack` writes. The server keeps each one under the content hash of
//! its files (`mysteries_modhost::content_hash`), so a client that reads a game's lock fetches exactly
//! the bundles the lock names and can check that the hash it got is the hash it asked for.
//! Hashes cross HTTP as decimal strings.

use std::collections::BTreeMap;
use std::io::{Cursor, Read};

use mysteries_modhost::{
    apply_patches, build_content, content_hash, load_mods, parse_manifest, Content, LockedMod,
    ModFiles, ModSource, RulesetLock,
};
use mysteries_session::u64_as_string;
use serde::{Deserialize, Serialize};

/// A mod as a game's lock names it: ID, exact version and content hash.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct ModRef {
    pub id: String,
    pub version: String,
    #[serde(with = "u64_as_string")]
    pub content_hash: u64,
}

impl From<&ModRef> for LockedMod {
    fn from(m: &ModRef) -> Self {
        LockedMod {
            id: m.id.clone(),
            version: m.version.clone(),
            content_hash: m.content_hash,
        }
    }
}

impl From<&LockedMod> for ModRef {
    fn from(m: &LockedMod) -> Self {
        ModRef {
            id: m.id.clone(),
            version: m.version.clone(),
            content_hash: m.content_hash,
        }
    }
}

/// `GET /games/{id}/lock`: the lock a game runs under, and its hash. A client joins with that hash
/// (`?lock=`) once it holds every bundle in `mods`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct LockView {
    pub engine: String,
    pub mods: Vec<ModRef>,
    #[serde(with = "u64_as_string")]
    pub hash: u64,
}

impl LockView {
    pub fn of(lock: &RulesetLock) -> Self {
        Self {
            engine: lock.engine.clone(),
            mods: lock.mods.iter().map(ModRef::from).collect(),
            hash: lock.hash(),
        }
    }
}

/// Why an uploaded bundle is refused.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum BundleError {
    /// Not a zip, or an entry that does not read.
    Zip(String),
    /// No `mod.json` at the root (or in the one top-level folder).
    NoManifest,
    /// The manifest does not parse.
    Manifest(String),
}

impl std::fmt::Display for BundleError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Zip(m) => write!(f, "not a readable zip: {m}"),
            Self::NoManifest => write!(f, "mod.json is missing"),
            Self::Manifest(m) => write!(f, "mod.json: {m}"),
        }
    }
}

/// One stored bundle: the zip as uploaded and what it holds.
#[derive(Clone, Debug)]
pub struct Bundle {
    pub info: ModRef,
    pub zip: Vec<u8>,
}

/// The bundles the server holds, by content hash.
#[derive(Default)]
pub struct Bundles {
    by_hash: BTreeMap<u64, Bundle>,
}

impl Bundles {
    pub fn get(&self, hash: u64) -> Option<&Bundle> {
        self.by_hash.get(&hash)
    }

    /// Reads, hashes and keeps a zip. The same files give the same hash, so a repeated upload is a no-op.
    pub fn put(&mut self, zip: Vec<u8>) -> Result<ModRef, BundleError> {
        let info = inspect(&zip)?;
        self.by_hash
            .entry(info.content_hash)
            .or_insert_with(|| Bundle {
                info: info.clone(),
                zip,
            });
        Ok(info)
    }

    /// Whether every mod is held, with the ID and version the lock says. `Err` names the first
    /// mod that is not.
    pub fn holds_all(&self, mods: &[ModRef]) -> Result<(), String> {
        for m in mods {
            match self.by_hash.get(&m.content_hash) {
                Some(b) if b.info.id == m.id && b.info.version == m.version => {}
                _ => return Err(m.id.clone()),
            }
        }
        Ok(())
    }
}

/// The ID, version and content hash of a bundle's zip.
pub fn inspect(zip: &[u8]) -> Result<ModRef, BundleError> {
    let files = read_zip(zip)?;
    let manifest_bytes = files.get("mod.json").ok_or(BundleError::NoManifest)?;
    let manifest =
        parse_manifest(manifest_bytes).map_err(|e| BundleError::Manifest(format!("{e:?}")))?;
    Ok(ModRef {
        id: manifest.id,
        version: manifest.version.to_string(),
        content_hash: content_hash(&files),
    })
}

/// The base content a game's mods load on top of (T-831b): the Core mod's files as the server
/// holds them. A game without mods plays on `content` alone; a modded game rebuilds the content
/// from `files` with its bundles applied, so the ruleset and pipeline come from one place.
#[derive(Clone)]
pub struct Base {
    pub files: ModFiles,
    pub content: Content,
}

impl Base {
    /// The base alone: a game without mods.
    pub fn plain(content: Content) -> Self {
        Self {
            files: ModFiles::new(),
            content,
        }
    }
}

/// Why a locked bundle stack cannot be loaded (T-831b).
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum StackError {
    /// The lock names a mod the server does not hold, or holds under another ID or version.
    Missing(ModRef),
    /// A held bundle no longer reads as the zip it was stored as (corrupt on disk).
    Corrupt(ModRef, BundleError),
    /// A bundle's files do not load through `mysteries-modhost` (bad manifest, order or content).
    Load(String),
}

impl std::fmt::Display for StackError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Missing(m) => write!(
                f,
                "the server holds no bundle for mod {} {}",
                m.id, m.version
            ),
            Self::Corrupt(m, e) => write!(f, "the stored bundle of mod {} is corrupt: {e}", m.id),
            Self::Load(e) => write!(f, "the game's mods do not load: {e}"),
        }
    }
}

/// The content a game runs under (T-831b): the base content with every locked mod applied on top,
/// in lock order. A missing or corrupt bundle is an error — the game never falls back to the
/// unmodded rules.
pub fn stack(base: &Base, bundles: &Bundles, mods: &[ModRef]) -> Result<Content, StackError> {
    if mods.is_empty() {
        return Ok(base.content.clone());
    }
    let mut sources = Vec::with_capacity(1 + mods.len());
    if !base.files.is_empty() {
        sources.push(ModSource {
            label: "core-content".into(),
            files: base.files.clone(),
        });
    }
    for m in mods {
        let bundle = bundles
            .get(m.content_hash)
            .ok_or_else(|| StackError::Missing(m.clone()))?;
        if bundle.info.id != m.id || bundle.info.version != m.version {
            return Err(StackError::Missing(m.clone()));
        }
        let files = read_zip(&bundle.zip).map_err(|e| StackError::Corrupt(m.clone(), e))?;
        sources.push(ModSource {
            label: format!("{}@{}", m.id, m.content_hash),
            files,
        });
    }
    let engine = semver::Version::new(1, 0, 0);
    let mut loaded = load_mods(sources, &engine).map_err(|e| StackError::Load(e.to_string()))?;
    // Patches run after every mod's content is loaded and before interning (architecture §6).
    apply_patches(&mut loaded).map_err(|e| StackError::Load(e.to_string()))?;
    build_content(&loaded).map_err(|e| StackError::Load(e.to_string()))
}

/// Reads a zip as a mod's file map: its root is the zip root, or the single top-level folder that
/// holds `mod.json` (the same rule as `mysteries-mod`'s reader).
pub fn read_zip(bytes: &[u8]) -> Result<ModFiles, BundleError> {
    let zip_err = |e: &dyn std::fmt::Display| BundleError::Zip(e.to_string());
    let mut archive = zip::ZipArchive::new(Cursor::new(bytes)).map_err(|e| zip_err(&e))?;
    let mut names = Vec::new();
    for i in 0..archive.len() {
        let file = archive.by_index(i).map_err(|e| zip_err(&e))?;
        if file.is_dir() {
            continue;
        }
        let name = file
            .enclosed_name()
            .ok_or_else(|| BundleError::Zip("unsafe path in zip".into()))?
            .to_string_lossy()
            .replace('\\', "/");
        names.push((i, name));
    }
    let prefix = if names.iter().any(|(_, n)| n == "mod.json") {
        String::new()
    } else {
        let folders: Vec<&str> = names
            .iter()
            .filter_map(|(_, n)| n.strip_suffix("/mod.json"))
            .filter(|folder| !folder.contains('/'))
            .collect();
        match folders.as_slice() {
            [one] => format!("{one}/"),
            _ => return Err(BundleError::NoManifest),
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
            .map_err(|e| zip_err(&e))?
            .read_to_end(&mut data)
            .map_err(|e| zip_err(&e))?;
        files.insert(key.to_string(), data);
    }
    Ok(files)
}
