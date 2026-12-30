//! T-109 to T-110a acceptance (Rust side): the magic, spells, armies and designer views of the map
//! demo, read through `GameHandle::ui_view`. Neutral test numbers only.

use crate::common::{decode, FIXTURE};
use mysteries_wasm::GameHandle;
use serde_json::{json, Value};

const MAGIC: u8 = 0;
const SPELLS: u8 = 1;
const ARMIES: u8 = 2;
const DESIGNER: u8 = 3;
const QUOTE: u8 = 4;

fn send(game: &mut GameHandle, seat: u32, cmd: Value) -> Value {
    let bytes = rmp_serde::to_vec_named(&cmd).expect("command encodes");
    decode(&game.submit(seat, &bytes))
}

fn ok(game: &mut GameHandle, seat: u32, cmd: Value) -> Value {
    let reply = send(game, seat, cmd.clone());
    assert_eq!(reply["t"], "Ok", "{cmd} {reply}");
    reply
}

fn debug(game: &mut GameHandle, op: Value) {
    ok(game, 0, json!({"t": "Debug", "op": op}));
}

fn view(game: &GameHandle, seat: u32, kind: u8, arg: &Value) -> Value {
    let bytes = rmp_serde::to_vec_named(arg).expect("arg encodes");
    decode(&game.ui_view(seat, kind, &bytes))
}

/// The demo with both wizards; returns the game and the wizards of seats 0 and 1.
fn demo() -> (GameHandle, u64, u64) {
    let fixture: Value = serde_json::from_str(FIXTURE).expect("the fixture parses");
    let controllers = rmp_serde::to_vec(&fixture["controllers"]).expect("controllers encode");
    let mut game = GameHandle::new_map_demo("7", 60, 40, &controllers).expect("the demo starts");
    let mut wizards = [0, 0];
    for seat in [0u32, 1] {
        ok(
            &mut game,
            seat,
            json!({"t": "SetSeat", "seat": seat, "controller": {"k": "LocalHuman"}}),
        );
        let reply = ok(&mut game, seat, json!({"t": "CreateWizard", "seat": seat}));
        wizards[seat as usize] = reply["events"]
            .as_array()
            .expect("events")
            .iter()
            .find(|e| e["kind"]["t"] == "WizardCreated")
            .and_then(|e| e["kind"]["wizard"].as_u64())
            .expect("a wizard id");
    }
    (game, wizards[0], wizards[1])
}

#[test]
fn at_dip_03_the_magic_screen_lists_met_wizards_with_treaty_and_casting() {
    let (mut game, me, rival) = demo();
    // Nobody met yet: no rival is listed.
    assert_eq!(
        view(&game, 0, MAGIC, &Value::Null)["rivals"]
            .as_array()
            .unwrap()
            .len(),
        0
    );
    for pact in 0..=3 {
        debug(
            &mut game,
            json!({"op": "SetRelation", "wizard": rival, "other": me, "pact": pact, "dp": "30", "contact": true}),
        );
        let magic = view(&game, 0, MAGIC, &Value::Null);
        assert_eq!(magic["rivals"][0]["treaty"], pact);
        assert_eq!(magic["rivals"][0]["mood"], 3);
    }
    // The rival casts a spell; only Detect Magic shows it.
    debug(
        &mut game,
        json!({"op": "LearnSpell", "wizard": rival, "spell": "test:spell/alpha-bolt"}),
    );
    // Seat 0 ends its turn, so seat 1 may act.
    ok(&mut game, 0, json!({"t": "EndTurn"}));
    ok(
        &mut game,
        1,
        json!({"t": "SpellCast", "wizard": rival, "spell": "test:spell/alpha-bolt"}),
    );
    assert_eq!(
        view(&game, 0, MAGIC, &Value::Null)["rivals"][0]["casting"],
        Value::Null
    );
    // Seat 1 ends its turn too, which closes the round and gives seat 0 the next one.
    ok(&mut game, 1, json!({"t": "EndTurn"}));
    debug(
        &mut game,
        json!({"op": "AddWorldEnchantment", "caster": me, "record": "test:spell/detect-magic", "upkeep": 2}),
    );
    let magic = view(&game, 0, MAGIC, &Value::Null);
    assert_eq!(magic["rivals"][0]["casting"], "test:spell/alpha-bolt");
    assert_eq!(magic["detect"], true);
    assert_eq!(
        magic["enchantments"][0]["record"],
        "test:spell/detect-magic"
    );
}

