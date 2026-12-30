//! The Core wizard rules on `data/core-content`: the creation constants, the custom-wizard
//! checks (AT-SET-08, SET-07, SET-08) and the premade wizards (T-125h). The integration test
//! `tests/core_magic_setup.rs` and the scenario registry both call these checks.
//!
//! The name and portrait rules are read from the Core `ruleConstants`, so a change to the data
//! moves the scenario with it. The premade wizards themselves are checked against the spec's
//! "Premade wizards (14)" line in `tests/core_magic_setup.rs`.

use std::path::PathBuf;

use mysteries_modhost::{build_content, freeze, load_mods, Frozen, ModFiles, ModSource};
use mysteries_rules_core::wizard::{WizardCatalogue, WizardRefusal, WizardSpec};
use semver::Version;

/// The Core mod's directory, relative to this crate.
pub fn core_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content")
}

/// Every file of the Core mod, keyed by its path inside the mod.
fn core_files() -> ModFiles {
    fn walk(root: &std::path::Path, dir: &std::path::Path, out: &mut ModFiles) {
        for entry in std::fs::read_dir(dir).expect("read mod dir") {
            let path = entry.expect("dir entry").path();
            if path.is_dir() {
                walk(root, &path, out);
            } else {
                let rel = path.strip_prefix(root).expect("under root");
                let key = rel.to_string_lossy().replace('\\', "/");
                out.insert(key, std::fs::read(&path).expect("read file"));
            }
        }
    }
    let dir = core_dir();
    let mut files = ModFiles::new();
    walk(&dir, &dir, &mut files);
    files
}

/// The Core content, loaded and checked through the public loader.
pub fn core_frozen() -> Frozen {
    let source = ModSource {
        label: "data/core-content".into(),
        files: core_files(),
    };
    let engine = Version::new(1, 0, 0);
    let loaded = load_mods(vec![source], &engine).expect("core-content loads");
    let content = build_content(&loaded).expect("records parse and intern");
    freeze(content).expect("references, cycles and expressions check")
}

/// The wizard creation rules built from the Core content.
pub fn catalogue() -> WizardCatalogue {
    mysteries_persist::setup::wizard_catalogue(core_frozen().content())
        .expect("the Core wizard rules build")
}

/// A wizard that passes every check except the ones a test changes: a Life wizard with 10
/// books and Charismatic (11 picks), at Normal difficulty, with the first race offered to it.
pub fn base_wizard(rules: &WizardCatalogue) -> WizardSpec {
    let mut w = WizardSpec {
        name: "Lumina".into(),
        portrait: 0,
        difficulty: "core:difficulty/normal".into(),
        race: String::new(),
        books: [("core:realm/life".to_string(), 10)]
            .into_iter()
            .collect(),
        wizard_traits: vec!["core:wizardTrait/charismatic".into()],
    };
    w.race = rules
        .available_races(&w)
        .into_iter()
        .next()
        .expect("a race is offered to the base wizard");
    w
}

/// AT-SET-08 on Core content: 14 portraits are offered (0 to 13, and 14 is refused) and a name
/// stops at 10 characters (11 is refused). Panics with the AT ID when a check fails.
pub fn name_and_portrait_on_core() {
    let rules = catalogue();
    let base = base_wizard(&rules);
    assert!(
        rules.check(&base).is_ok(),
        "AT-SET-08: the base wizard is valid on Core content"
    );

    let mut w = base.clone();
    w.name = "Ten chars!".into();
    assert!(rules.check(&w).is_ok(), "AT-SET-08: a ten-character name");
    w.name = "Eleven char".into();
    assert_eq!(
        rules.check(&w),
        Err(WizardRefusal::Name { len: 11, max: 10 }),
        "AT-SET-08: a name of 11 characters is refused"
    );

    let mut w = base.clone();
    for portrait in 0..14 {
        w.portrait = portrait;
        assert!(
            rules.check(&w).is_ok(),
            "AT-SET-08: portrait {portrait} of 14 is offered"
        );
    }
    w.portrait = 14;
    assert_eq!(
        rules.check(&w),
        Err(WizardRefusal::Portrait(14)),
        "AT-SET-08: a fifteenth portrait is refused"
    );
}
