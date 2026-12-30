//! T-832a acceptance: `mysteries_persist::load_with_mods` runs the `mod_data` migrations when
//! the save's mods are installed, and returns the structured `MissingMod` warnings when a mod the
//! save's lock names is absent — a warning, never a refusal. The save bytes are written by
//! `mysteries_persist::save_with_mods` with a lock naming a mod and a `ModData` entry for it.
//!
//! The wasm-facing `GameHandle::load_with_mods` is a thin wrapper over this same call (it decodes
//! the MessagePack `installed`/`removals` arrays, calls `mysteries_persist::load_with_mods`, and stashes
//! the warnings); its `#[wasm_bindgen]` surface cannot be exercised on a non-wasm target, so the
//! migration and warning logic is asserted here on the `mysteries_persist::load_with_mods` it delegates
//! to, exactly as the boundary does.

use std::collections::BTreeMap;

use mysteries_modhost::RulesetLock;
use mysteries_persist::mod_data::{InstalledMod, MissingMod, ModData, ModRemoval, ModStep};
use mysteries_persist::{initial_state, save_with_mods, GameSetup, SaveMeta};
use mysteries_session::ControllerKind;
use mysteries_std::ids::SeatId;

fn setup() -> GameSetup {
    GameSetup {
        seed: 42,
        width: 20,
        height: 15,
        debug: true,
        new_game: None,
        online: false,
        turn: mysteries_persist::TurnMode::Sequential,
        map_demo: false,
        script_mods: Vec::new(),
    }
}

/// A save whose lock names `mod-a` at version 1, with the given data entry.
fn save_with_mod_entry(entry: ModData) -> Vec<u8> {
    let setup = setup();
    let host = mysteries_session::SessionHost::sequential(
        initial_state(&setup).expect("the debug game builds"),
        BTreeMap::from([(SeatId(0), ControllerKind::Ai)]),
    );
    let lock = RulesetLock {
        engine: env!("CARGO_PKG_VERSION").into(),
        mods: vec![mysteries_modhost::LockedMod {
            id: "mod-a".into(),
            version: "1.0.0".into(),
            content_hash: 7,
        }],
        options: BTreeMap::new(),
    };
    save_with_mods(
        &host,
        &setup,
        SaveMeta {
            title: "mod save".into(),
            saved_at: "2026-12-08".into(),
            lock,
        },
        vec![entry],
    )
    .expect("the save writes")
}

fn save_with_mod() -> Vec<u8> {
    save_with_mod_entry(mod_entry("mod-a", 1, false))
}

fn mod_entry(id: &str, data_version: u32, removable: bool) -> ModData {
    ModData {
        id: id.into(),
        data_version,
        removable,
        data: mysteries_persist::migrate::Raw::Bin(
            rmp_serde::to_vec_named(&BTreeMap::<String, u32>::new())
                .expect("the entry data encodes"),
        ),
    }
}

/// The bytes a `Raw` holds (T-121a): the entry data is MessagePack.
fn raw_bytes(raw: &mysteries_persist::migrate::Raw) -> &[u8] {
    match raw {
        mysteries_persist::migrate::Raw::Bin(bytes) => bytes,
        other => panic!("the entry data is binary: {other:?}"),
    }
}

/// The installed `mod-a` at version 3: two steps, the first of which writes into the data.
fn installed_mod_a() -> Vec<InstalledMod> {
    vec![InstalledMod {
        id: "mod-a".into(),
        data_version: 3,
        steps: vec![
            ModStep {
                from: 1,
                to: 2,
                apply: |data| {
                    let mut map: BTreeMap<String, u32> =
                        rmp_serde::from_slice(raw_bytes(data)).map_err(|e| e.to_string())?;
                    map.insert("step".into(), 1);
                    *data = mysteries_persist::migrate::Raw::Bin(
                        rmp_serde::to_vec_named(&map).map_err(|e| e.to_string())?,
                    );
                    Ok(())
                },
            },
            ModStep {
                from: 2,
                to: 3,
                apply: |_data| Ok(()),
            },
        ],
    }]
}

