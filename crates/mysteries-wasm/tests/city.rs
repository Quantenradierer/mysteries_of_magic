//! T-044a acceptance (Rust side): the map demo's city, its panel view, its explain answers and two
//! turns of a build through the shipped `GameHandle`. Neutral test numbers only.

use crate::common::{decode, FIXTURE};
use mysteries_wasm::GameHandle;

// The core stat IDs the panel explains (mysteries-rules-core: city 203, 205; economy 206, 208).
const FOOD_NET: u32 = 203;
const GROWTH: u32 = 205;
const PRODUCTION: u32 = 206;
const GOLD_TOTAL: u32 = 208;

fn submit(game: &mut GameHandle, seat: u32, cmd: serde_json::Value) -> serde_json::Value {
    let bytes = rmp_serde::to_vec_named(&cmd).expect("command encodes");
    let reply = decode(&game.submit(seat, &bytes));
    assert_eq!(reply["t"], "Ok", "{cmd} {reply}");
    reply
}

fn refused(game: &mut GameHandle, seat: u32, cmd: serde_json::Value) -> serde_json::Value {
    let bytes = rmp_serde::to_vec_named(&cmd).expect("command encodes");
    let reply = decode(&game.submit(seat, &bytes));
    assert_ne!(reply["t"], "Ok", "{cmd} should be refused");
    reply
}

/// The map demo with both seats' wizards, seat 0's units spawned next to the demo city, and the
/// city owned by seat 0's wizard (setup, turn 1). Returns the game, the wizard of seat 0 and the city.
fn demo() -> (GameHandle, u64, u64) {
    let fixture: serde_json::Value = serde_json::from_str(FIXTURE).expect("the fixture parses");
    let controllers = rmp_serde::to_vec(&fixture["controllers"]).expect("controllers encode");
    let mut game = GameHandle::new_map_demo("7", 60, 40, &controllers).expect("the demo starts");
    let mut wizard0 = 0;
    for seat in [0, 1] {
        submit(
            &mut game,
            seat,
            serde_json::json!({"t": "SetSeat", "seat": seat, "controller": {"k": "LocalHuman"}}),
        );
        let reply = submit(
            &mut game,
            seat,
            serde_json::json!({"t": "CreateWizard", "seat": seat}),
        );
        if seat == 0 {
            wizard0 = reply["events"]
                .as_array()
                .expect("events")
                .iter()
                .find(|e| e["kind"]["t"] == "WizardCreated")
                .and_then(|e| e["kind"]["wizard"].as_u64())
                .expect("a wizard id");
        }
    }
    // Spawning next to the city gives seat 0 its sight of the city tile.
    submit(
        &mut game,
        0,
        serde_json::json!({"t": "Spawn", "x": 3, "y": 0}),
    );
    let pieces = decode(&game.map_pieces(0));
    let city = pieces["cities"][0]["id"]
        .as_u64()
        .expect("the city is visible to seat 0");
    submit(
        &mut game,
        0,
        serde_json::json!({"t": "SetCityOwner", "city": city, "wizard": wizard0}),
    );
    (game, wizard0, city)
}

fn view(game: &GameHandle, seat: u32, city: u64) -> serde_json::Value {
    decode(&game.city_view(seat, city as u32))
}

fn explain(game: &GameHandle, seat: u32, stat: u32, city: u64) -> serde_json::Value {
    let query = serde_json::json!({"stat": stat, "subject": {"kind": "City", "id": city}});
    decode(&game.explain(
        seat,
        &rmp_serde::to_vec_named(&query).expect("query encodes"),
    ))
}