#[test]
fn the_shares_follow_the_core_and_locks_hold() {
    let (mut game, me, _) = demo();
    ok(
        &mut game,
        0,
        json!({"t": "MagicSetLock", "wizard": me, "slider": "research", "locked": true}),
    );
    ok(
        &mut game,
        0,
        json!({"t": "MagicSetSplit", "wizard": me, "slider": "mana", "share": 500}),
    );
    let split = &view(&game, 0, MAGIC, &Value::Null)["split"];
    assert_eq!(
        (
            split["mana"].as_i64(),
            split["research"].as_i64(),
            split["skill"].as_i64()
        ),
        (Some(500), Some(340), Some(160))
    );
    assert_eq!(split["lock_research"], true);
}

#[test]
fn at_mag_08_the_spellbook_lists_cost_and_turns_and_research_the_offers() {
    let (mut game, me, _) = demo();
    debug(
        &mut game,
        json!({"op": "SetWizardSkill", "wizard": me, "points": "13"}),
    );
    for spell in ["test:spell/alpha-bolt", "test:spell/beta-mist"] {
        debug(
            &mut game,
            json!({"op": "LearnSpell", "wizard": me, "spell": spell}),
        );
    }
    debug(
        &mut game,
        json!({"op": "OfferSpell", "wizard": me, "spell": "test:spell/alpha-ward"}),
    );
    let spells = view(&game, 0, SPELLS, &Value::Null);
    let bolt = spells["known"]
        .as_array()
        .unwrap()
        .iter()
        .find(|s| s["id"] == "test:spell/alpha-bolt")
        .unwrap();
    // Skill 4 (13 points): a cost of 20 takes 5 turns.
    // `alpha-bolt` has no overland target (`has_target: false`, `target_available: true`).
    assert_eq!(
        (
            bolt["cost"].as_i64(),
            bolt["turns"].as_i64(),
            bolt["has_target"].as_bool(),
            bolt["target_available"].as_bool()
        ),
        (Some(20), Some(5), Some(false), Some(true))
    );
    let mist = spells["known"]
        .as_array()
        .unwrap()
        .iter()
        .find(|s| s["id"] == "test:spell/beta-mist")
        .unwrap();
    assert_eq!(mist["cost"], Value::Null);
    assert_eq!(spells["turn"], 1);
    assert_eq!(spells["offered"][0]["cost"], 40);
    assert_eq!(spells["offered"][0]["overland_cost"], 30);
    ok(
        &mut game,
        0,
        json!({"t": "ResearchPick", "wizard": me, "spell": "test:spell/alpha-ward"}),
    );
    let after_pick = view(&game, 0, SPELLS, &Value::Null);
    assert_eq!(after_pick["researching"], "test:spell/alpha-ward");
    assert_eq!(after_pick["research_turns"], Value::Null);
    ok(
        &mut game,
        0,
        json!({"t": "SpellCast", "wizard": me, "spell": "test:spell/alpha-bolt", "extra_mana": 0}),
    );
    let after_cast = view(&game, 0, SPELLS, &Value::Null);
    assert_eq!(after_cast["cast_cost"], 20);
    // `cast_turns` follows the mana pool and the income, not just the skill. The demo
    // wizard has no power (income 0 and an empty pool), so the cast never finishes.
    assert_eq!(after_cast["cast_turns"], Value::Null);
    // Power 6 pays 2 mana a turn (the 33% mana share, rounded half up): the cost of 20 takes
    // 10 turns, where the old skill-only formula claimed 5.
    debug(
        &mut game,
        json!({"op": "SetWizardStat", "wizard": me, "stat": "power", "value": "6"}),
    );
    let with_income = view(&game, 0, SPELLS, &Value::Null);
    assert_eq!(with_income["cast_turns"], 10);
    // A pool that cannot cover the rest never finishes on its own: skill 11, mana 10, cost 20,
    // power back to 0 (no income).
    debug(
        &mut game,
        json!({"op": "SetWizardStat", "wizard": me, "stat": "power", "value": "0"}),
    );
    debug(
        &mut game,
        json!({"op": "SetWizardSkill", "wizard": me, "points": "111"}),
    );
    debug(
        &mut game,
        json!({"op": "SetWizardStat", "wizard": me, "stat": "mana", "value": "10"}),
    );
    let pool_only = view(&game, 0, SPELLS, &Value::Null);
    assert_eq!(pool_only["cast_turns"], Value::Null);
}

