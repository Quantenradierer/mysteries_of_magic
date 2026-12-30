//! AI client harness (architecture §8; T-098, design to design).
//!
//! An AI is a client of its seat's view. It holds a replica `GameState` built from the seat's
//! filtered snapshot and kept current by filtered patches (`mysteries_session::filter`), so it cannot
//! read an entity or tile its seat cannot see. It answers with the same commands a human sends.
//! What-if plans run on forks of the replica through the rules engine; a fork never writes back.
//!
//! The host (T-098a) owns the clock, the scheduler and the commands it applies. This crate counts
//! work units only: it never reads time.

#![cfg_attr(not(test), no_std)]

extern crate alloc;

pub mod battle;
pub mod core;
pub mod magic;
pub mod military;
#[cfg(feature = "std")]
pub mod parallel;
pub mod runner;

use alloc::collections::BTreeMap;
use alloc::string::String;
use alloc::vec::Vec;

use mysteries_core::state::{
    Battle, City, Decision, Enchantment, GameState, Item, Meta, Seat, SeatController, Site,
    TableKey, Unit, Wizard,
};
use mysteries_core::{Command, CommandEnvelope, Event, Outcome, Reject};
use mysteries_map::{FogLayer, LayerKey, MapState, PlaneDef};
use mysteries_session::battle_view::BattleView;
use mysteries_session::filter::{ViewOp, ViewPatch};
use mysteries_session::view::SeatView;
use mysteries_std::ids::{
    BattleId, CityId, DecisionId, EnchId, ItemId, SeatId, SiteId, UnitId, WizardId,
};
use mysteries_std::rng::Rng;

/// What the host gives an AI when it starts: its seat, the planes and fog slots of the game, and
/// the seat's filtered snapshot (`mysteries_session::view::project`).
#[derive(Clone, Debug)]
pub struct AiSetup {
    pub seat: SeatId,
    pub planes: Vec<PlaneDef>,
    /// Fog slots of the game: one per seat, at most 32.
    pub fog_slots: u8,
    /// The seed of the AI's own stream before the first turn; `begin_turn` replaces it.
    pub seed: u128,
    pub snapshot: SeatView,
    /// The ruleset the host runs with (wiring, never state): the AI's rules engine reads the build
    /// catalogue and the unit tables from it, so what-if commands answer as the core does.
    pub ruleset: mysteries_core::ruleset::Ruleset,
    /// The host's city battle constants (): the AI installs them on its replica so a
    /// Wall Crusher breach is legal there exactly as the core accepts it. `None` when the host
    /// runs without city battles.
    pub city: Option<mysteries_core::battle::CityBattle>,
    /// The host's city rules (farmers minimum / maximum including rebel suppression) so
    /// `CitySetFarmers` what-if checks match the core.
    pub city_rules: mysteries_core::cities::CityRules,
}

/// Why a view could not be built or advanced. A refused input changes nothing.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum AiError {
    /// The game has no plane to view.
    NoPlane,
    /// The map rejected the planes or the fog slots.
    Map(String),
    /// A row was not decodable as its table's type.
    BadRow(TableKey),
    /// The table is not part of a seat view.
    NotInView(TableKey),
}

/// The work and time an AI may spend on one planning call. The core never reads a clock: the
/// host checks `deadline_ms` against its own wall clock and stops calling (architecture §8).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Budget {
    pub deadline_ms: Option<u64>,
    pub work_left: u64,
}

impl Budget {
    /// Takes `work` units if that many are left. A refused spend takes nothing.
    pub fn spend(&mut self, work: u64) -> bool {
        if work > self.work_left {
            return false;
        }
        self.work_left -= work;
        true
    }

    pub fn exhausted(&self) -> bool {
        self.work_left == 0
    }
}

/// An AI's copy of what its seat knows: a replica `GameState` plus the AI's own seeded stream.
#[derive(Clone, Debug)]
pub struct AiView {
    seat: SeatId,
    state: GameState,
    turn: u32,
    rng: Rng,
}

