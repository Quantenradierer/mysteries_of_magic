//! T-040 acceptance: two humans play sequential turns over the server. Human 2's command during
//! human 1's turn is refused and reaches only its sender (AT-MP-02). Over five turns no frame to
//! a seat carries data about a unit it cannot see (AT-MP-03, NFR-03 groundwork). Every frame is
//! checked against the seat's vision by the auditor in `support`, and the server's state is
//! mirrored by a local `SessionHost` built the same way (`mysteries_server::session_host`).

use crate::support::*;
use mysteries_core::state::{SeatController, TableKey};
use mysteries_core::{Command, EventKind};
use mysteries_map::TileRef;
use mysteries_server::{session_host, SeatBatch, Server, ServerMsg};
use mysteries_session::filter::ViewOp;
use mysteries_session::{ControllerKind, SessionError, SessionHost};
use mysteries_std::ids::SeatId;
use std::collections::BTreeMap;

/// Both clients, the server's replica and what each seat last received.
struct Game {
    server: Server,
    game: u64,
    ws: [Ws; 2],
    replica: SessionHost,
    audit: Auditor,
    /// The last batch each seat received for an accepted input or a turn change.
    seen: [Option<SeatBatch>; 2],
}

impl Game {
    async fn start() -> Self {
        let (server, addr) = start().await;
        let created = server.create_game(two_humans()).unwrap();
        let mut ws = [
            join(addr, created.game, &token_of(&created, 0))
                .await
                .unwrap(),
            join(addr, created.game, &token_of(&created, 1))
                .await
                .unwrap(),
        ];
        let kinds: BTreeMap<SeatId, ControllerKind> = [
            (seat(0), ControllerKind::Remote),
            (seat(1), ControllerKind::Remote),
        ]
        .into_iter()
        .collect();
        let replica = session_host(initial(), kinds);
        let mut audit = Auditor::default();
        for (s, socket) in ws.iter_mut().enumerate() {
            let (raw, msg) = next_frame(socket).await;
            audit.check(replica.state(), seat(s as u32), &raw, &msg);
            assert!(matches!(msg, ServerMsg::Snapshot(_)), "a snapshot first");
        }
        Self {
            server,
            game: created.game,
            ws,
            replica,
            audit,
            seen: [None, None],
        }
    }

    /// One player command. Returns the sender's reply. An accepted command gives each seat one
    /// batch, checked against the replica's state after it; a refused one reaches only the sender.
    async fn command(&mut self, by: u32, cmd: Command) -> ServerMsg {
        let me = by as usize;
        send(&mut self.ws[me], seat(by), cmd.clone()).await;
        let first = next_frame(&mut self.ws[me]).await;
        if !matches!(first.1, ServerMsg::Batch(_)) {
            self.seen = [None, None];
            return first.1;
        }
        let host_msg = self
            .replica
            .submit(seat(by), cmd)
            .expect("the replica admits what the server admits");
        let mut frames = [None, None];
        for s in 0..2 {
            frames[s] = Some(if s == me {
                first.clone()
            } else {
                next_frame(&mut self.ws[s]).await
            });
        }
        for (s, frame) in frames.into_iter().enumerate() {
            let (raw, msg) = frame.unwrap();
            self.audit
                .check(self.replica.state(), seat(s as u32), &raw, &msg);
            self.seen[s] = match &msg {
                ServerMsg::Batch(batch) => {
                    assert_eq!(batch.seq, host_msg.seq, "seq of seat {s}");
                    assert_eq!(batch.hash, host_msg.hash, "hash of seat {s}");
                    Some(batch.clone())
                }
                other => panic!("seat {s}: expected a batch, got {other:?}"),
            };
        }
        first.1
    }

