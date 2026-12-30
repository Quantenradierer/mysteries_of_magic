//! The mod validator in the browser (T-122a, architecture §6 "Validator"): the same loader
//! `mysteries-mod validate` runs, over mods the page read from zips. Built on its own into
//! `src/wasm-mods` (`pnpm wasm:mods`); the content loader is not linked into the game module
//! (about 140 KB gzip, design).
//!
//! One call checks one set of mods: it loads them in dependency order, applies the patches (which
//! records the conflicts), builds and freezes the content, and returns the lock, the conflicts and
//! the merged content rows as JSON. Hashes cross as decimal strings.

use std::collections::BTreeMap;

use mysteries_modhost::{
    apply_patches, build_content, freeze, load_mods, LoadedMod, ModError, ModFiles, ModSource,
    RulesetLock,
};
use semver::Version;
use serde::de::{self, Deserializer, SeqAccess, Visitor};
use serde::{Deserialize, Serialize};
use wasm_bindgen::prelude::*;

/// The engine version mods are checked against. Mirrors `mysteries-mod` (`ENGINE`), so the CLI and the
/// browser agree on what loads.
const ENGINE: Version = Version::new(1, 2, 0);

/// A file's bytes, read from MessagePack `bin` or an array of numbers.
pub struct Bytes(pub Vec<u8>);

impl<'de> Deserialize<'de> for Bytes {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        struct V;
        impl<'de> Visitor<'de> for V {
            type Value = Bytes;
            fn expecting(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
                write!(f, "bytes")
            }
            fn visit_bytes<E: de::Error>(self, v: &[u8]) -> Result<Bytes, E> {
                Ok(Bytes(v.to_vec()))
            }
            fn visit_byte_buf<E: de::Error>(self, v: Vec<u8>) -> Result<Bytes, E> {
                Ok(Bytes(v))
            }
            fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<Bytes, A::Error> {
                let mut out = Vec::new();
                while let Some(b) = seq.next_element::<u8>()? {
                    out.push(b);
                }
                Ok(Bytes(out))
            }
        }
        d.deserialize_any(V)
    }
}

/// One mod as the page sends it: where it came from and its files by path.
#[derive(Deserialize)]
pub struct Source {
    pub label: String,
    pub files: BTreeMap<String, Bytes>,
}

#[derive(Deserialize)]
pub struct Request {
    pub sources: Vec<Source>,
}

/// One loaded mod in load order.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModInfo {
    pub id: String,
    pub version: String,
    pub tier: String,
    pub affects_sim: bool,
    pub source: String,
    #[serde(with = "u64_string")]
    pub content_hash: u64,
    pub depends_on: Vec<String>,
    pub removable: bool,
}

/// A patch conflict: two or more mods wrote the same path of a record; the last wins.
#[derive(Serialize)]
pub struct ConflictInfo {
    pub record: String,
    pub path: String,
    pub mods: Vec<String>,
    pub winner: String,
}

/// A load error with the mod, file and JSON path where the error names them.
#[derive(Serialize)]
pub struct ErrorInfo {
    #[serde(rename = "mod")]
    pub mod_id: String,
    pub file: String,
    pub path: String,
    pub message: String,
}

#[derive(Serialize)]
pub struct LockedInfo {
    pub id: String,
    pub version: String,
    #[serde(with = "u64_string")]
    pub content_hash: u64,
}

#[derive(Serialize)]
pub struct LockInfo {
    pub engine: String,
    pub mods: Vec<LockedInfo>,
    #[serde(with = "u64_string")]
    pub hash: u64,
}

/// What `check` returns: `ok` with the lock, the order, the conflicts and the merged rows, or the
/// error.
#[derive(Serialize)]
pub struct Report {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<ErrorInfo>,
    pub mods: Vec<ModInfo>,
    pub conflicts: Vec<ConflictInfo>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lock: Option<LockInfo>,
    /// Every content record after the patches, in load order (what the new-game screen reads).
    pub rows: Vec<serde_json::Value>,
}

