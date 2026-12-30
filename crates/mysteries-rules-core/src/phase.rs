//! The base ruleset's named rule functions (architecture §7; T-029b, design). A pipeline names
//! them by these strings; the host runs them as `SysPhase` commands.
//!
//! The city phases (T-034, design) are closures over the content they read, so they are
//! installed with [`install_city_phases`] from a [`CityContent`] the caller built from records.

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::string::{String, ToString};
use alloc::sync::Arc;
use alloc::vec::Vec;

use mysteries_core::options::OptionValue;
use mysteries_core::phase::PhaseEvents;
use mysteries_core::state::{
    City, CityWriter, MetaWriter, TargetRef, Unit, WizardWriter, BUILD, OWNER,
};
use mysteries_core::{units, EventKind, GameState, PhaseRules, Reject, Tx, Visibility};
use mysteries_rules::{ContentId, I18nKey, Rules, RulesError, StatCtx};
use mysteries_std::fixed::Rounding;
use mysteries_std::ids::{CityId, WizardId};
use mysteries_std::value::Value;

use crate::ai_difficulty::{pcts_for, scale_city, terms as ai_terms, AiCityPcts, AI_DIFFICULTY};
use crate::capacity::UnitCapacity;
use crate::catchment::{self, CatchmentRules, Landscape, Reading};
use crate::city::{
    farmers_needed_with_bonus, flat, Bonus, CityConstants, CityFacts, MissingConstant, FOOD_NET,
    FOOD_PRODUCED, GROWTH, MAX_SIZE,
};
use crate::economy::{
    capped_trade, default_tax_rate, define_economy_stats, effective_unit_cost, food_surplus_gold,
    food_surplus_gold_ctx, gold_ctx_with_minerals, gold_total_ctx, mineral_gold_for,
    production_ctx, tax_rate, trade_goods_gold, unit_cost_reduction_ctx, EconomyConstants,
    GOLD_TOTAL, PRODUCTION, TERRAIN_PRODUCTION, WORKERS,
};
use crate::outpost::{
    difficulty_pct, growth_ctx_with, shrink_ctx, wrong_square, OutpostEnchantments, OutpostFacts,
    DIFFICULTY_OPTION, OUTPOST_GROWTH, OUTPOST_SHRINK,
};
use crate::rebels::{define_rebel_stat, rebels_count, rebels_ctx, RebelInputs};
use crate::setup::{BUILDINGS, FARMERS, FORTRESS, GROWTH_STOCK, POPULATION, STOCK, UNIT_TYPE};
use crate::trade::{trade_sources, TradeConstants};
use crate::weapons;

/// The gold phase: each city's tax income goes to its owner's reserve (ECO-01, T-034).
pub const GOLD: &str = "core:gold";
/// The cities phase: production, build completion, growth (CTY-10, CTY-11, CTY-04; T-034).
pub const CITIES: &str = "core:cities";
/// The outposts phase: houses grow and shrink, and an outpost becomes a city (CTY-02, design).
/// It runs before the cities phase, so a city founded by it produces from the next turn.
pub const OUTPOSTS: &str = "core:outposts";
/// The plane index of Lunarius. Core content puts Lunarius on plane 1, as the test
/// content's `neutralLunariusPlane` does.
pub const LUNARIUS_PLANE: u8 = 1;
/// The RNG stream an outpost's rolls draw from, keyed by its city ID.
const OUTPOST_STREAM: &str = "outpost";
/// Marker set when rebels force farmers below their previous level, cleared once rebels drop.
const REBEL_CLAMPED_FARMERS: &str = mysteries_core::cities::REBEL_CLAMPED_FARMERS;

/// The turn-start phase (TRN-01): the turn counter moves on by one. It is the last phase of the
/// core pipeline, so the next turn begins once it has run (T-030). The calendar date follows
/// from the turn number (`calendar`).
/// The Forester ability record (WLD-06).
pub const FORESTER_ABILITY: &str = "core:ability/forester";

/// The Mountaineer ability record (WLD-06).
pub const MOUNTAINEER_ABILITY: &str = "core:ability/mountaineer";

pub const TURN_START: &str = "core:turnStart";

/// Registers every base rule function. A name already registered keeps its first rule.
pub fn register(rules: &mut PhaseRules) {
    rules.register(
        mysteries_core::handler::SITE_ENTRY_RULE,
        crate::encounter_sites::take_unguarded,
    );
    rules.register(TURN_START, turn_start);
    for name in PLACEHOLDER_PHASES {
        rules.register(name, placeholder);
    }
}

/// The §7 phases whose full rule is not written yet (T-802): purify orders (UNT-07), peace
/// counters (DIP-14), globals' relation changes (MAG-18), volcanoes and the dead-unit cleanup.
/// Each is registered so the Core pipeline names them in their §7 place and runs end to end;
/// the rules join as the spell and rules tickets land (T-811 to T-825). Nightshade (WLD-09) is
/// implemented by [`nightshade_phase`] (T-825a).
pub const PLACEHOLDER_PHASES: [&str; 5] = [
    "core:purify",
    "core:peace",
    "core:diplomacyEnchantments",
    "core:volcanoes",
    "core:cleanup",
];

fn placeholder(_tx: &mut Tx) -> Result<(), Reject> {
    Ok(())
}

/// The Nightshade phase (WLD-09, T-825a): a city with a Nightshade square in its catchment and at
/// least one of the buildings named by the special's `dispelsCursesWith` record auto-dispels every
/// curse on it. Runs after the cities phase so the dispel is visible to the next turn's stats.
///
/// The `c: &CityContent` argument is the **global** content built once from all records — not
/// per-city data. Its `land.dispels_curses_with` maps every dispel special's layer code to its
/// building list, and `catchment` holds the global catchment rules. The phase iterates over every
/// city in the state and checks each against that global mapping, so no city is "captured" or
/// fixed by the install order: every city's own catchment and buildings are read from the live
/// state at run time.
pub fn nightshade_phase(tx: &mut Tx, c: &CityContent) -> Result<PhaseEvents, Reject> {
    use mysteries_core::enchant::remove;
    use mysteries_core::state::TargetRef;
    // Collect the special codes that dispel curses and their building lists.
    let dispels: Vec<(u8, &Vec<alloc::string::String>)> = c
        .land
        .dispels_curses_with
        .iter()
        .map(|(code, buildings)| (*code, buildings))
        .collect();
    if dispels.is_empty() {
        return Ok(Vec::new());
    }
    let cities: Vec<mysteries_std::ids::CityId> =
        tx.state().cities.iter().map(|(id, _)| *id).collect();
    for id in cities {
        // First decide whether the city qualifies at all: it needs one of that special's named
        // buildings AND a dispel special in its catchment. The building check is a cheap component
        // read, so it runs first and the catchment ring is only scanned for a city that could
        // qualify anyway. The helpers return false for a missing city, so no guard is needed.
        let qualifies = dispels.iter().any(|(code, buildings)| {
            city_has_building(tx.state(), id, buildings)
                && has_special_in_catchment(tx.state(), id, *code, &c.catchment)
        });
        if !qualifies {
            continue;
        }
        // Collect the curses to remove first, so no immutable borrow of the state outlives a
        // `remove` (which mutates through `tx`). Only *curses* are auto-dispelled (WLD-09): a
        // blessing such as Prosperity or Gaia's Blessing is not a curse and stays, and so does
        // anything the city's own owner cast. A city without an owner has no own enchantments, so
        // every curse on it counts as foreign.
        let owner = tx.state().cities.get(&id).and_then(city_owner);
        let to_remove: Vec<mysteries_std::ids::EnchId> = tx
            .state()
            .enchantments
            .iter()
            .filter(|(_, e)| {
                e.target == TargetRef::City(id)
                    && owner != Some(e.caster)
                    && c.land.curses.contains(e.record.as_str())
            })
            .map(|(eid, _)| *eid)
            .collect();
        for eid in to_remove {
            remove(tx, eid, false);
        }
    }
    Ok(Vec::new())
}

/// Whether the city's catchment contains a square with special layer code `code`.
fn has_special_in_catchment(
    state: &mysteries_core::state::GameState,
    city: mysteries_std::ids::CityId,
    code: u8,
    rules: &catchment::CatchmentRules,
) -> bool {
    let row = match state.cities.get(&city) {
        Some(r) => r,
        None => return false,
    };
    let centre = mysteries_map::TileRef {
        plane: crate::world_mapgen::plane_of(&row.c),
        x: row.x,
        y: row.y,
    };
    for (dx, dy) in rules.offsets() {
        let Some(tile) = state.map.step(centre, dx, dy) else {
            continue;
        };
        let Ok(index) = state.map.index(tile) else {
            continue;
        };
        let flags = state
            .map
            .get(mysteries_map::LayerKey::Flags, index)
            .unwrap_or(0);
        if flags & rules.excluded_flags != 0 {
            continue;
        }
        let special = state
            .map
            .get(mysteries_map::LayerKey::Special, index)
            .unwrap_or(0);
        if special == u32::from(code) {
            return true;
        }
    }
    false
}

/// Whether the city has at least one of the named buildings.
fn city_has_building(
    state: &mysteries_core::state::GameState,
    city: mysteries_std::ids::CityId,
    buildings: &[alloc::string::String],
) -> bool {
    let row = match state.cities.get(&city) {
        Some(r) => r,
        None => return false,
    };
    let list = match row.c.get(crate::setup::BUILDINGS) {
        Some(mysteries_std::value::Value::List(items)) => items,
        _ => return false,
    };
    for item in list {
        if let mysteries_std::value::Value::Text(id) = item {
            if buildings.iter().any(|b| b.as_str() == id.as_str()) {
                return true;
            }
        }
    }
    false
}

