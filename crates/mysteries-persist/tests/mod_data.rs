//! T-121a acceptance: a save's mod data migrates to the installed mod's version, and a removable
//! mod that is not installed is dropped by its removal migration.

use std::collections::BTreeMap;

use crate::common::meta;
use mysteries_persist::migrate::Raw;
use mysteries_persist::mod_data::{InstalledMod, ModData, ModRemoval, ModStep};
use mysteries_persist::{initial_state, load_with_mods, save_with_mods, GameSetup, SaveError};
use mysteries_session::{ControllerKind, SessionHost};
use mysteries_std::ids::SeatId;

const SETUP: GameSetup = GameSetup {
    seed: 7,
    width: 60,
    height: 40,
    debug: true,
    new_game: None,
    online: false,
    turn: mysteries_persist::TurnMode::Sequential,
    map_demo: false,
    script_mods: Vec::new(),
};

fn host() -> SessionHost {
    let kinds: BTreeMap<SeatId, ControllerKind> =
        [(SeatId(0), ControllerKind::Local)].into_iter().collect();
    SessionHost::sequential(initial_state(&SETUP).unwrap(), kinds)
}

fn record(pairs: &[(&str, &str)]) -> Raw {
    Raw::Map(
        pairs
            .iter()
            .map(|(k, v)| (Raw::Str((*k).into()), Raw::Str((*v).into())))
            .collect(),
    )
}

fn data(id: &str, version: u32, removable: bool, raw: Raw) -> ModData {
    ModData {
        id: id.into(),
        data_version: version,
        removable,
        data: raw,
    }
}

fn rename_name_to_title(raw: &mut Raw) -> Result<(), String> {
    raw.rename_key("name", "title")
}

fn v2_frostlands() -> InstalledMod {
    InstalledMod {
        id: "frostlands".into(),
        data_version: 2,
        steps: vec![ModStep {
            from: 1,
            to: 2,
            apply: rename_name_to_title,
        }],
    }
}

fn drop_ids(raw: &mut Raw) -> Result<(), String> {
    match raw.get_mut("ref") {
        Some(slot) => {
            *slot = Raw::Str("none".into());
            Ok(())
        }
        None => Ok(()),
    }
}

#[test]
fn version_1_mod_data_loads_after_the_mod_moves_to_version_2() {
    let bytes = save_with_mods(
        &host(),
        &SETUP,
        meta("v1"),
        vec![data("frostlands", 1, false, record(&[("name", "Ice")]))],
    )
    .unwrap();
    let (loaded, mod_data, missing) =
        load_with_mods(&bytes, &[v2_frostlands()], &[]).expect("the save loads");
    assert!(missing.is_empty());
    assert_eq!(loaded.state().hash(), host().state().hash());
    assert_eq!(mod_data.len(), 1);
    assert_eq!(mod_data[0].data_version, 2);
    assert_eq!(mod_data[0].data, record(&[("title", "Ice")]));
}

#[test]
fn a_removable_mod_is_dropped_by_its_removal_migration() {
    let bytes = save_with_mods(
        &host(),
        &SETUP,
        meta("removed"),
        vec![
            data("frostlands", 1, true, record(&[("name", "Ice")])),
            data("grim", 1, false, record(&[("ref", "frostlands")])),
        ],
    )
    .unwrap();
    let removal = ModRemoval {
        id: "frostlands".into(),
        apply: drop_ids,
    };
    let grim = InstalledMod {
        id: "grim".into(),
        data_version: 1,
        steps: Vec::new(),
    };
    let (_, mod_data, missing) =
        load_with_mods(&bytes, &[grim], &[removal]).expect("the save loads");
    assert!(missing.is_empty(), "a removed mod is not a warning");
    assert_eq!(mod_data.len(), 1);
    assert_eq!(mod_data[0].id, "grim");
    assert_eq!(mod_data[0].data, record(&[("ref", "none")]));
}