#[test]
fn the_owner_sees_the_panel_numbers_of_its_city() {
    let (game, _, city) = demo();
    let v = view(&game, 0, city);
    assert_eq!(v["mine"], true);
    // Population 4, 2 farmers: food 0, production 5, gold 4. The city sits on the top edge (y 1), so
    // three of its 21 catchment squares are off the map: 18 squares of 1.5 food halve to 13, and
    // growth is (13 - 4 + 1) / 2 = 5 points a turn, 50 tenths (see the core crate's `city_view`
    // test for the arithmetic).
    assert_eq!(v["population"], 4);
    assert_eq!(v["farmers"], 2);
    assert_eq!(v["food"], 0);
    assert_eq!(v["production"], 5);
    assert_eq!(v["gold"], 4);
    assert_eq!(v["reserve"], 0);
    assert_eq!(v["growth"], 50);
    assert!(v["build"].is_null());
    let builds = v["builds"].as_array().expect("the catalogue");
    assert_eq!(builds.len(), 2);
}

#[test]
fn a_seat_that_cannot_see_the_city_gets_no_view_and_no_explanation() {
    let (game, _, city) = demo();
    assert!(
        view(&game, 1, city).is_null(),
        "seat 1 does not see the city"
    );
    let reply = explain(&game, 1, PRODUCTION, city);
    assert_eq!(reply["t"], "Rejected", "{reply}");
}

#[test]
fn the_explain_answers_for_the_city_stats() {
    let (game, _, city) = demo();
    let production = explain(&game, 0, PRODUCTION, city);
    assert_eq!(production["t"], "Ok", "{production}");
    assert_eq!(production["explanation"]["value"], 5000);
    assert!(!production["explanation"]["steps"]
        .as_array()
        .unwrap()
        .is_empty());
    assert_eq!(explain(&game, 0, FOOD_NET, city)["explanation"]["value"], 0);
    assert_eq!(
        explain(&game, 0, GOLD_TOTAL, city)["explanation"]["value"],
        4000
    );
    assert_eq!(
        explain(&game, 0, GROWTH, city)["explanation"]["value"],
        50000
    );
}

#[test]
fn a_build_progresses_over_two_turns() {
    let (mut game, _, city) = demo();
    // Only the owner may set a build; seat 1 is refused and nothing changes.
    refused(
        &mut game,
        1,
        serde_json::json!({"t": "CitySetBuild", "city": city, "item": "test:unit/spearman"}),
    );
    assert!(view(&game, 0, city)["build"].is_null());
    submit(
        &mut game,
        0,
        serde_json::json!({"t": "CitySetBuild", "city": city, "item": "test:unit/spearman"}),
    );
    assert_eq!(view(&game, 0, city)["build"], "test:unit/spearman");
    assert_eq!(view(&game, 0, city)["build_cost"], 12);

    for turn in 1..=2 {
        submit(&mut game, 0, serde_json::json!({"t": "EndTurn"}));
        submit(&mut game, 1, serde_json::json!({"t": "EndTurn"}));
        let v = view(&game, 0, city);
        // Production 5 a turn goes into the reserve until the build's cost of 12 is covered.
        assert_eq!(v["reserve"], 5 * turn, "after turn {turn}");
        assert_eq!(
            v["build"], "test:unit/spearman",
            "not finished after turn {turn}"
        );
    }
}

#[test]
fn a_finished_unit_build_repeats_and_drops_the_rest_of_the_stock() {
    let (mut game, _, city) = demo();
    submit(
        &mut game,
        0,
        serde_json::json!({"t": "CitySetBuild", "city": city, "item": "test:unit/spearman"}),
    );
    // Production is 5 in the first two turns. After turn two's citizen the city has five: at the
    // default 1 gold tax, 20% unrest is one rebel (ECO-02, CTY-07), who does not work. So the third
    // turn makes 5, not 7: the stock goes 5, 10, 15. A finished unit build drops what is left
    // over (design, as standard's core rule), so the reserve is 0, not 3.
    for _ in 0..3 {
        submit(&mut game, 0, serde_json::json!({"t": "EndTurn"}));
        submit(&mut game, 1, serde_json::json!({"t": "EndTurn"}));
    }
    let v = view(&game, 0, city);
    assert_eq!(
        v["build"], "test:unit/spearman",
        "the spearman is finished and, with an empty queue, built again: {v}"
    );
    assert_eq!(
        v["reserve"], 0,
        "the unit build drops the leftover production"
    );
}

