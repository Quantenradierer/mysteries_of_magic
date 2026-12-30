//! Save files (architecture §12): a save is the setup, the ruleset lock, the controllers and the
//! command log. The same bytes are a save, a replay and a bug report.
//!
//! Layout: `u32` little-endian header length, the MessagePack header (`SaveHeader`, readable on
//! its own), then the DEFLATE-compressed MessagePack body (`SaveBody`). Loading rebuilds the
//! initial state from the setup and replays the log, which checks every stored hash.
//!
//! A compact save (`save_compact`) keeps one snapshot of the game state at a seq and the log after
//! it. Loading decodes the snapshot, checks its hash against the checkpoint kept for its seq, and
//! replays the tail. Checkpoints of the trimmed entries are kept in the body. The
//! snapshot is MessagePack because `SeatController`'s internal tag cannot be read back by postcard.
//!
//! This crate is `std` (rmp-serde needs it) and holds no clock: `saved_at` comes from the host.

use std::collections::BTreeMap;

use mysteries_core::ruleset::{UnitMovement, UnitProfile};
use mysteries_core::GameState;
use mysteries_modhost::{Content, RulesetLock};
use mysteries_rules::Rules;
use mysteries_rules_core::combat_spell::CombatEffect;
use mysteries_rules_core::mapgen::{GenError, SliceGenerator};
use mysteries_rules_core::phase::TURN_START;
use mysteries_rules_core::setup::{new_game, CapitalSpec, NewGame, SetupError, UNIT_TYPE};
use mysteries_session::pipeline::{PhaseDef, TurnPipeline};
use mysteries_session::{
    ControllerKind, LogEntry, ReplayError, SequentialScheduler, SessionHost, SimultaneousScheduler,
    TurnScheduler,
};
use mysteries_std::ids::SeatId;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::migrate::{format_of, upgrade, Migration, Raw, MIGRATIONS};
use crate::mod_data::{
    unresolved_missing_mods, upgrade_mod_data, InstalledMod, MissingMod, ModData, ModRemoval,
};

pub mod demo;
pub mod migrate;
pub mod mod_data;
pub mod setup;

/// The container magic (`.myst` files).
pub const MAGIC: [u8; 4] = *b"MYST";
/// The container format version. Bump it with a migration (T-055).
pub const FORMAT: u16 = 3;
/// DEFLATE level for bodies. Part of the format: changing it changes the bytes.
const LEVEL: u8 = 6;

/// What the game was built from. Replaying the log on this state must give the saved game.
///
/// With `new_game` set, the map and the capitals are built by `mysteries_rules_core::setup::new_game`
/// from `seed`, `width` and `height` and the new-game record (T-030d). Its setup commands (seats,
/// wizards, capital owners) are not part of the setup: they are the first entries of the log.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct GameSetup {
    pub seed: u64,
    pub width: u16,
    pub height: u16,
    /// Built with `GameState::new_debug` (debug commands allowed). A new game is never debug.
    pub debug: bool,
    pub new_game: Option<NewGameSetup>,
    /// Built as an online game: the turn pipeline is `online_pipeline`, the one
    /// the server runs, so a logged end of turn replays.
    /// Left out of the bytes when false, so the saves of other games do not change.
    #[serde(default, skip_serializing_if = "is_false")]
    pub online: bool,
    /// How the seats take their turns. Saved, so a simultaneous game replays
    /// under the same scheduler and timer. Left out of the bytes when sequential.
    #[serde(default, skip_serializing_if = "TurnMode::is_sequential")]
    pub turn: TurnMode,
    /// The map demo game (T-043, T-181, design): `debug` with the demo's fog slots, ruleset, city
    /// and turn pipeline (`demo`). Left out of the bytes when false, so other saves do not change.
    #[serde(default, skip_serializing_if = "is_false")]
    pub map_demo: bool,
    /// The script mods the game runs (T-831c): their `mod.json` text and files, in load order. The
    /// `ScriptHost` is wiring, not state, so it is not saved itself; its records are, so a load and
    /// a server restart reinstall it and the game replays with the same hooks. Left out of the
    /// bytes when empty, so a game without script mods keeps its hash and its save bytes.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub script_mods: Vec<setup::ScriptModRecord>,
}

impl Default for GameSetup {
    /// The fields a setup always names, with the optional ones at their defaults: sequential turns,
    /// an offline game that is not the map demo, and no script mods.
    fn default() -> Self {
        Self {
            seed: 0,
            width: 0,
            height: 0,
            debug: false,
            new_game: None,
            online: false,
            turn: TurnMode::default(),
            map_demo: false,
            script_mods: Vec::new(),
        }
    }
}

/// How a game's seats take their turns (architecture §7, LP-10). `Simultaneous` runs the
/// `mp.simultaneous` scheduler; its timer is the server's, and its length is kept here so a save
/// records the whole mode. The server's `CreateGame` takes the same type.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TurnMode {
    #[default]
    Sequential,
    Simultaneous {
        /// The turn timer, in seconds, from the start of each turn.
        timer_secs: u32,
    },
}

impl TurnMode {
    pub fn is_sequential(&self) -> bool {
        matches!(self, Self::Sequential)
    }

    /// Whether the end-of-turn phases that process wizards one by one rotate their order each turn
    /// (architecture §7 rule 4). Only simultaneous turns rotate; sequential turns keep wizard order.
    pub fn is_simultaneous(&self) -> bool {
        !self.is_sequential()
    }
}

fn is_false(value: &bool) -> bool {
    !*value
}

/// The turn pipeline of an online game: one phase, the core turn start. The base
/// ruleset's other phases wait for the content pipeline (T-062).
pub fn online_pipeline() -> TurnPipeline {
    let turn_start = PhaseDef {
        id: "turnStart".into(),
        rule: TURN_START.into(),
        window: false,
        before: None,
        after: None,
    };
    TurnPipeline::build(&[turn_start], &[]).expect("the base pipeline builds")
}

/// `online_pipeline` — the production turn pipeline of an online game — with the autosave checkpoint
/// (SYS-04, T-054) inserted before the turn start, as the architecture's phase 23 sits before phase
/// 24. This is the pipeline of saved online games (design, resolved by T-832a): the Continue save
/// is taken mid turn change, so after loading it the human's units keep the moves they had left.
pub fn autosave_online_pipeline() -> TurnPipeline {
    autosave_pipeline(true)
}

/// `autosave_online_pipeline`, but for a Core game given its content load (T-832a, design):
/// the autosave checkpoint is inserted into the content's production turn pipeline before the turn
/// start, so the Continue save is taken mid turn change
/// exactly as the production online pipeline runs it. The production pipeline's window neutral rules
/// are carried over, and the checkpoint is never duplicated if the content already names one.
pub fn autosave_online_pipeline_with(content: &Content) -> Result<TurnPipeline, setup::SetupError> {
    let production = setup::turn_pipeline(content)?;
    let checkpoint = mysteries_session::pipeline::AUTOSAVE;
    // The production phases without an existing checkpoint become the base; the checkpoint is
    // inserted before the turn start as a mod phase, so the production order is preserved.
    let base: Vec<PhaseDef> = production
        .phases()
        .iter()
        .filter(|p| p.id != checkpoint)
        .cloned()
        .collect();
    let has_turn_start = base.iter().any(|p| p.id == "turnStart");
    let anchor = if has_turn_start {
        Some("turnStart".to_string())
    } else {
        // No turn start in the production pipeline: anchor the checkpoint before the first phase,
        // so the Continue save is still taken at the start of the turn change.
        base.first().map(|p| p.id.clone())
    };
    let autosave = PhaseDef {
        id: checkpoint.into(),
        rule: String::new(),
        window: false,
        before: anchor,
        after: None,
    };
    let mut pipeline = TurnPipeline::build(&base, &[autosave])
        .map_err(|e| setup::SetupError::Table(format!("autosave pipeline: {e:?}")))?;
    // Carry the production pipeline's window neutral rules across the rebuild.
    for phase in production.phases() {
        if let Some(rule) = production.neutral_rule(&phase.id) {
            pipeline = pipeline.with_neutral(&phase.id, rule).map_err(|e| {
                setup::SetupError::Table(format!("autosave pipeline neutral: {e:?}"))
            })?;
        }
    }
    Ok(pipeline)
}

