//! The resistance bonuses of the Core records (T-090c, CMB-25, AT-CMB-12). Each bonus loads from
//! its ability or spell record, becomes a modifier against the attacking realm, and the registered
//! `combat.resist` rule rolls against the total. Every case casts 1,000 rolls on one battle.

use std::fs;
use std::path::{Path, PathBuf};

use mysteries_core::battle::RESIST_RULE;
use mysteries_core::tx::transact;
use mysteries_core::GameState;
use mysteries_modhost::content::{Record, ResistanceBonus};
use mysteries_modhost::{build_content, load_mods, Content, ModFiles, ModSource};
use mysteries_rules_core::combat::{resist, resist_modifiers};
use mysteries_std::ids::BattleId;
use semver::Version;

const NATURE: &str = "core:realm/nature";
const CHAOS: &str = "core:realm/chaos";
const DEATH: &str = "core:realm/death";
const LIFE: &str = "core:realm/life";
const SORCERY: &str = "core:realm/sorcery";

fn core_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content")
}

fn walk(root: &Path, dir: &Path, out: &mut ModFiles) {
    for entry in fs::read_dir(dir).expect("read mod dir") {
        let path = entry.expect("dir entry").path();
        if path.is_dir() {
            walk(root, &path, out);
        } else {
            let rel = path.strip_prefix(root).expect("under root");
            let key = rel.to_string_lossy().replace('\\', "/");
            out.insert(key, fs::read(&path).expect("read file"));
        }
    }
}

fn core() -> Content {
    let dir = core_dir();
    let mut files = ModFiles::new();
    walk(&dir, &dir, &mut files);
    let source = ModSource {
        label: "data/core-content".into(),
        files,
    };
    let loaded = load_mods(vec![source], &Version::new(1, 0, 0)).expect("core-content loads");
    build_content(&loaded).expect("records parse and intern")
}

/// The resistance bonuses of a loaded ability or spell record.
fn bonuses(content: &Content, id: &str) -> Vec<ResistanceBonus> {
    match &content
        .get(id)
        .unwrap_or_else(|| panic!("{id} is in core-content"))
        .record
    {
        Record::Ability(a) => a.resistance.clone(),
        Record::Spell(s) => s.resistance.clone(),
        other => panic!("{id} is a {} record", other.kind()),
    }
}

/// Casts `count` resistance rolls against `resistance` plus the modifiers that `id` gives an attack
/// of realm `attack`, and counts the failures.
fn failures(content: &Content, id: &str, attack: &str, resistance: u32, count: u32) -> u32 {
    let bonus = bonuses(content, id);
    let pairs: Vec<(u32, &[String])> = bonus
        .iter()
        .map(|b| (b.bonus, b.against.as_slice()))
        .collect();
    let modifiers = resist_modifiers(pairs, attack);
    let mut s = GameState::new_debug(7, 60, 40);
    let mut failed = 0;
    for _ in 0..count {
        let (fails, _) = transact(&mut s, |tx| {
            Ok(resist(tx, BattleId(1), resistance, &modifiers))
        })
        .unwrap();
        if fails {
            failed += 1;
        }
    }
    failed
}

/// The registered rule is `combat.resist` and rolls against the value the caller passes.
#[test]
fn the_resist_rule_is_registered_by_name() {
    let mut s = GameState::new_debug(7, 60, 40);
    mysteries_rules_core::phase::install(&mut s);
    let rule = s
        .battle_rules()
        .resist(RESIST_RULE)
        .expect("combat.resist is registered by install");
    // Resistance 35 never fails; a value of -1 always fails.
    let (high, _) = transact(&mut s, |tx| Ok(rule(tx, BattleId(1), 35))).unwrap();
    let (low, _) = transact(&mut s, |tx| Ok(rule(tx, BattleId(1), -1))).unwrap();
    assert!(!high && low);
}

#[test]
fn charmed_never_fails_against_any_realm() {
    let c = core();
    for attack in [NATURE, CHAOS, DEATH, LIFE, SORCERY] {
        assert_eq!(failures(&c, "core:ability/charmed", attack, 5, 1_000), 0);
    }
}

#[test]
fn magic_immunity_applies_only_against_nature_chaos_and_death() {
    let c = core();
    for attack in [NATURE, CHAOS, DEATH] {
        assert_eq!(
            failures(&c, "core:ability/magic-immunity", attack, 5, 1_000),
            0
        );
    }
    // Against Sorcery the bonus is absent: resistance 5 fails about half the time.
    let failed = failures(&c, "core:ability/magic-immunity", SORCERY, 5, 1_000);
    assert!((450..=550).contains(&failed), "failed {failed} of 1000");
}

#[test]
fn bless_adds_three_against_chaos_and_death_only() {
    let c = core();
    // Resistance 8 against Chaos: fails on 9 or 10, so about 20 per cent.
    let failed = failures(&c, "core:spell/bless", CHAOS, 5, 1_000);
    assert!((150..=250).contains(&failed), "failed {failed} of 1000");
    // Against Sorcery the bonus is absent: resistance 5 fails about half the time.
    let failed = failures(&c, "core:spell/bless", SORCERY, 5, 1_000);
    assert!((450..=550).contains(&failed), "failed {failed} of 1000");
}

#[test]
fn righteousness_is_immune_to_chaos_and_death_only() {
    let c = core();
    for attack in [CHAOS, DEATH] {
        assert_eq!(
            failures(&c, "core:spell/righteousness", attack, 5, 1_000),
            0
        );
    }
    let failed = failures(&c, "core:spell/righteousness", LIFE, 5, 1_000);
    assert!((450..=550).contains(&failed), "failed {failed} of 1000");
}

#[test]
fn resist_elements_adds_three_against_chaos_and_nature() {
    let c = core();
    // Resistance 8 against Nature: fails on 9 or 10, so about 20 per cent.
    let failed = failures(&c, "core:spell/resist-elements", NATURE, 5, 1_000);
    assert!((150..=250).contains(&failed), "failed {failed} of 1000");
    let failed = failures(&c, "core:spell/resist-elements", DEATH, 5, 1_000);
    assert!((450..=550).contains(&failed), "failed {failed} of 1000");
}

#[test]
fn elemental_armor_adds_ten_against_chaos_and_nature() {
    let c = core();
    // Resistance 15 is above every face of 1d10 against Chaos and Nature.
    for attack in [CHAOS, NATURE] {
        assert_eq!(
            failures(&c, "core:spell/elemental-armor", attack, 5, 1_000),
            0
        );
    }
    let failed = failures(&c, "core:spell/elemental-armor", DEATH, 5, 1_000);
    assert!((450..=550).contains(&failed), "failed {failed} of 1000");
}

#[test]
fn resist_magic_adds_five_against_every_attack() {
    let c = core();
    // Resistance 10 is above the face of 1d10 that fails only on 11, so no roll fails.
    for attack in [NATURE, CHAOS, DEATH, LIFE, SORCERY] {
        assert_eq!(
            failures(&c, "core:spell/resist-magic", attack, 5, 1_000),
            0
        );
    }
}