/// Registers the base ruleset on a game's state. Call it wherever a state is created or loaded
/// from a snapshot, before any pipeline phase runs.
pub fn install(state: &mut GameState) {
    register(state.phase_rules_mut());
    // The Time Stop record and its upkeep (T-084c): the core values from `ruleConstants`.
    let ruleset = state.ruleset_mut();
    ruleset.time_stop_record = crate::turn_skip::TIME_STOP.into();
    ruleset.time_stop_upkeep = crate::turn_skip::TIME_STOP_MANA_PER_TURN;
    ruleset.ultimate_record = crate::research::ULTIMATE_SPELL.into();
    ruleset.spell_ward_record = crate::defense::SPELL_WARD.into();
    // Forester / Mountaineer (WLD-06, T-126e3, T-957): stack overrides for forest, hills, mountains.
    ruleset.forester_ability = FORESTER_ABILITY.into();
    ruleset.mountaineer_ability = MOUNTAINEER_ABILITY.into();
    ruleset.undead_ability = crate::combat_spells::UNDEAD.into();
    ruleset.granted_abilities_key = crate::experience::ABILITIES.into();
    // Innate movement abilities (): wind walking, pathfinding, planar travel, non-corporeal.
    ruleset.wind_walking_ability = "core:ability/wind-walking".into();
    ruleset.pathfinding_ability = "core:ability/pathfinding".into();
    ruleset.planar_travel_ability = "core:ability/plane-shift-planar-travel".into();
    ruleset.non_corporeal_ability = "core:ability/non-corporeal".into();
    // The information globals the seat views read (MAG-16, T-360).
    ruleset.detect_magic_record = crate::information::DETECT_MAGIC.into();
    ruleset.awareness_record = crate::information::AWARENESS.into();
    // Suppress Magic (T-531): the record and the core strength; a setup's `ruleConstants`
    // copy (`suppressMagicStrength`) replaces the strength.
    ruleset.suppress_magic_record = crate::defense::SUPPRESS_MAGIC.into();
    ruleset.suppress_magic_strength = crate::defense::SUPPRESS_MAGIC_STRENGTH;
    let rules = state.battle_rules_mut();
    rules.register_melee(
        mysteries_core::battle::MELEE_RULE,
        crate::combat::roll_strike,
    );
    rules.register_end(
        mysteries_core::battle::COMBAT_END,
        crate::combat::end_battle,
    );
    rules.register_field(
        mysteries_core::battle::FIELD_RULE,
        crate::combat::battlefield,
    );
    rules.register_breach(mysteries_core::battle::BREACH_RULE, crate::combat::breach);
    rules.register_ranged(mysteries_core::battle::RANGED_RULE, crate::combat::ranged);
    rules.register_summon(
        mysteries_core::battle::SUMMON_RULE,
        crate::combat::creature_summon,
    );
    rules.register_cast(mysteries_core::battle::CAST_RULE, crate::combat::cast_extra);
    rules.register_turn_start(
        mysteries_core::battle::TURN_START_RULE,
        crate::combat_spells::turn_start,
    );
    rules.register_turn_limit(
        mysteries_core::battle::TURN_LIMIT_RULE,
        crate::combat::turn_limit,
    );
    rules.register_retreat(mysteries_core::battle::RETREAT_RULE, crate::combat::retreat);
    rules.register_deploy(
        mysteries_core::battle::DEPLOY_RULE,
        crate::combat::deployment,
    );
    rules.register_action_cost(
        mysteries_core::battle::ACTION_COST_RULE,
        crate::combat::action_cost,
    );
    rules.register_resist(
        mysteries_core::battle::RESIST_RULE,
        crate::combat::roll_resist,
    );
    rules.register_path(mysteries_core::battle::PATH_RULE, crate::strategic::path);
    // City barriers and the Wall of Fire act on battle moves (design, standard).
    rules.register_move_check(
        mysteries_core::battle::MOVE_CHECK_RULE,
        crate::battle_enchant::move_check,
    );
    // The act check keeps `legal_acts` and the auto-player inside what the rules accept ().
    rules.register_act_check(
        mysteries_core::battle::ACT_CHECK_RULE,
        crate::combat::act_check,
    );
    rules.register_moved(
        mysteries_core::battle::MOVED_RULE,
        crate::battle_enchant::moved,
    );
    rules.register_strategic(
        mysteries_core::battle::STRATEGIC_RULE,
        crate::strategic::strategic,
    );
}

fn turn_start(tx: &mut Tx) -> Result<(), Reject> {
    // Units get their points back, lose Done and Wait, and walk their Go To (TRN-02, design).
    // Time Stop (T-084c): a rival's units keep their points while the caster holds the turn-skip.
    let skipper = crate::turn_skip::skipper(tx.state());
    units::turn_start_skipping(tx, skipper)?;
    // Node power is a WIZARD_POWER term read by the power phase, not added here.
    let next = tx
        .state()
        .meta()
        .turn
        .checked_add(1)
        .ok_or(Reject::Overflow)?;
    MetaWriter::new(tx, ()).set_turn(next);
    Ok(())
}

/// One building's effects, read from its record. Zero means no effect.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct BuildingBonus {
    /// The building's record ID; its label is the ID.
    pub id: String,
    /// The content source the bonuses name in explain traces.
    pub content: ContentId,
    /// Percent added to production (CTY-10).
    pub production_pct: i64,
    /// Percent added to tax gold (ECO-01).
    pub gold_pct: i64,
    /// Added to the growth bonus sum (CTY-04).
    pub growth: i64,
    /// Whole food added by the building (CTY-03: Granary +2, Farmers' Market +3, Forester's Guild +2).
    pub food: i64,
    /// Maximum population added by the building (CTY-03: Granary +2, Farmers' Market +3).
    pub max_size: i64,
    /// Whether this build is the Housing project (CTY-04).
    pub housing: bool,
    /// Rebels the building removes from a city (CTY-08): a religious building removes one.
    pub rebel_relief: i64,
    /// Percent added to the yield of the city's specials (WLD-10: a Miners' Guild gives 50).
    pub special_pct: i64,
    /// The Trade Goods item (CTY-11, design): while a city builds it, its production turns into
    /// gold at `tradeGoodsGoldPct` instead of stocking toward a build.
    pub trade_goods: bool,
    /// Magic power the building adds to its owner's stock each turn (ECO-07, T-071a).
    pub power: i64,
    /// Research points the building adds each turn (ECO-11, T-071a).
    pub research: i64,
    /// The weapon grade a city with this building gives the units it completes (UNT-03, design).
    /// 0: none.
    pub weapon_grade: u8,
    /// Food per farmer when this building is present, replacing the base `farmerFood` if higher
    /// (CTY-03: Beastkeepers' Guild 3). 0 means no override.
    pub farmer_food: i64,
    /// Extra food in tenths per catchment tile of each terrain code (e.g. Fishery `+5` on water).
    pub terrain_food_tenths: BTreeMap<u8, i64>,
}

/// Why a [`CityContent`] could not be built.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CityContentError {
    /// A `ruleConstants` key the city phases need is missing.
    Constant(MissingConstant),
    /// A stat or label was defined twice.
    Rules(RulesError),
}

/// Neutral cities' growth (WLD-43, design): an owner-less city grows at half rate and stops at
/// population `per_level × (d + 1)`, never above `max`. From `ruleConstants`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NeutralGrowth {
    /// The growth points are divided by this (2 for half rate, `neutralGrowthDivisor`).
    pub divisor: i64,
    /// The population cap per difficulty step (`neutralGrowthPerLevel`).
    pub per_level: i64,
    /// The highest population a neutral city grows to (`neutralGrowthMax`).
    pub max: i64,
}

impl NeutralGrowth {
    /// Reads the three constants from a `ruleConstants` table. The divisor must be above zero.
    pub fn from_values(values: &BTreeMap<String, i64>) -> Result<NeutralGrowth, MissingConstant> {
        let get = |key: &'static str| values.get(key).copied().ok_or(MissingConstant(key));
        let divisor = get("neutralGrowthDivisor")?;
        if divisor <= 0 {
            return Err(MissingConstant("neutralGrowthDivisor"));
        }
        Ok(NeutralGrowth {
            divisor,
            per_level: get("neutralGrowthPerLevel")?,
            max: get("neutralGrowthMax")?,
        })
    }

    /// The population a neutral city stops growing at, on difficulty `d` (0 to 4).
    pub fn cap(&self, difficulty: i64) -> i64 {
        self.per_level
            .saturating_mul(difficulty.saturating_add(1))
            .min(self.max)
    }
}