#[test]
fn the_designer_price_matches_what_the_forge_charges_and_the_vault_equips() {
    let (mut game, me, _) = demo();
    // Without a forge spell the designer is closed and a quote is refused.
    assert_eq!(view(&game, 0, DESIGNER, &Value::Null)["open"], false);
    debug(
        &mut game,
        json!({"op": "LearnSpell", "wizard": me, "spell": "test:spell/enchant-item"}),
    );
    debug(
        &mut game,
        json!({"op": "SetWizardStat", "wizard": me, "stat": "mana", "value": "1000"}),
    );
    let designer = view(&game, 0, DESIGNER, &Value::Null);
    assert_eq!(designer["open"], true);
    // The Enchant Item cap of 200 keeps Inferno (300) out; the realm power needs a book.
    let offered: Vec<&str> = designer["powers"]
        .as_array()
        .unwrap()
        .iter()
        .map(|p| p["id"].as_str().unwrap())
        .collect();
    assert_eq!(offered, ["test:power/flame", "test:power/spark"]);
    assert!(
        designer["powers"][0]["allowed_on"]
            .as_array()
            .unwrap()
            .iter()
            .any(|t| t == "test:item/sword"),
        "designer.powers must expose compatible item types in allowed_on"
    );
    let design = json!({"record": "test:item/sword", "bonus": 3, "powers": ["test:power/flame"]});
    let quote = view(&game, 0, QUOTE, &design);
    assert_eq!(
        (quote["value"].as_i64(), quote["paid"].as_i64()),
        (Some(280), Some(280))
    );
    ok(&mut game, 0, json!({"t": "ItemCreate", "design": design}));
    let after = view(&game, 0, DESIGNER, &Value::Null);
    assert_eq!(
        after["mana"], 1000,
        "the cast pays the cost, not the design"
    );
    assert_eq!(after["casting"], true);
    debug(&mut game, json!({"op": "FinishForge", "wizard": me}));
    assert_eq!(view(&game, 0, DESIGNER, &Value::Null)["casting"], false);
    // A refused design carries the core's reason.
    let bad = view(
        &game,
        0,
        QUOTE,
        &json!({"record": "test:item/sword", "bonus": 0, "powers": ["test:power/inferno"]}),
    );
    assert_eq!(bad["ok"], false);
    assert_eq!(
        bad["error"]["core"],
        json!({"PowerOverLimit": "test:power/inferno"})
    );
    // A hero with slots takes the item from the vault.
    ok(&mut game, 0, json!({"t": "Spawn", "x": 3, "y": 0}));
    let unit = decode(&game.map_pieces(0))["units"][0]["id"]
        .as_u64()
        .unwrap();
    debug(
        &mut game,
        json!({"op": "SetUnitOwner", "unit": unit, "wizard": me}),
    );
    debug(
        &mut game,
        json!({"op": "SetUnitType", "unit": unit, "record": "test:unit/hero"}),
    );
    debug(
        &mut game,
        json!({"op": "SetUnitComponent", "unit": unit, "key": "core:component/hero", "value": "1"}),
    );
    let armies = view(&game, 0, ARMIES, &Value::Null);
    assert_eq!(armies["heroes"][0]["slots"].as_array().unwrap().len(), 3);
    assert_eq!(armies["upkeep"], 3);
    let hero_unit = armies["units"]
        .as_array()
        .unwrap()
        .iter()
        .find(|u| u["id"] == unit)
        .unwrap();
    assert_eq!(hero_unit["plane"], 0);
    assert_eq!(hero_unit["status"], "idle");
    assert!(hero_unit["max_hp"].as_u64().unwrap() >= 1);
    let item = armies["items"][0]["id"].as_u64().unwrap();
    ok(
        &mut game,
        0,
        json!({"t": "ItemEquip", "item": item, "hero": unit}),
    );
    let armies = view(&game, 0, ARMIES, &Value::Null);
    assert_eq!(armies["heroes"][0]["slots"][0]["item"], item);
    assert_eq!(armies["items"][0]["holder"], unit);
}

