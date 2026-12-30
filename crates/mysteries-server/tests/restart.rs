//! T-053b: a server restart resumes its games. The restored game keeps its ID and seat tokens, its
//! save on disk is a compact one (the last snapshot and the log after it), and its state is the one
//! the game had when the server stopped (NFR-01, LP-09, LP-15).

use crate::support::*;
use mysteries_server::{serve, Server, ServerMsg};
use std::path::PathBuf;
use tokio::net::TcpListener;

fn scratch_dir(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("mysteries-server-{name}-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    dir
}

/// Reads `ws` until it has seen `count` more batches, skipping other frames. Every accepted input is
/// broadcast to every joined seat as a batch, so this waits until the actor has applied that many
/// inputs. Fails on a refusal (which goes to the sender alone) and after 30 s.
async fn await_batches(ws: &mut Ws, count: usize) {
    let wait = async {
        let mut seen = 0;
        while seen < count {
            match next(ws).await {
                ServerMsg::Batch(_) => seen += 1,
                msg @ (ServerMsg::Rejected { .. } | ServerMsg::BadInput { .. }) => {
                    panic!("an input was refused: {msg:?}")
                }
                _ => {}
            }
        }
    };
    tokio::time::timeout(std::time::Duration::from_secs(30), wait)
        .await
        .unwrap_or_else(|_| panic!("fewer than {count} batches arrived"));
}

/// The one game file in `dir`, read past its header (`snapshots` documents the layout).
fn saved_body(
    dir: &std::path::Path,
) -> (mysteries_persist::SaveHeader, mysteries_persist::SaveBody) {
    let file = std::fs::read_dir(dir)
        .unwrap()
        .next()
        .unwrap()
        .unwrap()
        .path();
    let bytes = std::fs::read(file).unwrap();
    let len = u32::from_le_bytes(bytes[..4].try_into().unwrap()) as usize;
    mysteries_persist::open(&bytes[4 + len..]).unwrap()
}

/// Serves `server` on a fresh local port and returns the address and the serving task.
async fn serve_on_port(
    server: &Server,
) -> (
    std::net::SocketAddr,
    tokio::task::JoinHandle<std::io::Result<()>>,
) {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let task = tokio::spawn(serve(listener, server.clone()));
    (addr, task)
}

/// Waits for the seat's snapshot frame, skipping any frames before it.
async fn snapshot_frame(ws: &mut Ws) -> mysteries_server::SeatSnapshot {
    loop {
        match next(ws).await {
            ServerMsg::Snapshot(snapshot) => return snapshot,
            _ => continue,
        }
    }
}

#[tokio::test]
async fn a_restarted_server_resumes_a_game_from_its_snapshot_and_log() {
    let dir = scratch_dir("restart");
    let first = Server::default().with_snapshot_dir(&dir).unwrap();
    let created = first.create_game(two_humans()).unwrap();
    let game = created.game;
    let (token0, token1) = (token_of(&created, 0), token_of(&created, 1));
    let (addr, task) = serve_on_port(&first).await;
    let mut ws0 = join(addr, game, &token0).await.unwrap();
    let mut ws1 = join(addr, game, &token1).await.unwrap();
    // A seat's snapshot is sent when the actor registers its link, so from here on both seats get
    // every batch.
    snapshot_frame(&mut ws0).await;
    snapshot_frame(&mut ws1).await;

    // Seat both humans, give them wizards and end the first turn. The turn's end is a snapshot point.
    // (A tail after it needs an input the new turn accepts; none is sent yet, see the ticket.)
    // Each socket forwards its inputs on its own, so inputs on different sockets reach the actor in
    // any order (T-312): each step waits on seat 0's batches until the actor has applied the inputs
    // before it. A ready before seat 1 is seated would end the turn early.
    for (ws, s) in [(&mut ws0, 0), (&mut ws1, 1)] {
        send(
            ws,
            seat(s),
            mysteries_core::Command::SetSeat {
                seat: seat(s),
                controller: mysteries_core::state::SeatController::RemoteHuman,
            },
        )
        .await;
        send(
            ws,
            seat(s),
            mysteries_core::Command::CreateWizard { seat: seat(s) },
        )
        .await;
    }
    await_batches(&mut ws0, 4).await;
    send_ready(&mut ws0).await;
    await_batches(&mut ws0, 1).await;
    // Seat 1's ready closes the round: its batch and the end of turn's come from one actor step,
    // and the save below is queued on the actor after that step.
    send_ready(&mut ws1).await;
    await_batches(&mut ws0, 2).await;

    let before = first.save_game(game, "settle", "").await.unwrap();
    let before = mysteries_persist::load(&before).unwrap();
    assert!(
        before.log().len() >= 7,
        "the log has the setup, both readies and the end of turn"
    );
    let want_hash = before.state().hash();
    let want_seq = before.log().last().map_or(0, |entry| entry.seq + 1);
    task.abort();
    drop((ws0, ws1, first));

    // The disk copy is compact: it holds a snapshot.
    let (_, body) = saved_body(&dir);
    assert_eq!(body.snapshots.len(), 1, "the disk copy keeps a snapshot");

    let second = Server::default().with_snapshot_dir(&dir).unwrap();
    assert_eq!(second.restore().unwrap(), 1, "the one game comes back");
    let (addr, _task) = serve_on_port(&second).await;
    let mut ws = join(addr, game, &token0).await.unwrap();
    let snapshot = snapshot_frame(&mut ws).await;
    assert_eq!(
        snapshot.hash, want_hash,
        "the resumed state is the stopped state"
    );
    assert_eq!(
        snapshot.seq, want_seq,
        "the resumed log continues where it stopped"
    );

    // IDs do not repeat after a restart.
    assert!(second.create_game(two_humans()).unwrap().game > game);

    // T-809d: a non-snapshot input on the resumed game must keep the file's base snapshot, so a
    // second restart resumes the same state (before the fix the file became a tail-only log).
    send_ready(&mut ws).await;
    await_batches(&mut ws, 1).await;
    let live = second.save_game(game, "live", "").await.unwrap();
    let live = mysteries_persist::load(&live).unwrap();
    let live_hash = live.state().hash();
    let live_next = live.log().last().map_or(0, |entry| entry.seq + 1);
    assert!(live_next > want_seq, "the ready was logged");
    let (_, body) = saved_body(&dir);
    assert_eq!(body.snapshots.len(), 1, "the file keeps its base snapshot");
    drop(ws);
    drop(_task);

    let third = Server::default().with_snapshot_dir(&dir).unwrap();
    assert_eq!(third.restore().unwrap(), 1, "the game comes back again");
    let (addr, _task3) = serve_on_port(&third).await;
    let mut ws = join(addr, game, &token0).await.unwrap();
    let snapshot = snapshot_frame(&mut ws).await;
    assert_eq!(
        snapshot.hash, live_hash,
        "the second restart keeps the state"
    );
    assert_eq!(snapshot.seq, live_next, "the second restart keeps the log");
    // The explicit save of a compact-resumed game loads to the same state.
    let again = third.save_game(game, "again", "").await.unwrap();
    assert_eq!(
        mysteries_persist::load(&again).unwrap().state().hash(),
        live_hash
    );
    let _ = std::fs::remove_dir_all(&dir);
}