impl AiView {
    /// Builds the view from the setup's snapshot.
    pub fn from_setup(setup: &AiSetup) -> Result<Self, AiError> {
        let first = setup.planes.first().ok_or(AiError::NoPlane)?;
        let mut state = GameState::new(0, first.width, first.height);
        *state.ruleset_mut() = setup.ruleset.clone();
        // The same rules the host runs, so what-if battle acts and casts answer as the core does
        // (design, T-094). Wiring only: nothing here is stored in a row.
        mysteries_rules_core::install(&mut state);
        // The host's city battle constants (): without them the replica refuses every
        // breach what-if, so a Wall Crusher stack can never plan a city attack.
        if let Some(city) = setup.city.clone() {
            mysteries_rules_core::combat::install_city_battles(&mut state, city);
        }
        *state.city_rules_mut() = setup.city_rules.clone();
        state.map = MapState::with_seats(setup.planes.clone(), setup.fog_slots)
            .map_err(|e| AiError::Map(alloc::format!("{e:?}")))?;
        state.seats.insert(
            setup.seat,
            Seat {
                controller: SeatController::AiProfile {
                    profile: String::new(),
                },
            },
        );
        let mut view = Self {
            seat: setup.seat,
            state,
            turn: 0,
            rng: Rng::from_seed(setup.seed),
        };
        for ((table, key), row) in &setup.snapshot.entities {
            let op = view.decode_op(&ViewOp::Put {
                table: *table,
                key: key.clone(),
                row: row.clone(),
            })?;
            view.apply_op(op);
        }
        for (index, value) in &setup.snapshot.terrain {
            let op = view.decode_op(&ViewOp::Tile {
                index: *index,
                value: Some(*value),
            })?;
            view.apply_op(op);
        }
        view.turn = view.state.meta().turn;
        Ok(view)
    }

    pub fn seat(&self) -> SeatId {
        self.seat
    }

    /// The replica state the rules engine reads. Nothing outside the seat's view is in it.
    pub fn state(&self) -> &GameState {
        &self.state
    }

    /// The latest turn any observed event carried.
    pub fn turn(&self) -> u32 {
        self.turn
    }

    pub(crate) fn set_turn(&mut self, turn: u32) {
        self.turn = turn;
    }

    /// The AI's own seeded stream: its choices draw from here, never from the core's streams.
    pub fn rng(&mut self) -> &mut Rng {
        &mut self.rng
    }

    /// Advances the view by one filtered patch and the events the seat may see. A refused patch
    /// changes nothing.
    pub fn observe(&mut self, events: &[Event], patch: &ViewPatch) -> Result<(), AiError> {
        if !patch.ops.is_empty() {
            let mut decoded = Vec::with_capacity(patch.ops.len());
            for op in &patch.ops {
                decoded.push(self.decode_op(op)?);
            }
            for op in decoded {
                self.apply_op(op);
            }
        }
        if let Some(turn) = events.iter().map(|e| e.turn).max() {
            self.turn = self.turn.max(turn);
        }
        Ok(())
    }

    /// A copy for what-if planning. Changes to the fork never reach this view.
    /// The fork registers the AI's own seat so what-if commands that open a decision for this seat
    /// (encounter prompts, raze-or-occupy) validate as they do on the host.
    pub fn fork(&self) -> Fork {
        let mut state = self.state.clone();
        state.seats.insert(
            self.seat,
            Seat {
                controller: SeatController::AiProfile {
                    profile: String::new(),
                },
            },
        );
        Fork {
            seat: self.seat,
            state,
        }
    }

    /// Read-only command validation against this view (zero state clone).
    pub fn check(&self, cmd: &Command) -> Result<(), Reject> {
        self.state.check_command(self.seat, cmd)
    }

    /// The outcome of one command on a fork of this view; this view is unchanged.
    pub fn what_if(&self, cmd: &Command) -> Result<Outcome, Reject> {
        self.fork().apply(cmd)
    }

