//! The core's `Ruleset` from a frozen content load (design, T-801). One builder for browser,
//! hotseat, server and scenario games, so each builds the same standard from the same
//! records. Moved out of `mysteries-scenarios` (which now calls it); `mysteries-scenarios` keeps no table
//! parsing of its own.

use std::collections::{BTreeMap, BTreeSet};

use mysteries_core::forge::{ForgePower, ForgeRules, ForgeType, NumericPower};
use mysteries_core::items::ItemRules;
use mysteries_core::ruleset::{
    Build, BuyRules, CityKeys, ConquestRules, EnchantBonus, FoundingRules, Ruleset, SellRules,
    UnitMovement, UnitProfile,
};
use mysteries_core::units::WALKING;
use mysteries_map::path::{CostTable, IMPASSABLE};
use mysteries_modhost::content::{CastScope, Movement};
use mysteries_modhost::{Content, Record, SiteRole};
use mysteries_rules_core::combat_spell::CombatEffect;
use mysteries_rules_core::nodes::NODE_KIND;
use mysteries_rules_core::setup::{
    BUILDINGS, FARMERS, FORTRESS, HOUSES, POPULATION, STOCK, UNIT_TYPE,
};
use mysteries_rules_core::site_mapgen::KIND_KEY;
use mysteries_rules_core::world_mapgen::{PLANE_KEY, RACE_KEY};

/// Why a ruleset cannot be built from a content load.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum SetupError {
    /// A `ruleConstants` key the ruleset needs is in no record.
    MissingConstant(String),
    /// A constant does not fit the width the ruleset stores it in.
    OutOfRange(String),
    /// A terrain record has no map code (more than 255 terrains) or its cost is too high.
    Terrain(String),
    /// A table the content gives is incomplete (e.g. a `dip.*` key is missing).
    Table(String),
}

impl core::fmt::Display for SetupError {
    fn fmt(&self, f: &mut core::fmt::Formatter<'_>) -> core::fmt::Result {
        match self {
            SetupError::MissingConstant(k) => write!(f, "ruleConstants has no `{k}`"),
            SetupError::OutOfRange(k) => write!(f, "ruleConstants `{k}` is out of range"),
            SetupError::Terrain(m) => write!(f, "terrain: {m}"),
            SetupError::Table(m) => write!(f, "{m}"),
        }
    }
}

impl std::error::Error for SetupError {}

