//! The game state shape (architecture §2, "Entity tables" and §4, "Random streams").
//!
//! Every row is a minimal placeholder: later tickets add the fields they need. Rows reach the
//! state only through [`crate::tx::Tx`], which records each write as a patch op.

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::string::String;
use alloc::vec::Vec;
use mysteries_derive::Tracked;
use mysteries_map::{MapState, PlaneDef, TileRef};
use mysteries_std::ids::{
    BattleId, CityId, CondId, DecisionId, EnchId, ItemId, SeatId, SiteId, UnitId, WizardId,
};
use mysteries_std::rng::Rng;
use mysteries_std::table::Table;
use mysteries_std::value::Value;
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};

use crate::options::OptionValue;

/// Names a table inside [`GameState`] in patch ops. Never renumber: patches may be logged.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum TableKey {
    Meta,
    Rng,
    Wizards,
    Cities,
    Units,
    Items,
    Enchantments,
    Sites,
    Conditions,
    Battles,
    Decisions,
    Seats,
}

/// Names one field of a tracked row inside a `Set` op. Numbered in declaration order and never
/// renumbered (`mysteries-derive` generates the numbers).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct FieldKey(pub u16);

/// Rows with generated field setters. `#[derive(Tracked)]` implements it; applying a field's
/// bytes is how a `Set` op with a field is replayed or undone.
pub trait Tracked {
    /// Overwrite one field from its postcard bytes. Returns `false` for an unknown field.
    fn set_field_bytes(&mut self, field: FieldKey, bytes: &[u8]) -> bool;
}

/// A row type stored in one table. Keys are postcard-encoded inside patch ops.
pub trait Row: Clone + Serialize + DeserializeOwned + Tracked {
    type Key: Clone + Ord + Serialize + DeserializeOwned;
    const TABLE: TableKey;
    fn table(s: &GameState) -> &Table<Self::Key, Self>;
    fn table_mut(s: &mut GameState) -> &mut Table<Self::Key, Self>;
}

macro_rules! row {
    ($ty:ty, $key:ty, $kind:ident, $field:ident) => {
        impl Row for $ty {
            type Key = $key;
            const TABLE: TableKey = TableKey::$kind;
            fn table(s: &GameState) -> &Table<$key, Self> {
                &s.$field
            }
            fn table_mut(s: &mut GameState) -> &mut Table<$key, Self> {
                &mut s.$field
            }
        }
    };
}

/// Global values of one game: one row, keyed by `()`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Tracked)]
pub struct Meta {
    pub seed: u64,
    pub turn: u32,
    /// Runtime IDs of every kind come from this one counter and are never reused.
    pub next_id: u32,
    /// Value adjusted by the end-of-turn hook.
    pub counter: i64,
    /// Rhai source of the end-of-turn hook; part of the state, so it is hashed and saved.
    pub hook: String,
    /// Set at creation. Debug commands are refused unless it is set (`Command::Debug`).
    pub debug: bool,
    /// Game-scoped options by registry ID. Created with every game-scoped default;
    /// read through `move_costs::terrain_change_keeps_move_cost`. Ordered by key.
    pub game_options: BTreeMap<String, OptionValue>,
    /// Integer accumulators by key: the neutral player's raiders and monsters (T-064, WLD-39,
    /// WLD-41), the magic victor (T-087b) and each wizard's ultimate cut (T-087c). Ordered by key;
    /// a missing key reads as zero, so a key added later leaves older saves' hashes as they were.
    pub accumulators: BTreeMap<String, i64>,
    /// Wizard pairs in contact (T-095, DIP-01, design), each stored as (lower, higher) ID.
    /// Ordered; a pair is never removed once made.
    pub contacts: BTreeSet<(WizardId, WizardId)>,
}

/// Names one RNG stream: `(name, key)`, seeded by `stream_seed(game_seed, name, key)`.
/// Combat streams use the battle ID as key.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub struct StreamKey {
    pub name: String,
    pub key: u64,
}

/// What drives a seat (architecture §2, "Seats are not wizards"). A seat is a controller slot;
/// the wizard in it is a separate row.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "SeatController.d.ts")
)]
#[serde(tag = "k")]
pub enum SeatController {
    LocalHuman,
    RemoteHuman,
    /// An AI profile, named by its content ID.
    AiProfile {
        profile: String,
    },
    Empty,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Tracked)]
pub struct Seat {
    pub controller: SeatController,
}

