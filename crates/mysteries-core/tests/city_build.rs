//! T-034: city build orders and farmers (CTY-11, CTY-06 input; design, design). A build is
//! checked against the ruleset's build catalogue and the city's buildings; a refusal changes
//! nothing. Commands go through `apply_envelope`, so each check is a real command.

use crate::common::{component, run, set_build};
use mysteries_core::ruleset::{Build, CityKeys, Ruleset};
use mysteries_core::state::{City, Components, SeatController, OWNER};
use mysteries_core::tx::transact;
use mysteries_core::{Command, EventKind, GameState, Reject};
use mysteries_std::ids::{CityId, SeatId};
use mysteries_std::value::Value;

const POP: &str = "test:component/population";
const FARMERS: &str = "test:component/farmers";
const BUILDINGS: &str = "test:component/buildings";
const BUILD: &str = "test:component/build";

const SAWMILL: &str = "test:building/sawmill";
const MARKET: &str = "test:building/market";
const GRANARY: &str = "test:building/granary";
const SPEARMAN: &str = "test:unit/spearman";

fn ruleset() -> Ruleset {
    let mut builds = std::collections::BTreeMap::new();
    builds.insert(
        SAWMILL.to_string(),
        Build {
            cost: 6,
            unit: false,
            requires: vec![],
            ..Default::default()
        },
    );
    builds.insert(
        GRANARY.to_string(),
        Build {
            cost: 4,
            unit: false,
            requires: vec![],
            ..Default::default()
        },
    );
    builds.insert(
        MARKET.to_string(),
        Build {
            cost: 9,
            unit: false,
            requires: vec![GRANARY.to_string()],
            ..Default::default()
        },
    );
    builds.insert(
        SPEARMAN.to_string(),
        Build {
            cost: 20,
            unit: true,
            requires: vec![],
            ..Default::default()
        },
    );
    Ruleset {
        builds,
        city_keys: CityKeys {
            population: POP.into(),
            farmers: FARMERS.into(),
            buildings: BUILDINGS.into(),
            build: BUILD.into(),
            ..Default::default()
        },
        ..Ruleset::default()
    }
}

/// Seat 0 with wizard 1, and city 1 owned by that wizard: population 4, 2 farmers, no buildings.
fn game() -> (GameState, u32) {
    let mut s = GameState::new(7, 60, 40);
    *s.ruleset_mut() = ruleset();
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    let (city, _) = transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(POP.into(), Value::Int(4));
        c.insert(FARMERS.into(), Value::Int(2));
        c.insert(BUILDINGS.into(), Value::List(vec![]));
        c.insert(OWNER.into(), Value::Int(1));
        Ok::<u32, Reject>(tx.create_city(City { x: 3, y: 4, c }))
    })
    .unwrap();
    (s, city)
}

/// Puts a building into the city's list, as the phase will (test setup only).
fn add_building(s: &mut GameState, city: u32, building: &str) {
    let list = vec![Value::Text(building.into())];
    transact(s, |tx| {
        let mut writer = mysteries_core::state::CityWriter::new(tx, CityId(city));
        writer.set_component(BUILDINGS.into(), Value::List(list.clone()));
        Ok::<(), Reject>(())
    })
    .unwrap();
}

#[test]
fn set_build_writes_the_build_and_logs_an_event() {
    let (mut s, city) = game();
    let out = run(&mut s, 0, set_build(city, SAWMILL)).expect("accepted");
    assert_eq!(
        component(&s, city, BUILD),
        Some(Value::Text(SAWMILL.into()))
    );
    assert!(out.events.iter().any(|e| e.kind
        == EventKind::BuildSet {
            city,
            item: SAWMILL.into()
        }));
}

#[test]
fn set_build_for_a_unit_is_accepted() {
    let (mut s, city) = game();
    run(&mut s, 0, set_build(city, SPEARMAN)).expect("units are buildable");
    assert_eq!(
        component(&s, city, BUILD),
        Some(Value::Text(SPEARMAN.into()))
    );
}

