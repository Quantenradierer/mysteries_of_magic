//! a combat spell cast (`Command::BattleCast`) bypasses turn order exactly like a battle
//! act. Every scheduler admits it for a seat that is not the active one, a held pair member or a
//! paused seat; the until-contact order does not let it consume the pair's alternating move; and
//! the host admits it during an open AI window, so a defending human answers its battle while the
//! window is open (the core then checks the seat leads the side whose turn it is).

use std::collections::BTreeMap;

use mysteries_core::state::SeatController;
use mysteries_core::{Command, GameState};
use mysteries_session::pipeline::{PhaseDef, TurnPipeline};
use mysteries_session::scheduler::{
    BetweenTurnsScheduler, PauseInvolvedScheduler, SequentialScheduler, SimultaneousScheduler,
    TurnScheduler, UntilContactScheduler,
};
use mysteries_session::{Admit, ControllerKind, SessionError, SessionHost};
use mysteries_std::ids::SeatId;

use crate::common::{base, seat, NOOP};

const WINDOW: &str = "test:phase/ai-window";

fn cast_cmd() -> Command {
    Command::BattleCast {
        battle: 999,
        unit: 0,
        spell: "test:bolt".into(),
        target: None,
        extra_mana: 0,
    }
}

fn move_cmd() -> Command {
    Command::UnitMove {
        units: vec![],
        path: vec![],
    }
}

#[test]
fn every_scheduler_admits_a_battle_cast_off_turn() {
    let cast = cast_cmd();
    let act = move_cmd();

    // Sequential: seat 1 is not the active seat, but its battle cast is admitted.
    let mut seq = SequentialScheduler::default();
    seq.begin(1, &[seat(0), seat(1)]);
    assert!(matches!(
        seq.admit(seat(1), &act),
        Admit::Reject(SessionError::NotYourTurn)
    ));
    assert_eq!(
        seq.admit(seat(1), &cast),
        Admit::Apply,
        "sequential admits an off-turn battle cast"
    );

    // Simultaneous: a seat that has ended its turn may still cast in its battle.
    let mut sim = SimultaneousScheduler::default();
    sim.begin(1, &[seat(0), seat(1)]);
    sim.ready(seat(0));
    assert_eq!(sim.admit(seat(0), &cast), Admit::Apply);
    assert!(matches!(sim.admit(seat(0), &act), Admit::Reject(_)));

    // Pause-involved and defender-choice: a paused (in-battle) seat may still cast.
    for paused in [
        PauseInvolvedScheduler::default(),
        PauseInvolvedScheduler::defender_choice(),
    ] {
        let mut sched = paused;
        sched.begin(1, &[seat(0), seat(1)]);
        sched.in_battle(&[seat(0)]);
        assert_eq!(sched.admit(seat(0), &cast), Admit::Apply);
        assert!(matches!(sched.admit(seat(0), &act), Admit::Reject(_)));
    }

    // Between-turns: a ready seat may still cast.
    let mut bt = BetweenTurnsScheduler::default();
    bt.begin(1, &[seat(0), seat(1)]);
    bt.ready(seat(0));
    assert_eq!(bt.admit(seat(0), &cast), Admit::Apply);
}

#[test]
fn until_contact_admits_a_held_seat_cast_but_it_does_not_consume_the_pair_move() {
    let mut sched = UntilContactScheduler::default();
    sched.begin(1, &[seat(0), seat(1)]);
    sched.contacts(&[(seat(0), seat(1))]);
    // The pair's first move goes to seat 0; seat 1 is held.
    assert!(matches!(
        sched.admit(seat(1), &move_cmd()),
        Admit::Reject(SessionError::NotYourTurn)
    ));
    assert_eq!(
        sched.admit(seat(1), &cast_cmd()),
        Admit::Apply,
        "a held seat may cast"
    );

    // Seat 0 takes its move: the pair's move passes to seat 1.
    sched.applied(seat(0), &move_cmd());
    assert!(matches!(
        sched.admit(seat(0), &move_cmd()),
        Admit::Reject(SessionError::NotYourTurn)
    ));
    assert_eq!(sched.admit(seat(1), &move_cmd()), Admit::Apply);

    // Seat 1 casts: the alternating move stays with seat 1, it is not consumed.
    sched.applied(seat(1), &cast_cmd());
    assert_eq!(
        sched.admit(seat(1), &move_cmd()),
        Admit::Apply,
        "the cast did not hand the pair's move to seat 0"
    );
    assert!(matches!(
        sched.admit(seat(0), &move_cmd()),
        Admit::Reject(SessionError::NotYourTurn)
    ));
}

