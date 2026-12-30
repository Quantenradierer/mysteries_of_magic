//! Starting a new game from the new-game options (T-302, design). The page sends the options and
//! the setup numbers it reads from the Core content (difficulties, banners, rule constants,
//! terrain codes); this builds the `GameSetup` and starts the game with
//! `mysteries_persist::setup::start_game`. The content loader is not linked into the module: it costs
//! about 140 KB gzip, over the game module's ceiling.

use std::collections::BTreeMap;

use mysteries_modhost::{build_content_from_rows, Content};
use mysteries_persist::setup::StartError;
use mysteries_persist::setup::{core_world, rule_constants, start_game_with};
use mysteries_persist::{GameSetup, InitialError, NewGameSetup, TurnMode};
use mysteries_rules_core::abilities::core_registry;
use mysteries_rules_core::ai_profile::{AiProfileSpec, ObjectiveSpec, PersonalitySpec};
use mysteries_rules_core::ai_start::AiStartRules;
use mysteries_rules_core::combat_spell::CombatEffect;
use mysteries_rules_core::setup::CapitalSpec;
use mysteries_rules_core::setup_options::{plan, Catalogue, Land, Magic, SetupOptions};
use mysteries_rules_core::spells::{RankRow, Rarity, SpellCatalogue, SpellContent, SpellSpec};
use mysteries_rules_core::wizard::{is_lunarias, WizardSpec, WizardStart};
use mysteries_session::SessionHost;
use serde::Deserialize;
use serde_json::Value;

/// The capital when the request names none (provisional, design).
const DEFAULT_POPULATION: u32 = 4;
const DEFAULT_FARMERS: u32 = 3;
/// How many following seeds a start tries when the Core world does not build.
const SEED_RETRIES: u64 = 32;

/// One human seat's wizard choices (T-861).
#[derive(Deserialize)]
pub struct SeatStartWire {
    pub seat: u8,
    #[serde(default)]
    pub banner: String,
    #[serde(default)]
    pub picks: Vec<String>,
    #[serde(default)]
    pub books: BTreeMap<String, u32>,
    #[serde(default)]
    pub wizard_traits: Vec<String>,
}

