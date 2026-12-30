//! Scenario runner for the acceptance tests (architecture §13). std and test-only: nothing
//! here is linked into the shipped core or the WASM build.

use std::collections::BTreeMap;
#[cfg(not(target_arch = "wasm32"))]
use std::fs;
#[cfg(not(target_arch = "wasm32"))]
use std::path::{Path, PathBuf};

use mysteries_core::debug::DebugOp;
use mysteries_core::move_costs;
use mysteries_core::options::{self, OptionValue};
use mysteries_core::ruleset::Ruleset;
use mysteries_core::state::SeatController;
use mysteries_core::{Command, EventKind, GameState};
use mysteries_map::MapState;
use mysteries_modhost::{
    apply_patches, build_content, load_mods, turn_pipeline_phases, Content, ModFiles, ModSource,
    Record, RulesetLock, TurnPhase,
};
use mysteries_persist::{initial_state, GameSetup, SaveMeta};
use mysteries_rules::Rules;
use mysteries_rules_core::mapgen::SliceGenerator;
use mysteries_rules_core::setup::{CapitalSpec, NewGame};
use mysteries_session::pipeline::{PhaseDef, TurnPipeline};
use mysteries_session::{ControllerKind, HostMsg, LogEntry, SessionHost};
use mysteries_std::ids::SeatId;
use semver::Version;

#[cfg(not(target_arch = "wasm32"))]
pub mod core_wizards;
pub mod data;
pub mod seeded;
pub mod stats;
pub mod suite;

pub use seeded::Rate;
pub use stats::StatQuery;

/// One registered scenario: the AT it tests, the requirement IDs it covers, and its body.
pub struct ScenarioDef {
    pub at: &'static str,
    pub covers: &'static [&'static str],
    pub run: fn(&mut Scenario),
}

impl ScenarioDef {
    /// Runs the body on a fresh scenario. Panics, naming the AT, when a check fails.
    pub fn execute(&self) {
        let mut scenario = Scenario::new(self.at);
        (self.run)(&mut scenario);
    }
}

/// Registers a scenario as a `const ScenarioDef`. The body gets `&mut Scenario` as `$s`.
#[macro_export]
macro_rules! scenario {
    ($name:ident, $at:literal, covers = [$($req:literal),* $(,)?], |$s:ident| $body:block) => {
        pub const $name: $crate::ScenarioDef = $crate::ScenarioDef {
            at: $at,
            covers: &[$($req),*],
            run: |$s: &mut $crate::Scenario| $body,
        };
    };
}

/// The builder a scenario body uses. Every check panics with the AT ID in the message.
pub struct Scenario {
    at: &'static str,
    /// The game before any input, its seat controllers and turn pipeline: what a replay starts from.
    start: Option<(GameState, BTreeMap<SeatId, ControllerKind>, TurnPipeline)>,
    host: Option<SessionHost>,
    content: Option<Content>,
    /// The ruleset a hand-built game uses instead of the empty default (see `with_ruleset`).
    ruleset: Option<Ruleset>,
    /// The stat rules checks evaluate against (`stats::test_rules`).
    rules: Rules,
    /// Whether `new_game` builds a debug game (`new_debug_game`).
    debug_game: bool,
    /// Skip pre-exploring the entire map in `new_ai_game` (for fog-of-war / scout tests).
    skip_ai_pre_explore: bool,
    /// Width and height of each plane that `new_game` builds (60 × 40 unless `map_size` ran).
    map_size: (u16, u16),
    /// Whether `new_game` adds a second, equal plane (`with_second_plane`).
    second_plane: bool,
    /// Edits made to the start state before the host takes it.
    start_edits: Vec<StartEdit>,
    /// Phases a scenario adds to the content's pipeline (`with_phase`).
    extra_phases: Vec<PhaseDef>,
}

/// A setup edit applied to the start state, in the order it was queued.
enum StartEdit {
    GameOption(String, OptionValue),
    StoredLayer(String),
    /// A free edit of the start state (`with_state_edit`).
    State(fn(&mut GameState)),
}

impl Scenario {
    pub fn new(at: &'static str) -> Self {
        Self {
            at,
            start: None,
            host: None,
            content: None,
            ruleset: None,
            rules: stats::test_rules(),
            debug_game: false,
            skip_ai_pre_explore: false,
            map_size: (60, 40),
            second_plane: false,
            start_edits: Vec::new(),
            extra_phases: Vec::new(),
        }
    }

    /// Adds a phase to the content's turn pipeline, just before `before` (T-099a: the Grand Vizier
    /// phase is not in the test pipeline, so the scenarios that need it ask for it). Call it before
    /// the game starts.
    pub fn with_phase(&mut self, id: &str, rule: &str, before: &str) -> &mut Self {
        self.extra_phases.push(PhaseDef {
            id: id.into(),
            rule: rule.into(),
            window: false,
            before: Some(before.into()),
            after: None,
        });
        self
    }

    /// Sets game-scoped option `id` on the start state (T-131b). The game reads it through the
    /// registry, so a option is on or off for the whole game.
    pub fn set_game_option(&mut self, id: &str, value: OptionValue) -> &mut Self {
        self.start_edits
            .push(StartEdit::GameOption(id.into(), value));
        self
    }