/// Content the city phases read (T-034, design), built by the caller from `ruleConstants` and
/// building records. Nothing here is read from the state: it is the same for every game with the
/// same content.
#[derive(Debug)]
pub struct CityContent {
    /// The stat definitions for production, food, growth and gold, with labels.
    pub rules: Rules,
    pub city: CityConstants,
    pub economy: EconomyConstants,
    /// Growth points (tenths of a citizen) a city needs to gain one citizen.
    pub growth_threshold: i64,
    /// Growth points lost per food of deficit each turn (ECO-06, T-066: growth = deficit × 5).
    pub starvation_scale: i64,
    /// The catchment's shape and excluded flags (CTY-03, T-067).
    pub catchment: CatchmentRules,
    /// Terrain food and special yields by layer code (WLD-06, WLD-09; T-067).
    pub land: Landscape,
    /// Building records by ID.
    pub buildings: BTreeMap<String, BuildingBonus>,
    /// The outpost rolls and the houses an outpost becomes a city at (CTY-02, design).
    pub outpost: OutpostRules,
    /// The Trade Goods build ID, if the content names one.
    pub trade_goods: Option<String>,
    /// Gold per hundred production points while a city builds Trade Goods (`tradeGoodsGoldPct`).
    pub trade_goods_pct: i64,
    /// Race traits by race ID: the worker rate and the Dwarves' doubled gold (CTY-10, ECO-01).
    /// A race not listed has the defaults. Set by [`CityContent::with_races`].
    pub races: BTreeMap<String, RaceTrait>,
    /// The difficulty outpost percentages, by difficulty index (AI-03, design). Empty or missing
    /// for an index means 100. Set by [`CityContent::with_outpost_pcts`].
    pub outpost_pcts: Vec<i64>,
    /// The AI cities' difficulty percentages, by difficulty index (AI-09, T-097b, design). Empty
    /// or missing for an index means 100 everywhere. Set by [`CityContent::with_ai_city_pcts`].
    pub ai_city: Vec<AiCityPcts>,
    /// The unit table's limit and refusal thresholds (SYS-06, design). A full unit build is
    /// dropped and, at the table limit, switches the city to Trade Goods.
    pub unit_capacity: UnitCapacity,
    /// The plane index of Lunarius, where a fortress gets its Lunarius power (ECO-07, design).
    pub lunarius_plane: u8,
    /// Neutral cities' growth (WLD-43, design). `None` means owner-less cities grow like any
    /// other. Set by [`CityContent::with_neutral_growth`].
    pub neutral_growth: Option<NeutralGrowth>,
    /// The trade percentages and the trade cap (ECO-01), from `core:ruleConstants/trade-cap`.
    pub trade: TradeConstants,
    /// The fortress, Grand Magus and Mana Well power numbers (ECO-07, ECO-09, ECO-10, T-825).
    pub power: crate::magic::PowerConstants,
    /// Food per gold at the gold step (`core:ruleConstants/food-surplus`, design). `None`
    /// when the content has no record: then no food pays gold, so test content keeps its results.
    pub food_surplus_per_gold: Option<i64>,
    /// The events phase's numbers (EVT-03, T-102a). `None` when the content has no random-events
    /// record, so the phase is not registered.
    pub events: Option<crate::events::EventRules>,
    /// The healing share constants (`HEAL_PARTS`, `explain_stat` 241), when present in `values`.
    pub heal: Option<crate::healing::HealConstants>,
    /// The AI profile's build data the Grand Vizier plans with (CTY-14, T-099a). `None`: the
    /// phase is not registered. Set by [`CityContent::with_build_profile`].
    pub build_profile: Option<crate::ai_build::BuildProfile>,
    /// The starting experience level index of units built by a building (CTY-17, UNT-04, T-825a):
    /// the record's `startLevel`, by building ID. A building not listed starts its units at level 0
    /// (Recruit), the level their XP then earns. Set by [`CityContent::with_start_levels`].
    pub start_levels: BTreeMap<String, u8>,
    /// Unit records (Fireball/Doom Bolt casters) excluded from mineral unit-cost cuts (WLD-10).
    pub no_mineral_cost_cut: BTreeSet<String>,
    /// Housing percentage rules (`housingSinglePopPct`, `housingSawmillPct`, `housingBuildersHallPct`).
    pub housing: Option<HousingRules>,
}

/// The Housing project's percentage rules (CTY-04), from `ruleConstants`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct HousingRules {
    pub single_pop_pct: i64,
    pub sawmill_pct: i64,
    pub masons_hall_pct: i64,
}

/// The numbers of the outposts phase (CTY-02, design), from `ruleConstants`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct OutpostRules {
    /// Houses at which an outpost becomes a city of population 1.
    pub city_houses: i64,
    /// Sides of the die a growth roll adds houses with: 1 to this many.
    pub growth_die: u32,
    /// Percent chance each turn that an outpost loses houses.
    pub shrink_chance: u32,
    /// Sides of the die a shrink roll removes houses with.
    pub shrink_die: u32,
    /// Growth of a city enchanted with Spring of Life, in percent (CTY-02).
    pub spring_of_life: i64,
    /// Growth of a city under Gaia's Blessing, in percent (CTY-02).
    pub gaias_blessing: i64,
    /// Shrink of a city under Chaos Rift, in percent (CTY-02).
    pub chaos_rift: i64,
    /// Shrink of a city under Famine, in percent (CTY-02).
    pub famine: i64,
    /// Shrink of a city under Pestilence, in percent (CTY-02).
    pub pestilence: i64,
    /// Shrink of a city under Evil Presence, in percent (CTY-02).
    pub evil_presence: i64,
}

impl CityContent {
    /// Builds the content from a `ruleConstants` table, the building records and the terrain and
    /// special yields (`land`).
    pub fn new(
        values: &BTreeMap<String, i64>,
        buildings: Vec<BuildingBonus>,
        land: Landscape,
    ) -> Result<CityContent, CityContentError> {
        let get = |key: &'static str| {
            values
                .get(key)
                .copied()
                .ok_or(CityContentError::Constant(MissingConstant(key)))
        };
        let city = CityConstants::from_values(values).map_err(CityContentError::Constant)?;
        let economy = EconomyConstants::from_values(values).map_err(CityContentError::Constant)?;
        // The per-turn gold cap (ECO-01, T-825a): `cityGoldCap`, or the core limit when the
        // content does not name it, so test content keeps its results.
        let city_gold_cap = values
            .get("cityGoldCap")
            .copied()
            .unwrap_or(crate::economy::DEFAULT_CITY_GOLD_CAP);
        // Terrain gold bonus (ECO-01, T-825a): a square's terrain `goldPct` adds to the city's
        // gold percentage. Read from the terrain records below.
        let growth_threshold = get("growthThreshold")?;
        let starvation_scale = get("starvationScale")?;
        let catchment = CatchmentRules::from_values(values).map_err(CityContentError::Constant)?;
        let trade_goods_pct = get("tradeGoodsGoldPct")?;
        let unit_capacity =
            UnitCapacity::from_values(values).map_err(CityContentError::Constant)?;
        let mut rules = Rules::new();
        crate::city::define_city_stats(&mut rules, &city).map_err(CityContentError::Rules)?;
        define_economy_stats(&mut rules, city_gold_cap).map_err(CityContentError::Rules)?;
        define_rebel_stat(&mut rules, economy.rebel_rounding).map_err(CityContentError::Rules)?;
        crate::magic::define_power_stats(&mut rules).map_err(CityContentError::Rules)?;
        crate::outpost::define_outpost_stats(&mut rules).map_err(CityContentError::Rules)?;
        rules
            .define_label(
                crate::city_enchant::ENCHANTMENT,
                I18nKey("core:city.enchantment".into()),
            )
            .map_err(CityContentError::Rules)?;
        let outpost = OutpostRules {
            city_houses: get("outpostCityHouses")?,
            growth_die: u32::try_from(get("outpostGrowthDie")?)
                .map_err(|_| CityContentError::Constant(MissingConstant("outpostGrowthDie")))?,
            shrink_chance: u32::try_from(get("outpostShrinkChance")?)
                .map_err(|_| CityContentError::Constant(MissingConstant("outpostShrinkChance")))?,
            shrink_die: u32::try_from(get("outpostShrinkDie")?)
                .map_err(|_| CityContentError::Constant(MissingConstant("outpostShrinkDie")))?,
            spring_of_life: get("outpostStreamOfLife")?,
            gaias_blessing: get("outpostGaiasBlessing")?,
            chaos_rift: get("outpostChaosRift")?,
            famine: get("outpostFamine")?,
            pestilence: get("outpostPestilence")?,
            evil_presence: get("outpostEvilPresence")?,
        };
        let mut table = BTreeMap::new();
        let mut trade_goods = None;
        for bonus in buildings {
            rules
                .define_label(bonus.content, I18nKey(bonus.id.clone()))
                .map_err(CityContentError::Rules)?;
            if bonus.trade_goods && trade_goods.is_none() {
                trade_goods = Some(bonus.id.clone());
            }
            table.insert(bonus.id.clone(), bonus);
        }
        Ok(CityContent {
            rules,
            city,
            economy,
            growth_threshold,
            starvation_scale,
            catchment,
            land,
            buildings: table,
            outpost,
            trade_goods,
            trade_goods_pct,
            races: BTreeMap::new(),
            outpost_pcts: Vec::new(),
            ai_city: Vec::new(),
            unit_capacity,
            lunarius_plane: LUNARIUS_PLANE,
            neutral_growth: None,
            trade: TradeConstants::from_values(values),
            power: crate::magic::PowerConstants::from_values(values),
            food_surplus_per_gold: values.get("foodSurplusPerGold").copied().filter(|v| *v > 0),
            events: crate::events::EventRules::from_values(values),
            heal: crate::healing::HealConstants::from_values(values).ok(),
            build_profile: None,
            start_levels: BTreeMap::new(),
            no_mineral_cost_cut: BTreeSet::new(),
            housing: match (
                values.get("housingSinglePopPct"),
                values.get("housingSawmillPct"),
                values.get("housingBuildersHallPct"),
            ) {
                (Some(&single_pop_pct), Some(&sawmill_pct), Some(&masons_hall_pct)) => {
                    Some(HousingRules {
                        single_pop_pct,
                        sawmill_pct,
                        masons_hall_pct,
                    })
                }
                _ => None,
            },
        })
    }

    /// Sets the `event` types the events phase picks from (EVT-04, T-102b). Ignored when the
    /// content has no random-events record.
    pub fn with_event_types(mut self, types: Vec<crate::event_pick::EventType>) -> CityContent {
        self.events = self.events.map(|e| e.with_types(types));
        self
    }

    /// Sets the race traits the city phases read, from the race records.
    pub fn with_races(mut self, races: BTreeMap<String, RaceTrait>) -> CityContent {
        self.races = races;
        self
    }

    /// Sets the difficulty outpost percentages by difficulty index (AI-03, design), from the
    /// difficulty records.
    pub fn with_outpost_pcts(mut self, pcts: Vec<i64>) -> CityContent {
        self.outpost_pcts = pcts;
        self
    }

    /// Sets the AI cities' difficulty percentages by difficulty index (AI-09, T-097b), from the
    /// difficulty records' `aiCity` blocks.
    pub fn with_ai_city_pcts(mut self, pcts: Vec<AiCityPcts>) -> CityContent {
        self.ai_city = pcts;
        self
    }

    /// Sets unit records (Fireball/Doom Bolt casters) excluded from mineral unit-cost cuts (WLD-10).
    pub fn with_no_mineral_cost_cut(mut self, units: BTreeSet<String>) -> CityContent {
        self.no_mineral_cost_cut = units;
        self
    }

    /// The percentages `owner`'s cities take at the game's difficulty (AI-09): the AI wizard's row,
    /// 100 everywhere for the human and for neutral cities.
    pub(crate) fn ai_pcts(&self, state: &GameState, owner: Option<WizardId>) -> AiCityPcts {
        pcts_for(state, &self.ai_city, owner)
    }

    /// The food stats' context for a city (CTY-03, T-097b): the city's own terms, then an AI
    /// owner's difficulty terms: the food it makes scaled by the food percentage (as a source of
    /// its own on produced and net food) and the growth points by the population growth percentage.
    pub(crate) fn food_ctx(
        &self,
        state: &GameState,
        id: CityId,
        city: &City,
        facts: &CityFacts,
        bonuses: &CityBonuses,
    ) -> StatCtx {
        let mut city_constants = self.city.clone();
        city_constants.farmer_food = city_constants.farmer_food.max(bonuses.farmer_food);
        let mut ctx =
            crate::city_enchant::food_base(state, id, &self.rules, &city_constants, facts, bonuses);
        let pcts = self.ai_pcts(state, city_owner(city));
        if pcts.food != 100 {
            let made = i64::from(facts.farmers) * city_constants.farmer_food;
            let extra = scale_city(state, made, pcts.food) - made;
            ctx.modifiers
                .push(flat(FOOD_PRODUCED, AI_DIFFICULTY, extra));
            ctx.modifiers.push(flat(FOOD_NET, AI_DIFFICULTY, extra));
        }
        ctx.modifiers.extend(ai_terms(GROWTH, pcts.pop_growth));
        ctx
    }

    /// Sets the build data of the Grand Vizier (CTY-14, T-099a), from the AI profile's `build` block.
    pub fn with_build_profile(mut self, profile: crate::ai_build::BuildProfile) -> CityContent {
        self.build_profile = Some(profile);
        self
    }

    /// Sets the neutral cities' growth (WLD-43, design), from the `neutralGrowth*` constants.
    pub fn with_neutral_growth(mut self, growth: NeutralGrowth) -> CityContent {
        self.neutral_growth = Some(growth);
        self
    }

    /// Sets the starting weapon grade of units built by a building (CTY-17, T-825a), from the
    /// building and spell records' `startLevel`. A building not listed starts its units at grade 0.
    pub fn with_start_levels(mut self, levels: BTreeMap<String, u8>) -> CityContent {
        self.start_levels = levels;
        self
    }

    /// The starting weapon grade of a unit built by `building` (CTY-17, T-825a): the record's
    /// `startLevel`, or 0 when the building does not name one.
    pub fn start_level(&self, building: &str) -> u8 {
        self.start_levels.get(building).copied().unwrap_or(0)
    }
}

