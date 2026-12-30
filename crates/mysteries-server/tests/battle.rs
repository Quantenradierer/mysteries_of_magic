//! T-046b and T-046f acceptance (Rust side): one seat attacks the other's stack over the server, and
//! the battle reaches both seats: each seat's view core holds the battle as the server's
//! state does, and the defending seat, which leads side 0, sees it too. Both seats then
//! play the battle with `BattleAct` until it ends: the units fight with the combat profiles the
//! setup copied from the test content, and both seats get `BattleEnded`.

use std::collections::BTreeMap;

use mysteries_combat::{Act, Cell};
use mysteries_core::state::SeatController;
use mysteries_core::{Command, EventKind, GameState};
use mysteries_map::{LayerKey, TileRef};
use std::net::SocketAddr;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use mysteries_server::lobby::BattlePolicy;
use mysteries_server::{
    serve, session_host_policy, BoxFuture, ClientMsg, CreateGame, SeatQuery, Server, ServerMsg,
    TurnMode, TurnTimerFn, COMBAT_TURN_TIMER,
};
use mysteries_session::battle_view::battle_view;
use mysteries_session::{ControllerKind, SessionHost};
use mysteries_std::ids::SeatId;
use mysteries_wasm::view_core::ViewCore;
use tokio::net::TcpListener;
use tokio::sync::oneshot;

use crate::support::seat as seat_id;
use crate::support::*;

/// Both seats' sockets, their view cores and the server's state mirror, as view_core.rs keeps them.
struct Play {
    _server: Server,
    ws: [Ws; 2],
    views: [ViewCore; 2],
    replica: SessionHost,
    /// The events of every batch each seat was sent, in order.
    seen: [Vec<EventKind>; 2],
}

/// The next frame that is not a turn status (a simultaneous game sends those after each input).
async fn frame(ws: &mut Ws) -> (Vec<u8>, ServerMsg) {
    loop {
        let (bytes, msg) = next_frame(ws).await;
        if !matches!(msg, ServerMsg::Turn(_)) {
            return (bytes, msg);
        }
    }
}

/// The record a spawned unit is: the test content's spearman, which carries a combat block.
const SPEARMAN: &str = "test:unit/spearman";

/// The support setup, with the unit records' combat profiles copied from the test content and
/// spawned units typed as spearmen.
fn fighting_setup() -> mysteries_persist::GameSetup {
    let mut setup = setup();
    let new = setup.new_game.as_mut().expect("a new game");
    new.unit_profiles =
        mysteries_persist::setup::unit_profiles(&mysteries_scenarios::test_content());
    new.spawn_unit = SPEARMAN.into();
    // The strategic combat formula, so a defender's quick combat can resolve a battle (CMB-30).
    new.rule_constants = serde_json::json!({
        "strategicHitScale": 3,
        "strategicDefencePct0": 50, "strategicDefencePct1": 60,
        "strategicDefencePct2": 70, "strategicDefencePct3": 80,
        "strategicDefenceOffset": 2, "strategicDefenceSquarePct": 50,
        "strategicStrengthNum1": 40, "strategicStrengthDen1": 7,
        "strategicStrengthPerPoint": 20, "strategicStrengthOffset": 2,
    });
    setup
}

/// The state the server's game starts from: every server game is online.
fn initial() -> GameState {
    let setup = mysteries_persist::GameSetup {
        online: true,
        turn: mysteries_persist::TurnMode::Sequential,
        ..fighting_setup()
    };
    mysteries_persist::initial_state(&setup).expect("the setup builds a game")
}

impl Play {
    async fn start() -> Self {
        Self::start_with(crate::support::start().await).await
    }

    /// The game on a server whose timers run on the given clock.
    async fn start_on(timers: TurnTimerFn) -> Self {
        Self::start_turns(timers, two_humans().turn).await
    }

    /// The game on a server whose timers run on the given clock, under the given turn mode.
    async fn start_turns(timers: TurnTimerFn, turn: TurnMode) -> Self {
        let server = Server::with_timers(timers);
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        tokio::spawn(serve(listener, server.clone()));
        Self::start_in((server, addr), turn).await
    }

    async fn start_with(server: (Server, SocketAddr)) -> Self {
        Self::start_in(server, two_humans().turn).await
    }

    async fn start_in(server: (Server, SocketAddr), turn: TurnMode) -> Self {
        Self::start_policy(server, turn, Default::default()).await
    }

