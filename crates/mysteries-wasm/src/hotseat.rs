//! Multi-local-seat handle for the browser core Worker (T-048b, design). One `HotseatHandle`
//! runs a `HotseatSession` (T-048, design): every accepted input comes back as one batch per
//! local seat, each holding only that seat's own events and patch (AT-MP-01, WASM half).
//! Part of the `session` feature, so it ships in the game module `src/wasm-session`.

use std::collections::BTreeMap;

use mysteries_core::{Command, Event, GameState};
use mysteries_rules::{EffectIndex, Rules};
use mysteries_session::battle_view::{battle_view as battle_of, BattleView};
use mysteries_session::explain::ExplainQuery;
use mysteries_session::filter::ViewPatch;
use mysteries_session::hotseat::{HotseatSession, LocalBatch};
use mysteries_session::view::{
    map_pieces, path_preview, seat_summary_with_actions as summary_of, ViewScope,
};
use mysteries_session::{ControllerKind, SessionError};
use mysteries_std::ids::{CityId, SeatId, UnitId};
use serde::Serialize;
use wasm_bindgen::prelude::*;

use crate::game::{
    city_view_of, encode_explain, encode_view, explain_reply, ui_view_bytes, unit_view_of,
};
use crate::reply::{ExplainReply, SessionReply};

/// One accepted input as one local seat receives it. The seq and hash cross as strings.
#[derive(Serialize)]
pub struct SeatBatchWire {
    pub seat: SeatId,
    pub seq: String,
    pub events: Vec<Event>,
    pub patch: ViewPatch,
    pub hash: String,
}

impl From<LocalBatch> for SeatBatchWire {
    fn from(b: LocalBatch) -> Self {
        Self {
            seat: b.seat,
            seq: b.seq.to_string(),
            events: b.events,
            patch: b.patch,
            hash: b.hash.to_string(),
        }
    }
}

/// The reply to a hotseat input. `t` names the variant, as in `SessionReply`. `Ok` carries one
/// batch per local seat that the input reached, the seat that sent it included.
#[derive(Serialize)]
#[serde(tag = "t")]
pub enum HotseatReply {
    Ok { batches: Vec<SeatBatchWire> },
    Rejected { error: SessionError },
    BadInput { message: String },
}

fn reply_of(result: Result<Vec<LocalBatch>, SessionError>) -> Vec<u8> {
    let reply = match result {
        Ok(batches) => HotseatReply::Ok {
            batches: batches.into_iter().map(SeatBatchWire::from).collect(),
        },
        Err(error) => HotseatReply::Rejected { error },
    };
    rmp_serde::to_vec_named(&reply).expect("reply serialises")
}

/// The seat's whole batch stream for one input as one `SessionReply::Ok` (): every batch
/// the input opened for `seat`, in order — its own command's batch plus the batches the auto
/// answers opened — merged into one message. With no batch of the seat's, the first batch stands
/// in, as before.
fn merged_reply(batches: &[LocalBatch], seat: SeatId, handle: &HotseatHandle) -> SessionReply {
    let own: Vec<&LocalBatch> = batches.iter().filter(|b| b.seat == seat).collect();
    let own: Vec<&LocalBatch> = if own.is_empty() {
        batches.iter().take(1).collect()
    } else {
        own
    };
    match own.first() {
        Some(_) => {
            let mut events = Vec::new();
            let mut seq = 0;
            let mut hash = 0;
            for b in &own {
                events.extend(b.events.clone());
                seq = b.seq;
                hash = b.hash;
            }
            SessionReply::Ok(mysteries_session::HostMsg {
                seq,
                events,
                patch: Default::default(),
                hash,
            })
        }
        None => SessionReply::Ok(mysteries_session::HostMsg {
            seq: handle.session.host().next_seq().saturating_sub(1),
            events: Vec::new(),
            patch: Default::default(),
            hash: handle.session.host().state().hash(),
        }),
    }
}