/// The traits of a race the city phases read: its worker rate (CTY-10, `None` for the default)
/// and whether its tax and mineral gold double (ECO-01, Dwarves).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct RaceTrait {
    pub production: Option<i64>,
    pub double_gold: bool,
    /// The race's outpost growth, in percent (CTY-02). Zero for none.
    pub outpost_growth: i64,
    /// The race's trade gold in percent (ECO-01, Steppefolk 50), counted in the trade cap. Zero for
    /// none.
    pub trade_gold: i64,
    /// The race's city growth modifier (CTY-04: e.g. Clansfolk +2, Trolls -2 in pre-scale units).
    pub growth: i64,
}

/// The trait of the city's race. A city with no race, or a race not in the content, has the
/// defaults.
pub(crate) fn city_race(city: &City, c: &CityContent) -> RaceTrait {
    match city.c.get(crate::world_mapgen::RACE_KEY) {
        Some(Value::Text(id)) => c.races.get(id).copied().unwrap_or_default(),
        _ => RaceTrait::default(),
    }
}

/// The worker rate of a city (CTY-10): its race's rate, or the default from `ruleConstants`.
pub(crate) fn city_worker(city: &City, c: &CityContent) -> Bonus {
    Bonus {
        content: WORKERS,
        value: city_race(city, c)
            .production
            .unwrap_or(c.economy.worker_production),
    }
}

/// The production percentages of a city: its buildings and the terrain of its catchment, which
/// add in one group (design, CTY-10).
fn production_percents(bonuses: &CityBonuses, reading: &Reading) -> Vec<Bonus> {
    let mut pct = bonuses.production.clone();
    if reading.production_pct != 0 {
        pct.push(Bonus {
            content: TERRAIN_PRODUCTION,
            value: reading.production_pct,
        });
    }
    pct
}

/// The gold percentages of a city (ECO-01): the trade percent (`trade`, from the map and the
/// cities), capped at three times the population before the buildings join, then the buildings'
/// percentages.
fn gold_percents(
    facts: &CityFacts,
    bonuses: &CityBonuses,
    trade: &[Bonus],
    cap_pct: i64,
) -> Vec<Bonus> {
    let mut pct: Vec<Bonus> = capped_trade(facts.population, cap_pct, trade)
        .into_iter()
        .collect();
    pct.extend(bonuses.gold.iter().cloned());
    pct
}

/// Whether the city is building Trade Goods.
fn builds_trade_goods(city: &City, c: &CityContent) -> bool {
    match (city.c.get(BUILD), &c.trade_goods) {
        (Some(Value::Text(item)), Some(trade)) => item == trade,
        _ => false,
    }
}

/// The production of a city as a stat context (CTY-10): the workers at the race's rate, the
/// farmers, and the percentages of its buildings and terrain.
pub(crate) fn city_production_ctx(
    state: &GameState,
    id: CityId,
    city: &City,
    facts: &CityFacts,
    reading: &Reading,
    c: &CityContent,
) -> StatCtx {
    let bonuses = city_bonuses(state, id, city, c);
    let mut ctx = production_ctx(
        facts,
        &c.economy,
        city_worker(city, c),
        &production_percents(&bonuses, reading),
    );
    crate::city_enchant::halve_production(state, id, &c.rules, &mut ctx);
    // An AI owner's difficulty percentage (AI-09, T-097b): a term after the buildings' shares.
    ctx.modifiers.extend(ai_terms(
        PRODUCTION,
        c.ai_pcts(state, city_owner(city)).production,
    ));
    ctx
}

/// The unit production cost reduction percent of a city as a stat context (WLD-10).
pub(crate) fn city_unit_cost_ctx(
    state: &GameState,
    id: CityId,
    city: &City,
    reading: &Reading,
    c: &CityContent,
) -> StatCtx {
    let bonuses = city_bonuses(state, id, city, c);
    let race = city_race(city, c);
    unit_cost_reduction_ctx(
        state,
        &reading.unit_cost_squares,
        race.double_gold,
        bonuses.special_pct,
    )
}

/// The gold of a city as a stat context (ECO-01): the tax term (Dwarves doubled before the
/// percentages), the minerals, the percentages, and the Trade Goods gold after them. The total is
/// clamped to the cap. Read by the gold phase and the panel, so both show the same sources.
pub(crate) fn city_gold_ctx(
    state: &GameState,
    id: CityId,
    city: &City,
    owner: WizardId,
    facts: &CityFacts,
    reading: &Reading,
    c: &CityContent,
) -> StatCtx {
    let bonuses = city_bonuses(state, id, city, c);
    let race = city_race(city, c);
    let rate = tax_rate(state, owner, &c.economy);
    let minerals = mineral_gold_for(&reading.minerals, bonuses.special_pct, race.double_gold);
    let trade = trade_sources(state, city, c);
    // Terrain gold (ECO-01, T-825a): the catchment's River/Shore percent joins the tax base.
    let terrain_pct = crate::economy::terrain_gold_pct(reading);
    let mut percents = gold_percents(facts, &bonuses, &trade, c.trade.cap_per_citizen_pct);
    if terrain_pct != 0 {
        percents.push(crate::city::Bonus {
            content: crate::economy::TERRAIN_PRODUCTION,
            value: terrain_pct,
        });
    }
    let tax = gold_ctx_with_minerals(facts, rate, minerals, race.double_gold, &percents);
    let production = c
        .rules
        .stat(
            PRODUCTION,
            &city_production_ctx(state, id, city, facts, reading, c),
        )
        .to_int(Rounding::Trunc);
    let trade_goods = if builds_trade_goods(city, c) {
        trade_goods_gold(production, c.trade_goods_pct)
    } else {
        0
    };
    let total = gold_total_ctx(&c.rules, &tax, trade_goods);
    let food_gold = food_term(state, id, city, facts, &bonuses, c);
    let mut ctx = StatCtx::default();
    ctx.modifiers.extend(tax.modifiers);
    ctx.modifiers.extend(total.modifiers);
    ctx.modifiers
        .extend(food_surplus_gold_ctx(food_gold).modifiers);
    // An AI owner's gold percentage (AI-09, T-097b) scales the whole total, Trade Goods gold included.
    ctx.modifiers
        .extend(ai_terms(GOLD_TOTAL, c.ai_pcts(state, Some(owner)).gold));
    ctx
}

/// The food-to-gold term of a city (ECO-01, design): its food surplus over the citizens' food,
/// divided by the content's `foodSurplusPerGold`, rounded down for this city. Zero without the
/// record. The food is the produced food stat, read with the same context as the food phase.
fn food_term(
    state: &GameState,
    id: CityId,
    city: &City,
    facts: &CityFacts,
    bonuses: &CityBonuses,
    c: &CityContent,
) -> i64 {
    let Some(per_gold) = c.food_surplus_per_gold else {
        return 0;
    };
    let food = c
        .rules
        .stat(FOOD_PRODUCED, &c.food_ctx(state, id, city, facts, bonuses));
    food_surplus_gold(
        food.to_int(Rounding::Trunc),
        i64::from(facts.population),
        c.city.citizen_food,
        per_gold,
    )
}

/// Whether the global enchantment that grants Chaos Channels to newly built units is active for
/// `owner` (Doom Mastery).
pub fn chaos_channels_global_active(s: &GameState, owner: WizardId) -> bool {
    mysteries_core::enchant::world_sum_by(s, owner, "global:doomMastery") > 0
        || s.enchantments.iter().any(|(_, e)| {
            e.target == TargetRef::World
                && e.caster == owner
                && e.record == "core:spell/doom-mastery"
        })
}

