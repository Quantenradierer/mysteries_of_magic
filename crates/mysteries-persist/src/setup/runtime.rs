//! The Core runtime a game plays with (T-801a): the phase rules, the battle rules, the score hook
//! and the core option defaults, installed on a `GameState` from a frozen content load. The state
//! holds no function pointers in its bytes, so a loaded game installs the same wiring again.
//! The content readers here moved out of `mysteries-scenarios`, which calls them.

use std::collections::{BTreeMap, BTreeSet};

use mysteries_core::options::OptionValue;
use mysteries_core::GameState;
use mysteries_modhost::{Content, Record, UnitClass};
use mysteries_rules_core::encounter::Creature;
use mysteries_session::pipeline::{PhaseDef, TurnPipeline};

use super::{content_rule_constants, terrain_code_of, SetupError};

/// The volcano terrain record's ID after its namespace (`core:terrain/volcano`, T-204): the
/// volcano power term counts owned squares of its code. Test content may add one of its own.
const VOLCANO_TERRAIN: &str = ":terrain/volcano";

/// Whether a spell category names a curse (WLD-09, T-825a): `city curse`, `node curse`,
/// `combat unit curse` and the like. The Nightshade phase auto-dispels only these, so a blessing
/// such as Prosperity (`city enchantment`) survives it.
fn is_curse_category(category: &str) -> bool {
    category
        .split(|c: char| !c.is_alphanumeric())
        .any(|word| word.eq_ignore_ascii_case("curse"))
}

fn table(what: &str, e: &dyn core::fmt::Debug) -> SetupError {
    SetupError::Table(format!("{what}: {e:?}"))
}