/// What the page sends: the options as typed on the new-game screen and the content files.
#[derive(Deserialize)]
pub struct StartRequest {
    /// The game seed as a decimal string.
    pub seed: String,
    pub difficulty: String,
    /// Opponent wizards (the human is one more).
    pub opponents: u8,
    /// `small`, `medium` or `large`.
    pub land: String,
    /// `weak`, `normal` or `powerful`.
    pub magic: String,
    pub width: u16,
    pub height: u16,
    /// The human's banner; empty takes the first of the palette.
    #[serde(default)]
    pub banner: String,
    /// The human's starting spells (SET-11), checked against `books` and the spell rows (T-390).
    #[serde(default)]
    pub picks: Vec<String>,
    /// The human wizard's books, realm ID to count (T-390). With `picks` they make the human's
    /// `WizardStart`; both empty leaves the human's start as it was.
    #[serde(default)]
    pub books: BTreeMap<String, u32>,
    /// The spell rows the picks are checked against: ID, realm and rarity (T-390).
    #[serde(default)]
    pub spells: Vec<SpellWire>,
    /// The `spellRanks` rows: the learnable and starting counts by book count (T-390).
    #[serde(default)]
    pub spell_ranks: Vec<RankWire>,
    /// Difficulty IDs with their starting gold, easiest first.
    pub difficulties: Vec<(String, i64)>,
    /// Banner IDs in palette order.
    pub banners: Vec<String>,
    /// The named integers of every `ruleConstants` record.
    pub constants: BTreeMap<String, i64>,
    /// The terrain code that is not land, and the land codes.
    pub ocean: u8,
    pub terrains: Vec<u8>,
    /// The capital, from the `startingCity` record; absent takes the provisional default.
    #[serde(default)]
    pub capital: Option<CapitalSpec>,
    /// The race ID of each seat, in seat order: the human's first (SET-13, T-350). A capital takes
    /// its race's units from `capital.units_by_race`; with a race map, one race per seat is needed.
    #[serde(default)]
    pub races: Vec<String>,
    /// The wizard_traits of the human wizard (SET-07, T-805): with the content they decide which races it
    /// may take and, for the Lunarias wizard_trait, that its capital stands on Lunarius (WLD-31).
    #[serde(default)]
    pub wizard_traits: Vec<String>,
    /// The human wizard's name and portrait index (SET-07, T-828): the page's labels; the rules read neither.
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub portrait: u32,
    /// The wizard start of each human seat in a hotseat game (T-861, LP-09): books, starting
    /// spells, wizard_traits and banner by seat. Seat 0 falls back to `books`, `picks`, `wizard_traits` and
    /// `banner` when it has no entry; a human seat with no entry keeps the random start.
    #[serde(default)]
    pub seats: Vec<SeatStartWire>,
    /// A hotseat start with no human seat: every wizard is an AI and the page only watches (the
    /// AI-vs-AI mode). Without it a hotseat start with no human seat is refused.
    #[serde(default)]
    pub spectate: bool,
    /// The AI profile ID of every AI seat, from the `aiProfile` record (T-350, design).
    pub ai_profile: String,
    /// The `aiStart` block of each difficulty record that has one, by difficulty ID (T-097b1).
    #[serde(default)]
    pub ai_start: BTreeMap<String, AiStartWire>,
    /// The `aiProfile` record `ai_profile` names, as the content row (T-097, design): its
    /// personalities and objectives. Absent: the AI wizards roll none.
    #[serde(default)]
    pub ai_profile_spec: Option<AiProfileWire>,
    /// The unit tables of the Core unit records (T-310), as `mysteries_persist::setup::unit_profiles`,
    /// `unit_movement`, `unit_abilities` and `unit_ability_values` build them: JSON objects by
    /// record ID. Absent or null: left empty.
    #[serde(default)]
    pub unit_profiles: Value,
    #[serde(default)]
    pub unit_movement: Value,
    #[serde(default)]
    pub unit_abilities: Value,
    #[serde(default)]
    pub unit_ability_values: Value,
    /// The battle effects of the enchantment spell records, by record ID (T-720), as
    /// `mysteries_persist::setup::enchant_effects` builds them. Abilities the core registry lacks are
    /// dropped. Absent or null: none.
    #[serde(default)]
    pub enchant_effects: Value,
    /// Every row of the Core content after the page's mod load (T-803), flattened. With rows
    /// the game is a Core game: the content's ruleset, phase rules, option options, two-plane
    /// world and turn pipeline (`mysteries_persist::initial_state_with`). Absent or empty: the game of
    /// the numbers above only (the spike and test starts).
    #[serde(default)]
    pub content: Vec<Value>,
    /// The schema version the `content` rows are written in; absent: the current one (the rows
    /// came through the mod loader). The raw Core files are the version of their manifest.
    #[serde(default)]
    pub content_schema: Option<u32>,
    /// The Random Events setting (SYS-02, T-854): false starts the game with events off. Absent
    /// means on.
    #[serde(default = "events_on")]
    pub random_events: bool,
    /// The Fog of War setting: false starts the game with the whole map revealed. Absent means on.
    #[serde(default = "events_on")]
    pub fog_of_war: bool,
}

fn events_on() -> bool {
    true
}

/// A spell row as the page sends it. `rarity` is `common`, `uncommon`, `rare` or `veryRare`.
#[derive(Clone, Debug, Deserialize)]
pub struct SpellWire {
    pub id: String,
    pub realm: String,
    pub rarity: String,
}

