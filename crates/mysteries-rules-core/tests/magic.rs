//! T-071, T-071a: the power phase (ECO-07 to ECO-11; AT-ECO-07, 08, 09, 10, 11). The phase runs as a
//! `SysPhase` command, as the host runs it.

use std::collections::BTreeMap;

use mysteries_core::magic::MagicSplit;
use mysteries_core::options::OptionValue;
use mysteries_core::state::{
    City, Components, GameState, SeatController, Unit, Wizard, WizardWriter, OWNER,
};
use mysteries_core::tx::transact;
use mysteries_core::{Command, CommandEnvelope, Reject};
use mysteries_map::{LayerKey, TileRef};
use mysteries_rules_core::catchment::Landscape;
use mysteries_rules_core::magic::{
    city_power_ctx, research_total, wizard_power, wizard_power_explain, GRAND_MAGUS_WIZARD_TRAIT,
    CITY_POWER, DARK_PACT_WIZARD_TRAIT, MANA_WELL_WIZARD_TRAIT, POWER,
    SACRED_BOON_WIZARD_TRAIT,
};
use mysteries_rules_core::phase::{BuildingBonus, CityContent};
use mysteries_rules_core::setup::{BUILDINGS, FORTRESS, POPULATION, UNIT_TYPE};
use mysteries_rules_core::world_mapgen::{PLANE_KEY, RACE_KEY};
use mysteries_rules_core::{UnitUpkeep, UpkeepContent};
use mysteries_std::ids::{SeatId, WizardId};
use mysteries_std::value::Value;

/// The test content's numbers the city phases need (as in `phase_rules.rs`).
fn city_content(buildings: Vec<BuildingBonus>) -> CityContent {
    let land = Landscape {
        food_tenths: [(0u8, 15i64)].into_iter().collect(),
        ..Default::default()
    };
    city_content_with(buildings, land)
}

/// The city content of the power tests, with the given landscape (T-146a mineral terms).
fn city_content_with(buildings: Vec<BuildingBonus>, land: Landscape) -> CityContent {
    let values: BTreeMap<String, i64> = [
        ("farmerFood", 2),
        ("citizenFood", 1),
        ("unitFood", 1),
        ("maxCitySize", 25),
        ("growthScale", 10),
        ("growthRoomDivisor", 2),
        ("workerProduction", 2),
        ("farmerProductionTenths", 5),
        ("defaultTaxHalfGold", 2),
        ("tradeGoodsGoldPct", 50),
        ("growthThreshold", 100),
        ("starvationScale", 5),
        ("catchmentRadius", 2),
        ("catchmentCornersCut", 1),
        ("catchmentExcludedFlags", 4),
        ("taxUnrest0", 0),
        ("taxUnrest1", 10),
        ("taxUnrest2", 20),
        ("taxUnrest3", 30),
        ("taxUnrest4", 45),
        ("taxUnrest5", 60),
        ("taxUnrest6", 75),
        ("rebelRounding", 0),
        ("outpostCityHouses", 10),
        ("outpostGrowthDie", 3),
        ("outpostShrinkChance", 5),
        ("outpostStreamOfLife", 10),
        ("outpostGaiasBlessing", 20),
        ("outpostChaosRift", 10),
        ("outpostFamine", 10),
        ("outpostPestilence", 10),
        ("outpostEvilPresence", 5),
        ("outpostShrinkDie", 2),
        ("unitTableLimit", 1000),
        ("unitRefuseHuman", 980),
        ("unitRefuseAi", 950),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v))
    .collect();
    CityContent::new(&values, buildings, land).unwrap()
}

fn building(id: &str, power: i64, research: i64, index: u32) -> BuildingBonus {
    BuildingBonus {
        id: id.into(),
        content: mysteries_rules_core::city::content_source(index),
        production_pct: 0,
        gold_pct: 0,
        growth: 0,
        food: 0,
        max_size: 0,
        housing: false,
        rebel_relief: 0,
        trade_goods: false,
        special_pct: 0,
        power,
        research,
        weapon_grade: 0,
        farmer_food: 0,
        terrain_food_tenths: Default::default(),
    }
}

/// Seat 0 with wizard 1, the base ruleset and the city phases (with the given buildings) installed.
fn game_with(buildings: Vec<BuildingBonus>) -> GameState {
    let mut s = GameState::new(7, 60, 40);
    mysteries_rules_core::install(&mut s);
    mysteries_rules_core::install_city_phases(&mut s, city_content(buildings));
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    s
}

fn game() -> GameState {
    game_with(vec![
        building("test:building/shrine", 1, 0, 1),
        building("test:building/library", 0, 2, 2),
    ])
}