/// The ruleset the core reads, built from test content: `ruleConstants` values, and
/// each terrain's walking cost and profile overrides in half points. A terrain's
/// code is its interned index, which must fit a byte. Zero full points closes the terrain.
pub fn ruleset_from_content(content: &Content) -> Result<Ruleset, SetupError> {
    let values = content_rule_constants(content);
    let value = |key: &str| -> Result<i64, SetupError> {
        values
            .get(key)
            .copied()
            .ok_or_else(|| SetupError::MissingConstant(key.into()))
    };
    let mut move_costs = CostTable::default();
    let mut terrain_food_tenths: BTreeMap<u8, i64> = BTreeMap::new();
    let mut half_pathfinding: Vec<u8> = Vec::new();
    let override_profiles: BTreeSet<String> = content
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Terrain(t) => Some(t.move_costs.keys().cloned()),
            _ => None,
        })
        .flatten()
        .filter(|profile| {
            *profile == mysteries_core::transport::FORESTER
                || *profile == mysteries_core::transport::MOUNTAINEER
        })
        .collect();
    for entry in content.entries() {
        let Record::Terrain(terrain) = &entry.record else {
            continue;
        };
        let code = terrain_code_of(content, &terrain.id)
            .ok_or_else(|| SetupError::Terrain(format!("{} is not indexed", terrain.id)))?;
        terrain_food_tenths.insert(code, i64::from(terrain.food_tenths));
        let mut too_much = false;
        let mut set = |profile: &str, full: u16| {
            if full > 0 {
                match u8::try_from(u32::from(full) * 2) {
                    Ok(half) => move_costs.set(profile, code, half),
                    Err(_) => too_much = true,
                }
            }
        };
        set(WALKING, terrain.move_cost);
        // The profiles of unit enchantments and flying records (T-820), unless the terrain names
        // its own: flying costs 1 MP everywhere; swimming walks land at the walking cost and water
        // at the sailing cost; pathfinding walks every walking square for a half point.
        if !terrain
            .move_costs
            .contains_key(mysteries_core::transport::FLYING)
        {
            set(mysteries_core::transport::FLYING, 1);
        }
        if !terrain
            .move_costs
            .contains_key(mysteries_core::transport::SWIMMING)
        {
            let swim = if terrain.move_cost > 0 {
                terrain.move_cost
            } else {
                terrain.move_costs.get("sailing").copied().unwrap_or(0)
            };
            set(mysteries_core::transport::SWIMMING, swim);
        }
        if terrain.move_cost > 0
            && !terrain
                .move_costs
                .contains_key(mysteries_core::transport::PATHFINDING)
        {
            half_pathfinding.push(code);
        }
        // Forester and Mountaineer (WLD-06) walk every terrain at the walking cost except their own overrides.
        for profile in &override_profiles {
            set(profile, terrain.move_cost);
        }
        for (profile, full) in &terrain.move_costs {
            set(profile, *full);
        }
        if too_much {
            return Err(SetupError::Terrain(format!(
                "{} costs too much",
                terrain.id
            )));
        }
    }
    if move_costs.has_profile(mysteries_core::transport::FORESTER)
        && move_costs.has_profile(mysteries_core::transport::MOUNTAINEER)
    {
        for code in 0..=u8::MAX {
            let c = move_costs
                .cost(mysteries_core::transport::FORESTER, code)
                .min(move_costs.cost(mysteries_core::transport::MOUNTAINEER, code));
            if c != IMPASSABLE {
                move_costs.set(mysteries_core::transport::FORESTER_MOUNTAINEER, code, c);
            }
        }
    }
    for code in half_pathfinding {
        move_costs.set(mysteries_core::transport::PATHFINDING, code, 1);
    }
    // Portal cost (): a cleared Planar Tower costs 1 MP (2 half points) per profile
    // the table has a row for, matching the spec setups and the Earth Gate fallback (design:
    // no `ruleConstants` key exists, so the ruleset fixes it).
    for profile in [
        WALKING,
        mysteries_core::transport::FLYING,
        mysteries_core::transport::SWIMMING,
        mysteries_core::transport::SAILING,
        mysteries_core::transport::PATHFINDING,
        mysteries_core::transport::FORESTER,
        mysteries_core::transport::MOUNTAINEER,
        mysteries_core::transport::FORESTER_MOUNTAINEER,
    ] {
        if move_costs.has_profile(profile) {
            move_costs.set_portal_cost(profile, 2);
        }
    }
    let builds = content_builds(content);
    // Sites that refuse a new city, by role (WLD-16, WLD-26; design).
    let mut lairs = BTreeSet::new();
    let mut towers = BTreeSet::new();
    for entry in content.entries() {
        let Record::Site(site) = &entry.record else {
            continue;
        };
        match site.role {
            SiteRole::Lair => {
                lairs.insert(site.id.clone());
            }
            SiteRole::Tower => {
                towers.insert(site.id.clone());
            }
            SiteRole::Node => {}
        }
    }
    let flee = match values.get("fleeLossNormal") {
        Some(normal) => Some(mysteries_core::ruleset::FleeRules {
            normal_pct: narrow::<u8>("fleeLossNormal", *normal)?,
            hero_pct: match values.get("fleeLossHero") {
                Some(n) => narrow::<u8>("fleeLossHero", *n)?,
                None => 0,
            },
            protected_up_to: values.get("fleeProtectedUpTo").copied().unwrap_or(-1),
        }),
        None => None,
    };
    let battle_fame = match values.get("fameKills") {
        Some(kills) => Some(mysteries_core::ruleset::BattleFame {
            kills: narrow::<u32>("fameKills", *kills)?,
            loser_above: values.get("fameLoserAbove").copied().unwrap_or(i64::MAX),
            expensive_cost: match values.get("fameExpensiveCost") {
                Some(n) => narrow::<u32>("fameExpensiveCost", *n)?,
                None => u32::MAX,
            },
            hero_levels: (1..=8)
                .map_while(|n| values.get(&format!("xpHero{n}")).copied())
                .collect(),
        }),
        None => None,
    };
    let combat_turn_limit = match values.get("combatTurnLimit") {
        Some(n) => narrow::<u16>("combatTurnLimit", *n)?,
        None => 0,
    };
    let table = |what: &str, e: &dyn core::fmt::Debug| SetupError::Table(format!("{what}: {e:?}"));
    let tax_steps = mysteries_rules_core::economy::EconomyConstants::from_values(&values)
        .map_err(|e| table("economy constants", &e))?
        .tax_steps();
    let weapon = mysteries_rules_core::weapons::rules_from_values(&values)
        .map_err(|e| table("weapon grade constants", &e))?;
    // Core-only tables (T-801): each is built only when the content has its numbers, so the
    // neutral test content keeps `None` here as before.
    let loot = if values.contains_key("loot.manaSharePct") {
        Some(
            mysteries_rules_core::loot::loot_rules_from_values(&values)
                .map_err(|e| table("loot constants", &e))?,
        )
    } else {
        None
    };
    let diplomacy = if values.contains_key("dip.pact.minDp") {
        Some(
            mysteries_rules_core::diplomacy::treaty_rules_from_values(&values)
                .map_err(|e| table("diplomacy constants", &e))?,
        )
    } else {
        None
    };
    let nodes = if values.contains_key("guardianMeldSides") && values.contains_key("warpDrain") {
        let guardians = ["core:unit/guardian-spirit"]
            .into_iter()
            .filter(|id| content.get(id).is_some())
            .map(String::from)
            .collect();
        mysteries_rules_core::nodes::node_rules(
            &values,
            ability_holders(content, "core:ability/bind-to-nexus"),
            guardians,
        )
        .map_err(|e| table("node constants", &e))?
    } else {
        mysteries_core::ruleset::NodeRules::default()
    };
    let conquest = conquest_rules(content, &values)?;
    let forge = forge_rules(content);
    let items = item_rules(content, &values)?;
    Ok(Ruleset {
        seat_rotation: false,
        forbid_toy_commands: true,
        autosave_every: 0,
        builds,
        unit_type_key: UNIT_TYPE.into(),
        unit_profiles: unit_profiles(content),
        unit_movement: unit_movement(content),
        unit_abilities: unit_abilities(content),
        unit_realms: unit_realms(content),
        unit_ability_values: unit_ability_values(content),
        // No enchantment record names abilities in the Core content yet (CMB-17).
        enchant_abilities: combat_abilities(content),
        enchant_modifiers: combat_modifiers(content),
        combat_effects: combat_effects(content),
        enchant_rules: BTreeMap::new(),
        spawn_type: String::new(),
        time_stop_record: String::new(),
        time_stop_upkeep: 0,
        ultimate_record: String::new(),
        forester_ability: String::new(),
        undead_ability: String::new(),
        granted_abilities_key: String::new(),
        mountaineer_ability: String::new(),
        // The innate movement abilities (), by core ability ID (design wiring).
        wind_walking_ability: "core:ability/wind-walking".into(),
        pathfinding_ability: "core:ability/pathfinding".into(),
        planar_travel_ability: "core:ability/plane-shift-planar-travel".into(),
        non_corporeal_ability: "core:ability/non-corporeal".into(),
        suppress_magic_record: String::new(),
        suppress_magic_strength: 0,
        spell_ward_record: String::new(),
        detect_magic_record: String::new(),
        awareness_record: String::new(),
        node_fizzle_strength: content_rule_constants(content)
            .get("nodeFizzleStrength")
            .copied()
            .unwrap_or(0),
        node_realms: node_realms(content),
        counter_magic_record: counter_magic_record(content),
        combat_spell_costs: combat_spell_costs(content),
        overland_spell_costs: overland_spell_costs(content),
        overland_variable_spells: overland_variable_spells(content),
        item_charges: item_charges(content),
        item_stats: item_stats(content),
        raise_undead: raise_undead(content),
        unit_costs: unit_costs(content),
        flee,
        flee_blocked: flee_blocked(content),
        battle_fame,
        strategic: strategic_rules(&values),
        spell_realms: spell_realms(content),
        evil_omens_pct: values
            .get(mysteries_rules_core::casting::EVIL_OMENS_PERCENT_KEY)
            .copied()
            .unwrap_or(0),
        evil_omens_spells: evil_omens_spells(content),
        cast_constants: values
            .iter()
            .filter(|(k, _)| {
                [
                    "casting",
                    "castCost",
                    "spellRange",
                    "dispel",
                    "skillPerBook",
                    "magicImmunity",
                    "wallsFlyerBonus",
                    "immolation",
                    "weaponImmunity",
                    "missileImmunity",
                    "enchantBattle",
                    "researchSage",
                    "nobleGold",
                    "fameLegendary",
                    "heal",
                ]
                .iter()
                .any(|p| k.starts_with(p))
            })
            .map(|(k, v)| (k.clone(), *v))
            .collect(),
        cast_reductions: cast_reductions(content),
        spell_realm_ids: content
            .entries()
            .iter()
            .filter_map(|entry| match &entry.record {
                Record::Spell(sp) => Some((sp.id.clone(), sp.realm.clone())),
                _ => None,
            })
            .collect(),
        resistance_bonuses: resistance_bonuses(content),
        city_keys: CityKeys {
            population: POPULATION.into(),
            farmers: FARMERS.into(),
            buildings: BUILDINGS.into(),
            build: mysteries_core::state::BUILD.into(),
            race: RACE_KEY.into(),
            plane: PLANE_KEY.into(),
            houses: HOUSES.into(),
            stock: STOCK.into(),
            capital: mysteries_rules_core::setup::FORTRESS.into(),
        },
        move_costs,
        terrain_food_tenths,
        // No road, work or trait data in the Core content yet (T-124 – T-126): roads change
        // nothing and no unit may build or purify until it arrives.
        road_costs: road_costs(content),
        // The work turns by terrain (TRN-02, design, T-824): standard gives 2
        // to 8 turns per tile by terrain; more engineers on the tile each count their own work,
        // so the first to finish ends it.
        road_turns: road_turn_table(content),
        road_turns_default: narrow::<u8>(
            "roadTurnsDefault",
            value("roadTurnsDefault").unwrap_or(2),
        )?,
        purify_turns: purify_turn_table(content),
        purify_turns_default: narrow::<u8>(
            "purifyTurnsDefault",
            value("purifyTurnsDefault").unwrap_or(4),
        )?,
        builders: ability_holders(content, "core:ability/construction"),
        purifiers: ability_holders(content, "core:ability/purify"),
        max_stack: narrow::<u8>("maxStackSize", value("maxStackSize")?)?,
        max_heroes: narrow::<u8>("maxHeroes", value("maxHeroes")?)?,
        // Prisoner heroes come from the hero records (T-124, HER-03: exclude noOffer like Gabriel).
        prisoner_heroes: prisoner_heroes(content),
        // Hero random draws come from the hero records (T-124); none until they load.
        hero_random: hero_random(content),
        hero_requirements: hero_requirements(content),
        vision_radius: narrow::<u8>("unitVision", value("unitVision")?)?,
        city_vision: city_vision(content),
        move_points: narrow::<u16>("unitMovePoints", value("unitMovePoints")?)?,
        battle_width: narrow::<u8>("battlefieldWidth", value("battlefieldWidth")?)?,
        battle_height: narrow::<u8>("battlefieldHeight", value("battlefieldHeight")?)?,
        combat_base_chance: narrow::<u8>("combatBaseChance", value("combatBaseChance")?)?,
        combat_min_chance: narrow::<u8>("combatMinChance", value("combatMinChance")?)?,
        combat_turn_limit,
        xp_per_kill: narrow::<u32>("xpPerKill", value("xpPerKill")?)?,
        // The experience caps (UNT-04, design). The hero cap is optional content.
        xp_normal_cap: Some(value("xpNormalCap")?),
        xp_hero_cap: values.get("xpHeroCap").copied(),
        nodes,
        founding: FoundingRules {
            kind_key: KIND_KEY.into(),
            node: NODE_KIND.into(),
            lairs,
            towers,
        },
        // The tax steps are the steps of the `taxUnrest` table (ECO-02, T-065).
        tax_steps,
        // Founding and outposts (CTY-01, CTY-02; design, design).
        city_spacing: narrow::<u32>("citySpacing", value("citySpacing")?)?,
        outpost_start: value("outpostStartHouses")?,
        city_names: city_names(content),
        buy: Some(BuyRules {
            empty: value("buyEmptyMultiplier")?,
            low: value("buyLowMultiplier")?,
            high: value("buyHighMultiplier")?,
            high_num: value("buyHighShareNum")?,
            high_den: value("buyHighShareDen")?,
        }),
        sell: Some(SellRules {
            divisor: value("sellDivisor")?,
            minimum: value("sellMinimum")?,
        }),
        // Alchemy ratios (ECO-12, T-071): 2 gold per mana, 1 with the wizard_trait.
        alchemy: Some(mysteries_core::magic::AlchemyRules {
            gold_per_mana: value("alchemyGoldPerMana")?,
            wizard_trait_gold_per_mana: value("alchemyWizardTraitGoldPerMana")?,
        }),
        conquest,
        diplomacy,
        loot,
        // Weapon grades (UNT-03, design): the ten grade numbers of the core record.
        weapon: Some(weapon),
        forge,
        items,
        catchment: mysteries_core::ruleset::CatchmentShape {
            radius: values
                .get("catchmentRadius")
                .and_then(|&v| i32::try_from(v).ok())
                .unwrap_or(2),
            cut_corners: values
                .get("catchmentCornersCut")
                .map(|&v| v == 1)
                .unwrap_or(true),
        },
    })
}