/// The mod-data upgrades run when the mod is installed: the entry is brought from version 1 to the
/// installed version 3 by the two steps, the step's data is in it, and no mod is missing.
#[test]
fn load_with_mods_applies_the_mod_data_upgrades() {
    let bytes = save_with_mod();
    let installed = installed_mod_a();
    let removals: Vec<ModRemoval> = Vec::new();

    let (_host, mod_data, missing) =
        mysteries_persist::load_with_mods(&bytes, &installed, &removals)
            .expect("the save loads with its mod installed");
    assert!(
        missing.is_empty(),
        "the installed mod is not missing: {missing:?}"
    );
    let entry = mod_data
        .iter()
        .find(|d| d.id == "mod-a")
        .expect("the entry is kept");
    assert_eq!(
        entry.data_version, 3,
        "the entry reached the installed version"
    );
    let data: BTreeMap<String, u32> =
        rmp_serde::from_slice(raw_bytes(&entry.data)).expect("the data decodes");
    assert_eq!(data.get("step"), Some(&1), "the migration step ran");
}

/// The mod the save names is absent: the load still succeeds (a warning, never a refusal,
/// design) and the structured `MissingMod` warning names it.
#[test]
fn load_with_mods_reports_a_missing_mod_as_a_warning() {
    let bytes = save_with_mod();
    let installed: Vec<InstalledMod> = Vec::new();
    let removals: Vec<ModRemoval> = Vec::new();

    let (_host, _mod_data, missing) =
        mysteries_persist::load_with_mods(&bytes, &installed, &removals)
            .expect("a missing mod is a warning, not a refusal");
    assert_eq!(
        missing.len(),
        1,
        "the absent mod is warned about: {missing:?}"
    );
    assert_eq!(missing[0].id, "mod-a");
    assert_eq!(missing[0].version, "1.0.0");
    assert!(!missing[0].removable);
}

/// A removable mod that is absent and has a removal migration: the entry is dropped and no warning
/// remains.
#[test]
fn a_removable_mod_with_a_removal_is_dropped_without_a_warning() {
    let bytes = save_with_mod_entry(mod_entry("mod-a", 1, true));
    let installed: Vec<InstalledMod> = Vec::new();
    let removals = vec![ModRemoval {
        id: "mod-a".into(),
        apply: |_data| Ok(()),
    }];

    let (_host, mod_data, missing) =
        mysteries_persist::load_with_mods(&bytes, &installed, &removals).expect("the save loads");
    assert!(
        missing.is_empty(),
        "the removal resolved the warning: {missing:?}"
    );
    assert!(
        mod_data.iter().all(|d| d.id != "mod-a"),
        "the removable mod's entry is dropped: {mod_data:?}"
    );
}

/// The removal migration is wiring: the boundary takes the removed mod's ID alone, so the
/// serialised form of a `ModRemoval` list is a list of IDs.
#[test]
fn a_removal_crosses_the_boundary_as_an_id() {
    let removals = vec![ModRemoval {
        id: "mod-b".into(),
        apply: |_data| Ok(()),
    }];
    let bytes = rmp_serde::to_vec_named(&removals).expect("the removals encode");
    let ids: Vec<String> = rmp_serde::from_slice(&bytes).expect("the ids decode");
    assert_eq!(ids, vec!["mod-b".to_string()]);
}

/// The `MissingMod` warning is structured data that crosses the boundary as MessagePack.
#[test]
fn a_missing_mod_warning_is_structured_data() {
    let missing = vec![MissingMod {
        id: "mod-a".into(),
        version: "1.0.0".into(),
        removable: false,
    }];
    let bytes = rmp_serde::to_vec_named(&missing).expect("the warning encodes");
    let back: Vec<MissingMod> = rmp_serde::from_slice(&bytes).expect("the warning decodes");
    assert_eq!(back, missing);
}