#[test]
fn a_missing_mod_that_is_not_removable_loads_with_a_warning() {
    let bytes = save_with_mods(
        &host(),
        &SETUP,
        meta_with_mods("missing", &["frostlands"]),
        vec![data("frostlands", 1, false, record(&[("name", "Ice")]))],
    )
    .unwrap();
    let removal = ModRemoval {
        id: "frostlands".into(),
        apply: drop_ids,
    };
    let (loaded, mod_data, missing) =
        load_with_mods(&bytes, &[], &[removal]).expect("a missing mod never refuses the load");
    assert_eq!(loaded.state().hash(), host().state().hash());
    assert_eq!(missing.len(), 1);
    assert_eq!(missing[0].id, "frostlands");
    assert_eq!(mod_data.len(), 1, "the mod's data is kept");
}

#[test]
fn a_removable_mod_without_a_removal_migration_loads_with_a_warning() {
    let bytes = save_with_mods(
        &host(),
        &SETUP,
        meta_with_mods("no removal", &["frostlands"]),
        vec![data("frostlands", 1, true, record(&[("name", "Ice")]))],
    )
    .unwrap();
    let (_, _, missing) = load_with_mods(&bytes, &[], &[]).expect("loads");
    assert_eq!(missing.len(), 1);
    assert!(missing[0].removable);
}

#[test]
fn mod_data_newer_than_the_installed_mod_is_refused() {
    let bytes = save_with_mods(
        &host(),
        &SETUP,
        meta("newer"),
        vec![data("frostlands", 3, false, record(&[]))],
    )
    .unwrap();
    let Err(err) = load_with_mods(&bytes, &[v2_frostlands()], &[]) else {
        panic!("the load should refuse")
    };
    assert!(matches!(err, SaveError::ModData { ref id, .. } if id == "frostlands"));
}

fn meta_with_mods(title: &str, mods: &[&str]) -> mysteries_persist::SaveMeta {
    let mut m = meta(title);
    m.lock.mods = mods
        .iter()
        .map(|id| mysteries_modhost::LockedMod {
            id: (*id).into(),
            version: "1.0.0".into(),
            content_hash: 7,
        })
        .collect();
    m
}

fn frostlands_removal() -> ModRemoval {
    ModRemoval {
        id: "frostlands".into(),
        apply: drop_ids,
    }
}

/// T-122b, design: the save's lock names `frostlands`, which is not installed. The save always
/// loads; the mod is listed as missing unless a removable entry and a removal migration drop it.
#[test]
fn a_save_whose_locked_mod_is_missing_loads_and_lists_it() {
    let locked = meta_with_mods("locked", &["frostlands"]);
    let plain = save_with_mods(&host(), &SETUP, locked.clone(), vec![]).unwrap();
    let (loaded, _, missing) =
        load_with_mods(&plain, &[], &[frostlands_removal()]).expect("a missing mod only warns");
    assert_eq!(loaded.state().hash(), host().state().hash());
    assert_eq!(missing.len(), 1);
    assert_eq!(missing[0].id, "frostlands");
    assert_eq!(missing[0].version, "1.0.0");

    let removable = save_with_mods(
        &host(),
        &SETUP,
        locked,
        vec![data("frostlands", 1, true, record(&[]))],
    )
    .unwrap();
    let (loaded, left, missing) = load_with_mods(&removable, &[], &[frostlands_removal()])
        .expect("loads without the removable mod");
    assert_eq!(loaded.state().hash(), host().state().hash());
    assert!(left.is_empty());
    assert!(missing.is_empty());
}

#[test]
fn a_locked_mod_that_is_installed_loads_and_missing_mods_lists_the_rest() {
    let bytes = save_with_mods(
        &host(),
        &SETUP,
        meta_with_mods("both", &["frostlands", "grim"]),
        vec![data("grim", 1, true, record(&[]))],
    )
    .unwrap();
    let header = mysteries_persist::read_header(&bytes).unwrap();
    let frost = v2_frostlands();
    let missing =
        mysteries_persist::mod_data::missing_mods(&header.lock, &[], std::slice::from_ref(&frost));
    assert_eq!(missing.len(), 1);
    assert_eq!(missing[0].id, "grim");
    let (loaded, _, _) = load_with_mods(
        &bytes,
        &[frost],
        &[ModRemoval {
            id: "grim".into(),
            apply: drop_ids,
        }],
    )
    .expect("grim is removable and removed");
    assert_eq!(loaded.state().hash(), host().state().hash());
}