#[test]
fn set_build_refuses_a_city_the_seat_does_not_own_and_changes_nothing() {
    let (mut s, city) = game();
    transact(&mut s, |tx| {
        let mut writer = mysteries_core::state::CityWriter::new(tx, CityId(city));
        writer.set_component(OWNER.into(), Value::Int(9));
        Ok::<(), Reject>(())
    })
    .unwrap();
    let before = s.hash();
    assert_eq!(
        run(&mut s, 0, set_build(city, SAWMILL)).map(|_| ()),
        Err(Reject::NotYourCity(city))
    );
    assert_eq!(s.hash(), before);
}

#[test]
fn set_build_refuses_an_unknown_item_and_changes_nothing() {
    let (mut s, city) = game();
    let before = s.hash();
    assert_eq!(
        run(&mut s, 0, set_build(city, "test:building/ghost")).map(|_| ()),
        Err(Reject::UnknownBuild("test:building/ghost".into()))
    );
    assert_eq!(s.hash(), before);
}

#[test]
fn set_build_refuses_a_building_whose_requirement_is_missing() {
    let (mut s, city) = game();
    let before = s.hash();
    assert_eq!(
        run(&mut s, 0, set_build(city, MARKET)).map(|_| ()),
        Err(Reject::MissingRequirement(GRANARY.into()))
    );
    assert_eq!(s.hash(), before);
    add_building(&mut s, city, GRANARY);
    run(&mut s, 0, set_build(city, MARKET)).expect("granary is built, so the market is allowed");
}

#[test]
fn set_build_refuses_a_building_already_in_the_city() {
    let (mut s, city) = game();
    add_building(&mut s, city, GRANARY);
    let before = s.hash();
    assert_eq!(
        run(&mut s, 0, set_build(city, GRANARY)).map(|_| ()),
        Err(Reject::AlreadyBuilt(GRANARY.into()))
    );
    assert_eq!(s.hash(), before);
}

#[test]
fn set_farmers_writes_the_count_and_logs_an_event() {
    let (mut s, city) = game();
    let out = run(&mut s, 0, Command::CitySetFarmers { city, farmers: 3 }).expect("accepted");
    assert_eq!(component(&s, city, FARMERS), Some(Value::Int(3)));
    assert!(out
        .events
        .iter()
        .any(|e| e.kind == EventKind::FarmersSet { city, farmers: 3 }));
}

#[test]
fn set_farmers_refuses_more_farmers_than_citizens_and_changes_nothing() {
    let (mut s, city) = game();
    let before = s.hash();
    assert_eq!(
        run(&mut s, 0, Command::CitySetFarmers { city, farmers: 5 }).map(|_| ()),
        Err(Reject::FarmersExceedPopulation(city))
    );
    assert_eq!(s.hash(), before);
}

#[test]
fn set_farmers_refuses_a_city_the_seat_does_not_own() {
    let (mut s, city) = game();
    transact(&mut s, |tx| {
        let mut writer = mysteries_core::state::CityWriter::new(tx, CityId(city));
        writer.set_component(OWNER.into(), Value::Int(9));
        Ok::<(), Reject>(())
    })
    .unwrap();
    let before = s.hash();
    assert_eq!(
        run(&mut s, 0, Command::CitySetFarmers { city, farmers: 1 }).map(|_| ()),
        Err(Reject::NotYourCity(city))
    );
    assert_eq!(s.hash(), before);
}

#[test]
fn set_farmers_caps_minimum_to_maximum_when_rebels_reduce_available_citizens() {
    let (mut s, city) = game();
    s.city_rules_mut()
        .set_farmers_minimum(std::sync::Arc::new(|_, _| 4));
    s.city_rules_mut()
        .set_farmers_maximum(std::sync::Arc::new(|_, _| 3));

    assert_eq!(
        run(&mut s, 0, Command::CitySetFarmers { city, farmers: 4 }).map(|_| ()),
        Err(Reject::FarmersExceedPopulation(city))
    );
    assert_eq!(
        run(&mut s, 0, Command::CitySetFarmers { city, farmers: 2 }).map(|_| ()),
        Err(Reject::FarmersBelowMinimum(city))
    );
    run(&mut s, 0, Command::CitySetFarmers { city, farmers: 3 })
        .expect("setting farmers to population minus rebels must succeed");
}

fn set_queue(city: u32, items: &[&str]) -> Command {
    Command::CitySetQueue {
        city,
        items: items.iter().map(|i| i.to_string()).collect(),
    }
}

