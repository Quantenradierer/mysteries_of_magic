//! T-045 acceptance (Rust side): a battle on the map demo game, played to its end through the
//! shipped `GameHandle`. The demo installs the core rules, so the
//! battle view and the end-of-battle results come from the same handle the browser uses.
//! Neutral test numbers only: the demo ruleset (`map_demo_state`) and unit components set by debug.

use crate::common::{decode, fixture};
use mysteries_wasm::GameHandle;

fn send(game: &mut GameHandle, seat: u32, cmd: serde_json::Value) -> serde_json::Value {
    let bytes = rmp_serde::to_vec_named(&cmd).expect("command encodes");
    decode(&game.submit(seat, &bytes))
}

fn submit(game: &mut GameHandle, seat: u32, cmd: serde_json::Value) -> serde_json::Value {
    let reply = send(game, seat, cmd.clone());
    assert_eq!(reply["t"], "Ok", "{cmd} {reply}");
    reply
}

/// The map demo with a seat 0 attacker at (3, 0) and a seat 1 defender at (3, 1), both
/// with combat profiles set by debug: the attacker strikes three times, the defender has no attack.
/// Returns the game, the attacker and defender units, and the attacker's wizard.
fn demo() -> (GameHandle, u64, u64, u64) {
    let controllers = rmp_serde::to_vec(&fixture()["controllers"]).expect("controllers encode");
    let mut game = GameHandle::new_map_demo("7", 60, 40, &controllers).expect("the demo starts");
    let (mut wizard_of_seat0, mut wizard_of_seat1) = (0, 0);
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
        match seat {
            0 => wizard_of_seat0 = created_wizard(&reply),
            _ => wizard_of_seat1 = created_wizard(&reply),
        }
    }
    submit(
        &mut game,
        0,
        serde_json::json!({"t": "Spawn", "x": 3, "y": 0}),
    );
    submit(
        &mut game,
        0,
        serde_json::json!({"t": "Spawn", "x": 3, "y": 1}),
    );
    let pieces = decode(&game.map_pieces(0));
    let attacker = pieces["units"][0]["id"].as_u64().expect("the attacker id");
    let defender = pieces["units"][1]["id"].as_u64().expect("the defender id");
    // Seats take turns, so the defender's stack is made seat 1's by debug, not spawned by it.
    submit(
        &mut game,
        0,
        serde_json::json!({"t": "Debug", "op": {"op": "SetUnitOwner", "unit": defender, "wizard": wizard_of_seat1}}),
    );
    for (unit, key, value) in [
        (attacker, "combat.melee", "3"),
        (attacker, "combat.figures", "1"),
        (defender, "combat.figures", "1"),
    ] {
        submit(
            &mut game,
            0,
            serde_json::json!({"t": "Debug", "op": {"op": "SetUnitComponent", "unit": unit, "key": key, "value": value}}),
        );
    }
    (game, attacker, defender, wizard_of_seat0)
}

/// The wizard a `CreateWizard` reply made.
fn created_wizard(reply: &serde_json::Value) -> u64 {
    reply["events"]
        .as_array()
        .expect("events")
        .iter()
        .find(|e| e["kind"]["t"] == "WizardCreated")
        .and_then(|e| e["kind"]["wizard"].as_u64())
        .expect("a wizard id")
}

/// The cell a unit stands on in the battle view.
fn at(view: &serde_json::Value, unit: u64) -> (i64, i64) {
    let c = view["combatants"]
        .as_array()
        .expect("combatants")
        .iter()
        .find(|c| c["unit"] == unit)
        .expect("a combatant");
    (
        c["at"]["x"].as_i64().unwrap(),
        c["at"]["y"].as_i64().unwrap(),
    )
}