/// The city content the city phases read: buildings, terrain, specials, races, events,
/// difficulty tables and the Grand Vizier profile.
pub fn city_content(
    content: &Content,
) -> Result<mysteries_rules_core::phase::CityContent, SetupError> {
    let values = content_rule_constants(content);
    let mut buildings = Vec::new();
    let mut land = mysteries_rules_core::catchment::Landscape::default();
    // Node production (CTY-10, WLD-06): optional rule constants, by realm. A missing key gives
    // the realm no bonus; the Core values come from the content tickets.
    for (key, realm) in [
        ("chaosNodeProductionPct", "core:realm/chaos"),
        ("natureNodeProductionPct", "core:realm/nature"),
    ] {
        if let Some(pct) = values.get(key) {
            land.node_production_pct.insert(realm.into(), *pct);
        }
    }
    // A terrain's map code is its interned index, as `new_game` writes it. A
    // special's code is its place among the special records plus one, so 0 is none.
    let mut special_code = 0u8;
    let mut races = BTreeMap::new();
    // The starting experience level of a building's units (CTY-17, UNT-04, T-825a): the record's
    // `startLevel`, by building ID. Fighters' Guild 1, Altar of Battle 2. A record with no
    // `startLevel` is left out, so test content keeps its results.
    let mut start_levels: BTreeMap<String, u8> = BTreeMap::new();
    let mut outpost_pcts: Vec<(u32, i64)> = Vec::new();
    let mut event_types = Vec::new();
    let growth_divisor = values
        .get("growthPopulationUnit")
        .copied()
        .unwrap_or(1)
        .max(1);
    for entry in content.entries() {
        match &entry.record {
            Record::Difficulty(d) => outpost_pcts.push((d.index, d.outpost_pct.unwrap_or(100))),
            Record::Building(b) => {
                let (food, max_size) = match b.id.as_str() {
                    "core:building/granary" => (
                        values.get("granaryFood").copied().unwrap_or(0),
                        values.get("granaryPopulation").copied().unwrap_or(0),
                    ),
                    "core:building/farmers-market" => (
                        values.get("farmersMarketFood").copied().unwrap_or(0),
                        values.get("farmersMarketPopulation").copied().unwrap_or(0),
                    ),
                    "core:building/foresters-guild" => {
                        (values.get("foresterFood").copied().unwrap_or(0), 0)
                    }
                    _ => (0, 0),
                };
                let mut terrain_food_tenths = BTreeMap::new();
                for (tid, &tenths) in &b.terrain_food_tenths {
                    if let Some(code) = terrain_code_of(content, tid) {
                        terrain_food_tenths.insert(code, tenths);
                    }
                }
                buildings.push(mysteries_rules_core::phase::BuildingBonus {
                    id: b.id.clone(),
                    content: mysteries_rules_core::city::content_source(
                        content.index_of(&b.id).map_or(0, u32::from),
                    ),
                    production_pct: b.production_pct,
                    gold_pct: b.gold_pct,
                    growth: b.growth / growth_divisor,
                    food,
                    max_size,
                    housing: b.housing,
                    special_pct: b.special_pct,
                    rebel_relief: b.rebel_relief,
                    trade_goods: b.trade_goods,
                    power: i64::from(b.power),
                    research: i64::from(b.research),
                    weapon_grade: b.weapon_grade,
                    farmer_food: b.farmer_food,
                    terrain_food_tenths,
                });
                if b.start_level > 0 {
                    start_levels.insert(b.id.clone(), b.start_level);
                }
            }
            Record::Terrain(t) => {
                let code = terrain_code_of(content, &t.id)
                    .ok_or_else(|| SetupError::Terrain(format!("{} is not indexed", t.id)))?;
                land.food_tenths.insert(code, i64::from(t.food_tenths));
                if t.production_pct != 0 {
                    land.production_pct.insert(code, t.production_pct);
                }
                if t.sailable {
                    land.sailable.insert(code);
                }
                // The terrain gold bonus (ECO-01, T-825a): River 20, Shore 10. A terrain with no
                // `goldPct` is left out, so test content keeps its results.
                if t.gold_pct != 0 {
                    land.gold_pct.insert(code, t.gold_pct);
                }
                // The volcano power term counts squares of this code (T-204, design).
                if t.id.ends_with(VOLCANO_TERRAIN) {
                    land.volcano = Some(code);
                }
            }
            Record::Race(r) => {
                races.insert(
                    r.id.clone(),
                    mysteries_rules_core::phase::RaceTrait {
                        production: r.production,
                        double_gold: r.double_gold,
                        outpost_growth: r.outpost_growth,
                        trade_gold: r.trade_gold,
                        growth: r.growth / growth_divisor,
                    },
                );
            }
            Record::Event(e) => {
                let effects = e
                    .effects
                    .iter()
                    .map(|v| {
                        mysteries_rules_core::event_effects::parse(v)
                            .map_err(|err| SetupError::Table(format!("{}: {err}", e.id)))
                    })
                    .collect::<Result<Vec<_>, _>>()?;
                event_types.push(mysteries_rules_core::event_pick::EventType {
                    id: e.id.clone(),
                    weight: e.weight,
                    good: e.good,
                    picks_victim: matches!(e.victim, mysteries_modhost::EventVictim::Wizard),
                    exclusivity_group: e.exclusivity_group.clone(),
                    minimum_turn: e.minimum_turn,
                    effects,
                    end: e
                        .end_trigger
                        .as_ref()
                        .map(mysteries_rules_core::event_effects::parse_end)
                        .transpose()
                        .map_err(|err| SetupError::Table(format!("{}: {err}", e.id)))?,
                });
            }
            Record::Special(sp) => {
                special_code += 1;
                let yield_ = mysteries_rules_core::catchment::SpecialYield {
                    gold: i64::from(sp.gold),
                    max_size: i64::from(sp.max_size),
                    weapon_grade: sp.weapon_grade,
                    outpost_growth: sp.outpost_growth,
                    power: i64::from(sp.power),
                    unit_cost_pct: sp.unit_cost_pct,
                };
                land.specials.insert(special_code, yield_);
                if !sp.dispels_curses_with.is_empty() {
                    land.dispels_curses_with
                        .insert(special_code, sp.dispels_curses_with.clone());
                }
            }
            // The curse catalogue (WLD-09, T-825a): a spell whose category names a curse is one the
            // Nightshade phase auto-dispels. A combat curse names no city enchantment, so listing it
            // is harmless.
            Record::Spell(sp) => {
                if is_curse_category(&sp.category) {
                    land.curses.insert(sp.id.clone());
                }
                // A global enchantment spell may also grant a starting level (CTY-17, T-825a).
                if sp.start_level > 0 {
                    start_levels.insert(sp.id.clone(), sp.start_level);
                }
            }
            _ => {}
        }
    }
    // The map codes the event effects name (T-138b): a special's code is its place among the
    // special records plus one, a terrain's its interned index.
    let special_ids: Vec<&str> = content
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Special(sp) => Some(sp.id.as_str()),
            _ => None,
        })
        .collect();
    for event in &mut event_types {
        for effect in &mut event.effects {
            effect
                .resolve(
                    &|id| {
                        special_ids
                            .iter()
                            .position(|s| *s == id)
                            .and_then(|i| u32::try_from(i + 1).ok())
                    },
                    &|id| terrain_code_of(content, id).map(u32::from),
                )
                .map_err(|err| SetupError::Table(format!("{}: {err}", event.id)))?;
        }
    }
    let build_profile = content
        .entries()
        .iter()
        .find_map(|entry| match &entry.record {
            Record::AiProfile(p) if p.build.is_some() => super::ai_build_profile(content, &p.id),
            _ => None,
        });
    let mut no_mineral_cost_cut = BTreeSet::new();
    for entry in content.entries() {
        if let Record::Unit(u) = &entry.record {
            if matches!(
                u.battle_spell.as_deref(),
                Some("core:spell/fireball" | "core:spell/doom-bolt")
            ) {
                no_mineral_cost_cut.insert(u.id.clone());
            }
        }
    }
    let city = mysteries_rules_core::phase::CityContent::new(&values, buildings, land)
        .map_err(|e| table("city content", &e))?
        .with_races(races)
        .with_start_levels(start_levels)
        .with_no_mineral_cost_cut(no_mineral_cost_cut)
        .with_event_types(event_types)
        .with_outpost_pcts({
            outpost_pcts.sort();
            outpost_pcts.into_iter().map(|(_, pct)| pct).collect()
        })
        .with_ai_city_pcts(ai_city_pcts(content))
        .with_neutral_growth(
            mysteries_rules_core::NeutralGrowth::from_values(&values)
                .map_err(|e| table("neutral growth", &e))?,
        );
    Ok(match build_profile {
        Some(profile) => city.with_build_profile(profile),
        None => city,
    })
}