    /// Edits the start state with `edit` before the host takes it (T-101b): the capitals exist, no
    /// wizard owns them yet. The edit is part of the start state, so a replay starts from it too.
    pub fn with_state_edit(&mut self, edit: fn(&mut GameState)) -> &mut Self {
        self.start_edits.push(StartEdit::State(edit));
        self
    }

    /// Stores `profile`'s movement-cost layer on the start state, built from the terrain at the
    /// start, as map generation does with this option on (T-131b).
    pub fn store_move_layer(&mut self, profile: &str) -> &mut Self {
        self.start_edits
            .push(StartEdit::StoredLayer(profile.into()));
        self
    }

    /// Runs `body` twice on fresh scenarios, with registry flag `flag` on and then off (T-131b).
    /// `body` gets the flag's value; it sets up the game itself (content, `hotseat`, ...).
    pub fn flag_pair(&self, flag: &str, body: impl Fn(&mut Scenario, bool)) {
        if let Some(row) = options::find(flag) {
            assert!(
                matches!(row.default, OptionValue::Bool(_)),
                "{}: {flag} is not a switch",
                self.at
            );
        } else {
            assert!(
                flag.starts_with("core."),
                "{}: {flag} is not in the option registry",
                self.at
            );
        }
        for on in [true, false] {
            let mut run = Scenario::new(self.at);
            run.set_game_option(flag, OptionValue::Bool(on));
            body(&mut run, on);
        }
    }

    fn apply_start_edits(&self, state: &mut GameState) {
        for edit in &self.start_edits {
            match edit {
                StartEdit::GameOption(id, value) => {
                    options::set_game_option(state, id, value.clone());
                }
                StartEdit::StoredLayer(profile) => {
                    move_costs::store_current_layer(state, profile)
                        .unwrap_or_else(|e| panic!("{}: layer refused: {e:?}", self.at));
                }
                StartEdit::State(edit) => edit(state),
            }
        }
    }

    /// A debug game on a 60 × 40 plane with `seats` human seats, each with a wizard. The setup
    /// commands go through the host, so they are part of the log. The turn pipeline is the test
    /// content's, if `with_test_content` ran first; otherwise it is empty.
    pub fn hotseat(&mut self, seed: u64, seats: u8) -> &mut Self {
        let mut state = GameState::new_debug(seed, 60, 40);
        mysteries_rules_core::install(&mut state);
        state.map = MapState::with_seats(state.map.planes.clone(), seats)
            .unwrap_or_else(|e| panic!("{}: bad seat count: {e:?}", self.at));
        let controllers: BTreeMap<SeatId, ControllerKind> = (0..seats)
            .map(|s| (SeatId(s.into()), ControllerKind::Local))
            .collect();
        if let Some(content) = &self.content {
            *state.ruleset_mut() = content_ruleset(content);
            mysteries_rules_core::install_city_phases(&mut state, self.city_content());
            mysteries_rules_core::install_upkeep_phases(&mut state, self.upkeep_content());
            mysteries_rules_core::install_xp_phase(&mut state, self.xp_content());
            mysteries_rules_core::install_heal_phase(&mut state, self.heal_content());
            self.install_offers(&mut state);
            self.install_research(&mut state);
            self.install_pipeline_rules(&mut state);
        } else if let Some(ruleset) = &self.ruleset {
            *state.ruleset_mut() = ruleset.clone();
        }
        self.apply_start_edits(&mut state);
        let pipeline = self.content_pipeline();
        pipeline
            .check_rules(state.phase_rules())
            .unwrap_or_else(|e| panic!("{}: pipeline refused: {e:?}", self.at));
        self.start = Some((state.clone(), controllers.clone(), pipeline.clone()));
        let mut host = SessionHost::sequential(state, controllers).with_pipeline(pipeline);
        for s in 0..seats {
            let seat = SeatId(s.into());
            let setup = [
                Command::SetSeat {
                    seat,
                    controller: SeatController::LocalHuman,
                },
                Command::CreateWizard { seat },
            ];
            for cmd in setup {
                host.submit(seat, cmd)
                    .unwrap_or_else(|e| panic!("{}: setup refused: {e:?}", self.at));
            }
        }
        self.host = Some(host);
        self
    }

    /// A new game built by `mysteries_rules_core::setup::new_game` from test content (T-030c): a map
    /// of 60 × 40, one capital per seat from the test `startingCity` record, then each seat's
    /// wizard (`SetSeat`, `CreateWizard`) and each capital's owner (`SetCityOwner`), all as logged
    /// setup commands. Capital `i` is owned by the wizard of seat `i`. Call `with_test_content`
    /// first.
    /// Like `new_game`, but a debug game (`Meta.debug`), so debug commands such as `give_gold` and
    /// `SetUnitType` are accepted (T-066).
    pub fn new_debug_game(&mut self, seed: u64, seats: u8) -> &mut Self {
        self.debug_game = true;
        self.new_game(seed, seats)
    }

    /// The plane size `new_game` and `new_ai_game` build, for the large-map checks (T-118).
    /// Call it before them.
    pub fn map_size(&mut self, width: u16, height: u16) -> &mut Self {
        self.map_size = (width, height);
        self
    }

    /// Adds a second plane of the same size to the game `new_game` builds (the map generator makes
    /// one), for the 2 × W × H checks (T-118, AT-MP-08). The plane is copied from the first.
    pub fn with_second_plane(&mut self) -> &mut Self {
        self.second_plane = true;
        self
    }