/// The map code of a terrain record (design, T-126e6): its interned content index when every
/// terrain's index fits a byte (the small test content), else its place among the terrain records
/// in index order (Core, whose terrains sit past index 255). One code per terrain either way.
pub fn terrain_code_of(content: &Content, id: &str) -> Option<u8> {
    let ids: Vec<&str> = content
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Terrain(t) => Some(t.id.as_str()),
            _ => None,
        })
        .collect();
    let fits = ids
        .iter()
        .all(|t| content.index_of(t).is_some_and(|i| u8::try_from(i).is_ok()));
    if fits {
        content.index_of(id).and_then(|i| u8::try_from(i).ok())
    } else {
        ids.iter()
            .position(|t| *t == id)
            .and_then(|i| u8::try_from(i).ok())
    }
}

/// The Build Road turns by terrain code (TRN-02, design, T-824): the `roadTurns.<terrain id>`
/// values of `ruleConstants`, keyed by the terrain's map code. standard `core rule` gives
/// 2 to 8 turns per tile by terrain; a terrain with no row takes `road_turns_default`.
pub fn road_turn_table(content: &Content) -> BTreeMap<u8, u8> {
    let values = content_rule_constants(content);
    let mut out = BTreeMap::new();
    for (key, turns) in &values {
        let Some(name) = key.strip_prefix("roadTurns.") else {
            continue;
        };
        if let Some(code) = terrain_code_of(content, name) {
            if let Ok(turns) = u8::try_from(*turns) {
                if turns > 0 {
                    out.insert(code, turns);
                }
            }
        }
    }
    out
}