fn queue(s: &GameState, city: u32) -> Vec<String> {
    mysteries_core::cities::queue_of(s, city)
}

#[test]
fn a_queue_waits_behind_the_build_and_each_item_may_need_the_ones_before() {
    let (mut s, city) = game();
    run(&mut s, 0, set_build(city, SAWMILL)).unwrap();
    // The market needs the granary, which is only queued.
    run(&mut s, 0, set_queue(city, &[GRANARY, MARKET, SPEARMAN])).expect("accepted");
    assert_eq!(queue(&s, city), [GRANARY, MARKET, SPEARMAN]);
    assert_eq!(
        component(&s, city, BUILD),
        Some(Value::Text(SAWMILL.into()))
    );
    run(&mut s, 0, set_queue(city, &[])).expect("an empty list clears it");
    assert!(queue(&s, city).is_empty());
    assert_eq!(component(&s, city, mysteries_core::state::QUEUE), None);
}

#[test]
fn a_refused_queue_changes_nothing() {
    let (mut s, city) = game();
    run(&mut s, 0, set_build(city, SAWMILL)).unwrap();
    let before = s.hash();
    let refusals = [
        (
            set_queue(city, &[MARKET, GRANARY]),
            Reject::MissingRequirement(GRANARY.into()),
        ),
        (
            set_queue(city, &[GRANARY, GRANARY]),
            Reject::AlreadyBuilt(GRANARY.into()),
        ),
        (
            set_queue(city, &[SAWMILL]),
            Reject::AlreadyBuilt(SAWMILL.into()),
        ),
        (
            set_queue(city, &["test:building/none"]),
            Reject::UnknownBuild("test:building/none".into()),
        ),
        (
            set_queue(city + 9, &[SPEARMAN]),
            Reject::UnknownCity(city + 9),
        ),
    ];
    for (cmd, reject) in refusals {
        assert_eq!(run(&mut s, 0, cmd).map(|_| ()), Err(reject));
        assert_eq!(s.hash(), before);
    }
}

#[test]
fn an_idle_city_starts_the_first_item_and_nothing_follows_an_endless_one() {
    let (mut s, city) = game();
    s.ruleset_mut().builds.insert(
        "test:building/goods".into(),
        Build {
            special: true,
            ..Default::default()
        },
    );
    run(&mut s, 0, set_queue(city, &[GRANARY, MARKET])).unwrap();
    assert_eq!(
        component(&s, city, BUILD),
        Some(Value::Text(GRANARY.into()))
    );
    assert_eq!(queue(&s, city), [MARKET]);
    assert_eq!(
        run(
            &mut s,
            0,
            set_queue(city, &["test:building/goods", SPEARMAN])
        )
        .map(|_| ()),
        Err(Reject::NotBuildable(SPEARMAN.into()))
    );
    // A city on an endless project starts the queue at once as well.
    run(&mut s, 0, set_build(city, "test:building/goods")).unwrap();
    assert!(queue(&s, city).is_empty(), "nothing can follow it");
    run(&mut s, 0, set_queue(city, &[SPEARMAN])).unwrap();
    assert_eq!(
        component(&s, city, BUILD),
        Some(Value::Text(SPEARMAN.into()))
    );
}

#[test]
fn a_queue_has_no_limit() {
    let (mut s, city) = game();
    run(&mut s, 0, set_build(city, GRANARY)).unwrap();
    let mut items = vec![SPEARMAN; 200];
    items.push(MARKET);
    run(&mut s, 0, set_queue(city, &items)).unwrap();
    assert_eq!(queue(&s, city), items);
}

#[test]
fn another_build_keeps_what_can_still_follow() {
    let (mut s, city) = game();
    run(&mut s, 0, set_build(city, GRANARY)).unwrap();
    run(&mut s, 0, set_queue(city, &[MARKET, SAWMILL])).unwrap();
    // Without the granary the market cannot follow; the sawmill is built now, not twice.
    run(&mut s, 0, set_build(city, SAWMILL)).unwrap();
    assert!(queue(&s, city).is_empty());
}