    pub fn new_game(&mut self, seed: u64, seats: u8) -> &mut Self {
        self.start_game(seed, seats, None)
    }

    /// Like `new_game`, but every seat is an AI seat playing `profile` (T-099): the host's pipeline
    /// has an AI window after its first phase, and `take_host` hands the host to `mysteries_ai`'s runner.
    /// Every capital starts with `race` (the test capital record names none).
    pub fn without_pre_explore(&mut self) -> &mut Self {
        self.skip_ai_pre_explore = true;
        self
    }

    pub fn new_ai_game(&mut self, seed: u64, seats: u8, profile: &str, race: &str) -> &mut Self {
        self.debug_game = true;
        self.start_game(seed, seats, Some((profile, race)))
    }

    /// The host of the game, for a runner that drives it itself (`mysteries_ai::runner::AiGame`). The
    /// scenario keeps its start state, so `expect_identical_replay` still has a start.
    pub fn take_host(&mut self) -> SessionHost {
        self.host.take().expect("call new_game first")
    }

    fn start_game(&mut self, seed: u64, seats: u8, ai: Option<(&str, &str)>) -> &mut Self {
        let ai_profile = ai.map(|(profile, _)| profile);
        let at = self.at;
        let capital = self.capital_spec();
        // The map codes are the terrains' interned indices, the same codes
        // `content_ruleset` and the city catchment read. Land is in terrain.json order.
        let code = |id: &str| {
            u8::try_from(self.terrain_code(id))
                .unwrap_or_else(|_| panic!("{at}: terrain code of {id} does not fit a byte"))
        };
        let land_ids = [
            "test:terrain/plain",
            "test:terrain/forest",
            "test:terrain/mountain",
        ];
        let ocean = code("test:terrain/ocean");
        let generator = SliceGenerator::new(ocean, land_ids.iter().map(|id| code(id)).collect())
            .unwrap_or_else(|e| panic!("{at}: bad terrains: {e:?}"));
        let setup = NewGame {
            capital_races: Vec::new(),
            capital_planes: Vec::new(),
            seed,
            width: self.map_size.0,
            height: self.map_size.1,
            ocean,
            capitals: seats,
            min_distance: 10,
            map_params: serde_json::json!({ "width": self.map_size.0, "height": self.map_size.1 }),
            capital,
        };
        let mut state = mysteries_rules_core::setup::new_game_logged(
            &generator,
            &self.rules,
            &setup,
            self.debug_game,
        )
        .map(|(state, _)| state)
        .unwrap_or_else(|e| panic!("{at}: new game refused: {e:?}"));
        if self.second_plane {
            add_second_plane(&mut state, seats);
        }
        mysteries_rules_core::install(&mut state);
        *state.ruleset_mut() = content_ruleset(self.content());
        mysteries_rules_core::install_city_phases(&mut state, self.city_content());
        mysteries_rules_core::install_upkeep_phases(&mut state, self.upkeep_content());
        mysteries_rules_core::install_xp_phase(&mut state, self.xp_content());
        mysteries_rules_core::install_heal_phase(&mut state, self.heal_content());
        self.install_offers(&mut state);
        self.install_research(&mut state);
        self.install_pipeline_rules(&mut state);
        let cities: Vec<u32> = state.cities.iter().map(|(id, _)| id.0).collect();
        if let Some((_, race)) = ai {
            // Part of the start state, so a replay starts from it too.
            for city in &cities {
                state
                    .apply(&Command::Debug {
                        op: DebugOp::SetCityText {
                            city: *city,
                            key: mysteries_rules_core::world_mapgen::RACE_KEY.into(),
                            value: race.into(),
                        },
                    })
                    .unwrap_or_else(|e| panic!("{at}: capital race refused: {e:?}"));
            }
        }
        if ai.is_some() && !self.skip_ai_pre_explore {
            // The engine stamps vision for moving units only (no city sight yet), so an AI game
            // starts with the whole map explored: the planner needs terrain to pick city sites.
            // The slice generator's islands are too small to settle, so the world is all plains.
            let plain = self.terrain_code("test:terrain/plain");
            let planes = state.map.planes.clone();
            for plane in &planes {
                for y in 0..plane.height {
                    for x in 0..plane.width {
                        let tile = mysteries_map::TileRef {
                            plane: plane.id,
                            x,
                            y,
                        };
                        let index = state.map.index(tile).expect("a tile of the map");
                        state
                            .map
                            .write(mysteries_map::LayerKey::Terrain, index, plain)
                            .expect("a tile of the map");
                        for seat in 0..seats {
                            state
                                .map
                                .write_fog(mysteries_map::FogLayer::Explored, seat, index, 1)
                                .expect("a fog slot of the game");
                            state
                                .map
                                .write_fog(mysteries_map::FogLayer::Remembered, seat, index, plain)
                                .expect("a fog slot of the game");
                        }
                    }
                }
            }
        }
        let kind = if ai_profile.is_some() {
            ControllerKind::Ai
        } else {
            ControllerKind::Local
        };
        let controllers: BTreeMap<SeatId, ControllerKind> =
            (0..seats).map(|s| (SeatId(s.into()), kind)).collect();
        self.apply_start_edits(&mut state);
        let mut pipeline = self.content_pipeline();
        if ai_profile.is_some() {
            pipeline = self.ai_window_pipeline();
        }
        pipeline
            .check_rules(state.phase_rules())
            .unwrap_or_else(|e| panic!("{at}: pipeline refused: {e:?}"));
        self.start = Some((state.clone(), controllers.clone(), pipeline.clone()));
        let mut host = SessionHost::sequential(state, controllers).with_pipeline(pipeline);
        let mut wizards = Vec::new();
        for s in 0..seats {
            let seat = SeatId(s.into());
            let controller = match ai_profile {
                Some(profile) => SeatController::AiProfile {
                    profile: profile.into(),
                },
                None => SeatController::LocalHuman,
            };
            host.submit(seat, Command::SetSeat { seat, controller })
                .unwrap_or_else(|e| panic!("{at}: setup refused: {e:?}"));
            let msg = host
                .submit(seat, Command::CreateWizard { seat })
                .unwrap_or_else(|e| panic!("{at}: setup refused: {e:?}"));
            let wizard = msg.events.iter().find_map(|e| match e.kind {
                EventKind::WizardCreated { wizard, .. } => Some(wizard),
                _ => None,
            });
            wizards.push(wizard.unwrap_or_else(|| panic!("{at}: no wizard event")));
        }
        for (city, wizard) in cities.iter().zip(&wizards) {
            host.submit(
                SeatId(0),
                Command::SetCityOwner {
                    city: *city,
                    wizard: *wizard,
                },
            )
            .unwrap_or_else(|e| panic!("{at}: owner refused: {e:?}"));
        }
        self.host = Some(host);
        self
    }