/// AT-SYS-01 on the map demo (T-181, design): a demo game saved after a turn of a build loads
/// back to the same hash, keeps its city panel, and continues cleanly.
#[cfg(feature = "persist")]
#[test]
fn the_map_demo_saves_and_loads_after_a_turn() {
    let (mut game, _, city) = demo();
    submit(
        &mut game,
        0,
        serde_json::json!({"t": "CitySetBuild", "city": city, "item": "test:unit/spearman"}),
    );
    submit(&mut game, 0, serde_json::json!({"t": "EndTurn"}));
    submit(&mut game, 1, serde_json::json!({"t": "EndTurn"}));
    let bytes = game
        .save("demo", "2026-01-01T00:00:00Z")
        .expect("the demo saves");
    let mut loaded = GameHandle::load(&bytes).expect("the demo save loads");
    assert_eq!(loaded.hash(), game.hash());
    assert_eq!(view(&loaded, 0, city), view(&game, 0, city));
    for g in [&mut game, &mut loaded] {
        submit(g, 0, serde_json::json!({"t": "EndTurn"}));
        submit(g, 1, serde_json::json!({"t": "EndTurn"}));
    }
    assert_eq!(loaded.hash(), game.hash());
    assert_eq!(view(&loaded, 0, city)["reserve"], 10);
}

#[test]
fn the_city_screen_view_lists_buildings_garrison_catchment_and_the_buy_price() {
    let (mut game, wizard, city) = demo();
    let v = view(&game, 0, city);
    // T-108: the Shrine is the demo city's building, and selling it pays a third of its cost of 6.
    assert_eq!(v["buildings"][0]["id"], "test:building/shrine");
    assert_eq!(v["buildings"][0]["sell"], 2);
    assert_eq!(v["rebels"], 0);
    assert_eq!(
        v["farmers_min"], 2,
        "two citizens' food is not met by fewer"
    );
    assert_eq!(v["outpost"], false);
    // T-108a: 18 of the 21 squares are on the map (the city sits on the top edge).
    assert_eq!(v["catchment"].as_array().expect("squares").len(), 18);
    assert!(v["enchantments"].as_array().expect("list").is_empty());
    // The spawned unit stands next to the city, not in it: no garrison.
    assert!(v["garrison"].as_array().expect("list").is_empty());
    // T-108b: nothing is built, so there is nothing to buy; a build gives its price and turns.
    assert!(v["buy"].is_null() && v["turns"].is_null());
    submit(
        &mut game,
        0,
        serde_json::json!({"t": "CitySetBuild", "city": city, "item": "test:unit/spearman"}),
    );
    let v = view(&game, 0, city);
    assert_eq!(v["turns"], 3, "12 at 5 a turn");
    assert_eq!(v["buy"], 48, "the empty multiple of 4 on 12");
    // Gold for the buy, then selling the Shrine goes through the core and pays.
    submit(
        &mut game,
        0,
        serde_json::json!({"t": "Debug", "op": {"op": "GiveGold", "wizard": wizard, "amount": "100"}}),
    );
    submit(
        &mut game,
        0,
        serde_json::json!({"t": "CitySell", "city": city, "building": "test:building/shrine"}),
    );
    let v = view(&game, 0, city);
    assert!(v["buildings"].as_array().expect("list").is_empty());
    submit(
        &mut game,
        0,
        serde_json::json!({"t": "CityBuy", "city": city}),
    );
    assert_eq!(view(&game, 0, city)["reserve"], 12);
}

#[test]
fn a_city_of_another_owner_shows_only_its_size_and_an_outpost_its_houses() {
    let (mut game, _, city) = demo();
    // Seat 1's wizard takes the city (setup, turn 1); seat 0 still sees the tile.
    let enemy = game_wizard(&game, 1);
    submit(
        &mut game,
        0,
        serde_json::json!({"t": "SetCityOwner", "city": city, "wizard": enemy}),
    );
    let v = view(&game, 0, city);
    assert_eq!(v["mine"], false);
    assert_eq!(v["owner"], enemy);
    assert_eq!(v["population"], 4);
    assert_eq!(v["production"], 0);
    assert!(v["buildings"].as_array().expect("list").is_empty());
    assert!(v["builds"].as_array().expect("list").is_empty());
    assert!(v["catchment"].as_array().expect("list").is_empty());
    // An outpost: the houses component, no economy.
    submit(
        &mut game,
        0,
        serde_json::json!({"t": "Debug", "op": {"op": "SetCityInt", "city": city, "key": "core:component/houses", "value": "3"}}),
    );
    let v = view(&game, 0, city);
    assert_eq!(v["outpost"], true);
    assert_eq!(v["houses"], 3);
}

