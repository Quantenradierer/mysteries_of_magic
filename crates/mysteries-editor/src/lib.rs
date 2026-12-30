//! Data-mod editing for the in-browser editor (T-123, architecture §6 "Editor").
//!
//! Three pure operations over in-memory mods: `validate` loads, patches, builds and freezes a set
//! of mods the way `mysteries-mod validate` does; `preview_unit` reads a unit's final melee and defence
//! from the merged records with the explain trace; `export_zip` packs a mod's files into a zip.

mod preview;
mod validate;
mod zip;

use std::collections::BTreeMap;

use semver::Version;
use serde::de::{self, Deserializer, SeqAccess, Visitor};
use serde::Deserialize;

pub use preview::{preview_unit, StatPreview, UnitPreview};
pub use validate::{validate, Conflict, Problem, Validation};
pub use zip::export_zip;

/// The engine version mods are checked against. Mirrors `mysteries-mod` and `mysteries-wasm` (`ENGINE`), so the
/// CLI, the validator page and the editor agree on what loads.
pub const ENGINE: Version = Version::new(1, 2, 0);

/// A file's bytes, read from MessagePack `bin`, an array of numbers or a string.
#[derive(Clone, Debug, PartialEq, Eq)]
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
            fn visit_str<E: de::Error>(self, v: &str) -> Result<Bytes, E> {
                Ok(Bytes(v.as_bytes().to_vec()))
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
#[derive(Clone, Debug, Deserialize)]
pub struct Source {
    pub label: String,
    pub files: BTreeMap<String, Bytes>,
}

/// A set of mods to check or preview together: the mod being edited and what it depends on.
#[derive(Clone, Debug, Deserialize)]
pub struct Project {
    pub sources: Vec<Source>,
}

/// The preview of one unit of a project.
#[derive(Clone, Debug, Deserialize)]
pub struct PreviewRequest {
    pub sources: Vec<Source>,
    /// The unit record's ID, for example `test:unit/spearman`.
    pub unit: String,
}

/// The files of one mod to pack.
#[derive(Clone, Debug, Deserialize)]
pub struct ExportRequest {
    pub files: BTreeMap<String, Bytes>,
}

/// MessagePack `Project` in, the `Validation` as JSON text out (the WASM entry point).
pub fn validate_bytes(request: &[u8]) -> Result<String, String> {
    let project: Project = rmp(request)?;
    serde_json::to_string(&validate(&project)).map_err(|e| e.to_string())
}

/// MessagePack `PreviewRequest` in, the `UnitPreview` as JSON text out.
pub fn preview_bytes(request: &[u8]) -> Result<String, String> {
    let req: PreviewRequest = rmp(request)?;
    let preview = preview_unit(&req.sources, &req.unit)?;
    serde_json::to_string(&preview).map_err(|e| e.to_string())
}

/// MessagePack `ExportRequest` in, the zip's bytes out.
pub fn export_bytes(request: &[u8]) -> Result<Vec<u8>, String> {
    let req: ExportRequest = rmp(request)?;
    export_zip(&req.files)
}

/// Reads a MessagePack request.
fn rmp<T: for<'de> Deserialize<'de>>(bytes: &[u8]) -> Result<T, String> {
    rmp_serde::from_slice(bytes).map_err(|e| e.to_string())
}