/// The autosave pipeline with the checkpoint placed by option `core.autosave-keeps-moves`
/// (SYS-04, host policy). `keeps_moves` is the core behaviour: the Continue save is taken before
/// the turn start, mid turn change, so after loading it the human's units keep the moves they had
/// left. Without it the save is taken after the turn start, with the new turn's moves restored.
pub fn autosave_pipeline(keeps_moves: bool) -> TurnPipeline {
    let autosave = PhaseDef {
        id: mysteries_session::pipeline::AUTOSAVE.into(),
        rule: String::new(),
        window: false,
        before: None,
        after: None,
    };
    let turn_start = PhaseDef {
        id: "turnStart".into(),
        rule: TURN_START.into(),
        window: false,
        before: None,
        after: None,
    };
    let phases = if keeps_moves {
        [autosave, turn_start]
    } else {
        [turn_start, autosave]
    };
    TurnPipeline::build(&phases, &[]).expect("the autosave pipeline builds")
}

/// The turn pipeline a game with this setup runs and replays with: `online_pipeline` for an online
/// game, none otherwise (the browser Worker's games).
pub fn pipeline(setup: &GameSetup) -> TurnPipeline {
    pipeline_with(setup, None).unwrap_or_default()
}

/// Whether a setup is a Core game: its world is the two-plane Core one (T-804). With the
/// content load it assembles the standard, phase rules and pipeline (T-803).
pub fn is_core(setup: &GameSetup) -> bool {
    setup
        .new_game
        .as_ref()
        .is_some_and(|new| new.core_world.is_some())
}

/// `pipeline`, but a Core setup given its content load runs the content's `turnPipeline`
/// records (T-802, T-803). Without content a Core setup keeps the empty pipeline of the
/// browser's games before T-803 (and of the world tests).
pub fn pipeline_with(
    setup: &GameSetup,
    content: Option<&Content>,
) -> Result<TurnPipeline, setup::SetupError> {
    if let (true, Some(content)) = (is_core(setup), content) {
        return setup::turn_pipeline(content);
    }
    Ok(if setup.map_demo {
        demo::pipeline()
    } else if setup.online {
        online_pipeline()
    } else {
        TurnPipeline::default()
    })
}

/// The scheduler a game with this setup runs and replays with: its turn mode's (`mp.simultaneous`
/// or `core.sequential`). The turn timer is the server's, not the scheduler's.
pub fn scheduler(setup: &GameSetup) -> Box<dyn TurnScheduler> {
    match setup.turn {
        TurnMode::Sequential => Box::new(SequentialScheduler::default()),
        TurnMode::Simultaneous { .. } => Box::new(SimultaneousScheduler::default()),
    }
}

/// The parameters of a new game that are not the seed or the size: the seat count (one capital
/// per seat), the terrain codes the map generator takes, the capital spec and the map parameters.
/// The capital spec is a copy of its `startingCity` record, so a save needs no content to load.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct NewGameSetup {
    pub seats: u8,
    /// The terrain code that is not land.
    pub ocean: u8,
    /// The land terrain codes, for the generator.
    pub terrains: Vec<u8>,
    /// Fewest squares between two capitals.
    pub min_distance: u16,
    /// Parameters for the map generator, checked against its schema.
    pub map_params: Value,
    pub capital: CapitalSpec,
    /// The race ID of each capital, in seat order (T-350): the capital takes its race's units from
    /// `capital.units_by_race`. Left out of the bytes when empty, so older saves do not change.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub capital_races: Vec<String>,
    /// The plane index of each capital, in seat order (T-805, WLD-31): 1 for a wizard holding the
    /// Lunarias wizard_trait. Left out of the bytes when empty (every capital on plane 0), so older saves
    /// do not change.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub capital_planes: Vec<u8>,
    /// Combat blocks of the unit records the game fights with, by record ID: copies of the
    /// records' `combat` blocks (`setup::unit_profiles`), so a save needs no content.
    /// A JSON object, as in the records: `{"test:unit/spearman": {"melee": 1, ...}}`; a field left
    /// out takes the record default. Left out of the bytes when null, so older saves do not change.
    #[serde(default, skip_serializing_if = "Value::is_null")]
    pub unit_profiles: Value,
    /// The unit record a `Spawn` creates, until units are made from records (T-073). Empty: a
    /// spawned unit has no type and fights with the default profile.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub spawn_unit: String,
    /// Movement profile and carry capacity of the unit records that have one, by record ID
    /// (`setup::unit_movement`, T-075, design). A JSON object, as in the records:
    /// `{"test:unit/trireme": {"movement": "sailing", "transport": 2}}`; a field left out takes
    /// the record default (walking, none). Left out of the bytes when null.
    #[serde(default, skip_serializing_if = "Value::is_null")]
    pub unit_movement: Value,
    /// Ability IDs of the unit records that have any, by record ID (`setup::unit_abilities`,
    /// UNT-06, design). A JSON object: `{"test:unit/knight": ["core:ability/first-strike"]}`.
    /// Each ID must be in the core ability registry. Left out of the bytes when null.
    #[serde(default, skip_serializing_if = "Value::is_null")]
    pub unit_abilities: Value,
    /// Numbers ability IDs need from unit records, by record ID (`setup::unit_ability_values`,
    /// design). A JSON object: `{"test:unit/chaos-spawn": {"core:ability/doom-gaze": 4}}`.
    /// Left out of the bytes when null.
    #[serde(default, skip_serializing_if = "Value::is_null")]
    pub unit_ability_values: Value,
    /// The battle effects of the enchantment records, by record ID (`setup::enchant_effects`,
    /// T-720, design): lists of `combat:modifier=<stat>,<n>` and `combat:ability=<id>` strings
    /// that fill `Ruleset::enchant_modifiers` and `enchant_abilities`. A JSON object:
    /// `{"core:spell/holy-armor": ["combat:modifier=unitDefence,2"]}`. Each ability must be in
    /// the core registry. Left out of the bytes when null.
    #[serde(default, skip_serializing_if = "Value::is_null")]
    pub enchant_effects: Value,
    /// The `ruleConstants` the initial state reads its treaty (`dip.*`, DIP-14) and conquest loot
    /// (`loot.*`, DIP-10) rules from (`setup::rule_constants`, T-195, design). A JSON object of
    /// integers: `{"dip.pact.minDp": 11, "loot.fame": 5}`. A group with no key leaves its rule off
    /// (`None`); a group with some keys must have them all. Left out of the bytes when null.
    #[serde(default, skip_serializing_if = "Value::is_null")]
    pub rule_constants: Value,
    /// The game's difficulty index, 0 (Intro) to 4 (Impossible): written to the game option
    /// `core:option/difficulty` that the AI difficulty percentages, the outpost multiplier and
    /// the score read (T-097b, design). 0 is the option's default, so it is left out of the bytes
    /// and written nowhere.
    #[serde(default, skip_serializing_if = "is_zero")]
    pub difficulty: i64,
    /// The Core world generator's tables (`setup::core_world`, T-804): with them the map has
    /// Solarius and Lunarius, nodes, towers, guarded lairs, neutral cities, rivers and specials, and
    /// `ocean`, `terrains` and `min_distance` are not read. `None` keeps the single-plane
    /// `SliceGenerator` of the demo and the test fixtures. Left out of the bytes when `None`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub core_world: Option<setup::CoreWorld>,
    /// The game's Random Events switch (EVT-08, SYS-02, T-854): true writes the game option
    /// `RANDOM_EVENTS_OFF`, so no event fires. False is the default and is left out of the bytes,
    /// so every saved setup and golden hash is unchanged.
    #[serde(default, skip_serializing_if = "is_false")]
    pub random_events_off: bool,
    /// The game's Fog of War switch: true writes `FOG_OF_WAR_OFF`, revealing the whole map.
    /// False is the default and is left out of the bytes so golden hashes are unchanged.
    #[serde(default, skip_serializing_if = "is_false")]
    pub fog_of_war_off: bool,
}

