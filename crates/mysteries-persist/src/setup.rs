//! New-game setup as host commands (T-056; design). `setup_catalogue` reads the setup records of
//! a content load; `apply_plan` gives each seat its controller and wizard, the wizard its starting
//! gold and each capital its owner. Each step is one logged setup command, so a save replays it.

mod ai_wizards;
mod ruleset;
mod runtime;
mod scripts;
mod world;
pub use ruleset::{
    content_builds, content_rule_constants, ruleset_from_content, strategic_rules, terrain_code_of,
    SetupError,
};
pub use runtime::{
    ai_city_pcts, casting_costs, city_content, enchant_rules, heal_content,
    install_core_runtime, install_offers, install_overland_spells, install_research,
    neutral_content, offer_content, overland_effects, turn_pipeline, upkeep_content,
    xp_content,
};
pub use scripts::{
    install_script_host, installed_script_modules, ScriptModRecord, ScriptSetupError,
};
pub use world::{core_world, CoreWorld};

use std::collections::BTreeMap;

use crate::{initial_state_with, pipeline_with, GameSetup, InitialError};
use mysteries_core::state::SeatController;
use mysteries_core::Command;
use mysteries_modhost::content::{CastScope, Movement, Rarity};
use mysteries_modhost::{Content, Record};
use mysteries_rules_core::ai_build::BuildProfile;
use mysteries_rules_core::ai_profile::{AiProfileSpec, ObjectiveSpec, PersonalitySpec};
use mysteries_rules_core::ai_start::AiStartRules;
use mysteries_rules_core::casting::{
    ReductionScope, WizardTraitReduction, WIZARD_TRAIT_SOURCE_BASE,
};
use mysteries_rules_core::city::content_source;
use mysteries_rules_core::combat_spell::CombatEffect;
use mysteries_rules_core::encounter::{Creature, Draw, Formula};
use mysteries_rules_core::encounter_sites::{GuardianSpec, GuardianTables, LairTypeSpec};
use mysteries_rules_core::setup_options::{Catalogue, SetupPlan};
use mysteries_rules_core::site_mapgen::{PlaneSites, SiteKind, SiteRole, SiteTables};
use mysteries_rules_core::spells::{
    RankRow, Rarity as SpellRarity, SpellCatalogue, SpellContent, SpellSpec,
};
use mysteries_rules_core::wizard::{
    RaceSpec, RealmSpec, WizardCatalogue, WizardCatalogueError, WizardContent, WizardTraitSpec,
};
use mysteries_session::{ControllerKind, SessionError, SessionHost};
use mysteries_std::ids::SeatId;

pub use ai_wizards::{banners_by_realm, plan_ai_wizards, starting_spells, AiWizardOptions};

/// Maps each wizard_trait ID in `content` to its starting casting-skill bonus.
pub fn wizard_trait_bonuses(content: &Content) -> BTreeMap<String, i64> {
    content
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::WizardTrait(r) => Some((r.id.clone(), r.skill_bonus)),
            _ => None,
        })
        .collect()
}

/// The setup content of a load: difficulties and banners in their index order, and every
/// `ruleConstants` value by name.
pub fn setup_catalogue(content: &Content) -> Catalogue {
    let mut difficulties: Vec<(u32, String, i64)> = Vec::new();
    let mut banners: Vec<(u32, String)> = Vec::new();
    let mut constants = BTreeMap::new();
    let mut ai_start = BTreeMap::new();
    for entry in content.entries() {
        match &entry.record {
            Record::Difficulty(d) => {
                difficulties.push((d.index, d.id.clone(), d.starting_gold));
                if let Some(start) = &d.ai_start {
                    ai_start.insert(
                        d.id.clone(),
                        AiStartRules {
                            picks: start.picks,
                            extra_spells: start.extra_spells.clone(),
                            races: start.races.clone(),
                            target_bonus: start.target_bonus.unwrap_or(0),
                            fill_realms: start.fill_realms.clone(),
                        },
                    );
                }
            }
            Record::Banner(b) => banners.push((b.index, b.id.clone())),
            Record::RuleConstants(r) => constants.extend(r.values.clone()),
            _ => {}
        }
    }
    difficulties.sort();
    banners.sort();
    Catalogue {
        difficulties: difficulties
            .into_iter()
            .map(|(_, id, gold)| (id, gold))
            .collect(),
        banners: banners.into_iter().map(|(_, id)| id).collect(),
        constants,
        ai_start,
    }
}

