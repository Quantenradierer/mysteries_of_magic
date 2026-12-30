//! T-082c: Evil Omens' percent is read from the test content (`castingEvilOmensLifeNaturePct`)
//! and raises the overland Life cost of a scenario wizard. Combat casts do not use this cost
//!.

use mysteries_scenarios::Scenario;
use mysteries_std::ids::WizardId;

const LIFE: &str = "core:realm/life";
const SORCERY: &str = "core:realm/sorcery";

#[test]
fn the_test_content_percent_raises_an_overland_life_cast_by_half() {
    let mut s = Scenario::new("T-082c");
    s.with_test_content();
    s.hotseat(3, 1);
    let (id, _) = s.state().wizards.iter().next().expect("one wizard");
    let wizard = s
        .state()
        .wizards
        .get(&WizardId(id.0))
        .cloned()
        .expect("wizard exists");
    let costs = s.casting_costs();
    assert_eq!(
        costs.cost(&wizard, LIFE, 50, false, false),
        50,
        "no active omens"
    );
    assert_eq!(
        costs.cost(&wizard, LIFE, 50, true, false),
        75,
        "150 percent from content"
    );
    assert_eq!(
        costs.cost(&wizard, SORCERY, 50, true, false),
        50,
        "other realms are not raised"
    );
}