/// Installs the city phases on `state`. Call it with the same content as the ruleset
/// wiring; a pipeline that names [`GOLD`] or [`CITIES`] needs it before it runs.
pub fn install_city_phases(state: &mut GameState, content: CityContent) {
    let content = Arc::new(content);
    let gold = Arc::clone(&content);
    let cities = Arc::clone(&content);
    let outposts = Arc::clone(&content);
    let minimum = Arc::clone(&content);
    let events = content.events.clone();
    let vizier = content.build_profile.clone();
    let strength_content = Arc::clone(&content);
    let max_content = Arc::clone(&content);
    state
        .city_rules_mut()
        .set_farmers_minimum(Arc::new(move |s, city| {
            let bonus = building_food_bonus(s, city, &minimum);
            let mut city_constants = minimum.city.clone();
            city_constants.farmer_food = city_constants
                .farmer_food
                .max(building_farmer_food(s, city, &minimum));
            farmers_needed_with_bonus(s, city, &city_constants, bonus)
        }));
    state
        .city_rules_mut()
        .set_farmers_maximum(Arc::new(move |s, city| {
            city_rebels(s, city, &max_content).map_or(u32::MAX, |(facts, _, _)| {
                facts.population.saturating_sub(facts.rebels)
            })
        }));
    let rules = state.phase_rules_mut();
    rules.register_events(GOLD, move |tx| gold_phase(tx, &gold));
    rules.register_events(CITIES, move |tx| cities_phase(tx, &cities));
    rules.register_events(OUTPOSTS, move |tx| outposts_phase(tx, &outposts));
    // Nightshade (WLD-09, T-825a): the real rule replaces the placeholder registered by
    // [`register`], so a city's Nightshade square auto-dispels its curses each turn.
    let nightshade = Arc::clone(&content);
    rules.register_events("core:nightshade", move |tx| {
        nightshade_phase(tx, &nightshade)
    });
    if let Some(profile) = vizier {
        let vizier_content = Arc::clone(&content);
        rules.register_events(crate::ai_build::GRAND_VIZIER, move |tx| {
            crate::ai_build::grand_vizier_phase(tx, &profile, &vizier_content)
        });
    }
    if let Some(events) = events {
        let strength: crate::events::Strength =
            Arc::new(move |s, w| crate::events::astrologer_total(s, w, &strength_content));
        crate::events::register(rules, events, strength);
    }
    crate::history::register(rules, Arc::clone(&content));
    crate::magic::register(rules, Arc::clone(&content));
}

impl CityContent {
    /// The difficulty percentage an outpost's growth takes (AI-03, design): the game's
    /// difficulty row, for the owner's profile, with the core flag for the human's outposts.
    fn difficulty_pct(&self, state: &GameState, row: &City) -> i64 {
        let profile = city_owner(row)
            .and_then(|owner| state.wizards.get(&owner))
            .map(|wizard| wizard.rule_profile);
        let game = &state.meta().game_options;
        let index = match game.get(DIFFICULTY_OPTION) {
            Some(OptionValue::Int(i)) => usize::try_from(*i).ok(),
            _ => Some(0),
        };
        let table = index
            .and_then(|i| self.outpost_pcts.get(i))
            .copied()
            .unwrap_or(100);
        difficulty_pct(profile, false, table)
    }

    /// The growth and shrink chances of an outpost, in percent (CTY-02), from its catchment, race
    /// and enchantments. `None` if the city or its catchment is missing.
    pub fn outpost_chances(
        &self,
        state: &GameState,
        city: CityId,
        enchanted: OutpostEnchantments,
    ) -> Option<(i64, i64)> {
        let row = state.cities.get(&city)?;
        let reading = catchment::read(state, city, &self.catchment, &self.land)?;
        let facts = OutpostFacts {
            city: city.0,
            half_food: reading.half_food,
            mineral_squares: reading.mineral_squares.clone(),
            race_growth: city_race(row, self).outpost_growth,
            difficulty_pct: self.difficulty_pct(state, row),
        };
        let growth = growth_ctx_with(&self.outpost, &facts, enchanted, wrong_square(state));
        let shrink = shrink_ctx(&self.outpost, enchanted);
        let rules = &self.rules;
        Some((
            rules.stat(OUTPOST_GROWTH, &growth).to_int(Rounding::Trunc),
            rules.stat(OUTPOST_SHRINK, &shrink).to_int(Rounding::Trunc),
        ))
    }

    /// A city's facts and catchment reading, from the state (T-067). `None` if the city is absent
    /// or its components are not whole numbers.
    pub(crate) fn read(&self, state: &GameState, city: CityId) -> Option<(CityFacts, Reading)> {
        let reading = catchment::read(state, city, &self.catchment, &self.land)?;
        let facts = CityFacts::read(state, city, &reading)?;
        Some((facts, reading))
    }
}

/// Bonuses from the buildings in a city, by the kind of effect.
pub(crate) struct CityBonuses {
    pub(crate) production: Vec<Bonus>,
    pub(crate) gold: Vec<Bonus>,
    pub(crate) growth: Vec<Bonus>,
    pub(crate) food: Vec<Bonus>,
    pub(crate) max_size: Vec<Bonus>,
    pub(crate) housing_pct: i64,
    pub(crate) relief: Vec<Bonus>,
    /// Percent added to the city's special yields, the sum over its buildings (WLD-10).
    pub(crate) special_pct: i64,
    /// Highest `farmer_food` override among the city's buildings (CTY-03: Beastkeepers' Guild 3).
    pub(crate) farmer_food: i64,
}

fn building_food_bonus(state: &GameState, city: CityId, content: &CityContent) -> i64 {
    let Some(row) = state.cities.get(&city) else {
        return 0;
    };
    let Some(Value::List(list)) = row.c.get(BUILDINGS) else {
        return 0;
    };
    list.iter()
        .filter_map(|item| match item {
            Value::Text(id) => content.buildings.get(id).map(|b| b.food),
            _ => None,
        })
        .sum()
}

fn building_farmer_food(state: &GameState, city: CityId, content: &CityContent) -> i64 {
    let Some(row) = state.cities.get(&city) else {
        return 0;
    };
    let Some(Value::List(list)) = row.c.get(BUILDINGS) else {
        return 0;
    };
    list.iter()
        .filter_map(|item| match item {
            Value::Text(id) => content.buildings.get(id).map(|b| b.farmer_food),
            _ => None,
        })
        .max()
        .unwrap_or(0)
}

pub(crate) fn city_bonuses(
    state: &GameState,
    id: CityId,
    city: &City,
    content: &CityContent,
) -> CityBonuses {
    city_bonuses_with_reading(state, id, city, content, None)
}

pub(crate) fn city_bonuses_with_reading(
    state: &GameState,
    id: CityId,
    city: &City,
    content: &CityContent,
    cached_reading: Option<&Reading>,
) -> CityBonuses {
    let mut out = CityBonuses {
        production: Vec::new(),
        gold: Vec::new(),
        growth: Vec::new(),
        food: Vec::new(),
        max_size: Vec::new(),
        housing_pct: 0,
        relief: Vec::new(),
        special_pct: 0,
        farmer_food: 0,
    };
    crate::city_enchant::add_bonuses(state, id, city, &mut out);
    let race_growth = city_race(city, content).growth;
    if race_growth != 0 {
        out.growth.push(Bonus {
            content: crate::city::RACE_GROWTH,
            value: race_growth,
        });
    }
    if let Some(Value::Text(active)) = city.c.get(BUILD) {
        if state
            .ruleset()
            .builds
            .get(active)
            .is_some_and(|spec| spec.special)
        {
            if let Some(b) = content.buildings.get(active) {
                if b.housing {
                    if let Some(h) = content.housing {
                        let pop = city_int(city, POPULATION).unwrap_or(0);
                        let farmers = city_int(city, FARMERS).unwrap_or(0);
                        let workers = (pop - farmers).max(0);
                        let mut pct = if pop == 1 {
                            h.single_pop_pct
                        } else if pop > 1 {
                            workers * 100 / pop
                        } else {
                            0
                        };
                        if let Some(Value::List(list)) = city.c.get(BUILDINGS) {
                            for item in list {
                                if let Value::Text(bid) = item {
                                    if bid == "core:building/sawmill" {
                                        pct += h.sawmill_pct;
                                    } else if bid == "core:building/masons-hall" {
                                        pct += h.masons_hall_pct;
                                    }
                                }
                            }
                        }
                        out.housing_pct = pct;
                    } else if b.growth != 0 {
                        out.growth.push(Bonus {
                            content: b.content,
                            value: b.growth,
                        });
                    }
                } else if !b.trade_goods && b.growth != 0 {
                    out.growth.push(Bonus {
                        content: b.content,
                        value: b.growth,
                    });
                }
            }
        }
    }
    let Some(Value::List(list)) = city.c.get(BUILDINGS) else {
        return out;
    };
    let no_relief = crate::city_enchant::relief_blocked(state, id, city);
    let mut religious_relief = 0i64;
    let mut reading_food: Option<(i64, BTreeMap<u8, i64>)> = None;
    for item in list {
        let Value::Text(bid) = item else { continue };
        let Some(b) = content.buildings.get(bid) else {
            continue;
        };
        if b.production_pct != 0 {
            out.production.push(Bonus {
                content: b.content,
                value: b.production_pct,
            });
        }
        if b.gold_pct != 0 {
            out.gold.push(Bonus {
                content: b.content,
                value: b.gold_pct,
            });
        }
        if b.growth != 0 {
            out.growth.push(Bonus {
                content: b.content,
                value: b.growth,
            });
        }
        if b.food != 0 {
            out.food.push(Bonus {
                content: b.content,
                value: b.food,
            });
        }
        if b.max_size != 0 {
            out.max_size.push(Bonus {
                content: b.content,
                value: b.max_size,
            });
        }
        if !b.terrain_food_tenths.is_empty() {
            if reading_food.is_none() {
                if let Some(r) = cached_reading {
                    reading_food = Some((r.food_twentieths, r.terrain_weights.clone()));
                } else if let Some(r) =
                    catchment::read(state, id, &content.catchment, &content.land)
                {
                    reading_food = Some((r.food_twentieths, r.terrain_weights));
                }
            }
            if let Some((ref mut food_tw, ref weights)) = reading_food {
                let extra_tw: i64 = b
                    .terrain_food_tenths
                    .iter()
                    .map(|(code, tenths)| weights.get(code).copied().unwrap_or(0) * tenths)
                    .sum();
                if extra_tw != 0 {
                    let before = *food_tw / 40;
                    *food_tw += extra_tw;
                    let delta = *food_tw / 40 - before;
                    if delta != 0 {
                        out.max_size.push(Bonus {
                            content: b.content,
                            value: delta,
                        });
                    }
                }
            }
        }
        if b.rebel_relief != 0 && !(no_relief && crate::magic::is_religious(id_text(item))) {
            out.relief.push(Bonus {
                content: b.content,
                value: b.rebel_relief,
            });
            if crate::magic::is_religious(id_text(item)) {
                religious_relief += b.rebel_relief;
            }
        }
        out.special_pct += b.special_pct;
        if b.farmer_food > out.farmer_food {
            out.farmer_food = b.farmer_food;
        }
    }
    if religious_relief > 0 {
        let divine = city_owner(city)
            .and_then(|o| state.wizards.get(&o))
            .is_some_and(|w| {
                matches!(
                    w.options.get(crate::magic::SACRED_BOON_WIZARD_TRAIT),
                    Some(OptionValue::Bool(true))
                ) || matches!(
                    w.options.get(crate::magic::DARK_PACT_WIZARD_TRAIT),
                    Some(OptionValue::Bool(true))
                )
            });
        if divine && religious_relief / 2 > 0 {
            out.relief.push(Bonus {
                content: crate::magic::SACRED_BOON,
                value: religious_relief / 2,
            });
        }
    }
    out
}