/// The experience content the `core:xp` phase reads (T-074).
pub fn xp_content(content: &Content) -> Result<mysteries_rules_core::XpContent, SetupError> {
    mysteries_rules_core::XpContent::new(&content_rule_constants(content))
        .map_err(|e| table("xp content", &e))
}

/// The healing content the `core:heal` phase reads (T-074a). No Beastkeepers' Guild share is set.
pub fn heal_content(content: &Content) -> Result<mysteries_rules_core::HealContent, SetupError> {
    mysteries_rules_core::HealContent::new(&content_rule_constants(content), None)
        .map_err(|e| table("heal content", &e))
}

/// The upkeep content the upkeep and caps phases read.
pub fn upkeep_content(
    content: &Content,
) -> Result<mysteries_rules_core::UpkeepContent, SetupError> {
    let values = content_rule_constants(content);
    let mut units = Vec::new();
    let mut buildings = Vec::new();
    for (index, entry) in content.entries().iter().enumerate() {
        match &entry.record {
            Record::Unit(u) => units.push(mysteries_rules_core::UnitUpkeep {
                id: u.id.clone(),
                content: mysteries_rules_core::city::content_source(index as u32),
                cost: i64::from(u.cost),
                gold: u.upkeep_gold.map(i64::from),
                mana: i64::from(u.upkeep_mana),
                normal: u.class == UnitClass::Normal
                    && u.movement != mysteries_modhost::content::Movement::Sailing,
                hero: u.class == UnitClass::Hero,
                type_index: (u.id == "core:unit/gabriel").then_some(0x22),
            }),
            Record::Building(b) => buildings.push(mysteries_rules_core::BuildingUpkeep {
                id: b.id.clone(),
                gold: i64::from(b.upkeep),
            }),
            _ => {}
        }
    }
    Ok(
        mysteries_rules_core::UpkeepContent::new(&values, units, buildings)
            .map_err(|e| table("upkeep content", &e))?
            .with_ai_city_pcts(ai_city_pcts(content)),
    )
}