/// The rules a wizard plays under, fixed when the wizard is created (architecture §2). Rules
/// read this, never the controller: AI takeover changes who sends commands, not these rules.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "RuleProfile.d.ts")
)]
pub enum RuleProfile {
    Human,
    Ai,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Tracked)]
pub struct Wizard {
    pub gold: i64,
    /// Magic power stock: the melded nodes' power added each turn, less warp drains (T-062). The
    /// power phase splits it into mana, research and skill points and empties it (T-071).
    pub power: i64,
    /// Mana reserve for casting and upkeep (ECO-09, T-071). Gold converts into it through Alchemy.
    pub mana: i64,
    /// Research points not yet spent on a spell (ECO-11, T-071). Spending comes with research.
    pub research: i64,
    /// Total casting skill improvement points (ECO-10, T-071). The skill is `magic::skill_of`.
    pub skill_points: i64,
    /// The power shares and their locks (ECO-08, T-071).
    pub split: crate::magic::MagicSplit,
    /// The seat this wizard was created for. Set once, at creation.
    pub seat: SeatId,
    /// Set once, at creation, from the seat's controller. No command writes it afterwards.
    pub rule_profile: RuleProfile,
    /// Game options, by registry ID. Created with every registry default; changed only by
    /// `SetOption` (architecture §3). Ordered by key, so the bytes are canonical.
    pub options: BTreeMap<String, OptionValue>,
    /// Fame, a whole number that never falls below zero (ECO-14, T-072). Rules change it by
    /// conquest, razing and losses; appended after `options`, so earlier field numbers stay.
    pub fame: i64,
    /// Spellbooks the wizard holds (ECO-07, T-071a, design). The fortress makes one power a turn
    /// per book. Appended after `fame`, so earlier field numbers stay as they are.
    pub books: i64,
    /// Realm books held, by realm record ID; a missing realm reads as zero. `books` is
    /// their total and is written with it. Appended after `books`.
    pub realm_books: BTreeMap<String, i64>,
    /// Spells the wizard can ever learn, starting picks included (design, T-081). Appended.
    pub learnable: BTreeSet<String>,
    /// Spells the wizard knows: starting picks, research and other sources. Appended.
    pub known: BTreeSet<String>,
    /// The spell being researched, if one is picked. Appended.
    pub researching: Option<String>,
    /// Points put into `researching` so far. Appended.
    pub research_spent: i64,
    /// Spells offered for research, at most 8, in ID order. Appended.
    pub offered: BTreeSet<String>,
    /// The personality record ID an AI wizard plays by; `None` for humans and unset AIs (T-095a,
    /// design). Appended.
    pub personality: Option<String>,
    /// The relation this wizard keeps toward each other wizard, by ID (T-095a, DIP-02, design).
    /// Only AI wizards keep them. Appended, ordered by ID.
    pub relations: BTreeMap<WizardId, Relation>,
    /// The spell this wizard is casting overland, if one is started (MAG-09, T-083). Appended.
    pub casting: Option<String>,
    /// Mana put into `casting` so far (MAG-09, T-083). A cancel keeps it and refunds nothing.
    /// Appended.
    pub cast_spent: i64,
    // A field appended here changes the state hash of every save written before it, so the golden
    // save corpus stops loading. Keep sparse per-wizard counters out of this row, as
    // `Meta::accumulators` keys that are missing while zero (the ultimate cut, T-087c).
}

/// One AI wizard's relation with another wizard (T-095a, DIP-02, DIP-13, design). `dp` is the
/// diplomacy points score, drifting toward `base`; the four temporary modifiers recover toward
/// zero. `initialised` is false until the diplomacy phase has read the base from content.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Relation {
    pub dp: i64,
    pub base: i64,
    pub initialised: bool,
    pub treaty: i64,
    pub peace: i64,
    pub exchange: i64,
    pub cold_shoulder: i64,
    /// The diplomatic status toward the other wizard (standard `core rule`): 0 no treaty, 1 Wizard
    /// Pact, 2 Alliance (T-096, DIP-14), 3 war (T-096c, DIP-16). Named by the `diplomacy::TREATY_*`
    /// constants. Appended. War shares this field, as in standard, so a war adds no bytes to the row
    /// and saves written before T-096c load with the same hash.
    pub pact: u8,
}

