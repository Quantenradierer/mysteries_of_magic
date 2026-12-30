//! T-052 acceptance: a dropped client that acknowledged seq n and reconnects gets the seat
//! snapshot, then the events of every accepted input after n, and nothing older (LP-12).
//! T-164: the replay is what the seat was sent, and a seat past the history cap is
//! resynced with the snapshot alone.

use crate::support::*;
use mysteries_core::state::SeatController;
use mysteries_core::{Command, EventKind};
use mysteries_map::TileRef;
use mysteries_server::{ClientMsg, SeatSnapshot, ServerMsg, HISTORY_CAP};
use mysteries_std::ids::SeatId;

async fn set_seat(ws: &mut Ws, s: u32) {
    let cmd = Command::SetSeat {
        seat: seat(s),
        controller: SeatController::RemoteHuman,
    };
    send(ws, seat(s), cmd).await;
}

/// The seq of the batch a socket receives next, skipping control/status frames.
async fn batch_seq(ws: &mut Ws) -> u64 {
    loop {
        match next(ws).await {
            ServerMsg::Batch(batch) => return batch.seq,
            ServerMsg::Turn(_) | ServerMsg::SeatStatus { .. } => continue,
            other => panic!("expected a batch, got {other:?}"),
        }
    }
}

/// The batch a socket receives next, skipping control/status frames.
async fn batch_of(ws: &mut Ws) -> mysteries_server::SeatBatch {
    loop {
        match next(ws).await {
            ServerMsg::Batch(batch) => return batch,
            ServerMsg::Turn(_) | ServerMsg::SeatStatus { .. } => continue,
            other => panic!("expected a batch, got {other:?}"),
        }
    }
}

/// The next frame that is not a turn status or seat connection status.
async fn next_skipping_turn(ws: &mut Ws) -> ServerMsg {
    loop {
        match next(ws).await {
            ServerMsg::Turn(_) | ServerMsg::SeatStatus { .. } => continue,
            other => return other,
        }
    }
}

async fn snapshot_of(ws: &mut Ws) -> SeatSnapshot {
    match next(ws).await {
        ServerMsg::Snapshot(snapshot) => snapshot,
        other => panic!("expected a snapshot, got {other:?}"),
    }
}

/// A tile's index on plane 0 (row-major, as `mysteries_map::MapSet::index`).
fn tile_index(width: u16, x: u16, y: u16) -> u32 {
    u32::from(y) * u32::from(width) + u32::from(x)
}

/// Seats both seats and gives each a wizard, which spawns need (created in the setup window). Each
/// batch reaches both sockets.
async fn create_wizards(ws0: &mut Ws, ws1: &mut Ws) {
    set_seat(ws0, 0).await;
    batch_seq(ws0).await;
    batch_seq(ws1).await;
    set_seat(ws1, 1).await;
    batch_seq(ws1).await;
    batch_seq(ws0).await;
    send(ws0, seat(0), Command::CreateWizard { seat: seat(0) }).await;
    batch_seq(ws0).await;
    batch_seq(ws1).await;
    send(ws1, seat(1), Command::CreateWizard { seat: seat(1) }).await;
    batch_seq(ws1).await;
    batch_seq(ws0).await;
}

#[tokio::test]
async fn a_reconnecting_seat_gets_the_events_after_its_last_ack() {
    let (server, addr) = start().await;
    let created = server.create_game(two_humans()).unwrap();
    let (token0, token1) = (token_of(&created, 0), token_of(&created, 1));
    let mut ws0 = join(addr, created.game, &token0).await.unwrap();
    let mut ws1 = join(addr, created.game, &token1).await.unwrap();
    assert!(matches!(next(&mut ws0).await, ServerMsg::Snapshot(_)));
    assert!(matches!(next(&mut ws1).await, ServerMsg::Snapshot(_)));

    // Seat 0's command is applied and seen by both seats; seat 0 acknowledges it.
    set_seat(&mut ws0, 0).await;
    let acked = batch_seq(&mut ws0).await;
    assert_eq!(batch_seq(&mut ws1).await, acked);
    send_msg(&mut ws0, &ClientMsg::Ack { seq: acked }).await;

    // Seat 0 drops. Seat 1 keeps playing: this input is after the ack.
    drop(ws0);
    set_seat(&mut ws1, 1).await;
    let after = batch_seq(&mut ws1).await;
    assert!(after > acked);

    // Seat 0 reconnects: the snapshot first, then the events after its ack, and no older ones.
    let mut ws0 = join(addr, created.game, &token0).await.unwrap();
    let ServerMsg::Snapshot(snapshot) = next(&mut ws0).await else {
        panic!("a snapshot first");
    };
    assert_eq!(snapshot.seat, seat(0));
    assert_eq!(
        snapshot.seq,
        after + 1,
        "the snapshot is at the current seq"
    );
    match next(&mut ws0).await {
        ServerMsg::Missed {
            after: from,
            entries,
        } => {
            assert_eq!(from, acked);
            let seqs: Vec<u64> = entries.iter().map(|e| e.seq).collect();
            assert_eq!(seqs, vec![after], "only the events after the ack");
        }
        other => panic!("expected the missed events, got {other:?}"),
    }
}