/// The offers phase's content (T-079): the unit records a mercenary offer can draw, the heroes and
/// the hero level table.
pub fn offer_content(
    content: &Content,
    constants: mysteries_rules_core::OfferConstants,
) -> mysteries_rules_core::OfferContent {
    let lunarias: BTreeSet<&str> = content
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Race(r) if r.lunarias => Some(r.id.as_str()),
            _ => None,
        })
        .collect();
    let mut mercenaries: Vec<mysteries_rules_core::offers::MercenaryUnit> = content
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Unit(u)
                if u.class == UnitClass::Normal
                    && !u.founds_city
                    && !u.no_offer
                    && u.movement != mysteries_modhost::content::Movement::Sailing =>
            {
                Some(mysteries_rules_core::offers::MercenaryUnit {
                    id: u.id.clone(),
                    cost: i64::from(u.cost),
                    lunarias: lunarias.contains(u.race.as_str()),
                })
            }
            _ => None,
        })
        .collect();
    mercenaries.sort_by(|a, b| a.id.cmp(&b.id));
    let mut heroes: Vec<mysteries_rules_core::offers::HeroOffer> = content
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Unit(u) if u.class == UnitClass::Hero && !u.no_offer => {
                Some(mysteries_rules_core::offers::HeroOffer {
                    id: u.id.clone(),
                    cost: i64::from(u.cost),
                    books: u
                        .requires_books
                        .iter()
                        .map(|(realm, n)| (realm.clone(), i64::from(*n)))
                        .collect(),
                })
            }
            _ => None,
        })
        .collect();
    heroes.sort_by(|a, b| a.id.cmp(&b.id));
    // The hero experience table gives each level's starting XP (HER-05).
    let hero_level_xp = content
        .entries()
        .iter()
        .find_map(|e| match &e.record {
            Record::ExperienceTable(t) if t.id.ends_with("/hero") => Some(
                t.levels
                    .iter()
                    .map(|l| i64::from(l.xp.unwrap_or(0)))
                    .collect(),
            ),
            _ => None,
        })
        .unwrap_or_default();
    mysteries_rules_core::OfferContent {
        constants,
        mercenaries,
        heroes,
        hero_level_xp,
    }
}

/// The casting costs of the overland phase (T-186): book constants from `ruleConstants` (absent
/// means no book reduction) and the wizard_trait reductions of the content load.
pub fn casting_costs(
    content: &Content,
) -> Result<mysteries_rules_core::overland::CastCosts, SetupError> {
    let values = content_rule_constants(content);
    let constants = mysteries_rules_core::casting::CastConstants::from_values(&values).ok();
    let reductions = super::wizard_trait_reductions(content);
    let costs = mysteries_rules_core::overland::CastCosts::new(constants, reductions)
        .map_err(|e| table("casting costs", &e))?;
    Ok(
        match mysteries_rules_core::casting::evil_omens_percent(&values) {
            Some(pct) => costs.with_evil_omens(pct),
            None => costs,
        },
    )
}