    /// A seat readies. The turn either passes to the next seat or, when it was the last one,
    /// ends: the end-of-turn frames (TurnEnd, then the phases) reach both seats.
    async fn ready(&mut self, by: u32) {
        let me = by as usize;
        send_ready(&mut self.ws[me]).await;
        let host_msg = self
            .replica
            .turn_ready(seat(by))
            .expect("the replica readies");
        let mut msgs = vec![host_msg];
        if self.replica.end_of_turn_due() {
            msgs.extend(
                self.replica
                    .run_end_of_turn()
                    .expect("the replica ends the turn"),
            );
        }
        for s in 0..2 {
            for want in &msgs {
                let (raw, msg) = next_frame(&mut self.ws[s]).await;
                self.audit
                    .check(self.replica.state(), seat(s as u32), &raw, &msg);
                match &msg {
                    ServerMsg::Batch(batch) => {
                        assert_eq!(batch.seq, want.seq, "ready seq of seat {s}");
                        assert_eq!(batch.hash, want.hash, "ready hash of seat {s}");
                        self.seen[s] = Some(batch.clone());
                    }
                    other => panic!("seat {s}: expected a batch, got {other:?}"),
                }
            }
        }
    }

    /// The sender's refusal of a ready out of turn.
    async fn ready_refused(&mut self, by: u32) -> ServerMsg {
        send_ready(&mut self.ws[by as usize]).await;
        next(&mut self.ws[by as usize]).await
    }
}

/// The unit IDs a seat's batch spawned.
fn spawned(batch: &SeatBatch) -> Vec<u32> {
    batch
        .events
        .iter()
        .filter_map(|e| match e.kind {
            EventKind::Spawned { unit, .. } => Some(unit),
            _ => None,
        })
        .collect()
}

fn has_put(batch: &SeatBatch, table: TableKey) -> bool {
    batch
        .patch
        .ops
        .iter()
        .any(|op| matches!(op, ViewOp::Put { table: t, .. } if *t == table))
}

fn has_remove(batch: &SeatBatch, table: TableKey) -> bool {
    batch
        .patch
        .ops
        .iter()
        .any(|op| matches!(op, ViewOp::Remove { table: t, .. } if *t == table))
}

/// Each seat takes its controller and its wizard, then owns its capital (setup commands, logged
/// first; they take no turn).
async fn set_up(g: &mut Game) {
    for s in 0..2 {
        let controller = SeatController::RemoteHuman;
        g.command(
            s,
            Command::SetSeat {
                seat: seat(s),
                controller,
            },
        )
        .await;
    }
    for s in 0..2 {
        g.command(s, Command::CreateWizard { seat: seat(s) }).await;
    }
    let cities: Vec<u32> = g
        .replica
        .state()
        .cities
        .iter()
        .map(|(id, _)| id.0)
        .collect();
    for s in 0..2 {
        let wizard = g.replica.wizard_for(seat(s)).expect("a wizard").0;
        g.command(
            s,
            Command::SetCityOwner {
                city: cities[s as usize],
                wizard,
            },
        )
        .await;
    }
}

