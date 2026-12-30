//! AT-MP-07 (LP-12, T-052a): a human who drops is taken over by the AI once the grace period is
//! out, and the game goes on without them. On reconnect the human gets the seat back with the
//! current state. The grace timer runs on a mock clock: it is recorded with its length and fires
//! only when the test says so.

use std::net::SocketAddr;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use crate::support::*;
use mysteries_core::state::SeatController;
use mysteries_core::Command;
use mysteries_server::{
    serve, BoxFuture, SeatConnState, SeatSnapshot, Server, ServerMsg, TurnTimerFn,
};
use tokio::net::TcpListener;
use tokio::sync::oneshot;

/// Timers the server started and has not fired: their lengths and the switches that fire them.
type Pending = Arc<Mutex<Vec<(Duration, oneshot::Sender<()>)>>>;

fn mock_clock() -> (TurnTimerFn, Pending) {
    let pending: Pending = Arc::default();
    let started = pending.clone();
    let timers: TurnTimerFn = Arc::new(move |length| {
        let (fire, fired) = oneshot::channel();
        started.lock().unwrap().push((length, fire));
        let fired: BoxFuture<()> = Box::pin(async move {
            let _ = fired.await;
        });
        fired
    });
    (timers, pending)
}

/// Waits until the server has started a timer, and returns the length of the latest one.
async fn latest_length(pending: &Pending) -> Duration {
    for _ in 0..400 {
        if let Some((length, _)) = pending.lock().unwrap().last() {
            return *length;
        }
        tokio::time::sleep(Duration::from_millis(5)).await;
    }
    panic!("no timer was started");
}

/// Runs out the timer the server started last.
fn fire_latest(pending: &Pending) {
    let (_, fire) = pending.lock().unwrap().pop().expect("a timer is running");
    let _ = fire.send(());
}

async fn start_with(server: Server) -> SocketAddr {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(serve(listener, server));
    addr
}

/// Reads frames until `want` accepts one, skipping the rest. A refusal fails at once, and so does a
/// wait of more than 10 s.
async fn until(ws: &mut Ws, what: &str, mut want: impl FnMut(&ServerMsg) -> bool) {
    let wait = async {
        loop {
            let msg = next(ws).await;
            match msg {
                ServerMsg::Rejected { .. } | ServerMsg::BadInput { .. } => {
                    panic!("an input was refused while waiting for {what}: {msg:?}")
                }
                _ if want(&msg) => return,
                _ => {}
            }
        }
    };
    tokio::time::timeout(Duration::from_secs(10), wait)
        .await
        .unwrap_or_else(|_| panic!("{what} did not arrive"));
}

/// Waits until `count` more batches arrive: every accepted input is broadcast to every joined seat
/// as one batch (T-312, as `restart.rs`).
async fn await_batches(ws: &mut Ws, count: usize) {
    let mut seen = 0;
    until(ws, &format!("{count} batches"), |msg| {
        if matches!(msg, ServerMsg::Batch(_)) {
            seen += 1;
        }
        seen == count
    })
    .await;
}

/// Waits for the batch of the input with this seq (a ready that does not close the round is one).
async fn await_input(ws: &mut Ws, seq: u64) {
    until(
        ws,
        &format!("the batch of input {seq}"),
        |msg| matches!(msg, ServerMsg::Batch(b) if b.seq == seq),
    )
    .await;
}

/// Waits for the end of turn that starts turn `turn`: the batch carries the new turn's `turnStart`
/// phase (a sequential game has no turn timer, so no turn status is sent).
async fn await_turn_started(ws: &mut Ws, turn: u32) {
    until(ws, &format!("turn {turn} starts"), |msg| match msg {
        ServerMsg::Batch(b) => b.events.iter().any(|e| match &e.kind {
            mysteries_core::EventKind::PhaseRaised { phase } => {
                e.turn == turn && phase.as_str() == "turnStart"
            }
            _ => false,
        }),
        _ => false,
    })
    .await;
}

