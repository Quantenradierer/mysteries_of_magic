//! T-070: buying a city's current item and selling a building (CTY-13, CTY-15, ECO-04; design to
//! design). Commands go through `apply_envelope`, so each check is a real command and a refusal
//! changes nothing.

use std::collections::BTreeMap;

use crate::common::{component, run};
use mysteries_core::ruleset::{Build, BuyRules, CityKeys, Ruleset, SellRules};
use mysteries_core::state::{
    City, CityWriter, Components, MetaWriter, SeatController, WizardWriter, BUILD, OWNER, SOLD_TURN,
};
use mysteries_core::tx::transact;
use mysteries_core::{cities, Command, EventKind, GameState, Reject};
use mysteries_std::ids::{CityId, SeatId, WizardId};
use mysteries_std::value::Value;

const POP: &str = "test:component/population";
const FARMERS: &str = "test:component/farmers";
const BUILDINGS: &str = "test:component/buildings";
const STOCK: &str = "test:component/stock";

const GRANARY: &str = "test:building/granary";
const MARKET: &str = "test:building/market";
const WALLS: &str = "test:building/city-walls";
const TRADE: &str = "test:building/trade-goods";
const SPEARMAN: &str = "test:unit/spearman";

fn ruleset() -> Ruleset {
    let mut builds = BTreeMap::new();
    builds.insert(
        GRANARY.to_string(),
        Build {
            cost: 100,
            sellable: true,
            ..Default::default()
        },
    );
    builds.insert(
        MARKET.to_string(),
        Build {
            cost: 90,
            requires: vec![GRANARY.to_string()],
            sellable: true,
            ..Default::default()
        },
    );
    builds.insert(
        WALLS.to_string(),
        Build {
            cost: 60,
            sellable: true,
            sell_divisor: Some(6),
            ..Default::default()
        },
    );
    builds.insert(
        TRADE.to_string(),
        Build {
            cost: 0,
            special: true,
            ..Default::default()
        },
    );
    builds.insert(
        SPEARMAN.to_string(),
        Build {
            cost: 20,
            unit: true,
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
            stock: STOCK.into(),
            ..Default::default()
        },
        buy: Some(BuyRules {
            empty: 4,
            low: 3,
            high: 2,
            high_num: 1,
            high_den: 3,
        }),
        sell: Some(SellRules {
            divisor: 3,
            minimum: 1,
        }),
        ..Ruleset::default()
    }
}