#[tokio::test]
async fn an_out_of_turn_command_is_refused_and_reaches_only_its_sender() {
    let mut g = Game::start().await;
    set_up(&mut g).await;

    // Turn 1 belongs to seat 0. Seat 1's spawn and its ready are refused; seat 0 hears nothing.
    let reply = g.command(1, Command::Spawn { x: 50, y: 3 }).await;
    assert_eq!(
        reply,
        ServerMsg::Rejected {
            error: SessionError::NotYourTurn
        }
    );
    assert!(
        g.seen.iter().all(Option::is_none),
        "a refused command reaches no seat"
    );
    assert_eq!(
        g.ready_refused(1).await,
        ServerMsg::Rejected {
            error: SessionError::NotYourTurn
        }
    );

    // Seat 0 spawns a unit seat 1 cannot see (outside 48..52, seat 1's sight): seat 1's batch is empty.
    g.command(0, Command::Spawn { x: 47, y: 3 }).await;
    let a = spawned(g.seen[0].as_ref().unwrap())[0];
    let seat1 = g.seen[1].as_ref().unwrap();
    assert!(
        seat1.patch.ops.is_empty() && seat1.events.is_empty(),
        "seat 1 sees nothing"
    );
    g.ready(0).await;

    // Turn 1, seat 1: its own unit appears; seat 0 cannot see (50, 3) from 47 (sight 45..49).
    g.command(1, Command::Spawn { x: 50, y: 3 }).await;
    let seat0 = g.seen[0].as_ref().unwrap();
    assert!(
        !has_put(seat0, TableKey::Units),
        "seat 0 does not see seat 1's unit"
    );
    g.ready(1).await;
    assert_eq!(
        g.replica.state().meta().turn,
        2,
        "the round ended and turn 2 began"
    );

    // Turn 2, seat 0 steps A into seat 1's sight: seat 1 now sees A move in.
    g.command(
        0,
        Command::Move {
            unit: a,
            dx: 1,
            dy: 0,
        },
    )
    .await;
    let seat1 = g.seen[1].as_ref().unwrap();
    assert!(
        has_put(seat1, TableKey::Units),
        "seat 1 gets A inside its vision"
    );
    assert!(
        seat1
            .events
            .iter()
            .any(|e| matches!(e.kind, EventKind::Moved { unit, .. } if unit == a)),
        "seat 1 gets A's move"
    );

    // Back out of sight: seat 1 loses A, and the move's event is one it may not see.
    g.command(
        0,
        Command::Move {
            unit: a,
            dx: -1,
            dy: 0,
        },
    )
    .await;
    let seat1 = g.seen[1].as_ref().unwrap();
    assert!(
        has_remove(seat1, TableKey::Units),
        "seat 1 loses A when it leaves vision"
    );
    assert!(
        seat1.events.is_empty(),
        "a move out of sight is not sent to seat 1"
    );
}

#[tokio::test]
async fn five_turns_leak_nothing_to_either_seat() {
    let mut g = Game::start().await;
    set_up(&mut g).await;
    let start_turn = g.replica.state().meta().turn;

    let mut seat0_units: Vec<u32> = Vec::new();
    let mut overlaps = 0;
    let mut left_sight = 0;
    for t in 0..5u32 {
        // Seat 0's turn. Seat 1 first tries to move one of seat 0's units out of turn.
        if let Some(&first) = seat0_units.first() {
            let reply = g
                .command(
                    1,
                    Command::Move {
                        unit: first,
                        dx: 1,
                        dy: 0,
                    },
                )
                .await;
            assert_eq!(
                reply,
                ServerMsg::Rejected {
                    error: SessionError::NotYourTurn
                }
            );
        }
        // The earliest unit starts at (47, 3) and walks east onto seat 1's unit at (50, 3); the
        // later ones spawn far from seat 1.
        let (x, y) = if t == 0 { (47, 3) } else { (10, 10 + t as u16) };
        g.command(0, Command::Spawn { x, y }).await;
        let new = spawned(g.seen[0].as_ref().unwrap())[0];
        // Two steps a turn: A walks 47 to 53, into seat 1's sight and back out of it.
        for unit in seat0_units.clone() {
            // A starts at (47, 3) and takes its first two steps on turn 1, so on turn 2 it
            // reaches (49, 3) and steps around seat 1's unit at (50, 3): a legacy move onto a
            // tile another unit holds is refused (), so A takes the diagonal detour.
            let detour = t == 2;
            for i in 0..2 {
                let (dx, dy) = if detour {
                    [(1i8, -1i8), (1, 1)][i]
                } else {
                    (1, 0)
                };
                g.command(0, Command::Move { unit, dx, dy }).await;
                let seen = g.seen[1].as_ref().unwrap();
                overlaps += usize::from(has_put(seen, TableKey::Units));
                left_sight += usize::from(has_remove(seen, TableKey::Units));
            }
        }
        seat0_units.push(new);
        g.ready(0).await;

        // Seat 1's turn: its unit stands on (50, 3) from turn 1; later it spawns one far from
        // seat 0.
        if t == 0 {
            g.command(1, Command::Spawn { x: 50, y: 3 }).await;
        } else {
            g.command(
                1,
                Command::Spawn {
                    x: 20,
                    y: 20 + t as u16,
                },
            )
            .await;
        }
        g.ready(1).await;
    }

    assert_eq!(
        g.replica.state().meta().turn,
        start_turn + 5,
        "five turns played"
    );
    assert!(overlaps > 0, "a seat 0 unit came into seat 1's vision");
    assert!(left_sight > 0, "a seat 0 unit left seat 1's vision");
    assert!(g.audit.frames > 40, "every frame was audited");
    assert!(
        g.audit.hidden_rows_searched > 0,
        "the check searched hidden rows"
    );
}

