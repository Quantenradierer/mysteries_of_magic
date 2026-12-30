//! One AI seat for the AI Workers (T-118, T-118a, design; architecture §8): `AiHandle` holds the
//! core AI's view of its seat and answers the next command. The page runs one Worker per group of
//! AI seats; the game host stays with the game Worker, so the AI module links no session host and no
//! content loader.
//!
//! The protocol is the AI harness's (`mysteries_ai::AiPlayer`), as MessagePack bytes with named fields:
//! the setup holds the seat's snapshot and the profile rows the page read from content; `observe`
//! takes the filtered patch and events of a batch, or `observeView` a whole new view of the seat (the
//! handle diffs it against the last one); `beginTurn` starts a window with a seed and a work budget;
//! `nextCommand` is one planning call. Seeds are decimal strings (u128 and u64 never cross as numbers).
//!
//! The ruleset is built from the content rows of the setup when it carries them (T-808), else the
//! online one (`mysteries_persist::online_ruleset`, design), as the view core
//! (`view_core.rs`) copies it: walking costs, stack and hero limits and the battle numbers of games
//! the server hosts. A Core content ruleset crosses the boundary with the content tickets.

use std::collections::BTreeMap;

use mysteries_ai::core::CoreAi;
use mysteries_ai::{AiPlayer, AiSetup, Budget};
use mysteries_core::state::{Decision, TableKey};
use mysteries_core::{Command, Event};
use mysteries_map::PlaneDef;
use mysteries_rules_core::ai_build::BuildProfile;
use mysteries_rules_core::ai_combat::CombatProfile;
use mysteries_rules_core::ai_magic::MagicProfile;
use mysteries_rules_core::ai_military::MilitaryProfile;
use mysteries_session::filter::{ViewOp, ViewPatch};
use mysteries_session::view::SeatView;
use mysteries_std::ids::WizardId;
use serde::{Deserialize, Serialize};
use wasm_bindgen::prelude::*;

/// The profile rows of the AI, as the page reads them from the `aiProfile` record.
#[derive(Default, Deserialize)]
pub struct ProfileWire {
    #[serde(default)]
    pub build: BuildProfile,
    #[serde(default)]
    pub combat: Option<CombatProfile>,
    #[serde(default)]
    pub magic: Option<MagicProfile>,
    #[serde(default)]
    pub military: Option<MilitaryProfile>,
}

/// What the page sends to start a seat.
#[derive(Deserialize)]
pub struct SetupWire {
    pub seat: u32,
    pub planes: Vec<PlaneDef>,
    pub fog_slots: u8,
    /// The seed of the AI's stream before the first turn (decimal u128).
    pub seed: String,
    pub entities: Vec<(TableKey, Vec<u8>, Vec<u8>)>,
    pub terrain: Vec<(u32, u32)>,
    #[serde(default)]
    pub profile: ProfileWire,
    /// The content rows of the game (T-808): when present the ruleset is built from them
    /// (`ruleset_from_content`) instead of the online preset, and the profile of `profile_id`
    /// fills what `profile` leaves out.
    #[serde(default)]
    pub content: Vec<serde_json::Value>,
    #[serde(default)]
    pub content_schema: Option<u32>,
    #[serde(default)]
    pub profile_id: Option<String>,
}

/// A batch the seat observes: its filtered patch and the events it may see.
#[derive(Deserialize)]
pub struct ObserveWire {
    pub patch: ViewPatch,
    #[serde(default)]
    pub events: Vec<Event>,
}

/// A whole view of the seat, as `GameHandle.seatView` sends it.
#[derive(Deserialize)]
pub struct ViewWire {
    pub entities: Vec<(TableKey, Vec<u8>, Vec<u8>)>,
    pub terrain: Vec<(u32, u32)>,
    /// The events the seat may see with this view (): without them the view's turn counter
    /// never advances and anything keyed to the turn freezes.
    #[serde(default)]
    pub events: Vec<Event>,
}

/// Both hostility tables of the seat's wizard toward the others.
#[derive(Deserialize)]
pub struct AttitudeWire {
    pub hostility: Vec<(u32, u8)>,
    pub hidden: Vec<(u32, i64)>,
}

/// The reply to `nextCommand` and `battleAction`: the command, or none when the seat is finished.
#[derive(Serialize)]
pub struct StepWire {
    pub cmd: Option<Command>,
    /// Work units left after the call.
    pub work_left: u64,
}

fn view_of(entities: Vec<(TableKey, Vec<u8>, Vec<u8>)>, terrain: Vec<(u32, u32)>) -> SeatView {
    SeatView {
        entities: entities.into_iter().map(|(t, k, r)| ((t, k), r)).collect(),
        terrain: terrain.into_iter().collect(),
        flags: BTreeMap::new(),
    }
}

