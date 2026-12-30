//! T-082a2: casting cost reductions from wizard_trait records (MAG-12, MAG-07; design), on the test
//! content. The core wizard_trait records are T-125's, so the core check waits for it (AT-MAG-07
//! on the core content is open until T-125 lands).

use std::collections::BTreeMap;
use std::path::PathBuf;

use mysteries_modhost::{build_content, load_mods, Content, ModSource};
use mysteries_persist::setup::wizard_trait_reductions;
use mysteries_rules::{Rules, StatCtx};
use mysteries_rules_core::casting::{
    cast_ctx, define_cast_stats, define_wizard_trait_labels, reductions, wizard_trait_sources, spell_cost,
    CastConstants, CastKind, ReductionScope, CAST_COST, WIZARD_TRAIT_SOURCE_BASE,
};
use mysteries_rules_core::city::content_source;
use mysteries_std::fixed::Rounding;
use semver::Version;

use crate::common::read_mod_dir;

const ALPHA: &str = "test:realm/alpha";
const BETA: &str = "test:realm/beta";
const MASTERY: &str = "test:wizardTrait/alphamastery";

fn test_content() -> Content {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/test-content");
    let source = ModSource {
        label: "data/test-content".into(),
        files: read_mod_dir(&dir),
    };
    let loaded = load_mods(vec![source], &Version::new(1, 0, 0)).expect("loads");
    build_content(&loaded).expect("builds")
}

/// The book reduction constants, as a core content load would read them (MAG-12): 8 books
/// give 10%, 9 give 20%.
fn constants() -> CastConstants {
    let mut values = BTreeMap::new();
    values.insert("castCostBookFrom".to_string(), 8);
    values.insert("castCostBookPercent".to_string(), 10);
    CastConstants::from_values(&values).expect("both keys")
}

/// The cost of a cast of `mana` in a `realm` with `books` of that realm, held wizard_traits `held`.
fn cost(
    rules: &Rules,
    table: &[mysteries_rules_core::casting::WizardTraitReduction],
    held: &[String],
    realm: &str,
    books: u32,
    mana: i64,
) -> i64 {
    let sources = wizard_trait_sources(
        table,
        held,
        CastKind {
            realm,
            summon: false,
            item: false,
        },
    );
    let ctx: StatCtx = cast_ctx(
        rules,
        spell_cost(mana),
        reductions(&constants(), books, &sources),
        None,
    );
    rules.stat(CAST_COST, &ctx).to_int(Rounding::Trunc)
}

fn rules(table: &[mysteries_rules_core::casting::WizardTraitReduction]) -> Rules {
    let mut rules = Rules::new();
    define_cast_stats(&mut rules).expect("casting stats define once");
    define_wizard_trait_labels(&mut rules, table).expect("labels define once");
    rules
}

#[test]
fn a_wizard_trait_record_gives_its_reduction() {
    let content = test_content();
    let table = wizard_trait_reductions(&content);
    assert_eq!(table.len(), 1, "one reduction in the test content");
    let r = &table[0];
    assert_eq!(r.wizard_trait, MASTERY);
    assert_eq!(r.percent, 15);
    assert_eq!(r.scope, ReductionScope::Realm(ALPHA.into()));
    assert_eq!(r.content, content_source(WIZARD_TRAIT_SOURCE_BASE));
}

#[test]
fn at_mag_07_nine_books_and_a_mastery_give_35_percent_off() {
    let content = test_content();
    let table = wizard_trait_reductions(&content);
    let rules = rules(&table);
    let held = vec![MASTERY.to_string()];
    // Nine alpha books (20%) and the alpha mastery (15%) add in one group: 35% off a base of 100.
    assert_eq!(cost(&rules, &table, &held, ALPHA, 9, 100), 65);
    // The mastery alone, with no books in the realm: 15% off.
    assert_eq!(cost(&rules, &table, &held, ALPHA, 0, 100), 85);
}

#[test]
fn a_mastery_does_not_reduce_casts_of_other_realms_or_without_the_wizard_trait() {
    let content = test_content();
    let table = wizard_trait_reductions(&content);
    let rules = rules(&table);
    let held = vec![MASTERY.to_string()];
    assert_eq!(cost(&rules, &table, &held, BETA, 0, 100), 100);
    assert_eq!(cost(&rules, &table, &[], ALPHA, 0, 100), 100);
}

#[test]
fn a_wizard_trait_reduction_is_labelled_with_its_wizard_trait() {
    let content = test_content();
    let table = wizard_trait_reductions(&content);
    let rules = rules(&table);
    let held = vec![MASTERY.to_string()];
    let sources = wizard_trait_sources(
        &table,
        &held,
        CastKind {
            realm: ALPHA,
            summon: false,
            item: false,
        },
    );
    assert_eq!(sources, vec![(content_source(WIZARD_TRAIT_SOURCE_BASE), 15)]);
    let ctx = cast_ctx(
        &rules,
        spell_cost(100),
        reductions(&constants(), 0, &sources),
        None,
    );
    let trace = rules.explain(CAST_COST, &ctx);
    assert!(trace.steps.iter().any(|s| s.label.0 == MASTERY));
}
