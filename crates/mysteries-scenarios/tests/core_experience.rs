//! The Core experience constants (T-173, UNT-04, AT-UNT-04): the `core:ruleConstants/experience`
//! record loads through the public loader, carries the spec values, and the `core:xp` phase
//! runs on it.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use mysteries_core::state::Unit;
use mysteries_core::tx::transact;
use mysteries_core::{GameState, Reject};
use mysteries_modhost::{build_content, freeze, load_mods, ModFiles, ModSource, Record};
use mysteries_rules_core::combat::EXPERIENCE;
use mysteries_rules_core::experience::{self, XpContent};
use mysteries_std::ids::WizardId;
use mysteries_std::value::Value;
use semver::Version;

const WIZARD: WizardId = WizardId(1);
const RECORD: &str = "core:ruleConstants/experience";

fn repo(rel: &str) -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .join(rel)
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

/// The `ruleConstants/experience` values, read from the mod after the public loader accepts it.
fn core_xp_values() -> BTreeMap<String, i64> {
    let dir = repo("data/core-content");
    let mut files = ModFiles::new();
    walk(&dir, &dir, &mut files);
    let source = ModSource {
        label: "data/core-content".into(),
        files,
    };
    let loaded = load_mods(vec![source], &Version::new(1, 0, 0)).expect("core-content loads");
    let content = build_content(&loaded).expect("records parse and intern");
    let values = match &content
        .get(RECORD)
        .expect("the xp record is present")
        .record
    {
        Record::RuleConstants(r) => r.values.clone(),
        other => panic!("{RECORD} is not ruleConstants: {other:?}"),
    };
    freeze(content).expect("references, cycles and expressions check");
    values
}

fn owned(xp: i64) -> Unit {
    let mut unit = Unit {
        x: 1,
        y: 1,
        c: BTreeMap::new(),
        owner: Some(WIZARD),
        moves_left: 2,
    };
    unit.c.insert(EXPERIENCE.to_string(), Value::Int(xp));
    unit
}

#[test]
fn xp_record_carries_the_spec_thresholds() {
    let values = core_xp_values();
    let expected: BTreeMap<String, i64> = [
        ("xpRegular", 20),
        ("xpVeteran", 60),
        ("xpElite", 120),
        ("xpNormalCap", 120),
        ("xpHero1", 20),
        ("xpHero2", 60),
        ("xpHero3", 120),
        ("xpHero4", 200),
        ("xpHero5", 300),
        ("xpHero6", 450),
        ("xpHero7", 600),
        ("xpHero8", 1000),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v))
    .collect();
    assert_eq!(values, expected, "UNT-04 and the Experience levels table");
}

#[test]
fn xp_phase_runs_on_the_core_constants() {
    let values = core_xp_values();
    let mut s = GameState::new(1, 60, 40);
    mysteries_rules_core::install(&mut s);
    let (id, _) = transact(&mut s, |tx| Ok::<_, Reject>(tx.create_unit(owned(119))))
        .expect("the unit is created");

    let content = XpContent::new(&values).expect("the xp content builds");
    assert_eq!(
        content.constants.level_from_xp(119),
        2,
        "Veteran below Elite"
    );
    transact(&mut s, |tx| experience::xp_phase(tx, &content)).expect("the xp phase runs");
    let xp = match s.units.get(&id).and_then(|u| u.c.get(EXPERIENCE)) {
        Some(Value::Int(n)) => *n,
        _ => panic!("the unit has no experience"),
    };
    assert_eq!(xp, 120, "one XP per turn, stopping at the normal cap");

    transact(&mut s, |tx| experience::xp_phase(tx, &content)).expect("the xp phase runs again");
    let xp = match s.units.get(&id).and_then(|u| u.c.get(EXPERIENCE)) {
        Some(Value::Int(n)) => *n,
        _ => panic!("the unit has no experience"),
    };
    assert_eq!(xp, 120, "the cap holds");
}
