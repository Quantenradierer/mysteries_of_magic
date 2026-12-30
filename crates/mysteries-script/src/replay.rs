//! Replays a command log on a game with one script mod, for the determinism matrix (T-120b1).
//! The same function runs natively, under Node and in the browsers; the hashes must be equal.

use alloc::collections::BTreeMap;
use alloc::format;
use alloc::string::{String, ToString};
use alloc::sync::Arc;
use alloc::vec::Vec;

use mysteries_core::{Command, GameState};
use mysteries_modhost::parse_manifest;

use crate::ScriptHost;

/// Loads the mod (`mod_json` plus its one script at the path the manifest names), starts a game and
/// applies `log_json` (a JSON array of `Command`). Returns the state hash after every command,
/// as decimal strings; a refused command leaves the hash as it was, as in `mysteries_core::replay`.
pub fn replay_script_mod(
    mod_json: &str,
    script: &str,
    seed: u64,
    width: u16,
    height: u16,
    log_json: &str,
) -> Result<Vec<String>, String> {
    let manifest = parse_manifest(mod_json.as_bytes()).map_err(|e| format!("{e:?}"))?;
    let path = manifest
        .scripts
        .as_ref()
        .and_then(|s| s.files.first())
        .ok_or("the manifest lists no script file")?
        .clone();
    let mut files = BTreeMap::new();
    files.insert(path, script.as_bytes().to_vec());
    let host = ScriptHost::load(&[(&manifest, &files)]).map_err(|e| format!("{e:?}"))?;
    let log: Vec<Command> = serde_json::from_str(log_json).map_err(|e| e.to_string())?;
    let mut state = GameState::new(seed, width, height);
    state.mod_rules_mut().install(Arc::new(host));
    Ok(log
        .iter()
        .map(|c| {
            let _ = state.apply(c);
            state.hash().to_string()
        })
        .collect())
}