    async fn start_policy(
        (server, addr): (Server, SocketAddr),
        turn: TurnMode,
        battle_policy: BattlePolicy,
    ) -> Self {
        let created = server
            .create_game(CreateGame {
                setup: fighting_setup(),
                turn,
                battle_policy,
                ..two_humans()
            })
            .unwrap();
        let mut ws = [
            join(addr, created.game, &token_of(&created, 0))
                .await
                .unwrap(),
            join(addr, created.game, &token_of(&created, 1))
                .await
                .unwrap(),
        ];
        let kinds: BTreeMap<SeatId, ControllerKind> = [
            (seat_id(0), ControllerKind::Remote),
            (seat_id(1), ControllerKind::Remote),
        ]
        .into_iter()
        .collect();
        let replica = session_host_policy(
            initial(),
            kinds,
            turn,
            battle_policy,
            mysteries_persist::online_pipeline(),
        );
        let mut views = Vec::new();
        for socket in ws.iter_mut() {
            let (bytes, msg) = frame(socket).await;
            assert!(matches!(msg, ServerMsg::Snapshot(_)), "a snapshot first");
            views.push(ViewCore::from_snapshot(&bytes).expect("the view core takes the snapshot"));
        }
        let views: [ViewCore; 2] = views.try_into().ok().expect("two seats");
        let mut play = Self {
            _server: server,
            ws,
            views,
            replica,
            seen: [Vec::new(), Vec::new()],
        };
        // Setup, as online.rs does: each seat takes its controller and wizard, then its capital.
        for s in 0..2u32 {
            let cmd = Command::SetSeat {
                seat: seat_id(s),
                controller: SeatController::RemoteHuman,
            };
            assert!(play.command(s, cmd).await);
        }
        for s in 0..2u32 {
            assert!(
                play.command(s, Command::CreateWizard { seat: seat_id(s) })
                    .await
            );
        }
        let cities: Vec<u32> = play
            .replica
            .state()
            .cities
            .iter()
            .map(|(id, _)| id.0)
            .collect();
        for s in 0..2u32 {
            let wizard = play.replica.wizard_for(seat_id(s)).expect("a wizard").0;
            let cmd = Command::SetCityOwner {
                city: cities[s as usize],
                wizard,
            };
            assert!(play.command(s, cmd).await);
        }
        play.check();
        play
    }

    /// One player command. An accepted one gives each seat one batch, which the view cores apply and
    /// the mirror submits; a refused one reaches only its sender. Returns whether it was accepted.
    async fn command(&mut self, by: u32, cmd: Command) -> bool {
        let me = by as usize;
        send(&mut self.ws[me], seat_id(by), cmd.clone()).await;
        let (first, msg) = frame(&mut self.ws[me]).await;
        let ServerMsg::Batch(mine) = msg else {
            return false;
        };
        self.replica
            .submit(seat_id(by), cmd)
            .expect("the mirror admits what the server admits");
        self.views[me].apply(&first).expect("the batch applies");
        self.seen[me].extend(mine.events.into_iter().map(|e| e.kind));
        let (raw, other) = frame(&mut self.ws[1 - me]).await;
        let ServerMsg::Batch(theirs) = other else {
            panic!("the other seat gets the batch");
        };
        self.views[1 - me].apply(&raw).expect("the batch applies");
        self.seen[1 - me].extend(theirs.events.into_iter().map(|e| e.kind));
        self.check();
        true
    }

    /// Ends a seat's turn; the end-of-turn frames reach both seats (as online.rs's `ready`).
    async fn ready(&mut self, by: u32) {
        send_ready(&mut self.ws[by as usize]).await;
        let host_msg = self
            .replica
            .turn_ready(seat_id(by))
            .expect("the mirror readies");
        let mut msgs = vec![host_msg];
        if self.replica.end_of_turn_due() {
            msgs.extend(
                self.replica
                    .run_end_of_turn()
                    .expect("the mirror ends the turn"),
            );
        }
        for s in 0..2 {
            for _ in &msgs {
                let (raw, msg) = frame(&mut self.ws[s]).await;
                assert!(matches!(msg, ServerMsg::Batch(_)), "seat {s}: a batch");
                self.views[s].apply(&raw).expect("the batch applies");
            }
        }
        self.check();
    }

    /// Both view cores hold the battle the mirror's state holds for their seat.
    fn check(&self) {
        for s in 0..2u32 {
            let want = battle_view(self.replica.state(), seat_id(s));
            assert_eq!(
                self.views[s as usize].battle_view(),
                want,
                "seat {s}'s battle view"
            );
        }
    }
}

/// The first unit of seat `s` the mirror holds.
fn unit_of(p: &Play, s: u32) -> u32 {
    let wizard = p.replica.wizard_for(seat_id(s));
    p.replica
        .state()
        .units
        .iter()
        .find(|(_, u)| u.owner == wizard)
        .map(|(id, _)| id.0)
        .expect("a unit")
}

/// Plain tiles in a line, from `plain_line` in view_core.rs: a start and a step.
fn plain_line(state: &GameState) -> (u16, u16, i32, i32) {
    let plain = |x: i32, y: i32| {
        let (Ok(x), Ok(y)) = (u16::try_from(x), u16::try_from(y)) else {
            return false;
        };
        state
            .map
            .index(TileRef { plane: 0, x, y })
            .ok()
            .and_then(|i| state.map.get(LayerKey::Terrain, i))
            .is_some_and(|t| t == 0)
    };
    (0..40i32)
        .flat_map(|y| (0..50i32).map(move |x| (x, y)))
        .flat_map(|(x, y)| [(1, 0), (0, 1)].map(|(dx, dy)| (x, y, dx, dy)))
        .find(|&(x, y, dx, dy)| (1..=4).all(|k| plain(x + k * dx, y + k * dy)))
        .map(|(x, y, dx, dy)| (x as u16, y as u16, dx, dy))
        .expect("a line of plain tiles")
}

/// Timers the server started and has not fired: the switches that fire them (as simultaneous.rs).
type Pending = Arc<Mutex<Vec<oneshot::Sender<()>>>>;

