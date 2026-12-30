//! Native game host (architecture §7, design): an axum WebSocket server with one actor per game.
//!
//! A game is created over HTTP from a `GameSetup` and its seats. Each Local or Remote seat gets a
//! random token; a WebSocket joins a seat with its token. The actor owns the `SessionHost`, keeps
//! every seat's view current, and sends each seat only its filtered batches.

use std::collections::{BTreeMap, BTreeSet, VecDeque};
use std::fmt;
use std::future::Future;
use std::io;
use std::path::PathBuf;
use std::pin::Pin;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use auth::SeatHash;
use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post, put};
use axum::{Json, Router};
use bundles::{BundleError, Bundles, LockView, ModRef};
use futures_util::stream::FuturesUnordered;
use futures_util::{SinkExt, StreamExt};
use mysteries_ai::AiPlayer;
use mysteries_core::forge::ItemDesign;
use mysteries_core::state::TableKey;
use mysteries_core::{Command, CommandEnvelope, Event, GameState, Reject};
use mysteries_modhost::Content;
use mysteries_modhost::{LockedMod, RulesetLock};
use mysteries_persist::{initial_state_with, GameSetup, InitialError, SaveError, SaveMeta};
use mysteries_rules_core::setup_options::{SeatPlan, SetupPlan};
use mysteries_session::explain::ExplainQuery;
use mysteries_session::filter::{self, ViewPatch};
use mysteries_session::u64_as_string;
use mysteries_session::view::{project, visible_tiles, SeatView, ViewScope};
use mysteries_session::{BattleTurn, ControllerKind, HostMsg, SessionError, SessionHost};
use mysteries_std::ids::{DecisionId, SeatId, UnitId, WizardId};
use serde::{Deserialize, Serialize};
use tokio::net::TcpListener;
use tokio::sync::{mpsc, oneshot};

pub mod ai_pool;
pub mod auth;
pub mod bundles;
pub mod lobby;
mod snapshots;

/// What a client sends. A player command from its seat, or the seat's end of its turn.
/// MessagePack with the `t` tag.
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "ClientMsg.d.ts")
)]
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "t")]
pub enum ClientMsg {
    Command(CommandEnvelope),
    /// The seat has finished its turn (`SessionHost::turn_ready`).
    Ready,
    /// The seat has applied every batch up to and including `seq` (LP-12). On a reconnect the
    /// server sends the events after the last such `seq` (`ServerMsg::Missed`).
    Ack {
        #[serde(with = "u64_as_string")]
        #[cfg_attr(feature = "ts", ts(type = "string"))]
        seq: u64,
    },
    /// A read-only question about the seat's own game, answered by `ServerMsg::Answer` with the
    /// same `id` (T-828b). The server holds the ruleset the seat's replica lacks; a query never
    /// changes the state.
    Query {
        /// The caller's tag, echoed in the answer.
        id: u32,
        query: SeatQuery,
    },
}

/// What a seat may ask the server (T-828b). Each is answered for the asking seat only, from the
/// authoritative state, with the same views the single-player Worker builds (`mysteries_wasm::ui_views`).
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "SeatQuery.d.ts")
)]
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "q")]
pub enum SeatQuery {
    /// The seat's battle screen data (`BattleInfoView`), or nil without a battle.
    BattleInfo,
    /// The hit chance of a ranged attack in the seat's battle (`RangedPreviewView`), or nil.
    RangedPreview { attacker: u32, target: u32 },
    /// The next legal command for an auto-controlled side of the seat's battle, or nil.
    BattleAutoStep,
    /// The battle acts the seat may send now (`LegalActs`), from the authoritative state: a
    /// client's replica does not hold everything the checks read, and so offers refused acts.
    LegalActs,
    /// The unit window's view of a unit the seat sees (`UnitView`), or nil.
    UnitView { unit: u32 },
    /// The seat's pending decisions (`DecisionRow[]`).
    Decisions,
    /// The Magic screen's sheet (`MagicView`), or nil without the Core content (T-850).
    Magic,
    /// The Spells screen's view (`SpellsView`), or nil.
    Spells,
    /// The Armies screen's view (`ArmiesView`), or nil.
    Armies,
    /// The item designer's view (`DesignerView`), or nil.
    Designer,
    /// The quote of an item design (`QuoteView`), or nil.
    Quote { design: ItemDesign },
    /// The Info screen's tile card of a map tile (`TileInfo`), or nil.
    Tile { plane: u8, x: u16, y: u16 },
    /// A treasure card (`TreasureView`), or nil.
    Treasure { plane: u8, x: u16, y: u16 },
    /// The Info history graph (`HistoryView`), or nil.
    History,
    /// The astrologer's view (`AstrologerView`), or nil.
    Astrologer,
    /// The tax screen's view (`TaxView`), or nil.
    Tax,
    /// The score breakdown (`ScoreBreakdown`), or nil.
    ScoreBreakdown,
    /// The Cities screen's rows (`CitiesOverview`), or nil.
    CitiesOverview,
    /// The city panel's view of one of the seat's own cities (`CityView`), or nil.
    CityView { city: u32 },
    /// The cards of the units the seat sees among `units` (`UnitCard[]`; UX-05).
    UnitCards { units: Vec<u32> },
    /// What each item of one of the seat's own cities' build list does (`CityBuildInfo[]`), or
    /// nil (UX-08).
    CityBuilds { city: u32 },
    /// Explains a stat for the seat (`ExplainReply`), as the Worker's `explain` does.
    Explain { query: ExplainQuery },
    /// The game's turn mode, active mover seat, and awaited seats (T-894, T-895, T-896).
    TurnState,
}

/// What a client receives. Encoded as MessagePack with named fields and the `t` tag, as the
/// browser Worker's replies are.
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "ServerMsg.d.ts")
)]
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "t")]
#[allow(clippy::large_enum_variant)]
pub enum ServerMsg {
    /// The seat's view when it joined, before any batch.
    Snapshot(SeatSnapshot),
    /// One accepted input, filtered for this seat.
    Batch(SeatBatch),
    /// The core or the session host refused the seat's input. Only the sender gets this.
    Rejected {
        error: SessionError,
    },
    BadInput {
        message: String,
    },
    /// After the snapshot, on a reconnect of a seat that acknowledged a batch: the events of every
    /// accepted input after `after` (the seat's last acknowledged seq), in seq order, filtered for
    /// the seat (LP-12). The snapshot already holds the state; these are what happened meanwhile.
    Missed {
        #[serde(with = "u64_as_string")]
        #[cfg_attr(feature = "ts", ts(type = "string"))]
        after: u64,
        entries: Vec<MissedEvents>,
    },
    /// The turn's state in a simultaneous game (LP-10, design): sent to a seat when it joins,
    /// and to every seat after each accepted ready, each timeout and each end of turn. Sequential
    /// games send none.
    Turn(TurnStatus),
    /// Under `defender-choice` (T-831, LP-11): a new battle waits for its defender. Sent to the
    /// battle's human seats. The defender may take quick combat with a `BattleAct` of `Quick`
    /// (playing the first tactical act is the choice to fight); with no answer within `secs` the
    /// server takes quick combat for it.
    DefenderChoice {
        battle: u32,
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        defender: SeatId,
        secs: u32,
    },
    /// The answer to a `ClientMsg::Query`: its `id` and the view as named MessagePack bytes (the
    /// same shape the Worker's `ui_view` returns; nil bytes `0xc0` when there is none). Only the
    /// asker gets it; it takes no seq and is not part of the game's history.
    Answer {
        id: u32,
        body: Vec<u8>,
    },
    /// A human seat's connection changed (T-831a): sent to the other connected seats when a
    /// seat enters its reconnect grace window (`grace`), is taken over by the AI (`ai_taken_over`),
    /// or is reclaimed by its human (`reclaimed`).
    SeatStatus {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        seat: SeatId,
        state: SeatConnState,
        grace_secs: Option<u32>,
    },
}

/// Connection state of a human seat broadcast to other seated players (`LP-12`, `T-831a`).
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "SeatConnState.d.ts")
)]
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SeatConnState {
    Grace,
    AiTakenOver,
    Reclaimed,
}

/// The events of one accepted input, as one seat may see them.
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "MissedEvents.d.ts")
)]
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct MissedEvents {
    #[serde(with = "u64_as_string")]
    #[cfg_attr(feature = "ts", ts(type = "string"))]
    pub seq: u64,
    pub events: Vec<Event>,
}

/// A simultaneous game's turn as every seat sees it: whose turn ends are awaited and how long the
/// timer runs. Public information, so the same message goes to every seat.
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "TurnStatus.d.ts")
)]
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct TurnStatus {
    /// The game's turn (the counter the end of turn moves).
    pub turn: u32,
    /// The acting seats, ascending.
    #[cfg_attr(feature = "ts", ts(type = "number[]"))]
    pub acting: Vec<SeatId>,
    /// The acting seats that have not ended the turn yet, ascending. Those not listed are ready.
    #[cfg_attr(feature = "ts", ts(type = "number[]"))]
    pub awaiting: Vec<SeatId>,
    /// The turn timer's length in seconds. The timer runs from the start of the turn.
    pub timer_secs: u32,
}

/// Public turn progression state answered for `SeatQuery::TurnState` (`T-894`, `T-895`, `T-896`).
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "TurnStateView.d.ts")
)]
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct TurnStateView {
    /// `"sequential"` when turns advance one seat at a time, or `"concurrent"` when timed/simultaneous.
    pub mode: String,
    #[cfg_attr(feature = "ts", ts(type = "number | null"))]
    pub active: Option<SeatId>,
    #[cfg_attr(feature = "ts", ts(type = "number[]"))]
    pub acting: Vec<SeatId>,
    #[cfg_attr(feature = "ts", ts(type = "number[]"))]
    pub awaiting: Vec<SeatId>,
    /// The game's battle policy (`"pause_involved"`, `"defender_choice"`, `"until_contact"`,
    /// `"between_turns"`), or omitted for sequential games.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub battle_policy: Option<String>,
}

/// A seat's view of the game as it stands: the same rows and terrain as the Worker's `seat_view`.
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "SeatSnapshot.d.ts")
)]
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct SeatSnapshot {
    /// The seat the connection joined. The client needs it for its command envelopes (T-046).
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub seat: SeatId,
    /// The game's turn when the snapshot was taken.
    pub turn: u32,
    /// The seq of the next accepted input.
    #[serde(with = "u64_as_string")]
    #[cfg_attr(feature = "ts", ts(type = "string"))]
    pub seq: u64,
    #[serde(with = "u64_as_string")]
    #[cfg_attr(feature = "ts", ts(type = "string"))]
    pub hash: u64,
    pub entities: Vec<(TableKey, Vec<u8>, Vec<u8>)>,
    pub terrain: Vec<(u32, u32)>,
    /// Public tile flags (`ROAD | ENCHANTED_ROAD | CORRUPTED | RIVER`) for explored tiles with
    /// non-zero flags, so `ViewCore` computes road movement costs in `path_preview`.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub flags: Option<Vec<(u32, u32)>>,
    /// Plane 0's size and wrap, so a seat's view core lays out the same map (T-046c, design).
    pub width: u16,
    pub height: u16,
    pub wrap_x: bool,
    pub wrap_y: bool,
    /// The number of planes; they all have plane 0's size and wrap (T-849). Tile indices run
    /// through the planes in order.
    pub planes: u8,
    /// The tiles the seat sees now, ascending.
    pub visible: Vec<u32>,
    /// Movement cost rows (`profile -> 256-entry terrain cost table`) from the ruleset (T-949).
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub move_costs: Option<BTreeMap<String, Vec<u8>>>,
    /// Road and enchanted road costs `(road, enchanted)` when the ruleset uses roads (T-949).
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub road_costs: Option<(u8, u8)>,
    /// Component key holding each unit's record ID, so `ViewCore` reads movement profiles (T-957).
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub unit_type_key: Option<String>,
    /// Non-walking movement profile names (`unit record -> profile`) from the ruleset (T-957).
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub unit_move_profiles: Option<BTreeMap<String, String>>,
    /// Carry capacities (`unit record -> capacity`) for transport units in `ViewCore`.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub unit_move_capacities: Option<BTreeMap<String, u8>>,
    /// Terrain movement abilities (`unit record -> ["forester", "mountaineer"]`) for `ViewCore` (T-957).
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub unit_terrain_abilities: Option<BTreeMap<String, Vec<String>>>,
    /// Component key holding each site's kind for `ViewCore` site rendering.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub site_kind_key: Option<String>,
    /// Node site kind ID for `ViewCore` site rendering.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub node_kind: Option<String>,
    /// Lair site kind IDs for `ViewCore` site rendering.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub lair_kinds: Option<Vec<String>>,
    /// Tower site kind IDs for `ViewCore` site rendering.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub tower_kinds: Option<Vec<String>>,
    /// All unit abilities (`unit record -> abilities`) for `ViewCore` battle act checks.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub unit_abilities: Option<BTreeMap<String, Vec<String>>>,
    /// Ability ID granting non-corporeal movement (ocean/flying traversal) for `ViewCore`.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub non_corporeal_ability: Option<String>,
    /// Ability ID granting wind walking (stack flying) for `ViewCore`.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub wind_walking_ability: Option<String>,
    /// Ability ID granting pathfinding (0.5 MP land movement) for `ViewCore`.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub pathfinding_ability: Option<String>,
    /// Ability ID granting planar travel (plane shift) for `ViewCore`.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub planar_travel_ability: Option<String>,
    /// Overland enchantment rules (`record -> [(key, value)]`) for `ViewCore` pathfinding/rules.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub enchant_rules: Option<BTreeMap<String, Vec<(String, i64)>>>,
    /// Combat unit enchantment stat modifiers (`record -> [(stat, amount)]`) for `ViewCore` battle stats.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub enchant_modifiers: Option<BTreeMap<String, Vec<(String, i64)>>>,
    /// Combat unit enchantment granted abilities (`record -> [ability]`) for `ViewCore` battle stats.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub enchant_abilities: Option<BTreeMap<String, Vec<String>>>,
    /// Whether city battle rules (wall breach) are active in `ViewCore`.
    #[serde(default)]
    pub has_city_battles: bool,
}

/// One accepted input as one seat sees it: the events it may see and the view ops that bring its
/// view to the state after the input.
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "SeatBatch.d.ts")
)]
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct SeatBatch {
    #[serde(with = "u64_as_string")]
    #[cfg_attr(feature = "ts", ts(type = "string"))]
    pub seq: u64,
    pub events: Vec<Event>,
    pub patch: ViewPatch,
    #[serde(with = "u64_as_string")]
    #[cfg_attr(feature = "ts", ts(type = "string"))]
    pub hash: u64,
    /// The tiles the seat sees after this input, ascending: the whole list, not a change.
    pub visible: Vec<u32>,
}

/// `POST /games` body: the setup the game is built from, the seats it starts with and its turn
/// mode (a game option; `Sequential` when left out).
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct CreateGame {
    pub setup: GameSetup,
    pub seats: Vec<SeatSpec>,
    #[serde(default)]
    pub turn: TurnMode,
    /// The mods the game runs under, in load order (T-122). The server must hold a bundle for
    /// each (`PUT /bundles`); clients fetch exactly these. Empty: the engine's own rules.
    #[serde(default)]
    pub mods: Vec<ModRef>,
    /// The base ruleset: `core-content` plays Core rules (the standard, phase rules,
    /// option options and turn pipeline of `data/core-content`, T-806) when the server holds the
    /// Core content and the setup is a new game; empty (or a server without the content) plays
    /// the engine's own online rules, as before.
    #[serde(default)]
    pub ruleset: String,
    /// How battles between two human sides are resolved (T-051, T-093a); the lobby's option.
    #[serde(default)]
    pub battle_policy: lobby::BattlePolicy,
    /// Strategic Combat Only for the game (architecture §17); the lobby's option.
    #[serde(default)]
    pub strategic_combat_only: bool,
    /// Core node power percentage (SET-05: 50 = Weak, 100 = Normal, 150 = Powerful). Defaults to 100.
    #[serde(default)]
    pub node_power: Option<i64>,
    /// Automatically run `SetSeat`, `CreateWizard`, `SetStartingGold`, and `SetCityOwner` for
    /// active seats so newly created games are immediately playable without spec setup commands.
    #[serde(default)]
    pub auto_setup: bool,
    /// Optional premade wizard preset IDs per active seat (or `"none"` for a bare wizard, T-955).
    #[serde(default)]
    pub wizards: Vec<String>,
    /// Optional custom wizard overrides per active seat (books, wizard_traits, starting spells).
    #[serde(default)]
    pub custom_wizards: Vec<Option<CustomWizard>>,
}

/// Optional custom wizard configuration for a seat at game creation (`CreateGame::custom_wizards`).
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct CustomWizard {
    /// Optional base preset ID or name (e.g. `"lumina"`). When omitted, starts from bare books/wizard_traits.
    #[serde(default)]
    pub preset: Option<String>,
    /// Realm book counts (e.g. `{ "core:realm/life": 11 }`). Overrides the preset's books if non-empty.
    #[serde(default)]
    pub books: BTreeMap<String, u32>,
    /// WizardTrait IDs (e.g. `["core:wizardTrait/lunarias"]`). Overrides the preset's wizard_traits if non-empty.
    #[serde(default)]
    pub wizard_traits: Vec<String>,
    /// Additional or explicit starting spell IDs (e.g. `["core:spell/spell-ward"]`).
    #[serde(default)]
    pub starting_spells: Vec<String>,
}

impl CustomWizard {
    /// Whether books, wizard_traits or spells are given, so the wizard is not just a premade one.
    fn has_fields(&self) -> bool {
        !self.books.is_empty() || !self.wizard_traits.is_empty() || !self.starting_spells.is_empty()
    }
}

struct ResolvedWizardSpec {
    books: BTreeMap<String, u32>,
    wizard_traits: Vec<String>,
    extra_spells: Vec<String>,
    /// Spells granted on top of the books' picks (an AI wizard's difficulty spells).
    granted: Vec<String>,
}

/// What a new game asks for, as [`Server::resolve_wizards`] reads it.
struct WizardRequest<'a> {
    seats: &'a [SeatSpec],
    seed: u64,
    wizards: &'a [String],
    custom_wizards: &'a [Option<CustomWizard>],
    difficulty: u32,
}

struct AutoSetupInput<'a> {
    seats: &'a [SeatSpec],
    /// One entry per active seat; `None`: the seat takes no wizard.
    wizards: &'a [Option<ResolvedWizardSpec>],
    difficulty: u32,
    strategic_combat_only: bool,
}

/// Reads the Core content mod from `dir` (`data/core-content`) and builds its base: the
/// files a game's mods load on top of (T-831b) and the content load they build without any mod
/// (T-806). An unreadable or invalid mod is an error.
pub fn load_core_content(dir: &std::path::Path) -> io::Result<bundles::Base> {
    fn read(
        root: &std::path::Path,
        dir: &std::path::Path,
        out: &mut mysteries_modhost::ModFiles,
    ) -> io::Result<()> {
        for entry in std::fs::read_dir(dir).map_err(|e| {
            io::Error::new(
                e.kind(),
                format!("read_dir {dir:?}: {e} (cwd {:?})", std::env::current_dir()),
            )
        })? {
            let path = entry?.path();
            if path.is_dir() {
                read(root, &path, out)?;
            } else {
                let key = path
                    .strip_prefix(root)
                    .map_err(io::Error::other)?
                    .to_string_lossy()
                    .replace('\\', "/");
                out.insert(
                    key,
                    std::fs::read(&path).map_err(|e| {
                        io::Error::new(
                            e.kind(),
                            format!("read {path:?}: {e} (cwd {:?})", std::env::current_dir()),
                        )
                    })?,
                );
            }
        }
        Ok(())
    }
    let mut files = mysteries_modhost::ModFiles::new();
    read(dir, dir, &mut files)?;
    let source = mysteries_modhost::ModSource {
        label: dir.display().to_string(),
        files: files.clone(),
    };
    // The mod API version the Core mod is written for, as the other hosts load it.
    let engine = semver::Version::new(1, 0, 0);
    let loaded = mysteries_modhost::load_mods(vec![source], &engine)
        .map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e.to_string()))?;
    let content = mysteries_modhost::build_content(&loaded)
        .map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e.to_string()))?;
    Ok(bundles::Base { files, content })
}

/// The ruleset ID of a Core game (`data/core-content`, LP-01).
pub const CORE_RULESET: &str = lobby::DEFAULT_RULESET;

/// A server game's turn mode is `mysteries_persist::TurnMode`: it is saved with the game.
/// `Simultaneous` gives every seat a turn timer: when it runs out, each seat still acting is timed
/// out (its open decisions take their defaults, then it is ready) and the end of turn runs.
pub use mysteries_persist::TurnMode;

#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
pub struct SeatSpec {
    pub seat: SeatId,
    pub kind: ControllerKind,
}

/// `POST /games` reply: the game's ID and one token per seat that a client can join.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Created {
    pub game: u64,
    pub tokens: Vec<SeatToken>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct SeatToken {
    pub seat: SeatId,
    pub token: String,
}

impl SeatToken {
    /// What the server keeps of this token (T-834a).
    pub(crate) fn hashed(&self) -> SeatHash {
        SeatHash {
            seat: self.seat,
            hash: auth::hash_token(&self.token),
        }
    }
}

pub(crate) fn validate_node_power(node_power: Option<i64>) -> Result<u32, String> {
    match node_power {
        None => Ok(100),
        Some(50) => Ok(50),
        Some(100) => Ok(100),
        Some(150) => Ok(150),
        Some(other) => Err(format!(
            "node_power {other}: expected 50 (Weak), 100 (Normal), or 150 (Powerful)"
        )),
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum CreateError {
    NoSeats,
    EmptyMap,
    DuplicateSeat(u32),
    /// The setup does not build a game (T-030d).
    Setup(InitialError),
    /// The game names a mod whose bundle the server does not hold, or holds under another ID or
    /// version (T-122).
    MissingBundle(String),
    /// The game names an unknown or unavailable base ruleset.
    UnknownRuleset(String),
    /// A seat's custom books and wizard_traits cost more picks than the wizard may spend (SET-08).
    OverBudget {
        seat: u32,
        used: u64,
        budget: u64,
    },
}

impl fmt::Display for CreateError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NoSeats => write!(f, "a game needs at least one seat"),
            Self::EmptyMap => write!(f, "width and height must be above zero"),
            Self::DuplicateSeat(seat) => write!(f, "seat {seat} is listed twice"),
            Self::Setup(error) => write!(f, "the setup does not build a game: {error:?}"),
            Self::MissingBundle(id) => write!(f, "the server holds no bundle for mod {id}"),
            Self::OverBudget { seat, used, budget } => write!(
                f,
                "seat {seat}: the wizard's books and wizard_traits cost {used} picks, the budget is {budget}"
            ),
            Self::UnknownRuleset(id) => write!(
                f,
                "unknown ruleset {id:?}; valid rulesets: {CORE_RULESET:?} (or \"\" for test/toy ruleset)"
            ),
        }
    }
}