#[tokio::test]
async fn a_probe_for_a_hidden_unit_gets_the_same_refusal_as_a_missing_one() {
    let mut g = Game::start().await;
    set_up(&mut g).await;
    g.command(0, Command::Spawn { x: 10, y: 10 }).await;
    let hidden = spawned(g.seen[0].as_ref().unwrap())[0];
    g.ready(0).await;

    // Seat 1 moves a unit it cannot see and one that does not exist: both are unknown to it.
    let probe = g
        .command(
            1,
            Command::Move {
                unit: hidden,
                dx: 1,
                dy: 0,
            },
        )
        .await;
    assert_eq!(
        probe,
        ServerMsg::Rejected {
            error: SessionError::Core(mysteries_core::Reject::UnknownUnit(hidden))
        }
    );
    let missing = g
        .command(
            1,
            Command::Move {
                unit: 9999,
                dx: 1,
                dy: 0,
            },
        )
        .await;
    assert_eq!(
        missing,
        ServerMsg::Rejected {
            error: SessionError::Core(mysteries_core::Reject::UnknownUnit(9999))
        }
    );
    assert!(
        g.seen.iter().all(Option::is_none),
        "refusals change nothing"
    );
}

#[tokio::test]
async fn a_setup_command_naming_another_seat_is_refused_by_the_server() {
    let mut g = Game::start().await;
    // Seat 1 tries to set seat 0's controller: the payload names another seat.
    let reply = g
        .command(
            1,
            Command::SetSeat {
                seat: seat(0),
                controller: SeatController::LocalHuman,
            },
        )
        .await;
    assert!(matches!(reply, ServerMsg::BadInput { .. }), "got {reply:?}");
    // The refused input took no seq: seat 0's own setup is seq 0.
    let reply = g
        .command(
            0,
            Command::SetSeat {
                seat: seat(0),
                controller: SeatController::RemoteHuman,
            },
        )
        .await;
    assert!(matches!(reply, ServerMsg::Batch(_)), "got {reply:?}");
    assert_eq!(g.seen[0].as_ref().unwrap().seq, 0);
}

#[tokio::test]
async fn a_seat_cannot_take_another_seats_capital() {
    let mut g = Game::start().await;
    set_up(&mut g).await;
    // Both capitals are owned by now. Seat 1 tries to make its own wizard the owner of seat 0's
    // capital; the wizard names another seat, so the server refuses it and nothing changes.
    let cities: Vec<u32> = g
        .replica
        .state()
        .cities
        .iter()
        .map(|(id, _)| id.0)
        .collect();
    let wizard0 = g.replica.wizard_for(seat(0)).expect("a wizard").0;
    let reply = g
        .command(
            1,
            Command::SetCityOwner {
                city: cities[0],
                wizard: wizard0,
            },
        )
        .await;
    assert!(matches!(reply, ServerMsg::BadInput { .. }), "got {reply:?}");
    assert!(
        g.seen.iter().all(Option::is_none),
        "a refused command reaches no seat"
    );
}

/// The golden save of a finished online game (T-041, AT-MP-10). `MYSTERIES_RECORD_GOLDEN=1` rewrites
/// the save and its sidecar; without it the server's save must equal the committed bytes.
const GOLDEN_SAVE: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../fixtures/online-replay.myst"
);
const GOLDEN_JSON: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../fixtures/online-replay.json"
);
const GOLDEN_TITLE: &str = "Online replay (AT-MP-10)";
const GOLDEN_SAVED_AT: &str = "2026-12-03T00:00:00Z";