#[wasm_bindgen]
pub struct HotseatHandle {
    session: HotseatSession,
    /// The city rules of a Core game (T-851, T-828a); `None` for the toy game.
    city: Option<mysteries_rules_core::phase::CityContent>,
    /// The screen tables (Magic, Spells, Armies, Designer, etc.) of a Core game (T-828a).
    ui: Option<crate::ui_views::UiContent>,
    rules: Rules,
    effects: EffectIndex,
}

/// The numbers of a seat's top bar (T-851): its stocks and the food its cities make per turn.
#[derive(Serialize)]
pub struct SeatHud {
    pub seat: u32,
    pub turn: u32,
    pub gold: i64,
    pub mana: i64,
    pub food: i64,
}

impl HotseatHandle {
    /// Native-testable constructor (returns `String` error so host `cargo test` never constructs `JsError`).
    pub fn new_checked(
        seed: &str,
        width: u16,
        height: u16,
        debug: bool,
        controllers: &[u8],
    ) -> Result<HotseatHandle, String> {
        let seed = seed
            .parse()
            .map_err(|_| String::from("seed must be a u64"))?;
        let pairs: Vec<(SeatId, ControllerKind)> =
            rmp_serde::from_slice(controllers).map_err(|e| e.to_string())?;
        let kinds: BTreeMap<SeatId, ControllerKind> = pairs.into_iter().collect();
        // SET-03 / T-196b: hotseat games hold between 2 and 14 wizards (humans + AI).
        if kinds.len() < 2 || kinds.len() > 14 {
            return Err(String::from("hotseat supports between 2 and 14 wizards"));
        }
        let mut state: GameState = if debug {
            GameState::new_debug(seed, width, height)
        } else {
            GameState::new(seed, width, height)
        };
        // Every seat needs a fog slot, or its sight sees nothing (as `mysteries_session::demo` does).
        let slots = kinds
            .keys()
            .map(|s| u8::try_from(s.0).ok().and_then(|s| s.checked_add(1)))
            .try_fold(0u8, |max, slot| slot.map(|slot| max.max(slot)))
            .ok_or_else(|| String::from("a seat has no fog slot"))?;
        state.map = mysteries_map::MapState::with_seats(state.map.planes.clone(), slots)
            .map_err(|e| format!("{e:?}"))?;
        // The core rules give battles their rule functions, as for `GameHandle` (T-045).
        mysteries_rules_core::install(&mut state);
        Ok(Self {
            session: HotseatSession::new(state, kinds),
            city: None,
            ui: None,
            rules: Rules::new(),
            effects: EffectIndex::new(),
        })
    }

    /// A Core hotseat game (T-851): the single-player start (`start::start_with`) with the seats
    /// in `humans` played by people and the rest by AI wizards, all driven through this handle.
    /// `request` is a MessagePack `StartRequest`, `humans` a MessagePack array of seat numbers.
    #[cfg(feature = "persist")]
    pub fn start_core_checked(request: &[u8], humans: &[u8]) -> Result<HotseatHandle, String> {
        let req: crate::start::StartRequest =
            rmp_serde::from_slice(request).map_err(|e| e.to_string())?;
        let humans: Vec<u8> = rmp_serde::from_slice(humans).map_err(|e| e.to_string())?;
        let (_, host, content) = crate::start::start_with(req, Some(&humans))?;
        let (city, ui) = crate::game::screen_content(content.as_ref())?;
        let seats = host.controllers().len();
        if !(2..=14).contains(&seats) {
            return Err(String::from("hotseat supports between 2 and 14 wizards"));
        }
        Ok(Self {
            session: HotseatSession::from_host(host),
            city,
            ui,
            rules: Rules::new(),
            effects: EffectIndex::new(),
        })
    }
}

impl HotseatHandle {
    /// The top bar numbers of a seat (see [`HotseatHandle::seat_hud`]).
    pub fn hud_of(&self, seat: u32) -> SeatHud {
        let state = self.session.host().state();
        let summary = mysteries_session::view::seat_summary(state, SeatId(seat), state.meta().turn);
        #[cfg(feature = "persist")]
        let food: i64 = match &self.city {
            Some(content) => summary
                .cities
                .iter()
                .filter_map(|c| {
                    crate::game::city_view_of(
                        state,
                        SeatId(seat),
                        mysteries_std::ids::CityId(c.id),
                        content,
                    )
                })
                .map(|v| i64::from(v.food))
                .sum(),
            None => 0,
        };
        #[cfg(not(feature = "persist"))]
        let food = 0;
        SeatHud {
            seat,
            turn: summary.turn,
            gold: summary.gold,
            mana: summary.mana,
            food,
        }
    }
}