async fn snapshot_of(ws: &mut Ws) -> SeatSnapshot {
    loop {
        match next(ws).await {
            ServerMsg::Snapshot(snapshot) => return snapshot,
            ServerMsg::Batch(_)
            | ServerMsg::Turn(_)
            | ServerMsg::Missed { .. }
            | ServerMsg::SeatStatus { .. } => continue,
            other => panic!("expected a snapshot, got {other:?}"),
        }
    }
}

async fn create_wizards(ws0: &mut Ws, ws1: &mut Ws) {
    // Inputs on different sockets reach the actor in any order (T-312), so each step waits on seat
    // 0's batches until the actor has applied the inputs before it.
    send(
        ws0,
        seat(0),
        Command::SetSeat {
            seat: seat(0),
            controller: SeatController::RemoteHuman,
        },
    )
    .await;
    send(
        ws1,
        seat(1),
        Command::SetSeat {
            seat: seat(1),
            controller: SeatController::RemoteHuman,
        },
    )
    .await;
    await_batches(ws0, 2).await;
    send(ws0, seat(0), Command::CreateWizard { seat: seat(0) }).await;
    send(ws1, seat(1), Command::CreateWizard { seat: seat(1) }).await;
    await_batches(ws0, 2).await;
}

#[tokio::test]
async fn at_mp_07_a_dropped_human_is_taken_over_after_the_grace_period_and_gets_the_seat_back() {
    let (timers, pending) = mock_clock();
    let server = Server::with_timers(timers);
    let addr = start_with(server.clone()).await;
    let created = server.create_game(two_humans()).unwrap();
    let (token0, token1) = (token_of(&created, 0), token_of(&created, 1));
    let mut ws0 = join(addr, created.game, &token0).await.unwrap();
    let mut ws1 = join(addr, created.game, &token1).await.unwrap();
    create_wizards(&mut ws0, &mut ws1).await;

    // Human 2 drops. The server starts the grace timer (60 s) and notifies seat 0.
    drop(ws1);
    assert_eq!(latest_length(&pending).await, Duration::from_secs(60));
    until(&mut ws0, "grace seat status", |msg| {
        matches!(
            msg,
            ServerMsg::SeatStatus {
                seat: s,
                state: SeatConnState::Grace,
                grace_secs: Some(60),
            } if *s == seat(1)
        )
    })
    .await;

    // Human 1 ends the turn, but seat 2 has not, so the turn does not end yet.
    send_ready(&mut ws0).await;
    await_batches(&mut ws0, 1).await;
    assert_eq!(
        pending.lock().unwrap().len(),
        1,
        "only the grace timer runs"
    );

    // The grace period runs out: the AI takes seat 2, seat 0 sees AiTakenOver, and the turn ends.
    fire_latest(&pending);
    until(&mut ws0, "ai_taken_over seat status", |msg| {
        matches!(
            msg,
            ServerMsg::SeatStatus {
                seat: s,
                state: SeatConnState::AiTakenOver,
                grace_secs: None,
            } if *s == seat(1)
        )
    })
    .await;
    await_turn_started(&mut ws0, 2).await;

    // Turn 2 has only human 1 acting. Human 1 ends it, and the game moves on without seat 2.
    send_ready(&mut ws0).await;
    await_turn_started(&mut ws0, 3).await;

    // Human 2 reconnects and gets the seat back with the current state; seat 0 sees Reclaimed.
    let mut ws1 = join(addr, created.game, &token1).await.unwrap();
    let snapshot = snapshot_of(&mut ws1).await;
    until(&mut ws0, "reclaimed seat status", |msg| {
        matches!(
            msg,
            ServerMsg::SeatStatus {
                seat: s,
                state: SeatConnState::Reclaimed,
                grace_secs: None,
            } if *s == seat(1)
        )
    })
    .await;
    assert_eq!(snapshot.turn, 3, "the game moved on while seat 2 was away");
    assert_eq!(snapshot.seat, seat(1));

    // Turn 3 starts with seat 1 after human 1 ends it: the reclaimed seat acts again, and its ready
    // closes the round, which starts turn 4.
    send_ready(&mut ws0).await;
    await_input(&mut ws0, snapshot.seq).await;
    send_ready(&mut ws1).await;
    await_turn_started(&mut ws1, 4).await;
}