    /// Loads `data/test-content` through the public loader, as any mod is loaded.
    pub fn with_test_content(&mut self) -> &mut Self {
        self.content = Some(load_test_content(None));
        self
    }

    /// Builds the game from `content` (a data scenario's mod, T-119a) instead of the test content.
    pub fn with_content(&mut self, content: Content) -> &mut Self {
        self.content = Some(content);
        self
    }

    /// Loads `data/test-content` with one more mod after it, as a data mod would be: `patch` is a
    /// patch file that changes the test records (AT-NFR-02).
    pub fn with_test_content_patch(&mut self, patch: &str) -> &mut Self {
        self.content = Some(load_test_content(Some(patch)));
        self
    }

    /// Sets the ruleset of a `hotseat` game built without test content: battle and move numbers
    /// for the combat scenarios. It is ignored when test content is loaded.
    pub fn with_ruleset(&mut self, ruleset: Ruleset) -> &mut Self {
        self.ruleset = Some(ruleset);
        self
    }

    /// A game built from a `GameSetup` (the save format's setup, T-025), with `seats` human seats
    /// and their wizards, as `hotseat` does. Its log replays from this start, so a save of it
    /// loads back (`save_and_reload`).
    pub fn setup_game(&mut self, setup: &GameSetup, seats: u8) -> &mut Self {
        let at = self.at;
        let state = initial_state(setup).unwrap_or_else(|e| panic!("{at}: setup refused: {e:?}"));
        let controllers: BTreeMap<SeatId, ControllerKind> = (0..seats)
            .map(|s| (SeatId(s.into()), ControllerKind::Local))
            .collect();
        self.start = Some((state.clone(), controllers.clone(), TurnPipeline::default()));
        let mut host = SessionHost::sequential(state, controllers);
        for s in 0..seats {
            let seat = SeatId(s.into());
            for cmd in [
                Command::SetSeat {
                    seat,
                    controller: SeatController::LocalHuman,
                },
                Command::CreateWizard { seat },
            ] {
                host.submit(seat, cmd)
                    .unwrap_or_else(|e| panic!("{at}: setup refused: {e:?}"));
            }
        }
        self.host = Some(host);
        self
    }

    /// Saves the game as `setup` describes it (mid-turn is fine), loads the bytes and checks the
    /// loaded game has the same log and state hash. The loaded game then carries on in place of
    /// the old one. Returns the save's size in bytes (SYS-01).
    pub fn save_and_reload(&mut self, setup: &GameSetup) -> usize {
        let at = self.at;
        let meta = SaveMeta {
            title: at.into(),
            saved_at: "2026-12-03T10:00:00Z".into(),
            lock: RulesetLock {
                engine: "0.0.1".into(),
                mods: Vec::new(),
                options: BTreeMap::new(),
            },
        };
        let bytes = mysteries_persist::save(self.host(), setup, meta)
            .unwrap_or_else(|e| panic!("{at}: save refused: {e:?}"));
        let loaded =
            mysteries_persist::load(&bytes).unwrap_or_else(|e| panic!("{at}: load refused: {e:?}"));
        assert_eq!(
            loaded.state().hash(),
            self.state().hash(),
            "{at}: loaded state differs from the saved state"
        );
        assert_eq!(loaded.log(), self.host().log(), "{at}: loaded log differs");
        self.host = Some(loaded);
        bytes.len()
    }

    /// Submits a debug command (`Command::Debug`) as `seat`. Panics if the host refuses it.
    pub fn debug(&mut self, seat: u8, op: DebugOp) -> HostMsg {
        self.submit(seat, Command::Debug { op })
    }

    /// Sets wizard `wizard`'s gold by `amount` through a debug command.
    pub fn give_gold(&mut self, seat: u8, wizard: u32, amount: i64) {
        self.debug(seat, DebugOp::GiveGold { wizard, amount });
    }