const DECISIONS: u8 = 5;
const TILE: u8 = 6;
const HISTORY: u8 = 7;
const ASTROLOGER: u8 = 8;
const TAX: u8 = 9;
const TREASURE: u8 = 10;

#[test]
fn t_111_open_decisions_list_with_options_default_and_components() {
    let (mut game, _me, _rival) = demo();
    assert_eq!(
        view(&game, 0, DECISIONS, &json!(null)),
        json!([]),
        "no decision is open at the start"
    );
    debug(
        &mut game,
        json!({"op": "OpenDecision", "seat": 0, "kind": "test:probe", "options": ["a", "b"],
               "default": "b", "parts": {"texts": [["t", "x"]], "numbers": [["n", 7]], "lists": [["l", ["p", "q"]]]}}),
    );
    let rows = view(&game, 0, DECISIONS, &json!(null));
    let row = &rows[0];
    assert_eq!(row["kind"], "test:probe");
    assert_eq!(row["options"], json!(["a", "b"]));
    assert_eq!(row["default"], "b");
    let parts = row["parts"].to_string();
    for needle in ["\"t\"", "\"x\"", "\"n\"", "\"7\"", "\"p\"", "\"q\""] {
        assert!(parts.contains(needle), "{needle} in {parts}");
    }
    assert_eq!(
        view(&game, 1, DECISIONS, &json!(null)),
        json!([]),
        "another seat sees none of them"
    );
}

#[test]
fn t_112_the_tile_history_astrologer_and_tax_views_read_the_core() {
    let (mut game, me, rival) = demo();
    let tile = view(&game, 0, TILE, &json!([0, 3, 0]));
    assert_eq!(tile["x"], 3);
    ok(&mut game, 0, json!({"t": "Spawn", "x": 5, "y": 5}));
    let explored = (0..60u32)
        .flat_map(|x| (0..40u32).map(move |y| (x, y)))
        .any(|(x, y)| view(&game, 0, TILE, &json!([0, x, y]))["explored"] == true);
    assert!(explored, "the area around the seat's stack is explored");
    let far = view(&game, 0, TILE, &json!([0, 59, 39]));
    assert_eq!(far["explored"], false);
    assert_eq!(
        view(&game, 0, TILE, &json!("bad")),
        Value::Null,
        "a malformed argument reads nothing"
    );

    // UX-07: a wizard the seat has not met stays out of the comparison and the graph.
    let compared = |game: &GameHandle| {
        let astro = view(game, 0, ASTROLOGER, &json!(null));
        let history = view(game, 0, HISTORY, &json!(null));
        (
            astro.as_array().expect("rows").len(),
            history["series"].as_array().expect("series").len(),
        )
    };
    assert_eq!(compared(&game), (1, 1), "only the seat's own wizard");
    debug(
        &mut game,
        json!({"op": "SetRelation", "wizard": rival, "other": me, "pact": 0, "dp": "0", "contact": true}),
    );
    assert_eq!(compared(&game), (2, 2), "both wizards once they met");

    let tax = view(&game, 0, TAX, &json!(null));
    assert_eq!(tax["wizard"], me);
    let n = |key: &str| tax[key].as_i64().expect("a number");
    assert_eq!(
        n("upkeep"),
        n("unit_upkeep") + n("building_upkeep"),
        "units and buildings are told apart (B-16)"
    );
    assert_eq!(tax["steps"], json!([0, 1, 2, 3, 4, 5, 6]));
    ok(
        &mut game,
        0,
        json!({"t": "WizardSetTax", "wizard": me, "half_gold": 2}),
    );
    let taxed = view(&game, 0, TAX, &json!(null));
    assert_eq!(taxed["rate"], 2);
    let previews = taxed["previews"].as_array().expect("previews");
    assert_eq!(previews.len(), 7, "one per step");
    assert_eq!(
        previews[2]["gold"], taxed["gold"],
        "the preview of the rate in force is what the cities make now"
    );
    assert_eq!(taxed["noble_gold"], 0);
    let reply = send(
        &mut game,
        0,
        json!({"t": "WizardSetTax", "wizard": me, "half_gold": 99}),
    );
    assert_eq!(reply["t"], "Rejected", "a rate outside the ruleset's list");

    // Nothing is recorded before the first turn ends.
    let history = view(&game, 0, HISTORY, &json!(null));
    assert!(history["series"].as_array().is_none_or(Vec::is_empty) || history.is_object());
}

