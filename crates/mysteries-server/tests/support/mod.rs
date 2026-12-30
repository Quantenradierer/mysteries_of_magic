//! Shared test helpers for the server's integration tests (one binary, see `tests/main.rs`;
//! T-039, T-040): a running server, seat clients, and the message auditor that checks every
//! frame a seat receives against its vision.

#![allow(dead_code)]

use std::net::SocketAddr;

use futures_util::{SinkExt, StreamExt};
use mysteries_core::state::TableKey;
use mysteries_core::{Command, CommandEnvelope, GameState};
use mysteries_map::{FogLayer, TileRef};
use mysteries_persist::{initial_state, GameSetup, NewGameSetup};
use mysteries_rules_core::setup::CapitalSpec;
use mysteries_server::{
    serve, ClientMsg, CreateGame, Created, SeatSpec, Server, ServerMsg, TurnMode,
};
use mysteries_session::filter::{filter_events, ViewOp};
use mysteries_session::view::{project, ViewScope};
use mysteries_session::ControllerKind;
use mysteries_std::ids::{CityId, DecisionId, SeatId, SiteId, UnitId};
use serde_json::json;
use tokio::net::{TcpListener, TcpStream};
use tokio_tungstenite::tungstenite::{self, Message};
use tokio_tungstenite::{connect_async, MaybeTlsStream, WebSocketStream};

pub type Ws = WebSocketStream<MaybeTlsStream<TcpStream>>;

/// A new game with two capitals: the map has a fog slot per seat, so vision works.
pub fn setup() -> GameSetup {
    GameSetup {
        seed: 7,
        width: 60,
        height: 40,
        debug: false,
        new_game: Some(NewGameSetup {
            fog_of_war_off: false,
            capital_races: Vec::new(),
            capital_planes: Vec::new(),
            seats: 2,
            ocean: 3,
            terrains: vec![0, 1, 2],
            min_distance: 10,
            map_params: json!({ "width": 60, "height": 40 }),
            capital: CapitalSpec {
                units_by_race: Default::default(),
                population: 4,
                farmers: 3,
                fortress: true,
                buildings: vec!["test:building/barracks".into()],
                units: vec!["test:unit/spearman".into()],
            },
            unit_profiles: Default::default(),
            spawn_unit: String::new(),
            unit_movement: Default::default(),
            unit_abilities: Default::default(),
            unit_ability_values: Default::default(),
            enchant_effects: Default::default(),
            rule_constants: Default::default(),
            difficulty: 0,
            random_events_off: false,
            core_world: None,
        }),
        online: false,
        turn: mysteries_persist::TurnMode::Sequential,
        map_demo: false,
        script_mods: Vec::new(),
    }
}

pub fn seat(n: u32) -> SeatId {
    SeatId(n)
}

/// Two human seats: seat 0 and seat 1, both reached over the network (`Remote`).
pub fn two_humans() -> CreateGame {
    CreateGame {
        setup: setup(),
        seats: vec![
            SeatSpec {
                seat: seat(0),
                kind: ControllerKind::Remote,
            },
            SeatSpec {
                seat: seat(1),
                kind: ControllerKind::Remote,
            },
        ],
        turn: TurnMode::Sequential,
        mods: Vec::new(),
        ruleset: String::new(),
        battle_policy: Default::default(),
        strategic_combat_only: false,
        node_power: None,
        auto_setup: false,
        wizards: Vec::new(),
        custom_wizards: Vec::new(),
    }
}

pub async fn start() -> (Server, SocketAddr) {
    let server = Server::default();
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(serve(listener, server.clone()));
    (server, addr)
}

pub async fn join(addr: SocketAddr, game: u64, token: &str) -> Result<Ws, tungstenite::Error> {
    let url = format!("ws://{addr}/games/{game}/ws?token={token}");
    connect_async(url).await.map(|(ws, _)| ws)
}

pub fn token_of(created: &Created, s: u32) -> String {
    created
        .tokens
        .iter()
        .find(|t| t.seat == seat(s))
        .unwrap()
        .token
        .clone()
}

pub async fn send_msg(ws: &mut Ws, msg: &ClientMsg) {
    let bytes = rmp_serde::to_vec_named(msg).unwrap();
    ws.send(Message::Binary(bytes.into())).await.unwrap();
}

/// A player command from `seat`, sent on its own connection.
pub async fn send(ws: &mut Ws, seat: SeatId, cmd: Command) {
    let env = CommandEnvelope {
        seq: 0,
        seat,
        turn: 0,
        client_ref: None,
        cmd,
    };
    send_msg(ws, &ClientMsg::Command(env)).await;
}

pub async fn send_ready(ws: &mut Ws) {
    send_msg(ws, &ClientMsg::Ready).await;
}

/// The next frame, decoded, with its bytes (the auditor needs both).
pub async fn next_frame(ws: &mut Ws) -> (Vec<u8>, ServerMsg) {
    loop {
        match ws.next().await.expect("the socket stays open").unwrap() {
            Message::Binary(bytes) => {
                let bytes = bytes.to_vec();
                let msg = rmp_serde::from_slice(&bytes).unwrap();
                return (bytes, msg);
            }
            Message::Close(_) => panic!("the server closed the socket"),
            _ => {}
        }
    }
}

pub async fn next(ws: &mut Ws) -> ServerMsg {
    next_frame(ws).await.1
}

/// Checks every frame a seat receives against that seat's vision at the state the frame was
/// sent from (AT-MP-03). A frame may carry a row only if the seat sees it; its bytes may never
/// contain the encoding of a row the seat cannot see, so a leak is caught even when it is
/// wrapped in a view op or an event.
#[derive(Default)]
pub struct Auditor {
    /// Hidden rows whose bytes were searched for, across all frames: zero means the check was
    /// vacuous.
    pub hidden_rows_searched: usize,
    pub frames: usize,
}