/// A city owned by wizard 1 on `plane`, with the buildings given and the fortress flag.
fn own_city(s: &mut GameState, buildings: &[&str], fortress: bool, plane: i64) {
    transact(s, |tx| {
        let mut c: Components = Components::new();
        c.insert(OWNER.into(), Value::Int(1));
        c.insert(FORTRESS.into(), Value::Bool(fortress));
        c.insert(PLANE_KEY.into(), Value::Int(plane));
        c.insert(
            BUILDINGS.into(),
            Value::List(buildings.iter().map(|b| Value::Text((*b).into())).collect()),
        );
        tx.create_city(City { x: 1, y: 1, c });
        Ok(())
    })
    .unwrap();
}

/// Turns wizard_trait options on for wizard 1.
fn set_options(s: &mut GameState, keys: &[&str]) {
    let mut options = wizard(s).options;
    for key in keys {
        options.insert((*key).into(), OptionValue::Bool(true));
    }
    transact(s, |tx| {
        WizardWriter::new(tx, WizardId(1)).set_options(options.clone());
        Ok(())
    })
    .unwrap();
}

fn set_power_and_split(s: &mut GameState, power: i64, split: MagicSplit) {
    transact(s, |tx| {
        let mut w = WizardWriter::new(tx, WizardId(1));
        w.set_power(power);
        w.set_split(split);
        Ok(())
    })
    .unwrap();
}

fn run_power(s: &mut GameState) {
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::SysPhase {
            phase: POWER.into(),
            rule: POWER.into(),
        },
    };
    s.apply_envelope(&env).unwrap();
}

fn wizard(s: &GameState) -> Wizard {
    s.wizards.get(&WizardId(1)).cloned().expect("wizard 1")
}

#[test]
fn all_power_to_mana_fills_the_reserve_and_empties_the_stock() {
    // AT-ECO-09 without upkeep: 50 power all to mana gives a reserve of 50.
    let mut s = game();
    let all_mana = MagicSplit {
        mana: 1000,
        research: 0,
        skill: 0,
        ..MagicSplit::default()
    };
    set_power_and_split(&mut s, 50, all_mana);
    run_power(&mut s);
    let w = wizard(&s);
    assert_eq!((w.mana, w.research, w.skill_points), (50, 0, 0));
    assert_eq!(w.power, 0);
}

#[test]
fn the_default_split_sends_the_rest_to_skill_points() {
    let mut s = game();
    set_power_and_split(&mut s, 100, MagicSplit::default());
    run_power(&mut s);
    let w = wizard(&s);
    assert_eq!((w.mana, w.research, w.skill_points), (33, 34, 33));
}

#[test]
fn skill_points_accumulate_across_turns_into_the_skill_thresholds() {
    // AT-ECO-10 through the phase: 110 points is skill 10; one more point is skill 11.
    let mut s = game();
    let skill_only = MagicSplit {
        mana: 0,
        research: 0,
        skill: 1000,
        ..MagicSplit::default()
    };
    set_power_and_split(&mut s, 110, skill_only);
    run_power(&mut s);
    assert_eq!(mysteries_core::magic::skill_of(wizard(&s).skill_points), 10);
    set_power_and_split(&mut s, 1, skill_only);
    run_power(&mut s);
    assert_eq!(mysteries_core::magic::skill_of(wizard(&s).skill_points), 11);
}

#[test]
fn research_points_add_building_and_hero_bonuses() {
    // AT-ECO-11: the phase's research share plus a Library (+2) and a Sage at level 2 (+6).
    assert_eq!(research_total(34, 2, 6), Some(42));
    let mut s = game();
    let split = MagicSplit {
        mana: 0,
        research: 1000,
        skill: 0,
        ..MagicSplit::default()
    };
    set_power_and_split(&mut s, 10, split);
    run_power(&mut s);
    assert_eq!(wizard(&s).research, 10);
}

#[test]
fn a_wizard_without_power_only_keeps_its_reserve() {
    let mut s = game();
    run_power(&mut s);
    let w = wizard(&s);
    assert_eq!((w.mana, w.research, w.skill_points), (0, 0, 0));
}

fn set_books(s: &mut GameState, books: i64) {
    transact(s, |tx| {
        WizardWriter::new(tx, WizardId(1)).set_books(books);
        Ok(())
    })
    .unwrap();
}

fn all_mana() -> MagicSplit {
    MagicSplit {
        mana: 1000,
        research: 0,
        skill: 0,
        ..MagicSplit::default()
    }
}

#[test]
fn five_books_and_a_shrine_give_six_power_plus_the_stock() {
    // AT-ECO-07: 5 books from the fortress and a Shrine (+1), with 3 power already in the stock
    // from melded nodes: 5 + 1 + 3 = 9, all to mana.
    let mut s = game();
    own_city(&mut s, &["test:building/shrine"], true, 0);
    set_books(&mut s, 5);
    set_power_and_split(&mut s, 3, all_mana());
    run_power(&mut s);
    assert_eq!(wizard(&s).mana, 9);
}

#[test]
fn a_fortress_on_lunarius_adds_five_power() {
    // ECO-07: the fortress on plane 1 (Lunarius) gives +5 on top of the books.
    let mut s = game();
    own_city(&mut s, &[], true, 1);
    set_books(&mut s, 5);
    set_power_and_split(&mut s, 0, all_mana());
    run_power(&mut s);
    assert_eq!(wizard(&s).mana, 10);
}