/// The Purify turns by terrain code (TRN-02, design, T-824): the `purifyTurns.<terrain id>`
/// values of `ruleConstants`, keyed by the terrain's map code. A terrain with no row takes
/// `purify_turns_default`.
pub fn purify_turn_table(content: &Content) -> BTreeMap<u8, u8> {
    let values = content_rule_constants(content);
    let mut out = BTreeMap::new();
    for (key, turns) in &values {
        let Some(name) = key.strip_prefix("purifyTurns.") else {
            continue;
        };
        if let Some(code) = terrain_code_of(content, name) {
            if let Ok(turns) = u8::try_from(*turns) {
                if turns > 0 {
                    out.insert(code, turns);
                }
            }
        }
    }
    out
}

/// The city build items of any content: each building and unit record as the build gate reads
/// it (CTY-12, CTY-17, UNT-01). A unit of a standard race has an empty race list.
pub fn content_builds(content: &Content) -> BTreeMap<String, Build> {
    let code_of = |id: &str| -> u8 {
        terrain_code_of(content, id).unwrap_or_else(|| panic!("terrain {id} is not indexed"))
    };
    let codes = |ids: &[String]| ids.iter().map(|id| code_of(id)).collect::<BTreeSet<u8>>();
    let mut builds = BTreeMap::new();
    // The standard races: a unit of one of them is in every race's roster.
    let standard_races: BTreeSet<&str> = content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Race(r) if r.standard => Some(r.id.as_str()),
            _ => None,
        })
        .collect();
    for entry in content.entries() {
        let (id, build) = match &entry.record {
            Record::Building(b) => (
                &b.id,
                Build {
                    cost: i64::from(b.cost),
                    unit: false,
                    requires: b.requires.clone(),
                    races: b.races.iter().cloned().collect(),
                    deny_races: b.deny_races.iter().cloned().collect(),
                    needs_tile: codes(&b.needs_terrain),
                    needs_adjacent: codes(&b.needs_adjacent),
                    needs_catchment: codes(&b.needs_catchment),
                    replaces: b.replaces.iter().cloned().collect(),
                    special: b.trade_goods || b.housing,
                    sellable: !b.unsellable && !b.trade_goods && !b.housing,
                    sell_divisor: b.sell_divisor,
                    ..Build::default()
                },
            ),
            Record::Unit(u) => (
                &u.id,
                // A unit is in its race's roster only (CTY-17), unless its race is standard: then
                // any race may build it. Its required buildings gate it (UNT-01).
                Build {
                    cost: i64::from(u.cost),
                    unit: true,
                    requires: u.requires.clone(),
                    races: if standard_races.contains(u.race.as_str()) {
                        BTreeSet::new()
                    } else {
                        BTreeSet::from([u.race.clone()])
                    },
                    founds_city: u.founds_city,
                    population_cost: i64::from(u.costs_population),
                    ..Build::default()
                },
            ),
            _ => continue,
        };
        builds.insert(id.clone(), build);
    }
    builds
}

/// The `ruleConstants` values of the test content's core record.
pub fn content_rule_constants(content: &Content) -> BTreeMap<String, i64> {
    // The test content keeps its numbers in one record; Core spreads them over many, so every
    // `ruleConstants` record is merged (the test core record last, so it wins).
    let mut out = BTreeMap::new();
    for entry in content.entries() {
        if let Record::RuleConstants(r) = &entry.record {
            if r.id != "test:ruleConstants/core" {
                out.extend(r.values.clone());
            }
        }
    }
    if let Some(Record::RuleConstants(r)) =
        content.get("test:ruleConstants/core").map(|e| &e.record)
    {
        out.extend(r.values.clone());
    }
    // Core names some numbers differently from the test content: the rules read the test
    // names, so each Core value stands in under it (T-126e6).
    for (name, core) in [
        ("maxStackSize", "unitsPerStack"),
        ("maxHeroes", "heroSlotsPerWizard"),
        ("fleeLossNormal", "fleeUnitLossPct"),
        ("fleeLossHero", "fleeHeroLossPct"),
        ("xpHeroCap", "heroExperienceCap"),
        ("fameKills", "fameKillUnitsMin"),
    ] {
        if let Some(value) = out.get(core).copied() {
            out.entry(name.into()).or_insert(value);
        }
    }
    out
}