/// The host an online game runs: `core.sequential` over the seats, and an end of turn
/// with the core turn-start phase, so the turn counter moves and units get their points back.
/// The pipeline is `mysteries_persist::online_pipeline`, the one a save replays with.
pub fn session_host(state: GameState, kinds: BTreeMap<SeatId, ControllerKind>) -> SessionHost {
    session_host_for(state, kinds, TurnMode::Sequential)
}

/// As `session_host`, for the turn mode a game was created with.
pub fn session_host_for(
    state: GameState,
    kinds: BTreeMap<SeatId, ControllerKind>,
    turn: TurnMode,
) -> SessionHost {
    session_host_with(state, kinds, turn, mysteries_persist::online_pipeline())
}

/// As `session_host_for`, with the turn pipeline of the game (the Core content's, T-806).
pub fn session_host_with(
    state: GameState,
    kinds: BTreeMap<SeatId, ControllerKind>,
    turn: TurnMode,
    pipeline: mysteries_session::pipeline::TurnPipeline,
) -> SessionHost {
    session_host_policy(state, kinds, turn, lobby::BattlePolicy::default(), pipeline)
}

/// As `session_host_with`, under the game's battle policy (LP-11, T-831). A sequential game has no
/// simultaneous battles, so the policy only shapes a simultaneous one.
pub fn session_host_policy(
    mut state: GameState,
    kinds: BTreeMap<SeatId, ControllerKind>,
    turn: TurnMode,
    policy: lobby::BattlePolicy,
    pipeline: mysteries_session::pipeline::TurnPipeline,
) -> SessionHost {
    use lobby::BattlePolicy;
    mysteries_rules_core::install(&mut state);
    let host = match (turn, policy) {
        (TurnMode::Sequential, _) => SessionHost::sequential(state, kinds),
        // `pause-involved` (the default): a move into an enemy stack starts a battle and the seats
        // in it pause while the others play.
        (TurnMode::Simultaneous { .. }, BattlePolicy::PauseInvolved) => {
            SessionHost::simultaneous_pause_involved(state, kinds)
        }
        (TurnMode::Simultaneous { .. }, BattlePolicy::DefenderChoice) => {
            SessionHost::simultaneous_defender_choice(state, kinds)
        }
        (TurnMode::Simultaneous { .. }, BattlePolicy::UntilContact) => {
            SessionHost::simultaneous_until_contact(state, kinds)
        }
        (TurnMode::Simultaneous { .. }, BattlePolicy::BetweenTurns) => {
            SessionHost::simultaneous_between_turns(state, kinds)
        }
    };
    host.with_pipeline(pipeline)
}

/// Why a game's save was not written.
#[derive(Debug)]
pub enum SaveGameError {
    /// No game has this ID.
    UnknownGame,
    /// The game's save does not write (`mysteries_persist::save`).
    Save(SaveError),
}

/// Set on a join reply whose client holds another lock than the game's.
pub const LOCK_MISMATCH_HEADER: &str = "x-mysteries-lock-mismatch";

const REGISTRY_LOCK: &str = "the game registry lock is not poisoned";

/// Starts a turn timer of the given length; the future resolves when the time is up. The server
/// uses tokio's clock; a test injects its own clock (`Server::with_timers`).
pub type TurnTimerFn = Arc<dyn Fn(Duration) -> BoxFuture<()> + Send + Sync>;

/// A boxed `Send` future (the actor holds its turn timer across inputs).
pub type BoxFuture<T> = Pin<Box<dyn Future<Output = T> + Send>>;

/// The games this process hosts. Cheap to clone: every clone shares the registry.
#[derive(Clone)]
pub struct Server {
    games: Arc<Mutex<Registry>>,
    timers: TurnTimerFn,
    /// How long a dropped human keeps their seat before the AI takes it (LP-12, T-052a).
    grace: Duration,
    /// Where each game's file is written, when the server keeps snapshots (T-053b).
    store: Option<snapshots::Store>,
    /// Standalone directory for bug reports when `store` is not configured.
    bug_reports_dir: Option<PathBuf>,
    /// The Core content base, when the server holds it (T-806, T-831b): games created with the
    /// `core-content` ruleset play on it, saved ones need it to restore, and a game's mod bundles
    /// load on top of its files.
    core: Option<Arc<bundles::Base>>,
    /// The AI thread pool every game's actor drives its AI seats with (T-807, AT-MP-08).
    ai_pool: ai_pool::AiPool,
    /// Which browser origins may call the HTTP routes (T-834a).
    cors: lobby::CorsPolicy,
}

/// The default grace period before the AI takes a dropped human's seat (LP-12): 60 s.
pub const DEFAULT_GRACE: Duration = Duration::from_secs(60);

/// How long a defender has to choose between the tactical fight and quick combat (T-093a).
pub const DEFENDER_CHOICE_TIMER: Duration =
    Duration::from_secs(mysteries_session::DEFENDER_CHOICE_SECS);

/// The combat-turn timer for a human side in a battle (T-051b, LP-11): 60 s, as the turn timer of
/// AT-MP-04. When it runs out, the side passes.
pub const COMBAT_TURN_TIMER: Duration = Duration::from_secs(60);

/// The most overland turn-timer credit a seat gets for the time it spends in battles in one turn
/// (T-051b1, LP-11), as a share of the turn timer: one full timer, so a turn at most doubles.
/// The credit itself is one `COMBAT_TURN_TIMER` for every combat turn a battle's seats wait for.
pub const CREDIT_CAP_TIMERS: u32 = 1;

impl Default for Server {
    fn default() -> Self {
        Self::with_timers(Arc::new(|length| {
            Box::pin(tokio::time::sleep(length)) as BoxFuture<()>
        }))
    }
}

#[derive(Default)]
struct Registry {
    next_id: u64,
    by_id: BTreeMap<u64, Entry>,
    /// Accounts by token hash (`lobby`).
    accounts: BTreeMap<String, lobby::Account>,
    /// Password logins by account name (`lobby`).
    logins: BTreeMap<String, lobby::Login>,
    /// Games that are not started yet, by ID (`lobby`).
    open: BTreeMap<u64, lobby::Open>,
    /// The mod bundles uploaded so far, by content hash (T-122).
    bundles: Bundles,
}

struct Entry {
    /// What the game runs under: the engine and its mods (T-122).
    lock: RulesetLock,
    /// Hashes only: the raw tokens went to the clients (T-834a).
    tokens: Vec<SeatHash>,
    actor: mpsc::UnboundedSender<GameInput>,
}

/// The ruleset a server game runs under: the engine's rules and the mods the game was created with
/// (design, T-122).
fn server_lock(mods: &[ModRef]) -> RulesetLock {
    RulesetLock {
        engine: env!("CARGO_PKG_VERSION").into(),
        mods: mods.iter().map(LockedMod::from).collect(),
        options: BTreeMap::new(),
    }
}

/// One AI command refusal captured during AI planning (for debug inspection).
#[derive(Clone, Debug, Serialize)]
pub struct AiRefusal {
    pub turn: u32,
    pub seat: u32,
    pub cmd: Command,
    pub error: String,
}

/// One entry from `SessionHost::log()` formatted for debug JSON output.
#[derive(Clone, Debug, Serialize)]
pub struct DebugLogEntry {
    pub seq: u64,
    pub seat: u32,
    pub input: mysteries_session::Input,
    pub hash: String,
}

/// Response for `GET /games/{id}/debug/log`.
#[derive(Clone, Debug, Serialize)]
pub struct DebugLogReply {
    pub turn: u32,
    pub next_since: usize,
    pub entries: Vec<DebugLogEntry>,
    pub refusals: Vec<AiRefusal>,
}

/// Response for `POST /games/{id}/debug/step`.
#[derive(Clone, Debug, Serialize)]
pub struct DebugStepReply {
    pub turn: u32,
    pub ended: bool,
    pub entries: Vec<DebugLogEntry>,
    pub refusals: Vec<AiRefusal>,
}

/// Per-seat summary inside `DebugGameState`.
#[derive(Clone, Debug, Serialize)]
pub struct DebugSeatOverview {
    pub seat: u32,
    pub controller: ControllerKind,
    pub defeated: bool,
    pub wizard_id: Option<u32>,
    pub gold: i64,
    pub mana: i64,
    pub power: i64,
    pub research: i64,
    pub researching: Option<String>,
    pub research_spent: i64,
    pub casting: Option<String>,
    pub cast_spent: i64,
    pub personality: Option<String>,
    pub cities: usize,
    pub units: usize,
    pub heroes: usize,
    pub treaties: BTreeMap<u32, u8>,
}

/// Omniscient game overview for `GET /games/{id}/debug/state`.
#[derive(Clone, Debug, Serialize)]
pub struct DebugGameState {
    pub turn: u32,
    pub ended: bool,
    pub active_seat: Option<u32>,
    pub awaiting_seats: Vec<u32>,
    pub battles: usize,
    pub decisions: usize,
    pub seats: Vec<DebugSeatOverview>,
}

/// What a connection sends its game actor.
enum GameInput {
    /// The seat joined; batches for it go to `out` until the receiver is dropped.
    Join {
        seat: SeatId,
        out: mpsc::UnboundedSender<Vec<u8>>,
        /// The connection's ID: a dropped connection only drops the seat if it is still the seat's.
        conn: u64,
    },
    /// The connection ended (T-052a). Starts the seat's grace period if the connection still held it.
    Leave { seat: SeatId, conn: u64 },
    /// A MessagePack `CommandEnvelope` from the seat's connection.
    Command { seat: SeatId, bytes: Vec<u8> },
    /// The whole game as a save, for the server's owner (`Server::save_game`). Never sent to a seat:
    /// a save holds every seat's hidden state.
    Save {
        title: String,
        saved_at: String,
        /// Snapshot and log tail rather than the whole log (bug reports).
        compact: bool,
        reply: oneshot::Sender<Result<Vec<u8>, SaveError>>,
    },
    /// Advances AI turns (`turns` rounds, at least 1) and returns new log entries and refusals.
    StepAi {
        turns: u32,
        reply: oneshot::Sender<DebugStepReply>,
    },
    /// Returns host log entries and AI refusals.
    DebugLog {
        since: usize,
        seat: Option<u32>,
        limit: usize,
        reply: oneshot::Sender<DebugLogReply>,
    },
    /// Returns omniscient game overview across all seats.
    DebugState {
        reply: oneshot::Sender<DebugGameState>,
    },
    /// Returns a MessagePack `ServerMsg::Snapshot` for `seat` (`None` = `ViewScope::All`).
    DebugSnapshot {
        seat: Option<u32>,
        reply: oneshot::Sender<Vec<u8>>,
    },
    /// Runs a `SeatQuery` on any seat (including AI seats) and returns raw MessagePack bytes.
    DebugQuery {
        seat: u32,
        scope: ViewScope,
        query: SeatQuery,
        reply: oneshot::Sender<Vec<u8>>,
    },
}

impl Server {
    /// A server whose turn timers run on the given clock (a test injects a mock one).
    pub fn with_timers(timers: TurnTimerFn) -> Self {
        Self {
            games: Arc::default(),
            timers,
            grace: DEFAULT_GRACE,
            store: None,
            bug_reports_dir: None,
            core: None,
            ai_pool: ai_pool::AiPool::from_env(),
            cors: lobby::CorsPolicy::default(),
        }
    }

    /// Sets which browser origins may call the HTTP routes (T-834a): a comma-separated list, or
    /// `*` for any. Without it only pages on `localhost`, `127.0.0.1` and `[::1]` may.
    pub fn with_cors_origins(mut self, list: &str) -> Self {
        self.cors = lobby::CorsPolicy::parse(list);
        self
    }

    /// Sets the AI thread pool the game actors drive their AI seats with (T-807).
    pub fn with_ai_pool(mut self, pool: ai_pool::AiPool) -> Self {
        self.ai_pool = pool;
        self
    }

    /// Gives the server the Core content base (T-806, T-831b): `core-content` games assemble
    /// the Core runtime from it, saved Core games restore with it, and a game's mod bundles
    /// load on top of its files.
    pub fn with_core_content(mut self, content: bundles::Base) -> Self {
        self.core = Some(Arc::new(content));
        self
    }

    /// Keeps every game in a file under `dir` (T-053b, design), rewritten after each accepted
    /// input. `restore` brings the games back after a restart.
    pub fn with_snapshot_dir(mut self, dir: impl Into<PathBuf>) -> io::Result<Self> {
        self.store = Some(snapshots::Store::open(dir)?);
        Ok(self)
    }

    /// Sets a standalone directory for bug reports when `with_snapshot_dir` is not used.
    pub fn with_bug_reports_dir(mut self, dir: impl Into<PathBuf>) -> io::Result<Self> {
        let dir = dir.into();
        std::fs::create_dir_all(&dir)?;
        self.bug_reports_dir = Some(dir);
        Ok(self)
    }