#[test]
fn power_without_a_fortress_gives_no_book_power() {
    let mut s = game();
    own_city(&mut s, &[], false, 0);
    set_books(&mut s, 5);
    set_power_and_split(&mut s, 0, all_mana());
    run_power(&mut s);
    assert_eq!(wizard(&s).mana, 0);
}

#[test]
fn a_library_adds_research_without_any_power() {
    // AT-ECO-11 through the phase: a Library (+2) adds to research with an empty stock.
    let mut s = game();
    own_city(&mut s, &["test:building/library"], false, 0);
    set_power_and_split(&mut s, 0, MagicSplit::default());
    run_power(&mut s);
    assert_eq!(wizard(&s).research, 2);
}

#[test]
fn ley_weaver_adds_a_quarter_to_the_mana_share_only() {
    let mut s = game();
    set_options(&mut s, &[MANA_WELL_WIZARD_TRAIT]);
    set_power_and_split(&mut s, 100, all_mana());
    run_power(&mut s);
    assert_eq!(wizard(&s).mana, 125);
}

#[test]
fn grand_magus_multiplies_the_skill_points_by_one_and_a_half() {
    let mut s = game();
    set_options(&mut s, &[GRAND_MAGUS_WIZARD_TRAIT]);
    let skill_only = MagicSplit {
        mana: 0,
        research: 0,
        skill: 1000,
        ..MagicSplit::default()
    };
    set_power_and_split(&mut s, 100, skill_only);
    run_power(&mut s);
    assert_eq!(wizard(&s).skill_points, 150);
}

#[test]
fn grand_magus_leaves_the_mana_share_alone() {
    let mut s = game();
    set_options(&mut s, &[GRAND_MAGUS_WIZARD_TRAIT]);
    set_power_and_split(&mut s, 100, all_mana());
    run_power(&mut s);
    assert_eq!((wizard(&s).mana, wizard(&s).skill_points), (100, 0));
}

#[test]
fn mana_upkeep_comes_out_of_the_reserve_after_the_power() {
    // AT-ECO-09 with upkeep: 50 power all to mana, a unit with 10 mana upkeep, so 40 is left.
    let mut s = game();
    transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(UNIT_TYPE.into(), Value::Text("test:unit/sprite".into()));
        tx.create_unit(Unit {
            x: 1,
            y: 1,
            c,
            owner: Some(WizardId(1)),
            moves_left: 0,
        });
        Ok(())
    })
    .unwrap();
    let values: BTreeMap<String, i64> = [("upkeepGoldDivisor", 50), ("goldCap", 30000)]
        .into_iter()
        .map(|(k, v)| (k.to_string(), v))
        .collect();
    let upkeep = UpkeepContent::new(
        &values,
        vec![UnitUpkeep {
            id: "test:unit/sprite".into(),
            content: mysteries_rules_core::city::content_source(0),
            cost: 0,
            gold: Some(0),
            mana: 10,
            normal: true,
            hero: false,
            type_index: None,
        }],
        Vec::new(),
    )
    .unwrap();
    mysteries_rules_core::install_upkeep_phases(&mut s, upkeep);
    set_power_and_split(&mut s, 50, all_mana());
    run_power(&mut s);
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::SysPhase {
            phase: mysteries_rules_core::upkeep::UPKEEP.into(),
            rule: mysteries_rules_core::upkeep::UPKEEP.into(),
        },
    };
    s.apply_envelope(&env).unwrap();
    assert_eq!(wizard(&s).mana, 40);
}

#[test]
fn starting_skill_is_two_per_book_plus_the_wizard_trait_bonus() {
    // SET-16 and ECO-10: 5 books give skill 10 (91 points); Grand Magus's +10 gives skill 20.
    use mysteries_core::magic::{points_for_skill, skill_of, starting_skill};
    assert_eq!(starting_skill(5, 0), 10);
    assert_eq!(points_for_skill(starting_skill(5, 0)), 91);
    assert_eq!(skill_of(points_for_skill(starting_skill(5, 10))), 20);
}

// T-146: the wizard_trait and townsfolk terms of the power stat, each with its explain entry.

const DIVINE_LABEL: &str = "core:power.sacred-boon";
const TOWNSFOLK_LABEL: &str = "core:power.townsfolk";

/// The core building records the religious and guild power terms read.
fn core_buildings() -> Vec<BuildingBonus> {
    vec![
        building("core:building/shrine", 1, 0, 1),
        building("core:building/temple", 2, 0, 2),
        building("core:building/alchemists-guild", 3, 0, 3),
        building("core:building/library", 0, 2, 4),
    ]
}

fn core_game() -> GameState {
    game_with(core_buildings())
}