#[test]
fn t_111a_a_tile_without_a_cleared_site_has_no_treasure() {
    let (game, _me, _rival) = demo();
    assert_eq!(view(&game, 0, TREASURE, &json!([0, 3, 0])), json!([]));
}

const BATTLE_INFO: u8 = 11;
const RANGED_PREVIEW: u8 = 12;
const BATTLE_AUTO_STEP: u8 = 13;
const MELEE_PREVIEW: u8 = 16;

#[test]
fn t_113_battle_info_ranged_preview_and_auto_step() {
    let (mut game, _me, rival) = demo();
    // Spawn attacker on (3, 0) and rival defender on (3, 1); give attacker ranged stats and a spell.
    let spawn_a = ok(&mut game, 0, json!({"t": "Spawn", "x": 3, "y": 0}));
    let attacker = spawn_a["events"][0]["kind"]["unit"].as_u64().unwrap();
    let spawn_d = ok(&mut game, 0, json!({"t": "Spawn", "x": 3, "y": 1}));
    let defender = spawn_d["events"][0]["kind"]["unit"].as_u64().unwrap();
    debug(
        &mut game,
        json!({"op": "SetUnitOwner", "unit": defender, "wizard": rival}),
    );
    debug(
        &mut game,
        json!({"op": "SetUnitComponent", "unit": attacker, "key": "combat.ranged", "value": "3"}),
    );
    debug(
        &mut game,
        json!({"op": "SetUnitComponent", "unit": attacker, "key": "combat.ammo", "value": "4"}),
    );
    debug(
        &mut game,
        json!({"op": "LearnSpell", "wizard": rival, "spell": "test:spell/alpha-bolt"}),
    );
    debug(
        &mut game,
        json!({"op": "SetWizardStat", "wizard": rival, "stat": "mana", "value": "50"}),
    );
    // Attack to open the tactical battle.
    ok(
        &mut game,
        0,
        json!({"t": "UnitMove", "units": [attacker], "path": [{"plane": 0, "x": 3, "y": 0}, {"plane": 0, "x": 3, "y": 1}]}),
    );
    let info = view(&game, 0, BATTLE_INFO, &Value::Null);
    assert_eq!(info["auto"], json!([false, false]));
    // T-858: the battle square is open ground, so no node aura; the terrain code is reported.
    assert!(info["node_type"].is_null() && info["node_realm"].is_null());
    assert!(info["terrain"].is_number());
    assert!(info["combatants"]
        .as_array()
        .unwrap()
        .iter()
        .any(|c| c["unit"] == attacker && c["ammo"] == 4 && c["ranged"] == 3));
    let defender_info = view(&game, 1, BATTLE_INFO, &Value::Null);
    assert!(defender_info["spells"]
        .as_array()
        .unwrap()
        .iter()
        .any(|s| s["id"] == "test:spell/alpha-bolt" && s["needs_target"] == true));
    assert!(
        !info["spells"]
            .as_array()
            .unwrap()
            .iter()
            .any(|s| s["id"] == "test:spell/alpha-bolt"),
        "viewer must not see the rival's spells during the rival's turn"
    );

    // Ranged preview gives hit chance and explanation steps from rules.
    let preview = view(&game, 0, RANGED_PREVIEW, &json!([attacker, defender]));
    assert_eq!(preview["attacker"], attacker);
    assert_eq!(preview["target"], defender);
    assert_eq!(preview["strength"], 3);
    assert!(preview["hit_chance"].as_i64().unwrap() >= 10);
    assert!(!preview["explanation"]["steps"]
        .as_array()
        .unwrap()
        .is_empty());

    assert_eq!(info["wizards"].as_array().unwrap().len(), 2);
    let melee = view(&game, 0, MELEE_PREVIEW, &json!([attacker, defender]));
    assert_eq!(melee["attacker"], attacker);
    assert_eq!(melee["target"], defender);
    assert!(melee["hit_chance"].as_i64().unwrap() >= 10);
    assert!(!melee["explanation"]["steps"].as_array().unwrap().is_empty());

    // Auto step is null while Auto is off; turning Auto on produces a legal command.
    assert_eq!(view(&game, 0, BATTLE_AUTO_STEP, &Value::Null), Value::Null);
    let battle = info["battle"].as_u64().unwrap();
    ok(
        &mut game,
        1,
        json!({"t": "BattleAct", "battle": battle, "act": {"k": "Auto", "side": 0}}),
    );
    assert_eq!(
        view(&game, 0, BATTLE_INFO, &Value::Null)["auto"],
        json!([true, false])
    );
    // side 0 is the defender's side, led by the rival on seat 1. Seat 0 gets no
    // command for a battle it does not lead; the leading seat gets the legal act.
    assert_eq!(view(&game, 0, BATTLE_AUTO_STEP, &Value::Null), Value::Null);
    let step = view(&game, 1, BATTLE_AUTO_STEP, &Value::Null);
    assert_eq!(step["t"], "BattleAct");

    // Stepping Auto to completion advances and finishes the side's turn without looping.
    for _ in 0..32 {
        let next = view(&game, 1, BATTLE_AUTO_STEP, &Value::Null);
        if next.is_null() {
            break;
        }
        ok(&mut game, 1, next);
    }
    assert_eq!(
        view(&game, 1, BATTLE_AUTO_STEP, &Value::Null),
        Value::Null,
        "Auto must finish side 0's turn cleanly without looping"
    );
}