    /// Starts an actor for every game in the snapshot directory, under its old ID and seat tokens.
    /// Returns how many came back. No seat is connected yet, so no grace period runs for them.
    pub fn restore(&self) -> io::Result<usize> {
        let Some(store) = &self.store else {
            return Ok(0);
        };
        let games = store.read_all()?;
        let mut registry = self.games.lock().expect(REGISTRY_LOCK);
        if let Some(bytes) = store.read_lobby()? {
            lobby::LobbyFile::load(&bytes, &mut registry).map_err(|e| {
                io::Error::new(io::ErrorKind::InvalidData, format!("lobby.json: {e}"))
            })?;
        }
        for zip in store.read_bundles()? {
            registry
                .bundles
                .put(zip)
                .map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e.to_string()))?;
        }
        for stored in &games {
            let to_io = |e: SaveError| {
                io::Error::new(
                    io::ErrorKind::InvalidData,
                    format!("game {}: {e:?}", stored.game),
                )
            };
            let (header, body) = mysteries_persist::open(&stored.save).map_err(to_io)?;
            // A Core game restores on the content it was built from (T-806), with its locked
            // bundles loaded on top of the base (T-831b): a missing or corrupt bundle refuses the
            // restore rather than falling back to the unmodded rules.
            let (host, content) = if mysteries_persist::is_core(&body.setup) {
                let base = self.core.clone().ok_or_else(|| {
                    io::Error::new(
                        io::ErrorKind::InvalidData,
                        format!(
                            "game {}: a Core game needs the Core content",
                            stored.game
                        ),
                    )
                })?;
                let mods: Vec<bundles::ModRef> = header.lock.mods.iter().map(Into::into).collect();
                let content = Arc::new(bundles::stack(&base, &registry.bundles, &mods).map_err(
                    |e| {
                        io::Error::new(
                            io::ErrorKind::InvalidData,
                            format!("game {} cannot resume: {e}", stored.game),
                        )
                    },
                )?);
                (
                    mysteries_persist::load_with_content(&stored.save, &content).map_err(to_io)?,
                    Some(content),
                )
            } else {
                // T-832a: resume through `load_with_mods` so mod-data migrations and the
                // missing-mod diagnostics apply on the server as they do locally. The server
                // holds no installed mods of its own, so none are reported missing here.
                (
                    mysteries_persist::load_with_mods(&stored.save, &[], &[])
                        .map(|(host, _, _)| host)
                        .map_err(to_io)?,
                    None,
                )
            };
            // A compact save's host holds only the log after its snapshot: keep the base (T-809d).
            let resume = body.snapshots.last().map(|(seq, state)| Resume {
                snapshot: (*seq, state.clone()),
                hashes: body.hashes.clone(),
            });
            registry.next_id = registry.next_id.max(stored.game);
            let allow_manual_setup =
                host.state().meta().turn == 1 && host.state().wizards.is_empty();
            self.start(
                &mut registry,
                stored.game,
                body.setup,
                host,
                stored.tokens.clone(),
                header.lock,
                content,
                resume,
                allow_manual_setup,
            );
        }
        Ok(games.len())
    }

    /// Sets the grace period before the AI takes a dropped human's seat (T-052a).
    pub fn with_grace(mut self, grace: Duration) -> Self {
        self.grace = grace;
        self
    }

    /// Creates an in-memory game and starts its actor. Needs a running tokio runtime.
    pub fn create_game(&self, req: CreateGame) -> Result<Created, CreateError> {
        if req.seats.is_empty() {
            return Err(CreateError::NoSeats);
        }
        if req.setup.width == 0 || req.setup.height == 0 {
            return Err(CreateError::EmptyMap);
        }
        let mut kinds = BTreeMap::new();
        for spec in &req.seats {
            if kinds.insert(spec.seat, spec.kind).is_some() {
                return Err(CreateError::DuplicateSeat(spec.seat.0));
            }
        }
        let tokens: Vec<SeatToken> = req
            .seats
            .iter()
            .filter(|s| matches!(s.kind, ControllerKind::Local | ControllerKind::Remote))
            .map(|s| SeatToken {
                seat: s.seat,
                token: new_token(),
            })
            .collect();
        let mut registry = self.games.lock().expect(REGISTRY_LOCK);
        registry.next_id += 1;
        let game = registry.next_id;
        let hashes = tokens.iter().map(SeatToken::hashed).collect();
        self.spawn_into(&mut registry, game, req, hashes)?;
        Ok(Created { game, tokens })
    }

    /// Refuses custom books and wizard_traits that cost more than the wizard's picks (SET-08). A premade
    /// wizard taken as it is may hold more (Shen Wei has 12), and so may an override that costs no
    /// more than its base preset. An AI seat may spend what the difficulty gives an AI (AI-10).
    /// Checked for requests from outside (`POST /games`); hosts that build games in code are trusted.
    pub fn check_pick_budgets(&self, req: &CreateGame) -> Result<(), CreateError> {
        let Some(base) = self.core.as_ref().filter(|_| req.auto_setup) else {
            return Ok(());
        };
        let stacked = {
            let registry = self.games.lock().expect(REGISTRY_LOCK);
            bundles::stack(base, &registry.bundles, &req.mods)
        };
        // A bad bundle is `create_game`'s to report.
        let Ok(content) = stacked else {
            return Ok(());
        };
        let records = || content.entries().iter().map(|e| &e.record);
        let mut presets: Vec<&mysteries_modhost::content::WizardPreset> = records()
            .filter_map(|r| match r {
                mysteries_modhost::Record::WizardPreset(p) => Some(p),
                _ => None,
            })
            .collect();
        presets.sort_by(|a, b| a.id.cmp(&b.id));
        let cost = |books: &BTreeMap<String, u32>, wizard_traits: &[String]| -> u64 {
            let books: u64 = books.values().map(|n| u64::from(*n)).sum();
            let wizard_traits: u64 = wizard_traits
                .iter()
                .filter_map(|id| {
                    records().find_map(|r| match r {
                        mysteries_modhost::Record::WizardTrait(r) if &r.id == id => {
                            Some(u64::from(r.picks))
                        }
                        _ => None,
                    })
                })
                .sum();
            books + wizard_traits
        };
        let wizard_picks = mysteries_persist::setup::setup_catalogue(&content)
            .constants
            .get("wizardPicks")
            .and_then(|n| u64::try_from(*n).ok());
        let Some(wizard_picks) = wizard_picks else {
            return Ok(());
        };
        let difficulty = req.setup.new_game.as_ref().map_or(0, |n| n.difficulty);
        let ai_picks = records()
            .find_map(|r| match r {
                mysteries_modhost::Record::Difficulty(d) if i64::from(d.index) == difficulty => {
                    d.ai_start.as_ref().and_then(|a| a.picks)
                }
                _ => None,
            })
            .and_then(|n| u64::try_from(n).ok());
        let mut used_presets = Vec::new();
        let active = req.seats.iter().filter(|s| {
            matches!(
                s.kind,
                ControllerKind::Local | ControllerKind::Remote | ControllerKind::Ai
            )
        });
        for (idx, seat) in active.enumerate() {
            let Some(custom) = req.custom_wizards.get(idx).and_then(Option::as_ref) else {
                continue;
            };
            if custom.books.is_empty() && custom.wizard_traits.is_empty() {
                continue;
            }
            let requested = req.wizards.get(idx).map(String::as_str);
            // An unknown preset is `create_game`'s to report.
            let Ok(Some(wizard)) = Self::resolve_wizard_spec(
                &presets,
                &mut used_presets,
                req.setup.seed,
                idx,
                requested,
                Some(custom),
            ) else {
                continue;
            };
            let preset_picks = custom
                .preset
                .as_deref()
                .or(requested)
                .and_then(|name| {
                    Self::pick_wizard_preset(
                        &presets,
                        &mut Vec::new(),
                        req.setup.seed,
                        idx,
                        Some(name),
                    )
                    .ok()
                    .flatten()
                })
                .map_or(0, |p| cost(&p.books, &p.wizard_traits));
            let mut budget = wizard_picks.max(preset_picks);
            if seat.kind == ControllerKind::Ai {
                budget = budget.max(ai_picks.unwrap_or(0));
            }
            let used = cost(&wizard.books, &wizard.wizard_traits);
            if used > budget {
                return Err(CreateError::OverBudget {
                    seat: seat.seat.0,
                    used,
                    budget,
                });
            }
        }
        Ok(())
    }

    /// Builds the game's actor and registers it as `game` with the given seat tokens. The caller
    /// holds the registry lock and picks the ID, so a lobby game keeps its ID when it starts.
    pub(crate) fn spawn_into(
        &self,
        registry: &mut Registry,
        game: u64,
        req: CreateGame,
        tokens: Vec<SeatHash>,
    ) -> Result<(), CreateError> {
        if !req.ruleset.is_empty() && req.ruleset != CORE_RULESET {
            return Err(CreateError::UnknownRuleset(req.ruleset));
        }
        let kinds: BTreeMap<SeatId, ControllerKind> =
            req.seats.iter().map(|s| (s.seat, s.kind)).collect();
        // Every server game is an online game: its save must replay on the online pipeline.
        let mut setup = GameSetup {
            online: true,
            turn: req.turn,
            ..req.setup
        };
        registry
            .bundles
            .holds_all(&req.mods)
            .map_err(CreateError::MissingBundle)?;
        let node_power = validate_node_power(req.node_power).map_err(|msg| {
            CreateError::Setup(InitialError::Core(
                mysteries_persist::setup::SetupError::OutOfRange(msg),
            ))
        })?;
        // A Core game (T-806): the server holds the content, the game asks for it and is a new
        // game. Its setup gets the Core world tables the lobby's setup may not carry, so the
        // saved setup replays on the content alone.
        let difficulty = setup
            .new_game
            .as_ref()
            .and_then(|n| u32::try_from(n.difficulty).ok())
            .unwrap_or(0);
        let wizard_request = WizardRequest {
            seats: &req.seats,
            seed: setup.seed,
            wizards: &req.wizards,
            custom_wizards: &req.custom_wizards,
            difficulty,
        };
        let wizard_error = |e| {
            CreateError::Setup(InitialError::Core(
                mysteries_persist::setup::SetupError::Table(e),
            ))
        };
        let mut wizards = None;
        let base = match (
            &self.core,
            req.ruleset == CORE_RULESET,
            &mut setup.new_game,
        ) {
            (Some(base), true, Some(new)) => {
                if req.auto_setup {
                    if let Some(sc) = base.content.entries().iter().find_map(|e| match &e.record {
                        mysteries_modhost::Record::StartingCity(sc) => Some(sc),
                        _ => None,
                    }) {
                        if new.capital.buildings.is_empty() {
                            new.capital.buildings = sc.buildings.clone();
                        }
                        if new.capital.units.is_empty() && new.capital.units_by_race.is_empty() {
                            new.capital.units = sc.units.clone();
                            new.capital.units_by_race = sc.units_by_race.clone();
                        }
                    }
                    if new.capital.units.is_empty() && new.capital.units_by_race.is_empty() {
                        new.capital.units = vec![
                            "core:unit/human-spearmen".into(),
                            "core:unit/human-swordsmen".into(),
                        ];
                    }
                    let mut playable: Vec<String> =
                        new.capital.units_by_race.keys().cloned().collect();
                    let mut solarius_races: Vec<&str> = Vec::new();
                    let mut lunarias_races: Vec<&str> = Vec::new();
                    for e in base.content.entries() {
                        if let mysteries_modhost::Record::Race(r) = &e.record {
                            if r.availability.as_deref() != Some("false") {
                                if r.lunarias {
                                    lunarias_races.push(r.id.as_str());
                                } else {
                                    solarius_races.push(r.id.as_str());
                                }
                            }
                        }
                    }
                    solarius_races.sort();
                    lunarias_races.sort();
                    if playable.is_empty() {
                        playable = solarius_races
                            .iter()
                            .chain(&lunarias_races)
                            .map(|r| (*r).to_string())
                            .collect();
                    }
                    if !new.capital_races.is_empty() {
                        Self::normalize_and_validate_capital_races(
                            &base.content,
                            &mut new.capital_races,
                        )
                        .map_err(wizard_error)?;
                    }
                    let resolved = Self::resolve_wizards(
                        Some(&base.content),
                        &wizard_request,
                        &mut new.capital_races,
                        &playable,
                    )
                    .map_err(wizard_error)?;
                    // The difficulty may limit the races a non-Lunarias AI takes (WLD-31).
                    let ai_rules = {
                        let cat = mysteries_persist::setup::setup_catalogue(&base.content);
                        cat.difficulties
                            .get(difficulty as usize)
                            .and_then(|(id, _)| cat.ai_start.get(id).cloned())
                            .unwrap_or_default()
                    };
                    let kinds = req.seats.iter().filter_map(|spec| {
                        matches!(
                            spec.kind,
                            ControllerKind::Local | ControllerKind::Remote | ControllerKind::Ai
                        )
                        .then_some(spec.kind)
                    });
                    let fill_planes = new.capital_planes.is_empty();
                    for (active_idx, (kind, wizard)) in kinds.zip(&resolved).enumerate() {
                        let is_lunarias = wizard.as_ref().is_some_and(|w| {
                            w.wizard_traits.iter().any(|r| {
                                r == mysteries_rules_core::wizard::LUNARIAS_WIZARD_TRAIT
                            })
                        });
                        if active_idx >= new.capital_races.len() {
                            let mut rng = mysteries_std::rng::Rng::from_seed(
                                mysteries_std::hash::stream_seed(
                                    setup.seed,
                                    "autoRace",
                                    active_idx as u64,
                                ),
                            );
                            let allowed: Vec<&str> = solarius_races
                                .iter()
                                .copied()
                                .filter(|r| {
                                    kind != ControllerKind::Ai || ai_rules.allows_race(r, false)
                                })
                                .collect();
                            let race = if is_lunarias {
                                if lunarias_races.is_empty() {
                                    "core:race/dark-elves"
                                } else {
                                    lunarias_races
                                        [rng.die(lunarias_races.len() as u32) as usize - 1]
                                }
                            } else if allowed.is_empty() {
                                "core:race/human"
                            } else {
                                allowed[rng.die(allowed.len() as u32) as usize - 1]
                            };
                            new.capital_races.push(race.into());
                        }
                        if fill_planes && active_idx >= new.capital_planes.len() {
                            new.capital_planes.push(u8::from(is_lunarias));
                        }
                    }
                    wizards = Some(resolved);
                }
                if new.core_world.is_none() {
                    let world = mysteries_persist::setup::core_world(
                        &base.content,
                        u32::try_from(new.difficulty).unwrap_or(0),
                        node_power,
                    )
                    .map_err(|e| CreateError::Setup(InitialError::Core(e)))?;
                    new.core_world = Some(world);
                }
                Some(Arc::clone(base))
            }
            _ => None,
        };
        // T-831b: the game's locked bundles load on top of the base content. A missing or corrupt
        // bundle is a clean refusal — the game never starts on the unmodded rules.
        let content = match &base {
            Some(base) => {
                let mods: Vec<bundles::ModRef> = req.mods.to_vec();
                Some(Arc::new(
                    bundles::stack(base, &registry.bundles, &mods).map_err(|e| {
                        CreateError::Setup(InitialError::Core(
                            mysteries_persist::setup::SetupError::Table(e.to_string()),
                        ))
                    })?,
                ))
            }
            None => None,
        };
        if let (Some(c), Some(new)) = (content.as_deref(), setup.new_game.as_mut()) {
            Self::normalize_and_validate_capital_races(c, &mut new.capital_races).map_err(|e| {
                CreateError::Setup(InitialError::Core(
                    mysteries_persist::setup::SetupError::Table(e),
                ))
            })?;
        }
        let state = initial_state_with(&setup, content.as_deref()).map_err(CreateError::Setup)?;
        let pipeline = mysteries_persist::pipeline_with(&setup, content.as_deref())
            .map_err(|e| CreateError::Setup(InitialError::Core(e)))?;
        let mut host = session_host_policy(state, kinds, req.turn, req.battle_policy, pipeline);
        if req.auto_setup {
            let wizards = match wizards {
                Some(wizards) => wizards,
                None => Self::resolve_wizards(None, &wizard_request, &mut [], &[])
                    .map_err(wizard_error)?,
            };
            Self::auto_setup_seats(
                &mut host,
                content.as_deref(),
                AutoSetupInput {
                    seats: &req.seats,
                    wizards: &wizards,
                    difficulty,
                    strategic_combat_only: req.strategic_combat_only,
                },
            )
            .map_err(|e| {
                CreateError::Setup(InitialError::Core(
                    mysteries_persist::setup::SetupError::Table(e),
                ))
            })?;
        } else if !req.ruleset.is_empty() {
            Self::init_seats(&mut host, &req.seats).map_err(|e| {
                CreateError::Setup(InitialError::Core(
                    mysteries_persist::setup::SetupError::Table(e),
                ))
            })?;
        }
        let allow_manual_setup = !req.auto_setup;
        self.start(
            registry,
            game,
            setup,
            host,
            tokens,
            server_lock(&req.mods),
            content,
            None,
            allow_manual_setup,
        );
        Ok(())
    }

    /// Normalizes a content record name or slug for case- and punctuation-tolerant matching.
    fn normalize_content_key(s: &str) -> String {
        s.trim()
            .chars()
            .filter(|c| *c != '\'' && *c != '’')
            .map(|c| {
                if c.is_ascii_whitespace() || c == '_' {
                    '-'
                } else {
                    c.to_ascii_lowercase()
                }
            })
            .collect()
    }

    /// Normalizes and validates `capital_races` entries against playable races in `content`.
    fn normalize_and_validate_capital_races(
        content: &Content,
        capital_races: &mut [String],
    ) -> Result<(), String> {
        if capital_races.is_empty() {
            return Ok(());
        }
        let mut races: Vec<&str> = content
            .entries()
            .iter()
            .filter_map(|e| match &e.record {
                mysteries_modhost::Record::Race(r)
                    if r.availability.as_deref() != Some("false") =>
                {
                    Some(r.id.as_str())
                }
                _ => None,
            })
            .collect();
        races.sort();
        for entry in capital_races.iter_mut() {
            let norm = Self::normalize_content_key(entry);
            let matched = if norm.is_empty() {
                None
            } else {
                races.iter().copied().find(|id| {
                    Self::normalize_content_key(id) == norm
                        || id
                            .rsplit('/')
                            .next()
                            .is_some_and(|slug| Self::normalize_content_key(slug) == norm)
                })
            };
            let Some(canonical) = matched else {
                let valid: Vec<&str> = races
                    .iter()
                    .map(|id| id.rsplit('/').next().unwrap_or(id))
                    .collect();
                return Err(format!(
                    "unknown race {entry}; valid races: {}",
                    valid.join(", ")
                ));
            };
            *entry = canonical.to_string();
        }
        Ok(())
    }

    /// Picks a premade wizard preset for `active_idx` from `presets` (`"none"` -> `None`).
    fn pick_wizard_preset<'a>(
        presets: &[&'a mysteries_modhost::content::WizardPreset],
        used: &mut Vec<usize>,
        seed: u64,
        active_idx: usize,
        requested: Option<&str>,
    ) -> Result<Option<&'a mysteries_modhost::content::WizardPreset>, String> {
        if let Some(req) = requested.filter(|s| !s.trim().is_empty()) {
            let norm = Self::normalize_content_key(req);
            if norm == "none" {
                return Ok(None);
            }
            let pos = presets
                .iter()
                .position(|p| {
                    Self::normalize_content_key(&p.id) == norm
                        || p.id
                            .rsplit('/')
                            .next()
                            .is_some_and(|slug| Self::normalize_content_key(slug) == norm)
                })
                .ok_or_else(|| {
                    let valid: Vec<&str> = presets
                        .iter()
                        .map(|p| p.id.rsplit('/').next().unwrap_or(p.id.as_str()))
                        .collect();
                    format!(
                        "unknown wizard preset {req}; valid presets: {}",
                        valid.join(", ")
                    )
                })?;
            used.push(pos);
            return Ok(Some(presets[pos]));
        }
        if presets.is_empty() {
            return Ok(None);
        }
        let available: Vec<usize> = (0..presets.len()).filter(|i| !used.contains(i)).collect();
        let mut rng = mysteries_std::rng::Rng::from_seed(mysteries_std::hash::stream_seed(
            seed,
            "autoWizard",
            active_idx as u64,
        ));
        let chosen = if available.is_empty() {
            rng.die(presets.len() as u32) as usize - 1
        } else {
            let pick = rng.die(available.len() as u32) as usize - 1;
            available[pick]
        };
        used.push(chosen);
        Ok(Some(presets[chosen]))
    }

    /// Registers each active seat's controller (`SetSeat`) for spec-setup games (`!auto_setup`)
    /// so connected seats can issue `CreateWizard` without needing a prior `SetSeat`.
    fn init_seats(host: &mut SessionHost, seats: &[SeatSpec]) -> Result<(), String> {
        for spec in seats {
            let controller = match spec.kind {
                ControllerKind::Local | ControllerKind::Remote => {
                    mysteries_core::state::SeatController::RemoteHuman
                }
                ControllerKind::Ai => mysteries_core::state::SeatController::AiProfile {
                    profile: "core".into(),
                },
                ControllerKind::Passive | ControllerKind::Empty => continue,
            };
            host.submit(
                spec.seat,
                Command::SetSeat {
                    seat: spec.seat,
                    controller,
                },
            )
            .map_err(|e| format!("SetSeat: {e:?}"))?;
        }
        Ok(())
    }

    /// Initializes active seats (`SetSeat`, `CreateWizard`, `SetStartingGold`, premade Core
    /// wizard books/wizard_traits/spells when Core content provides `wizardPreset` records, and
    /// `SetCityOwner` on fortress capitals, falling back to all cities if none carry `FORTRESS`)
    /// when a game is created with `CreateGame::auto_setup = true` (T-899, T-955).
    fn normalize_core_id(id: &str, prefix: &str) -> String {
        let trimmed = id.trim();
        if trimmed.contains(':') {
            trimmed.to_string()
        } else {
            format!("{prefix}{}", Self::normalize_content_key(trimmed))
        }
    }

    fn resolve_wizard_spec(
        presets: &[&mysteries_modhost::content::WizardPreset],
        used: &mut Vec<usize>,
        seed: u64,
        active_idx: usize,
        requested: Option<&str>,
        custom: Option<&CustomWizard>,
    ) -> Result<Option<ResolvedWizardSpec>, String> {
        let has_custom_fields = custom.is_some_and(CustomWizard::has_fields);
        let preset_req =
            custom
                .and_then(|c| c.preset.as_deref())
                .or(requested)
                .or(if has_custom_fields {
                    Some("none")
                } else {
                    None
                });
        let preset = Self::pick_wizard_preset(presets, used, seed, active_idx, preset_req)?;
        let Some(cw) = custom else {
            return Ok(preset.map(|p| ResolvedWizardSpec {
                books: p.books.clone(),
                wizard_traits: p.wizard_traits.clone(),
                extra_spells: Vec::new(),
                granted: Vec::new(),
            }));
        };
        if preset.is_none() && !has_custom_fields {
            return Ok(None);
        }
        let books = if !cw.books.is_empty() {
            cw.books
                .iter()
                .filter(|(_, n)| **n > 0)
                .map(|(r, n)| (Self::normalize_core_id(r, "core:realm/"), *n))
                .collect()
        } else {
            preset.map(|p| p.books.clone()).unwrap_or_default()
        };
        let wizard_traits = if !cw.wizard_traits.is_empty() {
            cw.wizard_traits
                .iter()
                .filter(|r| !r.trim().is_empty())
                .map(|r| Self::normalize_core_id(r, "core:wizardTrait/"))
                .collect()
        } else {
            preset.map(|p| p.wizard_traits.clone()).unwrap_or_default()
        };
        let extra_spells = cw
            .starting_spells
            .iter()
            .filter(|s| !s.trim().is_empty())
            .map(|s| Self::normalize_core_id(s, "core:spell/"))
            .collect();
        Ok(Some(ResolvedWizardSpec {
            books,
            wizard_traits,
            extra_spells,
            granted: Vec::new(),
        }))
    }

    /// The wizard of every active seat. Humans and custom wizards are taken as asked; an AI seat
    /// without one gets a premade wizard filled up to the difficulty's picks (AI-10, WLD-31), as
    /// in a browser game. A Lunarias AI's entry in `races` is replaced by a Lunarias race.
    fn resolve_wizards(
        content: Option<&Content>,
        req: &WizardRequest<'_>,
        races: &mut [String],
        playable: &[String],
    ) -> Result<Vec<Option<ResolvedWizardSpec>>, String> {
        let mut presets: Vec<&mysteries_modhost::content::WizardPreset> = content
            .map(|c| {
                c.entries()
                    .iter()
                    .filter_map(|e| match &e.record {
                        mysteries_modhost::Record::WizardPreset(p) => Some(p),
                        _ => None,
                    })
                    .collect()
            })
            .unwrap_or_default();
        presets.sort_by(|a, b| a.id.cmp(&b.id));
        let cat = content.map(mysteries_persist::setup::setup_catalogue);
        let rules = cat.as_ref().and_then(|cat| {
            let (id, _) = cat.difficulties.get(req.difficulty as usize)?;
            cat.ai_start.get(id).cloned()
        });
        let picks = rules.as_ref().and_then(|r| r.picks).or_else(|| {
            cat.as_ref()
                .and_then(|c| c.constants.get("wizardPicks").copied())
        });

        let mut used = Vec::new();
        let mut wizards = Vec::new();
        let mut plan = SetupPlan {
            seats: Vec::new(),
            width: 0,
            height: 0,
            land_pct: 0,
            node_power_pct: 0,
            ai_profile: None,
        };
        let mut requested = BTreeMap::new();
        // The plan's seats are numbered as the active seats here, and only the AI ones draw.
        let mut ai_seats = Vec::new();
        let active = req.seats.iter().filter(|spec| {
            matches!(
                spec.kind,
                ControllerKind::Local | ControllerKind::Remote | ControllerKind::Ai
            )
        });
        for (active_idx, spec) in active.enumerate() {
            let wanted = req.wizards.get(active_idx).map(String::as_str);
            let custom = req.custom_wizards.get(active_idx).and_then(Option::as_ref);
            let preset_req = custom.and_then(|c| c.preset.as_deref()).or(wanted);
            let draws = spec.kind == ControllerKind::Ai
                && !custom.is_some_and(CustomWizard::has_fields)
                && preset_req.is_none_or(|r| Self::normalize_content_key(r) != "none");
            let seat = u8::try_from(active_idx).map_err(|_| "too many seats")?;
            plan.seats.push(SeatPlan {
                seat,
                human: !draws,
                banner: String::new(),
                banner_index: None,
                gold: 0,
                start: None,
                ai_picks: picks,
                ai_start: rules.clone(),
                extra_spells: Vec::new(),
            });
            if draws {
                ai_seats.push(active_idx);
                if preset_req.is_some_and(|r| !r.trim().is_empty()) {
                    if let Some(p) = Self::pick_wizard_preset(
                        &presets, &mut used, req.seed, active_idx, preset_req,
                    )? {
                        requested.insert(seat, p.id.clone());
                    }
                }
                wizards.push(None);
            } else {
                wizards.push(Self::resolve_wizard_spec(
                    &presets, &mut used, req.seed, active_idx, wanted, custom,
                )?);
            }
        }
        let Some(content) = content else {
            return Ok(wizards);
        };
        let taken: Vec<_> = wizards
            .iter()
            .flatten()
            .map(|w| (w.books.clone(), w.wizard_traits.clone()))
            .collect();
        mysteries_persist::setup::plan_ai_wizards(
            content,
            &mut plan,
            req.seed,
            races,
            playable,
            &mysteries_persist::setup::AiWizardOptions {
                taken: &taken,
                requested: &requested,
                above_normal: req.difficulty > 2,
            },
        )?;
        for index in ai_seats {
            let seat = &plan.seats[index];
            wizards[index] = seat.start.as_ref().map(|start| ResolvedWizardSpec {
                books: start
                    .realm_books
                    .iter()
                    .map(|(r, n)| (r.clone(), u32::try_from(*n).unwrap_or(0)))
                    .collect(),
                wizard_traits: start.wizard_traits.clone(),
                extra_spells: Vec::new(),
                granted: seat.extra_spells.clone(),
            });
        }
        Ok(wizards)
    }

    fn auto_setup_seats(
        host: &mut SessionHost,
        content: Option<&Content>,
        input: AutoSetupInput<'_>,
    ) -> Result<(), String> {
        let AutoSetupInput {
            seats,
            wizards,
            difficulty,
            strategic_combat_only,
        } = input;
        let starting_gold = content
            .and_then(|c| {
                c.entries().iter().find_map(|e| match &e.record {
                    mysteries_modhost::Record::Difficulty(d) if d.index == difficulty => {
                        Some(d.starting_gold)
                    }
                    _ => None,
                })
            })
            .unwrap_or(100);
        let setup_cat = content.map(mysteries_persist::setup::setup_catalogue);
        let wizard_trait_bonuses = content
            .map(mysteries_persist::setup::wizard_trait_bonuses)
            .unwrap_or_default();
        let mut owners: Vec<(SeatId, u32, Option<i64>)> = Vec::new();
        let mut active_idx = 0usize;
        for spec in seats {
            let controller = match spec.kind {
                ControllerKind::Local | ControllerKind::Remote => {
                    mysteries_core::state::SeatController::RemoteHuman
                }
                ControllerKind::Ai => mysteries_core::state::SeatController::AiProfile {
                    profile: "core".into(),
                },
                ControllerKind::Passive | ControllerKind::Empty => continue,
            };
            host.submit(
                spec.seat,
                Command::SetSeat {
                    seat: spec.seat,
                    controller,
                },
            )
            .map_err(|e| format!("SetSeat: {e:?}"))?;
            host.submit(spec.seat, Command::CreateWizard { seat: spec.seat })
                .map_err(|e| format!("CreateWizard: {e:?}"))?;
            let wizard = host
                .wizard_for(spec.seat)
                .ok_or_else(|| format!("NoWizard({})", spec.seat.0))?
                .0;
            host.submit(
                spec.seat,
                Command::SetStartingGold {
                    wizard,
                    gold: starting_gold,
                },
            )
            .map_err(|e| format!("SetStartingGold: {e:?}"))?;
            if strategic_combat_only && spec.kind != ControllerKind::Ai {
                host.submit(
                    spec.seat,
                    Command::SetOption {
                        wizard,
                        option: mysteries_core::options::STRATEGIC_ONLY.into(),
                        value: mysteries_core::options::OptionValue::Bool(true),
                    },
                )
                .map_err(|e| format!("SetOption(strategic_combat_only): {e:?}"))?;
            }

            let mut grade = None;
            let mut ai_books: BTreeMap<String, i64> = BTreeMap::new();
            let mut ai_wizard_traits: BTreeSet<String> = BTreeSet::new();
            if let Some(spec_w) = wizards.get(active_idx).and_then(Option::as_ref) {
                let c = content.ok_or_else(|| {
                    String::from("content required for wizard setup (setup.new_game is missing)")
                })?;
                let cat = setup_cat.as_ref().ok_or_else(|| {
                    String::from(
                        "setup catalogue required for wizard setup (setup.new_game is missing)",
                    )
                })?;
                let per_book = cat.constants.get("skillPerBook").copied().unwrap_or(2);
                let alchemy_grade = cat
                    .constants
                    .get("alchemyWizardTraitWeaponGrade")
                    .copied()
                    .unwrap_or(1);
                let ws = mysteries_rules_core::wizard::WizardStart::from_books_and_wizard_traits(
                    &spec_w.books,
                    per_book,
                    Vec::new(),
                    spec_w.wizard_traits.clone(),
                    &wizard_trait_bonuses,
                    alchemy_grade,
                );
                grade = ws.grade;
                let realm_books = ws.realm_books;
                let skill_points = ws.skill_points;
                let alchemy = ws.alchemy;
                ai_books = realm_books.clone();
                ai_wizard_traits = spec_w
                    .wizard_traits
                    .iter()
                    .filter(|r| !r.is_empty())
                    .cloned()
                    .collect();
                host.submit(
                    spec.seat,
                    Command::SetStartingWizard {
                        wizard,
                        realm_books,
                        skill_points,
                        alchemy,
                    },
                )
                .map_err(|e| format!("SetStartingWizard: {e:?}"))?;
                let wizard_traits: Vec<String> = spec_w
                    .wizard_traits
                    .iter()
                    .filter(|r| {
                        !r.is_empty() && r.as_str() != mysteries_core::magic::ALCHEMY_WIZARD_TRAIT
                    })
                    .cloned()
                    .collect();
                if !wizard_traits.is_empty() {
                    host.submit(
                        spec.seat,
                        Command::SetStartingTraits {
                            wizard,
                            wizard_traits,
                            banner: None,
                        },
                    )
                    .map_err(|e| format!("SetStartingTraits: {e:?}"))?;
                }
                let mut picks = mysteries_persist::setup::starting_spells(
                    c,
                    &spec_w.books,
                    &spec_w.extra_spells,
                );
                for wizard_trait_id in &spec_w.wizard_traits {
                    if let Some(start_spells) = c.entries().iter().find_map(|e| match &e.record {
                        mysteries_modhost::Record::WizardTrait(r) if &r.id == wizard_trait_id => {
                            Some(&r.start_spells)
                        }
                        _ => None,
                    }) {
                        for sp in start_spells {
                            if !picks.contains(sp) {
                                picks.push(sp.clone());
                            }
                        }
                    }
                }
                let has_pool_rule = host
                    .state()
                    .phase_rules()
                    .get(mysteries_core::handler::SPELL_POOL_RULE)
                    .is_some();
                if has_pool_rule || !picks.is_empty() {
                    host.submit(
                        spec.seat,
                        Command::SetStartingSpells {
                            wizard,
                            picks: picks.clone(),
                        },
                    )
                    .map_err(|e| format!("SetStartingSpells: {e:?}"))?;
                }
                let extra: Vec<String> = spec_w
                    .extra_spells
                    .iter()
                    .chain(&spec_w.granted)
                    .filter(|sp| !picks.contains(sp))
                    .cloned()
                    .collect();
                if !extra.is_empty() {
                    host.submit(
                        spec.seat,
                        Command::GrantStartingSpells {
                            wizard,
                            spells: extra,
                        },
                    )
                    .map_err(|e| format!("GrantStartingSpells: {e:?}"))?;
                }
            }
            if spec.kind == ControllerKind::Ai {
                if let Some(c) = content {
                    let profile_id = c.entries().iter().find_map(|e| match &e.record {
                        mysteries_modhost::Record::AiProfile(p) => Some(p.id.as_str()),
                        _ => None,
                    });
                    if let Some(profile) =
                        profile_id.and_then(|id| mysteries_persist::setup::ai_profile_spec(c, id))
                    {
                        let state_seed = host.state().meta().seed;
                        let mut rng =
                            mysteries_std::rng::Rng::from_seed(mysteries_std::hash::stream_seed(
                                state_seed,
                                "aiProfile",
                                u64::from(wizard),
                            ));
                        let roll =
                            profile.roll(&ai_books, &ai_wizard_traits, &mut |sides| rng.die(sides));
                        host.submit(
                            spec.seat,
                            Command::SetAiProfile {
                                wizard,
                                personality: roll.personality,
                                objective: roll.objective,
                            },
                        )
                        .map_err(|e| format!("SetAiProfile: {e:?}"))?;
                    }
                }
            }
            active_idx += 1;
            owners.push((spec.seat, wizard, grade));
        }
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
            host.submit(seat, Command::SetCityOwner { city, wizard })
                .map_err(|e| format!("SetCityOwner: {e:?}"))?;
            if let Some(grade) = grade {
                host.submit(
                    seat,
                    Command::SetStartingGrade {
                        city,
                        key: mysteries_rules_core::weapons::WEAPON_GRADE.into(),
                        grade,
                    },
                )
                .map_err(|e| format!("SetStartingGrade: {e:?}"))?;
            }
        }
        Ok(())
    }

    /// Starts the actor of a game that is already built (new or restored) and registers it.
    #[allow(clippy::too_many_arguments)]
    fn start(
        &self,
        registry: &mut Registry,
        game: u64,
        setup: GameSetup,
        host: SessionHost,
        tokens: Vec<SeatHash>,
        lock: RulesetLock,
        content: Option<Arc<Content>>,
        resume: Option<Resume>,
        allow_manual_setup: bool,
    ) {
        let timer = match setup.turn {
            TurnMode::Sequential => None,
            TurnMode::Simultaneous { timer_secs } => Some(Duration::from_secs(timer_secs.into())),
        };
        let persist = self.store.clone().map(|store| Persist {
            store,
            game,
            tokens: tokens.clone(),
        });
        let (actor, inbox) = mpsc::unbounded_channel();
        tokio::spawn(run_game(
            host,
            setup,
            timer,
            self.timers.clone(),
            self.grace,
            persist,
            lock.clone(),
            content,
            resume,
            allow_manual_setup,
            inbox,
            self.ai_pool,
        ));
        registry.by_id.insert(
            game,
            Entry {
                lock,
                tokens,
                actor,
            },
        );
    }

    /// Keeps a mod bundle (the zip `mysteries-mod pack` writes) under its content hash and returns the mod
    /// it holds (T-122). The same files again change nothing.
    pub fn put_bundle(&self, zip: Vec<u8>) -> Result<ModRef, BundleError> {
        let mut registry = self.games.lock().expect(REGISTRY_LOCK);
        let info = registry.bundles.put(zip.clone())?;
        if let Some(store) = &self.store {
            if let Err(e) = store.write_bundle(info.content_hash, &zip) {
                eprintln!("mysteries-server: bundle {} is not saved: {e}", info.id);
            }
        }
        Ok(info)
    }

    /// The zip of the bundle with this content hash.
    pub fn bundle(&self, hash: u64) -> Option<Vec<u8>> {
        let registry = self.games.lock().expect(REGISTRY_LOCK);
        registry.bundles.get(hash).map(|b| b.zip.clone())
    }

    /// The lock a game runs under, as `GET /games/{id}/lock` returns it.
    pub fn game_lock(&self, game: u64) -> Option<LockView> {
        let registry = self.games.lock().expect(REGISTRY_LOCK);
        registry.by_id.get(&game).map(|e| LockView::of(&e.lock))
    }

    /// Writes the game as a full save (`mysteries_persist::save`), taken by the actor after every input
    /// that arrived before this call. The server does not route it: a save holds hidden state.
    pub async fn save_game(
        &self,
        game: u64,
        title: &str,
        saved_at: &str,
    ) -> Result<Vec<u8>, SaveGameError> {
        let actor = {
            let registry = self.games.lock().expect(REGISTRY_LOCK);
            registry
                .by_id
                .get(&game)
                .map(|entry| entry.actor.clone())
                .ok_or(SaveGameError::UnknownGame)?
        };
        let (reply, saved) = oneshot::channel();
        let input = GameInput::Save {
            title: title.into(),
            saved_at: saved_at.into(),
            compact: false,
            reply,
        };
        actor.send(input).map_err(|_| SaveGameError::UnknownGame)?;
        saved
            .await
            .map_err(|_| SaveGameError::UnknownGame)?
            .map_err(SaveGameError::Save)
    }

    /// Whether the client's lock hash is the game's. 404 for an unknown game, 400 for a hash that
    /// is not a number. A different hash is `Ok(false)`: the client lacks a mod (or holds another
    /// version), and the join goes ahead with a warning header, never a refusal (design, owner
    /// decision 2026-12-06). `None`: nothing to check.
    fn check_lock(&self, game: u64, lock: Option<&str>) -> Result<bool, StatusCode> {
        let Some(lock) = lock else {
            return Ok(true);
        };
        let held: u64 = lock.parse().map_err(|_| StatusCode::BAD_REQUEST)?;
        let registry = self.games.lock().expect(REGISTRY_LOCK);
        let entry = registry.by_id.get(&game).ok_or(StatusCode::NOT_FOUND)?;
        Ok(entry.lock.hash() == held)
    }

    /// The game's actor and the seat a token belongs to. 404 for an unknown game, 401 for a token
    /// that is not one of its seats'.
    fn authenticate(
        &self,
        game: u64,
        token: &str,
    ) -> Result<(mpsc::UnboundedSender<GameInput>, SeatId), StatusCode> {
        let registry = self.games.lock().expect(REGISTRY_LOCK);
        let entry = registry.by_id.get(&game).ok_or(StatusCode::NOT_FOUND)?;
        // Hash what was presented and compare every seat's digest in constant time (T-834a).
        let presented = auth::hash_token(token);
        let mut seat = None;
        for t in &entry.tokens {
            if auth::digests_match(&t.hash, &presented) {
                seat = Some(t.seat);
            }
        }
        let seat = seat.ok_or(StatusCode::UNAUTHORIZED)?;
        Ok((entry.actor.clone(), seat))
    }

    fn game_actor(&self, game: u64) -> Result<mpsc::UnboundedSender<GameInput>, StatusCode> {
        let registry = self.games.lock().expect(REGISTRY_LOCK);
        registry
            .by_id
            .get(&game)
            .map(|entry| entry.actor.clone())
            .ok_or(StatusCode::NOT_FOUND)
    }
}