    /// The map code of a terrain record: its interned content index. The generator,
    /// `content_ruleset` and the city catchment all read this code. Call after `with_test_content`.
    pub fn terrain_code(&self, id: &str) -> u32 {
        u32::from(
            terrain_code_of(self.content(), id)
                .unwrap_or_else(|| panic!("{}: terrain {id} is not in the content", self.at)),
        )
    }

    /// Sets the terrain code of tile (`x`, `y`) of the test plane through a debug command.
    pub fn set_terrain(&mut self, seat: u8, x: u16, y: u16, terrain: u32) {
        self.debug(seat, DebugOp::SetTerrain { x, y, terrain });
    }

    /// Sets the special code of tile (`x`, `y`) of the test plane (T-067; 0 clears it). Codes are the
    /// special's content index plus one, as `city_content` reads them.
    pub fn set_special(&mut self, seat: u8, x: u16, y: u16, special: u32) {
        self.debug(seat, DebugOp::SetSpecial { x, y, special });
    }

    /// Makes the 21 squares of city `city`'s catchment (5 × 5 minus corners) plain, through debug
    /// commands (T-067). The test map is random, so a scenario that reads a city's size or growth
    /// first makes its catchment plain. Needs a debug game.
    pub fn plain_catchment(&mut self, seat: u8, city: u32) {
        self.set_catchment_terrain(seat, city, "test:terrain/plain");
    }

    /// Makes the 21 squares of city `city`'s catchment mountain, which yields no food, so an
    /// outpost there has no growth chance (T-068b). Needs a debug game.
    pub fn barren_catchment(&mut self, seat: u8, city: u32) {
        self.set_catchment_terrain(seat, city, "test:terrain/mountain");
    }

    /// Sets the 21 catchment squares of city `city` to terrain `id`, through debug commands.
    fn set_catchment_terrain(&mut self, seat: u8, city: u32, id: &str) {
        let row = self
            .state()
            .cities
            .get(&mysteries_std::ids::CityId(city))
            .expect("the city exists");
        let centre = mysteries_map::TileRef {
            plane: 0,
            x: row.x,
            y: row.y,
        };
        let mut squares = Vec::new();
        for dy in -2..=2i32 {
            for dx in -2..=2i32 {
                if dx.abs() == 2 && dy.abs() == 2 {
                    continue;
                }
                if let Some(t) = self.state().map.step(centre, dx, dy) {
                    squares.push(t);
                }
            }
        }
        let terrain = self.terrain_code(id);
        for t in squares {
            self.debug(
                seat,
                DebugOp::SetTerrain {
                    x: t.x,
                    y: t.y,
                    terrain,
                },
            );
        }
    }

    /// Sets one whole-number component of city `city` through a debug command (T-068).
    pub fn set_city_int(&mut self, seat: u8, city: u32, key: &str, value: i64) {
        self.debug(
            seat,
            DebugOp::SetCityInt {
                city,
                key: key.into(),
                value,
            },
        );
    }

    /// Adds a unit on tile (`x`, `y`) of the test plane through a debug command.
    pub fn add_unit(&mut self, seat: u8, x: u16, y: u16) {
        self.debug(seat, DebugOp::AddUnit { x, y });
    }

    /// Replaces RNG stream `name`/`key` with one seeded from `seed` through a debug command.
    pub fn set_rng_stream(&mut self, seat: u8, name: &str, key: u64, seed: u64) {
        self.debug(
            seat,
            DebugOp::SetRngStream {
                name: name.into(),
                key,
                seed,
            },
        );
    }