#[wasm_bindgen]
impl HotseatHandle {
    /// See [`HotseatHandle::start_core_checked`].
    #[cfg(feature = "persist")]
    #[wasm_bindgen(js_name = startCore)]
    pub fn start_core(request: &[u8], humans: &[u8]) -> Result<HotseatHandle, JsError> {
        Self::start_core_checked(request, humans).map_err(|e| JsError::new(&e))
    }

    /// `controllers` is a MessagePack array of `[seat, kind]` pairs, as for `GameHandle`. The seed
    /// crosses as a string.
    #[wasm_bindgen(constructor)]
    pub fn new(
        seed: &str,
        width: u16,
        height: u16,
        debug: bool,
        controllers: &[u8],
    ) -> Result<HotseatHandle, JsError> {
        Self::new_checked(seed, width, height, debug, controllers).map_err(|e| JsError::new(&e))
    }

    /// MessagePack `Command` in, MessagePack `HotseatReply` out. The seat is the sender. An
    /// `EndTurn` command runs the seat's end of turn (): the seat readies, the end-of-turn
    /// phases run when every seat is ready, and the turn advances with its MP refills — not a bare
    /// turn bump that skips the pipeline.
    pub fn submit(&mut self, seat: u32, cmd: &[u8]) -> Vec<u8> {
        match rmp_serde::from_slice::<Command>(cmd) {
            Ok(Command::EndTurn) => reply_of(self.session.turn_ready(SeatId(seat))),
            Ok(c) => reply_of(self.session.submit(SeatId(seat), c)),
            Err(e) => bad_input(e.to_string()),
        }
    }

    /// The seat has ended its turn. When that closes the turn, the end of turn runs at once.
    #[wasm_bindgen(js_name = turnReady)]
    pub fn turn_ready(&mut self, seat: u32) -> Vec<u8> {
        reply_of(self.session.turn_ready(SeatId(seat)))
    }

    /// Sets or clears a seat's `auto` setting: its decisions take their defaults.
    #[wasm_bindgen(js_name = setAuto)]
    pub fn set_auto(&mut self, seat: u32, on: bool) -> Vec<u8> {
        reply_of(self.session.set_auto(SeatId(seat), on))
    }

    /// The seat's view as MessagePack (`SeatViewWire`), or nil when the seat has no controller.
    #[wasm_bindgen(js_name = seatView)]
    pub fn seat_view(&self, seat: u32) -> Vec<u8> {
        match self.session.view(SeatId(seat)) {
            Some(view) => encode_view(view),
            None => rmp_serde::to_vec(&Option::<()>::None).expect("nil serialises"),
        }
    }

    /// The seat's top bar numbers as MessagePack `SeatHud` (T-851): gold and mana of its wizard and
    /// the food its cities make per turn (0 in a game without city content).
    #[wasm_bindgen(js_name = seatHud)]
    pub fn seat_hud(&self, seat: u32) -> Vec<u8> {
        rmp_serde::to_vec_named(&self.hud_of(seat)).expect("a seat hud serialises")
    }

    /// MessagePack `Command` in, MessagePack `SessionReply` out, for driving the unified Playing HUD (T-828a).
    /// An `EndTurn` command runs the seat's end of turn, as in [`HotseatHandle::submit`] ().
    /// The reply carries the seat's whole batch stream for the input — its own batch plus the
    /// batches its input opened (an `auto` seat's answered decision included), merged in order
    /// (), not only the first batch.
    pub fn submit_reply(&mut self, seat: u32, cmd: &[u8]) -> Vec<u8> {
        let seat_id = SeatId(seat);
        let parsed = rmp_serde::from_slice::<Command>(cmd);
        let reply = match parsed {
            Err(e) => SessionReply::BadInput {
                message: e.to_string(),
            },
            Ok(Command::EndTurn) => match self.session.turn_ready(seat_id) {
                Ok(batches) => merged_reply(&batches, seat_id, self),
                Err(error) => SessionReply::Rejected { error },
            },
            Ok(c) => match self.session.submit(seat_id, c) {
                Ok(batches) => merged_reply(&batches, seat_id, self),
                Err(error) => SessionReply::Rejected { error },
            },
        };
        rmp_serde::to_vec_named(&reply).expect("reply serialises")
    }