impl WizardWriter<'_, '_> {
    /// Set one option, recording one `Set` op on field `options` whose inverse restores the whole
    /// previous map. Returns `false`, and records nothing, if the wizard is absent.
    pub fn set_option(&mut self, key: String, value: OptionValue) -> bool {
        let Some(wizard) = self.tx.state().wizards.get(&self.key) else {
            return false;
        };
        let mut map = wizard.options.clone();
        map.insert(key, value);
        self.set_options(map)
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Tracked)]
pub struct City {
    pub x: u16,
    pub y: u16,
    /// Components that content adds to a city, such as a capital's fortress and population
    ///. Appended after `x` and `y`, so their field numbers stay as they are.
    pub c: Components,
}

impl CityWriter<'_, '_> {
    /// Set one component, recording one `Set` op on field `c` whose inverse restores the whole
    /// previous map. Returns `false`, and records nothing, if the city is absent.
    pub fn set_component(&mut self, key: ComponentKey, value: Value) -> bool {
        let Some(city) = self.tx.state().cities.get(&self.key) else {
            return false;
        };
        let mut map = city.c.clone();
        map.insert(key, value);
        self.set_c(map)
    }

    /// Remove one component, recording one `Set` op on field `c`. Returns `false`, and records
    /// nothing, if the city is absent or has no such component (T-034).
    pub fn remove_component(&mut self, key: &str) -> bool {
        let Some(city) = self.tx.state().cities.get(&self.key) else {
            return false;
        };
        if !city.c.contains_key(key) {
            return false;
        }
        let mut map = city.c.clone();
        map.remove(key);
        self.set_c(map)
    }
}

/// The city component that names a city's owner: the wizard's ID as an `Int`. Engine
/// state, written by the core's own command handler, so it is engine-namespaced.
pub const OWNER: &str = "engine:component/owner";

/// The city component that holds the item the city builds next, a build ID (T-034, design).
/// Written by the core's build command, so it is engine-namespaced.
pub const BUILD: &str = "engine:component/build";

/// The city component that lists what the city builds after `BUILD`, first item first (UX-08,
/// design): a list of build IDs, absent when nothing is queued. Written by `CitySetQueue`,
/// `CitySetBuild` and the cities phase.
pub const QUEUE: &str = "engine:component/build-queue";

/// The city component that holds the turn of the city's last sale, a whole number (CTY-15,
/// design). A city sells one building per turn. Written by the core's sell command.
pub const SOLD_TURN: &str = "engine:component/sold-turn";

/// The city component that holds the city's name, a `Text` of at most `NAME_MAX_CHARS` characters
/// (T-844, CTY-01). Absent when the ruleset has no default names and nobody named the city.
pub const NAME: &str = "engine:component/name";

/// The most characters a city name may hold (T-844).
pub const NAME_MAX_CHARS: usize = 12;

/// Key of one component in a row's component map: a namespaced content ID string, as saves
/// store them (architecture §2). A registry or interned IDs come with the content tickets.
pub type ComponentKey = String;

/// An open component map, ordered by key so its bytes are canonical (architecture §2).
pub type Components = BTreeMap<ComponentKey, Value>;

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Tracked)]
pub struct Unit {
    pub x: u16,
    pub y: u16,
    /// Components that data mods add to a unit.
    pub c: Components,
    /// The wizard that owns the unit. `None` for units made without a seat (toy and debug
    /// commands). Appended for T-031; set at creation.
    pub owner: Option<WizardId>,
    /// Half movement points left this turn. Refilled at turn start by T-031a.
    pub moves_left: u16,
}

impl UnitWriter<'_, '_> {
    /// Set one component, recording one `Set` op on field `c` whose inverse restores the whole
    /// previous map. Returns `false`, and records nothing, if the unit is absent.
    pub fn set_component(&mut self, key: ComponentKey, value: Value) -> bool {
        let Some(unit) = self.tx.state().units.get(&self.key) else {
            return false;
        };
        let mut map = unit.c.clone();
        map.insert(key, value);
        self.set_c(map)
    }