mod u64_string {
    //! u64 as a decimal string.
    use serde::Serializer;

    pub fn serialize<S: Serializer>(v: &u64, s: S) -> Result<S::Ok, S::Error> {
        s.serialize_str(&v.to_string())
    }
}

fn error_info(e: &ModError) -> ErrorInfo {
    let (mod_id, file, path) = e.location();
    ErrorInfo {
        mod_id,
        file,
        path,
        message: e.to_string(),
    }
}

fn failed(e: &ModError) -> Report {
    Report {
        ok: false,
        error: Some(error_info(e)),
        mods: Vec::new(),
        conflicts: Vec::new(),
        lock: None,
        rows: Vec::new(),
    }
}

fn info(m: &LoadedMod) -> ModInfo {
    ModInfo {
        id: m.manifest.id.clone(),
        version: m.manifest.version.to_string(),
        tier: format!("{:?}", m.manifest.tier).to_lowercase(),
        affects_sim: m.manifest.affects_sim,
        source: m.source.clone(),
        content_hash: mysteries_modhost::content_hash(&m.files),
        depends_on: m.manifest.depends_on.keys().cloned().collect(),
        removable: m.manifest.removable,
    }
}

/// Loads, patches, builds and freezes the sources as one set.
pub fn check(request: Request) -> Report {
    let sources: Vec<ModSource> = request
        .sources
        .into_iter()
        .map(|s| ModSource {
            label: s.label,
            files: s
                .files
                .into_iter()
                .map(|(path, bytes)| (path, bytes.0))
                .collect::<ModFiles>(),
        })
        .collect();
    let mut mods = match load_mods(sources, &ENGINE) {
        Ok(m) => m,
        Err(e) => return failed(&e),
    };
    let conflicts = match apply_patches(&mut mods) {
        Ok(c) => c,
        Err(e) => return failed(&e),
    };
    let content = match build_content(&mods) {
        Ok(c) => c,
        Err(e) => return failed(&e),
    };
    if let Err(e) = freeze(content) {
        return failed(&e);
    }
    let loaded: Vec<(&mysteries_modhost::Manifest, &ModFiles)> =
        mods.iter().map(|m| (&m.manifest, &m.files)).collect();
    let lock = RulesetLock::new(&ENGINE, &loaded, BTreeMap::new());
    let rows = mods
        .iter()
        .flat_map(|m| m.content.iter())
        .filter_map(|f| f.value.as_array())
        .flat_map(|a| a.iter().cloned())
        .collect();
    Report {
        ok: true,
        error: None,
        mods: mods.iter().map(info).collect(),
        conflicts: conflicts
            .into_iter()
            .map(|c| ConflictInfo {
                record: c.record,
                path: c.path,
                mods: c.mods,
                winner: c.winner,
            })
            .collect(),
        lock: Some(LockInfo {
            engine: lock.engine.clone(),
            hash: lock.hash(),
            mods: lock
                .mods
                .iter()
                .map(|m| LockedInfo {
                    id: m.id.clone(),
                    version: m.version.clone(),
                    content_hash: m.content_hash,
                })
                .collect(),
        }),
        rows,
    }
}

/// Checks a set of mods: MessagePack `Request` in, the `Report` as JSON text out.
pub fn check_bytes(request: &[u8]) -> Result<String, String> {
    let request: Request = rmp_serde::from_slice(request).map_err(|e| e.to_string())?;
    serde_json::to_string(&check(request)).map_err(|e| e.to_string())
}

/// The content hash of one mod's files, as a decimal string: what a bundle is stored under.
#[wasm_bindgen(js_name = checkMods)]
pub fn check_mods(request: &[u8]) -> Result<String, JsError> {
    check_bytes(request).map_err(|m| JsError::new(&m))
}