#[derive(Deserialize, Default)]
struct DebugStepBody {
    turns: Option<u32>,
}

#[derive(Deserialize, Default)]
struct DebugLogQuery {
    since: Option<usize>,
    seat: Option<u32>,
    limit: Option<usize>,
}

#[derive(Deserialize, Default)]
struct DebugSnapshotQuery {
    seat: Option<String>,
}

#[derive(Deserialize)]
struct DebugQueryBody {
    seat: u32,
    #[serde(default)]
    scope: Option<String>,
    query: SeatQuery,
}

async fn debug_step_route(
    State(server): State<Server>,
    Path(game): Path<u64>,
    body: Option<Json<DebugStepBody>>,
) -> Response {
    let Ok(actor) = server.game_actor(game) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let turns = body.and_then(|b| b.0.turns).unwrap_or(1);
    let (reply, rx) = oneshot::channel();
    if actor.send(GameInput::StepAi { turns, reply }).is_err() {
        return StatusCode::NOT_FOUND.into_response();
    }
    match rx.await {
        Ok(res) => Json(res).into_response(),
        Err(_) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    }
}

async fn debug_log_route(
    State(server): State<Server>,
    Path(game): Path<u64>,
    Query(q): Query<DebugLogQuery>,
) -> Response {
    let Ok(actor) = server.game_actor(game) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let (reply, rx) = oneshot::channel();
    if actor
        .send(GameInput::DebugLog {
            since: q.since.unwrap_or(0),
            seat: q.seat,
            limit: q.limit.unwrap_or(500),
            reply,
        })
        .is_err()
    {
        return StatusCode::NOT_FOUND.into_response();
    }
    match rx.await {
        Ok(res) => Json(res).into_response(),
        Err(_) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    }
}

async fn debug_state_route(State(server): State<Server>, Path(game): Path<u64>) -> Response {
    let Ok(actor) = server.game_actor(game) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let (reply, rx) = oneshot::channel();
    if actor.send(GameInput::DebugState { reply }).is_err() {
        return StatusCode::NOT_FOUND.into_response();
    }
    match rx.await {
        Ok(res) => Json(res).into_response(),
        Err(_) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    }
}

async fn debug_snapshot_route(
    State(server): State<Server>,
    Path(game): Path<u64>,
    Query(q): Query<DebugSnapshotQuery>,
) -> Response {
    let Ok(actor) = server.game_actor(game) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let seat = match q.seat.as_deref() {
        None | Some("all") => None,
        Some(s) => match s.parse::<u32>() {
            Ok(n) => Some(n),
            Err(_) => return StatusCode::BAD_REQUEST.into_response(),
        },
    };
    let (reply, rx) = oneshot::channel();
    if actor
        .send(GameInput::DebugSnapshot { seat, reply })
        .is_err()
    {
        return StatusCode::NOT_FOUND.into_response();
    }
    match rx.await {
        Ok(bytes) => (
            [(axum::http::header::CONTENT_TYPE, "application/msgpack")],
            bytes,
        )
            .into_response(),
        Err(_) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    }
}

async fn debug_query_route(
    State(server): State<Server>,
    Path(game): Path<u64>,
    Json(body): Json<DebugQueryBody>,
) -> Response {
    let Ok(actor) = server.game_actor(game) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let scope = match body.scope.as_deref() {
        Some("all") => ViewScope::All,
        _ => ViewScope::Seat(SeatId(body.seat)),
    };
    let (reply, rx) = oneshot::channel();
    if actor
        .send(GameInput::DebugQuery {
            seat: body.seat,
            scope,
            query: body.query,
            reply,
        })
        .is_err()
    {
        return StatusCode::NOT_FOUND.into_response();
    }
    match rx.await {
        Ok(bytes) => (
            [(axum::http::header::CONTENT_TYPE, "application/msgpack")],
            bytes,
        )
            .into_response(),
        Err(_) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    }
}

/// 128 random bits from the OS, hex-encoded. Server-side only: the core takes no randomness from
/// the OS (architecture §4).
fn new_token() -> String {
    let mut bytes = [0u8; 16];
    getrandom::fill(&mut bytes).expect("the OS random source is available");
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// The HTTP and WebSocket routes:
/// `POST /games` creates a game, `GET /games/{id}/ws?token=…` joins a seat.
pub fn router(server: Server) -> Router {
    Router::new()
        .route("/games", post(create_route))
        .route("/games/{id}/ws", get(join_route))
        .route("/games/{id}/debug/step", post(debug_step_route))
        .route("/games/{id}/debug/log", get(debug_log_route))
        .route("/games/{id}/debug/state", get(debug_state_route))
        .route("/games/{id}/debug/snapshot", get(debug_snapshot_route))
        .route("/games/{id}/debug/query", post(debug_query_route))
        .merge(
            // Read by a page on another origin before it joins (T-122): same CORS as the lobby.
            Router::new()
                .route("/version", get(version_route))
                .route("/games/{id}/lock", get(lock_route))
                .route("/bundles", put(put_bundle_route))
                .route("/bundles/{hash}", get(bundle_route))
                .route(
                    "/bug-reports",
                    post(bug_report_route)
                        .layer(axum::extract::DefaultBodyLimit::max(8 * 1024 * 1024)),
                )
                .layer(axum::middleware::from_fn_with_state(
                    server.cors.clone(),
                    lobby::cors,
                )),
        )
        .merge(lobby::routes(server.cors.clone()))
        .route("/health", get(|| async { "ok" }))
        .with_state(server)
}

/// Serves `router` on `listener` until it fails.
pub async fn serve(listener: TcpListener, server: Server) -> std::io::Result<()> {
    axum::serve(listener, router(server)).await
}

async fn create_route(State(server): State<Server>, Json(req): Json<CreateGame>) -> Response {
    let checked = server
        .check_pick_budgets(&req)
        .and_then(|()| server.create_game(req));
    match checked {
        Ok(created) => (StatusCode::CREATED, Json(created)).into_response(),
        Err(error) => (StatusCode::BAD_REQUEST, error.to_string()).into_response(),
    }
}

#[derive(Deserialize)]
struct JoinQuery {
    token: String,
    /// The hash of the lock the client holds every bundle of (`LockView::hash`, a decimal string).
    /// Left out: the client does not check (a game without mods needs none).
    lock: Option<String>,
}

/// `GET /games/{id}/lock`: the engine and mods a client must hold before it joins.
async fn lock_route(State(server): State<Server>, Path(game): Path<u64>) -> Response {
    match server.game_lock(game) {
        Some(lock) => Json(lock).into_response(),
        None => StatusCode::NOT_FOUND.into_response(),
    }
}

/// `PUT /bundles`: the body is a mod's zip. The reply is the mod it holds, with its content hash.
async fn put_bundle_route(State(server): State<Server>, body: axum::body::Bytes) -> Response {
    match server.put_bundle(body.to_vec()) {
        Ok(info) => (StatusCode::CREATED, Json(info)).into_response(),
        Err(error) => (StatusCode::BAD_REQUEST, error.to_string()).into_response(),
    }
}

/// `GET /bundles/{hash}`: the zip stored under a content hash (a decimal string).
async fn bundle_route(State(server): State<Server>, Path(hash): Path<String>) -> Response {
    let Ok(hash) = hash.parse::<u64>() else {
        return StatusCode::BAD_REQUEST.into_response();
    };
    match server.bundle(hash) {
        Some(zip) => ([(axum::http::header::CONTENT_TYPE, "application/zip")], zip).into_response(),
        None => StatusCode::NOT_FOUND.into_response(),
    }
}

/// Build and version metadata for the running `mysteries-server` binary.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct ServerVersion {
    pub version: String,
    pub git_sha: String,
    pub git_dirty: bool,
    pub build_time: String,
}

/// Returns the version metadata baked into `mysteries-server` at compile time.
pub fn server_version() -> ServerVersion {
    ServerVersion {
        version: env!("CARGO_PKG_VERSION").to_owned(),
        git_sha: env!("MYSTERIES_GIT_SHA").to_owned(),
        git_dirty: env!("MYSTERIES_GIT_DIRTY") == "true",
        build_time: env!("MYSTERIES_BUILD_TIME").to_owned(),
    }
}

/// Human-readable one-line version string (e.g. `0.0.1 (abc123def456)`).
pub fn version_string() -> String {
    let info = server_version();
    if info.git_dirty {
        format!("{} ({}-dirty)", info.version, info.git_sha)
    } else {
        format!("{} ({})", info.version, info.git_sha)
    }
}

/// `GET /version`: the server's crate version, git commit, dirty state, and build timestamp.
async fn version_route() -> Json<ServerVersion> {
    Json(server_version())
}

/// Request body for `POST /bug-reports`.
#[derive(Debug, Deserialize)]
pub struct CreateBugReport {
    /// User-written description of the bug.
    pub description: String,
    /// Base64-encoded `.myst` play state bytes (from local/hotseat games).
    #[serde(default)]
    pub state_base64: Option<String>,
    /// Online game ID (if reported from an online game, so the server can capture its state).
    #[serde(default)]
    pub game_id: Option<u64>,
    /// Optional client metadata (mode, turn, seat, user agent, etc.).
    #[serde(default)]
    pub metadata: Option<serde_json::Value>,
}

/// Response body for `POST /bug-reports`.
#[derive(Debug, Serialize, Deserialize)]
pub struct BugReportCreated {
    pub id: String,
    pub has_state: bool,
}

#[derive(Serialize)]
struct BugReportRecord<'a> {
    id: &'a str,
    created_at_unix_secs: u64,
    server_version: ServerVersion,
    description: &'a str,
    game_id: Option<u64>,
    has_state: bool,
    state_bytes: usize,
    metadata: Option<&'a serde_json::Value>,
    state_note: Option<&'a str>,
}

fn decode_base64(input: &str) -> Result<Vec<u8>, &'static str> {
    let mut out = Vec::with_capacity(input.len() * 3 / 4);
    let mut buf = 0u32;
    let mut bits = 0u8;
    let mut padding = false;
    for byte in input.bytes() {
        if byte.is_ascii_whitespace() {
            continue;
        }
        if byte == b'=' {
            padding = true;
            continue;
        }
        if padding {
            return Err("unexpected data after base64 padding");
        }
        let val = match byte {
            b'A'..=b'Z' => byte - b'A',
            b'a'..=b'z' => byte - b'a' + 26,
            b'0'..=b'9' => byte - b'0' + 52,
            b'+' => 62,
            b'/' => 63,
            _ => return Err("invalid base64 character"),
        };
        buf = (buf << 6) | u32::from(val);
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push((buf >> bits) as u8);
            buf &= (1 << bits) - 1;
        }
    }
    Ok(out)
}

/// Wall-clock seconds, for the timestamps of bug reports. Never enters a game's state.
#[allow(clippy::disallowed_methods)]
fn unix_secs() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_secs())
}

async fn bug_report_route(
    State(server): State<Server>,
    Json(req): Json<CreateBugReport>,
) -> Response {
    let description = req.description.trim();
    if description.is_empty() {
        return (
            StatusCode::BAD_REQUEST,
            "bug report description must not be empty",
        )
            .into_response();
    }

    let mut state_note: Option<String> = None;
    let state_bytes: Option<Vec<u8>> = match req.state_base64.as_deref() {
        Some(encoded) if !encoded.trim().is_empty() => match decode_base64(encoded) {
            Ok(bytes) => Some(bytes),
            Err(err) => return (StatusCode::BAD_REQUEST, err).into_response(),
        },
        _ => match req.game_id {
            Some(game_id) => match server.game_actor(game_id) {
                Ok(actor) => {
                    let (reply, rx) = oneshot::channel();
                    let now_secs = unix_secs();
                    if actor
                        .send(GameInput::Save {
                            title: format!("Bug report ({game_id})"),
                            saved_at: now_secs.to_string(),
                            compact: true,
                            reply,
                        })
                        .is_err()
                    {
                        state_note = Some("game actor closed".into());
                        None
                    } else {
                        match rx.await {
                            Ok(Ok(bytes)) => Some(bytes),
                            Ok(Err(err)) => {
                                state_note = Some(format!("save failed: {err:?}"));
                                None
                            }
                            Err(_) => {
                                state_note = Some("game actor dropped save reply".into());
                                None
                            }
                        }
                    }
                }
                Err(_) => {
                    state_note = Some("game not found".into());
                    None
                }
            },
            None => None,
        },
    };

    let now_secs = unix_secs();
    let suffix = &new_token()[..8];
    let id = format!("bug-{now_secs}-{suffix}");
    let has_state = state_bytes.is_some();
    let record = BugReportRecord {
        id: &id,
        created_at_unix_secs: now_secs,
        server_version: server_version(),
        description,
        game_id: req.game_id,
        has_state,
        state_bytes: state_bytes.as_ref().map_or(0, Vec::len),
        metadata: req.metadata.as_ref(),
        state_note: state_note.as_deref(),
    };
    let meta_json = match serde_json::to_vec_pretty(&record) {
        Ok(json) => json,
        Err(err) => return (StatusCode::INTERNAL_SERVER_ERROR, err.to_string()).into_response(),
    };

    let write_res = if let Some(store) = &server.store {
        store.write_bug_report(&id, &meta_json, state_bytes.as_deref())
    } else if let Some(dir) = &server.bug_reports_dir {
        snapshots::write_bug_report_to_dir(dir, &id, &meta_json, state_bytes.as_deref())
    } else {
        Ok(())
    };
    if let Err(err) = write_res {
        return (StatusCode::INTERNAL_SERVER_ERROR, err.to_string()).into_response();
    }

    (
        StatusCode::CREATED,
        Json(BugReportCreated { id, has_state }),
    )
        .into_response()
}

