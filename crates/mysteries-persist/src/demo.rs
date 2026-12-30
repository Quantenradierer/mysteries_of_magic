//! The map demo's city (T-044a, design): one city, a build catalogue and the core city phases
//! in the turn pipeline. The numbers are neutral test values typed here, as the demo's battle
//! numbers are: the game module reads no content files. `initial_state` installs them
//! for a setup with `map_demo` (T-181, design), so the demo saves and loads.

use std::collections::BTreeMap;

use mysteries_core::forge::{ForgePower, ForgeRules, ForgeType};
use mysteries_core::items::ItemRules;
use mysteries_core::magic::AlchemyRules;
use mysteries_core::ruleset::{
    Build, BuyRules, CityKeys, ConquestRules, SellRules, StrategicRules, UnitProfile,
};
use mysteries_core::state::{City, Components, GameState, BUILD};
use mysteries_core::tx::transact;
use mysteries_core::Reject;
use mysteries_rules_core::city::content_source;
use mysteries_rules_core::overland::CastCosts;
use mysteries_rules_core::phase::{
    install_city_phases, BuildingBonus, CityContent, CITIES, GOLD, TURN_START,
};
use mysteries_rules_core::setup::{BUILDINGS, FARMERS, HOUSES, POPULATION, STOCK};
use mysteries_rules_core::spells::{RankRow, Rarity, SpellCatalogue, SpellContent, SpellSpec};
use mysteries_session::pipeline::{PhaseDef, TurnPipeline};
use mysteries_std::value::Value;

/// The demo city's tile, next to the battle demo's defender tile (3, 1).
pub const CITY_X: u16 = 4;
pub const CITY_Y: u16 = 1;
/// Its population and farmers when the demo starts.
const POPULATION_START: i64 = 4;
const FARMERS_START: i64 = 2;

/// Build IDs in the demo catalogue: the test content's names, with neutral costs.
pub const GRANARY: &str = "test:building/granary";
pub const SPEARMAN: &str = "test:unit/spearman";
/// The building the demo city starts with: it has no effect on the numbers, so the city screen's
/// building grid has a row to sell (T-108).
pub const SHRINE: &str = "test:building/shrine";
/// The demo's hero (T-110): its slots are in `install`.
pub const HERO: &str = "test:unit/hero";
const SHRINE_COST: i64 = 6;
const GRANARY_COST: i64 = 8;
const SPEARMAN_COST: i64 = 12;

/// The city content the phases and the panel read: the test content's `ruleConstants` values.
fn values() -> BTreeMap<String, i64> {
    [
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
        // The unit window's experience levels (T-107a): test numbers of the test content.
        ("xpRegular", 20),
        ("xpVeteran", 60),
        ("xpElite", 120),
        ("level1Melee", 0),
        ("level2Melee", 1),
        ("level2Defence", 1),
        ("level3Melee", 1),
        ("level3Defence", 1),
    ]
    .into_iter()
    .map(|(key, value)| (key.to_string(), value))
    .collect()
}

pub fn content() -> CityContent {
    let values = values();
    let granary = BuildingBonus {
        id: GRANARY.into(),
        content: content_source(0),
        production_pct: 0,
        gold_pct: 0,
        growth: 2,
        food: 0,
        max_size: 0,
        housing: false,
        rebel_relief: 0,
        special_pct: 0,
        trade_goods: false,
        power: 0,
        research: 0,
        weapon_grade: 0,
        farmer_food: 0,
        terrain_food_tenths: Default::default(),
    };
    // Every square is terrain code 0 at 1.5 food, the same half-food of 15 as before the map read.
    let land = mysteries_rules_core::catchment::Landscape {
        food_tenths: [(0u8, 15i64)].into_iter().collect(),
        ..Default::default()
    };
    CityContent::new(&values, vec![granary], land).expect("the demo content is whole")
}

