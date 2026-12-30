//! T-070: Housing raises growth and Trade Goods turns production into gold (CTY-11, AT-CTY-10),
//! through the core end-of-turn phases. The capital is the test content's: 4
//! citizens, 3 farmers, production 4 a turn, tax 1 gold a citizen.

use mysteries_core::state::OWNER;
use mysteries_core::Command;
use mysteries_rules_core::setup::STOCK;
use mysteries_scenarios::Scenario;
use mysteries_std::ids::{CityId, WizardId};
use mysteries_std::value::Value;

use crate::common::{buildings, end_turn};

const SEED: u64 = 11;
const HOUSING: &str = "test:building/housing";
const TRADE: &str = "test:building/trade-goods";

fn one_seat(s: &mut Scenario) -> u32 {
    s.with_test_content().new_debug_game(SEED, 1);
    let city = s.state().cities.iter().next().map(|(id, _)| id.0).unwrap();
    s.plain_catchment(0, city);
    city
}

fn int(s: &Scenario, city: u32, key: &str) -> i64 {
    match s
        .state()
        .cities
        .get(&CityId(city))
        .and_then(|c| c.c.get(key).cloned())
    {
        Some(Value::Int(n)) => n,
        _ => 0,
    }
}

/// The gold of the wizard who owns `city`.
fn gold(s: &Scenario, city: u32) -> i64 {
    let owner = match s
        .state()
        .cities
        .get(&CityId(city))
        .and_then(|c| c.c.get(OWNER).cloned())
    {
        Some(Value::Int(n)) => WizardId(u32::try_from(n).expect("wizard ID")),
        other => panic!("city {city} has no owner: {other:?}"),
    };
    s.state().wizards.get(&owner).map_or(0, |w| w.gold)
}

#[test]
fn trade_goods_turn_production_into_gold() {
    let mut s = Scenario::new("T-070");
    let city = one_seat(&mut s);
    assert!(!buildings(&s, city).contains(&TRADE.to_string()));
    s.submit(
        0,
        Command::CitySetBuild {
            city,
            item: TRADE.into(),
        },
    );
    let start = gold(&s, city);
    end_turn(&mut s);
    // Tax is 4 gold; production 4 turns to gold at 50% (2 more), and no stock builds up.
    assert_eq!(gold(&s, city) - start, 4 + 2);
    assert_eq!(int(&s, city, STOCK), 0);
    end_turn(&mut s);
    assert_eq!(gold(&s, city) - start, 2 * (4 + 2));
    assert_eq!(int(&s, city, STOCK), 0);
    assert!(
        !buildings(&s, city).contains(&TRADE.to_string()),
        "trade goods never join the buildings"
    );
    s.expect_identical_replay();
}

#[test]
fn housing_is_built_and_listed_without_stocking_trade_goods() {
    // Housing costs 5; production is 4 a turn, so it completes at the end of turn 2. Its growth
    // bonus is checked where the growth stat is read (tests/city.rs in mysteries-rules-core).
    let mut s = Scenario::new("T-070");
    let city = one_seat(&mut s);
    s.submit(
        0,
        Command::CitySetBuild {
            city,
            item: HOUSING.into(),
        },
    );
    end_turn(&mut s);
    assert!(!buildings(&s, city).contains(&HOUSING.to_string()));
    end_turn(&mut s);
    assert!(buildings(&s, city).contains(&HOUSING.to_string()));
    s.expect_identical_replay();
}