/// The cheapest overland casting cost of each spell that summons a unit, by unit ID.
pub(crate) fn summon_costs(content: &Content) -> BTreeMap<&str, u32> {
    let mut summon_cost: BTreeMap<&str, u32> = BTreeMap::new();
    for entry in content.entries() {
        let Record::Spell(spell) = &entry.record else {
            continue;
        };
        let Some(cost) = spell.overland_cost else {
            continue;
        };
        for effect in &spell.effects {
            if let Some(unit) = effect.strip_prefix("summon:") {
                let slot = summon_cost.entry(unit).or_insert(cost);
                *slot = (*slot).min(cost);
            }
        }
    }
    summon_cost
}

/// A unit's guardian/rampage cost: `guardianCost` when set, else its overland cost,
/// else the cheapest spell that summons it.
pub(crate) fn creature_cost(
    u: &mysteries_modhost::content::Unit,
    summon_cost: &BTreeMap<&str, u32>,
) -> u32 {
    match u.guardian_cost {
        Some(cost) => cost,
        None if u.cost > 0 => u.cost,
        None => summon_cost.get(u.id.as_str()).copied().unwrap_or(0),
    }
}

/// The guardian tables of a content load (T-063a): every site kind's guardian spec, and the
/// creature list from the unit records that have a realm and a cost. `difficulty` is the index of
/// the chosen difficulty, 0 (Intro) to 4 (Impossible). A load with no guardian records gives no
/// specs, so no site gets guardians.
pub fn guardian_tables(content: &Content, difficulty: u32) -> GuardianTables {
    let mut kinds = Vec::new();
    for entry in content.entries() {
        let Record::Site(r) = &entry.record else {
            continue;
        };
        let Some(g) = &r.guardians else {
            continue;
        };
        kinds.push(GuardianSpec {
            kind: r.id.clone(),
            budget: Formula {
                base: g.budget.base,
                step: g.budget.step,
                sides: g.budget.sides,
            },
            realms: g.realms.iter().map(|w| (w.id.clone(), w.weight)).collect(),
            treasure: g
                .treasure
                .iter()
                .map(|t| {
                    let kind = match t.kind {
                        mysteries_modhost::TreasureKind::Gold => Draw::Gold,
                        mysteries_modhost::TreasureKind::Mana => Draw::Mana,
                        mysteries_modhost::TreasureKind::Item => Draw::Item,
                        mysteries_modhost::TreasureKind::Prisoner => Draw::Prisoner,
                        mysteries_modhost::TreasureKind::Spell => Draw::Spell,
                        mysteries_modhost::TreasureKind::Book => Draw::Book,
                    };
                    (kind, t.weight)
                })
                .collect(),
            lunarius_budget: g.lunarius_budget.map(|b| Formula {
                base: b.base,
                step: b.step,
                sides: b.sides,
            }),
            first_spell: g.first_spell,
            first_spell_die: g.first_spell_die,
            book_realm: g.book_realm.clone(),
        });
    }
    let summon_cost = summon_costs(content);
    let creatures = content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            // A transport is never a guardian (standard: `Transport == 0`).
            Record::Unit(u) if u.transport == 0 => u.realm.as_ref().map(|realm| Creature {
                id: u.id.clone(),
                realm: realm.clone(),
                cost: creature_cost(u, &summon_cost),
            }),
            _ => None,
        })
        .filter(|c| c.cost > 0)
        .collect();
    GuardianTables {
        difficulty,
        creatures,
        kinds,
    }
}

/// The combat blocks of a content load's unit records that carry one, by record ID (T-047a), as
/// the JSON object a new-game setup keeps (`NewGameSetup::unit_profiles`, design).
pub fn unit_profiles(content: &Content) -> serde_json::Value {
    let blocks: serde_json::Map<String, serde_json::Value> = content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Unit(u) => u.combat.as_ref().map(|c| {
                let mut block = serde_json::json!({
                    "figures": c.figures,
                    "hits": c.hits,
                    "melee": c.melee,
                    "defence": c.defence,
                    "to_hit": u.to_hit,
                    "to_defend": u.to_defend,
                });
                // The ranged strength is written only when the record has a ranged attack, so
                // records without one keep their existing block (T-089e). Its shots per figure
                // come with it (T-197).
                if let (Some(r), Some(object)) = (&u.ranged, block.as_object_mut()) {
                    object.insert("ranged".into(), serde_json::json!(r.strength));
                    object.insert("ammo".into(), serde_json::json!(r.ammo));
                    if r.kind == mysteries_modhost::content::RangedKind::Magic {
                        object.insert("ranged_magic".into(), serde_json::json!(true));
                    }
                }
                // The resistance is written only when the record has one (T-203), so the
                // setups of records without one keep their bytes.
                if let (true, Some(object)) = (u.resistance > 0, block.as_object_mut()) {
                    object.insert("resistance".into(), serde_json::json!(u.resistance));
                }
                (u.id.clone(), block)
            }),
            _ => None,
        })
        .collect();
    serde_json::Value::Object(blocks)
}

