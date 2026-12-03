//! Native game host (architecture §7, ADR-03): an axum WebSocket server with one actor per game.
//!
//! A game is created over HTTP from a `GameSetup` and its seats. Each Local or Remote seat gets a
//! random token; a WebSocket joins a seat with its token. The actor owns the `SessionHost`, keeps
//! every seat's view current, and sends each seat only its filtered batches (ADR-0570, ADR-0571).

use std::collections::BTreeMap;
use std::fmt;
use std::sync::{Arc, Mutex};

use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use futures_util::{SinkExt, StreamExt};
use mom_core::state::TableKey;
use mom_core::{CommandEnvelope, Event};
use mom_persist::{initial_state, GameSetup};
use mom_session::filter::{self, ViewPatch};
use mom_session::u64_as_string;
use mom_session::view::{project, SeatView, ViewScope};
use mom_session::{ControllerKind, HostMsg, SessionError, SessionHost};
use mom_std::ids::SeatId;
use serde::{Deserialize, Serialize};
use tokio::net::TcpListener;
use tokio::sync::mpsc;

/// What a client receives. Encoded as MessagePack with named fields and the `t` tag, as the
/// browser Worker's replies are (ADR-0570).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "t")]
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
}

/// A seat's view of the game as it stands: the same rows and terrain as the Worker's `seat_view`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct SeatSnapshot {
    /// The seq of the next accepted input.
    #[serde(with = "u64_as_string")]
    pub seq: u64,
    #[serde(with = "u64_as_string")]
    pub hash: u64,
    pub entities: Vec<(TableKey, Vec<u8>, Vec<u8>)>,
    pub terrain: Vec<(u32, u32)>,
}

/// One accepted input as one seat sees it: the events it may see and the view ops that bring its
/// view to the state after the input.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct SeatBatch {
    #[serde(with = "u64_as_string")]
    pub seq: u64,
    pub events: Vec<Event>,
    pub patch: ViewPatch,
    #[serde(with = "u64_as_string")]
    pub hash: u64,
}

/// `POST /games` body: the setup the game is built from and the seats it starts with.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct CreateGame {
    pub setup: GameSetup,
    pub seats: Vec<SeatSpec>,
}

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

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum CreateError {
    NoSeats,
    EmptyMap,
    DuplicateSeat(u32),
}

impl fmt::Display for CreateError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NoSeats => write!(f, "a game needs at least one seat"),
            Self::EmptyMap => write!(f, "width and height must be above zero"),
            Self::DuplicateSeat(seat) => write!(f, "seat {seat} is listed twice"),
        }
    }
}

const REGISTRY_LOCK: &str = "the game registry lock is not poisoned";

/// The games this process hosts. Cheap to clone: every clone shares the registry.
#[derive(Clone, Default)]
pub struct Server {
    games: Arc<Mutex<Registry>>,
}

#[derive(Default)]
struct Registry {
    next_id: u64,
    by_id: BTreeMap<u64, Entry>,
}

struct Entry {
    tokens: Vec<SeatToken>,
    actor: mpsc::UnboundedSender<GameInput>,
}

/// What a connection sends its game actor.
enum GameInput {
    /// The seat joined; batches for it go to `out` until the receiver is dropped.
    Join {
        seat: SeatId,
        out: mpsc::UnboundedSender<Vec<u8>>,
    },
    /// A MessagePack `CommandEnvelope` from the seat's connection.
    Command { seat: SeatId, bytes: Vec<u8> },
}

impl Server {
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
        let host = SessionHost::sequential(initial_state(req.setup), kinds);
        let (actor, inbox) = mpsc::unbounded_channel();
        tokio::spawn(run_game(host, inbox));

        let mut registry = self.games.lock().expect(REGISTRY_LOCK);
        registry.next_id += 1;
        let game = registry.next_id;
        registry.by_id.insert(
            game,
            Entry {
                tokens: tokens.clone(),
                actor,
            },
        );
        Ok(Created { game, tokens })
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
        let seat = entry
            .tokens
            .iter()
            .find(|t| t.token == token)
            .map(|t| t.seat)
            .ok_or(StatusCode::UNAUTHORIZED)?;
        Ok((entry.actor.clone(), seat))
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
        .with_state(server)
}

/// Serves `router` on `listener` until it fails.
pub async fn serve(listener: TcpListener, server: Server) -> std::io::Result<()> {
    axum::serve(listener, router(server)).await
}