/// A `spellRanks` row as the page sends it: counts and starting counts per rarity, most common
/// first (`starts` has no very rare entry).
#[derive(Clone, Debug, Deserialize)]
pub struct RankWire {
    pub books: u32,
    pub counts: [u32; 4],
    pub starts: [u32; 3],
}

/// The spell rules of the request rows, for the check of the picks.
fn spell_catalogue(spells: Vec<SpellWire>, ranks: Vec<RankWire>) -> Result<SpellCatalogue, String> {
    let mut input = SpellContent::default();
    for s in spells {
        let rarity = match s.rarity.as_str() {
            "common" => Rarity::Common,
            "uncommon" => Rarity::Uncommon,
            "rare" => Rarity::Rare,
            "veryRare" => Rarity::VeryRare,
            other => return Err(format!("unknown rarity {other} of {}", s.id)),
        };
        input.spells.push(SpellSpec {
            category: String::new(),
            id: s.id,
            realm: s.realm,
            rarity,
            research_cost: None,
            overland_cost: None,
            target: None,
            global: false,
            enchantment: false,
            upkeep: None,
        });
    }
    for r in ranks {
        input.rows.push(RankRow {
            books: r.books,
            counts: r.counts,
            starts: [r.starts[0], r.starts[1], r.starts[2], 0],
        });
    }
    SpellCatalogue::new(input).map_err(|e| format!("{e:?}"))
}

/// An `aiStart` block as the page sends it (camelCase, as in the difficulty record).
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiStartWire {
    #[serde(default)]
    pub picks: Option<i64>,
    #[serde(default)]
    pub extra_spells: BTreeMap<String, Vec<String>>,
    #[serde(default)]
    pub races: Vec<String>,
    #[serde(default)]
    pub target_bonus: Option<i64>,
    #[serde(default)]
    pub fill_realms: Vec<String>,
}

impl From<AiStartWire> for AiStartRules {
    fn from(w: AiStartWire) -> Self {
        AiStartRules {
            picks: w.picks,
            extra_spells: w.extra_spells,
            races: w.races,
            target_bonus: w.target_bonus.unwrap_or(0),
            fill_realms: w.fill_realms,
        }
    }
}

/// An `aiProfile` content row as the page sends it (camelCase, as in the record file; the fields
/// the start does not read, such as `kind`, are ignored).
#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiProfileWire {
    pub id: String,
    #[serde(default)]
    pub personalities: Vec<PersonalityWire>,
    #[serde(default)]
    pub objectives: Vec<ObjectiveWire>,
}

/// One personality of an [`AiProfileWire`].
#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PersonalityWire {
    pub id: String,
    pub modifier: i64,
    #[serde(default)]
    pub name_key: Option<String>,
    #[serde(default)]
    pub realm_weights: BTreeMap<String, i64>,
    #[serde(default)]
    pub wizard_trait_weights: BTreeMap<String, i64>,
    #[serde(default)]
    pub barred_realms: Vec<String>,
}

/// One objective of an [`AiProfileWire`].
#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ObjectiveWire {
    pub id: String,
    #[serde(default)]
    pub name_key: Option<String>,
    #[serde(default)]
    pub realm_weights: BTreeMap<String, i64>,
    #[serde(default)]
    pub wizard_trait_weights: BTreeMap<String, i64>,
}

impl From<AiProfileWire> for AiProfileSpec {
    fn from(w: AiProfileWire) -> Self {
        AiProfileSpec {
            id: w.id,
            personalities: w
                .personalities
                .into_iter()
                .map(|p| PersonalitySpec {
                    id: p.id,
                    modifier: p.modifier,
                    name_key: p.name_key,
                    realm_weights: p.realm_weights,
                    wizard_trait_weights: p.wizard_trait_weights,
                    barred_realms: p.barred_realms.into_iter().collect(),
                })
                .collect(),
            objectives: w
                .objectives
                .into_iter()
                .map(|o| ObjectiveSpec {
                    id: o.id,
                    name_key: o.name_key,
                    realm_weights: o.realm_weights,
                    wizard_trait_weights: o.wizard_trait_weights,
                })
                .collect(),
        }
    }
}