fn is_zero(n: &i64) -> bool {
    *n == 0
}

/// Why a setup does not build an initial state.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum InitialError {
    /// A new game is built without debug commands: `debug` must be false with `new_game`.
    DebugNewGame,
    /// The map demo is a debug game: `debug` must be true with `map_demo`.
    DemoNotDebug,
    /// The terrain codes do not make a map generator.
    Generator(GenError),
    /// `new_game` refused to build the map and capitals.
    NewGame(SetupError),
    /// `unit_profiles` is not an object of combat blocks with values that fit a byte.
    UnitProfiles,
    /// `unit_movement` is not an object of movement blocks with a known profile and a capacity
    /// that fits a byte.
    UnitMovement,
    /// `unit_abilities` is not an object of lists of ability IDs.
    UnitAbilities,
    /// `unit_ability_values` is not an object of objects of integers that fit a `u32`.
    UnitAbilityValues,
    /// `enchant_effects` is not an object of lists of effect strings.
    EnchantEffects,
    /// A unit record names an ability the core registry lacks.
    UnknownAbility(String),
    /// `rule_constants` is not an object of integers.
    RuleConstants,
    /// `rule_constants` has some keys of a rule group but lacks this one (T-195).
    MissingConstant(&'static str),
    /// The Core runtime could not be assembled from the content (T-803).
    Core(setup::SetupError),
    /// A script mod of the setup could not be loaded (T-831c): a missing or non-text file, a script
    /// that does not compile, or a bound function no script defines. Structured, so a bad mod
    /// refuses the game instead of panicking the host.
    Script(setup::ScriptSetupError),
}

/// The `ruleConstants` key prefixes a setup copies (`setup::rule_constants`): the treaty, loot and
/// score groups the initial state reads (T-195, T-297).
pub const RULE_CONSTANT_PREFIXES: [&str; 3] = ["dip.", "loot.", "score"];

/// The `ruleConstants` key of Time Stop's mana per turn (`timeStopManaPerTurn`, T-198). It is
/// copied by name, not by prefix, so a setup carries it with the other rule constants.
pub const TIME_STOP_KEY: &str = "timeStopManaPerTurn";

/// The `ruleConstants` key of the Suppress Magic dispel strength (`suppressMagicStrength`, T-531),
/// copied by name like [`TIME_STOP_KEY`].
pub const SUPPRESS_MAGIC_KEY: &str = "suppressMagicStrength";

/// The treaty and loot rules a setup's `rule_constants` copy gives (T-195). Null is neither.
fn treaty_and_loot(
    blocks: &Value,
) -> Result<
    (
        Option<mysteries_core::ruleset::DiploRules>,
        Option<mysteries_core::ruleset::LootRules>,
    ),
    InitialError,
> {
    if blocks.is_null() {
        return Ok((None, None));
    }
    let mut values = BTreeMap::new();
    for (key, v) in blocks.as_object().ok_or(InitialError::RuleConstants)? {
        values.insert(key.clone(), v.as_i64().ok_or(InitialError::RuleConstants)?);
    }
    let has = |prefix: &str| values.keys().any(|k| k.starts_with(prefix));
    let diplomacy = if has("dip.") {
        Some(
            mysteries_rules_core::treaty_rules_from_values(&values)
                .map_err(|e| InitialError::MissingConstant(e.0))?,
        )
    } else {
        None
    };
    let loot = if has("loot.") {
        Some(
            mysteries_rules_core::loot::loot_rules_from_values(&values)
                .map_err(|e| InitialError::MissingConstant(e.0))?,
        )
    } else {
        None
    };
    Ok((diplomacy, loot))
}

/// The strategic combat constants (CMB-30) a setup's `rule_constants` copy gives; `None` without
/// `strategicHitScale`. Null gives none.
fn strategic_from_constants(
    blocks: &Value,
) -> Result<Option<mysteries_core::ruleset::StrategicRules>, InitialError> {
    if blocks.is_null() {
        return Ok(None);
    }
    let mut values = BTreeMap::new();
    for (key, v) in blocks.as_object().ok_or(InitialError::RuleConstants)? {
        values.insert(key.clone(), v.as_i64().ok_or(InitialError::RuleConstants)?);
    }
    Ok(setup::strategic_rules(&values))
}

/// Installs the score hook (WIN-05, T-297) from a setup's `rule_constants` copy: every `score*`
/// key of the Core content. None when the copy has no score key, so the game has no score
/// (a victory then carries none). A copy with some score keys but not all is refused by name.
fn install_score_rule(state: &mut GameState, blocks: &Value) -> Result<(), InitialError> {
    if blocks.is_null() {
        return Ok(());
    }
    let mut values = BTreeMap::new();
    for (key, v) in blocks.as_object().ok_or(InitialError::RuleConstants)? {
        if key.starts_with("score") {
            values.insert(key.clone(), v.as_i64().ok_or(InitialError::RuleConstants)?);
        }
    }
    if values.is_empty() {
        return Ok(());
    }
    let constants = mysteries_rules_core::score::score_constants_from_values(&values)
        .map_err(|e| InitialError::MissingConstant(e.0))?;
    mysteries_rules_core::install_score(state, constants);
    Ok(())
}

/// The Time Stop upkeep a setup's `rule_constants` copy gives (T-198). None when the copy lacks
/// the key, so the ruleset keeps the value `install` set. Null is none.
fn time_stop_upkeep(blocks: &Value) -> Result<Option<i64>, InitialError> {
    if blocks.is_null() {
        return Ok(None);
    }
    match blocks.get(TIME_STOP_KEY) {
        None => Ok(None),
        Some(v) => v.as_i64().map(Some).ok_or(InitialError::RuleConstants),
    }
}

/// The Suppress Magic strength a setup's `rule_constants` copy gives (T-531). None when the copy
/// lacks the key, so the ruleset keeps the value `install` set. Null is none.
fn suppress_magic_strength(blocks: &Value) -> Result<Option<i64>, InitialError> {
    if blocks.is_null() {
        return Ok(None);
    }
    match blocks.get(SUPPRESS_MAGIC_KEY) {
        None => Ok(None),
        Some(v) => v.as_i64().map(Some).ok_or(InitialError::RuleConstants),
    }
}

/// The ability IDs a setup's `unit_abilities` copy names, by record ID. A name the core
/// registry lacks is refused. Null is no abilities.
fn abilities(blocks: &Value) -> Result<BTreeMap<String, Vec<String>>, InitialError> {
    if blocks.is_null() {
        return Ok(BTreeMap::new());
    }
    let registry = mysteries_rules_core::abilities::core_registry();
    let mut out = BTreeMap::new();
    for (id, list) in blocks.as_object().ok_or(InitialError::UnitAbilities)? {
        let names = list.as_array().ok_or(InitialError::UnitAbilities)?;
        let mut ids = Vec::new();
        for name in names {
            let name = name.as_str().ok_or(InitialError::UnitAbilities)?;
            registry
                .get(name)
                .map_err(|_| InitialError::UnknownAbility(name.into()))?;
            ids.push(name.into());
        }
        out.insert(id.clone(), ids);
    }
    Ok(out)
}