    pub fn at(&self) -> &'static str {
        self.at
    }

    pub fn rules(&self) -> &Rules {
        &self.rules
    }

    pub fn content(&self) -> &Content {
        self.content.as_ref().expect("call with_test_content first")
    }

    pub fn state(&self) -> &GameState {
        self.host().state()
    }

    /// Submits a command as `seat`. Panics if the host refuses it; returns the accepted message.
    pub fn submit(&mut self, seat: u8, cmd: Command) -> HostMsg {
        let at = self.at;
        self.host_mut()
            .submit(SeatId(seat.into()), cmd)
            .unwrap_or_else(|e| panic!("{at}: command refused: {e:?}"))
    }

    /// Submits a command that the host must refuse, and checks that it changed nothing.
    pub fn expect_refused(&mut self, seat: u8, cmd: Command) {
        let at = self.at;
        let before = self.state().hash();
        let log_len = self.host().log().len();
        if self.host_mut().submit(SeatId(seat.into()), cmd).is_ok() {
            panic!("{at}: command was accepted; expected a refusal");
        }
        assert_eq!(
            self.state().hash(),
            before,
            "{at}: refused command changed the state"
        );
        assert_eq!(
            self.host().log().len(),
            log_len,
            "{at}: refused command was logged"
        );
    }

    /// The seat has finished its actions for this turn (`TurnReady`).
    pub fn ready(&mut self, seat: u8) -> &mut Self {
        let at = self.at;
        self.host_mut()
            .turn_ready(SeatId(seat.into()))
            .unwrap_or_else(|e| panic!("{at}: turn_ready refused: {e:?}"));
        self
    }

    /// Runs the end-of-turn pipeline once every acting seat is ready.
    pub fn end_of_turn(&mut self) -> &mut Self {
        let at = self.at;
        if self.host().end_of_turn_due() {
            self.host_mut()
                .run_end_of_turn_through_windows()
                .unwrap_or_else(|e| panic!("{at}: end of turn refused: {e:?}"));
        }
        self
    }

    /// Checks an event in a message the host returned.
    pub fn expect_event(&self, msg: &HostMsg, what: &str, pred: impl Fn(&EventKind) -> bool) {
        assert!(
            msg.events.iter().any(|e| pred(&e.kind)),
            "{}: event check failed: {what}",
            self.at
        );
    }

    /// Checks a property of the current state.
    pub fn expect_state(&self, what: &str, pred: impl FnOnce(&GameState) -> bool) {
        assert!(
            pred(self.state()),
            "{}: state check failed: {what}",
            self.at
        );
    }

    /// The hash after each accepted input, in log order.
    pub fn hashes(&self) -> Vec<u64> {
        self.host()
            .log()
            .iter()
            .map(|e: &LogEntry| e.hash)
            .collect()
    }

    /// Replays the log from the start state. Every entry must be admitted and reproduce its
    /// recorded seq, seat, input and hash; the final state must match too.
    pub fn expect_identical_replay(&self) {
        let (start, controllers, pipeline) = self.start.clone().expect("call hotseat first");
        let log = self.host().log().to_vec();
        let replayed = SessionHost::replay_with(start, controllers, pipeline, &log)
            .unwrap_or_else(|e| panic!("{}: replay failed: {e:?}", self.at));
        assert_eq!(
            replayed.state().hash(),
            self.state().hash(),
            "{}: replayed state differs",
            self.at
        );
    }

    /// Runs the end of turn like `end_of_turn` and returns the events it raised, in order.
    pub fn end_turn_events(&mut self) -> Vec<EventKind> {
        let at = self.at;
        if !self.host().end_of_turn_due() {
            return Vec::new();
        }
        self.host_mut()
            .run_end_of_turn_through_windows()
            .unwrap_or_else(|e| panic!("{at}: end of turn refused: {e:?}"))
            .into_iter()
            .flat_map(|msg| msg.events.into_iter().map(|e| e.kind))
            .collect()
    }

    /// The city content the city phases read, built from content.
    pub fn city_content(&self) -> mysteries_rules_core::phase::CityContent {
        mysteries_persist::setup::city_content(self.content())
            .unwrap_or_else(|e| panic!("{}: {e}", self.at))
    }

    fn xp_content(&self) -> mysteries_rules_core::XpContent {
        mysteries_persist::setup::xp_content(self.content())
            .unwrap_or_else(|e| panic!("{}: {e}", self.at))
    }

    fn heal_content(&self) -> mysteries_rules_core::HealContent {
        mysteries_persist::setup::heal_content(self.content())
            .unwrap_or_else(|e| panic!("{}: {e}", self.at))
    }

    fn upkeep_content(&self) -> mysteries_rules_core::UpkeepContent {
        mysteries_persist::setup::upkeep_content(self.content())
            .unwrap_or_else(|e| panic!("{}: {e}", self.at))
    }

    /// Installs the offers phase (T-079) when the content has its constants; test content has
    /// none, so its pipelines do not name the phase and nothing is offered.
    fn install_offers(&self, state: &mut GameState) {
        mysteries_persist::setup::install_offers(state, self.content());
    }

    /// Installs the research and casting phases on `state` (T-154, design): the pipeline names
    /// them, so they must be registered before it runs.
    fn install_research(&self, state: &mut GameState) {
        mysteries_persist::setup::install_research(state, self.content())
            .unwrap_or_else(|e| panic!("{}: {e}", self.at));
    }

    /// The casting costs of the overland phase (T-186).
    pub fn casting_costs(&self) -> mysteries_rules_core::overland::CastCosts {
        mysteries_persist::setup::casting_costs(self.content())
            .unwrap_or_else(|e| panic!("{}: {e}", self.at))
    }

    /// The turn pipeline from the test content's `turnPipeline` records, or empty without content.
    fn content_pipeline(&self) -> TurnPipeline {
        let Some(content) = &self.content else {
            return TurnPipeline::default();
        };
        let input = turn_pipeline_phases(content);
        let def = |p: &TurnPhase| PhaseDef {
            id: p.id.clone(),
            rule: p.rule.clone(),
            window: p.window,
            before: p.before.clone(),
            after: p.after.clone(),
        };
        let base: Vec<PhaseDef> = input.base.iter().map(def).collect();
        let mut mods: Vec<PhaseDef> = input.mods.iter().map(def).collect();
        mods.extend(self.extra_phases.iter().cloned());
        let mut pipeline = TurnPipeline::build(&base, &mods)
            .unwrap_or_else(|e| panic!("{}: test content pipeline: {e:?}", self.at));
        // A window's neutral step (the Core pipeline's AI window, T-802).
        for phase in input.base.iter().chain(&input.mods) {
            if let Some(rule) = &phase.neutral {
                pipeline = pipeline
                    .with_neutral(&phase.id, rule)
                    .unwrap_or_else(|e| panic!("{}: neutral rule: {e:?}", self.at));
            }
        }
        pipeline
    }

    /// The content's pipeline with an AI window after its first phase (a pipeline may not open with
    /// a window, design note in `mysteries-ai`).
    fn ai_window_pipeline(&self) -> TurnPipeline {
        let content = self.content();
        let input = turn_pipeline_phases(content);
        let def = |p: &TurnPhase| PhaseDef {
            id: p.id.clone(),
            rule: p.rule.clone(),
            window: false,
            before: p.before.clone(),
            after: p.after.clone(),
        };
        let base: Vec<PhaseDef> = input.base.iter().map(def).collect();
        let first = base.first().expect("the pipeline has a phase").id.clone();
        let mut mods: Vec<PhaseDef> = input.mods.iter().map(def).collect();
        mods.extend(self.extra_phases.iter().cloned());
        mods.push(PhaseDef {
            id: "test:phase/ai-window".into(),
            rule: String::new(),
            window: true,
            before: None,
            after: Some(first),
        });
        TurnPipeline::build(&base, &mods)
            .unwrap_or_else(|e| panic!("{}: AI window pipeline: {e:?}", self.at))
    }

    /// The capital spec of the test `startingCity` record.
    pub(crate) fn capital_spec(&self) -> CapitalSpec {
        let at = self.at;
        let entry = self
            .content()
            .get("test:startingCity/capital")
            .unwrap_or_else(|| panic!("{at}: no test startingCity record"));
        let Record::StartingCity(city) = &entry.record else {
            panic!("{at}: test:startingCity/capital is not a startingCity");
        };
        CapitalSpec {
            units_by_race: Default::default(),
            population: city.population,
            farmers: city.farmers,
            fortress: city.fortress,
            buildings: city.buildings.clone(),
            units: city.units.clone(),
        }
    }

    /// The phase rules the Core pipeline record names beyond the city, upkeep, xp, heal, offers and
    /// research phases (T-802): diplomacy and the neutral step, when the content has their constants.
    /// A pipeline of the test content names neither, so this changes nothing there.
    fn install_pipeline_rules(&self, state: &mut GameState) {
        let values = rule_constants(self.content());
        if let Ok(c) = mysteries_rules_core::DiplomacyConstants::from_values(&values) {
            mysteries_rules_core::install_diplomacy_phase(state, c);
        }
        if mysteries_rules_core::NeutralConstants::from_values(&values).is_ok() {
            if let Ok(n) = mysteries_persist::setup::neutral_content(self.content(), 0) {
                mysteries_rules_core::install_neutral_phase(state, n);
            }
        }
    }

    fn host(&self) -> &SessionHost {
        self.host.as_ref().expect("call hotseat first")
    }

    fn host_mut(&mut self) -> &mut SessionHost {
        self.host.as_mut().expect("call hotseat first")
    }
}