/// Seat 0 with wizard 1, who has `gold`, and city 1 they own: population 4, no buildings.
fn game(gold: i64) -> (GameState, u32) {
    let mut s = GameState::new(7, 60, 40);
    *s.ruleset_mut() = ruleset();
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    let (city, _) = transact(&mut s, |tx| {
        WizardWriter::new(tx, WizardId(1)).set_gold(gold);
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

fn gold(s: &GameState) -> i64 {
    s.wizards.get(&WizardId(1)).map_or(0, |w| w.gold)
}

fn buildings(s: &GameState, city: u32) -> Vec<String> {
    match component(s, city, BUILDINGS) {
        Some(Value::List(items)) => items
            .into_iter()
            .filter_map(|v| match v {
                Value::Text(t) => Some(t),
                _ => None,
            })
            .collect(),
        _ => Vec::new(),
    }
}

/// Sets the build and the stock, and puts buildings in the list, as the phases would (setup only).
fn prepare(s: &mut GameState, city: u32, item: &str, stock: i64, built: &[&str]) {
    let list: Vec<Value> = built.iter().map(|b| Value::Text((*b).into())).collect();
    transact(s, |tx| {
        let mut writer = CityWriter::new(tx, CityId(city));
        writer.set_component(BUILD.into(), Value::Text(item.into()));
        writer.set_component(STOCK.into(), Value::Int(stock));
        writer.set_component(BUILDINGS.into(), Value::List(list.clone()));
        Ok::<(), Reject>(())
    })
    .unwrap();
}

fn set_turn(s: &mut GameState, turn: u32) {
    transact(s, |tx| {
        MetaWriter::new(tx, ()).set_turn(turn);
        Ok::<(), Reject>(())
    })
    .unwrap();
}

fn buy(city: u32) -> Command {
    Command::CityBuy { city }
}

fn sell(city: u32, building: &str) -> Command {
    Command::CitySell {
        city,
        building: building.into(),
    }
}

// --- AT-ECO-04: buy price bands ---

#[test]
fn buy_price_is_four_times_the_cost_with_nothing_invested() {
    let (mut s, city) = game(1000);
    prepare(&mut s, city, GRANARY, 0, &[]);
    assert_eq!(cities::buy_price(&s, city), Ok(400));
}

#[test]
fn buy_price_is_three_times_the_remaining_cost_below_a_third_invested() {
    let (mut s, city) = game(1000);
    prepare(&mut s, city, GRANARY, 30, &[]);
    assert_eq!(cities::buy_price(&s, city), Ok(210));
}

#[test]
fn buy_price_is_twice_the_remaining_cost_from_a_third_invested() {
    let (mut s, city) = game(1000);
    prepare(&mut s, city, GRANARY, 60, &[]);
    assert_eq!(cities::buy_price(&s, city), Ok(80));
}

#[test]
fn buy_price_refuses_special_items_and_empty_builds() {
    let (mut s, city) = game(1000);
    prepare(&mut s, city, TRADE, 0, &[]);
    assert_eq!(
        cities::buy_price(&s, city),
        Err(Reject::NotBuyable(TRADE.into()))
    );
    prepare(&mut s, city, GRANARY, 100, &[]);
    assert_eq!(cities::buy_price(&s, city), Err(Reject::NothingToBuy(city)));
}

#[test]
fn buy_pays_the_price_and_fills_the_stock() {
    let (mut s, city) = game(1000);
    prepare(&mut s, city, GRANARY, 30, &[]);
    let out = run(&mut s, 0, buy(city)).expect("accepted");
    assert_eq!(gold(&s), 1000 - 210);
    assert_eq!(component(&s, city, STOCK), Some(Value::Int(100)));
    assert!(out.events.iter().any(|e| e.kind
        == EventKind::CityBought {
            city,
            item: GRANARY.into(),
            price: 210,
        }));
}

#[test]
fn buy_is_refused_without_the_gold_and_changes_nothing() {
    let (mut s, city) = game(399);
    prepare(&mut s, city, GRANARY, 0, &[]);
    let before = s.hash();
    assert_eq!(
        run(&mut s, 0, buy(city)).map(|_| ()),
        Err(Reject::InsufficientGold {
            price: 400,
            gold: 399,
        })
    );
    assert_eq!(s.hash(), before);
}

#[test]
fn buy_by_a_seat_that_does_not_own_the_city_is_refused() {
    let (mut s, city) = game(1000);
    prepare(&mut s, city, GRANARY, 0, &[]);
    s.apply(&Command::SetSeat {
        seat: SeatId(1),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(1) }).unwrap();
    assert!(run(&mut s, 1, buy(city)).is_err());
}

// --- AT-CTY-12: selling a building ---

#[test]
fn first_sale_refunds_a_third_of_the_cost() {
    let (mut s, city) = game(0);
    prepare(&mut s, city, GRANARY, 0, &[GRANARY, WALLS]);
    let out = run(&mut s, 0, sell(city, GRANARY)).expect("accepted");
    assert_eq!(gold(&s), 33);
    assert_eq!(buildings(&s, city), vec![WALLS.to_string()]);
    assert!(out.events.iter().any(|e| e.kind
        == EventKind::BuildingSold {
            city,
            building: GRANARY.into(),
            refund: 33,
        }));
}

#[test]
fn walls_refund_a_sixth_of_the_cost() {
    let (mut s, city) = game(0);
    prepare(&mut s, city, GRANARY, 0, &[WALLS]);
    run(&mut s, 0, sell(city, WALLS)).expect("accepted");
    assert_eq!(gold(&s), 10);
}

#[test]
fn second_sale_in_the_same_turn_is_refused_and_changes_nothing() {
    let (mut s, city) = game(0);
    prepare(&mut s, city, GRANARY, 0, &[GRANARY, WALLS]);
    run(&mut s, 0, sell(city, WALLS)).expect("first sale");
    let before = s.hash();
    assert_eq!(
        run(&mut s, 0, sell(city, GRANARY)).map(|_| ()),
        Err(Reject::SoldThisTurn(city))
    );
    assert_eq!(s.hash(), before);
    assert_eq!(
        component(&s, city, SOLD_TURN),
        Some(Value::Int(i64::from(s.meta().turn)))
    );
}

#[test]
fn one_sale_is_allowed_again_on_the_next_turn() {
    let (mut s, city) = game(0);
    prepare(&mut s, city, GRANARY, 0, &[GRANARY, WALLS]);
    run(&mut s, 0, sell(city, WALLS)).expect("first sale");
    let first = s.meta().turn;
    set_turn(&mut s, first + 1);
    assert_eq!(s.meta().turn, first + 1);
    run(&mut s, 0, sell(city, GRANARY)).expect("second turn");
    assert_eq!(gold(&s), 10 + 33);
}

#[test]
fn a_building_another_building_requires_cannot_be_sold() {
    let (mut s, city) = game(0);
    prepare(&mut s, city, GRANARY, 0, &[GRANARY, MARKET]);
    let before = s.hash();
    assert_eq!(
        run(&mut s, 0, sell(city, GRANARY)).map(|_| ()),
        Err(Reject::HasDependants(GRANARY.into()))
    );
    assert_eq!(s.hash(), before);
}

#[test]
fn a_building_not_in_the_city_or_a_unit_cannot_be_sold() {
    let (mut s, city) = game(0);
    prepare(&mut s, city, GRANARY, 0, &[GRANARY]);
    assert_eq!(
        run(&mut s, 0, sell(city, WALLS)).map(|_| ()),
        Err(Reject::NotInCity(WALLS.into()))
    );
    assert_eq!(
        run(&mut s, 0, sell(city, SPEARMAN)).map(|_| ()),
        Err(Reject::NotInCity(SPEARMAN.into()))
    );
}

#[test]
fn an_unsellable_building_is_refused() {
    let (mut s, city) = game(0);
    let mut ruleset = ruleset();
    ruleset.builds.get_mut(GRANARY).unwrap().sellable = false;
    *s.ruleset_mut() = ruleset;
    prepare(&mut s, city, GRANARY, 0, &[GRANARY]);
    assert_eq!(
        run(&mut s, 0, sell(city, GRANARY)).map(|_| ()),
        Err(Reject::NotSellable(GRANARY.into()))
    );
}

#[test]
fn selling_without_sale_rules_is_refused() {
    let (mut s, city) = game(0);
    let mut ruleset = ruleset();
    ruleset.sell = None;
    *s.ruleset_mut() = ruleset;
    prepare(&mut s, city, GRANARY, 0, &[GRANARY]);
    assert_eq!(
        run(&mut s, 0, sell(city, GRANARY)).map(|_| ()),
        Err(Reject::NoRules)
    );
}

#[test]
fn a_building_required_by_the_current_build_cannot_be_sold() {
    let (mut s, city) = game(0);
    prepare(&mut s, city, MARKET, 0, &[GRANARY]);
    assert_eq!(
        mysteries_core::cities::sale_price(&s, city, GRANARY),
        Err(Reject::HasDependants(GRANARY.into()))
    );
    let before = s.hash();
    assert_eq!(
        run(&mut s, 0, sell(city, GRANARY)).map(|_| ()),
        Err(Reject::HasDependants(GRANARY.into()))
    );
    assert_eq!(s.hash(), before);
}