#[tokio::test]
async fn a_human_back_before_the_grace_period_ends_keeps_the_seat() {
    let (timers, pending) = mock_clock();
    let server = Server::with_timers(timers);
    let addr = start_with(server.clone()).await;
    let created = server.create_game(two_humans()).unwrap();
    let (token0, token1) = (token_of(&created, 0), token_of(&created, 1));
    let mut ws0 = join(addr, created.game, &token0).await.unwrap();
    let mut ws1 = join(addr, created.game, &token1).await.unwrap();
    create_wizards(&mut ws0, &mut ws1).await;

    drop(ws1);
    assert_eq!(latest_length(&pending).await, Duration::from_secs(60));
    let mut ws1 = join(addr, created.game, &token1).await.unwrap();
    let snapshot = snapshot_of(&mut ws1).await;

    // The stale grace timer runs out with the human back: the seat is still theirs, so human 1's
    // ready is its own batch and the turn still waits for seat 2.
    fire_latest(&pending);
    send_ready(&mut ws0).await;
    await_input(&mut ws0, snapshot.seq).await;
    // The human's ready is accepted: its round closes and turn 2 starts.
    send_ready(&mut ws1).await;
    await_turn_started(&mut ws1, 2).await;
}

#[tokio::test]
async fn single_player_reclaim_after_ai_takeover_reopens_the_turn() {
    let (timers, pending) = mock_clock();
    let server = Server::with_timers(timers);
    let addr = start_with(server.clone()).await;
    let mut cfg = two_humans();
    cfg.seats[1].kind = mysteries_session::ControllerKind::Ai;
    let created = server.create_game(cfg).unwrap();
    let token0 = token_of(&created, 0);
    let mut ws0 = join(addr, created.game, &token0).await.unwrap();
    let _ = snapshot_of(&mut ws0).await;
    send(
        &mut ws0,
        seat(0),
        Command::SetSeat {
            seat: seat(0),
            controller: SeatController::RemoteHuman,
        },
    )
    .await;
    send(&mut ws0, seat(0), Command::CreateWizard { seat: seat(0) }).await;
    await_batches(&mut ws0, 2).await;

    drop(ws0);
    assert_eq!(latest_length(&pending).await, Duration::from_secs(60));
    fire_latest(&pending);
    // Let the actor process the expired grace timer, take over seat 0, and advance the AI turns.
    tokio::time::sleep(Duration::from_millis(100)).await;

    let mut ws0 = join(addr, created.game, &token0).await.unwrap();
    let snapshot = snapshot_of(&mut ws0).await;
    assert!(
        snapshot.turn >= 2,
        "AI took over and advanced turns while away (turn={})",
        snapshot.turn
    );

    send_ready(&mut ws0).await;
    await_turn_started(&mut ws0, snapshot.turn + 1).await;
}