/// The strategic combat formula's constants (CMB-30, T-093b) from `ruleConstants`. `None` when the
/// content gives no `strategicHitScale`, so no battle takes the strategic path.
pub fn strategic_rules(
    values: &BTreeMap<String, i64>,
) -> Option<mysteries_core::ruleset::StrategicRules> {
    let hit_scale = *values.get("strategicHitScale")?;
    let get = |key: &str| values.get(key).copied().unwrap_or(0);
    // The per-ability strength terms (CMB-30, T-824): every `strategicMelee.<ability>` and
    // `strategicRanged.<ability>` key of the content's ruleConstants, keyed by ability ID.
    let terms = |prefix: &str| -> BTreeMap<String, i64> {
        values
            .iter()
            .filter_map(|(k, v)| {
                k.strip_prefix(prefix)
                    .map(|ability| (ability.to_string(), *v))
            })
            .collect()
    };
    Some(mysteries_core::ruleset::StrategicRules {
        hit_scale,
        defence_pct: (0..)
            .map_while(|n| values.get(&format!("strategicDefencePct{n}")).copied())
            .collect(),
        defence_offset: get("strategicDefenceOffset"),
        defence_square_pct: get("strategicDefenceSquarePct"),
        low_strength: (1..)
            .map_while(|n| {
                let num = values.get(&format!("strategicStrengthNum{n}")).copied()?;
                let den = values.get(&format!("strategicStrengthDen{n}")).copied()?;
                Some((num, den.max(1)))
            })
            .collect(),
        strength_per_point: get("strategicStrengthPerPoint"),
        strength_offset: get("strategicStrengthOffset"),
        melee_terms: terms("strategicMelee."),
        thrown_pct: get("strategicThrownPct"),
        gaze_terms: terms("strategicGaze."),
        ranged_terms: terms("strategicRanged."),
        ranged_rounds: u8::try_from(get("strategicRangedRounds")).unwrap_or(0),
        threshold: get("strategicThreshold"),
        ai_bonus_pct: get("strategicAiBonusPct"),
        spell_pct: get("strategicSpellPct"),
        heal_pct: get("strategicHealPct"),
        book_spell_pct: get("strategicBookSpellPct"),
        wall_defence: get("strategicWallDefence"),
        level_pct: get("strategicLevelPct"),
        grade_pct: get("strategicGradePct"),
        item_pct: get("strategicItemPct"),
        enchant_pct: get("strategicEnchantPct"),
        mana_cap_pct: get("strategicManaCapPct"),
        melee_rounds: u32::try_from(get("strategicMeleeRounds")).unwrap_or(0),
    })
}

/// The realm record ID of each summoned unit record that has one (Chaos Surge, T-136a1).
fn unit_realms(content: &Content) -> BTreeMap<String, String> {
    content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Unit(u) if u.class == mysteries_modhost::content::UnitClass::Summon => {
                u.realm.clone().map(|r| (u.id.clone(), r))
            }
            _ => None,
        })
        .collect()
}

fn unit_abilities(content: &Content) -> BTreeMap<String, Vec<String>> {
    content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Unit(u) if !u.abilities.is_empty() => Some((u.id.clone(), u.abilities.clone())),
            _ => None,
        })
        .collect()
}
const COUNTER_MAGIC: &str = "core:spell/counter-magic";

/// The Counter Magic combat enchantment's record ID (T-651), or empty when the content has no such
/// spell record.
fn counter_magic_record(content: &Content) -> String {
    content
        .entries()
        .iter()
        .find_map(|entry| match &entry.record {
            Record::Spell(s) if s.id == COUNTER_MAGIC => Some(s.id.clone()),
            _ => None,
        })
        .unwrap_or_default()
}

/// The realm ordinal of each realm record (T-091b), the key a node's type text names.
fn node_realms(content: &Content) -> BTreeMap<String, i64> {
    content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Realm(r) => Some(r.id.clone()),
            _ => None,
        })
        .enumerate()
        .filter_map(|(i, id)| Some((id, i64::try_from(i).ok()?)))
        .collect()
}

/// The realm ordinal of each spell, by spell record ID (T-651): the spell's realm is its index in
/// the content's realm records, in content order. A spell whose realm has no record is left out.
fn spell_realms(content: &Content) -> BTreeMap<String, i64> {
    let realms: Vec<&str> = content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Realm(r) => Some(r.id.as_str()),
            _ => None,
        })
        .collect();
    content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Spell(s) => {
                let ordinal = realms.iter().position(|r| *r == s.realm)?;
                Some((s.id.clone(), i64::try_from(ordinal).ok()?))
            }
            _ => None,
        })
        .collect()
}

/// The mana each spell costs in battle, by record ID (T-600, `combatCost`). A spell without one is
/// left out and cannot be cast in battle.
/// The combat effect strings of each spell record that has any, by record ID (T-710, design).
fn combat_effects(content: &Content) -> BTreeMap<String, Vec<String>> {
    content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Spell(s) if s.effects.iter().any(|e| CombatEffect::parse(e).is_some()) => {
                Some((s.id.clone(), s.effects.clone()))
            }
            _ => None,
        })
        .collect()
}

/// The flat stat bonuses a spell's `combat:modifier` effects give its unit in battle (T-710).
fn combat_modifiers(content: &Content) -> BTreeMap<String, Vec<EnchantBonus>> {
    mysteries_rules_core::combat_spell::enchant_modifiers(&combat_effects(content))
}

/// The abilities a spell's `combat:ability` effects grant its unit in battle (T-710).
fn combat_abilities(content: &Content) -> BTreeMap<String, Vec<String>> {
    mysteries_rules_core::combat_spell::enchant_abilities(&combat_effects(content))
}

/// The production cost of each unit record, by record ID.
fn unit_costs(content: &Content) -> BTreeMap<String, u32> {
    content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Unit(u) => Some((u.id.clone(), u.cost)),
            _ => None,
        })
        .collect()
}

/// The spell records whose enchantment stops a unit fleeing (`afterCombat:noFlee`, CMB-04).
fn flee_blocked(content: &Content) -> BTreeSet<String> {
    content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Spell(s) if s.effects.iter().any(|e| e == "afterCombat:noFlee") => {
                Some(s.id.clone())
            }
            _ => None,
        })
        .collect()
}

/// The unit each spell's `afterCombat:raiseUndead=<unit record>` effect raises (CMB-18, T-092a).
fn raise_undead(content: &Content) -> BTreeMap<String, String> {
    content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Spell(s) => s
                .effects
                .iter()
                .find_map(|e| e.strip_prefix("afterCombat:raiseUndead="))
                .map(|unit| (s.id.clone(), unit.to_string())),
            _ => None,
        })
        .collect()
}

/// The combat spell and the charges per battle of each item power that has them (ITM-06).
fn item_charges(content: &Content) -> BTreeMap<String, (String, u32)> {
    content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::ItemPower(p) if p.charges > 0 => p
                .spell
                .as_ref()
                .map(|spell| (p.id.clone(), (spell.clone(), p.charges))),
            _ => None,
        })
        .collect()
}