/// A city owned by wizard 1 with the given race and population and the core buildings.
fn own_race_city(s: &mut GameState, race: &str, population: i64, buildings: &[&str]) {
    transact(s, |tx| {
        let mut c: Components = Components::new();
        c.insert(OWNER.into(), Value::Int(1));
        c.insert(PLANE_KEY.into(), Value::Int(0));
        c.insert(RACE_KEY.into(), Value::Text(race.into()));
        c.insert(POPULATION.into(), Value::Int(population));
        c.insert(
            BUILDINGS.into(),
            Value::List(buildings.iter().map(|b| Value::Text((*b).into())).collect()),
        );
        tx.create_city(City { x: 1, y: 1, c });
        Ok(())
    })
    .unwrap();
}

/// The wizard's power this turn, read from the stat through the phase's content.
fn power_of(s: &GameState) -> i64 {
    let buildings = core_buildings();
    wizard_power(s, WizardId(1), &wizard(s), &city_content(buildings))
}

/// Whether the explain trace of the wizard's power names `label`, and the operand it gives it.
fn explain_operand(s: &GameState, label: &str) -> Option<i64> {
    let content = city_content(core_buildings());
    let explanation = wizard_power_explain(s, WizardId(1), &wizard(s), &content);
    explanation
        .steps
        .iter()
        .find(|step| step.label.0 == label)
        .map(|step| step.operand / 1000)
}

#[test]
fn sacred_channel_adds_half_the_religious_power_on_and_nothing_off() {
    // Shrine 1 + Temple 2 are religious: with Sacred Boon they give 3 / 2 = 1 more. Alchemists'
    // Guild (3) is not religious and gets nothing.
    let mut s = core_game();
    own_city(
        &mut s,
        &[
            "core:building/shrine",
            "core:building/temple",
            "core:building/alchemists-guild",
        ],
        false,
        0,
    );
    assert_eq!(power_of(&s), 6);
    assert_eq!(explain_operand(&s, DIVINE_LABEL), None);
    set_options(&mut s, &[SACRED_BOON_WIZARD_TRAIT]);
    assert_eq!(power_of(&s), 7);
    assert_eq!(explain_operand(&s, DIVINE_LABEL), Some(1));
}

#[test]
fn infernal_channel_gives_the_same_share_as_sacred_channel() {
    let mut s = core_game();
    own_city(
        &mut s,
        &["core:building/shrine", "core:building/temple"],
        false,
        0,
    );
    set_options(&mut s, &[DARK_PACT_WIZARD_TRAIT]);
    assert_eq!(power_of(&s), 4);
    assert_eq!(explain_operand(&s, DIVINE_LABEL), Some(1));
}

#[test]
fn sacred_channel_runs_through_the_phase_into_the_mana_share() {
    let mut s = core_game();
    own_city(&mut s, &["core:building/temple"], false, 0);
    set_options(&mut s, &[SACRED_BOON_WIZARD_TRAIT]);
    set_power_and_split(&mut s, 0, all_mana());
    run_power(&mut s);
    // Temple 2 with the share: 2 + 1 = 3 mana.
    assert_eq!(wizard(&s).mana, 3);
}

#[test]
fn townsfolk_of_dark_elves_give_their_population_and_high_elves_half() {
    let mut s = core_game();
    own_race_city(&mut s, "core:race/dark-elves", 5, &[]);
    assert_eq!(power_of(&s), 5);
    assert_eq!(explain_operand(&s, TOWNSFOLK_LABEL), Some(5));

    let mut high = core_game();
    own_race_city(&mut high, "core:race/high-elves", 5, &[]);
    assert_eq!(power_of(&high), 2);
    assert_eq!(explain_operand(&high, TOWNSFOLK_LABEL), Some(2));
}

#[test]
fn a_race_without_townsfolk_power_adds_nothing_and_has_no_explain_entry() {
    let mut s = core_game();
    own_race_city(&mut s, "core:race/human", 5, &[]);
    assert_eq!(power_of(&s), 0);
    assert_eq!(explain_operand(&s, TOWNSFOLK_LABEL), None);
}

// T-146a: the mineral term of the power stat, on and off, with its explain entry.

const MINERALS_LABEL: &str = "core:power.minerals";
const MITHRIL_CODE: u8 = 1;

/// The landscape with one mineral (Mithril, 1 power) on layer code 1.
fn mithril_land() -> Landscape {
    let mut land = Landscape::default();
    land.specials.insert(
        MITHRIL_CODE,
        mysteries_rules_core::catchment::SpecialYield {
            gold: 0,
            max_size: 0,
            weapon_grade: 0,
            outpost_growth: 0,
            power: 1,
            unit_cost_pct: 0,
        },
    );
    land
}