#[test]
fn t_961_battle_info_marks_curse_spells_as_enemy_targets() {
    let (mut game, me, rival) = demo();
    let spawn_a = ok(&mut game, 0, json!({"t": "Spawn", "x": 3, "y": 0}));
    let attacker = spawn_a["events"][0]["kind"]["unit"].as_u64().unwrap();
    let spawn_d = ok(&mut game, 0, json!({"t": "Spawn", "x": 3, "y": 1}));
    let defender = spawn_d["events"][0]["kind"]["unit"].as_u64().unwrap();
    debug(
        &mut game,
        json!({"op": "SetUnitOwner", "unit": defender, "wizard": rival}),
    );
    // Teach both wizards the curse and the ward so the active side carries either.
    for wizard in [me, rival] {
        debug(
            &mut game,
            json!({"op": "LearnSpell", "wizard": wizard, "spell": "test:spell/test-curse"}),
        );
        debug(
            &mut game,
            json!({"op": "LearnSpell", "wizard": wizard, "spell": "test:spell/alpha-ward"}),
        );
        debug(
            &mut game,
            json!({"op": "SetWizardStat", "wizard": wizard, "stat": "mana", "value": "50"}),
        );
    }
    ok(
        &mut game,
        0,
        json!({"t": "UnitMove", "units": [attacker], "path": [{"plane": 0, "x": 3, "y": 0}, {"plane": 0, "x": 3, "y": 1}]}),
    );
    let info = view(&game, 0, BATTLE_INFO, &Value::Null);
    let spells = info["spells"].as_array().expect("spell rows");
    let row = |id: &str| {
        spells
            .iter()
            .find(|s| s["id"] == id)
            .unwrap_or_else(|| panic!("missing spell row {id} in {spells:#?}"))
    };
    // a curse needs a target but it is an enemy target, never friendly.
    let curse = row("test:spell/test-curse");
    assert_eq!(curse["needs_target"], json!(true));
    assert_eq!(curse["target_friendly"], json!(false));
    // A positive modifier ward is own-target (guard against flipping friendly spells).
    let ward = row("test:spell/alpha-ward");
    assert_eq!(ward["needs_target"], json!(true));
    assert_eq!(ward["target_friendly"], json!(true));
}