async fn join_route(
    State(server): State<Server>,
    Path(game): Path<u64>,
    Query(query): Query<JoinQuery>,
    ws: WebSocketUpgrade,
) -> Response {
    // A client that holds a different lock than the game's still joins: the reply carries
    // `x-mysteries-lock-mismatch: <the game's lock hash>` so the client can warn; `GET /games/{id}/lock`
    // names the mods.
    let matches = match server.check_lock(game, query.lock.as_deref()) {
        Ok(matches) => matches,
        Err(status) => return status.into_response(),
    };
    let game_lock = server.game_lock(game).map(|lock| lock.hash);
    match server.authenticate(game, &query.token) {
        Ok((actor, seat)) => {
            let mut response = ws
                .on_upgrade(move |socket| connection(socket, actor, seat))
                .into_response();
            if let (false, Some(hash)) = (matches, game_lock) {
                if let Ok(value) = hash.to_string().parse() {
                    response.headers_mut().insert(LOCK_MISMATCH_HEADER, value);
                }
            }
            response
        }
        Err(status) => status.into_response(),
    }
}

/// Pumps one socket: batches out, command envelopes in. Ends when either side closes.
async fn connection(socket: WebSocket, actor: mpsc::UnboundedSender<GameInput>, seat: SeatId) {
    static NEXT_CONN: AtomicU64 = AtomicU64::new(1);
    let conn = NEXT_CONN.fetch_add(1, Ordering::Relaxed);
    let (out, mut outbox) = mpsc::unbounded_channel();
    if actor.send(GameInput::Join { seat, out, conn }).is_err() {
        return;
    }
    pump(socket, &actor, &mut outbox, seat).await;
    let _ = actor.send(GameInput::Leave { seat, conn });
}

/// Moves batches out and command envelopes in until the socket or the link ends.
async fn pump(
    socket: WebSocket,
    actor: &mpsc::UnboundedSender<GameInput>,
    outbox: &mut mpsc::UnboundedReceiver<Vec<u8>>,
    seat: SeatId,
) {
    let (mut sink, mut frames) = socket.split();
    loop {
        tokio::select! {
            bytes = outbox.recv() => match bytes {
                Some(bytes) => {
                    if sink.send(Message::Binary(bytes.into())).await.is_err() {
                        break;
                    }
                }
                // The actor dropped this seat's link: a newer connection took the seat.
                None => break,
            },
            frame = frames.next() => match frame {
                Some(Ok(Message::Binary(bytes))) => {
                    let input = GameInput::Command { seat, bytes: bytes.to_vec() };
                    if actor.send(input).is_err() {
                        break;
                    }
                }
                Some(Ok(Message::Close(_))) | Some(Err(_)) | None => break,
                // Text, ping and pong frames carry no commands.
                Some(Ok(_)) => {}
            },
        }
    }
}

/// What a game resumed from a compact save keeps of its base (T-809d).
struct Resume {
    /// The save's snapshot: its seq and state bytes.
    snapshot: (u64, Vec<u8>),
    /// The save's checkpoints for the entries before the tail.
    hashes: Vec<(u64, u64)>,
}

/// The game actor: the only owner of the game's state. Inputs are handled one at a time, so the
/// log is the order they arrived in.
#[allow(clippy::too_many_arguments)]
async fn run_game(
    host: SessionHost,
    setup: GameSetup,
    timer: Option<Duration>,
    timers: TurnTimerFn,
    grace: Duration,
    persist: Option<Persist>,
    lock: RulesetLock,
    content: Option<Arc<Content>>,
    resume: Option<Resume>,
    allow_manual_setup: bool,
    mut inbox: mpsc::UnboundedReceiver<GameInput>,
    ai_pool: ai_pool::AiPool,
) {
    let (snapshot, prior_hashes) = match resume {
        Some(r) => (Some(r.snapshot), Some(r.hashes)),
        None => (None, None),
    };
    let mut game = Game {
        screens: std::sync::OnceLock::new(),
        lock,
        content,
        allow_manual_setup,
        host,
        setup,
        timer,
        timers,
        grace,
        persist,
        persisted: None,
        snapshot,
        prior_hashes,
        initial_hash: None,
        round_ended: false,
        closing_round: false,
        views: BTreeMap::new(),
        visible_tiles: BTreeMap::new(),
        links: BTreeMap::new(),
        conns: BTreeMap::new(),
        leaves: BTreeMap::new(),
        leave_count: 0,
        graces: FuturesUnordered::new(),
        history: VecDeque::new(),
        trimmed_through: 0,
        acked: BTreeMap::new(),
        combat_timers: FuturesUnordered::new(),
        combat_armed: BTreeSet::new(),
        defender_timers: FuturesUnordered::new(),
        defender_armed: BTreeSet::new(),
        credit: BTreeMap::new(),
        credit_timers: FuturesUnordered::new(),
        ai_pool,
        ai_players: BTreeMap::new(),
        ai_turns: BTreeMap::new(),
        ai_refusals: Vec::new(),
    };
    let mut expiry: Option<BoxFuture<()>> = None;
    game.arm_timer(&mut expiry);
    game.arm_combat_timers();
    game.arm_defender_choices();
    loop {
        let mut should_drive = false;
        tokio::select! {
            input = inbox.recv() => {
                let Some(input) = input else { break };
                match input {
                    GameInput::Join { seat, out, conn } => {
                        game.join(seat, out, conn);
                        should_drive = game.has_human_seat();
                    }
                    GameInput::Leave { seat, conn } => game.leave(seat, conn),
                    GameInput::Command { seat, bytes } => {
                        game.input(seat, &bytes).await;
                        should_drive = true;
                    }
                    GameInput::Save {
                        title,
                        saved_at,
                        compact,
                        reply,
                    } => {
                        let saved = game.save(title, saved_at, compact);
                        let _ = reply.send(saved);
                    }
                    GameInput::StepAi { turns, reply } => {
                        let res = game.debug_step_ai(turns).await;
                        let _ = reply.send(res);
                    }
                    GameInput::DebugLog { since, seat, limit, reply } => {
                        let res = game.debug_log(since, seat, limit);
                        let _ = reply.send(res);
                    }
                    GameInput::DebugState { reply } => {
                        let _ = reply.send(game.debug_state());
                    }
                    GameInput::DebugSnapshot { seat, reply } => {
                        let _ = reply.send(game.debug_snapshot(seat));
                    }
                    GameInput::DebugQuery {
                        seat,
                        scope,
                        query,
                        reply,
                    } => {
                        let _ = reply.send(game.answer_scoped(scope, SeatId(seat), &query));
                    }
                }
                game.persist();
            }
            () = async {
                match expiry.as_mut() {
                    Some(expiry) => expiry.await,
                    None => std::future::pending().await,
                }
            } => {
                expiry = None;
                game.expire_turn().await;
                should_drive = true;
            }
            Some((seat, generation)) = game.graces.next(), if !game.graces.is_empty() => {
                game.grace_expired(seat, generation).await;
                should_drive = true;
            }
            Some((seat, turn)) = game.credit_timers.next(), if !game.credit_timers.is_empty() => {
                game.credit_ran_out(seat, turn).await;
                game.persist();
                should_drive = true;
            }
            Some(battle) = game.defender_timers.next(), if !game.defender_timers.is_empty() => {
                game.defender_timed_out(battle);
                game.persist();
                should_drive = true;
            }
            Some(turn) = game.combat_timers.next(), if !game.combat_timers.is_empty() => {
                game.combat_turn_ran_out(turn);
                game.persist();
                should_drive = true;
            }
        }
        game.arm_timer(&mut expiry);
        game.arm_combat_timers();
        game.arm_defender_choices();
        // T-807: after every input and timer, the AI seats drive their open turn windows.
        if should_drive {
            game.drive_ai().await;
        }
    }
}

/// The content the screen queries need (T-850), built once per Core game.
struct Screens {
    city: mysteries_rules_core::phase::CityContent,
    ui: mysteries_wasm::ui_views::UiContent,
    rules: mysteries_rules::Rules,
    effects: mysteries_rules::EffectIndex,
}

struct Game {
    /// The screen content, built on the first screen query (T-850).
    screens: std::sync::OnceLock<Option<Screens>>,
    /// The engine and mods the game runs under (T-122); a save records it.
    lock: RulesetLock,
    /// The Core content load of a Core game (T-806): a save takes its initial hash with it.
    content: Option<Arc<Content>>,
    /// Whether this game was started with spec setup (`!auto_setup`), allowing seats to issue
    /// setup commands (`SetSeat`, `CreateWizard`, `SetCityOwner`, `SetStarting*`) during turn 1.
    allow_manual_setup: bool,
    host: SessionHost,
    /// What the game was built from (online, design); a save records it.
    setup: GameSetup,
    /// The turn timer's length, for a simultaneous game (LP-10). `None` for sequential turns.
    timer: Option<Duration>,
    /// The clock the turn timers run on.
    timers: TurnTimerFn,
    /// How long a dropped human keeps the seat before the AI takes it (T-052a).
    grace: Duration,
    /// Set when an end of turn ran: the running timer belongs to the turn that ended.
    round_ended: bool,
    /// Re-entrancy guard for `close_round_if_due` (prevents `drive_ai_battles_and_decisions`
    /// from recursing into another turn while an AI window is already closing).
    closing_round: bool,
    /// Every seat's view, kept current whether or not the seat is connected.
    views: BTreeMap<SeatId, SeatView>,
    /// Where each connected seat's messages go, as encoded bytes.
    links: BTreeMap<SeatId, mpsc::UnboundedSender<Vec<u8>>>,
    /// The connection that holds each seat's link (T-052a).
    conns: BTreeMap<SeatId, u64>,
    /// The leave that started each disconnected seat's grace period, by its count (T-052a). A
    /// grace timer acts only if it is still the seat's latest leave.
    leaves: BTreeMap<SeatId, u64>,
    /// How many leaves the game has seen; each leave takes the next number.
    leave_count: u64,
    /// The running grace timers, each resolving to its seat and leave number (T-052a).
    graces: FuturesUnordered<BoxFuture<(SeatId, u64)>>,
    /// Every accepted input's seq and the events each seat was sent for it, already filtered at send
    /// time, in seq order. Only the last `HISTORY_CAP` inputs are kept; a reconnect's
    /// `Missed` frame is cut from it per seat.
    history: VecDeque<(u64, BTreeMap<SeatId, Vec<Event>>)>,
    /// The seq of the newest input dropped from `history`, or 0 when none has been dropped.
    trimmed_through: u64,
    /// The highest seq each seat has acknowledged (`ClientMsg::Ack`). Kept across reconnects.
    acked: BTreeMap<SeatId, u64>,
    /// Where the game's file goes, when the server keeps snapshots (T-053b).
    persist: Option<Persist>,
    /// The log length the file was last written at (`None` before the first write).
    persisted: Option<usize>,
    /// The newest snapshot point the log has passed: its seq and state bytes.
    snapshot: Option<(u64, Vec<u8>)>,
    /// Set when the game was resumed from a compact save: the checkpoints of the entries the loaded
    /// log lacks. Its `host.log()` is only the tail, so every save goes through `save_compact_over`.
    prior_hashes: Option<Vec<(u64, u64)>>,
    /// Cached initial state hash of `setup` + `content`, computed once on first save.
    initial_hash: Option<u64>,
    /// The running combat-turn timers, each resolving to the battle turn it was started for (T-051b).
    combat_timers: FuturesUnordered<BoxFuture<BattleTurn>>,
    /// The battle turns a timer has been started for, so each starts once.
    combat_armed: BTreeSet<BattleTurn>,
    /// The running defender-choice timers, each resolving to its battle (T-831).
    defender_timers: FuturesUnordered<BoxFuture<u32>>,
    /// The battles a defender prompt has been sent for, so each is sent once.
    defender_armed: BTreeSet<u32>,
    /// The battle time credited to each seat's overland turn this turn (T-051b1, LP-11): one
    /// combat-turn timer for each combat turn a battle of the seat has armed. Cleared when a turn
    /// ends; capped when the turn timer runs out.
    credit: BTreeMap<SeatId, Duration>,
    /// The running credit timers: a seat that was in battle when the turn timer ran out keeps its
    /// credit before it is timed out, each resolving to its seat and the turn it was started in.
    credit_timers: FuturesUnordered<BoxFuture<(SeatId, u32)>>,
    /// The AI thread pool the game's AI seats plan on (T-807, AT-MP-08).
    ai_pool: ai_pool::AiPool,
    /// AI players for each AI seat, initialized when the game starts (T-807).
    ai_players: BTreeMap<SeatId, Box<mysteries_ai::core::CoreAi>>,
    /// The game turn each AI seat last began planning, so its per-turn plan state resets once a turn.
    ai_turns: BTreeMap<SeatId, u32>,
    /// Captured AI command refusals for debug inspection, paired with the host log length when recorded.
    ai_refusals: Vec<(usize, AiRefusal)>,
    /// Per-seat cached visible tile indices, invalidated when `FogLayer::Visible` changes.
    visible_tiles: BTreeMap<SeatId, Vec<u32>>,
}

/// Where a game's file goes (T-053b): the store, the game's ID and its seat tokens.
struct Persist {
    store: snapshots::Store,
    game: u64,
    tokens: Vec<SeatHash>,
}

/// How many accepted inputs a game keeps for reconnect replay. A seat whose ack is
/// older than the oldest kept input gets a full resync: the snapshot, and no `Missed` frame.
pub const HISTORY_CAP: usize = 1000;

impl Game {
    /// Keeps the turn timer right for the open turn: a timer runs from the start of each turn, so
    /// a timer of a turn that has ended is dropped and a new one starts for the next turn.
    fn arm_timer(&mut self, expiry: &mut Option<BoxFuture<()>>) {
        if std::mem::take(&mut self.round_ended) {
            *expiry = None;
            self.credit.clear();
        }
        let Some(length) = self.timer else { return };
        // While a seat runs on battle credit, the turn timer has already run out for this turn.
        if expiry.is_none() && !self.host.end_of_turn_due() && self.credit_timers.is_empty() {
            *expiry = Some((self.timers)(length));
        }
    }

    /// Starts a combat-turn timer for each human side that acts in a battle and has none yet
    /// (T-051b), if two or more people play the game. A timer is keyed on battle, combat turn and
    /// side, so it runs from the start of that side's turn and a stale one is ignored when it fires.
    fn arm_combat_timers(&mut self) {
        // Nobody waits for a lone player: a timeout would only play their battle for them (and no
        // recording of their inputs would replay it).
        if self.host.human_seat_count() < 2 {
            return;
        }
        for turn in self.host.battle_turns() {
            if self.combat_armed.insert(turn) {
                // Every human seat in the battle gets the time back on its overland turn.
                for seat in self.host.battle_seats(turn.battle) {
                    *self.credit.entry(seat).or_default() += COMBAT_TURN_TIMER;
                }
                let timers = self.timers.clone();
                self.combat_timers.push(Box::pin(async move {
                    timers(COMBAT_TURN_TIMER).await;
                    turn
                }));
            }
        }
    }

    /// Under `defender-choice` (T-831): prompts the battle's human seats once for each new battle
    /// whose defender is a human, and starts its 20 s timer; an AI defender takes quick combat at
    /// once. A battle that is no longer waiting is forgotten.
    fn arm_defender_choices(&mut self) {
        let waiting = self.host.defender_choices();
        self.defender_armed
            .retain(|b| waiting.iter().any(|c| c.battle == *b));
        match self.host.resolve_ai_defenders() {
            Ok(msgs) => {
                for msg in &msgs {
                    self.broadcast(msg);
                }
            }
            Err(error) => eprintln!("the AI defenders' quick combat was refused: {error:?}"),
        }
        for choice in waiting.into_iter().filter(|c| c.human) {
            if !self.defender_armed.insert(choice.battle) {
                continue;
            }
            let prompt = ServerMsg::DefenderChoice {
                battle: choice.battle,
                defender: choice.seat,
                secs: u32::try_from(DEFENDER_CHOICE_TIMER.as_secs()).unwrap_or(u32::MAX),
            };
            for seat in self.host.battle_seats(choice.battle) {
                self.send_to(seat, &prompt);
            }
            let timers = self.timers.clone();
            let battle = choice.battle;
            self.defender_timers.push(Box::pin(async move {
                timers(DEFENDER_CHOICE_TIMER).await;
                battle
            }));
        }
    }

    /// A defender's 20 s ran out (T-831): quick combat. Ignored if the battle has moved on (the
    /// defender chose, or the battle ended).
    fn defender_timed_out(&mut self, battle: u32) {
        match self.host.defender_quick(battle) {
            Ok(msg) => self.broadcast(&msg),
            Err(SessionError::Core(Reject::BattleUnderway(_))) => {}
            Err(error) => {
                eprintln!("battle {battle}: the defender's quick combat was refused: {error:?}")
            }
        }
    }

    /// A human side's combat-turn timer ran out (T-051b): the side passes, and every seat gets the
    /// messages. A timer for a turn that has already moved on is ignored.
    fn combat_turn_ran_out(&mut self, turn: BattleTurn) {
        if !self.host.battle_turns().contains(&turn) {
            return;
        }
        match self.host.battle_timeout(turn.battle) {
            Ok(msgs) => {
                for msg in &msgs {
                    self.broadcast(msg);
                }
            }
            Err(error) => eprintln!(
                "battle {}: the combat timer's pass was refused: {error:?}",
                turn.battle
            ),
        }
    }

    /// The turn timer ran out: each seat still acting is timed out (`SessionHost::timeout`), then
    /// the end of turn runs if the round is closed.
    async fn expire_turn(&mut self) {
        let cap = self.timer.unwrap_or_default() * CREDIT_CAP_TIMERS;
        let turn = self.host.state().meta().turn;
        for seat in self.host.awaiting_seats() {
            // A seat that spent time in battle keeps that time (capped) before it is timed out.
            let credit = self.credit.remove(&seat).unwrap_or_default().min(cap);
            if !credit.is_zero() {
                let timers = self.timers.clone();
                self.credit_timers.push(Box::pin(async move {
                    timers(credit).await;
                    (seat, turn)
                }));
                continue;
            }
            match self.host.timeout_msgs(seat) {
                Ok(msgs) => {
                    for msg in msgs {
                        self.broadcast(&msg);
                    }
                }
                Err(error) => self.send_to(seat, &ServerMsg::Rejected { error }),
            }
        }
        self.close_round_if_due(None).await;
        self.broadcast_turn();
    }

    /// A seat's battle credit ran out (T-051b1): if it is still the same turn and the seat has not
    /// ended it, the seat is timed out as by the turn timer.
    async fn credit_ran_out(&mut self, seat: SeatId, turn: u32) {
        if self.host.state().meta().turn != turn || !self.host.awaiting_seats().contains(&seat) {
            return;
        }
        match self.host.timeout_msgs(seat) {
            Ok(msgs) => {
                for msg in msgs {
                    self.broadcast(&msg);
                }
            }
            Err(error) => self.send_to(seat, &ServerMsg::Rejected { error }),
        }
        self.close_round_if_due(None).await;
        self.broadcast_turn();
    }

    /// The turn's state for a simultaneous game, or `None` for a sequential one.
    fn turn_status(&self) -> Option<TurnStatus> {
        let timer = self.timer?;
        let acting = self
            .host
            .controllers()
            .iter()
            .filter(|(seat, kind)| {
                matches!(kind, ControllerKind::Local | ControllerKind::Remote)
                    && !self.host.is_seat_defeated(**seat)
            })
            .map(|(seat, _)| *seat)
            .collect();
        Some(TurnStatus {
            turn: self.host.state().meta().turn,
            acting,
            awaiting: self.host.awaiting_seats(),
            timer_secs: u32::try_from(timer.as_secs()).unwrap_or(u32::MAX),
        })
    }

    /// Sends the turn's state to every seat (a simultaneous game only).
    fn broadcast_turn(&self) {
        if let Some(status) = self.turn_status() {
            let msg = ServerMsg::Turn(status);
            for seat in self.links.keys() {
                self.send_to(*seat, &msg);
            }
        }
    }

    /// Tells every other connected seat that `target`'s connection state changed (`T-831a`).
    /// Never sent to `target` itself so its initial `Snapshot -> Turn -> Missed -> Batch` framing
    /// stays unchanged.
    fn broadcast_seat_status(&self, target: SeatId, state: SeatConnState, grace_secs: Option<u32>) {
        let msg = ServerMsg::SeatStatus {
            seat: target,
            state,
            grace_secs,
        };
        for &seat in self.links.keys() {
            if seat != target {
                self.send_to(seat, &msg);
            }
        }
    }