    /// Remove one component, recording one `Set` op on field `c`. Returns `false`, and records
    /// nothing, if the unit is absent or has no such component (T-031a).
    pub fn remove_component(&mut self, key: &str) -> bool {
        let Some(unit) = self.tx.state().units.get(&self.key) else {
            return false;
        };
        if !unit.c.contains_key(key) {
            return false;
        }
        let mut map = unit.c.clone();
        map.remove(key);
        self.set_c(map)
    }
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Tracked)]
#[serde(default)]
pub struct Item {
    /// The item's worth, used by the anvil, merchants and lair tables (ITM-05).
    pub value: u32,
    /// The `itemType` record this item is an instance of (ITM-01). Empty until a forge names it.
    pub record: String,
    /// The `itemPower` records the item carries, in the order they were designed.
    pub powers: Vec<String>,
    /// The hero unit whose slot holds the item, or `None` for a loose item (T-077).
    pub holder: Option<UnitId>,
    /// The mana the forge charged: `value` less the item-scope wizard_trait reductions (T-077a, ITM-03).
    /// Appended after `holder`, so earlier field numbers stay as they are.
    pub paid: u32,
    /// The wizard that owns the item: its vault when `holder` is `None` (T-078). Appended, so
    /// earlier field numbers stay as they are; no fixture holds an item row.
    pub owner: Option<WizardId>,
    /// The icon the forge picked (ITM-02); 0 for items that never saw a forge. Appended (T-855).
    pub icon: u32,
    /// The name the forge gave the item, or `None` for the type and powers name (ITM-02).
    pub name: Option<String>,
    /// The spell the item holds charges of (ITM-06), or `None`.
    pub spell: Option<String>,
    /// How many times per battle the hero casts `spell` without wizard mana (ITM-06).
    pub charges: u32,
    /// Whether this item came from a prefab list (lair, merchant, event) rather than the forge.
    #[serde(default)]
    pub pregenerated: bool,
    /// Flat stat bonuses carried by the item itself (e.g. prefab relics' base stats).
    #[serde(default)]
    pub bonuses: BTreeMap<String, i64>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum TargetRef {
    World,
    Wizard(WizardId),
    City(CityId),
    Unit(UnitId),
    Site(SiteId),
    /// A tile on a plane. Appended after `Site`, so the earlier variant tags stay as they are.
    Tile(TileRef),
}

/// A persistent spell on a target (MAG-14, T-084). `caster` pays its `upkeep` in mana each turn
/// and may cancel it (`EnchCancel`). `record` is the spell's content ID. `caster`, `record` and
/// `upkeep` are appended after `target`, so its field number stays as it is.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Tracked)]
pub struct Enchantment {
    pub target: TargetRef,
    pub caster: WizardId,
    pub record: String,
    /// Mana per turn, from the spell's data. Zero for an enchantment with no upkeep.
    pub upkeep: i64,
    /// The spell's casting cost, the `C` of the dispel chance (MAG-15, T-086). Appended after
    /// `upkeep`, so the earlier field numbers stay as they are.
    pub cost: i64,
}

/// A point of interest on a tile. A portal end is a site whose `portal_to` names the tile it
/// leads to (`Tx::create_portal`, architecture §9). `plane`, `portal_to` are appended after
/// `x` and `y`, so the existing field numbers stay as they are.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Tracked)]
pub struct Site {
    pub x: u16,
    pub y: u16,
    pub plane: u8,
    /// Where a portal end leads; `None` for a site that is not a portal end.
    pub portal_to: Option<TileRef>,
    /// Rule-owned components of the site (its content kind, power and so on, design).
    pub c: Components,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Tracked)]
pub struct Condition {
    pub turns_left: u32,
}

/// A battle (architecture §10; T-035). Battles live in `GameState::battles`, so several can run
/// at once. Its combat RNG stream is `(battle::COMBAT_STREAM, battle ID)`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Tracked)]
pub struct Battle {
    /// The tile the defending stack stands on.
    pub site: TileRef,
    pub kind: BattleKind,
    /// The combat turn. It starts at 1.
    pub turn: u16,
    /// The index into `sides` of the side that acts next. The defender acts first.
    pub active: u8,
    /// `[defender, attacker]`.
    pub sides: [BattleSide; 2],
    /// The battlefield the fight is held on, built from the contested tile's terrain (CMB-20).
    pub field: mysteries_combat::Field,
    /// Each unit on the field with its battle position and points. Its
    /// overland position is not changed by the fight.
    pub combatants: BTreeMap<UnitId, mysteries_combat::Combatant>,
}

/// One side of a battle: the wizard and the stack units that fight for it, in ID order. A side
/// with no wizard is the guardians of an encounter site; it has no seat and passes its turn at
/// once until a neutral player exists (T-064, design).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct BattleSide {
    pub wizard: Option<WizardId>,
    pub units: Vec<UnitId>,
    /// The combat turn in which this side's wizard last cast a spell (CMB-15, T-091); 0 for none.
    /// Turns start at 1, so the wizard may cast again once the battle's turn moves past it. Appended
    /// with a serde default, so older saves read 0.
    #[serde(default)]
    pub cast_turn: u16,
}