#[tokio::test]
async fn an_ack_for_a_seq_never_sent_is_refused_and_changes_nothing() {
    let (server, addr) = start().await;
    let created = server.create_game(two_humans()).unwrap();
    let mut ws0 = join(addr, created.game, &token_of(&created, 0))
        .await
        .unwrap();
    assert!(matches!(next(&mut ws0).await, ServerMsg::Snapshot(_)));

    send_msg(&mut ws0, &ClientMsg::Ack { seq: 5 }).await;
    assert!(matches!(next(&mut ws0).await, ServerMsg::BadInput { .. }));
}

#[tokio::test]
async fn a_seat_that_never_acknowledged_gets_no_missed_frame() {
    let (server, addr) = start().await;
    let created = server.create_game(two_humans()).unwrap();
    let token0 = token_of(&created, 0);
    let mut ws0 = join(addr, created.game, &token0).await.unwrap();
    assert!(matches!(next(&mut ws0).await, ServerMsg::Snapshot(_)));
    drop(ws0);

    let mut ws0 = join(addr, created.game, &token0).await.unwrap();
    assert!(matches!(next(&mut ws0).await, ServerMsg::Snapshot(_)));
    // Nothing else is sent: a command from seat 0 is the next frame it gets.
    set_seat(&mut ws0, SeatId(0).0).await;
    assert!(matches!(next(&mut ws0).await, ServerMsg::Batch(_)));
}