async fn create_route(State(server): State<Server>, Json(req): Json<CreateGame>) -> Response {
    match server.create_game(req) {
        Ok(created) => (StatusCode::CREATED, Json(created)).into_response(),
        Err(error) => (StatusCode::BAD_REQUEST, error.to_string()).into_response(),
    }
}

#[derive(Deserialize)]
struct JoinQuery {
    token: String,
}

async fn join_route(
    State(server): State<Server>,
    Path(game): Path<u64>,
    Query(query): Query<JoinQuery>,
    ws: WebSocketUpgrade,
) -> Response {
    match server.authenticate(game, &query.token) {
        Ok((actor, seat)) => ws
            .on_upgrade(move |socket| connection(socket, actor, seat))
            .into_response(),
        Err(status) => status.into_response(),
    }
}

/// Pumps one socket: batches out, command envelopes in. Ends when either side closes.
async fn connection(socket: WebSocket, actor: mpsc::UnboundedSender<GameInput>, seat: SeatId) {
    let (out, mut outbox) = mpsc::unbounded_channel();
    if actor.send(GameInput::Join { seat, out }).is_err() {
        return;
    }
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

/// The game actor: the only owner of the game's state. Inputs are handled one at a time, so the
/// log is the order they arrived in.
async fn run_game(host: SessionHost, mut inbox: mpsc::UnboundedReceiver<GameInput>) {
    let mut game = Game {
        host,
        views: BTreeMap::new(),
        links: BTreeMap::new(),
    };
    while let Some(input) = inbox.recv().await {
        match input {
            GameInput::Join { seat, out } => game.join(seat, out),
            GameInput::Command { seat, bytes } => game.command(seat, &bytes),
        }
    }
}

struct Game {
    host: SessionHost,
    /// Every seat's view, kept current whether or not the seat is connected.
    views: BTreeMap<SeatId, SeatView>,
    /// Where each connected seat's messages go, as encoded bytes.
    links: BTreeMap<SeatId, mpsc::UnboundedSender<Vec<u8>>>,
}

impl Game {
    fn join(&mut self, seat: SeatId, out: mpsc::UnboundedSender<Vec<u8>>) {
        let state = self.host.state();
        let view = project(state, ViewScope::Seat(seat));
        let snapshot = SeatSnapshot {
            seq: self.host.log().last().map_or(0, |entry| entry.seq + 1),
            hash: state.hash(),
            entities: view
                .entities
                .iter()
                .map(|((table, key), row)| (*table, key.clone(), row.clone()))
                .collect(),
            terrain: view.terrain.iter().map(|(i, t)| (*i, *t)).collect(),
        };
        self.views.insert(seat, view);
        // A newer connection replaces the seat's link; the old one ends when its outbox closes.
        if out.send(encode(&ServerMsg::Snapshot(snapshot))).is_ok() {
            self.links.insert(seat, out);
        }
    }

    fn command(&mut self, seat: SeatId, bytes: &[u8]) {
        let reply = match rmp_serde::from_slice::<CommandEnvelope>(bytes) {
            Err(e) => ServerMsg::BadInput {
                message: e.to_string(),
            },
            // The seat comes from the connection; an envelope naming another seat is refused.
            Ok(env) if env.seat != seat => ServerMsg::BadInput {
                message: "the envelope names another seat".into(),
            },
            Ok(env) => match self.host.submit(seat, env.cmd) {
                Ok(msg) => return self.broadcast(&msg),
                Err(error) => ServerMsg::Rejected { error },
            },
        };
        self.send_to(seat, &reply);
    }

    /// Sends each seat its filtered part of an accepted input, and advances every seat's view.
    fn broadcast(&mut self, msg: &HostMsg) {
        let state = self.host.state();
        let mut dead = Vec::new();
        for (&seat, view) in self.views.iter_mut() {
            let scope = ViewScope::Seat(seat);
            let patch = filter::filter(view, state, scope, &msg.patch);
            let events = filter::filter_events(state, scope, &msg.events);
            filter::apply(view, &patch);
            let bytes = encode(&ServerMsg::Batch(SeatBatch {
                seq: msg.seq,
                events,
                patch,
                hash: msg.hash,
            }));
            if let Some(out) = self.links.get(&seat) {
                if out.send(bytes).is_err() {
                    dead.push(seat);
                }
            }
        }
        for seat in dead {
            self.links.remove(&seat);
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