#[test]
fn a_mithril_square_in_the_catchment_adds_its_power_and_nothing_without_one() {
    let mut on = core_game();
    own_race_city(&mut on, "core:race/human", 0, &[]);
    let square = on
        .map
        .index(TileRef {
            plane: 0,
            x: 1,
            y: 2,
        })
        .unwrap();
    on.map
        .write(LayerKey::Special, square, u32::from(MITHRIL_CODE))
        .unwrap();
    let content = city_content_with(core_buildings(), mithril_land());
    assert_eq!(wizard_power(&on, WizardId(1), &wizard(&on), &content), 1);
    let explanation = wizard_power_explain(&on, WizardId(1), &wizard(&on), &content);
    let operand = explanation
        .steps
        .iter()
        .find(|step| step.label.0 == MINERALS_LABEL)
        .map(|step| step.operand / 1000);
    assert_eq!(operand, Some(1));

    let mut off = core_game();
    own_race_city(&mut off, "core:race/human", 0, &[]);
    assert_eq!(wizard_power(&off, WizardId(1), &wizard(&off), &content), 0);
    let explanation = wizard_power_explain(&off, WizardId(1), &wizard(&off), &content);
    assert!(explanation
        .steps
        .iter()
        .all(|step| step.label.0 != MINERALS_LABEL));
}

/// The mineral power of a city with a mithril square (power 1) under the given race and buildings.
fn mithril_power_with(race: &str, buildings: &[&str]) -> i64 {
    let mut s = core_game();
    own_race_city(&mut s, race, 0, buildings);
    let square = s
        .map
        .index(TileRef {
            plane: 0,
            x: 1,
            y: 2,
        })
        .unwrap();
    s.map
        .write(LayerKey::Special, square, u32::from(MITHRIL_CODE))
        .unwrap();
    let content = city_content_with(core_buildings(), mithril_land());
    wizard_power(&s, WizardId(1), &wizard(&s), &content)
}

#[test]
fn a_dwarven_city_doubles_and_a_miners_guild_adds_half_to_its_mineral_power() {
    let guild = "core:building/miners-guild";
    assert_eq!(mithril_power_with("core:race/human", &[]), 1);
    assert_eq!(mithril_power_with("core:race/dwarves", &[]), 2);
    assert_eq!(mithril_power_with("core:race/human", &[guild]), 1);
    assert_eq!(mithril_power_with("core:race/dwarves", &[guild]), 3);
}

#[test]
fn mineral_square_power_multiplies_then_halves_a_shared_square() {
    use mysteries_rules_core::magic::mineral_square_power;
    assert_eq!(mineral_square_power(5, true, true, false), 15);
    assert_eq!(mineral_square_power(5, true, true, true), 7);
    assert_eq!(mineral_square_power(1, false, true, false), 1);
    assert_eq!(mineral_square_power(3, false, false, true), 1);
}

#[test]
fn a_city_founded_on_mithril_gets_minerals_power_in_city_power_explain() {
    let mut s = core_game();
    own_race_city(&mut s, "core:race/human", 0, &[]);
    let centre = s
        .map
        .index(TileRef {
            plane: 0,
            x: 1,
            y: 1,
        })
        .unwrap();
    s.map
        .write(LayerKey::Special, centre, u32::from(MITHRIL_CODE))
        .unwrap();
    let content = city_content_with(core_buildings(), mithril_land());
    let (city_id, city) = s.cities.iter().next().unwrap();
    let ctx = city_power_ctx(&s, *city_id, city, &content);
    let explanation = content.rules.explain(CITY_POWER, &ctx);
    assert_eq!(explanation.value / 1000, 1);
    let operand = explanation
        .steps
        .iter()
        .find(|step| step.label.0 == MINERALS_LABEL)
        .map(|step| step.operand / 1000);
    assert_eq!(operand, Some(1));
}

// ------------------------------------------------------------ nodes (T-146c, design)

const NODES_LABEL: &str = "core:power.nodes";
const WARPED_LABEL: &str = "core:power.warped-nodes";

fn node_game() -> GameState {
    let mut s = core_game();
    s.ruleset_mut().nodes = mysteries_rules_core::nodes::node_rules(
        &[("warpDrain", 5), ("guardianMeldSides", 4)]
            .into_iter()
            .map(|(k, v)| (k.to_string(), v))
            .collect(),
        Default::default(),
        Default::default(),
    )
    .unwrap();
    s
}

/// A node of `realm` and `power` owned by wizard 1 (or by nobody), warped or not.
fn add_node(s: &mut GameState, realm: &str, power: i64, owned: bool, warped: bool) {
    let mut c = Components::new();
    c.insert(
        mysteries_rules_core::site_mapgen::KIND_KEY.into(),
        Value::Text(mysteries_rules_core::nodes::NODE_KIND.into()),
    );
    c.insert(
        mysteries_rules_core::site_mapgen::POWER_KEY.into(),
        Value::Int(power),
    );
    c.insert(
        mysteries_rules_core::site_mapgen::NODE_TYPE_KEY.into(),
        Value::Text(realm.into()),
    );
    if owned {
        c.insert(OWNER.into(), Value::Int(1));
    }
    if warped {
        c.insert(mysteries_core::node::WARP.into(), Value::Bool(true));
    }
    transact(s, |tx| {
        tx.create_site(mysteries_core::state::Site {
            x: 5,
            y: 5,
            plane: 0,
            portal_to: None,
            c,
        })?;
        Ok(())
    })
    .unwrap();
}

