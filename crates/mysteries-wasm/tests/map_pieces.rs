//! T-043 acceptance (Rust side): the map pieces a seat sees (units, cities and its visible tiles)
//! and the path preview over its explored tiles, on the map demo game. Both are
//! read-only, so the state hash does not change. The replay fixture's game has no fog.

use crate::common::{decode, fixture};
use mysteries_wasm::GameHandle;

fn submit(game: &mut GameHandle, seat: u32, cmd: serde_json::Value) -> serde_json::Value {
    let bytes = rmp_serde::to_vec_named(&cmd).expect("command encodes");
    let reply = decode(&game.submit(seat, &bytes));
    assert_eq!(reply["t"], "Ok", "{cmd}");
    reply
}

/// The map demo: two seats with fog slots, and one unit of seat 0 at (3, 0).
fn demo() -> GameHandle {
    let controllers = rmp_serde::to_vec(&fixture()["controllers"]).expect("controllers encode");
    let mut game = GameHandle::new_map_demo("7", 60, 40, &controllers).expect("the demo starts");
    submit(
        &mut game,
        0,
        serde_json::json!({"t": "SetSeat", "seat": 0, "controller": {"k": "LocalHuman"}}),
    );
    submit(
        &mut game,
        1,
        serde_json::json!({"t": "SetSeat", "seat": 1, "controller": {"k": "LocalHuman"}}),
    );
    submit(
        &mut game,
        0,
        serde_json::json!({"t": "CreateWizard", "seat": 0}),
    );
    submit(
        &mut game,
        1,
        serde_json::json!({"t": "CreateWizard", "seat": 1}),
    );
    submit(
        &mut game,
        0,
        serde_json::json!({"t": "Spawn", "x": 3, "y": 0}),
    );
    game
}

/// The id of seat 0's only unit, as the map pieces name it.
fn own_unit(game: &GameHandle) -> u64 {
    decode(&game.map_pieces(0))["units"][0]["id"]
        .as_u64()
        .expect("a unit id")
}

#[test]
fn the_replay_game_keeps_no_fog_so_it_has_no_visible_pieces() {
    let mut game = GameHandle::new(
        fixture()["seed"].as_str().unwrap(),
        60,
        40,
        true,
        &rmp_serde::to_vec(&fixture()["controllers"]).unwrap(),
    )
    .unwrap();
    for step in fixture()["log"].as_array().unwrap() {
        let cmd = rmp_serde::to_vec_named(&step["cmd"]).unwrap();
        game.submit(step["seat"].as_u64().unwrap() as u32, &cmd);
    }
    let pieces = decode(&game.map_pieces(0));
    assert!(pieces["visible"].as_array().unwrap().is_empty());
    assert!(pieces["units"].as_array().unwrap().is_empty());
}

#[test]
fn map_pieces_list_the_seats_unit_as_its_own_with_the_tiles_it_sees() {
    let game = demo();
    let pieces = decode(&game.map_pieces(0));
    let units = pieces["units"].as_array().expect("units");
    assert_eq!(units.len(), 1);
    assert_eq!(
        (units[0]["x"].as_u64(), units[0]["y"].as_u64()),
        (Some(3), Some(0))
    );
    assert_eq!(units[0]["mine"], true);
    // The demo city (T-044a) at (4, 1) is in sight of the unit and has no owner yet.
    let cities = pieces["cities"].as_array().expect("cities");
    assert_eq!(cities.len(), 1);
    assert_eq!(
        (cities[0]["x"].as_u64(), cities[0]["y"].as_u64()),
        (Some(4), Some(1))
    );
    assert_eq!(cities[0]["mine"], false);
    let visible = pieces["visible"].as_array().expect("visible");
    assert!(visible.iter().any(|i| i.as_u64() == Some(3)));
    assert!(visible.len() < 60 * 40);
}

#[test]
fn another_seat_sees_no_unit_of_seat_zero_and_its_own_tiles_differ() {
    let game = demo();
    let other = decode(&game.map_pieces(1));
    assert!(other["units"].as_array().unwrap().is_empty());
    assert_ne!(decode(&game.map_pieces(0))["visible"], other["visible"]);
}

#[test]
fn map_pieces_and_previews_do_not_change_the_state() {
    let game = demo();
    let before = game.hash();
    let _ = game.map_pieces(0);
    let _ = game.path_preview(0, own_unit(&game) as u32, 5, 0);
    assert_eq!(game.hash(), before);
}

#[test]
fn path_preview_is_the_cheapest_walk_and_its_cost() {
    let game = demo();
    let preview = decode(&game.path_preview(0, own_unit(&game) as u32, 5, 0));
    let path = preview["path"].as_array().expect("path");
    assert_eq!(path.first().unwrap()["x"], 3);
    assert_eq!(path.last().unwrap()["x"], 5);
    assert_eq!(path.last().unwrap()["y"], 0);
    assert_eq!(preview["cost"], 4);
}

#[test]
fn path_preview_is_nothing_for_another_seat_or_an_unknown_unit_and_allows_unexplored_tiles() {
    let game = demo();
    let unit = own_unit(&game) as u32;
    assert!(decode(&game.path_preview(1, unit, 5, 0)).is_null());
    assert!(decode(&game.path_preview(0, 9999, 5, 0)).is_null());
    let fog_preview = decode(&game.path_preview(0, unit, 10, 0));
    assert!(
        !fog_preview.is_null(),
        "unexplored tiles can be path-previewed"
    );
}

#[test]
fn the_demo_unit_takes_the_previewed_path_as_a_move() {
    let mut game = demo();
    let unit = own_unit(&game);
    let preview = decode(&game.path_preview(0, unit as u32, 5, 0));
    submit(
        &mut game,
        0,
        serde_json::json!({"t": "UnitMove", "units": [unit], "path": preview["path"]}),
    );
    // Two half points buy one plain step, so the unit stops on the first tile of the path.
    assert_eq!(decode(&game.map_pieces(0))["units"][0]["x"], 4);
}