/// The patch that takes `prev` to `next`: changed and new rows, removed rows, changed tiles.
pub fn diff_views(prev: &SeatView, next: &SeatView) -> ViewPatch {
    let mut ops = Vec::new();
    for (key, row) in &next.entities {
        if prev.entities.get(key) != Some(row) {
            ops.push(ViewOp::Put {
                table: key.0,
                key: key.1.clone(),
                row: row.clone(),
            });
        }
    }
    for key in prev.entities.keys() {
        if !next.entities.contains_key(key) {
            ops.push(ViewOp::Remove {
                table: key.0,
                key: key.1.clone(),
            });
        }
    }
    for (index, value) in &next.terrain {
        if prev.terrain.get(index) != Some(value) {
            ops.push(ViewOp::Tile {
                index: *index,
                value: Some(*value),
            });
        }
    }
    for index in prev.terrain.keys() {
        if !next.terrain.contains_key(index) {
            ops.push(ViewOp::Tile {
                index: *index,
                value: None,
            });
        }
    }
    for (index, value) in &next.flags {
        if prev.flags.get(index) != Some(value) {
            ops.push(ViewOp::TileFlags {
                index: *index,
                value: Some(*value),
            });
        }
    }
    for index in prev.flags.keys() {
        if !next.flags.contains_key(index) {
            ops.push(ViewOp::TileFlags {
                index: *index,
                value: None,
            });
        }
    }
    ViewPatch { ops }
}

/// The online ruleset (see the module documentation).
fn online_ruleset() -> mysteries_core::ruleset::Ruleset {
    mysteries_persist::default_online_ruleset()
}

/// The planner of one AI seat. Native tests use it directly (`tests/ai.rs`).
pub struct SeatPlanner {
    ai: CoreAi,
    prev: SeatView,
    budget: Budget,
}

impl SeatPlanner {
    pub fn new(setup: &[u8]) -> Result<Self, String> {
        let wire: SetupWire = rmp_serde::from_slice(setup).map_err(|e| e.to_string())?;
        let seed: u128 = wire.seed.parse().map_err(|_| "the seed is not a u128")?;
        let snapshot = view_of(wire.entities, wire.terrain);
        let mut profile = wire.profile;
        let mut ruleset = online_ruleset();
        let mut content: Option<mysteries_modhost::Content> = None;
        if !wire.content.is_empty() {
            let schema = wire
                .content_schema
                .unwrap_or(mysteries_modhost::migrate::CURRENT_SCHEMA_VERSION);
            let built = mysteries_modhost::build_content_from_rows(&wire.content, schema)
                .map_err(|e| format!("content: {e:?}"))?;
            ruleset = mysteries_persist::setup::ruleset_from_content(&built)
                .map_err(|e| format!("ruleset: {e:?}"))?;
            if let Some(id) = &wire.profile_id {
                if let Some(b) = mysteries_persist::setup::ai_build_profile(&built, id) {
                    profile.build = b;
                }
                if profile.combat.is_none() {
                    profile.combat = mysteries_persist::setup::ai_combat_profile(&built, id);
                }
                if profile.magic.is_none() {
                    profile.magic = mysteries_persist::setup::ai_magic_profile(&built, id);
                }
                if profile.military.is_none() {
                    profile.military = mysteries_persist::setup::ai_military_profile(&built, id);
                }
            }
            content = Some(built);
        }
        let mut ai = CoreAi::new(profile.build);
        if let Some(c) = profile.combat {
            ai = ai.with_combat(c);
        }
        if let Some(m) = profile.magic {
            ai = ai.with_magic(m);
        }
        if let Some(mil) = profile.military {
            ai = ai.with_military(mil);
        }
        // The city battle constants of the game's content (), so the replica's breach
        // what-ifs answer as the core's do. `None` for the online preset, which has no city block.
        let city = content.as_ref().and_then(|c| {
            mysteries_rules_core::combat::city_battle_from_values(
                &mysteries_persist::setup::content_rule_constants(c),
                "core:building/city-walls".into(),
            )
            .ok()
        });
        ai.init(&AiSetup {
            seat: mysteries_std::ids::SeatId(wire.seat),
            planes: wire.planes,
            fog_slots: wire.fog_slots,
            seed,
            snapshot: snapshot.clone(),
            ruleset,
            city,
            city_rules: Default::default(),
        })
        .map_err(|e| format!("{e:?}"))?;
        Ok(Self {
            ai,
            prev: snapshot,
            budget: Budget {
                deadline_ms: None,
                work_left: 0,
            },
        })
    }

    pub fn observe(&mut self, bytes: &[u8]) -> Result<(), String> {
        let wire: ObserveWire = rmp_serde::from_slice(bytes).map_err(|e| e.to_string())?;
        self.ai
            .observe(&wire.events, &wire.patch)
            .map_err(|e| format!("{e:?}"))?;
        mysteries_session::filter::apply(&mut self.prev, &wire.patch);
        Ok(())
    }

    pub fn observe_view(&mut self, bytes: &[u8]) -> Result<(), String> {
        let wire: ViewWire = rmp_serde::from_slice(bytes).map_err(|e| e.to_string())?;
        let next = view_of(wire.entities, wire.terrain);
        let patch = diff_views(&self.prev, &next);
        if patch.ops.is_empty() {
            return Ok(());
        }
        // Forward the events with the view (): a view without events freezes `AiView.turn`
        // at 0, which stalls anything keyed to the turn.
        self.ai
            .observe(&wire.events, &patch)
            .map_err(|e| format!("{e:?}"))?;
        self.prev = next;
        Ok(())
    }