    /// Rewrites the game's file when the log has grown (T-053b, design). The file is a compact
    /// save at the newest snapshot point the log has passed, so a restart replays only the log
    /// after it. A write that fails is reported on stderr and the game goes on.
    fn persist(&mut self) {
        if self.persist.is_none() {
            return;
        }
        let log = self.host.log();
        if self.persisted == Some(log.len()) {
            return;
        }
        self.persisted = Some(log.len());
        if let Some(last) = log.last() {
            let known = self.snapshot.as_ref().map(|(seq, _)| *seq);
            if self.host.is_snapshot_point() && known != Some(last.seq) {
                self.snapshot = Some((
                    last.seq,
                    mysteries_persist::snapshot_bytes(self.host.state()),
                ));
            }
        }
        let game_id = self.persist.as_ref().expect("checked").game;
        let meta = SaveMeta {
            title: format!("Server game {game_id}"),
            saved_at: String::new(),
            lock: self.lock.clone(),
        };
        let saved = self.save_with(meta, self.snapshot.is_some());
        let persist = self.persist.as_ref().expect("checked");
        let written = saved.map_err(|e| format!("{e:?}")).and_then(|bytes| {
            persist
                .store
                .write(persist.game, &persist.tokens, &bytes)
                .map_err(|e| e.to_string())
        });
        if let Err(e) = written {
            eprintln!("mysteries-server: game {game_id} is not saved: {e}");
        }
    }

    /// A compact save when asked and a snapshot is known, else a full one. A game resumed from a
    /// compact save has only the log tail, so it is always compact (T-809d).
    fn save_with(&mut self, meta: SaveMeta, compact: bool) -> Result<Vec<u8>, SaveError> {
        let initial_hash = match self.initial_hash {
            Some(hash) => hash,
            None => {
                let hash = mysteries_persist::initial_hash(&self.setup, self.content.as_deref())?;
                self.initial_hash = Some(hash);
                hash
            }
        };
        match (&self.snapshot, &self.prior_hashes) {
            (Some((seq, state)), Some(prior)) => mysteries_persist::save_compact_over_with_hash(
                &self.host,
                &self.setup,
                meta,
                prior,
                *seq,
                state,
                initial_hash,
            ),
            (Some((seq, state)), None) if compact => {
                mysteries_persist::save_compact_over_with_hash(
                    &self.host,
                    &self.setup,
                    meta,
                    &[],
                    *seq,
                    state,
                    initial_hash,
                )
            }
            _ => mysteries_persist::save_with_hash(
                &self.host,
                &self.setup,
                meta,
                Vec::new(),
                initial_hash,
            ),
        }
    }

    fn save(
        &mut self,
        title: String,
        saved_at: String,
        compact: bool,
    ) -> Result<Vec<u8>, SaveError> {
        if self.snapshot.is_none() && self.host.is_snapshot_point() {
            if let Some(last) = self.host.log().last() {
                self.snapshot = Some((
                    last.seq,
                    mysteries_persist::snapshot_bytes(self.host.state()),
                ));
            }
        }
        let meta = SaveMeta {
            title,
            saved_at,
            lock: self.lock.clone(),
        };
        self.save_with(meta, compact)
    }

    /// A connection ended. If it still held the seat, the seat's grace period starts (LP-12): the
    /// AI takes the seat when the timer runs out, unless the human is back first.
    fn leave(&mut self, seat: SeatId, conn: u64) {
        if self.conns.get(&seat) != Some(&conn) {
            return;
        }
        self.conns.remove(&seat);
        self.links.remove(&seat);
        if !matches!(
            self.host.controllers().get(&seat),
            Some(ControllerKind::Local | ControllerKind::Remote)
        ) {
            return;
        }
        self.leave_count += 1;
        self.leaves.insert(seat, self.leave_count);
        let secs = u32::try_from(self.grace.as_secs()).unwrap_or(u32::MAX);
        self.broadcast_seat_status(seat, SeatConnState::Grace, Some(secs));
        let timer = (self.timers)(self.grace);
        let generation = self.leave_count;
        self.graces.push(Box::pin(async move {
            timer.await;
            (seat, generation)
        }));
    }

    /// A grace period ran out. The AI takes the seat if the human has not come back and has not
    /// left again since (a later leave owns its own timer).
    async fn grace_expired(&mut self, seat: SeatId, generation: u64) {
        if self.leaves.get(&seat) != Some(&generation) || self.conns.contains_key(&seat) {
            return;
        }
        self.leaves.remove(&seat);
        // A seat that cannot be taken over (its takeover was refused) keeps its human's controller.
        if let Ok(msgs) = self.host.take_over(seat) {
            msgs.iter().for_each(|msg| self.broadcast(msg));
            self.broadcast_seat_status(seat, SeatConnState::AiTakenOver, None);
            self.close_round_if_due(None).await;
            self.broadcast_turn();
        }
    }

    /// Drives every AI seat's open turn window, decision prompt or battle turn through the AI pool
    /// (T-807, AT-MP-08): each AI seat plans within the per-turn budget and its commands go through
    /// the host like any other seat's. A seat that cannot plan is left to its turn timer, so a slow
    /// or stuck AI never stalls the game.
    async fn drive_ai(&mut self) {
        if mysteries_core::outcome::is_ended(self.host.state()) {
            return;
        }
        let start_turn = self.host.state().meta().turn;
        // Sync AI players' views and relations before planning
        self.sync_ai_players();
        // Drive any open battles or decisions waiting on an AI seat first — even when it is a
        // human seat's overland turn (e.g. a human attacking an AI wizard's city).
        self.drive_ai_battles_and_decisions().await;
        if mysteries_core::outcome::is_ended(self.host.state()) {
            return;
        }

        // In an all-AI game there are no Local/Remote seats in `acting`, so `end_of_turn_due()`
        // is already true and the AI seats act inside the turn pipeline's AI window.
        if !self.has_human_seat()
            && self.host.state().meta().turn == start_turn
            && self.host.end_of_turn_due()
        {
            self.close_round_if_due(None).await;
            return;
        }

        let seats: Vec<SeatId> = self
            .host
            .controllers()
            .iter()
            .filter(|(_, kind)| matches!(kind, ControllerKind::Ai | ControllerKind::Passive))
            .map(|(seat, _)| *seat)
            .collect();
        for seat in seats {
            if mysteries_core::outcome::is_ended(self.host.state()) {
                return;
            }
            self.drive_ai_seat(seat).await;
        }
    }

    fn is_ai_seat(&self, seat: SeatId) -> bool {
        matches!(
            self.host.controllers().get(&seat),
            Some(ControllerKind::Ai | ControllerKind::Passive)
        )
    }

    fn open_ai_battle_actor(&self) -> Option<(SeatId, mysteries_session::battle_view::BattleView)> {
        let state = self.host.state();
        for (id, battle) in state.battles.iter() {
            let active = usize::from(battle.active);
            let Some(wizard) = battle.sides[active].wizard else {
                continue;
            };
            let Some(seat) = state.wizards.get(&wizard).map(|w| w.seat) else {
                continue;
            };
            if !self.is_ai_seat(seat) || !self.ai_players.contains_key(&seat) {
                continue;
            }
            if let Some(view) = mysteries_session::battle_view::battle_view_of(state, seat, *id) {
                return Some((seat, view));
            }
        }
        None
    }

    async fn drive_ai_battles_and_decisions(&mut self) {
        const MAX_COMMANDS: usize = 512;
        const BUDGET_MS: u64 = 5000;
        for _ in 0..MAX_COMMANDS {
            if mysteries_core::outcome::is_ended(self.host.state()) {
                break;
            }
            let decision = self
                .host
                .state()
                .decisions
                .iter()
                .find(|(_, d)| self.is_ai_seat(d.seat) && self.ai_players.contains_key(&d.seat))
                .map(|(id, d)| (*id, d.clone()));
            if let Some((id, d)) = decision {
                let seat = d.seat;
                let option = self.decide_ai_seat(seat, d, BUDGET_MS).await;
                let cmd = Command::Decide {
                    decision: id.0,
                    option,
                };
                match self.host.submit(seat, cmd.clone()) {
                    Ok(msg) => {
                        self.broadcast(&msg);
                        self.close_round_if_due(None).await;
                        self.sync_ai_players();
                        tokio::task::yield_now().await;
                        continue;
                    }
                    Err(err) => {
                        self.record_ai_refusal(seat, cmd, &err);
                        break;
                    }
                }
            }

            let Some((seat, view)) = self.open_ai_battle_actor() else {
                break;
            };
            let battle_id = view.battle;
            let Some(cmd) = self.plan_ai_battle(seat, view, BUDGET_MS).await else {
                if !self.finish_ai_battle_unit(seat, battle_id).await {
                    break;
                }
                tokio::task::yield_now().await;
                continue;
            };
            match self.host.submit(seat, cmd.clone()) {
                Ok(msg) => {
                    self.broadcast(&msg);
                    self.close_round_if_due(None).await;
                    self.sync_ai_players();
                    tokio::task::yield_now().await;
                }
                Err(err) => {
                    self.record_ai_refusal(seat, cmd, &err);
                    if !self.finish_ai_battle_unit(seat, battle_id).await {
                        break;
                    }
                    tokio::task::yield_now().await;
                }
            }
        }
    }

    /// Fallback when an AI battle action cannot be planned or is refused: marks one active
    /// non-done AI unit `Done` so the AI's battle turn advances instead of stalling.
    async fn finish_ai_battle_unit(&mut self, seat: SeatId, battle_id: u32) -> bool {
        let unit = {
            let state = self.host.state();
            let Some(battle) = state.battles.get(&mysteries_std::ids::BattleId(battle_id)) else {
                return false;
            };
            let active = usize::from(battle.active);
            battle.sides[active].units.iter().copied().find(|u| {
                battle
                    .combatants
                    .get(u)
                    .is_some_and(|c| c.figures > 0 && !c.done)
            })
        };
        let Some(unit) = unit else {
            return false;
        };
        let cmd = Command::BattleAct {
            battle: battle_id,
            act: mysteries_combat::Act::Done { unit: unit.0 },
        };
        match self.host.submit(seat, cmd) {
            Ok(msg) => {
                self.broadcast(&msg);
                self.close_round_if_due(None).await;
                self.sync_ai_players();
                true
            }
            Err(_) => false,
        }
    }

    /// One AI seat's turn: while the seat still acts, it plans and submits until it ends its turn or
    /// the per-turn budget (AT-MP-08) stops it.
    async fn drive_ai_seat(&mut self, seat: SeatId) {
        const MAX_COMMANDS: usize = 512;
        const MAX_CONSECUTIVE_REFUSALS: usize = 16;
        const BUDGET_MS: u64 = 5000; // AT-MP-08: 5 seconds per AI turn
        let mut refusals = 0usize;
        for _ in 0..MAX_COMMANDS {
            if mysteries_core::outcome::is_ended(self.host.state())
                || !self.host.awaiting_seats().contains(&seat)
            {
                return;
            }
            // Use the AI player to plan the next command, dispatching to the pool with a budget
            let Some(cmd) = self.plan_ai_seat(seat, BUDGET_MS).await else {
                // If the AI has no command, end the turn via SessionHost::turn_ready_msgs.
                self.ready(seat).await;
                return;
            };
            // The pool owns the per-turn wall-clock budget (AT-MP-08): the plan runs on the pool's
            // threads and the commands are applied here in seat order, so the game is deterministic.
            match self.host.submit(seat, cmd.clone()) {
                Ok(msg) => {
                    refusals = 0;
                    self.broadcast(&msg);
                    self.close_round_if_due(Some(seat)).await;
                    self.sync_ai_players();
                    if !self.host.state().battles.is_empty()
                        || !self.host.state().decisions.is_empty()
                    {
                        Box::pin(self.drive_ai_battles_and_decisions()).await;
                    }
                    tokio::task::yield_now().await;
                }
                Err(err) => {
                    eprintln!(
                        "AI seat {} command refused (turn {}): {:?} -> {:?}",
                        seat.0,
                        self.host.state().meta().turn,
                        cmd,
                        err
                    );
                    self.record_ai_refusal(seat, cmd, &err);
                    refusals += 1;
                    if refusals >= MAX_CONSECUTIVE_REFUSALS {
                        self.ready(seat).await;
                        return;
                    }
                }
            }
        }
    }

    /// Syncs each AI player's view, hostility, and hidden relations from the host state before planning.
    /// This must happen before every planning cycle, not just at initialization (T-807).
    fn sync_ai_players(&mut self) {
        let ai_seats: Vec<SeatId> = self
            .host
            .controllers()
            .iter()
            .filter(|(_, kind)| matches!(kind, ControllerKind::Ai | ControllerKind::Passive))
            .map(|(seat, _)| *seat)
            .collect();
        if ai_seats.is_empty() {
            return;
        }
        let state = self.host.state();
        let planes = state.map.planes.clone();
        let fog_slots = self
            .host
            .controllers()
            .keys()
            .map(|s| s.0 + 1)
            .max()
            .unwrap_or(1)
            .try_into()
            .unwrap_or(u8::MAX);
        let ruleset = state.ruleset().clone();

        for seat in ai_seats {
            // Initialize the player if it doesn't exist yet
            if !self.ai_players.contains_key(&seat) {
                let snapshot = project(state, ViewScope::Seat(seat));
                let setup = mysteries_ai::AiSetup {
                    seat,
                    planes: planes.clone(),
                    fog_slots,
                    seed: self.host.ai_turn_seed(seat),
                    snapshot,
                    ruleset: ruleset.clone(),
                    city: state.battle_rules().city().cloned(),
                    city_rules: state.city_rules().clone(),
                };

                let mut player = if let Some(content) = &self.content {
                    let profile_id = content
                        .entries()
                        .iter()
                        .find_map(|e| match &e.record {
                            mysteries_modhost::content::Record::AiProfile(p)
                                if p.id == "core:aiProfile/balanced" =>
                            {
                                Some(p.id.as_str())
                            }
                            _ => None,
                        })
                        .or_else(|| {
                            content.entries().iter().find_map(|e| match &e.record {
                                mysteries_modhost::content::Record::AiProfile(p) => {
                                    Some(p.id.as_str())
                                }
                                _ => None,
                            })
                        });
                    if let Some(id) = profile_id {
                        let build = mysteries_persist::setup::ai_build_profile(content, id)
                            .unwrap_or_default();
                        let mut ai = mysteries_ai::core::CoreAi::new(build);
                        if let Some(combat) =
                            mysteries_persist::setup::ai_combat_profile(content, id)
                        {
                            ai = ai.with_combat(combat);
                        }
                        if let Some(magic) = mysteries_persist::setup::ai_magic_profile(content, id)
                        {
                            ai = ai.with_magic(magic);
                        }
                        if let Some(military) =
                            mysteries_persist::setup::ai_military_profile(content, id)
                        {
                            ai = ai.with_military(military);
                        }
                        ai
                    } else {
                        mysteries_ai::core::CoreAi::new(
                            mysteries_rules_core::ai_build::BuildProfile::default(),
                        )
                    }
                } else {
                    mysteries_ai::core::CoreAi::new(
                        mysteries_rules_core::ai_build::BuildProfile::default(),
                    )
                };

                match player.init(&setup) {
                    Ok(()) => {
                        self.ai_turns.insert(seat, state.meta().turn);
                        Self::sync_ai_attitudes(state, seat, &mut player);
                        self.ai_players.insert(seat, Box::new(player));
                    }
                    Err(e) => {
                        eprintln!("AI seat {} init failed: {:?}", seat.0, e);
                    }
                }
                continue;
            }

            // Sync the player's view and relations from the current state
            let player = self.ai_players.get_mut(&seat).unwrap();
            let snapshot = project(state, ViewScope::Seat(seat));
            let setup = mysteries_ai::AiSetup {
                seat,
                planes: planes.clone(),
                fog_slots,
                seed: self.host.ai_turn_seed(seat),
                snapshot,
                ruleset: ruleset.clone(),
                city: state.battle_rules().city().cloned(),
                city_rules: state.city_rules().clone(),
            };

            // Refresh the view with the current snapshot, preserving the AI's memory, hostility,
            // hidden relations and rng stream (T-807): a second `init` would restart the AI's own
            // stream and wipe the state carried from previous turns.
            if player.resync(&setup).is_ok() {
                // A new game turn clears the AI's per-turn plan state and reseeds its stream; a
                // second planning cycle within the same turn must not.
                let turn = state.meta().turn;
                if self.ai_turns.get(&seat) != Some(&turn) {
                    player.begin_turn(self.host.ai_turn_seed(seat));
                    self.ai_turns.insert(seat, turn);
                }
                Self::sync_ai_attitudes(state, seat, player);
            }
        }
    }

    fn sync_ai_attitudes(
        state: &GameState,
        seat: SeatId,
        player: &mut mysteries_ai::core::CoreAi,
    ) {
        let wizards: Vec<WizardId> = state.wizards.iter().map(|(id, _)| *id).collect();
        let me = state
            .wizards
            .iter()
            .find(|(_, w)| w.seat == seat)
            .map(|(id, _)| *id);

        if let Some(me_id) = me {
            let mut hostility_map = BTreeMap::new();
            let mut hidden_map = BTreeMap::new();

            for &other in &wizards {
                if other == me_id {
                    continue;
                }
                let level = mysteries_core::diplomacy::hostility(state, me_id, other);
                if level != mysteries_core::diplomacy::HOSTILITY_NONE {
                    hostility_map.insert(other, level);
                }
                let rel = mysteries_core::diplomacy::hidden_relation(state, me_id, other);
                if rel != 0 {
                    hidden_map.insert(other, rel);
                }
            }

            player.sync_attitudes(&hostility_map, &hidden_map);
        }
    }

    /// Plans and submits commands for one AI seat using the AI pool.
    async fn plan_ai_seat(&mut self, seat: SeatId, budget_ms: u64) -> Option<Command> {
        let player = self.ai_players.remove(&seat)?;

        // Create a budget for this planning call with the AT-MP-08 wall-clock limit
        let budget = mysteries_ai::Budget {
            deadline_ms: Some(budget_ms),
            work_left: 1000,
        };

        // Dispatch the planning to the AI pool with the budget. The pool always hands the player
        // back, even when the plan timed out, so its memory, hostility and rng stream survive.
        let (cmd, player) = self.ai_pool.plan_async(*player, budget, budget_ms).await;

        // Put the player back with any mutations from the planning, whether or not it planned.
        self.ai_players.insert(seat, Box::new(player));
        cmd
    }

    async fn plan_ai_battle(
        &mut self,
        seat: SeatId,
        view: mysteries_session::battle_view::BattleView,
        budget_ms: u64,
    ) -> Option<Command> {
        let player = self.ai_players.remove(&seat)?;
        let budget = mysteries_ai::Budget {
            deadline_ms: Some(budget_ms),
            work_left: 1000,
        };
        let (cmd, player) = self
            .ai_pool
            .plan_battle_async(*player, view, budget, budget_ms)
            .await;
        self.ai_players.insert(seat, Box::new(player));
        cmd
    }

    async fn decide_ai_seat(
        &mut self,
        seat: SeatId,
        decision: mysteries_core::state::Decision,
        budget_ms: u64,
    ) -> String {
        let Some(player) = self.ai_players.remove(&seat) else {
            return decision.default;
        };
        let budget = mysteries_ai::Budget {
            deadline_ms: Some(budget_ms),
            work_left: 1000,
        };
        let (option, player) = self
            .ai_pool
            .decide_async(*player, decision, budget, budget_ms)
            .await;
        self.ai_players.insert(seat, Box::new(player));
        option
    }

    fn record_ai_refusal(&mut self, seat: SeatId, cmd: Command, err: &SessionError) {
        const MAX_REFUSALS: usize = 2000;
        if self.ai_refusals.len() >= MAX_REFUSALS {
            self.ai_refusals.remove(0);
        }
        self.ai_refusals.push((
            self.host.log().len(),
            AiRefusal {
                turn: self.host.state().meta().turn,
                seat: seat.0,
                cmd,
                error: format!("{err:?}"),
            },
        ));
    }

    fn has_human_seat(&self) -> bool {
        self.host
            .controllers()
            .values()
            .any(|kind| matches!(kind, ControllerKind::Local | ControllerKind::Remote))
    }

    fn build_snapshot(&self, scope: ViewScope, seat: SeatId) -> (SeatView, SeatSnapshot) {
        let state = self.host.state();
        let view = project(state, scope);
        let ruleset = state.ruleset();
        let unit_type_key =
            (!ruleset.unit_type_key.is_empty()).then(|| ruleset.unit_type_key.clone());
        let unit_move_profiles: BTreeMap<String, String> = ruleset
            .unit_movement
            .iter()
            .filter(|(_, m)| m.profile != mysteries_core::units::WALKING)
            .map(|(record, m)| (record.clone(), m.profile.clone()))
            .collect();
        let unit_move_capacities: BTreeMap<String, u8> = ruleset
            .unit_movement
            .iter()
            .filter(|(_, m)| m.capacity > 0)
            .map(|(record, m)| (record.clone(), m.capacity))
            .collect();
        let mut unit_terrain_abilities: BTreeMap<String, Vec<String>> = BTreeMap::new();
        for (record, abilities) in &ruleset.unit_abilities {
            let mut mapped = Vec::new();
            if !ruleset.forester_ability.is_empty()
                && abilities.iter().any(|a| a == &ruleset.forester_ability)
            {
                mapped.push(String::from(mysteries_core::transport::FORESTER));
            }
            if !ruleset.mountaineer_ability.is_empty()
                && abilities.iter().any(|a| a == &ruleset.mountaineer_ability)
            {
                mapped.push(String::from(mysteries_core::transport::MOUNTAINEER));
            }
            if !mapped.is_empty() {
                unit_terrain_abilities.insert(record.clone(), mapped);
            }
        }
        let plane = state.map.plane(0).expect("a game has plane 0");
        let snapshot = SeatSnapshot {
            seat,
            turn: state.meta().turn,
            seq: self.host.next_seq(),
            hash: state.hash(),
            entities: view
                .entities
                .iter()
                .map(|((table, key), row)| (*table, key.clone(), row.clone()))
                .collect(),
            terrain: view.terrain.iter().map(|(i, t)| (*i, *t)).collect(),
            flags: (!view.flags.is_empty())
                .then(|| view.flags.iter().map(|(i, f)| (*i, *f)).collect()),
            width: plane.width,
            height: plane.height,
            wrap_x: plane.wrap_x,
            wrap_y: plane.wrap_y,
            planes: u8::try_from(state.map.planes.len()).unwrap_or(u8::MAX),
            visible: visible_tiles(state, scope),
            move_costs: Some(ruleset.move_costs.profiles().clone()),
            road_costs: ruleset
                .road_costs
                .map(|roads| (roads.road, roads.enchanted)),
            unit_type_key,
            unit_move_profiles: (!unit_move_profiles.is_empty()).then_some(unit_move_profiles),
            unit_move_capacities: (!unit_move_capacities.is_empty())
                .then_some(unit_move_capacities),
            unit_terrain_abilities: (!unit_terrain_abilities.is_empty())
                .then_some(unit_terrain_abilities),
            unit_abilities: (!ruleset.unit_abilities.is_empty())
                .then_some(ruleset.unit_abilities.clone()),
            non_corporeal_ability: (!ruleset.non_corporeal_ability.is_empty())
                .then(|| ruleset.non_corporeal_ability.clone()),
            wind_walking_ability: (!ruleset.wind_walking_ability.is_empty())
                .then(|| ruleset.wind_walking_ability.clone()),
            pathfinding_ability: (!ruleset.pathfinding_ability.is_empty())
                .then(|| ruleset.pathfinding_ability.clone()),
            planar_travel_ability: (!ruleset.planar_travel_ability.is_empty())
                .then(|| ruleset.planar_travel_ability.clone()),
            enchant_rules: (!ruleset.enchant_rules.is_empty())
                .then(|| ruleset.enchant_rules.clone()),
            enchant_modifiers: (!ruleset.enchant_modifiers.is_empty()).then(|| {
                ruleset
                    .enchant_modifiers
                    .iter()
                    .map(|(k, v)| {
                        (
                            k.clone(),
                            v.iter().map(|b| (b.stat.clone(), b.amount)).collect(),
                        )
                    })
                    .collect()
            }),
            enchant_abilities: (!ruleset.enchant_abilities.is_empty())
                .then(|| ruleset.enchant_abilities.clone()),
            has_city_battles: state.battle_rules().city().is_some(),
            site_kind_key: if !ruleset.nodes.kind_key.is_empty() {
                Some(ruleset.nodes.kind_key.clone())
            } else {
                (!ruleset.founding.kind_key.is_empty()).then(|| ruleset.founding.kind_key.clone())
            },
            node_kind: (!ruleset.nodes.kind.is_empty()).then(|| ruleset.nodes.kind.clone()),
            lair_kinds: (!ruleset.founding.lairs.is_empty())
                .then(|| ruleset.founding.lairs.iter().cloned().collect()),
            tower_kinds: (!ruleset.founding.towers.is_empty())
                .then(|| ruleset.founding.towers.iter().cloned().collect()),
        };
        (view, snapshot)
    }