/// The neutral phase's content (design, WLD-39 to WLD-43) at difficulty index `difficulty`:
/// the ship and settler records a raid may not copy, the lair site kinds, and every non-hero unit
/// record with its realm (a unit with none is a normal unit, realm "") and cost.
pub fn neutral_content(
    content: &Content,
    difficulty: u32,
) -> Result<mysteries_rules_core::NeutralContent, SetupError> {
    let values = content_rule_constants(content);
    let constants = mysteries_rules_core::NeutralConstants::from_values(&values)
        .map_err(|e| table("neutral constants", &e))?;
    let ocean = terrain_code_of(content, "core:terrain/ocean")
        .ok_or_else(|| SetupError::Terrain("core:terrain/ocean is not indexed".into()))?;
    let mut raider_excluded = Vec::new();
    let mut lair_kinds = Vec::new();
    let mut units = Vec::new();
    let summon_cost = super::summon_costs(content);
    for entry in content.entries() {
        match &entry.record {
            Record::Unit(u) => {
                if u.class == UnitClass::Ship
                    || u.founds_city
                    || u.movement == mysteries_modhost::content::Movement::Sailing
                {
                    raider_excluded.push(u.id.clone());
                }
                if u.class != UnitClass::Hero {
                    units.push(Creature {
                        id: u.id.clone(),
                        realm: u.realm.clone().unwrap_or_default(),
                        cost: super::creature_cost(u, &summon_cost),
                    });
                }
            }
            Record::Site(s) if s.role == mysteries_modhost::SiteRole::Lair => {
                lair_kinds.push(s.id.clone());
            }
            _ => {}
        }
    }
    // WLD-43: buildings that raise a neutral city's garrison limit are not in the content yet.
    Ok(mysteries_rules_core::NeutralContent {
        constants,
        difficulty,
        ocean,
        raider_excluded,
        lair_kinds,
        life_realm: "core:realm/life".into(),
        normal_realm: String::new(),
        death_realm: "core:realm/death".into(),
        units,
        support: BTreeMap::new(),
        unit_capacity: mysteries_rules_core::capacity::UnitCapacity::from_values(&values)
            .map_err(|e| table("unit capacity", &e))?,
    })
}

/// The AI cities' difficulty percentages by difficulty index, from the difficulty records' `aiCity`
/// blocks (AI-09, T-097b). A record with no block, or a missing field, is 100.
pub fn ai_city_pcts(content: &Content) -> Vec<mysteries_rules_core::ai_difficulty::AiCityPcts> {
    let mut rows: Vec<(u32, mysteries_rules_core::ai_difficulty::AiCityPcts)> = content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Difficulty(d) => {
                let block = d.ai_city.clone().unwrap_or_default();
                let or = |v: Option<i64>| v.unwrap_or(100);
                Some((
                    d.index,
                    mysteries_rules_core::ai_difficulty::AiCityPcts {
                        pop_growth: or(block.pop_growth_percent),
                        production: or(block.production_percent),
                        gold: or(block.gold_percent),
                        mana: or(block.mana_percent),
                        food: or(block.food_percent),
                        research: or(block.research_percent),
                        building_upkeep: or(block.building_upkeep_percent),
                        unit_gold_upkeep: or(block.unit_gold_upkeep_percent),
                    },
                ))
            }
            _ => None,
        })
        .collect();
    rows.sort_by_key(|(index, _)| *index);
    rows.into_iter().map(|(_, pcts)| pcts).collect()
}

/// Installs the offers phase (T-079) when the content has its constants.
pub fn install_offers(state: &mut GameState, content: &Content) {
    if let Ok(constants) =
        mysteries_rules_core::OfferConstants::from_values(&content_rule_constants(content))
    {
        mysteries_rules_core::install_offers_phase(state, offer_content(content, constants));
    }
}

/// Installs the research phase and the overland casting phase (T-154, design, T-186): the
/// pipeline names them, so they must be registered before it runs.
pub fn install_research(state: &mut GameState, content: &Content) -> Result<(), SetupError> {
    let spells = || super::spell_catalogue(content).map_err(|e| table("spell rules", &e));
    mysteries_rules_core::research::install(state, spells()?);
    mysteries_rules_core::research::install_wizard_traits(
        state,
        super::wizard_trait_picks(content),
    );
    mysteries_rules_core::overland::install(state, spells()?, casting_costs(content)?);
    Ok(())
}

/// The overland spell effects of the content (T-811, T-813, T-813a, T-813b): every spell record's
/// `summon:` and `overland:` effects, read once, with the hero list, the volcano code and the water
/// codes they need. The terrain and special codes are the ones the map stores (a terrain's interned
/// index, a special's place among the special records plus one).
pub fn overland_effects(
    content: &Content,
) -> Result<
    (
        mysteries_rules_core::overland_spells::Wiring,
        Vec<(
            String,
            mysteries_rules_core::overland_spells::OverlandEffect,
        )>,
    ),
    SetupError,