/// The profile name a movement value stands for.
pub fn movement_profile(movement: Movement) -> &'static str {
    match movement {
        Movement::Walking => "walking",
        Movement::Sailing => "sailing",
        Movement::Swimming => "swimming",
        Movement::Flying => "flying",
    }
}

/// The movement blocks of a content load's unit records that have a movement other than walking
/// or carry units, by record ID (T-075, design), as the JSON object a new-game setup keeps
/// (`NewGameSetup::unit_movement`). Empty when no record has either.
pub fn unit_movement(content: &Content) -> serde_json::Value {
    let blocks: serde_json::Map<String, serde_json::Value> = content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Unit(u)
                if u.transport > 0 || u.movement != Movement::Walking || u.moves > 0 =>
            {
                let mut block = serde_json::json!({
                    "movement": movement_profile(u.movement),
                    "transport": u.transport,
                });
                if u.moves > 0 {
                    block["moves"] = serde_json::json!(u.moves * 2);
                }
                Some((u.id.clone(), block))
            }
            _ => None,
        })
        .collect();
    serde_json::Value::Object(blocks)
}

/// The ability IDs of the unit records that have any, by record ID, as the JSON object a new-game
/// setup keeps (`NewGameSetup::unit_abilities`, UNT-06, design). Empty when no record has one.
pub fn unit_abilities(content: &Content) -> serde_json::Value {
    let blocks: serde_json::Map<String, serde_json::Value> = content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Unit(u) if !u.abilities.is_empty() => {
                Some((u.id.clone(), serde_json::json!(u.abilities)))
            }
            _ => None,
        })
        .collect();
    serde_json::Value::Object(blocks)
}

/// The ability values of the unit records that have any, by record ID then ability ID, as the JSON
/// object a new-game setup keeps (`NewGameSetup::unit_ability_values`, design). Null when none.
pub fn unit_ability_values(content: &Content) -> serde_json::Value {
    let blocks: serde_json::Map<String, serde_json::Value> = content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Unit(u) if !u.ability_values.is_empty() => {
                Some((u.id.clone(), serde_json::json!(u.ability_values)))
            }
            _ => None,
        })
        .collect();
    if blocks.is_empty() {
        return serde_json::Value::Null;
    }
    serde_json::Value::Object(blocks)
}

/// The battle effects of the spell records that have any, by record ID, as the JSON object a
/// new-game setup keeps (`NewGameSetup::enchant_effects`, T-720): the `combat:modifier` and
/// `combat:ability` strings of a record's `effects`. Null when none.
pub fn enchant_effects(content: &Content) -> serde_json::Value {
    let blocks: serde_json::Map<String, serde_json::Value> = content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Spell(s) => {
                let list: Vec<&String> = s
                    .effects
                    .iter()
                    .filter(|e| {
                        matches!(
                            CombatEffect::parse(e),
                            Some(CombatEffect::Modifier { .. } | CombatEffect::Ability(_))
                        )
                    })
                    .collect();
                (!list.is_empty()).then(|| (s.id.clone(), serde_json::json!(list)))
            }
            _ => None,
        })
        .collect();
    if blocks.is_empty() {
        return serde_json::Value::Null;
    }
    serde_json::Value::Object(blocks)
}

/// The AI profile record `id` of a content load, as the setup rolls from it (T-097). `None` when
/// the load has no such record.
pub fn ai_profile_spec(content: &Content, id: &str) -> Option<AiProfileSpec> {
    content
        .entries()
        .iter()
        .find_map(|entry| match &entry.record {
            Record::AiProfile(p) if p.id == id => Some(AiProfileSpec {
                id: p.id.clone(),
                personalities: p
                    .personalities
                    .iter()
                    .map(|x| PersonalitySpec {
                        id: x.id.clone(),
                        modifier: x.modifier,
                        name_key: x.name_key.clone(),
                        realm_weights: x.realm_weights.clone(),
                        wizard_trait_weights: x.wizard_trait_weights.clone(),
                        barred_realms: x.barred_realms.iter().cloned().collect(),
                    })
                    .collect(),
                objectives: p
                    .objectives
                    .iter()
                    .map(|x| ObjectiveSpec {
                        id: x.id.clone(),
                        name_key: x.name_key.clone(),
                        realm_weights: x.realm_weights.clone(),
                        wizard_trait_weights: x.wizard_trait_weights.clone(),
                    })
                    .collect(),
            }),
            _ => None,
        })
}