/// The ruleset the core reads, built from content by the shared builder in
/// `mysteries_persist::setup` (T-801). Panics when the content lacks a number the ruleset needs.
pub fn content_ruleset(content: &Content) -> Ruleset {
    let mut ruleset = mysteries_persist::setup::ruleset_from_content(content)
        .unwrap_or_else(|e| panic!("content_ruleset: {e}"));
    // Scenarios place their own units: a capital does not claim the unowned units on its tile
    // (T-841; that is how a real game gives a wizard its starting units), and toy commands
    // (`Spawn`, `Move`, `Roll`) remain enabled for scenario setup.
    ruleset.city_keys.capital = String::new();
    ruleset.forbid_toy_commands = false;
    ruleset
}

pub use mysteries_persist::setup::{
    content_builds, content_rule_constants as rule_constants, strategic_rules, terrain_code_of,
};

/// Reads every file under `data/test-content` into a mod, keyed by relative path.
/// The files of `data/test-content`, embedded for the WASM build, which has no file system.
/// The native build reads the directory; a test checks that both hold the same files.
#[cfg(target_arch = "wasm32")]
fn test_content_files() -> ModFiles {
    EMBEDDED_TEST_CONTENT
        .iter()
        .map(|(k, v)| ((*k).to_string(), v.to_vec()))
        .collect()
}

/// The embedded copy of `data/test-content`. Compiled on native too, so the test below can check it.
#[cfg(any(target_arch = "wasm32", test))]
const EMBEDDED_TEST_CONTENT: &[(&str, &[u8])] = &[
    (
        "README.md",
        include_bytes!("../../../data/test-content/README.md"),
    ),
    (
        "mod.json",
        include_bytes!("../../../data/test-content/mod.json"),
    ),
    (
        "content/ai.json",
        include_bytes!("../../../data/test-content/content/ai.json"),
    ),
    (
        "content/buildings.json",
        include_bytes!("../../../data/test-content/content/buildings.json"),
    ),
    (
        "content/pipeline.json",
        include_bytes!("../../../data/test-content/content/pipeline.json"),
    ),
    (
        "content/rules.json",
        include_bytes!("../../../data/test-content/content/rules.json"),
    ),
    (
        "content/startingCity.json",
        include_bytes!("../../../data/test-content/content/startingCity.json"),
    ),
    (
        "content/items.json",
        include_bytes!("../../../data/test-content/content/items.json"),
    ),
    (
        "content/specials.json",
        include_bytes!("../../../data/test-content/content/specials.json"),
    ),
    (
        "content/spells.json",
        include_bytes!("../../../data/test-content/content/spells.json"),
    ),
    (
        "content/events.json",
        include_bytes!("../../../data/test-content/content/events.json"),
    ),
    (
        "content/terrain.json",
        include_bytes!("../../../data/test-content/content/terrain.json"),
    ),
    (
        "content/units.json",
        include_bytes!("../../../data/test-content/content/units.json"),
    ),
    (
        "content/wizards.json",
        include_bytes!("../../../data/test-content/content/wizards.json"),
    ),
    (
        "tests/give-gold.json",
        include_bytes!("../../../data/test-content/tests/give-gold.json"),
    ),
];