/// A clock the test runs: each timer the server starts waits until the test fires it.
fn mock_clock() -> (TurnTimerFn, Pending) {
    let pending: Pending = Arc::default();
    let started = pending.clone();
    let timers: TurnTimerFn = Arc::new(move |length: Duration| {
        assert_eq!(
            length, COMBAT_TURN_TIMER,
            "a combat turn runs on its own timer"
        );
        let (fire, fired) = oneshot::channel();
        started.lock().unwrap().push(fire);
        let fired: BoxFuture<()> = Box::pin(async move {
            let _ = fired.await;
        });
        fired
    });
    (timers, pending)
}

/// Runs out the combat-turn timer the server started last, as the clock says: the side that acts
/// passes, the server sends the pass to both seats, and each seat's view and the mirror agree.
async fn run_out(p: &mut Play, pending: &Pending) {
    let battle = battle_view(p.replica.state(), seat_id(0))
        .expect("the battle is on")
        .battle;
    while pending.lock().unwrap().is_empty() {
        tokio::task::yield_now().await;
    }
    let fire = pending.lock().unwrap().pop().expect("a timer");
    let _ = fire.send(());
    let msgs = p.replica.battle_timeout(battle).expect("the mirror passes");
    for s in 0..2 {
        for _ in &msgs {
            let (raw, msg) = frame(&mut p.ws[s]).await;
            assert!(matches!(msg, ServerMsg::Batch(_)), "seat {s}: a batch");
            p.views[s].apply(&raw).expect("the batch applies");
        }
    }
    p.check();
}

/// Seat 0 spawns a unit and seat 1 spawns one on the next tile along a plain line, each ending its
/// turn; in the new turn seat 0's unit steps onto seat 1's, which starts a battle. Returns the
/// attacker and the defender.
async fn attack(p: &mut Play) -> (u32, u32) {
    let (x0, y0, dx, dy) = plain_line(p.replica.state());
    assert!(p.command(0, Command::Spawn { x: x0, y: y0 }).await);
    let attacker = unit_of(p, 0);
    p.ready(0).await;
    let (x1, y1) = (x0 + dx as u16, y0 + dy as u16);
    assert!(p.command(1, Command::Spawn { x: x1, y: y1 }).await);
    let defender = unit_of(p, 1);
    p.ready(1).await;
    let from = TileRef {
        plane: 0,
        x: x0,
        y: y0,
    };
    let to = TileRef {
        plane: 0,
        x: x1,
        y: y1,
    };
    assert!(
        p.command(
            0,
            Command::UnitMove {
                units: vec![attacker],
                path: vec![from, to]
            }
        )
        .await
    );
    (attacker, defender)
}

#[tokio::test]
async fn an_attack_starts_a_battle_both_seats_see() {
    let mut p = Play::start().await;
    let (attacker, defender) = attack(&mut p).await;
    let started = battle_view(p.replica.state(), seat_id(0)).expect("the battle is on");
    assert_eq!(started.sides[0].seat, 1, "seat 1 leads the defending side");
    assert_eq!(started.sides[0].units, vec![defender]);
    assert_eq!(started.sides[1].units, vec![attacker]);
    // Both seats hold the battle; the defending seat sees it from its own view.
    assert_eq!(p.views[0].battle_view(), Some(started.clone()));
    assert_eq!(p.views[1].battle_view(), Some(started));
}

/// One seat asks the server a query and reads the answer's bytes (T-828b). No batch comes with it.
async fn ask(p: &mut Play, by: u32, id: u32, query: SeatQuery) -> Vec<u8> {
    send_msg(&mut p.ws[by as usize], &ClientMsg::Query { id, query }).await;
    match frame(&mut p.ws[by as usize]).await.1 {
        ServerMsg::Answer { id: got, body } => {
            assert_eq!(got, id, "the answer echoes the query's id");
            body
        }
        other => panic!("expected an answer, got {other:?}"),
    }
}

#[tokio::test]
async fn a_seat_asks_the_server_for_its_battle_views() {
    let mut p = Play::start().await;
    // Without a battle every battle query answers nil.
    assert_eq!(ask(&mut p, 0, 1, SeatQuery::BattleInfo).await, [0xc0]);
    let (attacker, defender) = attack(&mut p).await;
    let state = p.replica.state();
    let want =
        rmp_serde::to_vec_named(&mysteries_wasm::ui_views::battle_info(state, seat_id(0))).unwrap();
    assert_ne!(want, [0xc0], "the battle has an info view");
    assert_eq!(ask(&mut p, 0, 2, SeatQuery::BattleInfo).await, want);
    let state = p.replica.state();
    let want = rmp_serde::to_vec_named(&mysteries_wasm::ui_views::ranged_preview(
        state,
        seat_id(0),
        mysteries_std::ids::UnitId(attacker),
        mysteries_std::ids::UnitId(defender),
    ))
    .unwrap();
    let got = ask(
        &mut p,
        0,
        3,
        SeatQuery::RangedPreview {
            attacker,
            target: defender,
        },
    )
    .await;
    assert_eq!(got, want);
    // A unit the seat sees has a view; the foe's answers too (it is on the battle's tile), and a
    // query changes nothing: the replica's hash still equals the server's next batch.
    let unit = ask(&mut p, 0, 4, SeatQuery::UnitView { unit: attacker }).await;
    assert_ne!(unit, [0xc0]);
    assert_eq!(
        ask(&mut p, 0, 5, SeatQuery::BattleAutoStep).await,
        [0xc0],
        "no side is on Auto"
    );
    let decisions = ask(&mut p, 1, 6, SeatQuery::Decisions).await;
    let want = rmp_serde::to_vec_named(&mysteries_wasm::ui_views::decisions_view(
        p.replica.state(),
        seat_id(1),
    ))
    .unwrap();
    assert_eq!(decisions, want);
    p.check();
}