/// The combat spell scoring weights of AI profile `id` (T-094a1, CMB-29). `None` when the load has
/// no such record or the record has no `combat` block.
pub fn ai_combat_profile(
    content: &Content,
    id: &str,
) -> Option<mysteries_rules_core::ai_combat::CombatProfile> {
    let profile = content
        .entries()
        .iter()
        .find_map(|entry| match &entry.record {
            Record::AiProfile(p) if p.id == id => Some(p),
            _ => None,
        })?;
    let c = profile.combat.as_ref()?;
    Some(mysteries_rules_core::ai_combat::CombatProfile {
        damage: c.damage,
        kill: c.kill,
        buff: c.buff,
        debuff: c.debuff,
        ability: c.ability,
        battlefield: c.battlefield,
        summon: c.summon,
        mana: c.mana,
        defending_pct: c.defending_pct,
        damaged_pct: c.damaged_pct,
        min_score: c.min_score,
    })
}

/// The research, casting and initiative data of AI profile `id` (T-101, T-101a): the `magic` and
/// `initiative` blocks joined with the spell records' categories and costs. `None` when the load
/// has no such record or the record has neither block.
pub fn ai_magic_profile(
    content: &Content,
    id: &str,
) -> Option<mysteries_rules_core::ai_magic::MagicProfile> {
    use mysteries_rules_core::ai_magic::{category_rank, MagicProfile};
    let profile = content
        .entries()
        .iter()
        .find_map(|entry| match &entry.record {
            Record::AiProfile(p) if p.id == id => Some(p),
            _ => None,
        })?;
    if profile.magic.is_none() && profile.initiative.is_none() {
        return None;
    }
    let mut out = MagicProfile::default();
    if let Some(m) = &profile.magic {
        out.curse_hostility = m.curse_hostility;
        out.max_cast_turns = m.max_cast_turns;
        for entry in content.entries() {
            let Record::Spell(spell) = &entry.record else {
                continue;
            };
            if let Some(r) = category_rank(&spell.category, &m.research) {
                out.research_rank.insert(spell.id.clone(), r);
            }
            if let Some(r) = category_rank(&spell.category, &m.cast) {
                out.cast_rank.insert(spell.id.clone(), r);
            }
            if let Some(r) = category_rank(&spell.category, &m.curse) {
                out.curse_rank.insert(spell.id.clone(), r);
            }
            if category_rank(&spell.category, &m.once).is_some() {
                out.once.insert(spell.id.clone());
            }
            if let Some(cost) = spell.research_cost {
                out.research_cost.insert(spell.id.clone(), i64::from(cost));
            }
            if let Some(cost) = spell.overland_cost {
                out.cast_cost.insert(spell.id.clone(), i64::from(cost));
            }
            if let Some(t) = &spell.targets {
                out.targets.insert(spell.id.clone(), t.clone());
            }
        }
    }
    if let Some(i) = &profile.initiative {
        out.hero_gold_pct = i.hero_gold_pct;
        out.mercenary_min_turn = i.mercenary_min_turn;
        out.mercenary_gold_divisor = i.mercenary_gold_divisor;
        out.merchant_gold_pct = i.merchant_gold_pct;
        out.proposal_cooldown = i.proposal_cooldown;
        out.proposal_margin = i.proposal_margin;
    }
    Some(out)
}

/// The military thresholds and raze scoring of AI profile `id` (T-822a, AI-08, DIP-06).
/// `None` when the load has no such record or the record has no `military` block.
pub fn ai_military_profile(
    content: &Content,
    id: &str,
) -> Option<mysteries_rules_core::ai_military::MilitaryProfile> {
    let profile = content
        .entries()
        .iter()
        .find_map(|entry| match &entry.record {
            Record::AiProfile(p) if p.id == id => Some(p),
            _ => None,
        })?;
    let m = profile.military.as_ref()?;
    Some(mysteries_rules_core::ai_military::MilitaryProfile {
        garrison_min: m.garrison_min,
        capital_garrison_min: m.capital_garrison_min,
        annoyed_unit_pct: m.annoyed_unit_pct,
        annoyed_city_pct: m.annoyed_city_pct,
        warlike_pct: m.warlike_pct,
        jihad_pct: m.jihad_pct,
        site_radius: m.site_radius,
        site_clear_pct: m.site_clear_pct,
        max_stack: m.max_stack,
        retreat_pct: m.retreat_pct,
        retreat_chance_pct: m.retreat_chance_pct,
        raze: mysteries_rules_core::raze::RazeTable {
            maniacal: m.raze.maniacal,
            ruthless: m.raze.ruthless,
            aggressive: m.raze.aggressive,
            chaotic: m.raze.chaotic,
            peaceful: m.raze.peaceful,
            lawful_related: m.raze.lawful_related,
            lawful_unrelated: m.raze.lawful_unrelated,
            few: m.raze.few,
            few_survivors: m.raze.few_survivors,
            chaotic_floor: m.raze.chaotic_floor,
        },
    })
}