/// The enchantment effect strings a setup's `enchant_effects` copy names, by record ID (T-720).
/// Null is none. A `combat:ability` the core registry lacks is refused.
fn enchant_effects(blocks: &Value) -> Result<BTreeMap<String, Vec<String>>, InitialError> {
    if blocks.is_null() {
        return Ok(BTreeMap::new());
    }
    let registry = mysteries_rules_core::abilities::core_registry();
    let mut out = BTreeMap::new();
    for (id, list) in blocks.as_object().ok_or(InitialError::EnchantEffects)? {
        let mut effects = Vec::new();
        for effect in list.as_array().ok_or(InitialError::EnchantEffects)? {
            let effect = effect.as_str().ok_or(InitialError::EnchantEffects)?;
            if let Some(CombatEffect::Ability(name)) = CombatEffect::parse(effect) {
                registry
                    .get(&name)
                    .map_err(|_| InitialError::UnknownAbility(name.clone()))?;
            }
            effects.push(effect.to_string());
        }
        out.insert(id.clone(), effects);
    }
    Ok(out)
}

/// The ability values a setup's `unit_ability_values` copy names, by record ID then ability ID.
/// Null is none. An ability ID the core registry lacks is refused.
fn ability_values(blocks: &Value) -> Result<BTreeMap<String, BTreeMap<String, u32>>, InitialError> {
    if blocks.is_null() {
        return Ok(BTreeMap::new());
    }
    let registry = mysteries_rules_core::abilities::core_registry();
    let mut out = BTreeMap::new();
    for (record, values) in blocks.as_object().ok_or(InitialError::UnitAbilityValues)? {
        let mut by_ability = BTreeMap::new();
        for (name, n) in values.as_object().ok_or(InitialError::UnitAbilityValues)? {
            registry
                .get(name)
                .map_err(|_| InitialError::UnknownAbility(name.clone()))?;
            let n = n
                .as_u64()
                .and_then(|n| u32::try_from(n).ok())
                .ok_or(InitialError::UnitAbilityValues)?;
            by_ability.insert(name.clone(), n);
        }
        out.insert(record.clone(), by_ability);
    }
    Ok(out)
}

/// The combat profiles a setup's `unit_profiles` copy names, with the record defaults (figures and
/// hits 1, melee and defence 0) for a field left out. `None` when it is not an object of objects
/// whose values fit a byte. Null is no profiles.
fn profiles(blocks: &Value) -> Option<BTreeMap<String, UnitProfile>> {
    if blocks.is_null() {
        return Some(BTreeMap::new());
    }
    let mut out = BTreeMap::new();
    for (id, block) in blocks.as_object()? {
        let block = block.as_object()?;
        let field = |key: &str, default: u8| match block.get(key) {
            None => Some(default),
            Some(v) => v.as_u64().and_then(|n| u8::try_from(n).ok()),
        };
        let profile = UnitProfile {
            figures: field("figures", 1)?,
            hits: field("hits", 1)?,
            melee: field("melee", 0)?,
            defence: field("defence", 0)?,
            to_hit: field("to_hit", 0)?,
            to_defend: field("to_defend", 0)?,
            ranged: field("ranged", 0)?,
            ammo: field("ammo", 0)?,
            ranged_magic: block
                .get("ranged_magic")
                .map_or(Some(false), |v| v.as_bool())?,
            resistance: field("resistance", 0)?,
        };
        out.insert(id.clone(), profile);
    }
    Some(out)
}

/// The movement blocks a setup's `unit_movement` copy names, with the record defaults (walking,
/// no capacity) for a field left out. `None` when it is not an object of objects with a known
/// profile and a capacity that fits a byte. Null is no blocks.
fn movements(blocks: &Value) -> Option<BTreeMap<String, UnitMovement>> {
    if blocks.is_null() {
        return Some(BTreeMap::new());
    }
    let mut out = BTreeMap::new();
    for (id, block) in blocks.as_object()? {
        let block = block.as_object()?;
        let profile = match block.get("movement") {
            None => "walking",
            Some(v) => match v.as_str()? {
                p @ ("walking" | "sailing" | "swimming" | "flying") => p,
                _ => return None,
            },
        };
        let capacity = match block.get("transport") {
            None => 0,
            Some(v) => u8::try_from(v.as_u64()?).ok()?,
        };
        let moves = match block.get("moves") {
            None => None,
            Some(v) => Some(u16::try_from(v.as_u64()?).ok()?),
        };
        out.insert(
            id.clone(),
            UnitMovement {
                profile: profile.into(),
                capacity,
                moves,
            },
        );
    }
    Some(out)
}

/// The initial state a setup builds. Loading starts here. Every state gets the base ruleset's phase
/// and battle rules installed: they are wiring, not saved, and a log that
/// fights battles cannot replay without them (T-045, design).
pub fn initial_state(setup: &GameSetup) -> Result<GameState, InitialError> {
    initial_state_with(setup, None)
}

