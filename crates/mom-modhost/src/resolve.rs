//! Load order: engine and range checks, declared conflicts, then a topological sort with ties by mod ID
//! (architecture §6, "Patch semantics, load order and conflicts").

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::string::{String, ToString};
use alloc::vec;
use alloc::vec::Vec;

use semver::Version;

use crate::error::ModError;
use crate::manifest::Manifest;

/// One mod's files, keyed by path relative to the mod root. Sorted, so hashing is canonical.
pub type ModFiles = BTreeMap<String, Vec<u8>>;

/// Check the mods against each other and the engine, then return their indices in load order.
///
/// Mods are first sorted by ID, so the result (and any error) is the same for every input order.
/// Ties in the sort go to the lower ID.
pub fn resolve_order(mods: &[Manifest], engine: &Version) -> Result<Vec<usize>, ModError> {
    // Canonical node `c` is `mods[by_id[c]]`; nodes are numbered in ID order.
    let mut by_id: Vec<usize> = (0..mods.len()).collect();
    by_id.sort_by(|&a, &b| mods[a].id.cmp(&mods[b].id));
    for pair in by_id.windows(2) {
        if mods[pair[0]].id == mods[pair[1]].id {
            return Err(ModError::DuplicateId {
                mod_id: mods[pair[0]].id.clone(),
            });
        }
    }
    let n = by_id.len();
    let node = |c: usize| &mods[by_id[c]];
    let position = |id: &str| {
        by_id
            .binary_search_by(|&i| mods[i].id.as_str().cmp(id))
            .ok()
    };

    // Range and conflict checks, in ID order.
    for c in 0..n {
        let m = node(c);
        if !m.engine.matches(engine) {
            return Err(ModError::EngineMismatch {
                mod_id: m.id.clone(),
                requirement: m.engine.to_string(),
                engine: engine.to_string(),
            });
        }
        for (dep, req) in &m.depends_on {
            match position(dep) {
                None => {
                    return Err(ModError::MissingDependency {
                        mod_id: m.id.clone(),
                        dependency: dep.clone(),
                        requirement: req.to_string(),
                    })
                }
                Some(d) if !req.matches(&node(d).version) => {
                    return Err(ModError::VersionMismatch {
                        mod_id: m.id.clone(),
                        dependency: dep.clone(),
                        requirement: req.to_string(),
                        found: node(d).version.to_string(),
                    })
                }
                Some(_) => {}
            }
        }
        for (other, req) in &m.conflicts {
            if let Some(o) = position(other) {
                if req.matches(&node(o).version) {
                    return Err(ModError::Conflict {
                        mod_id: m.id.clone(),
                        other: other.clone(),
                        requirement: req.to_string(),
                        found: node(o).version.to_string(),
                    });
                }
            }
        }
    }

    // Ordering edges: `from` loads before `to`. Soft references to absent mods add nothing.
    let mut out: Vec<Vec<usize>> = vec![Vec::new(); n];
    let mut indegree = vec![0usize; n];
    let mut edge = |from: usize, to: usize| {
        out[from].push(to);
        indegree[to] += 1;
    };
    for c in 0..n {
        let m = node(c);
        for dep in m.depends_on.keys() {
            if let Some(d) = position(dep) {
                edge(d, c);
            }
        }
        for other in &m.load_after {
            if let Some(p) = position(other) {
                edge(p, c);
            }
        }
        for other in &m.load_before {
            if let Some(p) = position(other) {
                edge(c, p);
            }
        }
    }

    // Kahn's algorithm. The ready set is ordered by node number, which is ID order.
    let mut ready: BTreeSet<usize> = (0..n).filter(|&c| indegree[c] == 0).collect();
    let mut order = Vec::with_capacity(n);
    while let Some(c) = ready.pop_first() {
        order.push(by_id[c]);
        for &t in &out[c] {
            indegree[t] -= 1;
            if indegree[t] == 0 {
                ready.insert(t);
            }
        }
    }
    if order.len() < n {
        let stuck = (0..n)
            .filter(|&c| indegree[c] > 0)
            .map(|c| node(c).id.clone())
            .collect();
        return Err(ModError::Cycle { mods: stuck });
    }
    Ok(order)
}