/// The build data of AI profile `id` for the city production planner (T-099): the weights, the
/// categories and the objectives' bump tables. `None` when the load has no such record or the
/// record has no `build` block.
pub fn ai_build_profile(content: &Content, id: &str) -> Option<BuildProfile> {
    use mysteries_rules_core::ai_build::{
        category_index, SettleRules, TaxPlan, BUILDING_CATEGORIES,
    };
    let profile = content
        .entries()
        .iter()
        .find_map(|entry| match &entry.record {
            Record::AiProfile(p) if p.id == id => Some(p),
            _ => None,
        })?;
    let build = profile.build.as_ref()?;
    let mut out = BuildProfile::default();
    for (name, weight) in &build.base {
        if let Some(i) = category_index(name).filter(|i| *i < BUILDING_CATEGORIES) {
            out.base[i] = *weight;
        }
    }
    for (building, name) in &build.categories {
        if let Some(i) = category_index(name).filter(|i| *i < BUILDING_CATEGORIES) {
            out.categories.insert(building.clone(), i);
        }
    }
    out.forced = build.forced.clone();
    out.trade_goods = build.trade_goods.clone();
    out.housing = build.housing.clone();
    out.city_walls = build.city_walls.clone();
    out.tax = build.tax.as_ref().map(|t| TaxPlan {
        low_gold: t.low_gold,
        high_gold: t.high_gold,
        low_step: t.low_step,
        normal_step: t.normal_step,
        high_step: t.high_step,
    });
    out.settle = build.settle.map(|s| SettleRules {
        radius: s.radius,
        min_land: s.min_land,
        poor_min_land: s.poor_min_land,
    });
    for objective in &profile.objectives {
        out.poor_sites.push(objective.settles_poor_sites);
        let mut row = [0i64; 10];
        for (name, bump) in &objective.build_bumps {
            if let Some(i) = category_index(name) {
                row[i] = *bump;
            }
        }
        out.bumps.push(row);
        out.splits
            .push(objective.split.map(|s| [s.mana, s.research, s.skill]));
    }
    Some(out)
}

/// The wizard rules of a content load (T-057): the difficulties and the `ruleConstants` from
/// `setup_catalogue`, plus the realm, wizard_trait and race records. Fails when a prerequisite or
/// availability expression does not compile.
pub fn wizard_catalogue(content: &Content) -> Result<WizardCatalogue, WizardCatalogueError> {
    let setup = setup_catalogue(content);
    let mut input = WizardContent {
        difficulties: setup.difficulties.into_iter().map(|(id, _)| id).collect(),
        constants: setup.constants,
        ..WizardContent::default()
    };
    for entry in content.entries() {
        match &entry.record {
            Record::Realm(r) => input.realms.push(RealmSpec {
                id: r.id.clone(),
                exclusive_with: r.exclusive_with.clone(),
            }),
            Record::WizardTrait(r) => input.wizard_traits.push(WizardTraitSpec {
                id: r.id.clone(),
                picks: r.picks,
                skill_bonus: r.skill_bonus,
                requires: r.requires.clone(),
            }),
            Record::Race(r) => input.races.push(RaceSpec {
                id: r.id.clone(),
                availability: r.availability.clone(),
            }),
            _ => {}
        }
    }
    WizardCatalogue::new(input)
}

/// The wizard_trait cast-cost reductions of a content load (MAG-12, design): every reduction of every
/// `wizard_trait` record, in wizard_trait ID order then record order. Each gets the content source
/// `WIZARD_TRAIT_SOURCE_BASE + n`, labelled with its wizard_trait's ID.
pub fn wizard_trait_reductions(content: &Content) -> Vec<WizardTraitReduction> {
    let mut wizard_traits: Vec<&mysteries_modhost::content::WizardTrait> = content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::WizardTrait(r) => Some(r),
            _ => None,
        })
        .collect();
    wizard_traits.sort_by(|a, b| a.id.cmp(&b.id));
    let mut out = Vec::new();
    for wizard_trait in wizard_traits {
        for reduction in &wizard_trait.cast_cost {
            let index = WIZARD_TRAIT_SOURCE_BASE + out.len() as u32;
            out.push(WizardTraitReduction {
                wizard_trait: wizard_trait.id.clone(),
                content: content_source(index),
                percent: reduction.percent,
                scope: match &reduction.scope {
                    CastScope::Realm(realm) => ReductionScope::Realm(realm.clone()),
                    CastScope::Summon => ReductionScope::Summon,
                    CastScope::Item => ReductionScope::Item,
                },
            });
        }
    }
    out
}