    fn decode_op(&self, op: &ViewOp) -> Result<DecodedOp, AiError> {
        match op {
            ViewOp::Put { table, key, row } => match *table {
                TableKey::Wizards => Ok(DecodedOp::PutWizard(
                    de::<WizardId>(*table, key)?,
                    de::<Wizard>(*table, row)?,
                )),
                TableKey::Cities => Ok(DecodedOp::PutCity(
                    de::<CityId>(*table, key)?,
                    de::<City>(*table, row)?,
                )),
                TableKey::Units => Ok(DecodedOp::PutUnit(
                    de::<UnitId>(*table, key)?,
                    de::<Unit>(*table, row)?,
                )),
                TableKey::Battles => Ok(DecodedOp::PutBattle(
                    de::<BattleId>(*table, key)?,
                    de::<Battle>(*table, row)?,
                )),
                TableKey::Decisions => Ok(DecodedOp::PutDecision(
                    de::<DecisionId>(*table, key)?,
                    de::<Decision>(*table, row)?,
                )),
                TableKey::Sites => Ok(DecodedOp::PutSite(
                    de::<SiteId>(*table, key)?,
                    de::<Site>(*table, row)?,
                )),
                TableKey::Items => Ok(DecodedOp::PutItem(
                    de::<ItemId>(*table, key)?,
                    de::<Item>(*table, row)?,
                )),
                TableKey::Enchantments => Ok(DecodedOp::PutEnchantment(
                    de::<EnchId>(*table, key)?,
                    de::<Enchantment>(*table, row)?,
                )),
                TableKey::Meta => {
                    let _ = key;
                    Ok(DecodedOp::PutMeta(de::<Meta>(*table, row)?))
                }
                _ => Err(AiError::NotInView(*table)),
            },
            ViewOp::Remove { table, key } => match *table {
                TableKey::Wizards => Ok(DecodedOp::RemoveWizard(de::<WizardId>(*table, key)?)),
                TableKey::Cities => Ok(DecodedOp::RemoveCity(de::<CityId>(*table, key)?)),
                TableKey::Units => Ok(DecodedOp::RemoveUnit(de::<UnitId>(*table, key)?)),
                TableKey::Battles => Ok(DecodedOp::RemoveBattle(de::<BattleId>(*table, key)?)),
                TableKey::Decisions => {
                    Ok(DecodedOp::RemoveDecision(de::<DecisionId>(*table, key)?))
                }
                TableKey::Sites => Ok(DecodedOp::RemoveSite(de::<SiteId>(*table, key)?)),
                TableKey::Items => Ok(DecodedOp::RemoveItem(de::<ItemId>(*table, key)?)),
                TableKey::Enchantments => {
                    Ok(DecodedOp::RemoveEnchantment(de::<EnchId>(*table, key)?))
                }
                TableKey::Meta => Ok(DecodedOp::RemoveMeta),
                _ => Err(AiError::NotInView(*table)),
            },
            ViewOp::Tile { index, value } => {
                let seat =
                    u8::try_from(self.seat.0).map_err(|_| AiError::NotInView(TableKey::Units))?;
                if self.state.map.get(LayerKey::Terrain, *index).is_none()
                    || self
                        .state
                        .map
                        .fog(FogLayer::Explored, seat, *index)
                        .is_none()
                {
                    return Err(AiError::Map("OutOfBounds".into()));
                }
                Ok(DecodedOp::Tile(seat, *index, *value))
            }
            ViewOp::TileFlags { index, value } => {
                if self.state.map.get(LayerKey::Flags, *index).is_none() {
                    return Err(AiError::Map("OutOfBounds".into()));
                }
                Ok(DecodedOp::TileFlags(*index, *value))
            }
        }
    }

    fn apply_op(&mut self, op: DecodedOp) {
        match op {
            DecodedOp::PutWizard(k, v) => {
                self.state.wizards.insert(k, v);
            }
            DecodedOp::PutCity(k, v) => {
                self.state.cities.insert(k, v);
            }
            DecodedOp::PutUnit(k, v) => {
                self.state.units.insert(k, v);
            }
            DecodedOp::PutBattle(k, v) => {
                self.state.battles.insert(k, v);
            }
            DecodedOp::PutDecision(k, v) => {
                self.state.decisions.insert(k, v);
            }
            DecodedOp::PutSite(k, v) => {
                self.state.sites.insert(k, v);
            }
            DecodedOp::PutItem(k, v) => {
                self.state.items.insert(k, v);
            }
            DecodedOp::PutEnchantment(k, v) => {
                self.state.enchantments.insert(k, v);
            }
            DecodedOp::PutMeta(v) => {
                self.state.meta.insert((), v);
            }
            DecodedOp::RemoveWizard(k) => {
                self.state.wizards.remove(&k);
            }
            DecodedOp::RemoveCity(k) => {
                self.state.cities.remove(&k);
            }
            DecodedOp::RemoveUnit(k) => {
                self.state.units.remove(&k);
            }
            DecodedOp::RemoveBattle(k) => {
                self.state.battles.remove(&k);
            }
            DecodedOp::RemoveDecision(k) => {
                self.state.decisions.remove(&k);
            }
            DecodedOp::RemoveSite(k) => {
                self.state.sites.remove(&k);
            }
            DecodedOp::RemoveItem(k) => {
                self.state.items.remove(&k);
            }
            DecodedOp::RemoveEnchantment(k) => {
                self.state.enchantments.remove(&k);
            }
            DecodedOp::RemoveMeta => {
                self.state.meta.remove(&());
            }
            DecodedOp::Tile(seat, index, value) => {
                let (terrain, explored) = match value {
                    Some(v) => (v, 1),
                    None => (0, 0),
                };
                let _ = self.state.map.write(LayerKey::Terrain, index, terrain);
                let _ = self
                    .state
                    .map
                    .write_fog(FogLayer::Explored, seat, index, explored);
            }
            DecodedOp::TileFlags(index, value) => {
                let _ = self
                    .state
                    .map
                    .write(LayerKey::Flags, index, value.unwrap_or(0));
            }
        }
    }
}