/// Sets the demo's catalogue, component keys and city, and installs the city phases. Call it on a
/// state made by `map_demo_state` with the core rules installed.
pub fn install(state: &mut GameState) {
    let ruleset = state.ruleset_mut();
    ruleset.builds = BTreeMap::from([
        (
            GRANARY.to_string(),
            Build {
                cost: GRANARY_COST,
                unit: false,
                requires: Vec::new(),
                ..Default::default()
            },
        ),
        (
            SHRINE.to_string(),
            Build {
                cost: SHRINE_COST,
                unit: false,
                requires: Vec::new(),
                sellable: true,
                ..Default::default()
            },
        ),
        (
            SPEARMAN.to_string(),
            Build {
                cost: SPEARMAN_COST,
                unit: true,
                requires: Vec::new(),
                ..Default::default()
            },
        ),
    ]);
    ruleset.city_keys = CityKeys {
        population: POPULATION.into(),
        farmers: FARMERS.into(),
        buildings: BUILDINGS.into(),
        build: BUILD.into(),
        houses: HOUSES.into(),
        stock: STOCK.into(),
        ..Default::default()
    };
    // The tax rates a wizard may set (T-112a, ECO-02): 0 to 3 gold in half-gold steps.
    ruleset.tax_steps = (0..=6).collect();
    // The stack limit, which is also the garrison's (T-108a): nine units.
    ruleset.max_stack = 9;
    ruleset.unit_type_key = mysteries_rules_core::setup::UNIT_TYPE.into();
    // The spearman's combat profile, so a typed unit has stats to show (T-107a).
    ruleset.unit_profiles = BTreeMap::from([(
        SPEARMAN.to_string(),
        UnitProfile {
            figures: 1,
            hits: 1,
            melee: 2,
            defence: 2,
            ..Default::default()
        },
    )]);
    // The spearman's own ability, for the unit window's ability help (T-107a).
    ruleset.unit_abilities = BTreeMap::from([(
        SPEARMAN.to_string(),
        vec![mysteries_rules_core::abilities::FIRST_STRIKE_ID.to_string()],
    )]);
    // Buy and sell (T-108, T-108b): the test content's multiples and the one-third refund.
    ruleset.buy = Some(BuyRules {
        empty: 4,
        low: 3,
        high: 2,
        high_num: 1,
        high_den: 3,
    });
    ruleset.sell = Some(SellRules {
        divisor: 3,
        minimum: 1,
    });
    install_city_phases(state, content());
    // The magic and armies screens' content (T-109, T-110): spells, research, casting, forge, vault.
    mysteries_rules_core::research::install(state, spells());
    mysteries_rules_core::overland::install(state, spells(), cast_costs());
    install_items(state);
    // The decision kinds of the offers (T-111a) and the historian record (T-112a): wiring only,
    // so the demo's rows are unchanged. The offers phase is not in the demo pipeline; the
    // dialogs' tests open the offers through the `OpenDecision` debug op.
    if let Ok(constants) = mysteries_rules_core::OfferConstants::from_values(&offer_values()) {
        mysteries_rules_core::install_offers_phase(state, offer_content(constants));
    }
    mysteries_rules_core::history::register(
        state.phase_rules_mut(),
        std::sync::Arc::new(content()),
    );
    // The experience levels of the unit window (T-107a): wiring, not state.
    if let Ok(levels) = mysteries_rules_core::combat::combat_levels_from_values(&values()) {
        mysteries_rules_core::combat::install_combat_levels(state, levels);
    }
    // The battle screen's combat spells, city walls and conquest prompt (T-113, T-113a): neutral
    // test values, wiring only.
    {
        let ruleset = state.ruleset_mut();
        ruleset
            .combat_spell_costs
            .insert("test:spell/alpha-bolt".into(), 10);
        ruleset
            .combat_spell_costs
            .insert("test:spell/alpha-ward".into(), 10);
        ruleset.combat_effects.insert(
            "test:spell/alpha-bolt".into(),
            vec!["combat:damage=3".into()],
        );
        ruleset.combat_effects.insert(
            "test:spell/alpha-ward".into(),
            vec!["combat:modifier=unitDefence,2".into()],
        );
        // an enemy-unit curse (mirrors core:spell/confusion) for the battle
        // info's target_friendly regression test.
        ruleset
            .combat_spell_costs
            .insert("test:spell/test-curse".into(), 15);
        ruleset.combat_effects.insert(
            "test:spell/test-curse".into(),
            vec!["combat:curse=-4".into(), "combat:status=confused".into()],
        );
        ruleset.conquest = Some(ConquestRules {
            size_floors: vec![1, 5, 10, 15, 20],
            occupy_fame: vec![1, 2, 3, 4, 5],
            raze_divisor: 10,
            fortress_key: mysteries_rules_core::setup::FORTRESS.into(),
            summon_key: mysteries_rules_core::combat::SUMMONED.into(),
            return_spells: ["test:spell/return".into()].into(),
            ..Default::default()
        });
        ruleset.strategic = Some(StrategicRules {
            hit_scale: 3,
            defence_pct: vec![50, 60, 70, 80],
            defence_offset: 2,
            defence_square_pct: 50,
            low_strength: vec![(40, 7), (40, 3), (80, 3)],
            strength_per_point: 20,
            strength_offset: 2,
            melee_terms: BTreeMap::new(),
            thrown_pct: 150,
            ranged_terms: BTreeMap::new(),
            ranged_rounds: 3,
            threshold: 10,
            ai_bonus_pct: 50,
            spell_pct: 100,
            melee_rounds: 100,
            ..Default::default()
        });
    }
    mysteries_rules_core::combat::install_city_battles(
        state,
        mysteries_core::battle::CityBattle {
            block_x: 8,
            block_y: 8,
            block_size: 5,
            walls: "test:building/city-walls".into(),
            wall_defence: 3,
            city_defence: 1,
            breach_pct: 50,
            breach_ranged_pct: 25,
        },
    );
    transact(state, |tx| {
        let mut c = Components::new();
        c.insert(POPULATION.into(), Value::Int(POPULATION_START));
        c.insert(FARMERS.into(), Value::Int(FARMERS_START));
        // The city starts with a Shrine, so the building grid has a row to sell (T-108).
        c.insert(
            BUILDINGS.into(),
            Value::List(vec![Value::Text(SHRINE.to_string())]),
        );
        c.insert(
            mysteries_rules_core::setup::FORTRESS.into(),
            Value::Bool(true),
        );
        c.insert(STOCK.into(), Value::Int(0));
        Ok::<u32, Reject>(tx.create_city(City {
            x: CITY_X,
            y: CITY_Y,
            c,
        }))
    })
    .expect("the demo city is made");
}

