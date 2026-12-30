//! The ruleset lock (architecture §6): engine, mods in load order with exact versions and content
//! hashes, and game options. Only `affectsSim` mods are locked.

use alloc::collections::BTreeMap;
use alloc::string::{String, ToString};
use alloc::vec::Vec;

use mysteries_std::hash::state_hash;
use mysteries_std::value::Value;
use semver::Version;
use serde::{Deserialize, Serialize};

use crate::manifest::Manifest;
use crate::resolve::ModFiles;

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct LockedMod {
    pub id: String,
    pub version: String,
    pub content_hash: u64,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct RulesetLock {
    pub engine: String,
    /// In load order.
    pub mods: Vec<LockedMod>,
    pub options: BTreeMap<String, Value>,
}

impl RulesetLock {
    /// Lock the mods that affect the simulation. `loaded` must already be in load order.
    pub fn new(
        engine: &Version,
        loaded: &[(&Manifest, &ModFiles)],
        options: BTreeMap<String, Value>,
    ) -> Self {
        let mods = loaded
            .iter()
            .filter(|(m, _)| m.affects_sim)
            .map(|(m, files)| LockedMod {
                id: m.id.clone(),
                version: m.version.to_string(),
                content_hash: content_hash(files),
            })
            .collect();
        Self {
            engine: engine.to_string(),
            mods,
            options,
        }
    }

    /// xxh3 over the postcard bytes of the lock.
    pub fn hash(&self) -> u64 {
        let bytes = postcard::to_allocvec(self).expect("a ruleset lock always serialises");
        state_hash(&bytes)
    }
}


/// Hash of one mod's files: each path and its bytes, length-prefixed, in path order.
pub fn content_hash(files: &ModFiles) -> u64 {
    let mut buf = Vec::new();
    for (path, bytes) in files {
        push_prefixed(&mut buf, path.as_bytes());
        push_prefixed(&mut buf, bytes);
    }
    state_hash(&buf)
}

fn push_prefixed(buf: &mut Vec<u8>, data: &[u8]) {
    buf.extend_from_slice(&(data.len() as u64).to_le_bytes());
    buf.extend_from_slice(data);
}