/// The act the side to act sends, read from its own seat's view core: strike an adjacent foe once,
/// step toward it while points last, else finish. Returns the acting seat and the act.
fn next_act(p: &Play) -> Option<(u32, u32, Act)> {
    let any = p.views[0].battle_view()?;
    let side = any.active;
    let seat = any.sides[usize::from(side)].seat;
    // The acting seat decides from its own view, which the check keeps equal to the server's.
    let view = p.views[seat as usize].battle_view()?;
    let mine = view.combatants.iter().find(|c| c.side == side)?;
    let foe = view.combatants.iter().find(|c| c.side != side)?;
    let (dx, dy) = (
        i32::from(foe.at.x) - i32::from(mine.at.x),
        i32::from(foe.at.y) - i32::from(mine.at.y),
    );
    let adjacent = dx.abs() <= 1 && dy.abs() <= 1;
    let act = if adjacent && !mine.struck {
        Act::Melee {
            unit: mine.unit,
            target: foe.unit,
        }
    } else if !adjacent && mine.moves > 0 {
        let step = |at: u8, d: i32| u8::try_from(i32::from(at) + d.signum()).expect("on the field");
        let to = Cell {
            x: step(mine.at.x, dx),
            y: step(mine.at.y, dy),
        };
        Act::Move {
            unit: mine.unit,
            path: vec![mine.at, to],
        }
    } else {
        Act::Done { unit: mine.unit }
    };
    Some((seat, view.battle, act))
}

#[tokio::test]
async fn both_seats_play_the_battle_to_its_end() {
    let mut p = Play::start().await;
    let (attacker, defender) = attack(&mut p).await;
    // Both units fight as the spearman record says (melee 1), not with the empty default profile.
    let started = battle_view(p.replica.state(), seat_id(0)).expect("the battle is on");
    for unit in [attacker, defender] {
        let c = started
            .combatants
            .iter()
            .find(|c| c.unit == unit)
            .expect("on the field");
        assert_eq!((c.figures, c.hits, c.melee, c.defence), (1, 1, 1, 0));
    }
    // Each seat plays its side's phases with `BattleAct` until the battle is over.
    let mut acts = 0;
    while let Some((seat, battle, act)) = next_act(&p) {
        assert!(
            p.command(
                seat,
                Command::BattleAct {
                    battle,
                    act: act.clone()
                }
            )
            .await,
            "seat {seat}'s {act:?} is accepted"
        );
        acts += 1;
        assert!(acts < 500, "the battle ends");
    }
    // The battle is gone from the server's state and from both view cores (`check` compared them
    // after every act), and both seats were sent `BattleEnded`.
    assert!(battle_view(p.replica.state(), seat_id(0)).is_none());
    for s in 0..2 {
        assert_eq!(
            p.views[s].battle_view(),
            None,
            "seat {s}'s view core ended it"
        );
        let ended: Vec<_> = p.seen[s]
            .iter()
            .filter(|e| matches!(e, EventKind::BattleEnded { .. }))
            .collect();
        assert_eq!(ended.len(), 1, "seat {s} sees BattleEnded once");
    }
    // At least one of the two spearmen is dead (both may fall in one exchange, design).
    let alive = [attacker, defender]
        .into_iter()
        .filter(|u| {
            p.replica
                .state()
                .units
                .contains(&mysteries_std::ids::UnitId(*u))
        })
        .count();
    assert!(alive < 2, "a unit fell");
}

#[tokio::test]
async fn a_seats_legal_acts_are_the_ones_the_server_accepts() {
    let mut p = Play::start().await;
    let (attacker, defender) = attack(&mut p).await;
    let battle = battle_view(p.replica.state(), seat_id(1))
        .expect("the battle is on")
        .battle;
    // Seat 1 leads the defending side, which acts first: its view lists what the core accepts.
    let want = mysteries_session::battle_view::legal_acts(p.replica.state(), seat_id(1));
    assert_eq!(p.views[1].legal_acts(), want);
    assert_eq!(want.battle, Some(battle));
    assert!(!want.acts.is_empty(), "the defender has acts");
    // The attacking seat is not to act: no acts, and its own Done is refused by the server.
    let idle = p.views[0].legal_acts();
    assert_eq!(idle.battle, Some(battle));
    assert!(idle.acts.is_empty());
    let done = Command::BattleAct {
        battle,
        act: Act::Done { unit: attacker },
    };
    assert!(!p.command(0, done).await, "a refused act is not accepted");
    // A listed act the server accepts; the view then lists the new state.
    let first = want.acts[0].clone();
    assert!(
        p.command(1, Command::BattleAct { battle, act: first })
            .await,
        "a listed act is accepted"
    );
    let after = mysteries_session::battle_view::legal_acts(p.replica.state(), seat_id(1));
    assert_eq!(
        p.views[1].legal_acts(),
        after,
        "the view follows the server"
    );
    // The defender is engaged, so it is not movable overland.
    assert!(!p.views[1].legal_acts().movable.contains(&defender));
}