/// Where a battle is fought (architecture §10, "Resolution paths"). A `City` battle holds a stack
/// that walks onto a city with defenders in it (T-072, CMB-01); walls come with T-088. Nodes and
/// lairs arrive later.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum BattleKind {
    Field,
    City,
}

/// An open prompt (architecture §3, "Decisions inside a command"). Rules write one when they
/// pause; `Decide` removes it when the answer resumes the rule.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Tracked)]
pub struct Decision {
    /// The seat that answers. Set once, when the decision is opened.
    pub seat: SeatId,
    /// Names the continuation that resumes the rule (`decision::CONTINUATIONS`).
    pub kind: String,
    /// The answers `Decide` accepts, and `default` is one of them. Empty for a free answer that
    /// the continuation checks (`targeting`, T-083a).
    pub options: Vec<String>,
    /// The answer a timeout, AI takeover or `answer_default` gives.
    pub default: String,
    /// The turn after which the host may answer with `default`. The core stores it; the host acts.
    pub deadline: u32,
    /// What the continuation needs to resume the rule, and what the prompt names.
    pub c: Components,
}

impl Tracked for Rng {
    // Streams are written whole (`Tx::draw_die`); they have no field setters.
    fn set_field_bytes(&mut self, _field: FieldKey, _bytes: &[u8]) -> bool {
        false
    }
}

row!(Seat, SeatId, Seats, seats);
row!(Wizard, WizardId, Wizards, wizards);
row!(City, CityId, Cities, cities);
row!(Unit, UnitId, Units, units);
row!(Item, ItemId, Items, items);
row!(Enchantment, EnchId, Enchantments, enchantments);
row!(Site, SiteId, Sites, sites);
row!(Condition, CondId, Conditions, conditions);
row!(Battle, BattleId, Battles, battles);
row!(Decision, DecisionId, Decisions, decisions);
row!(Meta, (), Meta, meta);
row!(Rng, StreamKey, Rng, rng);

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct GameState {
    pub meta: Table<(), Meta>,
    /// Every RNG stream's state (`RngStreams`, architecture §4).
    pub rng: Table<StreamKey, Rng>,
    /// Controller slots, keyed by seat. Written only in the setup window (turn 1).
    pub seats: Table<SeatId, Seat>,
    pub wizards: Table<WizardId, Wizard>,
    pub cities: Table<CityId, City>,
    /// Ordered table: iteration is always ascending by ID.
    pub units: Table<UnitId, Unit>,
    pub items: Table<ItemId, Item>,
    pub enchantments: Table<EnchId, Enchantment>,
    pub sites: Table<SiteId, Site>,
    pub conditions: Table<CondId, Condition>,
    pub battles: Table<BattleId, Battle>,
    pub decisions: Table<DecisionId, Decision>,
    pub map: MapState,
    /// World-level state owned by mods, keyed by mod key.
    pub ext: BTreeMap<String, Value>,
    /// Rule functions by name. Wiring, not state: not serialised, not hashed.
    #[serde(skip)]
    phase_rules: alloc::sync::Arc<crate::phase::PhaseRules>,
    /// The score hook the victory event reads (WIN-05, T-260). Wiring, not state.
    #[serde(skip)]
    score_rule: crate::outcome::ScoreRule,
    /// Battle rule functions by name. Wiring, not state.
    #[serde(skip)]
    battle_rules: alloc::sync::Arc<crate::battle::BattleRules>,
    /// Ruleset values the core reads from content. Wiring, not state.
    #[serde(skip)]
    ruleset: alloc::sync::Arc<crate::ruleset::Ruleset>,
    /// City rule functions the core asks, such as the farmers minimum (T-067). Wiring, not state.
    #[serde(skip)]
    city_rules: alloc::sync::Arc<crate::cities::CityRules>,
    /// The script mod host (T-120). Wiring, not state.
    #[serde(skip)]
    mod_rules: crate::mods::ModRules,
}

impl GameState {
    pub fn new(seed: u64, width: u16, height: u16) -> Self {
        Self::with_hook(seed, width, height, crate::TOY_HOOK)
    }

    /// A game created with debug enabled: debug commands are accepted (architecture §3).
    pub fn new_debug(seed: u64, width: u16, height: u16) -> Self {
        Self::build(seed, width, height, crate::TOY_HOOK, true)
    }

    pub fn with_hook(seed: u64, width: u16, height: u16, hook: &str) -> Self {
        Self::build(seed, width, height, hook, false)
    }