/// Effective build cost for `item` in `city`, applying Iron/Coal mineral cuts for eligible units.
pub(crate) fn build_cost(
    state: &GameState,
    city: &City,
    item: &str,
    spec: &mysteries_core::ruleset::Build,
    reading: &Reading,
    bonuses: &CityBonuses,
    c: &CityContent,
) -> i64 {
    let race = city_race(city, c);
    effective_unit_cost(
        state,
        item,
        spec,
        &reading.unit_cost_squares,
        bonuses.special_pct,
        race.double_gold,
        &c.no_mineral_cost_cut,
    )
}

/// What each of `items` costs in `city` now, minerals and all, in the order asked: the price the
/// cities phase charges. An unknown item costs nothing.
pub fn item_costs(state: &GameState, id: CityId, items: &[String], c: &CityContent) -> Vec<i64> {
    let (Some(city), Some((_, reading, _))) = (state.cities.get(&id), city_rebels(state, id, c))
    else {
        return alloc::vec![0; items.len()];
    };
    let bonuses = city_bonuses_with_reading(state, id, city, c, Some(&reading));
    items
        .iter()
        .map(|item| {
            state.ruleset().builds.get(item).map_or(0, |spec| {
                build_cost(state, city, item, spec, &reading, &bonuses, c)
            })
        })
        .collect()
}

/// A city's facts, its catchment reading and its rebels (CTY-07, CTY-08), with the rebel modifiers
/// that make them. The tax rate is the owner's; an unowned city reads the default. Production, tax
/// and the panel read the facts, and the explain trace reads the modifiers.
pub(crate) fn city_rebels(
    state: &GameState,
    id: CityId,
    c: &CityContent,
) -> Option<(CityFacts, Reading, mysteries_rules::StatCtx)> {
    let (mut facts, reading) = c.read(state, id)?;
    let city = state.cities.get(&id)?;
    let rate = match city_owner(city) {
        Some(owner) => tax_rate(state, owner, &c.economy),
        None => default_tax_rate(&c.economy),
    };
    let mut input = RebelInputs {
        rate: Some(rate),
        racial_pct: 0,
        unrest_pct: Vec::new(),
        flat: Vec::new(),
        relief: Vec::new(),
        no_unrest: None,
    };
    crate::city_enchant::rebel_inputs(
        state,
        id,
        city,
        &mut input,
        city_bonuses_with_reading(state, id, city, c, Some(&reading)).relief,
    );
    let ctx = rebels_ctx(&facts, &c.economy, &input);
    facts.rebels = rebels_count(&c.rules, &ctx);
    Some((facts, reading, ctx))
}

/// A whole-number component of a city, or `None`.
pub(crate) fn city_int(city: &City, key: &str) -> Option<i64> {
    match city.c.get(key)? {
        Value::Int(n) => Some(*n),
        _ => None,
    }
}

/// The owner of a city, if it has one.
pub(crate) fn city_owner(city: &City) -> Option<WizardId> {
    let n = city_int(city, OWNER)?;
    u32::try_from(n).ok().map(WizardId)
}

/// The game's difficulty index (the `core:option/difficulty` game option, 0 when absent), as
/// the neutral cities' cap reads it (WLD-43).
fn difficulty(state: &GameState) -> i64 {
    match state.meta().game_options.get(DIFFICULTY_OPTION) {
        Some(OptionValue::Int(i)) => *i,
        _ => 0,
    }
}

/// The wizards in the order a wizard-by-wizard phase processes them. Ascending ID order
/// unless the ruleset rotates seats (`Ruleset::seat_rotation`, simultaneous turns). Then the IDs
/// are shuffled (Fisher-Yates) with rolls from the phase's own stream, `seatOrder:<phase>`, keyed
/// 0. That is one stream per phase that advances across turns, so state holds one stream row per
/// phase rather than one per turn (T-161). The rolls are stored state, so the order is the same
/// on replay.
pub(crate) fn wizard_order(tx: &mut Tx, phase: &str) -> Vec<WizardId> {
    // A turn-skip global (Time Stop, T-084b) leaves its caster's rivals out of every per-wizard phase.
    let mut ids: Vec<WizardId> = tx
        .state()
        .wizards
        .iter()
        .map(|(id, _)| *id)
        .filter(|id| !crate::turn_skip::skips(tx.state(), *id))
        .collect();
    if !tx.state().ruleset().seat_rotation {
        return ids;
    }
    let stream = alloc::format!("seatOrder:{phase}");
    for i in (1..ids.len()).rev() {
        let sides = u32::try_from(i + 1).unwrap_or(u32::MAX);
        let j = usize::try_from(tx.draw_die(&stream, 0, sides))
            .unwrap_or(1)
            .saturating_sub(1)
            .min(i);
        ids.swap(i, j);
    }
    ids
}

/// Each city's tax goes into its owner's reserve, in ascending city order (ECO-01, T-034). The
/// tax rate is the owner's (`tax_rate`); a city with no owner pays nothing. The reserves are
/// credited in the order of `wizard_order`.
fn gold_phase(tx: &mut Tx, c: &CityContent) -> Result<PhaseEvents, Reject> {
    let state = tx.state();
    let mut income: BTreeMap<WizardId, i64> = BTreeMap::new();
    for (id, city) in state.cities.iter() {
        let Some(owner) = city_owner(city) else {
            continue;
        };
        let Some((facts, reading, _)) = city_rebels(state, *id, c) else {
            continue;
        };
        let ctx = city_gold_ctx(state, *id, city, owner, &facts, &reading, c);
        let total = c.rules.stat(GOLD_TOTAL, &ctx).to_int(Rounding::Trunc);
        let slot = income.entry(owner).or_insert(0);
        *slot = slot.checked_add(total).ok_or(Reject::Overflow)?;
    }
    let order = wizard_order(tx, "gold");
    let mut credits: Vec<(WizardId, i64)> = income.into_iter().collect();
    credits.sort_by_key(|(w, _)| order.iter().position(|o| o == w).unwrap_or(usize::MAX));
    for (wizard, gold) in credits {
        let current = tx
            .state()
            .wizards
            .get(&wizard)
            .map(|w| w.gold)
            .unwrap_or_default();
        let next = current.checked_add(gold).ok_or(Reject::Overflow)?;
        if !WizardWriter::new(tx, wizard).set_gold(next) {
            continue;
        }
    }
    Ok(Vec::new())
}

/// The components of a unit of record `item` that `city` completes: its type and plane, the city's
/// weapon grade and start level, and Chaos Channels. The build panel shows the unit from the same
/// components.
pub fn city_unit(
    state: &GameState,
    id: CityId,
    owner: Option<WizardId>,
    item: &str,
    c: &CityContent,
) -> mysteries_core::state::Components {
    let mut c_unit = mysteries_core::state::Components::new();
    c_unit.insert(UNIT_TYPE.to_string(), Value::Text(item.to_string()));
    if let Some(plane_val) = state
        .cities
        .get(&id)
        .and_then(|city| city.c.get(mysteries_core::units::PLANE))
        .cloned()
    {
        c_unit.insert(mysteries_core::units::PLANE.to_string(), plane_val);
    }
    // The weapon grade is fixed at creation; Normal writes no component.
    let grade = weapons::city_grade(state, id, owner, c);
    if grade > 0 {
        c_unit.insert(
            weapons::WEAPON_GRADE.to_string(),
            Value::Int(i64::from(grade)),
        );
    }
    // A building's `startLevel` (CTY-17, UNT-04, T-825a): the experience level index
    // the unit starts at, independent of its weapon grade. Fighters' Guild gives 1
    // (Regular), War College gives 2 (Veteran), Altar of Battle gives 3 (Elite). Absent
    // or 0 leaves the level to XP.
    let start_level = city_start_level(state, id, c);
    if start_level > 0 {
        c_unit.insert(
            crate::experience::LEVEL.to_string(),
            Value::Int(i64::from(start_level)),
        );
    }
    // Chaos Channels (`core.chaos-channels-trigger`): standard `core rule` checks
    // Chaos Surge; fixed/spec checks Doom Mastery (T-812c, T-826b).
    let normal = !state.ruleset().unit_realms.contains_key(item);
    if normal && owner.is_some_and(|o| chaos_channels_global_active(state, o)) {
        c_unit.insert(
            crate::combat_effects::DEMON_SKIN_KEY.to_string(),
            Value::Bool(true),
        );
    }
    c_unit
}