/// The spell rules of a content load (T-080): every `spell` record and every `spellRanks` row.
/// Fails when two spells share an ID or two rows share a book count.
pub fn spell_catalogue(
    content: &Content,
) -> Result<SpellCatalogue, mysteries_rules_core::spells::SpellCatalogueError> {
    let mut input = SpellContent::default();
    let mut wizard_trait_start_spells: BTreeMap<String, Vec<String>> = BTreeMap::new();
    for entry in content.entries() {
        match &entry.record {
            Record::Spell(s) => input.spells.push(SpellSpec {
                id: s.id.clone(),
                realm: s.realm.clone(),
                rarity: match s.rarity {
                    Rarity::Common => SpellRarity::Common,
                    Rarity::Uncommon => SpellRarity::Uncommon,
                    Rarity::Rare => SpellRarity::Rare,
                    Rarity::VeryRare => SpellRarity::VeryRare,
                },
                research_cost: s.research_cost.map(i64::from),
                overland_cost: s.overland_cost.map(i64::from),
                global: s.global,
                enchantment: s.enchantment,
                upkeep: s.upkeep.map(i64::from),
                category: s.category.clone(),
                target: match &s.targets {
                    None => None,
                    Some(text) => Some(
                        mysteries_core::targeting::TargetRule::parse(text).ok_or_else(|| {
                            mysteries_rules_core::spells::SpellCatalogueError::UnknownTarget(
                                text.clone(),
                            )
                        })?,
                    ),
                },
            }),
            Record::SpellRanks(r) => input.rows.push(RankRow {
                books: r.books,
                counts: [r.common, r.uncommon, r.rare, r.very_rare],
                starts: [r.start_common, r.start_uncommon, r.start_rare, 0],
            }),
            Record::WizardTrait(r) if !r.start_spells.is_empty() => {
                wizard_trait_start_spells.insert(r.id.clone(), r.start_spells.clone());
            }
            _ => {}
        }
    }
    SpellCatalogue::new(input)
        .map(|cat| cat.with_wizard_trait_start_spells(wizard_trait_start_spells))
}

/// The site kinds of a content load (T-059, design). `ocean` is the ocean code and
/// `terrain_code` maps a terrain ID to its code. Fails when the tower record has no terrain, or
/// its terrain is unknown. The kinds are checked by `SiteGenerator::new`.
pub fn site_tables(
    content: &Content,
    ocean: u8,
    terrain_code: &dyn Fn(&str) -> Option<u8>,
) -> Result<SiteTables, String> {
    let mut kinds = Vec::new();
    let mut tower_terrain = None;
    for entry in content.entries() {
        let Record::Site(r) = &entry.record else {
            continue;
        };
        let role = match r.role {
            mysteries_modhost::SiteRole::Node => SiteRole::Node,
            mysteries_modhost::SiteRole::Tower => SiteRole::Tower,
            mysteries_modhost::SiteRole::Lair => SiteRole::Lair,
        };
        if role == SiteRole::Tower {
            let id = r
                .terrain
                .as_deref()
                .ok_or("a tower record names no terrain")?;
            let code = terrain_code(id).ok_or_else(|| format!("unknown tower terrain {id}"))?;
            tower_terrain = Some(code);
        }
        kinds.push(SiteKind {
            id: r.id.clone(),
            role,
            count: r.count,
            per_plane: r
                .per_plane
                .iter()
                .map(|p| PlaneSites {
                    count: p.count,
                    power_min: p.power_min,
                    power_max: p.power_max,
                    type_cap: p.type_cap,
                    type_floor: p.type_floor,
                })
                .collect(),
            spacing: r
                .spacing
                .iter()
                .map(|s| {
                    let of = match s.of {
                        mysteries_modhost::SiteRole::Node => SiteRole::Node,
                        mysteries_modhost::SiteRole::Tower => SiteRole::Tower,
                        mysteries_modhost::SiteRole::Lair => SiteRole::Lair,
                    };
                    (of, s.min)
                })
                .collect(),
            relax_every: r.relax_every.unwrap_or(0),
            edge_min: r.edge_min.unwrap_or(0),
            types: r.types.iter().map(|t| (t.id.clone(), t.weight)).collect(),
            lair_types: r
                .lair_types
                .iter()
                .map(|t| LairTypeSpec {
                    id: t.id.clone(),
                    realms: t.realms.iter().map(|w| (w.id.clone(), w.weight)).collect(),
                    book_realm: t.book_realm.clone(),
                })
                .collect(),
        });
    }
    let tower_terrain = tower_terrain.ok_or("no tower record")?;
    Ok(SiteTables {
        node_power_pct: 100,
        ocean,
        tower_terrain,
        kinds,
    })
}

