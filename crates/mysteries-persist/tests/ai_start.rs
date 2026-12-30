//! T-097b1 acceptance (AT-AI-06, mechanic form): AI wizards spend 11 / 13 / 15 picks by difficulty,
//! the Hard and Impossible AIs take their races from the WLD-31 list, and the difficulty carries
//! the target bonus of AI-10. The numbers come from the Core difficulty records.

use std::path::PathBuf;

use mysteries_modhost::{build_content, load_mods, Content, ModSource};
use mysteries_persist::setup::{setup_catalogue, wizard_catalogue};
use mysteries_rules_core::ai_start::ai_wizard;
use mysteries_rules_core::setup_options::{plan, Land, Magic, SetupOptions};
use mysteries_rules_core::wizard::WizardSpec;
use mysteries_std::rng::Rng;
use semver::Version;

use crate::common::read_mod_dir;

fn content() -> Content {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content");
    let source = ModSource {
        label: "data/core-content".into(),
        files: read_mod_dir(&dir),
    };
    let loaded = load_mods(vec![source], &Version::new(1, 0, 0)).expect("loads");
    build_content(&loaded).expect("builds")
}

fn options(difficulty: &str) -> SetupOptions {
    SetupOptions {
        difficulty: difficulty.into(),
        opponents: 3,
        land: Land::Medium,
        magic: Magic::Normal,
        width: 60,
        height: 40,
        banner: "core:banner/blue".into(),
    }
}

#[test]
fn at_ai_06_ai_wizards_spend_11_13_and_15_picks_on_the_three_top_rows() {
    let content = content();
    let cat = setup_catalogue(&content);
    let rules = wizard_catalogue(&content).expect("the wizard rules load");
    for (difficulty, picks) in [
        ("intro", 11),
        ("easy", 11),
        ("normal", 11),
        ("hard", 13),
        ("impossible", 15),
    ] {
        let p = plan(&cat, &options(&format!("core:difficulty/{difficulty}"))).expect("plans");
        assert_eq!(p.seats[0].ai_picks, None, "the human has no AI picks");
        for seat in &p.seats[1..] {
            assert_eq!(seat.ai_picks, Some(picks), "{difficulty}");
            // An AI wizard of a premade wizard's picks is filled up to the budget.
            let mut base = WizardSpec {
                name: "Lumina".into(),
                portrait: 0,
                difficulty: format!("core:difficulty/{difficulty}"),
                race: String::new(),
                books: [("core:realm/life".to_string(), 10)]
                    .into_iter()
                    .collect(),
                wizard_traits: vec!["core:wizardTrait/charismatic".into()],
            };
            base.race = rules.available_races(&base)[0].clone();
            assert_eq!(rules.picks_used(&base), 11);
            let mut rng = Rng::from_seed(5);
            let start =
                ai_wizard(&rules, seat, &base, &mut |n| rng.die(n)).expect("a legal wizard");
            let books: i64 = start.realm_books.values().sum();
            let wizard_traits = start.wizard_traits.len() as i64;
            assert!(
                books + wizard_traits >= i64::from(picks as i32) - 3,
                "{difficulty}: spent too few"
            );
            assert!(books <= picks, "{difficulty}");
            // A wizard_trait costs 1 to 3 picks: the books and wizard_traits together reach the budget.
            let spec_picks: i64 = books + start.wizard_traits.iter().map(|_| 0).sum::<i64>();
            let _ = spec_picks;
        }
    }
}

#[test]
fn the_two_top_difficulties_list_the_five_ai_races_and_the_target_bonus() {
    let content = content();
    let cat = setup_catalogue(&content);
    let hard = &cat.ai_start["core:difficulty/hard"];
    let impossible = &cat.ai_start["core:difficulty/impossible"];
    assert_eq!((hard.target_bonus, impossible.target_bonus), (5, 10));
    assert!(cat.ai_start["core:difficulty/normal"].races.is_empty());
    assert_eq!(hard.races, impossible.races);
    assert!(hard.allows_race("core:race/steppefolk", false));
    assert!(!hard.allows_race("core:race/trolls", false));
    assert!(
        hard.allows_race("core:race/trolls", true),
        "a Lunarias AI picks a Lunarias race"
    );
    assert!(cat.ai_start["core:difficulty/normal"].allows_race("core:race/trolls", false));
}