/// The spells of the realms Evil Omens raises (Life and Nature, MAG-12), by record ID (T-200).
fn evil_omens_spells(content: &Content) -> std::collections::BTreeSet<String> {
    content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Spell(s)
                if mysteries_rules_core::casting::EVIL_OMENS_REALMS
                    .contains(&s.realm.as_str()) =>
            {
                Some(s.id.clone())
            }
            _ => None,
        })
        .collect()
}

fn combat_spell_costs(content: &Content) -> BTreeMap<String, i64> {
    content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Spell(s) => s.combat_cost.map(|c| (s.id.clone(), i64::from(c))),
            _ => None,
        })
        .collect()
}

fn overland_spell_costs(content: &Content) -> BTreeMap<String, i64> {
    content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Spell(s) => s.overland_cost.map(|c| (s.id.clone(), i64::from(c))),
            _ => None,
        })
        .collect()
}

fn overland_variable_spells(content: &Content) -> BTreeSet<String> {
    content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Spell(s)
                if s.overland_cost.is_some()
                    && s.effects
                        .iter()
                        .any(|e| e.starts_with("dispel:") || e == "overland:spellBlast") =>
            {
                Some(s.id.clone())
            }
            _ => None,
        })
        .collect()
}

fn unit_ability_values(content: &Content) -> BTreeMap<String, BTreeMap<String, u32>> {
    content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Unit(u) if !u.ability_values.is_empty() => {
                Some((u.id.clone(), u.ability_values.clone()))
            }
            _ => None,
        })
        .collect()
}

/// The movement profile and carry capacity of each unit record that has one, by record ID
/// (T-075, design). A record with the defaults (walking, no capacity) is left out.
fn unit_movement(content: &Content) -> BTreeMap<String, UnitMovement> {
    content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Unit(u)
                if u.transport > 0 || u.movement != Movement::Walking || u.moves > 0 =>
            {
                Some((
                    u.id.clone(),
                    UnitMovement {
                        profile: super::movement_profile(u.movement).into(),
                        capacity: u.transport,
                        moves: (u.moves > 0).then(|| u.moves * 2),
                    },
                ))
            }
            _ => None,
        })
        .collect()
}

/// The unit records that have `ability` (the Construction and Purify grants, design).
/// The sight radius that buildings and city enchantments give their city (WLD-04, T-825): Oracle,
/// City Walls, Nature's Eye. The test content has none.
fn city_vision(content: &Content) -> BTreeMap<String, u8> {
    content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Building(b) if b.vision_radius > 0 => Some((b.id.clone(), b.vision_radius)),
            Record::Spell(sp) if sp.vision_radius > 0 => Some((sp.id.clone(), sp.vision_radius)),
            _ => None,
        })
        .collect()
}

fn ability_holders(content: &Content, ability: &str) -> BTreeSet<String> {
    content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Unit(u) if u.abilities.iter().any(|a| a == ability) => Some(u.id.clone()),
            _ => None,
        })
        .collect()
}

/// The road costs in half points (WLD-07): a road costs 1/2 MP and an enchanted road 0, when the
/// content has the road ability (Core). The test content has none.
fn road_costs(content: &Content) -> Option<mysteries_core::ruleset::RoadCosts> {
    content
        .get("core:ability/construction")
        .map(|_| mysteries_core::ruleset::RoadCosts {
            road: 1,
            enchanted: 0,
        })
}

/// The default city names of every `cityNames` record, in content order (T-844).
fn city_names(content: &Content) -> Vec<String> {
    content
        .entries()
        .iter()
        .flat_map(|entry| match &entry.record {
            Record::CityNames(c) => c.names.clone(),
            _ => Vec::new(),
        })
        .collect()
}

/// The prisoner hero pool: all hero unit records except `noOffer` (HER-03, T-124).
fn prisoner_heroes(content: &Content) -> Vec<String> {
    content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Unit(u)
                if u.class == mysteries_modhost::content::UnitClass::Hero && !u.no_offer =>
            {
                Some(u.id.clone())
            }
            _ => None,
        })
        .collect()
}

/// The cost and book needs of each hero record (HER-09, T-818), by record ID.
fn hero_requirements(
    content: &Content,
) -> BTreeMap<String, mysteries_core::ruleset::HeroRequirement> {
    content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Unit(u) if u.class == mysteries_modhost::content::UnitClass::Hero => Some((
                u.id.clone(),
                mysteries_core::ruleset::HeroRequirement {
                    cost: i64::from(u.cost),
                    books: u
                        .requires_books
                        .iter()
                        .map(|(realm, n)| (realm.clone(), i64::from(*n)))
                        .collect(),
                },
            )),
            _ => None,
        })
        .collect()
}

/// The random ability draw of each hero record that has one (HER-04, T-126e5), by record ID.
fn hero_random(content: &Content) -> BTreeMap<String, mysteries_core::ruleset::HeroRandom> {
    content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Unit(u) if u.random_picks > 0 && !u.random_table.is_empty() => Some((
                u.id.clone(),
                mysteries_core::ruleset::HeroRandom {
                    table: u.random_table.clone(),
                    picks: u.random_picks,
                },
            )),
            _ => None,
        })
        .collect()
}

/// The combat profiles of the unit records that carry one, by record ID (T-047a).
fn unit_profiles(content: &Content) -> BTreeMap<String, UnitProfile> {
    content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Unit(u) => u.combat.as_ref().map(|c| {
                (
                    u.id.clone(),
                    UnitProfile {
                        figures: c.figures,
                        hits: c.hits,
                        melee: c.melee,
                        defence: c.defence,
                        to_hit: u.to_hit,
                        to_defend: u.to_defend,
                        ranged: u.ranged.as_ref().map_or(0, |r| r.strength),
                        ammo: u.ranged.as_ref().map_or(0, |r| r.ammo),
                        ranged_magic: u.ranged.as_ref().is_some_and(|r| {
                            r.kind == mysteries_modhost::content::RangedKind::Magic
                        }),
                        resistance: u.resistance,
                    },
                )
            }),
            _ => None,
        })
        .collect()
}

/// `value` as the type the ruleset stores it in, or an error naming the key.
fn narrow<T: TryFrom<i64>>(key: &str, value: i64) -> Result<T, SetupError> {
    T::try_from(value).map_err(|_| SetupError::OutOfRange(key.into()))
}