/// Why a new game does not start: its setup does not build, or the plan does not apply.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum StartError {
    Initial(InitialError),
    Session(SessionError),
}

/// Starts a new game: the initial state of `setup` (its map and capitals), a host whose seats
/// are the plan's (human seats local, the rest with `ai_profile`), and the plan applied as logged
/// setup commands. The browser start and the native tests build games this way.
///
/// A Core setup given its content load (T-803) is a Core game: its host runs the content's
/// turn pipeline with the standard and phase rules. Without content, or for any other setup,
/// the host has the empty pipeline.
pub fn start_game(
    setup: &GameSetup,
    plan: &SetupPlan,
    ai_profile: &str,
    content: Option<&Content>,
) -> Result<SessionHost, StartError> {
    start_game_with(setup, plan, ai_profile, content, false)
}

/// [`start_game`] for a hotseat game (T-851): with `all_local`, every seat is a `Local` controller,
/// the AI seats included, since one page drives them all (an AI seat is still set to its AI profile).
pub fn start_game_with(
    setup: &GameSetup,
    plan: &SetupPlan,
    ai_profile: &str,
    content: Option<&Content>,
    all_local: bool,
) -> Result<SessionHost, StartError> {
    let state = initial_state_with(setup, content).map_err(StartError::Initial)?;
    let pipeline =
        pipeline_with(setup, content).map_err(|e| StartError::Initial(InitialError::Core(e)))?;
    let kinds: BTreeMap<SeatId, ControllerKind> = plan
        .seats
        .iter()
        .map(|s| {
            let kind = if s.human || all_local {
                ControllerKind::Local
            } else {
                ControllerKind::Ai
            };
            (SeatId(s.seat.into()), kind)
        })
        .collect();
    let mut host = SessionHost::sequential(state, kinds).with_pipeline(pipeline);
    apply_plan(&mut host, plan, ai_profile).map_err(StartError::Session)?;
    Ok(host)
}

/// Applies a plan to the host of a new game built for it (one capital per seat, in seat order).
/// Human seats get `LocalHuman`; every other seat gets the AI profile `ai_profile`.
pub fn apply_plan(
    host: &mut SessionHost,
    plan: &SetupPlan,
    ai_profile: &str,
) -> Result<(), SessionError> {
    let mut owners: Vec<(SeatId, u32, Option<i64>)> = Vec::with_capacity(plan.seats.len());
    for s in &plan.seats {
        let seat = SeatId(s.seat.into());
        let controller = if s.human {
            SeatController::LocalHuman
        } else {
            SeatController::AiProfile {
                profile: ai_profile.into(),
            }
        };
        host.submit(seat, Command::SetSeat { seat, controller })?;
        host.submit(seat, Command::CreateWizard { seat })?;
        let wizard = host
            .state()
            .wizards
            .iter()
            .find(|(_, w)| w.seat == seat)
            .map(|(id, _)| id.0)
            .ok_or(SessionError::NoWizard(seat.0))?;
        host.submit(
            seat,
            Command::SetStartingGold {
                wizard,
                gold: s.gold,
            },
        )?;
        // T-930: persist held wizard_traits and chosen banner palette index into Wizard::options before
        // SetStartingSpells runs `draw_pools`, so wizard_trait `start_spells` are recognised.
        let wizard_traits: Vec<String> = s
            .start
            .as_ref()
            .map(|st| {
                st.wizard_traits
                    .iter()
                    .filter(|r| {
                        !r.is_empty() && r.as_str() != mysteries_core::magic::ALCHEMY_WIZARD_TRAIT
                    })
                    .cloned()
                    .collect()
            })
            .unwrap_or_default();
        if !wizard_traits.is_empty() || s.banner_index.is_some() {
            host.submit(
                seat,
                Command::SetStartingTraits {
                    wizard,
                    wizard_traits,
                    banner: s.banner_index,
                },
            )?;
        }
        // The picks: the Alchemy option first, so the capital's units read it when they take
        // their grade below (T-147).
        let mut grade = None;
        let mut picks = Vec::new();
        if let Some(start) = &s.start {
            grade = start.grade;
            host.submit(
                seat,
                Command::SetStartingWizard {
                    wizard,
                    realm_books: start.realm_books.clone(),
                    skill_points: start.skill_points,
                    alchemy: start.alchemy,
                },
            )?;
            picks = start.picks.clone();
        }
        // The starting spells and the learnable pool (T-154a, design). Run even when `s.start`
        // is `None` (e.g. Quick Start / random start) so the wizard still gets Magic Spirit,
        // Arcane learnable spells, and normal initial research offers instead of only Spell of
        // Mastery. A game with no spell rules installed and no picks logs nothing, as before.
        let has_pool_rule = host
            .state()
            .phase_rules()
            .get(mysteries_core::handler::SPELL_POOL_RULE)
            .is_some();
        if has_pool_rule || !picks.is_empty() {
            host.submit(seat, Command::SetStartingSpells { wizard, picks })?;
        }
        if !s.extra_spells.is_empty() {
            let spells = s.extra_spells.clone();
            host.submit(seat, Command::GrantStartingSpells { wizard, spells })?;
        }
        // The personality and objective of an AI seat (T-097, AI-01): rolled from the profile with
        // the books and wizard_traits the wizard holds, on a stream of the game seed, and logged as one
        // command so a replay reads the result instead of rolling again.
        if let (Some(profile), false) = (&plan.ai_profile, s.human) {
            let (books, held) = match &s.start {
                Some(start) => (
                    start.realm_books.clone(),
                    start.wizard_traits.iter().cloned().collect(),
                ),
                None => Default::default(),
            };
            let seed = host.state().meta().seed;
            let mut rng = mysteries_std::rng::Rng::from_seed(mysteries_std::hash::stream_seed(
                seed,
                "aiProfile",
                u64::from(wizard),
            ));
            let roll = profile.roll(&books, &held, &mut |sides| rng.die(sides));
            host.submit(
                seat,
                Command::SetAiProfile {
                    wizard,
                    personality: roll.personality,
                    objective: roll.objective,
                },
            )?;
        }
        owners.push((seat, wizard, grade));
    }
    // Only capitals get a wizard, never a neutral city (T-841): the cities with the fortress
    // component, or every city when the content marks none (test content).
    let all: Vec<(u32, bool)> = host
        .state()
        .cities
        .iter()
        .map(|(id, c)| {
            (
                id.0,
                c.c.contains_key(mysteries_rules_core::setup::FORTRESS),
            )
        })
        .collect();
    let cities: Vec<u32> = if all.iter().any(|(_, f)| *f) {
        all.iter().filter(|(_, f)| *f).map(|(id, _)| *id).collect()
    } else {
        all.iter().map(|(id, _)| *id).collect()
    };
    for (city, (seat, wizard, grade)) in cities.into_iter().zip(owners) {
        host.submit(seat, Command::SetCityOwner { city, wizard })?;
        if let Some(grade) = grade {
            host.submit(
                seat,
                Command::SetStartingGrade {
                    city,
                    key: mysteries_rules_core::weapons::WEAPON_GRADE.into(),
                    grade,
                },
            )?;
        }
    }
    Ok(())
}