/// The turn pipeline of the demo: the core gold and cities phases, then the turn start.
/// The offers' numbers of the demo (T-111a): neutral test numbers, so the offers' decision kinds
/// are registered. The demo pipeline does not run the offers phase.
fn offer_values() -> BTreeMap<String, i64> {
    [
        ("merchantBasePct", 5),
        ("merchantFameStep", 25),
        ("merchantFameBonusPct", 1),
        ("merchantMaxPct", 10),
        ("renownedOfferMultiplier", 2),
        ("merchantPriceMult", 2),
        ("merchantCharismaticPct", 50),
        ("mercenaryFirstTurn", 30),
        ("mercenaryBasePct", 1),
        ("mercenaryFameStep", 25),
        ("mercenaryFameBonusPct", 1),
        ("mercenaryMaxPct", 10),
        ("aiOfferBonusPoints", 10),
        ("offerUnitLimit", 947),
        ("mercenaryRollSides", 100),
        ("mercenaryLowMax", 50),
        ("mercenaryMidMax", 80),
        ("mercenaryLowUnits", 1),
        ("mercenaryMidUnits", 2),
        ("mercenaryHighUnits", 3),
        ("mercenaryLowXp", 20),
        ("mercenaryMidXp", 60),
        ("mercenaryHighXp", 120),
        ("mercenaryPriceLevelOffset", 3),
        ("mercenaryPriceDivisor", 2),
        ("mercenaryCharismaticPct", 50),
        ("offerUnitTableLimit", 1000),
        ("aiMercenaryMinTurn", 50),
        ("aiMercenaryGoldDivisor", 2),
        ("heroOfferBasePct", 3),
        ("heroOfferFameStep", 25),
        ("heroOfferFameBonusPct", 1),
        ("heroOfferMaxPct", 10),
        ("heroOfferOwnedOffset", 1),
        ("heroOfferOwnedDivisor", 2),
        ("heroOfferOwnedAdd", 1),
        ("heroFameCostBase", 100),
        ("heroFameCostStep", 10),
        ("aiHeroGoldPct", 50),
        ("heroHireLevelDivisor", 4),
        ("heroHireCharismaticPct", 50),
        ("heroOfferMaxLevel", 4),
    ]
    .into_iter()
    .map(|(key, value)| (key.to_string(), value))
    .collect()
}