> {
    use mysteries_rules_core::overland_spells::{parse, Wiring};
    let terrain = |id: &str| terrain_code_of(content, id);
    let specials: Vec<&str> = content
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Special(sp) => Some(sp.id.as_str()),
            _ => None,
        })
        .collect();
    let special = |id: &str| {
        specials
            .iter()
            .position(|s| *s == id)
            .and_then(|i| u8::try_from(i + 1).ok())
    };
    let mut wiring = Wiring::default();
    let mut hero_entries: Vec<(&str, &str, usize, String)> = Vec::new();
    let mut bindings = Vec::new();
    for entry in content.entries() {
        match &entry.record {
            Record::Spell(spell) => {
                for effect in &spell.effects {
                    if let Some(parsed) = parse(effect, &terrain, &special)
                        .map_err(|e| SetupError::Table(format!("{}: {e}", spell.id)))?
                    {
                        bindings.push((spell.id.clone(), parsed));
                    }
                }
            }
            Record::Unit(u) if u.class == UnitClass::Hero && !u.no_offer => {
                hero_entries.push((
                    entry.mod_id.as_str(),
                    entry.file.as_str(),
                    entry.index,
                    u.id.clone(),
                ));
            }
            Record::Terrain(t) => {
                let Some(code) = terrain_code_of(content, &t.id) else {
                    continue;
                };
                if t.id.ends_with(VOLCANO_TERRAIN) {
                    wiring.volcano = Some(code);
                }
                if t.sailable {
                    wiring.water.push(code);
                }
            }
            _ => {}
        }
    }
    // Preserve each content file's record order (HER-11: summonHero=0,24 / 24,34).
    hero_entries.sort_by(|a, b| (a.0, a.1, a.2, a.3.as_str()).cmp(&(b.0, b.1, b.2, b.3.as_str())));
    wiring.heroes = hero_entries.into_iter().map(|(_, _, _, id)| id).collect();
    Ok((wiring, bindings))
}

/// Installs the overland spell effects (T-811, T-813, T-813a, T-813b) on `state`.
pub fn install_overland_spells(state: &mut GameState, content: &Content) -> Result<(), SetupError> {
    let (wiring, bindings) = overland_effects(content)?;
    mysteries_rules_core::overland_spells::install(state, &wiring, &bindings);
    // The area and global dispel spells (T-815).
    let dispels: Vec<_> = content
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Spell(sp) => Some(sp),
            _ => None,
        })
        .flat_map(|sp| {
            sp.effects.iter().filter_map(move |ef| {
                match mysteries_rules_core::combat_spell::CombatEffect::parse(ef)? {
                    mysteries_rules_core::combat_spell::CombatEffect::Dispel {
                        kind,
                        true_spell,
                    } => Some((
                        sp.id.clone(),
                        kind,
                        true_spell,
                        i64::from(sp.overland_cost.unwrap_or(0)),
                    )),
                    _ => None,
                }
            })
        })
        .collect();
    mysteries_rules_core::combat_spells::install_dispels(state, &dispels);
    Ok(())
}

/// The overland rules of the spell records (T-812): the `enchant_effects::Catalogue` of their
/// `city:`, `node:` and `global:` effect strings. An unknown string is a setup error.
pub fn enchant_rules(
    content: &Content,
) -> Result<BTreeMap<String, Vec<(String, i64)>>, SetupError> {
    let records: BTreeMap<String, Vec<String>> = content
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Spell(s) => Some((s.id.clone(), s.effects.clone())),
            _ => None,
        })
        .collect();
    mysteries_rules_core::enchant_effects::Catalogue::from_effects(&records)
        .map(|c| c.into_rules())
        .map_err(|e| SetupError::Table(format!("{}: unknown effect {}", e.record, e.effect)))
}