/// Drops the abilities the core registry lacks (for example `core:ability/create-outpost`,
/// until it exists) from the per-unit lists, and their values with them.
fn known_abilities(abilities: Value, values: Value) -> (Value, Value) {
    let registry = core_registry();
    let known = |id: &str| registry.get(id).is_ok();
    let mut abilities = abilities;
    if let Some(map) = abilities.as_object_mut() {
        for list in map.values_mut() {
            if let Some(list) = list.as_array_mut() {
                list.retain(|a| a.as_str().is_some_and(known));
            }
        }
        map.retain(|_, list| list.as_array().is_some_and(|l| !l.is_empty()));
    }
    let mut values = values;
    if let Some(map) = values.as_object_mut() {
        for per_unit in map.values_mut() {
            if let Some(per_unit) = per_unit.as_object_mut() {
                per_unit.retain(|id, _| known(id));
            }
        }
        map.retain(|_, v| v.as_object().is_some_and(|o| !o.is_empty()));
        if map.is_empty() {
            values = Value::Null;
        }
    }
    (abilities, values)
}

/// Drops the `combat:ability` effects the core registry lacks, and records left with none.
fn known_effects(effects: Value) -> Value {
    let registry = core_registry();
    let mut effects = effects;
    if let Some(map) = effects.as_object_mut() {
        for list in map.values_mut() {
            if let Some(list) = list.as_array_mut() {
                list.retain(|e| match e.as_str().and_then(CombatEffect::parse) {
                    Some(CombatEffect::Ability(name)) => registry.get(&name).is_ok(),
                    _ => true,
                });
            }
        }
        map.retain(|_, list| list.as_array().is_some_and(|l| !l.is_empty()));
        if map.is_empty() {
            return Value::Null;
        }
    }
    effects
}

fn capital() -> CapitalSpec {
    CapitalSpec {
        population: DEFAULT_POPULATION,
        farmers: DEFAULT_FARMERS,
        fortress: true,
        buildings: Vec::new(),
        units: Vec::new(),
        units_by_race: BTreeMap::new(),
    }
}

/// Builds the game of `req`: its setup (to record in a save) and the started host.
/// The plane of each seat's capital (WLD-31, T-805) and the race gating of setup (SET-07, SET-13):
/// the human's race must be available to its books and wizard_traits (a Lunarias race needs the Lunarias
/// wizard_trait), each AI's race to the difficulty's list; a Lunarias wizard starts on plane 1 of a two-plane
/// world. Empty (every capital on plane 0) without content or a second plane.
fn capital_planes(
    content: Option<&Content>,
    two_planes: bool,
    plan: &mysteries_rules_core::setup_options::SetupPlan,
    races: &[String],
    held: &BTreeMap<u8, (BTreeMap<String, u32>, Vec<String>)>,
    legacy: (&BTreeMap<String, u32>, &[String]),
) -> Result<Vec<u8>, String> {
    let Some(content) = content else {
        return Ok(Vec::new());
    };
    let catalogue =
        mysteries_persist::setup::wizard_catalogue(content).map_err(|e| format!("{e:?}"))?;
    let mut planes = Vec::with_capacity(plan.seats.len());
    for (index, seat) in plan.seats.iter().enumerate() {
        let (books, wizard_traits) = held
            .get(&seat.seat)
            .map_or(legacy, |(b, r)| (b, r.as_slice()));
        let held: Vec<String> = if seat.human {
            wizard_traits.to_vec()
        } else {
            seat.start
                .as_ref()
                .map(|s| s.wizard_traits.clone())
                .unwrap_or_default()
        };
        if let Some(race) = races.get(index) {
            let spec = WizardSpec {
                name: String::new(),
                portrait: 0,
                difficulty: String::new(),
                race: race.clone(),
                books: if seat.human {
                    books.clone()
                } else {
                    BTreeMap::new()
                },
                wizard_traits: held.clone(),
            };
            let checked = match (&seat.ai_start, seat.human) {
                (Some(rules), false) => rules.check_race(&catalogue, &spec),
                _ => catalogue.check_race(&spec),
            };
            checked.map_err(|e| format!("race {race} refused: {e:?}"))?;
        }
        planes.push(u8::from(two_planes && is_lunarias(&held)));
    }
    Ok(if planes.iter().all(|p| *p == 0) {
        Vec::new()
    } else {
        planes
    })
}