/// Two human seats and two AI seats, as the window tests build them.
fn window_host() -> SessionHost {
    let window = PhaseDef {
        id: WINDOW.into(),
        rule: String::new(),
        window: true,
        before: None,
        after: Some(NOOP.into()),
    };
    let pipeline = TurnPipeline::build(&base(), &[window]).expect("valid pipeline");
    let kinds: BTreeMap<SeatId, ControllerKind> = [
        (seat(0), ControllerKind::Local),
        (seat(1), ControllerKind::Remote),
        (seat(2), ControllerKind::Ai),
        (seat(3), ControllerKind::Ai),
    ]
    .into_iter()
    .collect();
    let mut host =
        SessionHost::sequential(GameState::new(7, 60, 40), kinds).with_pipeline(pipeline);
    for (s, controller) in [
        (0, SeatController::LocalHuman),
        (1, SeatController::RemoteHuman),
        (
            2,
            SeatController::AiProfile {
                profile: "test:ai".into(),
            },
        ),
        (
            3,
            SeatController::AiProfile {
                profile: "test:ai".into(),
            },
        ),
    ] {
        host.submit(
            seat(s),
            Command::SetSeat {
                seat: seat(s),
                controller,
            },
        )
        .unwrap();
        host.submit(seat(s), Command::CreateWizard { seat: seat(s) })
            .unwrap();
    }
    host
}

#[test]
fn a_defending_human_answers_its_battle_while_an_ai_window_is_open() {
    let mut host = window_host();
    host.turn_ready(seat(0)).unwrap();
    host.turn_ready(seat(1)).unwrap();
    host.run_end_of_turn().unwrap();
    assert!(host.window_open(), "the window waits for the AI seats");

    // Seat 0 is not in the window (only the AI seats are). Before the host refused its
    // battle acts and casts with `NotYourTurn`; now the core checks them instead (the battle does
    // not exist here, so it answers `UnknownBattle`).
    for cmd in [
        cast_cmd(),
        Command::BattleAct {
            battle: 999,
            act: mysteries_combat::Act::Done { unit: 0 },
        },
    ] {
        match host.submit(seat(0), cmd) {
            Err(SessionError::Core(_)) => {}
            other => panic!("the core must check the command, not the turn order: {other:?}"),
        }
    }
    // The AI seats' own commands still wait for the window as before.
    assert!(host.window_open());
}

#[test]
fn the_sequential_order_admits_an_off_turn_battle_cast_through_the_host() {
    let mut host = SessionHost::sequential(
        GameState::new(7, 60, 40),
        [
            (seat(0), ControllerKind::Local),
            (seat(1), ControllerKind::Remote),
        ]
        .into_iter()
        .collect(),
    );
    for (s, controller) in [
        (0, SeatController::LocalHuman),
        (1, SeatController::RemoteHuman),
    ] {
        host.submit(
            seat(s),
            Command::SetSeat {
                seat: seat(s),
                controller,
            },
        )
        .unwrap();
        host.submit(seat(s), Command::CreateWizard { seat: seat(s) })
            .unwrap();
    }
    // Seat 0 is active; seat 1's cast is admitted and checked by the core, not by the turn order.
    assert_eq!(host.active_seat(), Some(seat(0)));
    match host.submit(seat(1), cast_cmd()) {
        Err(SessionError::Core(_)) => {}
        other => panic!("the core must check the cast, not the turn order: {other:?}"),
    }
}