#[test]
fn an_owned_node_adds_its_power_and_an_unowned_one_adds_nothing() {
    let mut on = node_game();
    add_node(&mut on, "core:realm/sorcery", 7, true, false);
    assert_eq!(power_of(&on), 7);
    assert_eq!(explain_operand(&on, NODES_LABEL), Some(7));

    let mut off = node_game();
    add_node(&mut off, "core:realm/sorcery", 7, false, false);
    assert_eq!(power_of(&off), 0);
    assert_eq!(explain_operand(&off, NODES_LABEL), None);
}

#[test]
fn the_stock_is_not_changed_by_the_node_and_counts_once() {
    let mut s = node_game();
    add_node(&mut s, "core:realm/sorcery", 7, true, false);
    set_power_and_split(&mut s, 10, MagicSplit::default());
    assert_eq!(
        power_of(&s),
        17,
        "stock 10 plus the node's 7, no double count"
    );
}

#[test]
fn each_mastery_doubles_its_realm_and_nexus_mastery_doubles_again() {
    for (realm, wizard_trait_key) in [
        ("core:realm/chaos", "core:wizardTrait/chaos-mastery"),
        ("core:realm/nature", "core:wizardTrait/nature-mastery"),
        ("core:realm/sorcery", "core:wizardTrait/sorcery-mastery"),
    ] {
        let mut s = node_game();
        add_node(&mut s, realm, 5, true, false);
        assert_eq!(power_of(&s), 5);
        set_options(&mut s, &["core:wizardTrait/some-other-mastery"]);
        assert_eq!(power_of(&s), 5, "an unrelated option does nothing");
        set_options(&mut s, &[wizard_trait_key]);
        assert_eq!(power_of(&s), 10, "{wizard_trait_key}");
        set_options(&mut s, &["core:wizardTrait/nexus-mastery"]);
        assert_eq!(power_of(&s), 20, "both masteries stack");
    }
    // A mastery of another realm leaves the node alone.
    let mut s = node_game();
    add_node(&mut s, "core:realm/chaos", 5, true, false);
    set_options(&mut s, &["core:wizardTrait/nature-mastery"]);
    assert_eq!(power_of(&s), 5);
}

#[test]
fn a_warped_node_drains_five_and_gives_no_power_and_the_phase_still_runs() {
    let mut s = node_game();
    add_node(&mut s, "core:realm/sorcery", 9, true, true);
    add_node(&mut s, "core:realm/chaos", 4, true, false);
    assert_eq!(power_of(&s), -1, "4 from the live node, minus 5");
    assert_eq!(explain_operand(&s, WARPED_LABEL), Some(-5));

    let mut only = node_game();
    add_node(&mut only, "core:realm/sorcery", 9, true, true);
    assert_eq!(explain_operand(&only, NODES_LABEL), None);
    assert_eq!(power_of(&only), -5);
    // The phase gives no shares for a negative total and does not reject.
    run_power(&mut only);
    let w = wizard(&only);
    assert_eq!((w.mana, w.research, w.skill_points, w.power), (0, 0, 0, 0));
}

// ------------------------------------------------------- volcanoes (T-201, design)

const VOLCANO_LABEL: &str = "core:power.volcanoes";
const VOLCANO_CODE: u8 = 9;

/// The landscape with a volcano terrain code, or none.
fn volcano_land(code: Option<u8>) -> Landscape {
    Landscape {
        volcano: code,
        ..Default::default()
    }
}

/// Makes the tile a volcano owned by `owner` (a wizard ID; the flag stores it plus one).
fn make_volcano(s: &mut GameState, x: u16, owner: u32) {
    let tile = s.map.index(TileRef { plane: 0, x, y: 2 }).unwrap();
    s.map
        .write(LayerKey::Terrain, tile, u32::from(VOLCANO_CODE))
        .unwrap();
    let flags = (owner + 1) << u32::from(mysteries_map::flag::OWNER_SHIFT);
    s.map.write(LayerKey::Flags, tile, flags).unwrap();
}

/// Wizard 1's power with the given landscape.
fn power_with_land(s: &GameState, land: Landscape) -> i64 {
    let content = city_content_with(core_buildings(), land);
    wizard_power(s, WizardId(1), &wizard(s), &content)
}