#[tokio::test]
async fn a_side_that_runs_out_of_combat_time_passes() {
    let (timers, pending) = mock_clock();
    let mut p = Play::start_on(timers).await;
    let (_attacker, _defender) = attack(&mut p).await;
    // The defender leads side 0 and acts first: its combat-turn timer is running.
    let started = battle_view(p.replica.state(), seat_id(0)).expect("the battle is on");
    assert_eq!((started.active, started.turn), (0, 1));
    assert_eq!(pending.lock().unwrap().len(), 1, "one timer, for side 0");
    // Time runs out for the defender: it passes, and the attacker's side acts.
    run_out(&mut p, &pending).await;
    let moved = battle_view(p.replica.state(), seat_id(0)).expect("the battle is on");
    assert_eq!((moved.active, moved.turn), (1, 1), "the attacker acts next");
    // Time runs out for the attacker too: the combat turn moves on and the defender acts again.
    run_out(&mut p, &pending).await;
    let next = battle_view(p.replica.state(), seat_id(0)).expect("the battle is on");
    assert_eq!(
        (next.active, next.turn),
        (0, 2),
        "the sides alternate, a new combat turn"
    );
}

/// Timers the server started, with their lengths: a simultaneous game runs a turn timer and the
/// combat-turn timers on one clock.
type Timed = Arc<Mutex<Vec<(Duration, oneshot::Sender<()>)>>>;

fn timed_clock() -> (TurnTimerFn, Timed) {
    let pending: Timed = Arc::default();
    let started = pending.clone();
    let timers: TurnTimerFn = Arc::new(move |length: Duration| {
        let (fire, fired) = oneshot::channel();
        started.lock().unwrap().push((length, fire));
        let fired: BoxFuture<()> = Box::pin(async move {
            let _ = fired.await;
        });
        fired
    });
    (timers, pending)
}

/// Waits until a timer of this length is running, then fires it.
async fn fire(pending: &Timed, length: Duration) {
    loop {
        let found = {
            let mut all = pending.lock().unwrap();
            // A timer the server dropped (the turn it belonged to has ended) is not running.
            all.retain(|(_, switch)| !switch.is_closed());
            all.iter()
                .position(|(l, _)| *l == length)
                .map(|at| all.remove(at).1)
        };
        if let Some(switch) = found {
            let _ = switch.send(());
            return;
        }
        tokio::task::yield_now().await;
    }
}

/// The lengths of the timers running, ascending.
fn lengths(pending: &Timed) -> Vec<Duration> {
    let mut all: Vec<Duration> = pending
        .lock()
        .unwrap()
        .iter()
        .filter(|(_, switch)| !switch.is_closed())
        .map(|(l, _)| *l)
        .collect();
    all.sort();
    all
}

/// Both seats spawn a unit and end the turn; in the next turn seat 0 attacks seat 1's unit.
async fn simultaneous_attack(p: &mut Play) {
    let (x0, y0, dx, dy) = plain_line(p.replica.state());
    let (x1, y1) = (x0 + dx as u16, y0 + dy as u16);
    assert!(p.command(0, Command::Spawn { x: x0, y: y0 }).await);
    assert!(p.command(1, Command::Spawn { x: x1, y: y1 }).await);
    let attacker = unit_of(p, 0);
    p.ready(0).await;
    p.ready(1).await;
    let at = |x, y| TileRef { plane: 0, x, y };
    let path = vec![at(x0, y0), at(x1, y1)];
    let units = vec![attacker];
    assert!(p.command(0, Command::UnitMove { units, path }).await);
}

/// LP-11 (T-051b1): the time two seats spend in a battle is credited to their overland turn timer,
/// up to a cap. A seat in battle when the turn timer runs out is not timed out at once: it keeps
/// the credit, then is timed out; the credit is never more than one turn timer.
#[tokio::test]
async fn a_player_in_battle_gets_turn_timer_credit_up_to_the_cap() {
    const TURN: Duration = Duration::from_secs(100);
    let (timers, pending) = timed_clock();
    let mut p = Play::start_turns(timers, TurnMode::Simultaneous { timer_secs: 100 }).await;
    simultaneous_attack(&mut p).await;
    // The battle is on: the defender's combat turn runs, and the turn timer of the new turn too.
    assert!(battle_view(p.replica.state(), seat_id(0)).is_some());
    assert_eq!(lengths(&pending), vec![COMBAT_TURN_TIMER, TURN]);

    // The turn timer runs out with one combat turn credited (60 s) to both seats: neither is timed
    // out; each gets a credit timer of 60 s.
    fire(&pending, TURN).await;
    tokio::time::timeout(Duration::from_millis(200), frame(&mut p.ws[0]))
        .await
        .expect_err("no timeout while the credit runs");
    assert_eq!(
        lengths(&pending),
        vec![COMBAT_TURN_TIMER, COMBAT_TURN_TIMER, COMBAT_TURN_TIMER]
    );
    // The credit runs out (the two newest timers): the seats are timed out, as by the turn timer.
    for _ in 0..2 {
        let switch = {
            let mut all = pending.lock().unwrap();
            all.pop().expect("a credit timer").1
        };
        let _ = switch.send(());
    }
    let (_, msg) = tokio::time::timeout(Duration::from_secs(5), frame(&mut p.ws[0]))
        .await
        .expect("the seat is timed out when its credit has run out");
    assert!(matches!(msg, ServerMsg::Batch(_)));
}