/// The conquest numbers (T-072, CTY-18, ECO-14) of content that has the city size and conquest
/// fame constants (Core). `None` otherwise: no city can be taken. The size floors are the
/// `citySize*` constants, the fame the `fameConquest*` ones (towns and up), a razed city returns a
/// tenth of its buildings' cost, and a Rite of Recall record lets a banished wizard cast it.
fn conquest_rules(
    content: &Content,
    values: &BTreeMap<String, i64>,
) -> Result<Option<ConquestRules>, SetupError> {
    let get = |key: &str| {
        values
            .get(key)
            .copied()
            .ok_or_else(|| SetupError::MissingConstant(key.into()))
    };
    if !values.contains_key("citySizeVillage") || !values.contains_key("fameConquestTown") {
        return Ok(None);
    }
    Ok(Some(ConquestRules {
        size_floors: vec![
            1,
            get("citySizeVillage")?,
            get("citySizeTown")?,
            get("citySizeCity")?,
            get("citySizeCapital")?,
        ],
        occupy_fame: vec![
            0,
            0,
            get("fameConquestTown")?,
            get("fameConquestCity")?,
            get("fameConquestCapital")?,
        ],
        // standard: a razed city returns a tenth of each building's cost.
        raze_divisor: 10,
        fortress_key: FORTRESS.into(),
        summon_key: mysteries_rules_core::combat::SUMMONED.into(),
        return_spells: ["core:spell/rite-of-recall"]
            .into_iter()
            .filter(|id| content.get(id).is_some())
            .map(String::from)
            .collect(),
        ..ConquestRules::default()
    }))
}

/// The forge (ITM-01 to ITM-04, T-077a) of content that has the item designer spells (Core):
/// every item type and power record, the item-scope wizard_trait reductions, and Enchant Item's 200
/// cap on one power. `None` otherwise: every design is refused.
fn forge_rules(content: &Content) -> Option<ForgeRules> {
    const ENCHANT_ITEM: &str = "core:spell/enchant-item";
    const FORGE_RELIC: &str = "core:spell/forge-relic";
    let grants: BTreeSet<String> = [ENCHANT_ITEM, FORGE_RELIC]
        .into_iter()
        .filter(|id| content.get(id).is_some())
        .map(String::from)
        .collect();
    if grants.is_empty() {
        return None;
    }
    let mut rules = ForgeRules {
        grants,
        // Spec 03 (item types): Enchant Item allows powers costing 200 or less.
        limits: BTreeMap::from([(ENCHANT_ITEM.to_string(), 200)]),
        max_powers: Some(4),
        // Up to 4 charges per forged item.
        max_charges: Some(4),
        ..ForgeRules::default()
    };
    for entry in content.entries() {
        match &entry.record {
            Record::ItemType(t) => {
                rules.types.insert(
                    t.id.clone(),
                    ForgeType {
                        base_cost: i64::from(t.base_cost),
                        bonus_cost: 0,
                    },
                );
                let attack: &[&str] = match t.id.as_str() {
                    "core:itemType/bow" | "core:itemType/staff" | "core:itemType/wand" => {
                        &["unitRanged"]
                    }
                    "core:itemType/jewelry" => &["unitMelee", "unitRanged"],
                    "core:itemType/axe" => &["unitMelee", "unitRanged"],
                    _ => &["unitMelee"],
                };
                rules.attack_stats.insert(
                    t.id.clone(),
                    attack.iter().map(|a| String::from(*a)).collect(),
                );
                if t.id == "core:itemType/jewelry" {
                    rules.numeric_cost_pct.insert(t.id.clone(), 200);
                }
                if t.slot == "core:slot/magic-weapon" {
                    rules.spell_charge_types.insert(t.id.clone());
                    rules.weapon_types.insert(t.id.clone());
                } else if t.slot == "core:slot/weapon" {
                    rules.weapon_types.insert(t.id.clone());
                }
            }
            Record::ItemPower(p) => {
                if let Some(group) = &p.group {
                    rules.numeric.insert(
                        p.id.clone(),
                        NumericPower {
                            group: group.clone(),
                            stats: p.stats.iter().map(|b| (b.stat.clone(), b.bonus)).collect(),
                        },
                    );
                }
                rules.powers.insert(
                    p.id.clone(),
                    ForgePower {
                        cost: i64::from(p.cost),
                        realm: p.realm.clone(),
                        min_books: i64::from(p.min_books),
                        allowed_on: p.allowed_on.clone(),
                    },
                );
            }
            Record::WizardTrait(r) => {
                let percent: i64 = r
                    .cast_cost
                    .iter()
                    .filter(|c| matches!(c.scope, CastScope::Item))
                    .map(|c| c.percent)
                    .sum();
                if percent > 0 {
                    rules.reductions.insert(r.id.clone(), percent);
                }
            }
            Record::Spell(sp) => {
                // ITM-06: a combat spell may be put into an item as charges; the cost of one
                // charge is the spell's combat cost times 20 (spec 04, standard).
                if let Some(cost) = sp.combat_cost {
                    rules.spells.insert(sp.id.clone(), i64::from(cost) * 20);
                }
            }
            _ => {}
        }
    }
    // ITM-03: Artificer -50% and Runemaster -25%, additive. Neither wizard_trait record carries an item
    // cast cost, so the spec's numbers stand here for the wizard_trait records that exist.
    for (wizard_trait, percent) in [
        ("core:wizardTrait/artificer", 50),
        ("core:wizardTrait/runemaster", 25),
    ] {
        if content.get(wizard_trait).is_some() {
            rules
                .reductions
                .entry(wizard_trait.to_string())
                .or_insert(percent);
        }
    }
    Some(rules)
}

