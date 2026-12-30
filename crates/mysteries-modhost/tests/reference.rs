//! Reference checks, building prerequisite cycles, expressions and the freeze into `Rules`
//! (T-019a, design). Neutral test content only (docs/tickets/README.md, Content rule).

use mysteries_modhost::{freeze, ModError};

use crate::common::content::{build, source};

/// Build and freeze one mod's content.
fn run(files: &[(&str, &str)]) -> Result<mysteries_modhost::Frozen, ModError> {
    let content = build(vec![source("a-folder", "alpha", files)])?;
    freeze(content)
}

/// A race, a building it needs and a unit that names the race: all valid.
const VALID: &str = r#"[
  {"kind":"race","id":"test:race/folk","hireCost":3},
  {"kind":"building","id":"test:building/hall","cost":5,"requires":[],
   "condition":"site.level > 1 and site.ready"},
  {"kind":"building","id":"test:building/tower","cost":9,"requires":["test:building/hall"]},
  {"kind":"unit","id":"test:unit/spearman","cost":20,"moves":1,"race":"test:race/folk"}
]"#;

fn record_error(err: ModError) -> (String, String) {
    match err {
        ModError::Record { path, reason, .. } => (path, reason),
        other => panic!("expected a record error, got {other:?}"),
    }
}

#[test]
fn valid_content_freezes() {
    let frozen = run(&[("content/all.json", VALID)]).expect("valid content freezes");
    assert_eq!(frozen.content().names().len(), 4);
    assert!(frozen
        .rules()
        .expr("test:building/hall#condition")
        .is_some());
}

#[test]
fn missing_race_reference_names_the_path() {
    let bad = r#"[
      {"kind":"race","id":"test:race/folk","hireCost":3},
      {"kind":"unit","id":"test:unit/a","cost":1,"moves":1,"race":"test:race/nobody"}
    ]"#;
    let err = run(&[("content/units.json", bad)]).expect_err("the race is missing");
    let (path, reason) = record_error(err);
    assert_eq!(path, "[1].race");
    assert!(reason.contains("test:race/nobody"), "reason was {reason:?}");
}

#[test]
fn reference_to_the_wrong_kind_is_an_error() {
    let bad = r#"[
      {"kind":"building","id":"test:building/hall","cost":5,"requires":[]},
      {"kind":"unit","id":"test:unit/a","cost":1,"moves":1,"race":"test:building/hall"}
    ]"#;
    let err = run(&[("content/units.json", bad)]).expect_err("a building is not a race");
    let (path, reason) = record_error(err);
    assert_eq!(path, "[1].race");
    assert!(reason.contains("race"), "reason was {reason:?}");
}

#[test]
fn missing_prerequisite_names_its_list_index() {
    let bad = r#"[
      {"kind":"building","id":"test:building/hall","cost":5,"requires":[]},
      {"kind":"building","id":"test:building/tower","cost":9,
       "requires":["test:building/hall","test:building/none"]}
    ]"#;
    let err = run(&[("content/buildings.json", bad)]).expect_err("one prerequisite is missing");
    let (path, _) = record_error(err);
    assert_eq!(path, "[1].requires[1]");
}

#[test]
fn prerequisite_cycle_lists_its_ids() {
    let bad = r#"[
      {"kind":"building","id":"test:building/a","cost":1,"requires":["test:building/b"]},
      {"kind":"building","id":"test:building/b","cost":1,"requires":["test:building/a"]},
      {"kind":"building","id":"test:building/c","cost":1,"requires":["test:building/a"]}
    ]"#;
    let err = run(&[("content/buildings.json", bad)]).expect_err("a and b require each other");
    match err {
        ModError::BuildingCycle { ids } => {
            assert_eq!(ids, ["test:building/a", "test:building/b"]);
        }
        other => panic!("expected a cycle error, got {other:?}"),
    }
}

#[test]
fn a_building_that_requires_itself_is_a_cycle() {
    let bad = r#"[
      {"kind":"building","id":"test:building/a","cost":1,"requires":["test:building/a"]}
    ]"#;
    let err = run(&[("content/buildings.json", bad)]).expect_err("self requirement");
    match err {
        ModError::BuildingCycle { ids } => assert_eq!(ids, ["test:building/a"]),
        other => panic!("expected a cycle error, got {other:?}"),
    }
}