pub fn start(req: StartRequest) -> Result<(GameSetup, SessionHost, Option<Content>), String> {
    start_with(req, None)
}

/// [`start`] for a hotseat game (T-851): `humans` are the seats played by people, in a plan whose
/// other seats are AI wizards. Every seat is a local controller of the host (one page drives
/// them all). A human seat after the first has the first's starting gold.
pub fn start_with(
    req: StartRequest,
    humans: Option<&[u8]>,
) -> Result<(GameSetup, SessionHost, Option<Content>), String> {
    let seed: u64 = req
        .seed
        .parse()
        .map_err(|_| String::from("seed must be a u64"))?;
    let land = match req.land.as_str() {
        "small" => Land::Small,
        "medium" => Land::Medium,
        "large" => Land::Large,
        other => return Err(format!("unknown land size {other}")),
    };
    let magic = match req.magic.as_str() {
        "weak" => Magic::Weak,
        "normal" => Magic::Normal,
        "powerful" => Magic::Powerful,
        other => return Err(format!("unknown magic strength {other}")),
    };
    let cat = Catalogue {
        difficulties: req.difficulties,
        banners: req.banners,
        constants: req.constants,
        ai_start: req
            .ai_start
            .into_iter()
            .map(|(id, wire)| (id, wire.into()))
            .collect(),
    };
    let spectate = req.spectate;
    let seat_starts = req.seats;
    let banner = if req.banner.is_empty() {
        cat.banners.first().cloned().unwrap_or_default()
    } else {
        req.banner
    };
    let options = SetupOptions {
        difficulty: req.difficulty,
        opponents: req.opponents,
        land,
        magic,
        width: req.width,
        height: req.height,
        banner,
    };
    // The index of the difficulty, easiest first: the game option the AI percentages read (T-097b).
    let difficulty = cat
        .difficulties
        .iter()
        .position(|(id, _)| *id == options.difficulty)
        .map_or(0, |i| i as i64);
    let palette = cat.banners.clone();
    let mut plan = plan(&cat, &options).map_err(|e| format!("{e:?}"))?;
    if let Some(humans) = humans {
        let gold = plan.seats.first().map_or(0, |s| s.gold);
        // The plan's AI seats: what a seat that stops being human takes over.
        let ai = plan.seats.iter().find(|s| !s.human).cloned();
        for seat in &mut plan.seats {
            seat.human = humans.contains(&seat.seat);
            if seat.human {
                seat.gold = gold;
                seat.ai_picks = None;
                seat.ai_start = None;
            } else if let (None, Some(ai)) = (&seat.ai_start, &ai) {
                seat.gold = ai.gold;
                seat.ai_picks = ai.ai_picks;
                seat.ai_start = ai.ai_start.clone();
            }
        }
        if !spectate && plan.seats.iter().all(|s| !s.human) {
            return Err(String::from("a hotseat game needs a human seat"));
        }
    }
    if let Some(profile) = req.ai_profile_spec {
        plan.set_ai_profile(profile.into());
    }
    // The Core content: built before wizard starts so wizard_traits and race checks can read it (T-803, T-930).
    let content = if req.content.is_empty() {
        None
    } else {
        Some(
            build_content_from_rows(
                &req.content,
                req.content_schema
                    .unwrap_or(mysteries_modhost::migrate::CURRENT_SCHEMA_VERSION),
            )
            .map_err(|e| format!("content: {e}"))?,
        )
    };
    let wizard_trait_bonuses = content
        .as_ref()
        .map(mysteries_persist::setup::wizard_trait_bonuses)
        .unwrap_or_default();
    // The human's books, wizard_traits and starting spells (SET-11, T-390, T-930): checked, then written.
    // Neither given: the human's start is unchanged. A hotseat game gives each human seat its own
    // (T-861); the legacy fields are seat 0's when it has no entry.
    let mut picked_banners: Vec<u8> = Vec::new();
    let mut starts = seat_starts;
    if !starts.iter().any(|e| e.seat == 0)
        && plan.seats.first().is_some_and(|s| s.human)
        && (!req.books.is_empty() || !req.picks.is_empty() || !req.wizard_traits.is_empty())
    {
        starts.push(SeatStartWire {
            seat: 0,
            banner: plan
                .seats
                .first()
                .map(|s| s.banner.clone())
                .unwrap_or_default(),
            picks: req.picks.clone(),
            books: req.books.clone(),
            wizard_traits: req.wizard_traits.clone(),
        });
    }
    let mut held = BTreeMap::new();
    if !starts.is_empty() {
        let spells = spell_catalogue(req.spells, req.spell_ranks)?;
        let per_book = cat
            .constants
            .get("skillPerBook")
            .copied()
            .ok_or_else(|| String::from("content has no skillPerBook"))?;
        for (i, e) in starts.iter().enumerate() {
            if starts[..i].iter().any(|o| o.seat == e.seat) {
                return Err(format!("seat {} has two wizard starts", e.seat));
            }
            if !plan.seats.iter().any(|s| s.seat == e.seat && s.human) {
                return Err(format!("seat {} is not a human seat", e.seat));
            }
            spells
                .check_starting(&e.books, &e.picks)
                .map_err(|x| format!("starting spells refused: {x:?}"))?;
            let alchemy_grade = cat
                .constants
                .get("alchemyWizardTraitWeaponGrade")
                .copied()
                .unwrap_or(1);
            let ws = WizardStart::from_books_and_wizard_traits(
                &e.books,
                per_book,
                e.picks.clone(),
                e.wizard_traits.clone(),
                &wizard_trait_bonuses,
                alchemy_grade,
            );
            plan.set_start(e.seat, ws);
            held.insert(e.seat, (e.books.clone(), e.wizard_traits.clone()));
        }
        // Banners stay unique: the picked ones are fixed; every other seat takes the next free
        // palette colour in seat order.
        let mut taken: Vec<String> = Vec::new();
        picked_banners.extend(
            starts
                .iter()
                .filter(|e| !e.banner.is_empty())
                .map(|e| e.seat),
        );
        for e in starts.iter().filter(|e| !e.banner.is_empty()) {
            if !palette.contains(&e.banner) || taken.contains(&e.banner) {
                return Err(format!("banner {} is unknown or taken", e.banner));
            }
            taken.push(e.banner.clone());
        }
        if !taken.is_empty() {
            let mut free = palette.iter().filter(|b| !taken.contains(b));
            for seat in &mut plan.seats {
                seat.banner = match starts.iter().find(|e| e.seat == seat.seat) {
                    Some(e) if !e.banner.is_empty() => e.banner.clone(),
                    _ => free.next().cloned().ok_or("not enough banners")?,
                };
                seat.banner_index = palette
                    .iter()
                    .position(|b| b == &seat.banner)
                    .map(|idx| idx as u32);
            }
        }
    }
    let min_distance = cat
        .constants
        .get("capitalSpacing")
        .and_then(|v| u16::try_from(*v).ok())
        .ok_or_else(|| String::from("content has no capitalSpacing"))?;
    let (unit_abilities, unit_ability_values) =
        known_abilities(req.unit_abilities, req.unit_ability_values);
    let capital = req.capital.unwrap_or_else(capital);
    if !capital.units_by_race.is_empty() {
        if req.races.len() != plan.seats.len() {
            return Err(format!(
                "{} races for {} seats",
                req.races.len(),
                plan.seats.len()
            ));
        }
        if let Some(race) = req
            .races
            .iter()
            .find(|r| !capital.units_by_race.contains_key(*r))
        {
            return Err(format!("no starting units for race {race}"));
        }
    }
    if req.ai_profile.is_empty() {
        return Err(String::from("no AI profile"));
    }
    let core_world = match &content {
        Some(c) => Some(
            core_world(
                c,
                u32::try_from(difficulty).unwrap_or(0),
                u32::try_from(plan.node_power_pct).unwrap_or(100),
            )
            .map_err(|e| format!("content: {e}"))?,
        ),
        None => None,
    };
    // The AI wizards (AI-10): books, wizard_traits and spells from the content's premade wizards and the
    // difficulty. A Lunarias AI takes a Lunarias race, so this runs before the capitals are planned.
    let mut races = req.races;
    if let Some(content) = &content {
        let playable: Vec<String> = capital.units_by_race.keys().cloned().collect();
        let taken: Vec<_> = held.values().cloned().collect();
        mysteries_persist::setup::plan_ai_wizards(
            content,
            &mut plan,
            seed,
            &mut races,
            &playable,
            &mysteries_persist::setup::AiWizardOptions {
                taken: &taken,
                requested: &Default::default(),
                above_normal: difficulty > 2,
            },
        )?;
        mysteries_persist::setup::banners_by_realm(&mut plan, &palette, &picked_banners, seed);
    }
    let capital_planes = capital_planes(
        content.as_ref(),
        core_world.is_some(),
        &plan,
        &races,
        &held,
        (&req.books, &req.wizard_traits),
    )?;
    let map_params = match &content {
        Some(_) => serde_json::json!({ "landPct": plan.land_pct }),
        None => serde_json::json!({ "width": req.width, "height": req.height }),
    };
    let mut setup = GameSetup {
        seed,
        width: req.width,
        height: req.height,
        debug: false,
        new_game: Some(NewGameSetup {
            seats: u8::try_from(plan.seats.len()).map_err(|_| String::from("too many seats"))?,
            ocean: req.ocean,
            terrains: req.terrains,
            min_distance,
            map_params,
            capital,
            capital_races: races,
            capital_planes,
            unit_profiles: req.unit_profiles,
            spawn_unit: String::new(),
            unit_movement: req.unit_movement,
            unit_abilities,
            unit_ability_values,
            enchant_effects: known_effects(req.enchant_effects),
            rule_constants: rule_constants(&cat),
            difficulty,
            core_world,
            random_events_off: !req.random_events,
            fog_of_war_off: !req.fog_of_war,
        }),
        online: false,
        turn: TurnMode::Sequential,
        map_demo: false,
        script_mods: Vec::new(),
    };
    // The Core world generator can fail to place every site on a map with little land
    // (`GenError::Unreachable`, most often Small). The start then takes the next seed, up to
    // `SEED_RETRIES` times; the seed that built the game is the one the setup records, so a save
    // replays it.
    let mut attempt = 0u64;
    loop {
        match start_game_with(
            &setup,
            &plan,
            &req.ai_profile,
            content.as_ref(),
            humans.is_some(),
        ) {
            Ok(host) => return Ok((setup, host, content)),
            Err(StartError::Initial(InitialError::NewGame(_))) if attempt < SEED_RETRIES => {
                attempt += 1;
                setup.seed = seed.wrapping_add(attempt);
            }
            Err(e) => return Err(format!("{e:?}")),
        }
    }
}