/// Rows shorter than this could match by chance inside other bytes, so they are not searched.
const MIN_ROW_BYTES: usize = 8;

impl Auditor {
    pub fn check(&mut self, state: &GameState, seat: SeatId, raw: &[u8], msg: &ServerMsg) {
        self.frames += 1;
        let scope = ViewScope::Seat(seat);
        let own = project(state, scope);
        let all = project(state, ViewScope::All);
        // The rows the seat may not see, by the map's fog and the state alone (`oracle_sees`), so a
        // fault in the projection cannot make its own rows look hidden.
        // A hidden row's bytes can also occur by chance inside a visible row (rows share long
        // tails), so a row that does is not searched: only an unambiguous match counts as a leak.
        let visible: Vec<&[u8]> = own
            .entities
            .iter()
            .flat_map(|((_, key), row)| [key.as_slice(), row.as_slice()])
            .collect();
        let hidden: Vec<&Vec<u8>> = all
            .entities
            .iter()
            .filter(|((table, key), row)| {
                oracle_sees(state, seat, *table, key) == Some(false)
                    && row.len() >= MIN_ROW_BYTES
                    && !visible.iter().any(|blob| contains(blob, row))
            })
            .map(|(_, row)| row)
            .collect();
        self.hidden_rows_searched += hidden.len();
        for row in hidden {
            assert!(
                !contains(raw, row),
                "seat {} received bytes of a row it cannot see: {msg:?}",
                seat.0
            );
        }
        match msg {
            ServerMsg::Snapshot(snap) => {
                assert_eq!(snap.entities.len(), own.entities.len(), "snapshot rows");
                for (table, key, row) in &snap.entities {
                    assert_eq!(own.entities.get(&(*table, key.clone())), Some(row));
                    assert_ne!(
                        oracle_sees(state, seat, *table, key),
                        Some(false),
                        "a hidden row"
                    );
                }
            }
            ServerMsg::Batch(batch) => {
                for op in &batch.patch.ops {
                    match op {
                        ViewOp::Put { table, key, row } => {
                            assert_eq!(
                                own.entities.get(&(*table, key.clone())),
                                Some(row),
                                "a put row is not the seat's view of that entity"
                            );
                            assert_ne!(
                                oracle_sees(state, seat, *table, key),
                                Some(false),
                                "a hidden put"
                            );
                        }
                        ViewOp::Remove { table, key } => assert!(
                            !own.entities.contains_key(&(*table, key.clone())),
                            "a remove names an entity the seat still sees"
                        ),
                        ViewOp::Tile { index, value } => {
                            assert_eq!(own.terrain.get(index).copied(), *value, "tile op")
                        }
                        ViewOp::TileFlags { index, value } => {
                            assert_eq!(own.flags.get(index).copied(), *value, "tile flags op")
                        }
                    }
                }
            }
            ServerMsg::Missed { entries, .. } => {
                // Every event a reconnect replays is one the seat may see now (LP-12).
                let scope = ViewScope::Seat(seat);
                for entry in entries {
                    assert_eq!(
                        filter_events(state, scope, &entry.events),
                        entry.events,
                        "a missed event the seat may not see"
                    );
                }
            }
            // The turn's state is public: every seat is sent the same one.
            ServerMsg::Turn(_)
            | ServerMsg::Rejected { .. }
            | ServerMsg::BadInput { .. }
            | ServerMsg::DefenderChoice { .. }
            | ServerMsg::SeatStatus { .. }
            | ServerMsg::Answer { .. } => {}
        }
    }
}

/// Whether the seat may see a positional or owned entity, by the state and the map's fog alone:
/// `Some(false)` for a unit, city, site or decision outside the seat's sight or ownership; `None`
/// for a table this check does not judge.
fn oracle_sees(state: &GameState, seat: SeatId, table: TableKey, key: &[u8]) -> Option<bool> {
    let slot = u8::try_from(seat.0).ok()?;
    let tile_seen = |plane: u8, x: u16, y: u16| {
        state
            .map
            .index(TileRef { plane, x, y })
            .ok()
            .is_some_and(|i| state.map.fog(FogLayer::Visible, slot, i) == Some(1))
    };
    match table {
        TableKey::Units => {
            let id: UnitId = postcard::from_bytes(key).ok()?;
            let unit = state.units.get(&id)?;
            Some(tile_seen(0, unit.x, unit.y))
        }
        TableKey::Cities => {
            let id: CityId = postcard::from_bytes(key).ok()?;
            let city = state.cities.get(&id)?;
            Some(tile_seen(0, city.x, city.y))
        }
        TableKey::Sites => {
            let id: SiteId = postcard::from_bytes(key).ok()?;
            let site = state.sites.get(&id)?;
            Some(tile_seen(site.plane, site.x, site.y))
        }
        TableKey::Decisions => {
            let id: DecisionId = postcard::from_bytes(key).ok()?;
            Some(state.decisions.get(&id)?.seat == seat)
        }
        _ => None,
    }
}

fn contains(haystack: &[u8], needle: &[u8]) -> bool {
    haystack.windows(needle.len()).any(|w| w == needle)
}

/// The initial state the server builds, for the replica the tests run in step. The server makes
/// every game online, so the replica's setup is online too.
pub fn initial() -> GameState {
    initial_state(&GameSetup {
        online: true,
        turn: mysteries_persist::TurnMode::Sequential,
        ..setup()
    })
    .unwrap()
}