/// `data/test-content` loaded through the public loader, as `Scenario::with_test_content` loads it.
pub fn test_content() -> Content {
    load_test_content(None)
}

/// Loads the test content, and with `patch` one more mod after it that carries the patch file.
fn load_test_content(patch: Option<&str>) -> Content {
    #[cfg(target_arch = "wasm32")]
    let files = test_content_files();
    #[cfg(not(target_arch = "wasm32"))]
    let files = read_test_content();
    let mut sources = vec![ModSource {
        label: "data/test-content".into(),
        files,
    }];
    if let Some(patch) = patch {
        sources.push(ModSource {
            label: "test-patch".into(),
            files: patch_mod_files(patch),
        });
    }
    let mut loaded = load_mods(sources, &Version::new(1, 2, 0)).expect("test content loads");
    apply_patches(&mut loaded).expect("test content patch applies");
    build_content(&loaded).expect("test content records parse")
}

/// The files of a mod after `test-content` that carries one patch file.
fn patch_mod_files(patch: &str) -> ModFiles {
    let manifest = r#"{"id":"test-patch","version":"0.1.0","tier":"data","engine":"^1.0.0","schemaVersion":1,"content":["content/**/*.json"],"patches":["patches/*.json"],"dependsOn":{"test-content":"^0.1.0"}}"#;
    let mut files = ModFiles::new();
    files.insert("mod.json".into(), manifest.as_bytes().to_vec());
    files.insert("patches/test.json".into(), patch.as_bytes().to_vec());
    files
}

#[cfg(not(target_arch = "wasm32"))]
fn read_test_content() -> ModFiles {
    fn walk(root: &Path, dir: &Path, out: &mut ModFiles) {
        for entry in fs::read_dir(dir).expect("read test content dir") {
            let path = entry.expect("dir entry").path();
            if path.is_dir() {
                walk(root, &path, out);
            } else {
                let rel = path.strip_prefix(root).expect("under root");
                let key = rel.to_string_lossy().replace('\\', "/");
                out.insert(key, fs::read(&path).expect("read file"));
            }
        }
    }
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/test-content");
    let mut files = ModFiles::new();
    walk(&dir, &dir, &mut files);
    files
}

pub use mysteries_persist::setup::ai_city_pcts;

/// Gives a one-plane state a second plane that copies the first (layers and the seats' fog), so the
/// state's own plane keeps every index.
fn add_second_plane(state: &mut GameState, seats: u8) {
    let first = state.map.planes[0].clone();
    let second = mysteries_map::PlaneDef {
        id: 1,
        key: "test:plane/second".into(),
        ..first.clone()
    };
    let mut map = MapState::with_seats(vec![first.clone(), second], seats)
        .expect("two planes and the game's seats fit");
    let tiles = u32::from(first.width) * u32::from(first.height);
    for index in 0..tiles {
        for layer in [
            mysteries_map::LayerKey::Terrain,
            mysteries_map::LayerKey::Flags,
            mysteries_map::LayerKey::Special,
            mysteries_map::LayerKey::Site,
        ] {
            let value = state.map.get(layer, index).unwrap_or(0);
            map.write(layer, index, value).expect("a tile of the map");
            // The copy has no site entities: only plane 0 holds the cities.
            if layer != mysteries_map::LayerKey::Site {
                map.write(layer, index + tiles, value)
                    .expect("a tile of the map");
            }
        }
        for seat in 0..seats {
            for fog in [
                mysteries_map::FogLayer::Explored,
                mysteries_map::FogLayer::Visible,
                mysteries_map::FogLayer::Remembered,
            ] {
                let value = state.map.fog(fog, seat, index).unwrap_or(0);
                map.write_fog(fog, seat, index, value).expect("a fog slot");
            }
        }
    }
    state.map = map;
}

#[cfg(test)]
mod embedded_content_tests {
    use super::{read_test_content, EMBEDDED_TEST_CONTENT};

    /// The WASM build reads `EMBEDDED_TEST_CONTENT` instead of the directory, so both must hold the
    /// same files with the same bytes (T-170: spells.json was missing from the embedded list).
    #[test]
    fn embedded_test_content_matches_the_directory() {
        let dir = read_test_content();
        let embedded: std::collections::BTreeMap<&str, &[u8]> =
            EMBEDDED_TEST_CONTENT.iter().copied().collect();
        assert_eq!(
            embedded.len(),
            EMBEDDED_TEST_CONTENT.len(),
            "duplicate embedded path"
        );
        let on_disk: Vec<&str> = dir.keys().map(String::as_str).collect();
        let listed: Vec<&str> = embedded.keys().copied().collect();
        assert_eq!(
            listed, on_disk,
            "embedded test content lists different files than the directory"
        );
        for (path, bytes) in &dir {
            assert_eq!(embedded[path.as_str()], bytes.as_slice(), "{path} differs");
        }
    }
}
