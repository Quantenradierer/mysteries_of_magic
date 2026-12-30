//! AT-MP-04 (LP-10): a simultaneous turn ends at once when every seat is ready, and otherwise when
//! the turn timer runs out. The server's turn timers run on a mock clock: each timer the server
//! starts is recorded with its length and fires only when the test says so.

use std::net::SocketAddr;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use crate::support::*;
use futures_util::SinkExt;
use mysteries_server::{
    serve, BoxFuture, ClientMsg, SeatQuery, Server, ServerMsg, TurnMode, TurnStateView, TurnStatus,
    TurnTimerFn,
};
use mysteries_std::ids::SeatId;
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

/// The length of the timer the server started last.
fn latest_length(pending: &Pending) -> Duration {
    pending
        .lock()
        .unwrap()
        .last()
        .expect("a turn timer is running")
        .0
}

/// Runs out the timer the server started last.
fn fire_latest(pending: &Pending) {
    let (_, fire) = pending
        .lock()
        .unwrap()
        .pop()
        .expect("a turn timer is running");
    let _ = fire.send(());
}

async fn start_with(timers: TurnTimerFn) -> (Server, SocketAddr) {
    let server = Server::with_timers(timers);
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(serve(listener, server.clone()));
    (server, addr)
}

/// The seq of the next batch. Turn status frames are skipped: a test reads them with
/// `turn_status` where it checks them.
async fn batch_seq(ws: &mut Ws) -> u64 {
    match next_batch(ws).await {
        ServerMsg::Batch(batch) => batch.seq,
        other => panic!("expected a batch, got {other:?}"),
    }
}

async fn next_batch(ws: &mut Ws) -> ServerMsg {
    loop {
        match next(ws).await {
            ServerMsg::Turn(_) => continue,
            other => return other,
        }
    }
}

/// The next frame, which must be the turn's status.
async fn turn_status(ws: &mut Ws) -> TurnStatus {
    match next(ws).await {
        ServerMsg::Turn(status) => status,
        other => panic!("expected a turn status, got {other:?}"),
    }
}

#[tokio::test]
async fn at_mp_04_a_simultaneous_turn_ends_when_both_are_ready_or_the_timer_runs_out() {
    let (timers, pending) = mock_clock();
    let (server, addr) = start_with(timers).await;
    let mut game = two_humans();
    game.turn = TurnMode::Simultaneous { timer_secs: 60 };
    let created = server.create_game(game).unwrap();
    let mut a = join(addr, created.game, &token_of(&created, 0))
        .await
        .unwrap();
    let mut b = join(addr, created.game, &token_of(&created, 1))
        .await
        .unwrap();
    assert!(matches!(next(&mut a).await, ServerMsg::Snapshot(_)));
    assert!(matches!(next(&mut b).await, ServerMsg::Snapshot(_)));
    // Each seat is sent the turn's state when it joins: both seats act and both are awaited.
    let joined = turn_status(&mut a).await;
    assert_eq!(joined.acting, vec![SeatId(0), SeatId(1)]);
    assert_eq!(joined.awaiting, vec![SeatId(0), SeatId(1)]);
    assert_eq!(joined.timer_secs, 60);
    assert_eq!(turn_status(&mut b).await, joined);

    // Turn 1: both seats are ready, so the turn ends at once, with no timer run out. Each seat
    // gets the two TurnReady batches, then TurnEnd and the turn-start phase (one phase online).
    send_ready(&mut a).await;
    send_ready(&mut b).await;
    for expected in 0..4 {
        assert_eq!(batch_seq(&mut a).await, expected);
        assert_eq!(batch_seq(&mut b).await, expected);
    }

    // Turn 2 opened with a 60 s timer. Only seat a is ready, so the turn stays open ...
    assert_eq!(latest_length(&pending), Duration::from_secs(60));
    send_ready(&mut a).await;
    assert_eq!(batch_seq(&mut a).await, 4);
    assert_eq!(batch_seq(&mut b).await, 4);
    // Both seats are told seat a is ready: only seat b is still awaited.
    for ws in [&mut a, &mut b] {
        let status = turn_status(ws).await;
        assert_eq!(status.awaiting, vec![SeatId(1)]);
        assert_eq!(status.turn, 2);
    }
    assert!(
        tokio::time::timeout(Duration::from_millis(200), next_batch(&mut b))
            .await
            .is_err()
    );

    // ... until the timer runs out: seat b is timed out (seq 5), then the end of turn (6, 7).
    fire_latest(&pending);
    for expected in 5..8 {
        assert_eq!(batch_seq(&mut a).await, expected);
        assert_eq!(batch_seq(&mut b).await, expected);
    }

    // Turn 3 opened with a timer of its own, and both seats are awaited again.
    assert_eq!(latest_length(&pending), Duration::from_secs(60));
    for ws in [&mut a, &mut b] {
        let status = turn_status(ws).await;
        assert_eq!(status.turn, 3);
        assert_eq!(status.awaiting, vec![SeatId(0), SeatId(1)]);
    }
}

async fn ask_turn_state(ws: &mut Ws, id: u32) -> TurnStateView {
    let bytes = rmp_serde::to_vec_named(&ClientMsg::Query {
        id,
        query: SeatQuery::TurnState,
    })
    .unwrap();
    ws.send(tokio_tungstenite::tungstenite::Message::Binary(
        bytes.into(),
    ))
    .await
    .unwrap();
    loop {
        match next(ws).await {
            ServerMsg::Answer { id: got, body } if got == id => {
                return rmp_serde::from_slice::<TurnStateView>(&body).unwrap();
            }
            _ => {}
        }
    }
}

#[tokio::test]
async fn turn_state_query_tracks_sequential_mover_and_mode() {
    let (server, addr) = start().await;
    let created = server.create_game(two_humans()).unwrap();
    let mut a = join(addr, created.game, &token_of(&created, 0))
        .await
        .unwrap();
    let mut b = join(addr, created.game, &token_of(&created, 1))
        .await
        .unwrap();
    assert!(matches!(next(&mut a).await, ServerMsg::Snapshot(_)));
    assert!(matches!(next(&mut b).await, ServerMsg::Snapshot(_)));

    let before = ask_turn_state(&mut a, 1).await;
    assert_eq!(before.mode, "sequential");
    assert_eq!(before.active, Some(SeatId(0)));
    assert_eq!(before.acting, vec![SeatId(0), SeatId(1)]);

    send_ready(&mut a).await;
    assert_eq!(batch_seq(&mut a).await, 0);
    assert_eq!(batch_seq(&mut b).await, 0);

    let after = ask_turn_state(&mut b, 2).await;
    assert_eq!(after.mode, "sequential");
    assert_eq!(after.active, Some(SeatId(1)));
}