#[tokio::test]
async fn both_seats_disconnect_during_active_battle_grace_expires_health_responsive() {
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    let content = mysteries_server::load_core_content(
        &std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content"),
    )
    .expect("core content");
    let server = Server::default()
        .with_core_content(content)
        .with_grace(Duration::from_millis(200));
    let addr = start_with(server.clone()).await;

    let mut req = two_humans();
    req.seats[0].kind = mysteries_session::ControllerKind::Local;
    req.seats[1].kind = mysteries_session::ControllerKind::Local;
    req.ruleset = "core-content".into();
    req.auto_setup = true;
    let new = req.setup.new_game.as_mut().unwrap();
    new.ocean = 0;
    new.terrains = Vec::new();
    new.map_params = serde_json::json!({ "landPct": 90 });
    req.setup.width = 20;
    req.setup.height = 20;
    new.min_distance = 2;

    let created = server.create_game(req).unwrap();
    let (token0, token1) = (token_of(&created, 0), token_of(&created, 1));
    let mut ws0 = join(addr, created.game, &token0).await.unwrap();
    let mut ws1 = join(addr, created.game, &token1).await.unwrap();
    let (b0, _) = next_frame(&mut ws0).await;
    let (b1, _) = next_frame(&mut ws1).await;
    let mut core0 = mysteries_wasm::view_core::ViewCore::from_snapshot(&b0).unwrap();
    let core1 = mysteries_wasm::view_core::ViewCore::from_snapshot(&b1).unwrap();
    let sum0 = core0.seat_summary();
    let sum1 = core1.seat_summary();
    let u0_id = sum0.units[0].id;
    let u0_pos = mysteries_map::TileRef {
        plane: 0,
        x: sum0.units[0].x,
        y: sum0.units[0].y,
    };
    let cap1 = mysteries_map::TileRef {
        plane: 0,
        x: sum1.cities[0].x,
        y: sum1.cities[0].y,
    };

    let mut cur = u0_pos;
    let mut in_battle = false;
    let mut turn_num = 1u32;
    for _ in 0..20 {
        while cur != cap1 {
            let nx = (cur.x as i32 + (cap1.x as i32 - cur.x as i32).signum()) as u16;
            let ny = (cur.y as i32 + (cap1.y as i32 - cur.y as i32).signum()) as u16;
            let next_tile = mysteries_map::TileRef {
                plane: 0,
                x: nx,
                y: ny,
            };
            send(
                &mut ws0,
                seat(0),
                Command::UnitMove {
                    units: vec![u0_id],
                    path: vec![cur, next_tile],
                },
            )
            .await;
            let (raw, msg) = next_frame(&mut ws0).await;
            match msg {
                ServerMsg::Batch(_) => {
                    core0.apply(&raw).unwrap();
                    cur = next_tile;
                    if core0.battle_view().is_some() {
                        in_battle = true;
                        break;
                    }
                }
                ServerMsg::Rejected { .. } => break,
                _ => {}
            }
        }
        if in_battle {
            break;
        }
        send_ready(&mut ws0).await;
        // wait for ws0's ready batch
        loop {
            let (raw, msg) = next_frame(&mut ws0).await;
            if matches!(msg, ServerMsg::Batch(_)) {
                core0.apply(&raw).unwrap();
                break;
            }
        }
        send_ready(&mut ws1).await;
        // wait for ws1's ready batch + all end-of-turn batches until turn advances
        loop {
            let (raw, msg) = next_frame(&mut ws0).await;
            if let ServerMsg::Batch(b) = msg {
                core0.apply(&raw).unwrap();
                if b.events.iter().any(|e| e.turn > turn_num) {
                    turn_num += 1;
                    break;
                }
            }
        }
    }
    assert!(in_battle, "expected a battle to start before disconnecting");

    drop(ws0);
    drop(ws1);

    // Wait > 200ms for grace to expire
    tokio::time::sleep(Duration::from_millis(500)).await;

    // Query GET /health with 3s timeout
    let health_fut = async {
        let mut s = tokio::net::TcpStream::connect(addr).await.unwrap();
        s.write_all(b"GET /health HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n")
            .await
            .unwrap();
        let mut buf = String::new();
        s.read_to_string(&mut buf).await.unwrap();
        buf
    };
    let reply = tokio::time::timeout(Duration::from_secs(3), health_fut)
        .await
        .expect("GET /health timed out!");
    assert!(
        reply.starts_with("HTTP/1.1 200"),
        "unexpected reply: {reply}"
    );

    let state_fut = async {
        let mut s = tokio::net::TcpStream::connect(addr).await.unwrap();
        let req_str = format!(
            "GET /games/{}/debug/state HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n",
            created.game
        );
        s.write_all(req_str.as_bytes()).await.unwrap();
        let mut buf = String::new();
        s.read_to_string(&mut buf).await.unwrap();
        buf
    };
    let state_reply = tokio::time::timeout(Duration::from_secs(3), state_fut)
        .await
        .expect("GET /debug/state timed out!");
    assert!(
        state_reply.starts_with("HTTP/1.1 200"),
        "unexpected debug/state reply: {state_reply}"
    );
    let body = state_reply.split("\r\n\r\n").nth(1).unwrap();
    let debug: serde_json::Value = serde_json::from_str(body).unwrap();
    assert_eq!(debug["battles"], 0, "AI should resolve the battle: {debug}");
    let after_turn = debug["turn"].as_u64().unwrap() as u32;
    assert!(
        after_turn <= turn_num + 2,
        "overland turn should not run away during battle (was {turn_num}, now {after_turn})"
    );
}