#[test]
fn a_bad_condition_names_its_path_and_span() {
    let bad = r#"[
      {"kind":"building","id":"test:building/a","cost":1,"requires":[],"condition":"site.level +"}
    ]"#;
    let err = run(&[("content/buildings.json", bad)]).expect_err("the expression is incomplete");
    let (path, reason) = record_error(err);
    assert_eq!(path, "[0].condition");
    assert!(reason.contains("bytes"), "reason was {reason:?}");
}

#[test]
fn a_condition_naming_an_unknown_field_is_an_error() {
    let bad = r#"[
      {"kind":"building","id":"test:building/a","cost":1,"requires":[],"condition":"site.gold > 1"}
    ]"#;
    let err = run(&[("content/buildings.json", bad)]).expect_err("site.gold is not in the schema");
    let (path, _) = record_error(err);
    assert_eq!(path, "[0].condition");
}

#[test]
fn a_non_boolean_condition_is_an_error() {
    let bad = r#"[
      {"kind":"building","id":"test:building/a","cost":1,"requires":[],"condition":"site.level + 1"}
    ]"#;
    let err = run(&[("content/buildings.json", bad)]).expect_err("a condition must be boolean");
    let (path, reason) = record_error(err);
    assert_eq!(path, "[0].condition");
    assert!(reason.contains("NotBoolean"), "reason was {reason:?}");
}

#[test]
fn the_same_content_in_any_mod_order_freezes_to_equal_rules() {
    let first = r#"[
      {"kind":"race","id":"test:race/folk","hireCost":3},
      {"kind":"building","id":"test:building/hall","cost":5,"requires":[],"condition":"site.ready"}
    ]"#;
    let second = r#"[
      {"kind":"building","id":"test:building/tower","cost":9,"requires":["test:building/hall"],
       "condition":"site.level >= 2"},
      {"kind":"unit","id":"test:unit/spearman","cost":20,"moves":1,"race":"test:race/folk"}
    ]"#;
    let a = build(vec![
        source("one", "alpha", &[("content/a.json", first)]),
        source("two", "beta", &[("content/b.json", second)]),
    ])
    .expect("builds");
    let b = build(vec![
        source("two", "beta", &[("content/b.json", second)]),
        source("one", "alpha", &[("content/a.json", first)]),
    ])
    .expect("builds");
    let fa = freeze(a).expect("freezes");
    let fb = freeze(b).expect("freezes");
    assert_eq!(fa.content(), fb.content());
    assert_eq!(fa.rules(), fb.rules());
}

#[test]
fn unit_requirement_naming_an_unknown_building_names_its_list_index() {
    // design: a unit's `requires` entries are checked as building references.
    let bad = r#"[
      {"kind":"building","id":"test:building/hall","cost":5,"requires":[]},
      {"kind":"unit","id":"test:unit/pike","cost":25,"moves":1,"race":"test:race/folk",
       "requires":["test:building/hall","test:building/none"]},
      {"kind":"race","id":"test:race/folk","hireCost":3}
    ]"#;
    let err = run(&[("content/units.json", bad)]).expect_err("the building is missing");
    let (path, reason) = record_error(err);
    assert_eq!(path, "[1].requires[1]");
    assert!(
        reason.contains("test:building/none"),
        "reason was {reason:?}"
    );
}

#[test]
fn unit_requirement_naming_a_race_is_an_error() {
    let bad = r#"[
      {"kind":"race","id":"test:race/folk","hireCost":3},
      {"kind":"unit","id":"test:unit/pike","cost":25,"moves":1,"race":"test:race/folk",
       "requires":["test:race/folk"]}
    ]"#;
    let err = run(&[("content/units.json", bad)]).expect_err("a race is not a building");
    let (path, _) = record_error(err);
    assert_eq!(path, "[1].requires[0]");
}

#[test]
fn standard_race_and_unit_requirements_are_optional() {
    // Existing content has neither field: both default.
    let frozen = run(&[("content/all.json", VALID)]).expect("valid content freezes");
    assert!(frozen
        .content()
        .names()
        .contains(&"test:unit/spearman".to_string()));
}