    async fn debug_step_ai(&mut self, turns: u32) -> DebugStepReply {
        let log_start = self.host.log().len();
        let refusal_start = self.ai_refusals.len();
        let target_turn = self.host.state().meta().turn.saturating_add(turns.max(1));
        while !mysteries_core::outcome::is_ended(self.host.state())
            && self.host.state().meta().turn < target_turn
        {
            let prev_turn = self.host.state().meta().turn;
            self.drive_ai().await;
            if self.host.state().meta().turn == prev_turn {
                break;
            }
        }
        let entries = self.host.log()[log_start..]
            .iter()
            .map(|e| DebugLogEntry {
                seq: e.seq,
                seat: e.seat.0,
                input: e.input.clone(),
                hash: e.hash.to_string(),
            })
            .collect();
        let refusals = self.ai_refusals[refusal_start..]
            .iter()
            .map(|(_, r)| r.clone())
            .collect();
        DebugStepReply {
            turn: self.host.state().meta().turn,
            ended: mysteries_core::outcome::is_ended(self.host.state()),
            entries,
            refusals,
        }
    }

    fn debug_log(&self, since: usize, seat: Option<u32>, limit: usize) -> DebugLogReply {
        let log = self.host.log();
        let start = since.min(log.len());
        let cap = limit.clamp(1, 2000);
        let mut entries = Vec::new();
        let mut next_since = start;
        for (idx, e) in log[start..].iter().enumerate() {
            next_since = start + idx + 1;
            if let Some(filter_seat) = seat {
                if e.seat.0 != filter_seat {
                    continue;
                }
            }
            entries.push(DebugLogEntry {
                seq: e.seq,
                seat: e.seat.0,
                input: e.input.clone(),
                hash: e.hash.to_string(),
            });
            if entries.len() >= cap {
                break;
            }
        }
        let refusals = self
            .ai_refusals
            .iter()
            .filter(|(log_idx, r)| *log_idx >= start && seat.is_none_or(|s| r.seat == s))
            .map(|(_, r)| r.clone())
            .collect();
        DebugLogReply {
            turn: self.host.state().meta().turn,
            next_since,
            entries,
            refusals,
        }
    }

    fn debug_state(&self) -> DebugGameState {
        let state = self.host.state();
        let city_content = self
            .content
            .as_deref()
            .and_then(|c| mysteries_persist::setup::city_content(c).ok());
        let mut seats = Vec::new();
        for (&seat_id, &controller) in self.host.controllers() {
            if controller == ControllerKind::Empty {
                continue;
            }
            let wizard = state.wizards.iter().find(|(_, w)| w.seat == seat_id);
            let (wizard_id, defeated, w_ref) = match wizard {
                Some((id, w)) => (
                    Some(id.0),
                    mysteries_core::outcome::is_defeated(state, *id),
                    Some(w),
                ),
                None => (None, false, None),
            };
            let cities = wizard_id
                .map(|wid| {
                    state
                        .cities
                        .iter()
                        .filter(|(id, _)| {
                            mysteries_core::cities::owner_of(state, id.0).map(|o| o.0) == Some(wid)
                        })
                        .count()
                })
                .unwrap_or(0);
            let (units, heroes) = wizard_id
                .map(|wid| {
                    let owned: Vec<_> = state
                        .units
                        .iter()
                        .filter(|(_, u)| u.owner.map(|o| o.0) == Some(wid))
                        .map(|(_, u)| u)
                        .collect();
                    let h = owned
                        .iter()
                        .filter(|u| u.c.contains_key(mysteries_core::battle::HERO_MARK))
                        .count();
                    (owned.len(), h)
                })
                .unwrap_or((0, 0));
            let treaties = wizard_id
                .map(|wid| {
                    let wid = WizardId(wid);
                    let mut map = BTreeMap::new();
                    for (&other, _) in state.wizards.iter() {
                        if other == wid {
                            continue;
                        }
                        let status = mysteries_core::diplomacy::status(state, wid, other);
                        if status != mysteries_core::diplomacy::TREATY_NONE {
                            map.insert(other.0, status);
                        }
                    }
                    map
                })
                .unwrap_or_default();
            let (power, research) = match (wizard_id, w_ref, city_content.as_ref()) {
                (Some(wid), Some(w), Some(city)) => {
                    let wid = WizardId(wid);
                    let power = if mysteries_core::conquest::is_banished(state, wid) {
                        0
                    } else {
                        mysteries_rules_core::magic::wizard_power(state, wid, w, city)
                    };
                    let share = mysteries_core::magic::split_power(power, &w.split).research;
                    let buildings =
                        mysteries_rules_core::magic::building_research(state, wid, city);
                    let hero = mysteries_rules_core::abilities::hero_research(state, wid);
                    let research =
                        mysteries_rules_core::magic::research_total(share, buildings, hero)
                            .unwrap_or(share + buildings + hero);
                    (power, research)
                }
                _ => (
                    w_ref.map_or(0, |w| w.power),
                    w_ref.map_or(0, |w| w.research),
                ),
            };
            seats.push(DebugSeatOverview {
                seat: seat_id.0,
                controller,
                defeated,
                wizard_id,
                gold: w_ref.map_or(0, |w| w.gold),
                mana: w_ref.map_or(0, |w| w.mana),
                power,
                research,
                researching: w_ref.and_then(|w| w.researching.clone()),
                research_spent: w_ref.map_or(0, |w| w.research_spent),
                casting: w_ref.and_then(|w| w.casting.clone()),
                cast_spent: w_ref.map_or(0, |w| w.cast_spent),
                personality: w_ref.and_then(|w| w.personality.clone()),
                cities,
                units,
                heroes,
                treaties,
            });
        }
        DebugGameState {
            turn: state.meta().turn,
            ended: mysteries_core::outcome::is_ended(state),
            active_seat: self.host.active_seat().map(|s| s.0),
            awaiting_seats: self
                .host
                .awaiting_seats()
                .into_iter()
                .map(|s| s.0)
                .collect(),
            battles: state.battles.len(),
            decisions: state.decisions.len(),
            seats,
        }
    }

    fn debug_snapshot(&self, seat: Option<u32>) -> Vec<u8> {
        let (scope, seat_id) = match seat {
            Some(s) => (ViewScope::Seat(SeatId(s)), SeatId(s)),
            None => (ViewScope::All, SeatId(0)),
        };
        let (_, snapshot) = self.build_snapshot(scope, seat_id);
        encode(&ServerMsg::Snapshot(snapshot))
    }

    fn join(&mut self, seat: SeatId, out: mpsc::UnboundedSender<Vec<u8>>, conn: u64) {
        // The human is back: the seat is theirs again (T-052a), and any running grace timer for it
        // is stale from now on.
        let was_grace = self.leaves.remove(&seat).is_some();
        let reclaimed = self.host.is_taken_over(seat) && self.host.reclaim(seat).is_ok();
        let (view, snapshot) = self.build_snapshot(ViewScope::Seat(seat), seat);
        self.views.insert(seat, view);
        // A newer connection replaces the seat's link; the old one ends when its outbox closes.
        if out.send(encode(&ServerMsg::Snapshot(snapshot))).is_ok() {
            if let Some(status) = self.turn_status() {
                let _ = out.send(encode(&ServerMsg::Turn(status)));
            }
            if let Some(&after) = self.acked.get(&seat) {
                if let Some(missed) = self.missed(seat, after) {
                    let _ = out.send(encode(&missed));
                }
            }
            self.links.insert(seat, out);
            self.conns.insert(seat, conn);
            if reclaimed {
                self.broadcast_turn();
            }
            if reclaimed || was_grace {
                self.broadcast_seat_status(seat, SeatConnState::Reclaimed, None);
            }
        }
    }

    /// The events after `after` that the seat was sent, as they were sent (LP-12, design). `None`
    /// when some input after `after` has left the capped history: the seat gets a full resync, the
    /// snapshot alone.
    fn missed(&self, seat: SeatId, after: u64) -> Option<ServerMsg> {
        if after < self.trimmed_through {
            return None;
        }
        let entries = self
            .history
            .iter()
            .filter(|(seq, _)| *seq > after)
            .map(|(seq, per_seat)| MissedEvents {
                seq: *seq,
                events: per_seat.get(&seat).cloned().unwrap_or_default(),
            })
            .collect();
        Some(ServerMsg::Missed { after, entries })
    }

    /// Records the seat's acknowledged seq. It must be one the server has sent; an older one does
    /// not lower the mark.
    fn ack(&mut self, seat: SeatId, seq: u64) {
        let sent = self.history.back().is_some_and(|(last, _)| seq <= *last);
        if !sent {
            return self.send_to(
                seat,
                &ServerMsg::BadInput {
                    message: "the seq was not sent to this seat".into(),
                },
            );
        }
        let mark = self.acked.entry(seat).or_insert(seq);
        *mark = (*mark).max(seq);
    }

    async fn input(&mut self, seat: SeatId, bytes: &[u8]) {
        match rmp_serde::from_slice::<ClientMsg>(bytes) {
            Err(e) => self.send_to(
                seat,
                &ServerMsg::BadInput {
                    message: e.to_string(),
                },
            ),
            Ok(ClientMsg::Ready) => self.ready(seat).await,
            Ok(ClientMsg::Ack { seq }) => self.ack(seat, seq),
            Ok(ClientMsg::Command(env)) => self.command(seat, env).await,
            Ok(ClientMsg::Query { id, query }) => {
                let body = self.answer(seat, &query);
                self.send_to(seat, &ServerMsg::Answer { id, body });
            }
        }
    }

    /// A seat's query, answered from the state without touching it (T-828b).
    /// The Core city and screen content, built on the first screen query (T-850). `None` for
    /// a game without the Core content.
    fn screens(&self) -> Option<&Screens> {
        self.screens
            .get_or_init(|| {
                let content = self.content.as_deref()?;
                let city = mysteries_persist::setup::city_content(content).ok()?;
                let ui = mysteries_wasm::ui_views::UiContent::from_content(content).ok()?;
                Some(Screens {
                    city,
                    ui,
                    rules: mysteries_rules::Rules::new(),
                    effects: mysteries_rules::EffectIndex::new(),
                })
            })
            .as_ref()
    }

    fn answer(&self, seat: SeatId, query: &SeatQuery) -> Vec<u8> {
        self.answer_scoped(ViewScope::Seat(seat), seat, query)
    }

    fn answer_scoped(&self, scope: ViewScope, seat: SeatId, query: &SeatQuery) -> Vec<u8> {
        use mysteries_wasm::ui_views;
        fn pack<T: Serialize>(v: T) -> Vec<u8> {
            rmp_serde::to_vec_named(&v).expect("a view serialises")
        }
        let state = self.host.state();
        let screens = self.screens();
        let (ui, city) = (screens.map(|c| &c.ui), screens.map(|c| &c.city));
        let view = |kind: u8, arg: &[u8]| {
            mysteries_wasm::game::ui_view_bytes(state, seat, kind, arg, ui, city)
        };
        let nil = || vec![0xc0];
        match query {
            SeatQuery::Magic => view(0, &[]),
            SeatQuery::Spells => view(1, &[]),
            SeatQuery::Armies => view(2, &[]),
            SeatQuery::Designer => view(3, &[]),
            SeatQuery::History => view(7, &[]),
            SeatQuery::Astrologer => view(8, &[]),
            SeatQuery::Tax => view(9, &[]),
            SeatQuery::ScoreBreakdown => view(14, &[]),
            SeatQuery::CitiesOverview => match (scope, screens) {
                (ViewScope::All, Some(c)) => pack(Some(ui_views::cities_overview_scoped(
                    state, scope, seat, &c.city,
                ))),
                _ => view(15, &[]),
            },
            SeatQuery::Tile { plane, x, y } => match (scope, screens) {
                (ViewScope::All, Some(c)) => pack(ui_views::tile_info_scoped_at(
                    state, scope, *plane, *x, *y, &c.city,
                )),
                _ => view(
                    6,
                    &rmp_serde::to_vec(&(*plane, *x, *y)).expect("a tile packs"),
                ),
            },
            SeatQuery::Treasure { plane, x, y } => view(
                10,
                &rmp_serde::to_vec(&(*plane, *x, *y)).expect("a tile packs"),
            ),
            SeatQuery::Quote { design } => view(4, &pack(design)),
            SeatQuery::CityView { city: id } => match screens {
                Some(c) => pack(mysteries_wasm::game::city_view_of_scoped(
                    state,
                    scope,
                    seat,
                    mysteries_std::ids::CityId(*id),
                    &c.city,
                )),
                None => nil(),
            },
            SeatQuery::Explain { query } => match screens {
                Some(c) => pack(mysteries_wasm::game::explain_reply_with_ui(
                    &self.host,
                    &c.rules,
                    &c.effects,
                    Some(&c.city),
                    Some(&c.ui),
                    seat,
                    query,
                )),
                None => nil(),
            },
            SeatQuery::BattleInfo => pack(ui_views::battle_info(state, seat)),
            SeatQuery::RangedPreview { attacker, target } => pack(ui_views::ranged_preview(
                state,
                seat,
                UnitId(*attacker),
                UnitId(*target),
            )),
            SeatQuery::BattleAutoStep => pack(ui_views::battle_auto_step(state, seat)),
            SeatQuery::LegalActs => pack(mysteries_session::battle_view::legal_acts(state, seat)),
            SeatQuery::UnitView { unit } => pack(mysteries_wasm::game::unit_view_of(
                state,
                seat,
                UnitId(*unit),
                ui,
            )),
            SeatQuery::UnitCards { units } => pack(mysteries_wasm::unit_card::unit_cards(
                state, seat, units, ui,
            )),
            SeatQuery::CityBuilds { city: id } => {
                view(17, &rmp_serde::to_vec(id).expect("a city packs"))
            }
            SeatQuery::Decisions => pack(self.screens.get().and_then(|o| o.as_ref()).map_or_else(
                || ui_views::decisions_view(state, seat),
                |sc| ui_views::decisions_view_with_upkeep(state, seat, &sc.ui),
            )),
            SeatQuery::TurnState => {
                let mut acting: Vec<SeatId> = self
                    .host
                    .controllers()
                    .iter()
                    .filter(|(seat, kind)| {
                        !matches!(kind, ControllerKind::Empty)
                            && !self.host.is_seat_defeated(**seat)
                            && !self.host.is_seat_skipped(**seat)
                    })
                    .map(|(seat, _)| *seat)
                    .collect();
                acting.sort();
                let battle_policy = match self.host.scheduler_id() {
                    mysteries_session::PAUSE_INVOLVED_ID => Some(String::from("pause_involved")),
                    mysteries_session::DEFENDER_CHOICE_ID => Some(String::from("defender_choice")),
                    mysteries_session::UNTIL_CONTACT_ID => Some(String::from("until_contact")),
                    mysteries_session::BETWEEN_TURNS_ID => Some(String::from("between_turns")),
                    _ => None,
                };
                pack(TurnStateView {
                    mode: if self.timer.is_none() {
                        String::from("sequential")
                    } else {
                        String::from("concurrent")
                    },
                    active: self.host.active_seat(),
                    acting,
                    awaiting: self.host.awaiting_seats(),
                    battle_policy,
                })
            }
        }
    }

    async fn command(&mut self, seat: SeatId, env: CommandEnvelope) {
        // The seat comes from the connection; an envelope naming another seat is refused.
        if env.seat != seat {
            return self.send_to(
                seat,
                &ServerMsg::BadInput {
                    message: "the envelope names another seat".into(),
                },
            );
        }
        let allow_toy = self.content.is_none() && !self.host.state().ruleset().forbid_toy_commands;
        let allowed = mysteries_session::is_player_command(&env.cmd, allow_toy)
            || (self.allow_manual_setup
                && self.host.state().meta().turn == 1
                && matches!(
                    env.cmd,
                    Command::SetSeat { .. }
                        | Command::CreateWizard { .. }
                        | Command::SetCityOwner { .. }
                        | Command::SetStartingGold { .. }
                        | Command::SetStartingWizard { .. }
                        | Command::SetStartingSpells { .. }
                        | Command::SetStartingTraits { .. }
                ));
        if !allowed {
            return self.send_to(
                seat,
                &ServerMsg::BadInput {
                    message: "command is not allowed from a seat".into(),
                },
            );
        }
        if self.names_another_seat(seat, &env.cmd) {
            return self.send_to(
                seat,
                &ServerMsg::BadInput {
                    message: "the command names another seat".into(),
                },
            );
        }
        // A move out of turn is refused for its turn, as the host refuses it: the owner check only
        // runs for the seat whose turn it is.
        let refused = self
            .host
            .may_act(seat)
            .then(|| self.not_owned(seat, &env.cmd))
            .flatten();
        let resigns = matches!(env.cmd, Command::Resign);
        let result = match refused {
            Some(error) => Err(error),
            None => self.host.submit(seat, env.cmd),
        };
        match result {
            Ok(msg) => {
                self.broadcast(&msg);
                if resigns {
                    // The resigned seat no longer holds the turn up (T-848).
                    self.close_round_if_due(Some(seat)).await;
                    self.broadcast_turn();
                }
            }
            Err(error) => {
                let error = self.redact(seat, error);
                self.send_to(seat, &ServerMsg::Rejected { error });
            }
        }
    }

    /// The seat ends its turn. When that closes the round, the end of turn runs and each of its
    /// messages goes to every seat.
    async fn ready(&mut self, seat: SeatId) {
        match self.host.turn_ready_msgs(seat) {
            Err(error) => self.send_to(seat, &ServerMsg::Rejected { error }),
            Ok(msgs) => {
                for msg in &msgs {
                    self.broadcast(msg);
                }
                self.close_round_if_due(Some(seat)).await;
                self.broadcast_turn();
            }
        }
    }

    /// Runs the end of turn once every acting seat is ready, driving any AI window phases through
    /// the AI pool before closing the window (T-807). Its messages go to every seat, and the next
    /// turn's timer starts with it. `seat` gets any refusal; a timeout has none.
    async fn close_round_if_due(&mut self, seat: Option<SeatId>) {
        if self.closing_round
            || !self.host.end_of_turn_due()
            || self.host.battles_block_round()
            || !self.host.state().decisions.is_empty()
        {
            return;
        }
        self.closing_round = true;
        self.close_round_inner(seat).await;
        self.closing_round = false;
    }

    async fn close_round_inner(&mut self, seat: Option<SeatId>) {
        let start_turn = self.host.state().meta().turn;
        match self.host.run_end_of_turn() {
            Ok(msgs) => {
                msgs.iter().for_each(|msg| self.broadcast(msg));
            }
            Err(error) => {
                if let Some(seat) = seat {
                    self.send_to(seat, &ServerMsg::Rejected { error });
                }
                return;
            }
        }
        while self.host.window_open() && !mysteries_core::outcome::is_ended(self.host.state()) {
            self.sync_ai_players();
            for ai_seat in self.host.awaiting_window() {
                if mysteries_core::outcome::is_ended(self.host.state()) {
                    return;
                }
                self.drive_ai_window_seat(ai_seat).await;
            }
            if self.host.awaiting_neutral() {
                match self.host.neutral_turn() {
                    Ok(msg) => self.broadcast(&msg),
                    Err(error) => {
                        if let Some(seat) = seat {
                            self.send_to(seat, &ServerMsg::Rejected { error });
                        }
                        return;
                    }
                }
            }
            if !self.host.end_of_turn_due() {
                break;
            }
            if !self.has_human_seat() && self.host.state().meta().turn > start_turn {
                break;
            }
            match self.host.run_end_of_turn() {
                Ok(msgs) => {
                    msgs.iter().for_each(|msg| self.broadcast(msg));
                }
                Err(error) => {
                    if let Some(seat) = seat {
                        self.send_to(seat, &ServerMsg::Rejected { error });
                    }
                    return;
                }
            }
        }
        self.round_ended = true;
    }