/// `initial_state`, and a Core setup given its content load is assembled as a Core game
/// (T-803): the ruleset from the content (`setup::ruleset_from_content`), the Core phase and
/// battle rules, the score hook and the enabled option options. The same call rebuilds the game for
/// a replay, so a save of it loads with the same content.
pub fn initial_state_with(
    setup: &GameSetup,
    content: Option<&Content>,
) -> Result<GameState, InitialError> {
    let Some(new) = &setup.new_game else {
        let mut state = if setup.map_demo {
            if !setup.debug {
                return Err(InitialError::DemoNotDebug);
            }
            mysteries_session::demo::map_demo_state(setup.seed, setup.width, setup.height)
        } else if setup.debug {
            GameState::new_debug(setup.seed, setup.width, setup.height)
        } else {
            GameState::new(setup.seed, setup.width, setup.height)
        };
        mysteries_rules_core::install(&mut state);
        if setup.map_demo {
            demo::install(&mut state);
        }
        state.ruleset_mut().seat_rotation = setup.turn.is_simultaneous();
        if setup.online {
            online_ruleset(&mut state);
        }
        install_scripts(&mut state, setup)?;
        return Ok(state);
    };
    if setup.debug {
        return Err(InitialError::DebugNewGame);
    }
    let game = NewGame {
        seed: setup.seed,
        width: setup.width,
        height: setup.height,
        ocean: new.ocean,
        capitals: new.seats,
        min_distance: new.min_distance,
        map_params: new.map_params.clone(),
        capital: new.capital.clone(),
        capital_races: new.capital_races.clone(),
        capital_planes: new.capital_planes.clone(),
    };
    let core = is_core(setup) && content.is_some();
    let mut cached_ruleset = match content {
        Some(c) if is_core(setup) => {
            Some(setup::ruleset_from_content(c).map_err(InitialError::Core)?)
        }
        _ => None,
    };
    let mut state = match &new.core_world {
        // The Core world: two planes, sites with guardians, neutral cities (T-804).
        Some(world) => {
            let generator = world.generator().map_err(InitialError::Generator)?;
            let planes = setup::CoreWorld::planes(setup.width, setup.height);
            let city_names = cached_ruleset
                .as_ref()
                .map(|r| r.city_names.clone())
                .unwrap_or_default();
            mysteries_rules_core::setup::new_game_named(
                &generator,
                &Rules::new(),
                &game,
                false,
                Some(planes),
                city_names,
            )
            .map(|(state, _)| state)
            .map_err(InitialError::NewGame)?
        }
        None => {
            let generator = SliceGenerator::new(new.ocean, new.terrains.clone())
                .map_err(InitialError::Generator)?;
            new_game(&generator, &Rules::new(), &game).map_err(InitialError::NewGame)?
        }
    };
    mysteries_rules_core::install(&mut state);
    // The online preset is the neutral stand-in for games without the standard. It goes
    // under the setup's own tables: laid over them it would wipe them.
    if setup.online && !core {
        online_ruleset(&mut state);
    }
    if !core {
        let ruleset = state.ruleset_mut();
        ruleset.seat_rotation = setup.turn.is_simultaneous();
        ruleset.unit_type_key = UNIT_TYPE.into();
        ruleset.unit_profiles = profiles(&new.unit_profiles).ok_or(InitialError::UnitProfiles)?;
        ruleset.spawn_type = new.spawn_unit.clone();
        ruleset.unit_movement = movements(&new.unit_movement).ok_or(InitialError::UnitMovement)?;
        ruleset.unit_abilities = abilities(&new.unit_abilities)?;
        ruleset.unit_ability_values = ability_values(&new.unit_ability_values)?;
        let effects = enchant_effects(&new.enchant_effects)?;
        ruleset.enchant_modifiers =
            mysteries_rules_core::combat_spell::enchant_modifiers(&effects);
        ruleset.enchant_abilities =
            mysteries_rules_core::combat_spell::enchant_abilities(&effects);
        (ruleset.diplomacy, ruleset.loot) = treaty_and_loot(&new.rule_constants)?;
        if let Some(strategic) = strategic_from_constants(&new.rule_constants)? {
            ruleset.strategic = Some(strategic);
        }
        if let Some(upkeep) = time_stop_upkeep(&new.rule_constants)? {
            ruleset.time_stop_upkeep = upkeep;
        }
        if let Some(strength) = suppress_magic_strength(&new.rule_constants)? {
            ruleset.suppress_magic_strength = strength;
        }
    }
    install_score_rule(&mut state, &new.rule_constants)?;
    if new.difficulty != 0 {
        mysteries_core::options::set_game_option(
            &mut state,
            mysteries_rules_core::outpost::DIFFICULTY_OPTION,
            mysteries_core::options::OptionValue::Int(new.difficulty),
        );
    }
    if new.random_events_off {
        mysteries_core::options::set_game_option(
            &mut state,
            mysteries_core::options::RANDOM_EVENTS_OFF,
            mysteries_core::options::OptionValue::Bool(true),
        );
    }
    if new.fog_of_war_off {
        mysteries_core::options::set_game_option(
            &mut state,
            mysteries_core::options::FOG_OF_WAR_OFF,
            mysteries_core::options::OptionValue::Bool(true),
        );
    }
    if let (true, Some(content)) = (core, content) {
        if let Some(ruleset) = cached_ruleset.take() {
            *state.ruleset_mut() = ruleset;
            state.ruleset_mut().seat_rotation = setup.turn.is_simultaneous();
            setup::install_core_runtime(&mut state, content).map_err(InitialError::Core)?;
        } else {
            install_core(&mut state, content, setup.turn.is_simultaneous())?;
        }
        let refills: Vec<(mysteries_std::ids::UnitId, u16)> = state
            .units
            .iter()
            .map(|(id, u)| (*id, mysteries_core::units::record_move_points(&state, &u.c)))
            .collect();
        if !refills.is_empty() {
            let _ = mysteries_core::tx::transact(&mut state, |tx| {
                for (id, mp) in &refills {
                    mysteries_core::state::UnitWriter::new(tx, *id).set_moves_left(*mp);
                }
                Ok::<
                    (
                        (),
                        Vec<(mysteries_core::EventKind, mysteries_core::Visibility)>,
                    ),
                    mysteries_core::Reject,
                >(((), Vec::new()))
            });
        }
    }
    install_scripts(&mut state, setup)?;
    Ok(state)
}

/// Installs the setup's script mods on `state` (T-831c). A setup without them installs nothing and
/// leaves `state.mod_rules` untouched, so such a game pays no Rhai overhead and keeps its hash.
fn install_scripts(state: &mut GameState, setup: &GameSetup) -> Result<(), InitialError> {
    setup::install_script_host(state, &setup.script_mods).map_err(InitialError::Script)?;
    Ok(())
}

/// The standard and runtime of a content load on a state (T-803). The content's ruleset
/// replaces the setup's copied tables; the wiring is installed after it, so the base rules'
/// record names survive. A loaded snapshot calls this too, and keeps the options its save holds.
fn install_core(
    state: &mut GameState,
    content: &Content,
    seat_rotation: bool,
) -> Result<(), InitialError> {
    let ruleset = setup::ruleset_from_content(content).map_err(InitialError::Core)?;
    *state.ruleset_mut() = ruleset;
    state.ruleset_mut().seat_rotation = seat_rotation;
    setup::install_core_runtime(state, content).map_err(InitialError::Core)
}

/// The rule values an online game plays with (T-046a, design): sight and walking, so a unit
/// reveals the tiles around it and can move. They are the neutral test-content values
/// The online ruleset (unitVision 2, unitMovePoints 2, battlefieldWidth 21, battlefieldHeight 22,
/// combatBaseChance 30, combatMinChance 10, xpPerKill 2; walking costs of plain, forest and
/// mountain at 1, 2 and 3 points, in half points) until the Core content tickets (T-124 – T-126)
/// supply the real ones.
pub fn default_online_ruleset() -> mysteries_core::ruleset::Ruleset {
    const TERRAIN_PLAIN: u8 = 0;
    const TERRAIN_FOREST: u8 = 1;
    const TERRAIN_MOUNTAIN: u8 = 2;
    let mut ruleset = mysteries_core::ruleset::Ruleset {
        max_stack: 9,
        max_heroes: 6,
        vision_radius: 2,
        move_points: 2,
        battle_width: 21,
        battle_height: 22,
        combat_base_chance: 30,
        combat_min_chance: 10,
        xp_per_kill: 2,
        xp_normal_cap: Some(120),
        ..Default::default()
    };
    let walking = mysteries_core::units::WALKING;
    ruleset.move_costs.set(walking, TERRAIN_PLAIN, 2);
    ruleset.move_costs.set(walking, TERRAIN_FOREST, 4);
    ruleset.move_costs.set(walking, TERRAIN_MOUNTAIN, 6);
    ruleset
}

/// Written here, not in the server, so a save reloads with the same ruleset.
fn online_ruleset(state: &mut GameState) {
    *state.ruleset_mut() = default_online_ruleset();
}

pub fn initial_hash(setup: &GameSetup, content: Option<&Content>) -> Result<u64, SaveError> {
    initial_state_with(setup, content)
        .map(|s| s.hash())
        .map_err(SaveError::Initial)
}

/// Read without unpacking the body (save-slot lists).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct SaveHeader {
    pub magic: [u8; 4],
    pub format: u16,
    /// The engine version that wrote the save.
    pub engine: String,
    pub lock: RulesetLock,
    pub turn: u32,
    /// Each seat's controller kind (the seat summary).
    pub seats: BTreeMap<SeatId, ControllerKind>,
    pub title: String,
    pub saved_at: String,
    /// What the players call the wizards (B-20). The simulation never reads it. Left out of the
    /// bytes when empty, so a save without names keeps its bytes.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub wizards: Vec<SavedWizard>,
}

/// A wizard's display name, face and race as the client showed them when it saved (B-20).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct SavedWizard {
    pub id: u32,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub face: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub race: Option<String>,
}