#[tokio::test]
async fn a_seat_is_not_replayed_a_move_it_did_not_see_when_it_was_sent() {
    let (server, addr) = start().await;
    let created = server.create_game(two_humans()).unwrap();
    let (token0, token1) = (token_of(&created, 0), token_of(&created, 1));
    let mut ws0 = join(addr, created.game, &token0).await.unwrap();
    let mut ws1 = join(addr, created.game, &token1).await.unwrap();
    assert!(matches!(next(&mut ws0).await, ServerMsg::Snapshot(_)));
    let snap1 = snapshot_of(&mut ws1).await;
    let (w, h) = (snap1.width, snap1.height);
    create_wizards(&mut ws0, &mut ws1).await;

    // Seat 1 acknowledges a batch it saw, then goes offline.
    send(&mut ws0, seat(0), Command::Spawn { x: 0, y: 0 }).await;
    let seen = batch_of(&mut ws1).await;
    assert_eq!(batch_seq(&mut ws0).await, seen.seq);
    let acked = seen.seq;
    let visible1 = seen.visible.clone();
    send_msg(&mut ws1, &ClientMsg::Ack { seq: acked }).await;
    drop(ws1);

    // Seat 1 cannot see the tiles below. Seat 0, an enemy, spawns a unit on a hidden tile and walks it
    // one step to a hidden neighbour: the first pair the server takes (terrain may block a step).
    let hidden = |x: i32, y: i32| {
        u16::try_from(x)
            .ok()
            .zip(u16::try_from(y).ok())
            .is_some_and(|(x, y)| x < w && y < h && !visible1.contains(&tile_index(w, x, y)))
    };
    let mut moved = None;
    'search: for y in 0..i32::from(h) {
        for x in 0..i32::from(w) {
            if !hidden(x, y) {
                continue;
            }
            send(
                &mut ws0,
                seat(0),
                Command::Spawn {
                    x: x as u16,
                    y: y as u16,
                },
            )
            .await;
            let spawned = batch_of(&mut ws0).await;
            let unit = spawned
                .events
                .iter()
                .find_map(|e| match e.kind {
                    EventKind::Spawned { unit, .. } => Some(unit),
                    _ => None,
                })
                .expect("the spawn is seen by its owner");
            for (nx, ny) in [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)] {
                if !hidden(nx, ny) {
                    continue;
                }
                let from = TileRef {
                    plane: 0,
                    x: x as u16,
                    y: y as u16,
                };
                let to = TileRef {
                    plane: 0,
                    x: nx as u16,
                    y: ny as u16,
                };
                send(
                    &mut ws0,
                    seat(0),
                    Command::UnitMove {
                        units: vec![unit],
                        path: vec![from, to],
                    },
                )
                .await;
                if let ServerMsg::Batch(batch) = next_skipping_turn(&mut ws0).await {
                    moved = Some((batch.seq, to));
                    break 'search;
                }
            }
        }
    }
    let (move_seq, to) = moved.expect("the unit takes a step into seat 1's fog");
    // Seat 0 ends its turn, so seat 1 may act.
    send_msg(&mut ws0, &ClientMsg::Ready).await;

    // Seat 1 comes back long enough to scout the second tile with its own spawn, then drops.
    let mut scout = join(addr, created.game, &token1).await.unwrap();
    assert!(matches!(next(&mut scout).await, ServerMsg::Snapshot(_)));
    assert!(matches!(
        next_skipping_turn(&mut scout).await,
        ServerMsg::Missed { .. }
    ));
    send(&mut scout, seat(1), Command::Spawn { x: to.x, y: to.y }).await;
    batch_seq(&mut scout).await;
    drop(scout);

    // Seat 1 reconnects. The tile is seen now, but the move was not when it was sent.
    let mut ws1 = join(addr, created.game, &token1).await.unwrap();
    let snap = snapshot_of(&mut ws1).await;
    assert!(
        snap.visible.contains(&tile_index(w, to.x, to.y)),
        "the scouted tile is visible to seat 1 at reconnect"
    );
    let ServerMsg::Missed { after, entries } = next_skipping_turn(&mut ws1).await else {
        panic!("the missed frame follows the snapshot");
    };
    assert_eq!(after, acked);
    let replayed = entries
        .iter()
        .find(|e| e.seq == move_seq)
        .expect("the move's seq is in the replay range");
    assert!(
        replayed.events.is_empty(),
        "seat 1 was not sent the move, so the replay must not show it: {:?}",
        replayed.events
    );
}

#[tokio::test]
async fn a_seat_past_the_history_cap_gets_a_full_resync() {
    let (server, addr) = start().await;
    let created = server.create_game(two_humans()).unwrap();
    let (token0, token1) = (token_of(&created, 0), token_of(&created, 1));
    let mut ws0 = join(addr, created.game, &token0).await.unwrap();
    let mut ws1 = join(addr, created.game, &token1).await.unwrap();
    assert!(matches!(next(&mut ws0).await, ServerMsg::Snapshot(_)));
    assert!(matches!(next(&mut ws1).await, ServerMsg::Snapshot(_)));
    create_wizards(&mut ws0, &mut ws1).await;

    send(&mut ws0, seat(0), Command::Spawn { x: 0, y: 0 }).await;
    let seen = batch_of(&mut ws1).await;
    assert_eq!(batch_seq(&mut ws0).await, seen.seq);
    let acked = seen.seq;
    send_msg(&mut ws1, &ClientMsg::Ack { seq: acked }).await;
    drop(ws1);

    // Seat 0 plays past the cap while seat 1 is away, so seat 1's ack has left the history.
    let played = HISTORY_CAP + 1;
    for _ in 0..played {
        send(&mut ws0, seat(0), Command::Spawn { x: 0, y: 0 }).await;
    }
    for _ in 0..played {
        batch_seq(&mut ws0).await;
    }

    // Seat 1 reconnects: the snapshot, and no Missed frame. Its next frame is the batch of seat 0's
    // next input.
    let mut ws1 = join(addr, created.game, &token1).await.unwrap();
    assert!(matches!(next(&mut ws1).await, ServerMsg::Snapshot(_)));
    send(&mut ws0, seat(0), Command::Spawn { x: 0, y: 0 }).await;
    let frame = next_skipping_turn(&mut ws1).await;
    assert!(matches!(frame, ServerMsg::Batch(_)), "{frame:?}");
}