/// Writes `bytes` to `path` only when the existing file differs, preserving mtime on no-op runs.
fn write_if_changed(path: &str, bytes: &[u8]) {
    if std::fs::read(path).ok().as_deref() == Some(bytes) {
        return;
    }
    std::fs::write(path, bytes).expect("the golden fixture is written");
}

#[tokio::test]
async fn a_finished_online_game_saves_to_the_golden_fixture() {
    let mut g = Game::start().await;
    set_up(&mut g).await;
    // Three turns, each with a spawn and a dice roll per seat, so the RNG streams take part.
    for t in 0..3u32 {
        g.command(
            0,
            Command::Spawn {
                x: 10 + t as u16,
                y: 10,
            },
        )
        .await;
        g.command(0, Command::Roll { sides: 6 }).await;
        g.ready(0).await;
        g.command(
            1,
            Command::Spawn {
                x: 20,
                y: 20 + t as u16,
            },
        )
        .await;
        g.command(1, Command::Roll { sides: 20 }).await;
        g.ready(1).await;
    }
    let turn = g.replica.state().meta().turn;
    assert_eq!(turn, 4, "three turns after the first");

    let saved = g
        .server
        .save_game(g.game, GOLDEN_TITLE, GOLDEN_SAVED_AT)
        .await
        .expect("the finished game saves");
    let loaded = mysteries_persist::load(&saved).expect("the server's save loads");
    assert_eq!(loaded.state().hash(), g.replica.state().hash());
    assert_eq!(loaded.state().meta().turn, turn);

    let sidecar = serde_json::json!({
        "description": "A finished online game, saved by the server (T-041, AT-MP-10). Re-record with MYSTERIES_RECORD_GOLDEN=1 cargo test -p mysteries-server --test online.",
        "title": GOLDEN_TITLE,
        "saved_at": GOLDEN_SAVED_AT,
        "turn": turn,
        "entries": loaded.log().len(),
        "hash": loaded.state().hash().to_string(),
    });
    let text = format!("{}\n", serde_json::to_string_pretty(&sidecar).unwrap());
    if std::env::var_os("MYSTERIES_RECORD_GOLDEN").is_some() {
        write_if_changed(GOLDEN_SAVE, &saved);
        write_if_changed(GOLDEN_JSON, text.as_bytes());
        return;
    }
    let golden = std::fs::read(GOLDEN_SAVE)
        .expect("fixtures/online-replay.myst exists; re-record with MYSTERIES_RECORD_GOLDEN=1");
    assert!(
        saved == golden,
        "the server's save differs from fixtures/online-replay.myst (re-record on purpose)"
    );
    let want = std::fs::read_to_string(GOLDEN_JSON).expect("the sidecar exists");
    assert_eq!(want, text, "fixtures/online-replay.json is stale");
}