/// The compressed part: the setup, the initial state's hash, the snapshots, the checkpoints of
/// trimmed entries and the log. Each log entry carries the hash it produced.
///
/// A full save has no snapshots and no checkpoints: its log starts at the setup. A compact save
/// has one snapshot `(seq, MessagePack GameState)`; its checkpoints cover every trimmed
/// seq, and its log holds the entries after the snapshot.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct SaveBody {
    pub setup: GameSetup,
    pub initial_hash: u64,
    pub snapshots: Vec<(u64, Vec<u8>)>,
    /// `(seq, hash)` for every trimmed entry, oldest first.
    pub hashes: Vec<(u64, u64)>,
    pub log: Vec<LogEntry>,
    /// Each mod's own save data (T-121a). Left out of the bytes when empty.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub mod_data: Vec<ModData>,
    /// The script mods the game runs (T-831c): their `mod.json` text and files, in load order. The
    /// `ScriptHost` is wiring, not state, so it is not saved itself; its records are, so a load and
    /// a server restart reinstall it and the game replays with the same hooks. Left out of the
    /// bytes when empty, so a game without script mods keeps its hash and its save bytes.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub script_mods: Vec<setup::ScriptModRecord>,
}

/// The header fields the host supplies when it saves.
#[derive(Clone, Debug)]
pub struct SaveMeta {
    pub title: String,
    pub saved_at: String,
    pub lock: RulesetLock,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum SaveError {
    Truncated,
    BadMagic,
    UnsupportedFormat(u16),
    /// The header does not decode.
    Header(String),
    /// The body is not valid DEFLATE.
    Inflate,
    /// The body does not decode.
    Body(String),
    /// The setup does not build the state the save started from.
    SetupMismatch,
    /// The log does not replay to the stored hashes (or is not a legal game).
    Replay(ReplayError),
    /// The snapshot's bytes do not hash to its checkpoint.
    SnapshotMismatch(u64),
    /// The snapshot's seq has no checkpoint.
    MissingCheckpoint(u64),
    /// The snapshot bytes do not decode as a game state.
    Snapshot(String),
    /// The seq is not in the log.
    NoSuchEntry(u64),
    /// A seat has already ended its turn at this seq, so the scheduler state is not in the state.
    NotSnapshotPoint(u64),
    /// A migration step refused the save (the message says which).
    Migration(String),
    /// The setup does not build an initial state (a new game the generator or `new_game` refuses).
    Initial(InitialError),
    /// Kept for stored error values. A missing mod no longer refuses a load: it is
    /// returned as a warning by `load_with_mods`.
    MissingMod(String),
    /// A mod's save data does not migrate to the installed mod's version.
    ModData {
        id: String,
        message: String,
    },
}

fn header_for(host: &SessionHost, meta: SaveMeta) -> SaveHeader {
    SaveHeader {
        magic: MAGIC,
        format: FORMAT,
        engine: env!("CARGO_PKG_VERSION").into(),
        lock: meta.lock,
        turn: host.state().meta().turn,
        seats: host.controllers().clone(),
        title: meta.title,
        saved_at: meta.saved_at,
        wizards: Vec::new(),
    }
}

/// The same save with `wizards` in its header (B-20). The body's bytes are not touched.
pub fn with_wizards(bytes: &[u8], wizards: Vec<SavedWizard>) -> Result<Vec<u8>, SaveError> {
    let (head, body) = split(bytes)?;
    let mut header = typed_header(head)?;
    header.wizards = wizards;
    Ok(join(&header, body))
}

/// Saves a host's game in full. `setup` must be the setup the game was started from.
pub fn save(host: &SessionHost, setup: &GameSetup, meta: SaveMeta) -> Result<Vec<u8>, SaveError> {
    save_with_mods(host, setup, meta, Vec::new())
}

/// Saves the full game of a Core setup (T-803): its initial hash is that of the state built
/// from `content`, which `load_with_content` rebuilds.
pub fn save_with_content(
    host: &SessionHost,
    setup: &GameSetup,
    meta: SaveMeta,
    content: &Content,
) -> Result<Vec<u8>, SaveError> {
    save_body(host, setup, meta, Vec::new(), Some(content))
}

/// Saves a host's game in full, with each mod's save data (T-121a).
pub fn save_with_mods(
    host: &SessionHost,
    setup: &GameSetup,
    meta: SaveMeta,
    mod_data: Vec<ModData>,
) -> Result<Vec<u8>, SaveError> {
    save_body(host, setup, meta, mod_data, None)
}

pub fn save_with_hash(
    host: &SessionHost,
    setup: &GameSetup,
    meta: SaveMeta,
    mod_data: Vec<ModData>,
    initial_hash: u64,
) -> Result<Vec<u8>, SaveError> {
    save_body_with_hash(host, setup, meta, mod_data, initial_hash)
}

fn save_body(
    host: &SessionHost,
    setup: &GameSetup,
    meta: SaveMeta,
    mod_data: Vec<ModData>,
    content: Option<&Content>,
) -> Result<Vec<u8>, SaveError> {
    let hash = initial_hash(setup, content)?;
    save_body_with_hash(host, setup, meta, mod_data, hash)
}

fn save_body_with_hash(
    host: &SessionHost,
    setup: &GameSetup,
    meta: SaveMeta,
    mut mod_data: Vec<ModData>,
    initial_hash: u64,
) -> Result<Vec<u8>, SaveError> {
    mod_data.sort_by(|a, b| a.id.cmp(&b.id));
    let body = SaveBody {
        setup: setup.clone(),
        initial_hash,
        snapshots: Vec::new(),
        hashes: Vec::new(),
        log: host.log().to_vec(),
        mod_data,
        script_mods: setup.script_mods.clone(),
    };
    Ok(seal(&header_for(host, meta), &body))
}

/// Saves a compact game: a snapshot at `snapshot_seq`, the checkpoints of the entries up to it and
/// the log after it. The prefix is replayed from the setup to take the snapshot, so every trimmed
/// hash is checked here. `snapshot_seq` must be a snapshot point (see `is_snapshot_point`).
pub fn save_compact(
    host: &SessionHost,
    setup: &GameSetup,
    meta: SaveMeta,
    snapshot_seq: u64,
) -> Result<Vec<u8>, SaveError> {
    let log = host.log();
    let cut = log
        .iter()
        .position(|e| e.seq == snapshot_seq)
        .ok_or(SaveError::NoSuchEntry(snapshot_seq))?;
    let prefix = SessionHost::replay_scheduled(
        initial_state(setup).map_err(SaveError::Initial)?,
        host.controllers().clone(),
        scheduler(setup),
        pipeline(setup),
        0,
        &log[..=cut],
    )
    .map_err(SaveError::Replay)?;
    if !prefix.is_snapshot_point() {
        return Err(SaveError::NotSnapshotPoint(snapshot_seq));
    }
    save_compact_at(
        host,
        setup,
        meta,
        snapshot_seq,
        &snapshot_bytes(prefix.state()),
    )
}

/// The snapshot bytes of a state: MessagePack, as a compact save holds them.
pub fn snapshot_bytes(state: &GameState) -> Vec<u8> {
    rmp_serde::to_vec_named(state).expect("a game state serialises")
}

/// As `save_compact`, with the snapshot's bytes already in hand (`snapshot_bytes`): no prefix is
/// replayed. The caller guarantees the bytes are the state at `snapshot_seq`, which must be a
/// snapshot point. `load` checks the bytes against the checkpoint, so a wrong snapshot fails there.
pub fn save_compact_at(
    host: &SessionHost,
    setup: &GameSetup,
    meta: SaveMeta,
    snapshot_seq: u64,
    state: &[u8],
) -> Result<Vec<u8>, SaveError> {
    save_compact_over(host, setup, meta, &[], snapshot_seq, state)
}

/// As `save_compact_at`, for a Core setup given its content load (T-803, T-806).
pub fn save_compact_at_with(
    host: &SessionHost,
    setup: &GameSetup,
    meta: SaveMeta,
    snapshot_seq: u64,
    state: &[u8],
    content: Option<&Content>,
) -> Result<Vec<u8>, SaveError> {
    save_compact_over_with(host, setup, meta, &[], snapshot_seq, state, content)
}

/// As `save_compact_at`, for a host loaded from a compact save (T-809d): its log holds only the
/// entries after the save's snapshot, and `prior_hashes` is the loaded body's `hashes` (the
/// checkpoints of the entries trimmed before it). `snapshot_seq` is a snapshot point in the log, or
/// the last prior checkpoint (the loaded save's own snapshot, which keeps the whole log as the tail).
pub fn save_compact_over(
    host: &SessionHost,
    setup: &GameSetup,
    meta: SaveMeta,
    prior_hashes: &[(u64, u64)],
    snapshot_seq: u64,
    state: &[u8],
) -> Result<Vec<u8>, SaveError> {
    save_compact_over_with(host, setup, meta, prior_hashes, snapshot_seq, state, None)
}

/// As `save_compact_over`, for a Core setup given its content load (T-803, T-806).
pub fn save_compact_over_with(
    host: &SessionHost,
    setup: &GameSetup,
    meta: SaveMeta,
    prior_hashes: &[(u64, u64)],
    snapshot_seq: u64,
    state: &[u8],
    content: Option<&Content>,
) -> Result<Vec<u8>, SaveError> {
    let hash = initial_hash(setup, content)?;
    save_compact_over_with_hash(host, setup, meta, prior_hashes, snapshot_seq, state, hash)
}

/// Like [`save_compact_over_with`], using a precomputed `initial_hash` so callers that save
/// repeatedly do not re-run worldgen on every save.
pub fn save_compact_over_with_hash(
    host: &SessionHost,
    setup: &GameSetup,
    meta: SaveMeta,
    prior_hashes: &[(u64, u64)],
    snapshot_seq: u64,
    state: &[u8],
    initial_hash: u64,
) -> Result<Vec<u8>, SaveError> {
    let log = host.log();
    let (kept, tail) = match log.iter().position(|e| e.seq == snapshot_seq) {
        Some(cut) => (&log[..=cut], &log[cut + 1..]),
        None if prior_hashes.iter().any(|(s, _)| *s == snapshot_seq) => (&log[..0], log),
        None => return Err(SaveError::NoSuchEntry(snapshot_seq)),
    };
    let body = SaveBody {
        setup: setup.clone(),
        initial_hash,
        snapshots: vec![(snapshot_seq, state.to_vec())],
        script_mods: setup.script_mods.clone(),
        hashes: prior_hashes
            .iter()
            .copied()
            .chain(kept.iter().map(|e| (e.seq, e.hash)))
            .collect(),
        log: tail.to_vec(),
        mod_data: Vec::new(),
    };
    Ok(seal(&header_for(host, meta), &body))
}

/// Encodes a header and body into save bytes.
pub fn seal(header: &SaveHeader, body: &SaveBody) -> Vec<u8> {
    let packed = rmp_serde::to_vec_named(body).expect("a body serialises");
    join(
        header,
        &miniz_oxide::deflate::compress_to_vec(&packed, LEVEL),
    )
}

/// The container around a header and a body that is already compressed.
fn join(header: &SaveHeader, deflated: &[u8]) -> Vec<u8> {
    let head = rmp_serde::to_vec_named(header).expect("a header serialises");
    let head_len = u32::try_from(head.len()).expect("a header is under 4 GiB");
    let mut out = Vec::with_capacity(4 + head.len() + deflated.len());
    out.extend_from_slice(&head_len.to_le_bytes());
    out.extend_from_slice(&head);
    out.extend_from_slice(deflated);
    out
}

/// Splits save bytes into the header's bytes and the deflated body's bytes.
fn split(bytes: &[u8]) -> Result<(&[u8], &[u8]), SaveError> {
    let (len, rest) = bytes.split_first_chunk::<4>().ok_or(SaveError::Truncated)?;
    let head_len = u32::from_le_bytes(*len) as usize;
    let head = rest.get(..head_len).ok_or(SaveError::Truncated)?;
    Ok((head, &rest[head_len..]))
}

/// Decodes the header of the current format, with its magic and format checked.
fn typed_header(head: &[u8]) -> Result<SaveHeader, SaveError> {
    let header: SaveHeader =
        rmp_serde::from_slice(head).map_err(|e| SaveError::Header(e.to_string()))?;
    if header.magic != MAGIC {
        return Err(SaveError::BadMagic);
    }
    if header.format != FORMAT {
        return Err(SaveError::UnsupportedFormat(header.format));
    }
    Ok(header)
}

/// Reads only the header. The body is not touched, so a damaged body still lists.
pub fn read_header(bytes: &[u8]) -> Result<SaveHeader, SaveError> {
    read_header_with(bytes, MIGRATIONS)
}

/// As `read_header`, with the migration chain given. An older header runs the chain's header
/// steps first.
pub fn read_header_with(bytes: &[u8], chain: &[Migration]) -> Result<SaveHeader, SaveError> {
    let (head, _) = split(bytes)?;
    let mut tree: Raw =
        rmp_serde::from_slice(head).map_err(|e| SaveError::Header(e.to_string()))?;
    let format = format_of(&tree)?;
    if format == FORMAT {
        return typed_header(head);
    }
    upgrade(chain, format, &mut tree, None)?;
    let bytes = rmp_serde::to_vec_named(&tree).map_err(|e| SaveError::Header(e.to_string()))?;
    typed_header(&bytes)
}

/// Reads the header and the body.
pub fn open(bytes: &[u8]) -> Result<(SaveHeader, SaveBody), SaveError> {
    open_with(bytes, MIGRATIONS)
}

/// As `open`, with the migration chain given. An older save runs the chain on its header and its
/// body before either is decoded.
pub fn open_with(bytes: &[u8], chain: &[Migration]) -> Result<(SaveHeader, SaveBody), SaveError> {
    let (head, deflated) = split(bytes)?;
    let mut head_tree: Raw =
        rmp_serde::from_slice(head).map_err(|e| SaveError::Header(e.to_string()))?;
    let format = format_of(&head_tree)?;
    if format == FORMAT {
        let header = typed_header(head)?;
        let packed =
            miniz_oxide::inflate::decompress_to_vec(deflated).map_err(|_| SaveError::Inflate)?;
        let body: SaveBody =
            rmp_serde::from_slice(&packed).map_err(|e| SaveError::Body(e.to_string()))?;
        return Ok((header, body));
    }
    let packed =
        miniz_oxide::inflate::decompress_to_vec(deflated).map_err(|_| SaveError::Inflate)?;
    let mut body_tree: Raw =
        rmp_serde::from_slice(&packed).map_err(|e| SaveError::Body(e.to_string()))?;
    upgrade(chain, format, &mut head_tree, Some(&mut body_tree))?;
    let head = rmp_serde::to_vec_named(&head_tree).map_err(|e| SaveError::Header(e.to_string()))?;
    let packed = rmp_serde::to_vec_named(&body_tree).map_err(|e| SaveError::Body(e.to_string()))?;
    let body: SaveBody =
        rmp_serde::from_slice(&packed).map_err(|e| SaveError::Body(e.to_string()))?;
    Ok((typed_header(&head)?, body))
}

/// Loads a save. A full save rebuilds the initial state and replays the whole log. A compact save
/// decodes its latest snapshot, checks it against its checkpoint, and replays the log after it.
/// The returned host continues the game; a compact host's `log()` holds only the tail.
pub fn load(bytes: &[u8]) -> Result<SessionHost, SaveError> {
    load_with(bytes, MIGRATIONS)
}

/// As `load`, with the migration chain given: an older save is upgraded, then replayed as usual.
pub fn load_with(bytes: &[u8], chain: &[Migration]) -> Result<SessionHost, SaveError> {
    let (header, body) = open_with(bytes, chain)?;
    replay_body(header, &body, None)
}

/// As `load`, with the content load of a Core game (T-803): its ruleset, phase rules and
/// pipeline are assembled again from `content` (wiring is not saved), so the game replays and
/// plays on as it did. Other setups ignore `content`.
pub fn load_with_content(bytes: &[u8], content: &Content) -> Result<SessionHost, SaveError> {
    let (header, body) = open(bytes)?;
    replay_body(header, &body, Some(content))
}

/// Loads a save and brings its mod data up to the installed mods (T-121a). A removable mod that is
/// not installed is dropped when a removal migration is given for it; any other missing mod is
/// returned in the third part (a warning, never a refusal; design); see `mod_data`.
pub fn load_with_mods(
    bytes: &[u8],
    installed: &[InstalledMod],
    removals: &[ModRemoval],
) -> Result<(SessionHost, Vec<ModData>, Vec<MissingMod>), SaveError> {
    load_with_mods_content(bytes, installed, removals, None)
}

/// [`load_with_mods`] with the Core content when the save is a Core game (T-919).
pub fn load_with_mods_content(
    bytes: &[u8],
    installed: &[InstalledMod],
    removals: &[ModRemoval],
    content: Option<&Content>,
) -> Result<(SessionHost, Vec<ModData>, Vec<MissingMod>), SaveError> {
    let (header, body) = open(bytes)?;
    load_opened_with_mods(header, body, installed, removals, content)
}

/// Replays an already-opened save body (with optional Core content).
pub fn load_opened(
    header: SaveHeader,
    body: &SaveBody,
    content: Option<&Content>,
) -> Result<SessionHost, SaveError> {
    let allow_migrate = is_migrated_lock(&header.lock);
    replay_body_with(header, body, content, allow_migrate)
}

/// [`load_with_mods_content`] on an already-opened save header and body.
pub fn load_opened_with_mods(
    header: SaveHeader,
    mut body: SaveBody,
    installed: &[InstalledMod],
    removals: &[ModRemoval],
    content: Option<&Content>,
) -> Result<(SessionHost, Vec<ModData>, Vec<MissingMod>), SaveError> {
    let missing = unresolved_missing_mods(&header.lock, &body.mod_data, installed, removals);
    upgrade_mod_data(&mut body.mod_data, installed, removals)?;
    let mod_data = body.mod_data.clone();
    let allow_migrate = missing.is_empty() && is_migrated_lock(&header.lock);
    Ok((
        replay_body_with(header, &body, content, allow_migrate)?,
        mod_data,
        missing,
    ))
}

/// True when the save's lock differs from a plain current-engine lock (e.g. engine version
/// changed, or mods/options were locked), meaning a snapshot save may be migrating across a
/// content, worldgen, or rule update.
fn is_migrated_lock(lock: &RulesetLock) -> bool {
    lock.engine != env!("CARGO_PKG_VERSION") || !lock.mods.is_empty() || !lock.options.is_empty()
}

fn replay_body(
    header: SaveHeader,
    body: &SaveBody,
    content: Option<&Content>,
) -> Result<SessionHost, SaveError> {
    let allow_migrate = is_migrated_lock(&header.lock);
    replay_body_with(header, body, content, allow_migrate)
}

fn replay_body_with(
    header: SaveHeader,
    body: &SaveBody,
    content: Option<&Content>,
    allow_migrate: bool,
) -> Result<SessionHost, SaveError> {
    let pipeline = pipeline_with(&body.setup, content)
        .map_err(|e| SaveError::Initial(InitialError::Core(e)))?;
    let Some((seq, snapshot)) = body.snapshots.last() else {
        let initial = initial_state_with(&body.setup, content).map_err(SaveError::Initial)?;
        if initial.hash() != body.initial_hash {
            return Err(SaveError::SetupMismatch);
        }
        return SessionHost::replay_scheduled(
            initial,
            header.seats,
            scheduler(&body.setup),
            pipeline,
            0,
            &body.log,
        )
        .map_err(SaveError::Replay);
    };
    let mut state: GameState =
        rmp_serde::from_slice(snapshot).map_err(|e| SaveError::Snapshot(e.to_string()))?;
    // Rule functions are wiring, not saved: a snapshot's state gets them back before it replays.
    mysteries_rules_core::install(&mut state);
    // So do the script mods (T-831c): the save's own records reinstall the host, so the log after
    // the snapshot replays with the same hooks and the same hashes.
    install_scripts(&mut state, &body.setup).map_err(SaveError::Initial)?;
    if let (true, Some(content)) = (is_core(&body.setup), content) {
        install_core(&mut state, content, body.setup.turn.is_simultaneous())
            .map_err(SaveError::Initial)?;
    } else {
        if let Some(new) = &body.setup.new_game {
            install_score_rule(&mut state, &new.rule_constants).map_err(SaveError::Initial)?;
        }
        state.ruleset_mut().seat_rotation = body.setup.turn.is_simultaneous();
    }
    let (_, want) = body
        .hashes
        .iter()
        .find(|(s, _)| s == seq)
        .ok_or(SaveError::MissingCheckpoint(*seq))?;
    if !allow_migrate && state.hash() != *want {
        return Err(SaveError::SnapshotMismatch(*seq));
    }
    let next = seq
        .checked_add(1)
        .ok_or_else(|| SaveError::Snapshot("snapshot seq overflows".into()))?;
    if body.log.is_empty() {
        return SessionHost::replay_scheduled(
            state,
            header.seats,
            scheduler(&body.setup),
            pipeline,
            next,
            &[],
        )
        .map_err(SaveError::Replay);
    }
    if allow_migrate {
        SessionHost::replay_scheduled_migrated(
            state,
            header.seats,
            scheduler(&body.setup),
            pipeline,
            next,
            &body.log,
        )
        .map_err(SaveError::Replay)
    } else {
        SessionHost::replay_scheduled(
            state,
            header.seats,
            scheduler(&body.setup),
            pipeline,
            next,
            &body.log,
        )
        .map_err(SaveError::Replay)
    }
}

#[cfg(test)]
mod battle_rules_tests {
    use super::*;

    /// Battle rules are wiring, not saved: every state a save builds or loads gets them
    /// from `initial_state`, before the log replays (T-045).
    #[test]
    fn every_initial_state_has_the_battle_rules() {
        for setup in [
            GameSetup {
                seed: 1,
                width: 8,
                height: 8,
                debug: true,
                new_game: None,
                online: false,
                turn: TurnMode::Sequential,
                map_demo: false,
                script_mods: Vec::new(),
            },
            GameSetup {
                seed: 1,
                width: 8,
                height: 8,
                debug: false,
                new_game: None,
                online: true,
                turn: TurnMode::Sequential,
                map_demo: false,
                script_mods: Vec::new(),
            },
        ] {
            let state = initial_state(&setup).expect("the setup builds");
            assert!(state
                .battle_rules()
                .melee(mysteries_core::battle::MELEE_RULE)
                .is_some());
            assert!(state
                .battle_rules()
                .end(mysteries_core::battle::COMBAT_END)
                .is_some());
        }
    }
}