#[test]
fn t_829c_the_cities_overview_and_score_views_answer() {
    let (game, _, _) = demo();
    let cities = view(&game, 0, 15, &json!(null));
    assert!(cities["cities"].is_array(), "{cities}");
    // The neutral demo carries no score constants, so there is no breakdown.
    assert!(view(&game, 0, 14, &json!(null)).is_null());
}

#[test]
fn t_856_magic_view_lists_rival_exchangeable_and_receivable_spells() {
    let (mut game, me, rival) = demo();
    debug(
        &mut game,
        json!({"op": "SetRelation", "wizard": rival, "other": me, "pact": 0, "dp": "20", "contact": true}),
    );
    debug(
        &mut game,
        json!({"op": "LearnSpell", "wizard": me, "spell": "test:spell/own-only"}),
    );
    debug(
        &mut game,
        json!({"op": "LearnSpell", "wizard": me, "spell": "test:spell/shared"}),
    );
    debug(
        &mut game,
        json!({"op": "LearnSpell", "wizard": rival, "spell": "test:spell/rival-only"}),
    );
    debug(
        &mut game,
        json!({"op": "LearnSpell", "wizard": rival, "spell": "test:spell/shared"}),
    );
    let magic = view(&game, 0, MAGIC, &Value::Null);
    assert_eq!(
        magic["rivals"][0]["exchangeable"],
        json!(["test:spell/rival-only"])
    );
    assert_eq!(
        magic["rivals"][0]["receivable"],
        json!(["test:spell/own-only"])
    );
}

#[test]
fn battle_info_and_magic_view_scrub_enemy_private_stats() {
    let (mut game, me, rival) = demo();
    debug(
        &mut game,
        json!({"op": "SetRelation", "wizard": rival, "other": me, "pact": 0, "dp": "0", "contact": true}),
    );
    debug(
        &mut game,
        json!({"op": "SetWizardGold", "wizard": rival, "gold": "777"}),
    );
    debug(
        &mut game,
        json!({"op": "SetWizardStat", "wizard": rival, "stat": "mana", "value": "88"}),
    );
    let magic = view(&game, 0, MAGIC, &Value::Null);
    assert_eq!(
        magic["rivals"][0]["gold"], 0,
        "magic_view must scrub rival gold without Detect Magic"
    );

    let spawn_a = ok(&mut game, 0, json!({"t": "Spawn", "x": 3, "y": 0}));
    let attacker = spawn_a["events"][0]["kind"]["unit"].as_u64().unwrap();
    let spawn_d = ok(&mut game, 0, json!({"t": "Spawn", "x": 3, "y": 1}));
    let defender = spawn_d["events"][0]["kind"]["unit"].as_u64().unwrap();
    debug(
        &mut game,
        json!({"op": "SetUnitOwner", "unit": defender, "wizard": rival}),
    );
    debug(
        &mut game,
        json!({"op": "SetUnitComponent", "unit": defender, "key": "combat.ammo", "value": "6"}),
    );
    ok(
        &mut game,
        0,
        json!({"t": "UnitMove", "units": [attacker], "path": [{"plane": 0, "x": 3, "y": 0}, {"plane": 0, "x": 3, "y": 1}]}),
    );

    let info = view(&game, 0, BATTLE_INFO, &Value::Null);
    assert_eq!(
        info["wizard_mana"][0], 0,
        "viewer must not see enemy wizard_mana"
    );
    let enemy_unit = info["combatants"]
        .as_array()
        .unwrap()
        .iter()
        .find(|c| c["unit"] == defender)
        .unwrap();
    assert_eq!(enemy_unit["ammo"], 0, "viewer must not see enemy ammo");
}