/// T-046a: a seat's unit walks out of the disc it was spawned with, one step a turn, the path
/// the client sends (`UnitMove`, which stamps the mover's vision). The seat keeps the unit in its
/// view and hears each move; the other seat hears nothing of tiles outside its sight.
#[tokio::test]
async fn a_moved_unit_stays_in_its_seats_view() {
    let mut g = Game::start().await;
    set_up(&mut g).await;
    // Four plain tiles in a line, one step each (a plain step is all a turn's points buy): the
    // walk goes from the spawn to the fourth tile, out of the two-tile disc around the spawn.
    let plain = |x: i32, y: i32| {
        let state = g.replica.state();
        let (Ok(x), Ok(y)) = (u16::try_from(x), u16::try_from(y)) else {
            return false;
        };
        state
            .map
            .index(TileRef { plane: 0, x, y })
            .ok()
            .and_then(|i| state.map.get(mysteries_map::LayerKey::Terrain, i))
            .is_some_and(|t| t == 0)
    };
    let (x0, y0, dx, dy) = (0..40i32)
        .flat_map(|y| (0..50i32).map(move |x| (x, y)))
        .flat_map(|(x, y)| [(1, 0), (0, 1)].map(|(dx, dy)| (x, y, dx, dy)))
        .find(|&(x, y, dx, dy)| (1..=4).all(|k| plain(x + k * dx, y + k * dy)))
        .expect("a line of plain tiles");
    let at = |k: i32| TileRef {
        plane: 0,
        x: (x0 + k * dx) as u16,
        y: (y0 + k * dy) as u16,
    };
    g.command(
        0,
        Command::Spawn {
            x: at(0).x,
            y: at(0).y,
        },
    )
    .await;
    let unit = spawned(g.seen[0].as_ref().unwrap())[0];
    g.ready(0).await;
    g.ready(1).await;

    for k in 1..=4 {
        let reply = g
            .command(
                0,
                Command::UnitMove {
                    units: vec![unit],
                    path: vec![at(k - 1), at(k)],
                },
            )
            .await;
        assert!(
            matches!(reply, ServerMsg::Batch(_)),
            "the move is accepted: {reply:?}"
        );
        let mine = g.seen[0].as_ref().unwrap();
        let to = at(k);
        assert!(
            mine.events.iter().any(|e| matches!(
                e.kind,
                EventKind::Moved { unit: u, x, y } if u == unit && (x, y) == (to.x, to.y)
            )),
            "seat 0 hears its unit's move to step {k}"
        );
        assert!(
            has_put(mine, TableKey::Units) && !has_remove(mine, TableKey::Units),
            "seat 0 keeps its unit in view at step {k}"
        );
        let theirs = g.seen[1].as_ref().unwrap();
        assert!(
            theirs.events.is_empty() && theirs.patch.ops.is_empty(),
            "seat 1 hears nothing of a unit it cannot see at step {k}"
        );
        g.ready(0).await;
        g.ready(1).await;
    }
}

/// T-046d: a seat's unit walked with the legacy `Move` (one tile a command, no points) out of its
/// spawn disc stays in its owner's view, and the other seat hears nothing of it.
#[tokio::test]
async fn a_unit_walked_with_move_stays_in_its_seats_view() {
    let mut g = Game::start().await;
    set_up(&mut g).await;
    let plain = |x: i32, y: i32| {
        let state = g.replica.state();
        let (Ok(x), Ok(y)) = (u16::try_from(x), u16::try_from(y)) else {
            return false;
        };
        state
            .map
            .index(TileRef { plane: 0, x, y })
            .ok()
            .and_then(|i| state.map.get(mysteries_map::LayerKey::Terrain, i))
            .is_some_and(|t| t == 0)
    };
    let (x0, y0) = (0..40i32)
        .flat_map(|y| (0..50i32).map(move |x| (x, y)))
        .find(|&(x, y)| (1..=4).all(|k| plain(x + k, y)))
        .expect("a line of four plain tiles");
    g.command(
        0,
        Command::Spawn {
            x: x0 as u16,
            y: y0 as u16,
        },
    )
    .await;
    let unit = spawned(g.seen[0].as_ref().unwrap())[0];
    g.ready(0).await;
    g.ready(1).await;

    for k in 1..=4i32 {
        let reply = g.command(0, Command::Move { unit, dx: 1, dy: 0 }).await;
        assert!(
            matches!(reply, ServerMsg::Batch(_)),
            "the move is accepted: {reply:?}"
        );
        let to = (x0 + k) as u16;
        let mine = g.seen[0].as_ref().unwrap();
        assert!(
            mine.events.iter().any(|e| matches!(
                e.kind,
                EventKind::Moved { unit: u, x, y } if u == unit && (x, y) == (to, y0 as u16)
            )),
            "seat 0 hears its unit's move to step {k}"
        );
        assert!(
            has_put(mine, TableKey::Units) && !has_remove(mine, TableKey::Units),
            "seat 0 keeps its unit in view at step {k}"
        );
        let theirs = g.seen[1].as_ref().unwrap();
        assert!(
            theirs.events.is_empty() && theirs.patch.ops.is_empty(),
            "seat 1 hears nothing of a unit it cannot see at step {k}"
        );
        g.ready(0).await;
        g.ready(1).await;
    }
}