    fn build(seed: u64, width: u16, height: u16, hook: &str, debug: bool) -> Self {
        let mut s = Self::default();
        s.meta.insert(
            (),
            Meta {
                seed,
                turn: 1,
                next_id: 1,
                counter: 0,
                hook: hook.into(),
                debug,
                game_options: crate::options::game_defaults(),
                accumulators: BTreeMap::new(),
                contacts: BTreeSet::new(),
            },
        );
        // The toy world is one plane that wraps east–west only (WLD-02). A size the map refuses
        // is a caller bug here; real setup reports it as an error.
        s.map = MapState::new(alloc::vec![PlaneDef {
            id: 0,
            key: "test:plane/main".into(),
            width,
            height,
            wrap_x: true,
            wrap_y: false,
            temporary: false,
        }])
        .expect("toy plane size is valid");
        s
    }

    /// The ruleset values installed by the caller.
    pub fn ruleset(&self) -> &crate::ruleset::Ruleset {
        &self.ruleset
    }

    pub fn ruleset_mut(&mut self) -> &mut crate::ruleset::Ruleset {
        alloc::sync::Arc::make_mut(&mut self.ruleset)
    }

    /// The rule functions a `SysPhase` can name.
    pub fn mod_rules(&self) -> &crate::mods::ModRules {
        &self.mod_rules
    }

    pub fn mod_rules_mut(&mut self) -> &mut crate::mods::ModRules {
        &mut self.mod_rules
    }

    pub fn phase_rules(&self) -> &crate::phase::PhaseRules {
        &self.phase_rules
    }

    pub fn phase_rules_mut(&mut self) -> &mut crate::phase::PhaseRules {
        alloc::sync::Arc::make_mut(&mut self.phase_rules)
    }

    /// The score hook (WIN-05, T-260). Wiring, not state.
    pub fn score_rule(&self) -> &crate::outcome::ScoreRule {
        &self.score_rule
    }

    pub fn score_rule_mut(&mut self) -> &mut crate::outcome::ScoreRule {
        &mut self.score_rule
    }

    /// The battle rule functions a battle act names.
    pub fn battle_rules(&self) -> &crate::battle::BattleRules {
        &self.battle_rules
    }

    pub fn battle_rules_mut(&mut self) -> &mut crate::battle::BattleRules {
        alloc::sync::Arc::make_mut(&mut self.battle_rules)
    }

    /// The city rule functions the core asks (T-067).
    pub fn city_rules(&self) -> &crate::cities::CityRules {
        &self.city_rules
    }

    pub fn city_rules_mut(&mut self) -> &mut crate::cities::CityRules {
        alloc::sync::Arc::make_mut(&mut self.city_rules)
    }

    pub fn meta(&self) -> &Meta {
        self.meta
            .get(&())
            .expect("GameState::with_hook inserts meta")
    }

    /// Canonical bytes: postcard, ordered maps, fixed-width integers only.
    pub fn canonical_bytes(&self) -> Vec<u8> {
        postcard::to_allocvec(self).expect("state serialises")
    }

    pub fn hash(&self) -> u64 {
        struct HashFlavor {
            buf: [u8; 4096],
            len: usize,
            hasher: mysteries_std::hash::Xxh3Hasher,
        }
        impl postcard::ser_flavors::Flavor for HashFlavor {
            type Output = u64;
            fn try_push(&mut self, data: u8) -> postcard::Result<()> {
                if self.len == self.buf.len() {
                    self.hasher.update(&self.buf);
                    self.len = 0;
                }
                self.buf[self.len] = data;
                self.len += 1;
                Ok(())
            }
            fn try_extend(&mut self, data: &[u8]) -> postcard::Result<()> {
                if self.len + data.len() <= self.buf.len() {
                    self.buf[self.len..self.len + data.len()].copy_from_slice(data);
                    self.len += data.len();
                } else {
                    if self.len > 0 {
                        self.hasher.update(&self.buf[..self.len]);
                        self.len = 0;
                    }
                    self.hasher.update(data);
                }
                Ok(())
            }
            fn finalize(mut self) -> postcard::Result<Self::Output> {
                if self.len > 0 {
                    self.hasher.update(&self.buf[..self.len]);
                }
                Ok(self.hasher.finish())
            }
        }
        postcard::serialize_with_flavor(
            self,
            HashFlavor {
                buf: [0u8; 4096],
                len: 0,
                hasher: mysteries_std::hash::Xxh3Hasher::new(),
            },
        )
        .expect("state serialises")
    }
}