    pub fn sync_attitudes(&mut self, bytes: &[u8]) -> Result<(), String> {
        let wire: AttitudeWire = rmp_serde::from_slice(bytes).map_err(|e| e.to_string())?;
        let hostility: BTreeMap<WizardId, u8> = wire
            .hostility
            .into_iter()
            .map(|(w, l)| (WizardId(w), l))
            .collect();
        let hidden: BTreeMap<WizardId, i64> = wire
            .hidden
            .into_iter()
            .map(|(w, r)| (WizardId(w), r))
            .collect();
        self.ai.sync_attitudes(&hostility, &hidden);
        Ok(())
    }

    pub fn begin_turn(&mut self, seed: &str, work: u64) -> Result<(), String> {
        let seed: u128 = seed.parse().map_err(|_| "the seed is not a u128")?;
        self.ai.begin_turn(seed);
        self.budget = Budget {
            deadline_ms: None,
            work_left: work,
        };
        Ok(())
    }

    /// One planning call: one work unit, then the AI's next command.
    pub fn next_command(&mut self) -> Vec<u8> {
        let cmd = if self.budget.spend(1) {
            self.ai.next_command(&mut self.budget)
        } else {
            None
        };
        self.step(cmd)
    }

    pub fn decide(&mut self, bytes: &[u8]) -> Result<String, String> {
        let decision: Decision = rmp_serde::from_slice(bytes).map_err(|e| e.to_string())?;
        Ok(self.ai.decide(&decision, &mut self.budget))
    }

    /// The next command in the battle the seat leads a side of, read from the seat's own view. `None`
    /// when the seat is in no battle or has nothing to do.
    pub fn battle_action(&mut self) -> Vec<u8> {
        // A defensive battle act must never stall (): before the first `beginTurn` the
        // budget is zero and a seat under attack would do nothing. Lend one work unit — one act —
        // rather than returning `None`.
        if self.budget.exhausted() {
            self.budget.work_left = 1;
        }
        let view = self
            .ai
            .view()
            .and_then(|v| mysteries_session::battle_view::battle_view(v.state(), v.seat()));
        let cmd = view.and_then(|v| self.ai.next_battle_action(&v, &mut self.budget));
        self.step(cmd)
    }

    fn step(&self, cmd: Option<Command>) -> Vec<u8> {
        rmp_serde::to_vec_named(&StepWire {
            cmd,
            work_left: self.budget.work_left,
        })
        .expect("a step serialises")
    }
}

#[wasm_bindgen]
pub struct AiHandle {
    planner: SeatPlanner,
}

#[wasm_bindgen]
impl AiHandle {
    /// MessagePack `SetupWire` in.
    #[wasm_bindgen(constructor)]
    pub fn new(setup: &[u8]) -> Result<AiHandle, JsError> {
        Ok(Self {
            planner: SeatPlanner::new(setup).map_err(|e| JsError::new(&e))?,
        })
    }

    /// MessagePack `ObserveWire` in: one batch of the seat's filtered patch and events.
    pub fn observe(&mut self, bytes: &[u8]) -> Result<(), JsError> {
        self.planner.observe(bytes).map_err(|e| JsError::new(&e))
    }

    /// MessagePack `ViewWire` in (`GameHandle.seatView`): the handle diffs it against its last view.
    #[wasm_bindgen(js_name = observeView)]
    pub fn observe_view(&mut self, bytes: &[u8]) -> Result<(), JsError> {
        self.planner
            .observe_view(bytes)
            .map_err(|e| JsError::new(&e))
    }

    /// MessagePack `AttitudeWire` in.
    #[wasm_bindgen(js_name = syncAttitudes)]
    pub fn sync_attitudes(&mut self, bytes: &[u8]) -> Result<(), JsError> {
        self.planner
            .sync_attitudes(bytes)
            .map_err(|e| JsError::new(&e))
    }

    /// Starts a window: the host's turn seed (decimal u128) and the work budget (units).
    #[wasm_bindgen(js_name = beginTurn)]
    pub fn begin_turn(&mut self, seed: &str, work: f64) -> Result<(), JsError> {
        self.planner
            .begin_turn(seed, work as u64)
            .map_err(|e| JsError::new(&e))
    }

    /// One planning call: MessagePack `StepWire` out.
    #[wasm_bindgen(js_name = nextCommand)]
    pub fn next_command(&mut self) -> Vec<u8> {
        self.planner.next_command()
    }

    /// The option the AI picks for a MessagePack `Decision`.
    pub fn decide(&mut self, bytes: &[u8]) -> Result<String, JsError> {
        self.planner.decide(bytes).map_err(|e| JsError::new(&e))
    }

    /// The next command of the battle the seat leads a side of: MessagePack `StepWire` out.
    #[wasm_bindgen(js_name = battleAction)]
    pub fn battle_action(&mut self) -> Vec<u8> {
        self.planner.battle_action()
    }
}