#[test]
fn an_owned_volcano_adds_one_power_and_nothing_off() {
    let mut s = core_game();
    let baseline = power_with_land(&s, volcano_land(Some(VOLCANO_CODE)));
    // Off: a volcano another wizard owns gives nothing to wizard 1.
    make_volcano(&mut s, 1, 2);
    assert_eq!(
        power_with_land(&s, volcano_land(Some(VOLCANO_CODE))),
        baseline
    );
    // On: a volcano wizard 1 owns gives 1, and the explain trace names it.
    make_volcano(&mut s, 2, 1);
    assert_eq!(
        power_with_land(&s, volcano_land(Some(VOLCANO_CODE))),
        baseline + 1
    );
    let content = city_content_with(core_buildings(), volcano_land(Some(VOLCANO_CODE)));
    let explanation = wizard_power_explain(&s, WizardId(1), &wizard(&s), &content);
    let operand = explanation
        .steps
        .iter()
        .find(|step| step.label.0 == VOLCANO_LABEL)
        .map(|step| step.operand / 1000);
    assert_eq!(operand, Some(1));
    // Each owned volcano counts once.
    make_volcano(&mut s, 3, 1);
    assert_eq!(
        power_with_land(&s, volcano_land(Some(VOLCANO_CODE))),
        baseline + 2
    );
    // Off again: a map without a volcano code gives no volcano term.
    assert_eq!(power_with_land(&s, volcano_land(None)), baseline);
}

// ------------------------------------------------------- volcano owners (T-204a, design)

fn tile_at(x: u16) -> TileRef {
    TileRef { plane: 0, x, y: 2 }
}

#[test]
fn a_volcano_raised_for_a_wizard_adds_one_power_to_that_wizard_only() {
    use mysteries_rules_core::volcano::{corrupt_volcano, raise_volcano, volcano_owner};
    let mut s = core_game();
    let land = || volcano_land(Some(VOLCANO_CODE));
    let baseline = power_with_land(&s, land());
    // Flag bits other than the owner survive the raise.
    let index = s.map.index(tile_at(4)).unwrap();
    s.map
        .write(LayerKey::Flags, index, u32::from(mysteries_map::flag::ROAD))
        .unwrap();
    transact(&mut s, |tx| {
        raise_volcano(tx, WizardId(1), tile_at(4), VOLCANO_CODE)
    })
    .unwrap();
    assert_eq!(
        volcano_owner(&s, tile_at(4), VOLCANO_CODE),
        Some(WizardId(1))
    );
    assert_eq!(
        s.map.get(LayerKey::Flags, index).unwrap() & u32::from(mysteries_map::flag::ROAD),
        u32::from(mysteries_map::flag::ROAD)
    );
    assert_eq!(power_with_land(&s, land()), baseline + 1);
    // Wizard 2 gains nothing from wizard 1's volcano.
    transact(&mut s, |tx| {
        raise_volcano(tx, WizardId(2), tile_at(5), VOLCANO_CODE)
    })
    .unwrap();
    assert_eq!(power_with_land(&s, land()), baseline + 1);
    // Corruption on a volcano changes its owner; on other terrain it does nothing.
    let (took, _) = transact(&mut s, |tx| {
        corrupt_volcano(tx, WizardId(1), tile_at(5), VOLCANO_CODE)
    })
    .unwrap();
    assert!(took);
    assert_eq!(power_with_land(&s, land()), baseline + 2);
    let (took, _) = transact(&mut s, |tx| {
        corrupt_volcano(tx, WizardId(1), tile_at(9), VOLCANO_CODE)
    })
    .unwrap();
    assert!(!took);
    assert_eq!(power_with_land(&s, land()), baseline + 2);
}

const SHRINE: &str = "core:building/shrine";

/// T-812: Dark Rituals doubles the religious building power of its city; T-821: a moon scales it
/// by the realm power percentage of a realm the wizard holds books in (standard).
#[test]
fn dark_rituals_and_a_good_moon_scale_the_religious_power() {
    use mysteries_core::state::{Enchantment, MetaWriter, TargetRef};
    use mysteries_rules_core::event_effects::{REALM_PCT, REALM_UNTIL};
    let mut s = game_with(vec![building(SHRINE, 4, 0, 1)]);
    own_city(&mut s, &[SHRINE], false, 0);
    let w = wizard(&s);
    let c = city_content(vec![building(SHRINE, 4, 0, 1)]);
    let base = wizard_power(&s, WizardId(1), &w, &c);
    assert_eq!(base, 4);
    s.ruleset_mut().enchant_rules = [(
        "t:dark".to_string(),
        vec![("city:religionPowerPct".to_string(), 100)],
    )]
    .into_iter()
    .collect();
    let city = *s.cities.iter().next().unwrap().0;
    transact(&mut s, |tx| {
        tx.create_enchantment(Enchantment {
            target: TargetRef::City(city),
            caster: WizardId(1),
            record: "t:dark".into(),
            upkeep: 0,
            cost: 0,
        });
        Ok(())
    })
    .unwrap();
    assert_eq!(wizard_power(&s, WizardId(1), &w, &c), 8);
    // A Good Moon: +100% for Life wizards, for 10 turns.
    let mut with_life = w.clone();
    with_life.realm_books.insert("core:realm/life".into(), 3);
    transact(&mut s, |tx| {
        let mut acc = BTreeMap::new();
        acc.insert(format!("{REALM_UNTIL}core:realm/life"), 10);
        acc.insert(format!("{REALM_PCT}core:realm/life"), 100);
        MetaWriter::new(tx, ()).set_accumulators(acc);
        Ok(())
    })
    .unwrap();
    assert_eq!(wizard_power(&s, WizardId(1), &with_life, &c), 12);
    assert_eq!(
        wizard_power(&s, WizardId(1), &w, &c),
        8,
        "no Life books, no moon"
    );
}