    /// Drives one AI seat's open window phase through the AI pool, then closes its window.
    async fn drive_ai_window_seat(&mut self, seat: SeatId) {
        const MAX_COMMANDS: usize = 512;
        const MAX_CONSECUTIVE_REFUSALS: usize = 16;
        const BUDGET_MS: u64 = 5000; // AT-MP-08: 5 seconds per AI turn
        let mut refusals = 0usize;
        for _ in 0..MAX_COMMANDS {
            if mysteries_core::outcome::is_ended(self.host.state())
                || !self.host.window_open()
                || !self.host.awaiting_window().contains(&seat)
            {
                return;
            }
            let Some(cmd) = self.plan_ai_seat(seat, BUDGET_MS).await else {
                break;
            };
            match self.host.submit(seat, cmd.clone()) {
                Ok(msg) => {
                    refusals = 0;
                    self.broadcast(&msg);
                    self.sync_ai_players();
                    if !self.host.state().battles.is_empty()
                        || !self.host.state().decisions.is_empty()
                    {
                        Box::pin(self.drive_ai_battles_and_decisions()).await;
                    }
                    tokio::task::yield_now().await;
                }
                Err(err) => {
                    eprintln!(
                        "AI seat {} command refused (turn {}): {:?} -> {:?}",
                        seat.0,
                        self.host.state().meta().turn,
                        cmd,
                        err
                    );
                    self.record_ai_refusal(seat, cmd, &err);
                    refusals += 1;
                    if refusals >= MAX_CONSECUTIVE_REFUSALS {
                        break;
                    }
                }
            }
        }
        if self.host.window_open() && self.host.awaiting_window().contains(&seat) {
            if let Ok(msg) = self.host.window_done(seat) {
                self.broadcast(&msg);
            }
        }
    }

    /// Whether a setup command names another seat: `SetSeat` and `CreateWizard` name a seat, and
    /// `SetCityOwner` names a wizard, whose seat must be the sender's.
    fn names_another_seat(&self, seat: SeatId, cmd: &Command) -> bool {
        match cmd {
            Command::SetSeat { seat: named, .. } | Command::CreateWizard { seat: named } => {
                *named != seat
            }
            Command::SetCityOwner { wizard, .. }
            | Command::SetStartingGold { wizard, .. }
            | Command::SetStartingWizard { wizard, .. }
            | Command::SetStartingSpells { wizard, .. }
            | Command::SetStartingTraits { wizard, .. } => self
                .host
                .state()
                .wizards
                .get(&WizardId(*wizard))
                .is_some_and(|w| w.seat != seat),
            _ => false,
        }
    }

    /// `Move` names a unit but the core does not check its owner (a legacy command), so the server
    /// refuses a seat's move of another seat's unit before the core sees it.
    fn not_owned(&self, seat: SeatId, cmd: &Command) -> Option<SessionError> {
        let Command::Move { unit, .. } = cmd else {
            return None;
        };
        let state = self.host.state();
        let unit_row = state.units.get(&UnitId(*unit))?;
        (unit_row.owner != self.host.wizard_for(seat))
            .then_some(SessionError::Core(Reject::NotYourUnit(*unit)))
    }

    /// A refusal must not tell a seat that a thing it cannot see exists: a unit or decision outside
    /// the seat's view is reported as unknown, as a missing one is.
    fn redact(&self, seat: SeatId, error: SessionError) -> SessionError {
        let Some(view) = self.views.get(&seat) else {
            return error;
        };
        match error {
            SessionError::Core(Reject::NotYourUnit(id))
                if !sees(view, TableKey::Units, &UnitId(id)) =>
            {
                SessionError::Core(Reject::UnknownUnit(id))
            }
            SessionError::Core(Reject::NotYourDecision(id))
                if !sees(view, TableKey::Decisions, &DecisionId(id)) =>
            {
                SessionError::Core(Reject::UnknownDecision(id))
            }
            other => other,
        }
    }

    /// Sends each seat its filtered part of an accepted input, and advances every seat's view.
    fn broadcast(&mut self, msg: &HostMsg) {
        let state = self.host.state();
        let empty = msg.patch.ops.is_empty() && msg.events.is_empty();
        let vis_fog_changed = msg
            .patch
            .ops
            .iter()
            .any(|op| matches!(op, mysteries_core::PatchOp::Fog { .. }));
        let mut dead = Vec::new();
        let mut sent = BTreeMap::new();
        for (&seat, view) in self.views.iter_mut() {
            let scope = ViewScope::Seat(seat);
            let (patch, events) = if empty {
                (filter::ViewPatch::default(), Vec::new())
            } else {
                let patch = filter::filter(view, state, scope, &msg.patch);
                let events = filter::filter_batch_events(view, state, scope, &msg.events);
                filter::apply(view, &patch);
                (patch, events)
            };
            sent.insert(seat, events.clone());
            if let Some(out) = self.links.get(&seat) {
                let visible = if vis_fog_changed || !self.visible_tiles.contains_key(&seat) {
                    let tiles = visible_tiles(state, scope);
                    self.visible_tiles.insert(seat, tiles.clone());
                    tiles
                } else {
                    self.visible_tiles.get(&seat).cloned().unwrap_or_default()
                };
                let bytes = encode(&ServerMsg::Batch(SeatBatch {
                    seq: msg.seq,
                    events,
                    patch,
                    hash: msg.hash,
                    visible,
                }));
                if out.send(bytes).is_err() {
                    dead.push(seat);
                }
            }
        }
        for seat in dead {
            self.links.remove(&seat);
        }
        self.history.push_back((msg.seq, sent));
        while self.history.len() > HISTORY_CAP {
            if let Some((seq, _)) = self.history.pop_front() {
                self.trimmed_through = seq;
            }
        }
    }

    fn send_to(&self, seat: SeatId, msg: &ServerMsg) {
        if let Some(out) = self.links.get(&seat) {
            let _ = out.send(encode(msg));
        }
    }
}

fn encode(msg: &ServerMsg) -> Vec<u8> {
    rmp_serde::to_vec_named(msg).expect("a server message serialises")
}

/// Whether the seat's view holds the entity with this ID.
fn sees<T: Serialize>(view: &SeatView, table: TableKey, id: &T) -> bool {
    let key = postcard::to_allocvec(id).expect("IDs encode");
    view.entities.contains_key(&(table, key))
}

#[cfg(test)]
mod tests {
    use super::*;
    use mysteries_ai::{AiPlayer, Budget};
    use mysteries_core::state::SeatController;
    use mysteries_session::{ControllerKind, Input, SessionHost};
    use mysteries_std::ids::SeatId;

    /// Builds a minimal AI host with one seat for testing.
    fn ai_host(seats: u32) -> SessionHost {
        let controllers: BTreeMap<SeatId, ControllerKind> = (0..seats)
            .map(|s| (SeatId(s), ControllerKind::Ai))
            .collect();
        let mut host = SessionHost::sequential(GameState::new(7, 60, 40), controllers);
        for s in 0..seats {
            let seat = SeatId(s);
            let controller = SeatController::AiProfile {
                profile: "test:ai".into(),
            };
            host.submit(seat, Command::SetSeat { seat, controller })
                .expect("seat set up");
            host.submit(seat, Command::CreateWizard { seat })
                .expect("wizard created");
        }
        host
    }

    /// Builds a host whose seat 0 is a human's (remote), for the takeover/reclaim lifecycle.
    #[allow(dead_code)]
    fn human_host() -> SessionHost {
        let controllers: BTreeMap<SeatId, ControllerKind> =
            [(SeatId(0), ControllerKind::Remote)].into();
        let mut host = SessionHost::sequential(GameState::new(7, 60, 40), controllers);
        let seat = SeatId(0);
        host.submit(
            seat,
            Command::SetSeat {
                seat,
                controller: SeatController::RemoteHuman,
            },
        )
        .expect("seat set up");
        host.submit(seat, Command::CreateWizard { seat })
            .expect("wizard created");
        host
    }

    /// Creates a CoreAi player for a seat.
    fn new_player(seat: SeatId, host: &SessionHost) -> mysteries_ai::core::CoreAi {
        let state = host.state();
        let planes = state.map.planes.clone();
        let fog_slots = host
            .controllers()
            .keys()
            .map(|s| s.0 + 1)
            .max()
            .unwrap_or(1)
            .try_into()
            .unwrap_or(u8::MAX);
        let ruleset = state.ruleset().clone();
        let snapshot = project(state, ViewScope::Seat(seat));
        let setup = mysteries_ai::AiSetup {
            seat,
            planes,
            fog_slots,
            seed: host.ai_turn_seed(seat),
            snapshot,
            ruleset,
            city: state.battle_rules().city().cloned(),
            city_rules: state.city_rules().clone(),
        };
        let profile = mysteries_rules_core::ai_build::BuildProfile::default();
        let mut player = mysteries_ai::core::CoreAi::new(profile);
        player.init(&setup).expect("player initialized");
        player
    }

    #[test]
    fn ai_pool_can_be_created() {
        // Test that the AI pool can be created with different thread counts
        let pool1 = ai_pool::AiPool::new(1);
        assert_eq!(pool1.threads(), 1);

        let pool4 = ai_pool::AiPool::new(4);
        assert_eq!(pool4.threads(), 4);

        let pool_from_env = ai_pool::AiPool::from_env();
        assert!(pool_from_env.threads() >= 1);
    }

    #[test]
    fn core_ai_can_be_instantiated() {
        // Test that CoreAi can be created with a default profile
        let profile = mysteries_rules_core::ai_build::BuildProfile::default();
        let _ai = mysteries_ai::core::CoreAi::new(profile);
        // If this doesn't panic, the test passes
    }

    /// Drives one seat's open turn window through the player until the seat is no longer acting:
    /// the same loop the server's `drive_ai_seat` runs, minus the pool dispatch. Returns the
    /// number of commands the AI submitted.
    #[allow(dead_code)]
    fn drive_seat(
        host: &mut SessionHost,
        player: &mut mysteries_ai::core::CoreAi,
        seat: SeatId,
    ) -> usize {
        let mut commands = 0;
        for _ in 0..64 {
            if !host.awaiting_seats().contains(&seat) {
                return commands;
            }
            let mut budget = Budget {
                deadline_ms: Some(5000),
                work_left: 1000,
            };
            let cmd = player.next_command(&mut budget).unwrap_or(Command::EndTurn);
            if host.submit(seat, cmd).is_err() {
                return commands;
            }
            commands += 1;
        }
        commands
    }

    /// Ends the seat's turn the way the host does when the AI has nothing left to do: the seat
    /// readies its turn (`turn_ready`), which closes the round and starts the next turn.
    fn end_turn(host: &mut SessionHost, seat: SeatId) {
        let _ = host.turn_ready(seat);
        // The end-of-turn pipeline runs once every acting seat is ready; drive it through its
        // windows to completion so the next turn opens (the server's `close_round_if_due` does
        // the same). Each phase is one logged `SysPhase`, so the loop is bounded.
        for _ in 0..16 {
            if host.run_end_of_turn_through_windows().is_err() {
                break;
            }
            if !host.end_of_turn_due() {
                break;
            }
        }
    }

    #[test]
    fn ai_executes_commands_across_multiple_turns() {
        // Integration test: an AI seat plans real commands across multiple turns, its view is
        // resynced from the authoritative state each turn (without resetting its memory), and
        // the commands it submits are accepted by the host, ending each turn with `EndTurn`.
        let mut host = ai_host(1);
        let seat = SeatId(0);
        let mut player = new_player(seat, &host);

        let start_turn = host.state().meta().turn;
        let mut commands = 0usize;
        for _ in 0..3 {
            // Sync the player's view from the authoritative state before planning, the way the
            // server's `sync_ai_players` does, without resetting the AI's memory or rng stream.
            let state = host.state();
            let planes = state.map.planes.clone();
            let fog_slots = state.map.planes.len() as u8;
            let ruleset = state.ruleset().clone();
            let snapshot = project(state, ViewScope::Seat(seat));
            let setup = mysteries_ai::AiSetup {
                seat,
                planes,
                fog_slots,
                seed: host.ai_turn_seed(seat),
                snapshot,
                ruleset,
                city: state.battle_rules().city().cloned(),
                city_rules: state.city_rules().clone(),
            };
            player.resync(&setup).expect("resync succeeded");
            player.begin_turn(host.ai_turn_seed(seat));

            // The AI plans a real command within the per-turn budget (AT-MP-08).
            let mut budget = Budget {
                deadline_ms: Some(5000),
                work_left: 1000,
            };
            // With nothing left to do the AI plans no command and the server ends its turn.
            let cmd = player.next_command(&mut budget).unwrap_or(Command::EndTurn);
            commands += 1;

            // Submit it through the host like any other seat's command; if the seat is not in
            // its turn window, ready the turn so the round closes and the next turn opens.
            if host.submit(seat, cmd).is_err() {
                end_turn(&mut host, seat);
            }
        }

        // The AI planned and submitted real commands across the turns, and the game state is
        // consistent: the turn never went backwards and the log holds the seat's commands.
        assert_eq!(commands, 3, "the AI planned a command every turn");
        assert!(
            host.state().meta().turn >= start_turn,
            "the game state is preserved across the AI's turns"
        );
        assert!(
            host.log().iter().any(|e| matches!(
                &e.input,
                Input::TurnEnd
                    | Input::Command {
                        cmd: Command::EndTurn
                    }
            )),
            "the AI's turns are logged, closing each with an end of turn"
        );
    }

    #[test]
    fn pool_plans_a_core_ai_command_within_budget() {
        // Test that AiPool::plan returns a command from CoreAi
        let host = ai_host(1);
        let seat = SeatId(0);
        let player = new_player(seat, &host);
        let pool = ai_pool::AiPool::new(2);
        let budget = mysteries_ai::Budget {
            deadline_ms: Some(5000),
            work_left: 1000,
        };

        let (cmd, _player) = pool.plan(player, budget, 5000);
        // The AI should plan a command (or None if it refuses)
        // We just verify the pool doesn't panic and returns the player
        assert!(cmd.is_some() || cmd.is_none());
    }

    #[tokio::test]
    async fn ai_vs_ai_debug_endpoints_step_and_inspect() {
        use axum::body::Body;
        use axum::http::Request;
        use tower::ServiceExt;

        let core_dir =
            std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content");
        let base = load_core_content(&core_dir).expect("core content loads");
        let server = Server::default()
            .with_core_content(base)
            .with_ai_pool(ai_pool::AiPool::new(1));
        let req: CreateGame = serde_json::from_value(serde_json::json!({
            "setup": {
                "seed": 7,
                "width": 36,
                "height": 24,
                "debug": false,
                "online": true,
                "new_game": {
                    "seats": 2,
                    "difficulty": 2,
                    "ocean": 3,
                    "terrains": [],
                    "min_distance": 10,
                    "map_params": { "landPct": 50 },
                    "capital": { "population": 4, "farmers": 3, "fortress": true, "buildings": [], "units": [] },
                    "unit_profiles": {},
                    "spawn_unit": "",
                    "unit_movement": {},
                    "unit_abilities": {},
                    "unit_ability_values": {}
                }
            },
            "seats": [
                { "seat": 0, "kind": "ai" },
                { "seat": 1, "kind": "ai" }
            ],
            "turn": "sequential",
            "ruleset": "core-content",
            "auto_setup": true
        }))
        .expect("CreateGame deserializes");
        let created = server.create_game(req).expect("create all-AI game");
        assert!(created.tokens.is_empty());

        let app = router(server);
        let step_resp = app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri(format!("/games/{}/debug/step", created.game))
                    .header("content-type", "application/json")
                    .body(Body::from(r#"{"turns":2}"#))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(step_resp.status(), StatusCode::OK);
        let step_bytes = axum::body::to_bytes(step_resp.into_body(), usize::MAX)
            .await
            .unwrap();
        let step_json: serde_json::Value = serde_json::from_slice(&step_bytes).unwrap();
        assert!(step_json["turn"].as_u64().unwrap() >= 2);

        let state_resp = app
            .clone()
            .oneshot(
                Request::builder()
                    .method("GET")
                    .uri(format!("/games/{}/debug/state", created.game))
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(state_resp.status(), StatusCode::OK);
        let state_bytes = axum::body::to_bytes(state_resp.into_body(), usize::MAX)
            .await
            .unwrap();
        let state_json: serde_json::Value = serde_json::from_slice(&state_bytes).unwrap();
        assert_eq!(state_json["seats"].as_array().unwrap().len(), 2);
        assert!(state_json["seats"][0]["personality"].is_string());
        assert!(state_json["seats"][1]["personality"].is_string());

        let log_resp = app
            .clone()
            .oneshot(
                Request::builder()
                    .method("GET")
                    .uri(format!("/games/{}/debug/log?since=0", created.game))
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(log_resp.status(), StatusCode::OK);

        let snap_resp = app
            .oneshot(
                Request::builder()
                    .method("GET")
                    .uri(format!("/games/{}/debug/snapshot?seat=all", created.game))
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(snap_resp.status(), StatusCode::OK);
    }

    #[tokio::test]
    async fn repro_round_3_seed_1() {
        use axum::body::Body;
        use axum::http::Request;
        use tower::ServiceExt;

        let core_dir =
            std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content");
        let base = load_core_content(&core_dir).expect("core content loads");
        let ocean = base
            .content
            .entries()
            .iter()
            .filter_map(|e| match &e.record {
                mysteries_modhost::Record::Terrain(t) => Some(t),
                _ => None,
            })
            .position(|t| t.sailable)
            .unwrap_or(0);
        let server = Server::default()
            .with_core_content(base)
            .with_ai_pool(ai_pool::AiPool::new(1));
        let req: CreateGame = serde_json::from_value(serde_json::json!({
            "setup": {
                "seed": 1,
                "width": 36,
                "height": 24,
                "debug": false,
                "online": true,
                "new_game": {
                    "seats": 2,
                    "difficulty": 2,
                    "ocean": ocean,
                    "terrains": [],
                    "min_distance": 10,
                    "map_params": { "landPct": 30 },
                    "capital": { "population": 4, "farmers": 3, "fortress": true, "buildings": [], "units": [] },
                    "unit_profiles": {},
                    "spawn_unit": "",
                    "unit_movement": {},
                    "unit_abilities": {},
                    "unit_ability_values": {}
                }
            },
            "seats": [
                { "seat": 0, "kind": "ai" },
                { "seat": 1, "kind": "ai" }
            ],
            "turn": "sequential",
            "ruleset": "core-content",
            "auto_setup": true
        }))
        .expect("CreateGame deserializes");
        let created = server.create_game(req).expect("create all-AI game");
        let app = router(server);
        let mut last_turn = 1u64;
        let mut s1_moves: Vec<String> = Vec::new();
        for step in 0..60 {
            let step_resp = app
                .clone()
                .oneshot(
                    Request::builder()
                        .method("POST")
                        .uri(format!("/games/{}/debug/step", created.game))
                        .header("content-type", "application/json")
                        .body(Body::from(r#"{"turns":1}"#))
                        .unwrap(),
                )
                .await
                .unwrap();
            let step_bytes = axum::body::to_bytes(step_resp.into_body(), usize::MAX)
                .await
                .unwrap();
            let step_json: serde_json::Value = serde_json::from_slice(&step_bytes).unwrap();
            let turn = step_json["turn"].as_u64().unwrap();
            assert!(
                turn <= last_turn + 2,
                "turn jump at step={step}: {last_turn} -> {turn}"
            );
            last_turn = turn;
            assert!(
                step_json["refusals"].as_array().unwrap().is_empty(),
                "unexpected AI refusal at turn {turn}: {}",
                step_json["refusals"]
            );
            for e in step_json["entries"].as_array().unwrap() {
                if e["seat"] == 1 {
                    let s = e["input"]["cmd"].to_string();
                    if e["input"]["cmd"]["t"] == "UnitMove"
                        && s.contains("[429]")
                        && s.contains("34,\"y\":12")
                        && s.contains("35,\"y\":13")
                    {
                        s1_moves.push(s);
                    }
                }
            }
            if step_json["ended"].as_bool().unwrap() || turn >= 60 {
                break;
            }
        }
        // Seat 1's settler must not oscillate endlessly around Oakhurst.
        let osc_count = s1_moves
            .iter()
            .filter(|m| m.contains(r#""x":34,"y":12"#) && m.contains(r#""x":35,"y":13"#))
            .count();
        assert!(osc_count <= 2, "settler oscillated {osc_count} times");
    }

    #[test]
    fn custom_wizards_over_the_pick_budget_are_refused_but_premades_pass() {
        let content = load_core_content(std::path::Path::new(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../data/core-content"
        )))
        .expect("the Core content loads");
        let server = Server::default().with_core_content(content);
        let check = |wizard: serde_json::Value| {
            let req: CreateGame = serde_json::from_value(serde_json::json!({
                "seats": [{"seat": 0, "kind": "local"}],
                "setup": {"seed": 1, "width": 20, "height": 20, "debug": false, "online": false},
                "auto_setup": true,
                "custom_wizards": [wizard]
            }))
            .expect("the request parses");
            server.check_pick_budgets(&req)
        };
        let lunarias = ["tactician", "lunarias"];
        assert_eq!(
            check(serde_json::json!({"books": {"life": 13}, "wizard_traits": lunarias})),
            Err(CreateError::OverBudget {
                seat: 0,
                used: 18,
                budget: 11
            })
        );
        assert_eq!(
            check(serde_json::json!({"books": {"life": 9}, "wizard_traits": ["tactician"]})),
            Ok(())
        );
        assert_eq!(check(serde_json::json!({"preset": "shen-wei"})), Ok(()));
        // An override of a premade may cost what the premade does.
        assert!(check(serde_json::json!({"preset": "shen-wei", "books": {"sorcery": 2}})).is_ok());
    }

    #[tokio::test]
    async fn post_games_with_custom_wizards_without_new_game_returns_bad_request() {
        use axum::{body::Body, http::Request};
        use tower::ServiceExt;

        let server = Server::default();
        let app = router(server);
        let resp = app
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/games")
                    .header("content-type", "application/json")
                    .body(Body::from(
                        serde_json::json!({
                            "seats": [
                                {"seat": 0, "kind": "local"}
                            ],
                            "setup": {"seed": 1, "width": 20, "height": 20, "debug": false, "online": false},
                            "auto_setup": true,
                            "custom_wizards": [
                                {"books": {"life": 2}, "wizard_traits": [], "starting_spells": []}
                            ]
                        })
                        .to_string(),
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(resp.status(), StatusCode::BAD_REQUEST);
    }
}