/// Installs the Core runtime wiring on `state` from `content`: the base phase and battle rules,
/// the city, power, events and history phases, upkeep and caps, xp, healing, offers, research and
/// spell casting, the neutral and diplomacy phases, and the score hook. The wiring is not state:
/// call it again on a state rebuilt by `load`, and it plays the same turns. A new game also calls
pub fn install_core_runtime(state: &mut GameState, content: &Content) -> Result<(), SetupError> {
    mysteries_rules_core::install(state);
    state.ruleset_mut().enchant_rules = enchant_rules(content)?;
    mysteries_rules_core::install_city_phases(state, city_content(content)?);
    mysteries_rules_core::install_upkeep_phases(state, upkeep_content(content)?);
    mysteries_rules_core::install_xp_phase(state, xp_content(content)?);
    mysteries_rules_core::install_heal_phase(state, heal_content(content)?);
    install_offers(state, content);
    install_research(state, content)?;
    install_overland_spells(state, content)?;
    let values = content_rule_constants(content);
    let difficulty = match state
        .meta()
        .game_options
        .get(mysteries_rules_core::outpost::DIFFICULTY_OPTION)
    {
        Some(OptionValue::Int(i)) => u32::try_from(*i).unwrap_or(0),
        _ => 0,
    };
    if mysteries_rules_core::NeutralConstants::from_values(&values).is_ok() {
        mysteries_rules_core::install_neutral_phase(
            state,
            neutral_content(content, difficulty)?,
        );
    }
    if let Ok(constants) = mysteries_rules_core::DiplomacyConstants::from_values(&values) {
        mysteries_rules_core::install_diplomacy_phase(state, constants);
    }
    if let Ok(spells) = super::spell_catalogue(content) {
        let mut exclusive_realms = BTreeMap::new();
        for entry in content.entries() {
            if let Record::Realm(r) = &entry.record {
                exclusive_realms.insert(r.id.clone(), r.exclusive_with.clone());
            }
        }
        mysteries_rules_core::diplomacy::install_diplomacy_hooks(
            state,
            std::sync::Arc::new(spells),
            exclusive_realms,
        );
    }
    if let Ok(constants) = mysteries_rules_core::score::score_constants_from_values(&values) {
        mysteries_rules_core::install_score(state, constants);
    }
    if let Ok(mut levels) = mysteries_rules_core::combat::combat_levels_from_values(&values) {
        let to_bonus =
            |l: &mysteries_modhost::content::ExperienceLevel| mysteries_core::battle::LevelBonus {
                melee: i64::from(l.melee),
                to_hit: i64::from(l.to_hit) * 10,
                defence: i64::from(l.defence),
                resistance: i64::from(l.resistance),
                hits: i64::from(l.hits),
            };
        for entry in content.entries() {
            if let Record::ExperienceTable(t) = &entry.record {
                if t.id.ends_with("/normal") && !t.levels.is_empty() {
                    levels.bonus = t.levels.iter().map(to_bonus).collect();
                } else if t.id.ends_with("/hero") && !t.levels.is_empty() {
                    levels.hero_bonus = t.levels.iter().map(to_bonus).collect();
                }
            }
        }
        mysteries_rules_core::combat::install_combat_levels(state, levels);
    }
    if let Ok(city) = mysteries_rules_core::combat::city_battle_from_values(
        &values,
        "core:building/city-walls".into(),
    ) {
        mysteries_rules_core::combat::install_city_battles(state, city);
    }
    Ok(())
}

/// The turn pipeline of a content load (T-802): its `turnPipeline` records' phases, base and mod,
/// with each window's neutral step. A phase naming a rule no phase rule has is caught by
/// `TurnPipeline::check_rules` against an installed state, not here.
pub fn turn_pipeline(content: &Content) -> Result<TurnPipeline, SetupError> {
    let input = mysteries_modhost::turn_pipeline_phases(content);
    let def = |p: &mysteries_modhost::TurnPhase| PhaseDef {
        id: p.id.clone(),
        rule: p.rule.clone(),
        window: p.window,
        before: p.before.clone(),
        after: p.after.clone(),
    };
    let base: Vec<PhaseDef> = input.base.iter().map(def).collect();
    let mods: Vec<PhaseDef> = input.mods.iter().map(def).collect();
    let mut pipeline = TurnPipeline::build(&base, &mods)
        .map_err(|e| SetupError::Table(format!("turn pipeline: {e:?}")))?;
    for phase in input.base.iter().chain(&input.mods) {
        if let Some(rule) = &phase.neutral {
            pipeline = pipeline
                .with_neutral(&phase.id, rule)
                .map_err(|e| SetupError::Table(format!("turn pipeline neutral: {e:?}")))?;
        }
    }
    Ok(pipeline)
}