// T-821a: the moons and Mana Short move the power stat, read from the Core event records.

/// The effects of a Core `event` record, read from the content file.
fn core_event(name: &str) -> Vec<mysteries_rules_core::event_effects::EventEffect> {
    let all: Vec<serde_json::Value> = serde_json::from_str(include_str!(
        "../../../data/core-content/content/events.json"
    ))
    .unwrap();
    let id = format!("core:event/{name}");
    let record = all
        .iter()
        .find(|r| r["id"] == id)
        .expect("the event exists");
    record["effects"]
        .as_array()
        .unwrap()
        .iter()
        .map(|e| mysteries_rules_core::event_effects::parse(e).unwrap())
        .collect()
}

fn start(s: &mut GameState, name: &str) {
    let effects = core_event(name);
    transact(s, |tx| {
        mysteries_rules_core::event_effects::apply_world(tx, &effects);
        Ok::<(), Reject>(())
    })
    .unwrap();
}

#[test]
fn bad_and_good_moon_double_and_halve_the_religious_power_by_realm() {
    // A Temple gives 2 power; the books are of the Death realm, then of the Life realm.
    for (realm, moon, expected) in [
        ("core:realm/death", "eclipse", 4),
        ("core:realm/life", "eclipse", 1),
        ("core:realm/death", "harvest-moon", 1),
        ("core:realm/life", "harvest-moon", 4),
    ] {
        let mut s = core_game();
        own_city(&mut s, &["core:building/temple"], false, 0);
        let mut w = wizard(&s);
        w.realm_books.insert(realm.into(), 3);
        transact(&mut s, |tx| {
            WizardWriter::new(tx, WizardId(1)).set_realm_books(w.realm_books.clone());
            Ok(())
        })
        .unwrap();
        assert_eq!(power_of(&s), 2, "{realm}: no moon");
        start(&mut s, moon);
        assert_eq!(power_of(&s), expected, "{moon} for {realm}");
    }
}

#[test]
fn mana_short_takes_the_power_from_every_source_until_it_ends() {
    let mut s = core_game();
    own_city(&mut s, &["core:building/temple"], true, 0);
    set_books(&mut s, 5);
    assert!(power_of(&s) > 0);
    start(&mut s, "mana-drought");
    assert_eq!(power_of(&s), 0);
    transact(&mut s, |tx| {
        let mut acc = tx.state().meta().accumulators.clone();
        acc.remove(mysteries_rules_core::event_effects::ZERO_POWER);
        mysteries_core::state::MetaWriter::new(tx, ()).set_accumulators(acc);
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert!(power_of(&s) > 0, "the end restores it");
}

#[test]
fn core_dark_rituals_doubles_religious_building_power_only() {
    use mysteries_core::state::{Enchantment, TargetRef};

    let mut without_shrine = core_game();
    without_shrine.ruleset_mut().enchant_rules.insert(
        "core:spell/dark-rituals".to_string(),
        vec![("city:religionPowerPct".to_string(), 100)],
    );
    own_city(&mut without_shrine, &[], true, 0);
    set_books(&mut without_shrine, 9);
    let base_no_shrine = power_of(&without_shrine);
    assert_eq!(base_no_shrine, 9);
    let city_no_shrine = *without_shrine.cities.iter().next().unwrap().0;
    transact(&mut without_shrine, |tx| {
        tx.create_enchantment(Enchantment {
            target: TargetRef::City(city_no_shrine),
            caster: WizardId(1),
            record: "core:spell/dark-rituals".into(),
            upkeep: 1,
            cost: 30,
        });
        Ok(())
    })
    .unwrap();
    assert_eq!(
        power_of(&without_shrine),
        base_no_shrine,
        "Dark Rituals adds 0 power when the city has no religious buildings"
    );

    let mut with_shrine = core_game();
    with_shrine.ruleset_mut().enchant_rules.insert(
        "core:spell/dark-rituals".to_string(),
        vec![("city:religionPowerPct".to_string(), 100)],
    );
    own_city(&mut with_shrine, &[SHRINE], true, 0);
    set_books(&mut with_shrine, 9);
    let base_with_shrine = power_of(&with_shrine);
    assert_eq!(base_with_shrine, 10, "9 fortress + 1 shrine");
    let city_with_shrine = *with_shrine.cities.iter().next().unwrap().0;
    transact(&mut with_shrine, |tx| {
        tx.create_enchantment(Enchantment {
            target: TargetRef::City(city_with_shrine),
            caster: WizardId(1),
            record: "core:spell/dark-rituals".into(),
            upkeep: 1,
            cost: 30,
        });
        Ok(())
    })
    .unwrap();
    assert_eq!(
        power_of(&with_shrine),
        base_with_shrine + 1,
        "Dark Rituals doubles the Shrine's +1 religious power"
    );
}
