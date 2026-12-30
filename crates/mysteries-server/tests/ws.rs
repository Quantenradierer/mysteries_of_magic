//! T-039 acceptance: the native host runs a game over WebSockets. Two clients join with their seat
//! tokens, one submits commands, and each receives only its own filtered batch, the same one a
//! local replica of the game computes. An invalid token is refused before the socket opens.

use std::net::SocketAddr;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use futures_util::{SinkExt, StreamExt};
use mysteries_core::{Command, CommandEnvelope, GameState};
use mysteries_persist::{initial_state, GameSetup};
use mysteries_server::{
    router, serve, ClientMsg, CreateGame, Created, SeatBatch, SeatSpec, Server, ServerMsg,
};
use mysteries_session::filter::{apply, filter, filter_events, ViewPatch};
use mysteries_session::view::{project, SeatView, ViewScope};
use mysteries_session::{ControllerKind, SessionError, SessionHost};
use mysteries_std::ids::SeatId;
use tokio::net::{TcpListener, TcpStream};
use tokio_tungstenite::tungstenite::{self, Message};
use tokio_tungstenite::{connect_async, MaybeTlsStream, WebSocketStream};
use tower::ServiceExt;

type Ws = WebSocketStream<MaybeTlsStream<TcpStream>>;

const SETUP: GameSetup = GameSetup {
    seed: 7,
    width: 60,
    height: 40,
    debug: true,
    new_game: None,
    online: false,
    turn: mysteries_persist::TurnMode::Sequential,
    map_demo: false,
    script_mods: Vec::new(),
};

fn seat(n: u32) -> SeatId {
    SeatId(n)
}