#[test]
fn cancel_build_clears_idle_or_advances_queue() {
    let (mut s, city) = game();
    run(&mut s, 0, set_build(city, SAWMILL)).unwrap();
    run(&mut s, 0, Command::CityCancelBuild { city }).unwrap();
    assert_eq!(component(&s, city, BUILD), None);
    assert!(queue(&s, city).is_empty());

    // Cancelling with a queued item promotes the next buildable item.
    run(&mut s, 0, set_build(city, GRANARY)).unwrap();
    run(&mut s, 0, set_queue(city, &[SPEARMAN, SAWMILL])).unwrap();
    run(&mut s, 0, Command::CityCancelBuild { city }).unwrap();
    assert_eq!(
        component(&s, city, BUILD),
        Some(Value::Text(SPEARMAN.into()))
    );
    assert_eq!(queue(&s, city), [SAWMILL]);
}

#[test]
fn swap_build_exchanges_current_and_first_queued_item() {
    let (mut s, city) = game();
    run(&mut s, 0, set_build(city, GRANARY)).unwrap();
    run(&mut s, 0, set_queue(city, &[SPEARMAN, SAWMILL])).unwrap();
    run(&mut s, 0, Command::CitySwapBuild { city }).unwrap();
    assert_eq!(
        component(&s, city, BUILD),
        Some(Value::Text(SPEARMAN.into()))
    );
    assert_eq!(queue(&s, city), [GRANARY, SAWMILL]);

    // Swapping back restores the original order.
    run(&mut s, 0, Command::CitySwapBuild { city }).unwrap();
    assert_eq!(
        component(&s, city, BUILD),
        Some(Value::Text(GRANARY.into()))
    );
    assert_eq!(queue(&s, city), [SPEARMAN, SAWMILL]);

    // Swapping when queue[0] requires the current build is rejected.
    run(&mut s, 0, set_queue(city, &[MARKET])).unwrap();
    assert_eq!(
        run(&mut s, 0, Command::CitySwapBuild { city }).map(|_| ()),
        Err(Reject::MissingRequirement(GRANARY.into()))
    );
}

#[test]
fn outpost_rejects_build_buy_sell_queue_and_farmers() {
    use mysteries_core::ruleset::{BuyRules, SellRules};
    use mysteries_core::state::WizardWriter;
    use mysteries_std::ids::WizardId;

    let (mut s, _) = game();
    {
        let r = s.ruleset_mut();
        r.city_keys.houses = "test:component/houses".into();
        r.city_keys.stock = "test:component/stock".into();
        r.buy = Some(BuyRules {
            empty: 4,
            low: 3,
            high: 2,
            high_num: 1,
            high_den: 3,
        });
        r.sell = Some(SellRules {
            divisor: 3,
            minimum: 1,
        });
    }
    let (outpost, _) = transact(&mut s, |tx| {
        WizardWriter::new(tx, WizardId(1)).set_gold(500);
        let mut c = Components::new();
        c.insert("test:component/houses".into(), Value::Int(3));
        c.insert(OWNER.into(), Value::Int(1));
        Ok::<u32, Reject>(tx.create_city(City { x: 5, y: 5, c }))
    })
    .unwrap();

    let before = s.hash();
    assert!(mysteries_core::cities::build_list(&s, outpost).is_empty());
    assert_eq!(
        run(&mut s, 0, set_build(outpost, SAWMILL)).map(|_| ()),
        Err(Reject::Outpost(outpost))
    );
    assert_eq!(
        run(&mut s, 0, set_queue(outpost, &[SAWMILL])).map(|_| ()),
        Err(Reject::Outpost(outpost))
    );
    assert_eq!(
        run(
            &mut s,
            0,
            Command::CitySetFarmers {
                city: outpost,
                farmers: 0
            }
        )
        .map(|_| ()),
        Err(Reject::Outpost(outpost))
    );
    assert_eq!(
        run(&mut s, 0, Command::CityBuy { city: outpost }).map(|_| ()),
        Err(Reject::Outpost(outpost))
    );
    assert_eq!(
        run(
            &mut s,
            0,
            Command::CitySell {
                city: outpost,
                building: SAWMILL.into(),
            }
        )
        .map(|_| ()),
        Err(Reject::Outpost(outpost))
    );
    assert_eq!(s.wizards.get(&WizardId(1)).unwrap().gold, 500);
    assert_eq!(s.hash(), before, "rejected outpost commands change nothing");
}