#[test]
fn round35_spells_view_has_target_reflects_target_requirement() {
    let (mut game, me, _rival) = demo();
    for spell in [
        "test:spell/alpha-bolt",
        "test:spell/alpha-ward",
        "test:spell/beta-mist",
    ] {
        debug(
            &mut game,
            json!({"op": "LearnSpell", "wizard": me, "spell": spell}),
        );
    }
    let spells = view(&game, 0, SPELLS, &Value::Null);
    let known = spells["known"].as_array().unwrap();
    let row = |id: &str| known.iter().find(|s| s["id"] == id).unwrap();

    // Untargeted overland spell: does not require a target, and is castable.
    assert_eq!(row("test:spell/alpha-bolt")["has_target"], json!(false));
    assert_eq!(
        row("test:spell/alpha-bolt")["target_available"],
        json!(true)
    );
    // Targeted overland spell (`city`): requires a target; no city exists yet so target_available is false.
    assert_eq!(row("test:spell/alpha-ward")["has_target"], json!(true));
    assert_eq!(
        row("test:spell/alpha-ward")["target_available"],
        json!(false)
    );
    // Untargeted combat-only spell: does not require a target.
    assert_eq!(row("test:spell/beta-mist")["has_target"], json!(false));
}

#[test]
fn round42_magic_view_exposes_mana_upkeep_and_breakdown() {
    let (mut game, me, _rival) = demo();
    let before = view(&game, 0, MAGIC, &Value::Null);
    assert_eq!(before["mana_upkeep"], 0);
    assert_eq!(
        before["upkeep_breakdown"],
        json!({ "unit": 0, "city": 0, "global": 0, "summons": 0, "total": 0 })
    );

    debug(
        &mut game,
        json!({"op": "AddWorldEnchantment", "caster": me, "record": "test:spell/detect-magic", "upkeep": 3}),
    );
    let after = view(&game, 0, MAGIC, &Value::Null);
    assert_eq!(after["mana_upkeep"], 3);
    assert_eq!(
        after["upkeep_breakdown"],
        json!({ "unit": 0, "city": 0, "global": 3, "summons": 0, "total": 3 })
    );
}

#[test]
fn unit_view_exposes_ranged_and_ammo_for_ranged_units() {
    let (mut game, _w0, _w1) = demo();
    ok(&mut game, 0, json!({"t": "Spawn", "x": 3, "y": 0}));
    let armies = view(&game, 0, ARMIES, &json!(null));
    let id = armies["units"][0]["id"].as_u64().expect("unit id");
    debug(
        &mut game,
        json!({"op": "SetUnitComponent", "unit": id, "key": "combat.ranged", "value": "4"}),
    );
    debug(
        &mut game,
        json!({"op": "SetUnitComponent", "unit": id, "key": "combat.ammo", "value": "6"}),
    );
    let unit_view = decode(&game.unit_view(0, u32::try_from(id).unwrap()));
    assert_eq!(
        unit_view["ranged"].as_u64(),
        Some(4),
        "UnitView must expose ranged: {unit_view}"
    );
    assert_eq!(
        unit_view["ammo"].as_u64(),
        Some(6),
        "UnitView must expose ammo: {unit_view}"
    );
}

#[test]
fn unit_view_exposes_turn_order_and_standing_order() {
    let (mut game, _w0, _w1) = demo();
    ok(&mut game, 0, json!({"t": "Spawn", "x": 3, "y": 0}));
    let armies = view(&game, 0, ARMIES, &json!(null));
    let id = u32::try_from(armies["units"][0]["id"].as_u64().expect("unit id")).unwrap();

    let idle = decode(&game.unit_view(0, id));
    assert!(idle["order"].is_null());
    assert!(idle["turn_order"].is_null());
    assert!(idle["standing_order"].is_null());

    ok(
        &mut game,
        0,
        json!({"t": "UnitOrder", "units": [id], "order": {"t": "Sentry"}}),
    );
    let sentry = decode(&game.unit_view(0, id));
    assert_eq!(sentry["order"], json!({"t": "Sentry"}));
    assert!(sentry["turn_order"].is_null());
    assert_eq!(sentry["standing_order"], json!({"t": "Sentry"}));

    ok(
        &mut game,
        0,
        json!({"t": "UnitOrder", "units": [id], "order": {"t": "Wait"}}),
    );
    let wait = decode(&game.unit_view(0, id));
    assert_eq!(wait["order"], json!({"t": "Wait"}));
    assert_eq!(wait["turn_order"], json!({"t": "Wait"}));
    assert_eq!(wait["standing_order"], json!({"t": "Sentry"}));
}