fn two_humans() -> CreateGame {
    CreateGame {
        setup: SETUP,
        seats: vec![
            SeatSpec {
                seat: seat(0),
                kind: ControllerKind::Local,
            },
            SeatSpec {
                seat: seat(1),
                kind: ControllerKind::Remote,
            },
        ],
        turn: mysteries_server::TurnMode::Sequential,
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

async fn start() -> (Server, SocketAddr) {
    let server = Server::default();
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(serve(listener, server.clone()));
    (server, addr)
}

async fn join(addr: SocketAddr, game: u64, token: &str) -> Result<Ws, tungstenite::Error> {
    let url = format!("ws://{addr}/games/{game}/ws?token={token}");
    connect_async(url).await.map(|(ws, _)| ws)
}

async fn send(ws: &mut Ws, seat: SeatId, cmd: Command) {
    let env = CommandEnvelope {
        seq: 0,
        seat,
        turn: 0,
        client_ref: None,
        cmd,
    };
    let bytes = rmp_serde::to_vec_named(&ClientMsg::Command(env)).unwrap();
    ws.send(Message::Binary(bytes.into())).await.unwrap();
}

async fn next(ws: &mut Ws) -> ServerMsg {
    loop {
        match ws.next().await.expect("the socket stays open").unwrap() {
            Message::Binary(bytes) => return rmp_serde::from_slice(&bytes).unwrap(),
            Message::Close(_) => panic!("the server closed the socket"),
            _ => {}
        }
    }
}

/// The setup a two-human game plays through, with the seat that sends each step.
fn script() -> Vec<(SeatId, Command)> {
    let mut steps = setup_steps();
    // Seat 0's own wizard gold: seat 0 sees it, seat 1 sees the gold zeroed, so only
    // seat 0's batch carries a change.
    steps.push((
        seat(0),
        Command::Debug {
            op: mysteries_core::debug::DebugOp::SetWizardGold {
                wizard: 1,
                gold: 500,
            },
        },
    ));
    steps
}

fn setup_steps() -> Vec<(SeatId, Command)> {
    vec![
        (
            seat(0),
            Command::SetSeat {
                seat: seat(0),
                controller: mysteries_core::state::SeatController::LocalHuman,
            },
        ),
        (
            seat(1),
            Command::SetSeat {
                seat: seat(1),
                controller: mysteries_core::state::SeatController::RemoteHuman,
            },
        ),
        (seat(0), Command::CreateWizard { seat: seat(0) }),
        (seat(1), Command::CreateWizard { seat: seat(1) }),
    ]
}

/// What each seat must receive for each step: the batch a local host computes with `filter`.
fn expected_batches() -> Vec<(SeatId, SeatBatch)> {
    let kinds = [
        (seat(0), ControllerKind::Local),
        (seat(1), ControllerKind::Remote),
    ]
    .into_iter()
    .collect();
    let mut host = SessionHost::sequential(initial_state(&SETUP).unwrap(), kinds);
    let mut views: Vec<(SeatId, SeatView)> = [seat(0), seat(1)]
        .into_iter()
        .map(|s| (s, project(host.state(), ViewScope::Seat(s))))
        .collect();
    let mut out = Vec::new();
    for (by, cmd) in script() {
        let msg = host.submit(by, cmd).unwrap();
        for (s, view) in views.iter_mut() {
            let scope = ViewScope::Seat(*s);
            let patch: ViewPatch = filter(view, host.state(), scope, &msg.patch);
            let events = filter_events(host.state(), scope, &msg.events);
            apply(view, &patch);
            out.push((
                *s,
                SeatBatch {
                    seq: msg.seq,
                    events,
                    patch,
                    hash: msg.hash,
                    visible: mysteries_session::view::visible_tiles(host.state(), scope),
                },
            ));
        }
    }
    out
}

#[tokio::test]
async fn two_clients_get_their_own_filtered_batches() {
    let (server, addr) = start().await;
    let created = server.create_game(two_humans()).unwrap();
    let token = |s: u32| {
        created
            .tokens
            .iter()
            .find(|t| t.seat == seat(s))
            .unwrap()
            .token
            .clone()
    };
    let mut a = join(addr, created.game, &token(0)).await.unwrap();
    let mut b = join(addr, created.game, &token(1)).await.unwrap();

    // Both start from a snapshot of their own view of the empty game.
    let initial = GameState::new_debug(SETUP.seed, SETUP.width, SETUP.height);
    for (ws, s) in [(&mut a, 0), (&mut b, 1)] {
        match next(ws).await {
            ServerMsg::Snapshot(snap) => {
                let view = project(&initial, ViewScope::Seat(seat(s)));
                assert_eq!(snap.hash, initial.hash());
                assert_eq!(snap.entities.len(), view.entities.len());
                assert_eq!(snap.terrain.len(), view.terrain.len());
            }
            other => panic!("expected a snapshot, got {other:?}"),
        }
    }

    // Each step is sent by its seat; both clients then read the batch they are owed.
    let expected = expected_batches();
    // Seat 0 sees its own gold change and seat 1 does not, so their batches for it differ.
    assert!(!expected[8].1.patch.ops.is_empty());
    assert_ne!(expected[8].1.patch, expected[9].1.patch);
    let steps = script();
    for (i, (by, cmd)) in steps.into_iter().enumerate() {
        let sender = if by == seat(0) { &mut a } else { &mut b };
        send(sender, by, cmd).await;
        for (ws, s) in [(&mut a, seat(0)), (&mut b, seat(1))] {
            let want = &expected[i * 2 + usize::from(s == seat(1))];
            assert_eq!(want.0, s);
            match next(ws).await {
                ServerMsg::Batch(got) => assert_eq!(got, want.1, "step {i}, seat {}", s.0),
                other => panic!("step {i}: expected a batch, got {other:?}"),
            }
        }
    }
}

#[tokio::test]
async fn refused_input_reaches_only_its_sender_and_changes_nothing() {
    let (server, addr) = start().await;
    let created = server.create_game(two_humans()).unwrap();
    let token = |s: u32| {
        created
            .tokens
            .iter()
            .find(|t| t.seat == seat(s))
            .unwrap()
            .token
            .clone()
    };
    let mut a = join(addr, created.game, &token(0)).await.unwrap();
    let mut b = join(addr, created.game, &token(1)).await.unwrap();
    next(&mut a).await;
    next(&mut b).await;

    // Seat 0 is the active seat, but has no wizard yet: a spawn is refused for seat 0 alone.
    send(&mut a, seat(0), Command::Spawn { x: 3, y: 0 }).await;
    match next(&mut a).await {
        ServerMsg::Rejected { error } => assert_eq!(error, SessionError::NoWizard(0)),
        other => panic!("expected a rejection, got {other:?}"),
    }

    // The refused input took no seq and reached no one else: the next accepted input is seq 0 for
    // both seats, and it is the first thing seat 1 receives.
    let steps = script();
    send(&mut a, seat(0), steps[0].1.clone()).await;
    for ws in [&mut a, &mut b] {
        match next(ws).await {
            ServerMsg::Batch(got) => assert_eq!(got.seq, 0),
            other => panic!("expected a batch, got {other:?}"),
        }
    }
}

#[tokio::test]
async fn a_bad_token_is_refused_before_the_socket_opens() {
    let (server, addr) = start().await;
    let created = server.create_game(two_humans()).unwrap();
    match join(addr, created.game, "not-a-token").await {
        Err(tungstenite::Error::Http(resp)) => assert_eq!(resp.status(), 401),
        other => panic!("expected HTTP 401, got {other:?}"),
    }
    match join(addr, created.game + 1, &created.tokens[0].token).await {
        Err(tungstenite::Error::Http(resp)) => assert_eq!(resp.status(), 404),
        other => panic!("expected HTTP 404, got {other:?}"),
    }
}

#[tokio::test]
async fn a_game_is_created_over_http_from_a_game_setup_json() {
    let server = Server::default();
    let body = serde_json::json!({
        "setup": { "seed": 7, "width": 60, "height": 40, "debug": true },
        "seats": [ { "seat": 0, "kind": "local" }, { "seat": 1, "kind": "remote" } ],
    });
    let req = Request::post("/games")
        .header("content-type", "application/json")
        .body(Body::from(body.to_string()))
        .unwrap();
    let resp = router(server).oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::CREATED);
    let bytes = axum::body::to_bytes(resp.into_body(), 1 << 20)
        .await
        .unwrap();
    let created: Created = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(created.tokens.len(), 2);
    assert_ne!(created.tokens[0].token, created.tokens[1].token);
}

/// T-046: the snapshot names the seat the connection joined, so a client can build its command
/// envelopes without being told its seat elsewhere.
#[tokio::test]
async fn the_snapshot_names_the_joined_seat() {
    let (server, addr) = start().await;
    let created = server.create_game(two_humans()).unwrap();
    for (n, want) in [(0usize, seat(0)), (1, seat(1))] {
        let mut ws = join(addr, created.game, &created.tokens[n].token)
            .await
            .unwrap();
        match next(&mut ws).await {
            ServerMsg::Snapshot(snap) => assert_eq!(snap.seat, want),
            other => panic!("expected a snapshot, got {other:?}"),
        }
    }
}