/// The vault, equip and anvil numbers (ITM-05, T-110) of content that gives `vaultItemSlots`
/// (Core): the slot kind of each item type, the slots of each hero record, a 50% anvil, 20
/// mana to send an item (ITM-05), and the prefab relics loaded from content (T-810a, T-819).
fn item_rules(
    content: &Content,
    values: &BTreeMap<String, i64>,
) -> Result<Option<ItemRules>, SetupError> {
    let Some(cap) = values.get("vaultItemSlots") else {
        return Ok(None);
    };
    let mut slot_of = BTreeMap::new();
    let mut hero_slots = BTreeMap::new();
    let mut prefabs = Vec::new();
    for entry in content.entries() {
        match &entry.record {
            Record::ItemType(t) => {
                slot_of.insert(t.id.clone(), t.slot.clone());
            }
            Record::Unit(u) if !u.item_slots.is_empty() => {
                hero_slots.insert(u.id.clone(), u.item_slots.clone());
            }
            Record::PrefabItem(p) => {
                let bonuses = parse_prefab_stats(
                    &p.item_type,
                    p.note.as_deref(),
                );
                let name = p
                    .name_key
                    .as_deref()
                    .and_then(|k| k.rsplit('/').next())
                    .map(title_case_slug);
                prefabs.push(mysteries_core::items::PrefabItem {
                    record: p.item_type.clone(),
                    powers: p.powers.clone(),
                    value: p.value,
                    books: p
                        .requires_books
                        .iter()
                        .map(|(k, &v)| (k.clone(), i64::from(v)))
                        .collect(),
                    spell: p.spell.clone(),
                    charges: p.charges,
                    name,
                    bonuses,
                });
            }
            _ => {}
        }
    }
    Ok(Some(ItemRules {
        vault_cap: narrow::<u32>("vaultItemSlots", *cap)?,
        anvil_pct: 50,
        send_mana: 20,
        slot_of,
        hero_slots,
        prefabs,
    }))
}

/// Parses `"Stats: +1 attack, +3 defence."` from a prefab item's note into stat
/// keys (`unitMelee`, `unitRanged`, `unitDefence`, `toHit`, `unitResistance`, `unitMoves`, etc.).
fn parse_prefab_stats(item_type: &str, note: Option<&str>) -> BTreeMap<String, i64> {
    let mut out = BTreeMap::new();
    let Some(note) = note else {
        return out;
    };
    let Some(rest) = note.strip_prefix("Stats: ") else {
        return out;
    };
    let is_ranged_type = matches!(
        item_type,
        "core:itemType/bow" | "core:itemType/staff" | "core:itemType/wand"
    );
    for part in rest.trim_end_matches('.').split(", ") {
        let part = part.trim();
        let Some((num_str, label)) = part.split_once(' ') else {
            continue;
        };
        let Ok(val) = num_str.parse::<i64>() else {
            continue;
        };
        let key = match label.trim() {
            "attack" if is_ranged_type => "unitRanged",
            "attack" => "unitMelee",
            "defence" => "unitDefence",
            "to-hit" => "toHit",
            "resistance" => "unitResistance",
            "moves" => "unitMoves",
            "spell skill" => "spellSkill",
            "spell save" => "spellSave",
            _ => continue,
        };
        *out.entry(key.to_string()).or_insert(0) += val;
    }
    out
}

fn title_case_slug(slug: &str) -> String {
    slug.split('-')
        .filter(|w| !w.is_empty())
        .map(|w| {
            let mut chars = w.chars();
            match chars.next() {
                Some(first) => {
                    let mut s = first.to_uppercase().to_string();
                    s.push_str(chars.as_str());
                    s
                }
                None => String::new(),
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}

/// The stat bonuses of each item power that has any (ITM-02, T-809c).
fn item_stats(content: &Content) -> BTreeMap<String, Vec<(String, i64)>> {
    let mut map: BTreeMap<String, Vec<(String, i64)>> = content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::ItemPower(p) if !p.stats.is_empty() && p.group.is_none() => Some((
                p.id.clone(),
                p.stats.iter().map(|b| (b.stat.clone(), b.bonus)).collect(),
            )),
            _ => None,
        })
        .collect();
    // Common stat-granting core item powers whose records carry no `stats` array yet.
    for (id, bonuses) in [
        (
            "core:itemPower/bless",
            vec![
                ("unitDefence".to_string(), 1),
                ("unitResistance".to_string(), 1),
            ],
        ),
        (
            "core:itemPower/lion-heart",
            vec![
                ("unitMelee".to_string(), 3),
                ("unitResistance".to_string(), 3),
            ],
        ),
        (
            "core:itemPower/resist-elements",
            vec![
                ("unitDefence".to_string(), 3),
                ("unitResistance".to_string(), 3),
            ],
        ),
        (
            "core:itemPower/resist-magic",
            vec![("unitResistance".to_string(), 5)],
        ),
        (
            "core:itemPower/elemental-armour",
            vec![
                ("unitDefence".to_string(), 3),
                ("unitResistance".to_string(), 3),
            ],
        ),
        (
            "core:itemPower/invulnerability",
            vec![("unitDefence".to_string(), 2)],
        ),
    ] {
        if content.get(id).is_some() {
            map.entry(id.to_string()).or_insert(bonuses);
        }
    }
    map
}

/// The wizard_trait cast-cost reductions as `(wizard_trait, percent, scope)` rows (MAG-12, T-814), in the
/// order `wizard_trait_reductions` builds them.
fn cast_reductions(content: &Content) -> Vec<(String, i64, String)> {
    super::wizard_trait_reductions(content)
        .into_iter()
        .map(|r| {
            let scope = match r.scope {
                mysteries_rules_core::casting::ReductionScope::Realm(realm) => {
                    format!("realm:{realm}")
                }
                mysteries_rules_core::casting::ReductionScope::Summon => "summon".to_string(),
                mysteries_rules_core::casting::ReductionScope::Item => "item".to_string(),
            };
            (r.wizard_trait, r.percent, scope)
        })
        .collect()
}

/// The resistance bonuses of every ability and spell record that has any (CMB-25, T-814b).
fn resistance_bonuses(content: &Content) -> BTreeMap<String, Vec<(u32, Vec<String>)>> {
    content
        .entries()
        .iter()
        .filter_map(|entry| {
            let (id, list) = match &entry.record {
                Record::Ability(a) => (&a.id, &a.resistance),
                Record::Spell(sp) => (&sp.id, &sp.resistance),
                _ => return None,
            };
            (!list.is_empty()).then(|| {
                (
                    id.clone(),
                    list.iter().map(|b| (b.bonus, b.against.clone())).collect(),
                )
            })
        })
        .collect()
}