fn offer_content(
    constants: mysteries_rules_core::OfferConstants,
) -> mysteries_rules_core::OfferContent {
    mysteries_rules_core::OfferContent {
        constants,
        mercenaries: vec![mysteries_rules_core::offers::MercenaryUnit {
            id: SPEARMAN.to_string(),
            cost: SPEARMAN_COST,
            lunarias: false,
        }],
        heroes: vec![mysteries_rules_core::offers::HeroOffer {
            id: HERO.to_string(),
            cost: 30,
            books: BTreeMap::new(),
        }],
        hero_level_xp: vec![0, 20, 60, 120, 200],
    }
}

pub fn pipeline() -> TurnPipeline {
    let phase = |id: &str, rule: &str| PhaseDef {
        id: id.into(),
        rule: rule.into(),
        window: false,
        before: None,
        after: None,
    };
    TurnPipeline::build(
        &[
            phase("gold", GOLD),
            phase("cities", CITIES),
            phase("research", mysteries_rules_core::research::RESEARCH),
            phase(
                "spellCasting",
                mysteries_rules_core::overland::SPELL_CASTING,
            ),
            phase("history", mysteries_rules_core::history::HISTORY),
            phase("turnStart", TURN_START),
        ],
        &[],
    )
    .expect("the demo pipeline builds")
}

/// The demo's spells (T-109): neutral test records. `ENCHANT_ITEM` is the forge grant,
/// `DETECT_MAGIC` the information global the magic screen reads.
pub const ENCHANT_ITEM: &str = "test:spell/enchant-item";
pub const DETECT_MAGIC: &str = "test:spell/detect-magic";
/// The demo's item types and powers (T-110a) and the wizard_trait that halves a forge price.
pub const SWORD: &str = "test:item/sword";
pub const RING: &str = "test:item/ring";
pub const ARTIFICER: &str = "test:wizardTrait/artificer";
const REALM_A: &str = "test:realm/alpha";
const REALM_B: &str = "test:realm/beta";

/// The demo's spell catalogue and casting costs. The wiring (phases) and the views build their own.
pub fn spells() -> SpellCatalogue {
    let spell = |id: &str, realm: &str, rarity, research, overland| SpellSpec {
        category: String::new(),
        id: id.to_string(),
        realm: realm.to_string(),
        rarity,
        research_cost: Some(research),
        overland_cost: overland,
        target: None,
        global: false,
        enchantment: false,
        upkeep: None,
    };
    SpellCatalogue::new(SpellContent {
        spells: vec![
            spell(
                "test:spell/alpha-bolt",
                REALM_A,
                Rarity::Common,
                30,
                Some(20),
            ),
            // A targeted spell: its cast asks for a city when it completes (T-109a, MAG-10).
            SpellSpec {
                category: String::new(),
                target: mysteries_core::targeting::TargetRule::parse("city"),
                ..spell(
                    "test:spell/alpha-ward",
                    REALM_A,
                    Rarity::Common,
                    40,
                    Some(30),
                )
            },
            spell(ENCHANT_ITEM, REALM_A, Rarity::Uncommon, 50, Some(100)),
            SpellSpec {
                category: String::new(),
                global: true,
                upkeep: Some(2),
                ..spell(DETECT_MAGIC, REALM_A, Rarity::Uncommon, 60, Some(40))
            },
            spell("test:spell/beta-mist", REALM_B, Rarity::Uncommon, 60, None),
            spell("test:spell/beta-storm", REALM_B, Rarity::Rare, 90, Some(80)),
        ],
        rows: vec![RankRow {
            books: 1,
            counts: [2, 2, 1, 0],
            starts: [0, 0, 0, 0],
        }],
    })
    .expect("the demo spells are whole")
}