    /// The seat's summary as MessagePack `SeatSummary` (T-828a).
    pub fn seat_summary(&self, seat: u32) -> Vec<u8> {
        let state = self.session.host().state();
        let summary = summary_of(state, SeatId(seat), state.meta().turn);
        rmp_serde::to_vec_named(&summary).expect("a seat summary serialises")
    }

    /// The map pieces the seat sees as MessagePack `MapPieces` (T-828a).
    pub fn map_pieces(&self, seat: u32) -> Vec<u8> {
        let pieces = map_pieces(self.session.host().state(), ViewScope::Seat(SeatId(seat)));
        rmp_serde::to_vec_named(&pieces).expect("pieces serialise")
    }

    /// The battle the seat is in as MessagePack `BattleView` (T-828a).
    pub fn battle_view(&self, seat: u32) -> Vec<u8> {
        let view: Option<BattleView> = battle_of(self.session.host().state(), SeatId(seat));
        rmp_serde::to_vec_named(&view).expect("battle view serialises")
    }

    /// The city panel's view of one city the seat sees as MessagePack `CityView` (T-828a).
    pub fn city_view(&self, seat: u32, city: u32) -> Vec<u8> {
        let state = self.session.host().state();
        let view = self
            .city
            .as_ref()
            .and_then(|c| city_view_of(state, SeatId(seat), CityId(city), c));
        rmp_serde::to_vec_named(&view).expect("city view serialises")
    }

    /// The unit window's view of one unit the seat sees as MessagePack `UnitView` (T-828a).
    pub fn unit_view(&self, seat: u32, unit: u32) -> Vec<u8> {
        let view = unit_view_of(
            self.session.host().state(),
            SeatId(seat),
            UnitId(unit),
            self.ui.as_ref(),
        );
        rmp_serde::to_vec_named(&view).expect("unit view serialises")
    }

    /// The screens' views for one seat as MessagePack (T-828a).
    pub fn ui_view(&self, seat: u32, kind: u8, arg: &[u8]) -> Vec<u8> {
        ui_view_bytes(
            self.session.host().state(),
            SeatId(seat),
            kind,
            arg,
            self.ui.as_ref(),
            self.city.as_ref(),
        )
    }

    /// The path preview for one of the seat's units to a tile as MessagePack `PathPreview` (T-828a).
    pub fn path_preview(&self, seat: u32, unit: u32, x: u16, y: u16) -> Vec<u8> {
        let preview = path_preview(
            self.session.host().state(),
            SeatId(seat),
            UnitId(unit),
            x,
            y,
        );
        rmp_serde::to_vec_named(&preview).expect("preview serialises")
    }

    /// MessagePack `ExplainQuery` in, MessagePack `ExplainReply` out (T-828a).
    pub fn explain(&self, seat: u32, query: &[u8]) -> Vec<u8> {
        let reply = match rmp_serde::from_slice::<ExplainQuery>(query) {
            Ok(q) => explain_reply(
                self.session.host(),
                &self.rules,
                &self.effects,
                self.city.as_ref(),
                SeatId(seat),
                &q,
            ),
            Err(e) => ExplainReply::BadInput {
                message: e.to_string(),
            },
        };
        encode_explain(&reply)
    }

    /// The state hash as a decimal string.
    pub fn hash(&self) -> String {
        self.session.host().state().hash().to_string()
    }
}

fn bad_input(message: String) -> Vec<u8> {
    rmp_serde::to_vec_named(&HotseatReply::BadInput { message }).expect("reply serialises")
}
