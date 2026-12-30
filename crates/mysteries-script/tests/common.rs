//! Shared helpers: build a script mod in memory, load it and install it on a game.

use std::collections::BTreeMap;
use std::sync::Arc;

use mysteries_core::GameState;
use mysteries_modhost::{parse_manifest, Manifest};
use mysteries_script::ScriptHost;

pub type Files = BTreeMap<String, Vec<u8>>;

/// A script mod `id` whose single file `scripts/main.rhai` is `source`; `scripts` is the JSON of
/// the manifest's `scripts` section minus `files`, spliced in.
pub fn script_mod(id: &str, scripts_extra: &str, source: &str) -> (Manifest, Files) {
    let json = format!(
        r#"{{ "id": "{id}", "version": "1.0.0", "tier": "script", "engine": "^1.0.0",
            "schemaVersion": 1,
            "scripts": {{ "files": ["scripts/main.rhai"], {scripts_extra} }} }}"#
    );
    let manifest = parse_manifest(json.as_bytes()).expect("manifest");
    let mut files = Files::new();
    files.insert("scripts/main.rhai".into(), source.as_bytes().to_vec());
    (manifest, files)
}

pub fn host(mods: &[(Manifest, Files)]) -> ScriptHost {
    let refs: Vec<_> = mods.iter().map(|(m, f)| (m, f)).collect();
    ScriptHost::load(&refs).expect("load")
}

pub fn game(host: ScriptHost) -> GameState {
    let mut state = GameState::new(7, 60, 40);
    state.mod_rules_mut().install(Arc::new(host));
    state
}