pub fn cast_costs() -> CastCosts {
    CastCosts::plain()
}

/// Gold per turn of each demo unit record (T-110, ECO-15): test numbers.
pub fn unit_gold() -> BTreeMap<String, i64> {
    BTreeMap::from([(SPEARMAN.to_string(), 1), (HERO.to_string(), 3)])
}

/// The forge, vault and hero numbers of the demo (T-110, T-110a): test numbers.
fn install_items(state: &mut GameState) {
    let ruleset = state.ruleset_mut();
    ruleset.alchemy = Some(AlchemyRules {
        gold_per_mana: 2,
        wizard_trait_gold_per_mana: 1,
    });
    ruleset.forge = Some(ForgeRules {
        grants: [ENCHANT_ITEM.to_string()].into(),
        types: BTreeMap::from([
            (
                SWORD.to_string(),
                ForgeType {
                    base_cost: 100,
                    bonus_cost: 10,
                },
            ),
            (
                RING.to_string(),
                ForgeType {
                    base_cost: 60,
                    bonus_cost: 20,
                },
            ),
        ]),
        powers: BTreeMap::from([
            (
                "test:power/spark".to_string(),
                ForgePower {
                    cost: 40,
                    ..Default::default()
                },
            ),
            (
                "test:power/flame".to_string(),
                ForgePower {
                    cost: 150,
                    ..Default::default()
                },
            ),
            (
                "test:power/inferno".to_string(),
                ForgePower {
                    cost: 300,
                    ..Default::default()
                },
            ),
            (
                "test:power/depth".to_string(),
                ForgePower {
                    cost: 80,
                    realm: Some(REALM_B.to_string()),
                    min_books: 1,
                    ..Default::default()
                },
            ),
        ]),
        reductions: BTreeMap::from([(ARTIFICER.to_string(), 50)]),
        limits: BTreeMap::from([(ENCHANT_ITEM.to_string(), 200)]),
        max_powers: Some(4),
        spells: BTreeMap::from([("test:spell/spark".to_string(), 40)]),
        max_charges: Some(5),
        icons: Some(16),
        ..ForgeRules::default()
    });
    ruleset.items = Some(ItemRules {
        vault_cap: 4,
        anvil_pct: 50,
        send_mana: 20,
        slot_of: BTreeMap::from([
            (SWORD.to_string(), "test:slot/weapon".to_string()),
            (RING.to_string(), "test:slot/jewel".to_string()),
        ]),
        hero_slots: BTreeMap::from([(
            HERO.to_string(),
            vec![
                "test:slot/weapon".to_string(),
                "test:slot/weapon".to_string(),
                "test:slot/jewel".to_string(),
            ],
        )]),
        prefabs: Vec::new(),
    });
    ruleset.max_heroes = 6;
    ruleset.unit_profiles.insert(
        HERO.to_string(),
        UnitProfile {
            figures: 1,
            hits: 4,
            melee: 3,
            defence: 3,
            ..Default::default()
        },
    );
    ruleset.unit_abilities.insert(
        HERO.to_string(),
        vec![mysteries_rules_core::abilities::FIRST_STRIKE_ID.to_string()],
    );
}