/// T-046d: a seat sees its capital once the setup gives it the capital's owner: the batch that
/// sets the owner carries the capital's row to that seat and no other, and a seat that joins
/// after the setup gets the capital in its snapshot.
#[tokio::test]
async fn a_seat_sees_its_capital_from_the_setup_on() {
    let (server, addr) = start().await;
    let created = server.create_game(two_humans()).unwrap();
    let tokens = [token_of(&created, 0), token_of(&created, 1)];
    let mut ws0 = join(addr, created.game, &tokens[0]).await.unwrap();
    let mut ws1 = join(addr, created.game, &tokens[1]).await.unwrap();
    let _ = next_frame(&mut ws0).await;
    let _ = next_frame(&mut ws1).await;
    let kinds: BTreeMap<SeatId, ControllerKind> = [
        (seat(0), ControllerKind::Remote),
        (seat(1), ControllerKind::Remote),
    ]
    .into_iter()
    .collect();
    let mut g = Game {
        server,
        game: created.game,
        ws: [ws0, ws1],
        replica: session_host(initial(), kinds),
        audit: Auditor::default(),
        seen: [None, None],
    };
    for s in 0..2 {
        g.command(
            s,
            Command::SetSeat {
                seat: seat(s),
                controller: SeatController::RemoteHuman,
            },
        )
        .await;
        g.command(s, Command::CreateWizard { seat: seat(s) }).await;
    }
    let capital = g
        .replica
        .state()
        .cities
        .iter()
        .next()
        .map(|(id, _)| id.0)
        .unwrap();
    let wizard0 = g.replica.wizard_for(seat(0)).expect("a wizard").0;
    g.command(
        0,
        Command::SetCityOwner {
            city: capital,
            wizard: wizard0,
        },
    )
    .await;
    assert!(
        has_put(g.seen[0].as_ref().unwrap(), TableKey::Cities),
        "seat 0 gets its capital in the batch that gives it the capital"
    );
    assert!(
        !has_put(g.seen[1].as_ref().unwrap(), TableKey::Cities),
        "seat 1 does not see seat 0's capital"
    );

    // A seat that joins after the setup gets the capital in its first snapshot.
    let mut again = join(addr, g.game, &tokens[0]).await.unwrap();
    let (_, msg) = next_frame(&mut again).await;
    match msg {
        ServerMsg::Snapshot(snapshot) => assert!(
            snapshot
                .entities
                .iter()
                .any(|(table, _, _)| *table == TableKey::Cities),
            "the snapshot holds the capital"
        ),
        other => panic!("expected a snapshot, got {other:?}"),
    }
}

/// T-848: a seat's Resign, sent out of turn, ends that seat. The other seat keeps playing and the
/// last seat standing wins (a `GameEnded` event reaches both).
#[tokio::test]
async fn a_resign_ends_that_seat_and_the_other_seat_wins() {
    let mut g = Game::start().await;
    set_up(&mut g).await;

    // Turn 1 is seat 0's; seat 1 resigns out of turn and the game ends for the duel.
    let reply = g.command(1, Command::Resign).await;
    assert!(
        matches!(reply, ServerMsg::Batch(_)),
        "a resign is admitted out of turn: {reply:?}"
    );
    for (s, seen) in g.seen.iter().enumerate() {
        let batch = seen.as_ref().unwrap();
        let ended = batch
            .events
            .iter()
            .filter(|e| matches!(&e.kind, EventKind::GameEnded { .. }))
            .count();
        assert_eq!(ended, 2, "seat {s} hears the defeat and the win");
    }
    let loser = g.replica.wizard_for(seat(1)).unwrap();
    assert!(mysteries_core::outcome::is_defeated(
        g.replica.state(),
        loser
    ));

    // A second resign of the defeated seat is refused and changes nothing.
    let again = g.command(1, Command::Resign).await;
    assert!(matches!(again, ServerMsg::Rejected { .. }), "{again:?}");
}