/// Picks the tile where a newly built city unit spawns: the city's own tile if fewer than
/// `max_stack` non-cargo units stand there, otherwise the first passable, uncontested adjacent tile
/// with room. Returns `None` if both the city tile and every adjacent tile are full or blocked.
fn city_unit_spawn_tile(
    state: &GameState,
    center: mysteries_map::TileRef,
    owner: Option<WizardId>,
    c_unit: &mysteries_core::state::Components,
) -> Option<mysteries_map::TileRef> {
    let max_stack = usize::from(state.ruleset().max_stack);
    let on_tile = |tile: mysteries_map::TileRef| -> usize {
        state
            .units
            .iter()
            .filter(|(_, u)| {
                mysteries_core::units::tile_of(u) == tile
                    && mysteries_core::transport::transported_by(u).is_none()
            })
            .count()
    };
    if max_stack == 0 || on_tile(center) < max_stack {
        return Some(center);
    }
    let probe = Unit {
        x: center.x,
        y: center.y,
        c: c_unit.clone(),
        owner,
        moves_left: 0,
    };
    let move_profile = mysteries_core::transport::profile_of(state, &probe);
    let has_profile = state.ruleset().move_costs.has_profile(move_profile);
    for adj in state.map.neighbours(center) {
        if has_profile && mysteries_core::units::move_cost(state, move_profile, adj).is_none() {
            continue;
        }
        if on_tile(adj) >= max_stack {
            continue;
        }
        if state
            .units
            .iter()
            .any(|(_, u)| mysteries_core::units::tile_of(u) == adj && u.owner != owner)
        {
            continue;
        }
        if state.cities.iter().any(|(cid, _)| {
            mysteries_core::cities::city_tile(state, cid.0) == Some(adj)
                && mysteries_core::cities::owner_of(state, cid.0) != owner
        }) {
            continue;
        }
        if state.battles.iter().any(|(_, b)| b.site == adj) {
            continue;
        }
        return Some(adj);
    }
    None
}

/// The cities phase, in ascending city order (T-034):
/// 1. production is added to the city's stock;
/// 2. food surplus adds growth points, and a full threshold adds one citizen (CTY-04, ECO-06);
/// 3. a build whose cost the stock covers completes: a building joins the city's list, a unit
///    appears in the city and costs its population (CTY-05, design). A city that a unit leaves
///    at zero population is destroyed after the unit is built; a wizard's fortress city does not
///    build the unit at all (its build stays set). Its effects count from the next turn, since
///    this turn's production and growth were computed before it.
fn cities_phase(tx: &mut Tx, c: &CityContent) -> Result<PhaseEvents, Reject> {
    let mut events: PhaseEvents = Vec::new();
    let ids: Vec<CityId> = tx.state().cities.iter().map(|(id, _)| *id).collect();
    for id in ids {
        let state = tx.state();
        let Some(city) = state.cities.get(&id) else {
            continue;
        };
        // A city under an active battle does not advance production/growth or spawn units into
        // the besieged tile while the battle is pending (Round 9 #3).
        let city_tile = mysteries_core::cities::city_tile(state, id.0);
        if state.battles.iter().any(|(_, b)| Some(b.site) == city_tile) {
            continue;
        }
        // A rival's city is not processed while a turn-skip global is live (T-084b).
        if city_owner(city).is_some_and(|owner| crate::turn_skip::skips(state, owner)) {
            continue;
        }
        let Some((facts, reading, _)) = city_rebels(state, id, c) else {
            continue;
        };
        let bonuses = city_bonuses_with_reading(state, id, city, c, Some(&reading));
        let production = c
            .rules
            .stat(
                PRODUCTION,
                &city_production_ctx(state, id, city, &facts, &reading, c),
            )
            .to_int(Rounding::Trunc);
        let food = c.food_ctx(state, id, city, &facts, &bonuses);
        let net = c.rules.stat(FOOD_NET, &food).to_int(Rounding::Trunc);
        let surplus = net >= 0;
        let owner = city_owner(city);
        let population = i64::from(facts.population);
        // A neutral city (no owner) stops at its difficulty cap and grows at half rate (WLD-43).
        let neutral = match (owner, &c.neutral_growth) {
            (None, Some(growth)) => Some((growth, growth.cap(difficulty(state)))),
            _ => None,
        };
        let room = c.rules.stat(MAX_SIZE, &food).to_int(Rounding::Trunc)
            > i64::from(facts.population)
            && neutral.is_none_or(|(_, cap)| population < cap);
        // A surplus grows the city (CTY-04); a deficit starves it: growth = deficit × scale, a
        // negative change (ECO-06, T-066).
        let grows = if surplus && room {
            let points = c.rules.stat(GROWTH, &food).to_int(Rounding::Trunc);
            neutral.map_or(points, |(growth, _)| points / growth.divisor)
        } else if !surplus {
            net.saturating_mul(c.starvation_scale)
        } else {
            0
        };
        let mut growth_stock = city_int(city, GROWTH_STOCK).unwrap_or(0) + grows;
        // towns with no build stay idle (`None`) rather than defaulting to Trade Goods.
        let build = match city.c.get(BUILD) {
            Some(Value::Text(item)) => Some(item.clone()),
            _ => None,
        };
        // Endless builds (Trade Goods, Housing) consume production for their ongoing effect
        // rather than banking it into stock toward a future build.
        let endless = build.as_ref().is_some_and(|item| {
            state.ruleset().builds.get(item).is_some_and(|b| b.special)
                || c.trade_goods.as_deref() == Some(item.as_str())
        });
        let mut stock = city_int(city, STOCK).unwrap_or(0) + if endless { 0 } else { production };
        let farmers = i64::from(facts.farmers);
        let (x, y) = (city.x, city.y);

        let mut grown = false;
        if room && surplus && growth_stock >= c.growth_threshold {
            growth_stock -= c.growth_threshold;
            grown = true;
        }
        let mut shrunk = false;
        if !surplus && growth_stock <= -c.growth_threshold && population > 0 {
            if population > 1 {
                growth_stock += c.growth_threshold;
                shrunk = true;
            } else {
                // design / standard:3601-3608: a pop-1 city never starves to 0;
                // its growth stock resets to 5 instead.
                growth_stock = 5;
            }
        }
        let after_growth = population + i64::from(grown) - i64::from(shrunk);
        let mut completed = None;
        let mut unit_spawn_tile = None;
        // A full unit build at the table limit switches the city to this build.
        let mut switched: Option<Option<String>> = None;
        if let Some(item) = build {
            if let Some(spec) = state.ruleset().builds.get(&item) {
                let cost = build_cost(state, city, &item, spec, &reading, &bonuses, c);
                if !spec.special && stock >= cost {
                    if !spec.unit {
                        stock -= cost;
                        completed = Some((item, false, spec.population_cost));
                    } else {
                        // standard: a full unit build drops its production, whatever the
                        // outcome. At the table limit the city switches to Trade Goods; otherwise
                        // the table's refusal for the owner drops the unit and keeps the build.
                        let held = state.units.len();
                        if c.unit_capacity.has_build_room(held) {
                            let profile = owner
                                .and_then(|w| state.wizards.get(&w))
                                .map(|w| w.rule_profile);
                            // A fortress city keeps its last citizen: no settler is built there.
                            let fortress_refuses =
                                mysteries_core::cities::is_fortress(city, FORTRESS)
                                    && after_growth - spec.population_cost <= 0;
                            if c.unit_capacity.admits(held, profile) && !fortress_refuses {
                                let c_unit = city_unit(state, id, owner, &item, c);
                                let center = mysteries_map::TileRef {
                                    plane: crate::world_mapgen::plane_of(&city.c),
                                    x,
                                    y,
                                };
                                if let Some(spawn_at) =
                                    city_unit_spawn_tile(state, center, owner, &c_unit)
                                {
                                    stock = 0;
                                    unit_spawn_tile = Some(spawn_at);
                                    completed = Some((item, true, spec.population_cost));
                                }
                            } else {
                                stock = 0;
                            }
                        } else {
                            stock = 0;
                            switched = Some(c.trade_goods.clone());
                        }
                    }
                }
            }
        }
        let next_population = after_growth - completed.as_ref().map_or(0, |(_, _, cost)| *cost);
        // A settler that takes the city's last citizen destroys the city.
        let destroyed = matches!(completed, Some((_, true, _))) && next_population <= 0;

        let max_farmers = (next_population - i64::from(facts.rebels)).max(0);
        let prev_clamped = tx
            .state()
            .cities
            .get(&id)
            .and_then(|c| c.c.get(REBEL_CLAMPED_FARMERS))
            .and_then(|v| match v {
                Value::Int(n) => Some(*n),
                _ => None,
            });
        let mut writer = CityWriter::new(tx, id);
        writer.set_component(STOCK.to_string(), Value::Int(stock));
        writer.set_component(GROWTH_STOCK.to_string(), Value::Int(growth_stock));
        if grown || shrunk || next_population != population {
            writer.set_component(POPULATION.to_string(), Value::Int(next_population));
        }
        if farmers > max_farmers {
            let saved = prev_clamped.map_or(farmers, |p| p.max(farmers));
            writer.set_component(FARMERS.to_string(), Value::Int(max_farmers));
            writer.set_component(REBEL_CLAMPED_FARMERS.to_string(), Value::Int(saved));
        }
        if grown {
            events.push((
                EventKind::CityGrew {
                    city: id.0,
                    population: u32::try_from(next_population).map_err(|_| Reject::Overflow)?,
                },
                Visibility::All,
            ));
        }
        if shrunk {
            events.push((
                EventKind::CityShrank {
                    city: id.0,
                    population: u32::try_from(next_population).map_err(|_| Reject::Overflow)?,
                },
                Visibility::All,
            ));
        }
        let table_full = switched.is_some();
        if let Some(next) = switched {
            match next {
                Some(item) => {
                    writer.set_component(BUILD.to_string(), Value::Text(item));
                }
                None => {
                    writer.remove_component(BUILD);
                }
            }
        }
        if table_full {
            mysteries_core::cities::clear_queue(tx, id.0);
        }
        let build_ended = completed.is_some();
        let unit_completed = matches!(completed, Some((_, true, _)));
        // What a human's city turns to when nothing is queued behind a finished build:
        // the same unit again, or Housing after a building. AI and neutral cities are
        // left empty, for their build choice.
        let fallback = completed
            .as_ref()
            .filter(|_| {
                owner.is_some_and(|w| {
                    // The Grand Vizier (CTY-14) picks for an idle city, so it gets none.
                    !crate::ai_build::auto_production_on(tx.state(), w)
                        && tx.state().wizards.get(&w).is_some_and(|w| {
                            w.rule_profile == mysteries_core::state::RuleProfile::Human
                        })
                })
            })
            .and_then(|(item, is_unit, _)| {
                if *is_unit {
                    Some(item.clone())
                } else {
                    c.buildings
                        .values()
                        .find(|b| b.housing && tx.state().ruleset().builds.contains_key(&b.id))
                        .map(|b| b.id.clone())
                }
            });
        if let Some((item, is_unit, _)) = completed {
            let mut writer = CityWriter::new(tx, id);
            writer.remove_component(BUILD);
            if is_unit {
                let mut c_unit = city_unit(tx.state(), id, owner, &item, c);
                let spawn = unit_spawn_tile.unwrap_or(mysteries_map::TileRef {
                    plane: crate::world_mapgen::plane_of(&c_unit),
                    x,
                    y,
                });
                let spilled = (spawn.x, spawn.y) != (x, y);
                if spilled {
                    c_unit.insert(
                        mysteries_core::units::PLANE.to_string(),
                        Value::Int(i64::from(spawn.plane)),
                    );
                }
                let moves_left = mysteries_core::units::record_move_points(tx.state(), &c_unit);
                tx.create_unit(Unit {
                    x: spawn.x,
                    y: spawn.y,
                    c: c_unit,
                    owner,
                    moves_left,
                });
                if spilled {
                    if let Some(wizard) = owner {
                        mysteries_core::units::stamp_wizard(tx, wizard)?;
                    }
                }
            } else {
                let mut list = match tx.state().cities.get(&id).and_then(|c| c.c.get(BUILDINGS)) {
                    Some(Value::List(items)) => items.clone(),
                    _ => Vec::new(),
                };
                list.push(Value::Text(item.clone()));
                CityWriter::new(tx, id).set_component(BUILDINGS.to_string(), Value::List(list));
                if let Some(wizard) = owner {
                    if tx.state().ruleset().city_vision.contains_key(&item) {
                        mysteries_core::units::stamp_wizard(tx, wizard)?;
                    }
                }
            }
            events.push((
                EventKind::BuildCompleted { city: id.0, item },
                Visibility::All,
            ));
        }
        if build_ended && !destroyed && owner.is_some() {
            if let Some(event) = mysteries_core::cities::advance_queue(tx, id.0) {
                events.push(event);
            } else if let Some(item) = fallback {
                CityWriter::new(tx, id).set_component(BUILD.into(), Value::Text(item.clone()));
                // A repeated unit is no new choice, so only a switch is announced.
                if !unit_completed {
                    events.push((EventKind::BuildSet { city: id.0, item }, Visibility::All));
                }
            }
        }
        if !destroyed {
            let clamped_target = tx
                .state()
                .cities
                .get(&id)
                .and_then(|c| c.c.get(REBEL_CLAMPED_FARMERS))
                .and_then(|v| match v {
                    Value::Int(n) => Some(*n),
                    Value::Bool(true) => Some(0),
                    _ => None,
                });
            if grown || unit_completed || clamped_target.is_some() {
                let cur_farmers = tx
                    .state()
                    .cities
                    .get(&id)
                    .and_then(|c| city_int(c, FARMERS))
                    .unwrap_or(0);
                let min_farmers =
                    i64::from(tx.state().city_rules().farmers_minimum(tx.state(), id));
                let max_farmers =
                    i64::from(tx.state().city_rules().farmers_maximum(tx.state(), id));
                let desired = clamped_target.map_or(min_farmers, |saved| saved.max(min_farmers));
                let target_farmers = desired.min(max_farmers).min(next_population);
                if cur_farmers < target_farmers {
                    CityWriter::new(tx, id)
                        .set_component(FARMERS.to_string(), Value::Int(target_farmers));
                }
                if clamped_target.is_some() && target_farmers >= desired.min(next_population) {
                    CityWriter::new(tx, id).remove_component(REBEL_CLAMPED_FARMERS);
                }
            }
        }
        if destroyed {
            mysteries_core::conquest::destroy_city(tx, id);
            events.push((EventKind::CityDestroyed { city: id.0 }, Visibility::All));
            if let Some(owner) = owner {
                events.extend(mysteries_core::outcome::after_neutral_loss(tx, owner)?);
            }
        }
    }
    crate::enchant_turn::run(tx, c)?;
    Ok(events)
}