/// The `ruleConstants` a new game's ruleset reads (T-195, design; score T-297): the treaty
/// (`dip.*`), loot (`loot.*`) and score (`score*`) values of the catalogue, as the JSON object a new-game setup keeps
/// (`NewGameSetup::rule_constants`), so a save needs no content.
pub fn rule_constants(catalogue: &Catalogue) -> serde_json::Value {
    let values: serde_json::Map<String, serde_json::Value> = catalogue
        .constants
        .iter()
        .filter(|(k, _)| {
            k.as_str() == crate::TIME_STOP_KEY
                || k.as_str() == crate::SUPPRESS_MAGIC_KEY
                || crate::RULE_CONSTANT_PREFIXES
                    .iter()
                    .any(|p| k.starts_with(p))
        })
        .map(|(k, v)| (k.clone(), serde_json::Value::from(*v)))
        .collect();
    serde_json::Value::Object(values)
}

/// The turns between the Continue saves (SYS-04, T-054): `ruleConstants` `autosaveInterval`.
/// 0 when the content does not give one, so no autosave is taken.
pub fn autosave_every(catalogue: &Catalogue) -> u32 {
    catalogue
        .constants
        .get("autosaveInterval")
        .and_then(|v| u32::try_from(*v).ok())
        .unwrap_or(0)
}

/// The named save slots (SYS-01, T-054): `ruleConstants` `saveSlots`. 0 when the content does not
/// give one. The Continue save is not one of them.
pub fn save_slots(catalogue: &Catalogue) -> u8 {
    catalogue
        .constants
        .get("saveSlots")
        .and_then(|v| u8::try_from(*v).ok())
        .unwrap_or(0)
}

/// The wizard_traits of a content load as `(ID, picks)`, in ID order: the list a site's wizard_trait reward
/// draws from.
pub fn wizard_trait_picks(content: &Content) -> Vec<(String, u32)> {
    let mut out: Vec<(String, u32)> = content
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::WizardTrait(r) => Some((r.id.clone(), r.picks)),
            _ => None,
        })
        .collect();
    out.sort();
    out
}
