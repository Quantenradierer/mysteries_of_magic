//! The game state shape (architecture §2, "Entity tables" and §4, "Random streams").
//!
//! Every row is a minimal placeholder: later tickets add the fields they need. Rows reach the
//! state only through [`crate::tx::Tx`], which records each write as a patch op.

use alloc::collections::BTreeMap;
use alloc::string::String;
use alloc::vec::Vec;
use mom_derive::Tracked;
use mom_map::{MapState, PlaneDef, TileRef};
use mom_std::ids::{
    BattleId, CityId, CondId, DecisionId, EnchId, ItemId, SeatId, SiteId, UnitId, WizardId,
};
use mom_std::rng::Rng;
use mom_std::table::Table;
use mom_std::value::Value;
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
/// renumbered (`mom-derive` generates the numbers).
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
    /// Game-scoped options by registry ID (ADR-0310). Created with every game-scoped default;
    /// read through `move_costs::terrain_change_keeps_move_cost`. Ordered by key.
    pub game_options: BTreeMap<String, OptionValue>,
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
    /// The seat this wizard was created for. Set once, at creation.
    pub seat: SeatId,
    /// Set once, at creation, from the seat's controller. No command writes it afterwards.
    pub rule_profile: RuleProfile,
    /// Game options, by registry ID. Created with every registry default; changed only by
    /// `SetOption` (architecture §3). Ordered by key, so the bytes are canonical.
    pub options: BTreeMap<String, OptionValue>,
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
}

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
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Tracked)]
pub struct Item {
    pub value: u32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum TargetRef {
    World,
    Wizard(WizardId),
    City(CityId),
    Unit(UnitId),
    Site(SiteId),
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Tracked)]
pub struct Enchantment {
    pub target: TargetRef,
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
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Tracked)]
pub struct Condition {
    pub turns_left: u32,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Tracked)]
pub struct Battle {
    pub round: u32,
}

/// An open prompt (architecture §3, "Decisions inside a command"). Rules write one when they
/// pause; `Decide` removes it when the answer resumes the rule.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, Tracked)]
pub struct Decision {
    /// The seat that answers. Set once, when the decision is opened.
    pub seat: SeatId,
    /// Names the continuation that resumes the rule (`decision::CONTINUATIONS`).
    pub kind: String,
    /// The answers `Decide` accepts; never empty, and `default` is one of them.
    pub options: Vec<String>,
    /// The answer a timeout, AI takeover or `answer_default` gives.
    pub default: String,
    /// The turn after which the host may answer with `default`. The core stores it; the host acts.
    pub deadline: u32,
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
        mom_std::hash::state_hash(&self.canonical_bytes())
    }
}