/// The highest starting experience level index (`startLevel`) among a city's buildings and active
/// city enchantments (CTY-17, UNT-04, T-825a).
fn city_start_level(state: &GameState, city: CityId, content: &CityContent) -> u8 {
    let mut best = 0u8;
    if let Some(row) = state.cities.get(&city) {
        if let Some(Value::List(buildings)) = row.c.get(BUILDINGS) {
            for b in buildings {
                if let Value::Text(b_id) = b {
                    best = best.max(content.start_level(b_id));
                }
            }
        }
    }
    for (_, e) in state.enchantments.iter() {
        if e.target == mysteries_core::state::TargetRef::City(city) {
            best = best.max(content.start_level(&e.record));
        }
    }
    best
}

/// The outposts phase, in ascending city order (CTY-02, design). An outpost is a city row with
/// houses and no population. Each turn it rolls to grow, by 1 to `growth_die` houses, with a chance
/// in percent (standard: half the catchment's food, uncapped, plus the other growth terms). Then it rolls a `shrink_chance` percent chance to lose 1 to `shrink_die` houses. At
/// `city_houses` it becomes a city of population 1; at zero houses it is gone.
fn outposts_phase(tx: &mut Tx, c: &CityContent) -> Result<PhaseEvents, Reject> {
    let houses_key = tx.state().ruleset().city_keys.houses.clone();
    if houses_key.is_empty() {
        return Ok(Vec::new());
    }
    let outposts: Vec<(CityId, i64)> = tx
        .state()
        .cities
        .iter()
        .filter(|(_, city)| !city.c.contains_key(POPULATION))
        .filter(|(_, city)| {
            !city_owner(city).is_some_and(|o| crate::turn_skip::skips(tx.state(), o))
        })
        .filter_map(|(id, city)| Some((*id, city_int(city, &houses_key)?)))
        .collect();
    let mut events: PhaseEvents = Vec::new();
    for (id, houses) in outposts {
        let Some((growth_chance, shrink_chance)) = c.outpost_chances(
            tx.state(),
            id,
            crate::city_enchant::outpost_enchantments(tx.state(), id),
        ) else {
            continue;
        };
        let key = u64::from(id.0);
        let mut next = houses;
        if i64::from(tx.draw_die(OUTPOST_STREAM, key, 100)) <= growth_chance {
            let gain = tx.draw_die(OUTPOST_STREAM, key, c.outpost.growth_die);
            next += i64::from(gain);
        }
        if i64::from(tx.draw_die(OUTPOST_STREAM, key, 100)) <= shrink_chance {
            let loss = tx.draw_die(OUTPOST_STREAM, key, c.outpost.shrink_die);
            next -= i64::from(loss);
        }
        if next <= 0 {
            let owner = tx.state().cities.get(&id).and_then(city_owner);
            tx.drop_stream(OUTPOST_STREAM, key);
            mysteries_core::conquest::destroy_city(tx, id);
            events.push((EventKind::OutpostLost { city: id.0 }, Visibility::All));
            if let Some(owner) = owner {
                events.extend(mysteries_core::outcome::after_neutral_loss(tx, owner)?);
            }
        } else if next >= c.outpost.city_houses {
            let mut writer = CityWriter::new(tx, id);
            writer.set_component(POPULATION.to_string(), Value::Int(1));
            writer.set_component(FARMERS.to_string(), Value::Int(1));
            writer.remove_component(&houses_key);
            events.push((
                EventKind::CityGrew {
                    city: id.0,
                    population: 1,
                },
                Visibility::All,
            ));
        } else if next != houses {
            CityWriter::new(tx, id).set_component(houses_key.clone(), Value::Int(next));
            events.push((
                EventKind::OutpostChanged {
                    city: id.0,
                    houses: u32::try_from(next).map_err(|_| Reject::Overflow)?,
                },
                Visibility::All,
            ));
        }
    }
    Ok(events)
}

fn id_text(item: &Value) -> &str {
    match item {
        Value::Text(t) => t,
        _ => "",
    }
}

#[cfg(test)]
mod seat_order_tests {
    use super::*;
    use mysteries_core::state::SeatController;
    use mysteries_core::Command;
    use mysteries_std::ids::SeatId;

    /// Four remote seats with a wizard each, on a simultaneous game's ruleset.
    fn simultaneous_game() -> GameState {
        let mut s = GameState::new(11, 30, 20);
        crate::phase::install(&mut s);
        s.ruleset_mut().seat_rotation = true;
        for seat in 0..4 {
            s.apply(&Command::SetSeat {
                seat: SeatId(seat),
                controller: SeatController::RemoteHuman,
            })
            .unwrap();
            s.apply(&Command::CreateWizard { seat: SeatId(seat) })
                .unwrap();
        }
        s
    }

    /// T-161: the seat-order shuffle draws from one stream per phase (key 0) that advances across
    /// turns, so the state does not grow with the turn count.
    #[test]
    fn seat_order_state_stays_flat_over_many_simultaneous_turns() {
        let mut s = simultaneous_game();
        let turn = |s: &mut GameState| {
            let (order, _) =
                mysteries_core::tx::transact(s, |tx| Ok::<_, Reject>(wizard_order(tx, "gold")))
                    .unwrap();
            assert_eq!(order.len(), 4);
            s.apply(&Command::SysPhase {
                phase: "turnStart".into(),
                rule: TURN_START.into(),
            })
            .unwrap();
        };
        // The first turn creates the phase's stream; after that the row count must not move.
        turn(&mut s);
        let rows = s.rng.len();
        assert_eq!(rows, 1, "one stream for the gold phase's seat order");
        let bytes = s.canonical_bytes().len();
        for _ in 0..50 {
            turn(&mut s);
            assert_eq!(s.rng.len(), rows, "RNG rows grew with the turn count");
        }
        // The RNG words are postcard varints, so their encoded size drifts by a few bytes with
        // their values. One row per turn would add about 30 bytes a turn: far over this slack.
        let grown = s.canonical_bytes().len().saturating_sub(bytes);
        assert!(grown <= 32, "state grew by {grown} bytes over 50 turns");
        assert_eq!(s.meta().turn, 52);
    }
}