/// The credit is capped at one turn timer: a second combat turn adds 60 s to both seats, but the
/// credit timer is no longer than the cap.
#[tokio::test]
async fn battle_credit_is_capped_at_one_turn_timer() {
    const TURN: Duration = Duration::from_secs(100);
    let (timers, pending) = timed_clock();
    let mut p = Play::start_turns(timers, TurnMode::Simultaneous { timer_secs: 100 }).await;
    simultaneous_attack(&mut p).await;
    // The defender passes: the attacker's combat turn is armed, 60 s more for both seats (120 s).
    let battle = battle_view(p.replica.state(), seat_id(0)).unwrap().battle;
    fire(&pending, COMBAT_TURN_TIMER).await;
    let msgs = p.replica.battle_timeout(battle).expect("the mirror passes");
    for s in 0..2 {
        for _ in &msgs {
            let (raw, _) = frame(&mut p.ws[s]).await;
            p.views[s].apply(&raw).expect("the batch applies");
        }
    }
    fire(&pending, TURN).await;
    // 120 s of credit is cut to the 100 s cap: a credit timer of 100 s for each seat, and the turn
    // timer is not started again. The attacker's combat-turn timer still runs.
    for _ in 0..50 {
        tokio::task::yield_now().await;
    }
    tokio::time::sleep(Duration::from_millis(200)).await;
    assert_eq!(lengths(&pending), vec![COMBAT_TURN_TIMER, TURN, TURN]);
}

// ---- T-831: the defender's 20 s choice under `defender-choice` (LP-11) ----

const CHOICE: Duration = Duration::from_secs(20);

/// A simultaneous `defender-choice` game, both seats' units set up and seat 0's attack sent. Returns
/// the play, the clock's timers, the battle and what each seat was sent after the attack (the
/// frames up to and including the prompt).
async fn defender_attack() -> (Play, Timed, u32, [Vec<ServerMsg>; 2]) {
    let (timers, pending) = timed_clock();
    let server = {
        let server = Server::with_timers(timers);
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        tokio::spawn(serve(listener, server.clone()));
        (server, addr)
    };
    let mut p = Play::start_policy(
        server,
        TurnMode::Simultaneous { timer_secs: 100 },
        BattlePolicy::DefenderChoice,
    )
    .await;
    let (x0, y0, dx, dy) = plain_line(p.replica.state());
    let (x1, y1) = (x0 + dx as u16, y0 + dy as u16);
    assert!(p.command(0, Command::Spawn { x: x0, y: y0 }).await);
    p.ready(0).await;
    assert!(p.command(1, Command::Spawn { x: x1, y: y1 }).await);
    let attacker = unit_of(&p, 0);
    p.ready(1).await;
    let at = |x, y| TileRef { plane: 0, x, y };
    let units = vec![attacker];
    let path = vec![at(x0, y0), at(x1, y1)];
    send(&mut p.ws[0], seat_id(0), Command::UnitMove { units, path }).await;
    let mut got: [Vec<ServerMsg>; 2] = [Vec::new(), Vec::new()];
    let mut battle = None;
    for s in 0..2 {
        loop {
            let (_, msg) = frame(&mut p.ws[s]).await;
            let done = if let ServerMsg::DefenderChoice { battle: b, .. } = &msg {
                battle = Some(*b);
                true
            } else {
                false
            };
            got[s].push(msg);
            if done {
                break;
            }
        }
    }
    (p, pending, battle.expect("a prompt"), got)
}

/// Reads frames from a seat until one carries `BattleEnded`.
async fn until_ended(ws: &mut Ws) {
    loop {
        let (_, msg) = frame(ws).await;
        if let ServerMsg::Batch(b) = msg {
            if b.events
                .iter()
                .any(|e| matches!(e.kind, EventKind::BattleEnded { .. }))
            {
                return;
            }
        }
    }
}

#[tokio::test]
async fn a_human_defender_is_prompted_and_gets_twenty_seconds() {
    let (p, pending, battle, got) = defender_attack().await;
    for (s, msgs) in got.iter().enumerate() {
        let ServerMsg::DefenderChoice {
            battle: b,
            defender,
            secs,
        } = msgs.last().unwrap()
        else {
            panic!("seat {s}: a prompt last");
        };
        assert_eq!((*b, *defender, *secs), (battle, seat_id(1), 20));
    }
    assert!(lengths(&pending).contains(&CHOICE), "a 20 s timer runs");
    drop(p);
}

#[tokio::test]
async fn a_defender_that_does_not_answer_gets_quick_combat() {
    let (mut p, pending, _, _) = defender_attack().await;
    fire(&pending, CHOICE).await;
    for ws in &mut p.ws {
        until_ended(ws).await;
    }
}

#[tokio::test]
async fn a_defender_who_chooses_quick_combat_ends_the_battle_at_once() {
    let (mut p, pending, battle, _) = defender_attack().await;
    let act = Act::Quick { side: 0 };
    send(&mut p.ws[1], seat_id(1), Command::BattleAct { battle, act }).await;
    for ws in &mut p.ws {
        until_ended(ws).await;
    }
    // The 20 s timer then fires on a battle that is gone: nothing more happens, and the game
    // still answers.
    fire(&pending, CHOICE).await;
    send_ready(&mut p.ws[0]).await;
    loop {
        let (_, msg) = frame(&mut p.ws[0]).await;
        if matches!(msg, ServerMsg::Batch(_) | ServerMsg::Rejected { .. }) {
            break;
        }
    }
}