#[test]
fn an_attack_opens_a_battle_both_seats_see() {
    let (mut game, attacker, _, _) = demo();
    assert!(
        decode(&game.battle_view(0)).is_null(),
        "no battle before the attack"
    );
    let reply = submit(
        &mut game,
        0,
        serde_json::json!({"t": "UnitMove", "units": [attacker], "path": [{"plane": 0, "x": 3, "y": 0}, {"plane": 0, "x": 3, "y": 1}]}),
    );
    let started = reply["events"]
        .as_array()
        .unwrap()
        .iter()
        .any(|e| e["kind"]["t"] == "BattleStarted");
    assert!(started, "{reply}");
    let view = decode(&game.battle_view(0));
    assert_eq!(view["sides"][0]["seat"], 1, "the defender's side is seat 1");
    assert_eq!(view["sides"][1]["seat"], 0, "the attacker's side is seat 0");
    assert_eq!(view["active"], 0, "the defender acts first");
    assert_eq!(view["field"]["width"], 21);
    assert_eq!(view["field"]["height"], 22);
    assert_eq!(view["combatants"].as_array().unwrap().len(), 2);
    assert!(
        decode(&game.battle_view(1)).is_object(),
        "seat 1 is in the battle too"
    );
}

#[test]
fn a_battle_plays_to_an_end_with_results() {
    let (mut game, attacker, defender, attacker_wizard) = demo();
    submit(
        &mut game,
        0,
        serde_json::json!({"t": "UnitMove", "units": [attacker], "path": [{"plane": 0, "x": 3, "y": 0}, {"plane": 0, "x": 3, "y": 1}]}),
    );
    let mut ended = None;
    for _ in 0..200 {
        let view = decode(&game.battle_view(0));
        if view.is_null() {
            break;
        }
        let battle = view["battle"].as_u64().unwrap();
        let active = view["active"].as_u64().unwrap() as usize;
        let seat = view["sides"][active]["seat"].as_u64().unwrap() as u32;
        let side = view["sides"][active]["units"].as_array().unwrap();
        let unit = side[0].as_u64().unwrap();
        let foe = if active == 0 { attacker } else { defender };
        let (ux, uy) = at(&view, unit);
        let (fx, fy) = at(&view, foe);
        let adjacent = (ux - fx).abs() <= 1 && (uy - fy).abs() <= 1;
        let me = view["combatants"]
            .as_array()
            .unwrap()
            .iter()
            .find(|c| c["unit"] == unit)
            .cloned()
            .expect("the active unit is on the field");
        let act = if active == 0 && adjacent && me["struck"] == false {
            serde_json::json!({"k": "Melee", "unit": unit, "target": foe})
        } else if active == 0 && !adjacent && me["moves"].as_u64().unwrap() > 0 {
            let step = (ux + (fx - ux).signum(), uy + (fy - uy).signum());
            serde_json::json!({"k": "Move", "unit": unit, "path": [{"x": ux, "y": uy}, {"x": step.0, "y": step.1}]})
        } else {
            serde_json::json!({"k": "Done", "unit": unit})
        };
        let reply = send(
            &mut game,
            seat,
            serde_json::json!({"t": "BattleAct", "battle": battle, "act": act}),
        );
        if reply["t"] != "Ok" {
            // A refused step (blocked or no points) ends this unit's phase.
            submit(
                &mut game,
                seat,
                serde_json::json!({"t": "BattleAct", "battle": battle, "act": {"k": "Done", "unit": unit}}),
            );
            continue;
        }
        if let Some(e) = reply["events"]
            .as_array()
            .unwrap()
            .iter()
            .find(|e| e["kind"]["t"] == "BattleEnded")
        {
            ended = Some(e["kind"].clone());
        }
    }
    let ended = ended.expect("the battle ended");
    assert_eq!(
        ended["losses"],
        serde_json::json!([1, 0]),
        "the defender fell"
    );
    // T-858: the event carries a casualty list per side (the demo's units have no record to name).
    assert_eq!(ended["casualties"], serde_json::json!([[], []]), "{ended}");
    assert_eq!(
        ended["winner"], attacker_wizard,
        "the attacker's wizard wins"
    );
    assert_eq!(
        ended["experience"],
        serde_json::json!([[attacker, 10]]),
        "xp per kill from the demo ruleset"
    );
    assert!(decode(&game.battle_view(0)).is_null(), "the battle is gone");
}