/// The wizard of a seat, read from the seat's summary.
fn game_wizard(game: &GameHandle, seat: u32) -> u64 {
    decode(&game.seat_summary(seat))["wizard"]
        .as_u64()
        .expect("the seat has a wizard")
}

#[test]
fn the_unit_view_shows_stats_with_their_maths_enchantments_xp_and_abilities() {
    let (mut game, wizard, _) = demo();
    let pieces = decode(&game.map_pieces(0));
    let unit = pieces["units"][0]["id"].as_u64().expect("a unit");
    for op in [
        serde_json::json!({"op": "SetUnitType", "unit": unit, "record": "test:unit/spearman"}),
        serde_json::json!({"op": "SetUnitComponent", "unit": unit, "key": "combat.melee", "value": "3"}),
        serde_json::json!({"op": "SetUnitComponent", "unit": unit, "key": "core:component/experience", "value": "70"}),
        serde_json::json!({"op": "AddUnitEnchantment", "unit": unit, "caster": wizard, "record": "test:spell/bless", "upkeep": 1}),
    ] {
        submit(&mut game, 0, serde_json::json!({"t": "Debug", "op": op}));
    }
    let v = decode(&game.unit_view(0, unit as u32));
    assert_eq!(v["record"], "test:unit/spearman");
    assert!(
        v["owner"].is_number(),
        "the unit view names its owner wizard: {v}"
    );
    assert_eq!(v["xp"], 70);
    assert_eq!(v["level_label"], "core:experience.veteran");
    let armies = decode(&game.ui_view(0, 2, &[]));
    let army_unit = armies["units"]
        .as_array()
        .expect("armies units")
        .iter()
        .find(|u| u["id"] == unit)
        .expect("unit in armies view");
    assert_eq!(army_unit["xp"], 70);
    assert_eq!(army_unit["level"], v["level"]);
    assert_eq!(army_unit["level_label"], "core:experience.veteran");
    assert_eq!(v["enchantments"][0]["record"], "test:spell/bless");
    assert_eq!(v["enchantments"][0]["cancel"], true);
    assert_eq!(v["abilities"][0], "core:ability/first-strike");
    // Melee 3 and the veteran's +1 are the two steps of the stat's explanation.
    let melee = &v["stats"][0]["explanation"];
    assert_eq!(melee["value"], 4000);
    assert!(melee["steps"].as_array().expect("steps").len() >= 3);
    assert!(
        game.unit_view(1, unit as u32).len() < 4,
        "seat 1 sees no such unit"
    );
}

#[test]
fn the_city_view_reports_power_and_research_with_explain_answers() {
    let (game, _, city) = demo();
    let v = view(&game, 0, city);
    assert!(v["power"].as_i64().is_some());
    assert!(v["research"].as_i64().is_some());
    let power_ex = explain(&game, 0, 244, city);
    assert_eq!(power_ex["t"], "Ok", "{power_ex}");
    let research_ex = explain(&game, 0, 245, city);
    assert_eq!(research_ex["t"], "Ok", "{research_ex}");
}

#[test]
fn the_city_view_exposes_growth_stock_for_own_non_outpost_cities() {
    let (mut game, _, city) = demo();
    submit(
        &mut game,
        0,
        serde_json::json!({"t": "Debug", "op": {"op": "SetCityInt", "city": city, "key": "core:component/growth-stock", "value": "170"}}),
    );
    let v = view(&game, 0, city);
    assert_eq!(v["outpost"], false);
    assert_eq!(v["growth_stock"], 170);
}