enum DecodedOp {
    PutWizard(WizardId, Wizard),
    PutCity(CityId, City),
    PutUnit(UnitId, Unit),
    PutBattle(BattleId, Battle),
    PutDecision(DecisionId, Decision),
    PutSite(SiteId, Site),
    PutItem(ItemId, Item),
    PutEnchantment(EnchId, Enchantment),
    PutMeta(Meta),
    RemoveWizard(WizardId),
    RemoveCity(CityId),
    RemoveUnit(UnitId),
    RemoveBattle(BattleId),
    RemoveDecision(DecisionId),
    RemoveSite(SiteId),
    RemoveItem(ItemId),
    RemoveEnchantment(EnchId),
    RemoveMeta,
    Tile(u8, u32, Option<u32>),
    TileFlags(u32, Option<u32>),
}

/// A what-if copy of a view. Commands run through the rules engine here and nowhere else.
#[derive(Clone, Debug)]
pub struct Fork {
    seat: SeatId,
    state: GameState,
}

impl Fork {
    pub fn apply(&mut self, cmd: &Command) -> Result<Outcome, Reject> {
        let env = CommandEnvelope {
            seq: 0,
            seat: self.seat,
            turn: self.state.meta().turn,
            client_ref: None,
            cmd: cmd.clone(),
        };
        self.state.apply_envelope_unhashed(&env)
    }

    pub fn state(&self) -> &GameState {
        &self.state
    }
}

/// The AI interface (architecture §8). The host drives it: it applies each returned command and
/// feeds the result back before asking for the next.
pub trait AiPlayer {
    fn id(&self) -> &'static str;
    /// Starts the AI's view from the setup's snapshot.
    fn init(&mut self, setup: &AiSetup) -> Result<(), AiError>;
    /// Advances the view by the filtered patch and the events the seat may see.
    fn observe(&mut self, events: &[Event], patch: &ViewPatch) -> Result<(), AiError>;
    /// Starts a turn with the host's seed for it; the AI's own stream restarts from it.
    fn begin_turn(&mut self, turn_seed: u128);
    /// The next command this seat sends, or `None` when its turn is finished.
    fn next_command(&mut self, budget: &mut Budget) -> Option<Command>;
    /// An answer to one of the seat's decisions. Must be one of its options.
    fn decide(&mut self, d: &Decision, budget: &mut Budget) -> String;
    /// The next battle command for this seat, or `None` when it has nothing to do.
    fn next_battle_action(&mut self, v: &BattleView, budget: &mut Budget) -> Option<Command>;
    /// Updates this AI wizard's own hostility levels and hidden relations toward other wizards
    /// (T-100, T-100b). Only the seat's own entries are passed — never another wizard's hidden state.
    fn sync_attitudes(
        &mut self,
        _hostility: &BTreeMap<WizardId, u8>,
        _hidden: &BTreeMap<WizardId, i64>,
    ) {
    }
}

/// The reference AI: ends every turn at once and takes each decision's default. It is the
/// harness's own baseline; the core planners come in T-099 and later.
#[derive(Clone, Debug, Default)]
pub struct Passive {
    view: Option<AiView>,
}

impl Passive {
    pub fn view(&self) -> Option<&AiView> {
        self.view.as_ref()
    }

    pub fn view_mut(&mut self) -> Option<&mut AiView> {
        self.view.as_mut()
    }
}

impl AiPlayer for Passive {
    fn id(&self) -> &'static str {
        "passive"
    }

    fn init(&mut self, setup: &AiSetup) -> Result<(), AiError> {
        self.view = Some(AiView::from_setup(setup)?);
        Ok(())
    }

    fn observe(&mut self, events: &[Event], patch: &ViewPatch) -> Result<(), AiError> {
        match self.view.as_mut() {
            Some(view) => view.observe(events, patch),
            None => Err(AiError::NoPlane),
        }
    }

    fn begin_turn(&mut self, turn_seed: u128) {
        if let Some(view) = self.view.as_mut() {
            view.rng = Rng::from_seed(turn_seed);
        }
    }

    fn next_command(&mut self, _budget: &mut Budget) -> Option<Command> {
        None
    }

    fn decide(&mut self, d: &Decision, _budget: &mut Budget) -> String {
        d.default.clone()
    }

    fn next_battle_action(&mut self, _v: &BattleView, _budget: &mut Budget) -> Option<Command> {
        None
    }
}

fn de<T: serde::de::DeserializeOwned>(table: TableKey, bytes: &[u8]) -> Result<T, AiError> {
    postcard::from_bytes(bytes).map_err(|_| AiError::BadRow(table))
}