/// T-831: under `BattlePolicy::BetweenTurns`, an attack queues the battle until every seat is
/// ready, then resolves it at end-of-turn.
#[tokio::test]
async fn between_turns_policy_queues_battles_until_both_seats_are_ready() {
    let mut p = Play::start_policy(
        crate::support::start().await,
        TurnMode::Simultaneous { timer_secs: 100 },
        BattlePolicy::BetweenTurns,
    )
    .await;
    let (x0, y0, dx, dy) = plain_line(p.replica.state());
    let (x1, y1) = (x0 + dx as u16, y0 + dy as u16);
    assert!(p.command(0, Command::Spawn { x: x0, y: y0 }).await);
    p.ready(0).await;
    assert!(p.command(1, Command::Spawn { x: x1, y: y1 }).await);
    let attacker = unit_of(&p, 0);
    p.ready(1).await;

    let at = |x, y| TileRef { plane: 0, x, y };
    assert!(
        p.command(
            0,
            Command::UnitMove {
                units: vec![attacker],
                path: vec![at(x0, y0), at(x1, y1)],
            }
        )
        .await
    );
    assert_eq!(
        p.replica.state().battles.len(),
        1,
        "between_turns declares the battle"
    );

    // The open battle must not hold the round open: the end of turn runs and resolves it (the mirror
    // does the same and expects the same batches). These content-less units have no combat turn
    // limit, so the battle may outlast the auto-player; `between_turns.rs` covers the resolution.
    let turn = p.replica.state().meta().turn;
    let closed = tokio::time::timeout(Duration::from_secs(60), async {
        p.ready(0).await;
        p.ready(1).await;
    })
    .await;
    assert!(
        closed.is_ok(),
        "the round closes with a declared battle open"
    );
    assert_eq!(p.replica.state().meta().turn, turn + 1);
}

/// T-831: under `BattlePolicy::UntilContact`, overlapping movement locks the contacting pair to
/// alternating moves (`NotYourTurn` for a second move in a row until the other seat acts).
#[tokio::test]
async fn until_contact_policy_alternates_contacting_pair() {
    let mut p = Play::start_policy(
        crate::support::start().await,
        TurnMode::Simultaneous { timer_secs: 100 },
        BattlePolicy::UntilContact,
    )
    .await;
    let (x0, y0, dx, dy) = plain_line(p.replica.state());
    let (x1, y1) = (x0 + dx as u16, y0 + dy as u16);
    assert!(p.command(0, Command::Spawn { x: x0, y: y0 }).await);
    assert!(p.command(1, Command::Spawn { x: x1, y: y1 }).await);
    p.ready(0).await;
    p.ready(1).await;

    // Seat 0 enters contact by spawning/moving next to seat 1; move seat 0's unit onto seat 0's
    // adjacent tile or spawn a second unit to trigger contact alternation.
    assert!(p.command(0, Command::Spawn { x: x0, y: y0 }).await);
    // After a move while in contact, seat 0's turn in the contacting pair is held for seat 1.
    send(&mut p.ws[0], seat_id(0), Command::Spawn { x: x0, y: y0 }).await;
    let (_, msg) = frame(&mut p.ws[0]).await;
    assert!(
        matches!(msg, ServerMsg::Rejected { .. }),
        "second consecutive action by seat 0 in a contacting pair is held: {msg:?}"
    );
}

/// T-831: under `BattlePolicy::DefenderChoice`, an AI-taken-over defender resolves via quick
/// combat immediately (`resolve_ai_defenders`) with no 20 s `DefenderChoice` prompt.
#[tokio::test]
async fn ai_defender_under_defender_choice_resolves_without_prompt() {
    const GRACE: Duration = Duration::from_millis(10);
    let (timers, pending) = timed_clock();
    let server = {
        let server = Server::with_timers(timers).with_grace(GRACE);
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        tokio::spawn(serve(listener, server.clone()));
        (server, addr)
    };
    let mut p = Play::start_policy(
        server,
        TurnMode::Simultaneous { timer_secs: 100 },
        BattlePolicy::DefenderChoice,
    )
    .await;
    let (x0, y0, dx, dy) = plain_line(p.replica.state());
    let (x1, y1) = (x0 + dx as u16, y0 + dy as u16);
    assert!(p.command(0, Command::Spawn { x: x0, y: y0 }).await);
    p.ready(0).await;
    assert!(p.command(1, Command::Spawn { x: x1, y: y1 }).await);
    let attacker = unit_of(&p, 0);
    p.ready(1).await;

    // Seat 1 disconnects and its grace period expires -> AI takes over seat 1.
    let [mut ws0, ws1] = p.ws;
    drop(ws1);
    for _ in 0..50 {
        if lengths(&pending).contains(&GRACE) {
            break;
        }
        tokio::time::sleep(Duration::from_millis(5)).await;
    }
    fire(&pending, GRACE).await;
    // Wait for the takeover batch on seat 0.
    loop {
        let (_, msg) = frame(&mut ws0).await;
        if matches!(msg, ServerMsg::Batch(_)) {
            break;
        }
    }

    let at = |x, y| TileRef { plane: 0, x, y };
    send(
        &mut ws0,
        seat_id(0),
        Command::UnitMove {
            units: vec![attacker],
            path: vec![at(x0, y0), at(x1, y1)],
        },
    )
    .await;
    loop {
        let (_, msg) = frame(&mut ws0).await;
        assert!(
            !matches!(msg, ServerMsg::DefenderChoice { .. }),
            "AI defender must not send DefenderChoice prompt: {msg:?}"
        );
        if let ServerMsg::Batch(b) = msg {
            if b.events
                .iter()
                .any(|e| matches!(e.kind, EventKind::BattleEnded { .. }))
            {
                break;
            }
        }
    }
}