#[test]
fn the_explain_answers_for_unit_stats_and_rejects_city_stats_on_units() {
    let (game, _, _) = demo();
    let pieces = decode(&game.map_pieces(0));
    let unit = pieces["units"][0]["id"].as_u64().expect("a unit");
    let explain_unit = |stat: u32| {
        let query = serde_json::json!({"stat": stat, "subject": {"kind": "Unit", "id": unit}});
        decode(&game.explain(0, &rmp_serde::to_vec_named(&query).expect("query encodes")))
    };
    let melee = explain_unit(212);
    assert_eq!(melee["t"], "Ok", "{melee}");
    assert_eq!(melee["explanation"]["stat"], 212);
    let defence = explain_unit(213);
    assert_eq!(defence["t"], "Ok", "{defence}");
    assert_eq!(defence["explanation"]["stat"], 213);
    let city_stat = explain_unit(PRODUCTION);
    assert_eq!(city_stat["t"], "Rejected", "{city_stat}");
    assert_eq!(city_stat["error"]["unknown_stat"], PRODUCTION);
}

#[test]
fn own_outpost_hides_builds_and_rejects_build_and_buy() {
    let (mut game, _, city) = demo();
    submit(
        &mut game,
        0,
        serde_json::json!({"t": "Debug", "op": {"op": "SetCityInt", "city": city, "key": "core:component/houses", "value": "3"}}),
    );
    let v = view(&game, 0, city);
    assert_eq!(v["mine"], true);
    assert_eq!(v["outpost"], true);
    assert_eq!(v["population"], 0);
    assert_eq!(v["houses"], 3);
    assert!(v["turns"].is_null());
    assert!(v["buy"].is_null());
    let builds = v["builds"].as_array().expect("builds array");
    assert!(
        builds.is_empty(),
        "own outpost must expose an empty builds list"
    );

    let treasury_before = v["treasury"].as_i64().expect("treasury");
    let set_build = refused(
        &mut game,
        0,
        serde_json::json!({"t": "CitySetBuild", "city": city, "item": "test:unit/spearman"}),
    );
    assert_eq!(set_build["t"], "Rejected", "{set_build}");
    assert_eq!(set_build["error"]["core"]["Outpost"], city);

    let buy = refused(
        &mut game,
        0,
        serde_json::json!({"t": "CityBuy", "city": city}),
    );
    assert_eq!(buy["t"], "Rejected", "{buy}");
    assert_eq!(buy["error"]["core"]["Outpost"], city);

    let v_after = view(&game, 0, city);
    assert_eq!(v_after["treasury"].as_i64(), Some(treasury_before));
}

#[test]
fn city_view_clamps_farmers_so_farmers_plus_rebels_never_exceeds_population() {
    let (mut game, wizard, city) = demo();
    submit(
        &mut game,
        0,
        serde_json::json!({"t": "Debug", "op": {"op": "SetCityInt", "city": city, "key": "core:component/population", "value": "4"}}),
    );
    submit(
        &mut game,
        0,
        serde_json::json!({"t": "CitySetFarmers", "city": city, "farmers": 3}),
    );
    let base = view(&game, 0, city);
    let base_rebels = base["rebels"].as_i64().unwrap();
    assert_eq!(base["population"].as_i64(), Some(4));

    // Raise tax to max (6 half-gold = 3.0 gold/citizen) to increase rebels mid-turn.
    submit(
        &mut game,
        0,
        serde_json::json!({"t": "WizardSetTax", "wizard": wizard, "half_gold": 6}),
    );
    let taxed = view(&game, 0, city);
    let pop = taxed["population"].as_i64().unwrap();
    let farmers = taxed["farmers"].as_i64().unwrap();
    let rebels = taxed["rebels"].as_i64().unwrap();
    assert!(rebels > base_rebels);
    assert!(
        farmers + rebels <= pop,
        "CityView must clamp farmers ({farmers}) so farmers + rebels ({rebels}) <= population ({pop})"
    );
}