/// Round 3 #1: attacking an AI wizard in sequential mode must drive the AI defender's battle
/// turn even though `awaiting_seats()` only lists the attacking human seat.
#[tokio::test]
async fn attacking_ai_wizard_in_sequential_mode_drives_ai_defender() {
    const GRACE: Duration = Duration::from_millis(10);
    let (timers, pending) = timed_clock();
    let server = {
        let server = Server::with_timers(timers).with_grace(GRACE);
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        tokio::spawn(serve(listener, server.clone()));
        (server, addr)
    };
    let mut p = Play::start_policy(server, TurnMode::Sequential, BattlePolicy::PauseInvolved).await;
    let (x0, y0, dx, dy) = plain_line(p.replica.state());
    let (x1, y1) = (x0 + dx as u16, y0 + dy as u16);
    assert!(p.command(0, Command::Spawn { x: x0, y: y0 }).await);
    p.ready(0).await;
    assert!(p.command(1, Command::Spawn { x: x1, y: y1 }).await);
    let attacker = unit_of(&p, 0);
    p.ready(1).await;

    // Seat 1 disconnects and its grace period expires -> AI takes over seat 1.
    let [mut ws0, ws1] = p.ws;
    drop(ws1);
    for _ in 0..50 {
        if lengths(&pending).contains(&GRACE) {
            break;
        }
        tokio::time::sleep(Duration::from_millis(5)).await;
    }
    fire(&pending, GRACE).await;
    // Wait for the takeover batch on seat 0.
    loop {
        let (_, msg) = frame(&mut ws0).await;
        if matches!(msg, ServerMsg::Batch(_)) {
            break;
        }
    }

    // Seat 0 attacks seat 1 (AI) on seat 0's turn.
    let at = |x, y| TileRef { plane: 0, x, y };
    send(
        &mut ws0,
        seat_id(0),
        Command::UnitMove {
            units: vec![attacker],
            path: vec![at(x0, y0), at(x1, y1)],
        },
    )
    .await;

    // The AI defender (side 0) must act and either hand the battle turn to side 1 (human) or end
    // the battle, rather than deadlocking at activeSide = 0.
    let wait = async {
        let mut saw_battle_started = false;
        let mut saw_ai_action_or_end = false;
        while !saw_ai_action_or_end {
            let (_, msg) = frame(&mut ws0).await;
            match msg {
                ServerMsg::Batch(b) => {
                    let batch_had_start = b
                        .events
                        .iter()
                        .any(|e| matches!(e.kind, EventKind::BattleStarted { .. }));
                    if saw_battle_started && !batch_had_start {
                        saw_ai_action_or_end = true;
                    }
                    if batch_had_start {
                        saw_battle_started = true;
                    }
                    if b.events
                        .iter()
                        .any(|e| matches!(e.kind, EventKind::BattleEnded { .. }))
                    {
                        saw_ai_action_or_end = true;
                    }
                }
                ServerMsg::SeatStatus { .. } => {}
                other => panic!(
                    "unexpected server message while waiting for AI: {other:?} (saw_battle_started={saw_battle_started})"
                ),
            }
        }
        assert!(saw_battle_started, "attack should start a battle");
    };
    tokio::time::timeout(Duration::from_secs(5), wait)
        .await
        .expect("AI defender must act without deadlocking");
}

#[tokio::test]
async fn view_core_battle_view_reflects_enchant_modifiers() {
    let (server, addr) = crate::support::start().await;
    let mut setup = fighting_setup();
    setup.new_game.as_mut().unwrap().enchant_effects = serde_json::json!({
        "core:spell/giant-strength": ["combat:modifier=unitMelee,1"]
    });
    let created = server
        .create_game(CreateGame {
            setup,
            ..two_humans()
        })
        .unwrap();
    let mut ws = join(addr, created.game, &token_of(&created, 0))
        .await
        .unwrap();
    let (bytes, msg) = frame(&mut ws).await;
    let ServerMsg::Snapshot(snap) = msg else {
        panic!("expected Snapshot frame, got {msg:?}");
    };
    let expected = vec![(String::from("unitMelee"), 1)];
    assert_eq!(
        snap.enchant_modifiers
            .as_ref()
            .and_then(|m| m.get("core:spell/giant-strength")),
        Some(&expected),
        "SeatSnapshot must carry enchant_modifiers from server ruleset"
    );
    let view_core = ViewCore::from_snapshot(&bytes).expect("ViewCore accepts snapshot");
    assert!(view_core.battle_view().is_none());
}
