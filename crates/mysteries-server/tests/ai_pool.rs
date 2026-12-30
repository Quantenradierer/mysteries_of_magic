//! T-118: the server's AI thread pool plays an AI-only game, and the result does not depend
//! on the pool size.

use std::collections::BTreeMap;

use mysteries_ai::runner::{AiGame, AiLimits};
use mysteries_ai::{AiPlayer, Passive};
use mysteries_core::state::SeatController;
use mysteries_core::{Command, GameState};
use mysteries_server::ai_pool::AiPool;
use mysteries_session::pipeline::{PhaseDef, TurnPipeline};
use mysteries_session::{ControllerKind, SessionHost};
use mysteries_std::ids::SeatId;

fn pipeline() -> TurnPipeline {
    let base = PhaseDef {
        id: "test:phase/noop".into(),
        rule: "test:noop".into(),
        window: false,
        before: None,
        after: None,
    };
    let window = PhaseDef {
        id: "test:phase/ai-window".into(),
        rule: String::new(),
        window: true,
        before: None,
        after: Some("test:phase/noop".into()),
    };
    TurnPipeline::build(&[base], &[window]).expect("valid pipeline")
}

fn game(seats: u32) -> AiGame<dyn AiPlayer + Send> {
    let controllers: BTreeMap<SeatId, ControllerKind> = (0..seats)
        .map(|s| (SeatId(s), ControllerKind::Ai))
        .collect();
    let mut host =
        SessionHost::sequential(GameState::new(7, 60, 40), controllers).with_pipeline(pipeline());
    for s in 0..seats {
        let seat = SeatId(s);
        let controller = SeatController::AiProfile {
            profile: "test:ai".into(),
        };
        host.submit(seat, Command::SetSeat { seat, controller })
            .expect("seat set up");
        host.submit(seat, Command::CreateWizard { seat })
            .expect("wizard created");
    }
    let players: Vec<(SeatId, Box<dyn AiPlayer + Send>)> = (0..seats)
        .map(|s| {
            (
                SeatId(s),
                Box::new(Passive::default()) as Box<dyn AiPlayer + Send>,
            )
        })
        .collect();
    AiGame::new(host, players, 4, AiLimits::work(100)).expect("runner builds")
}

#[test]
fn the_pool_has_at_least_one_thread() {
    assert_eq!(AiPool::new(0).threads(), 1);
    assert_eq!(AiPool::new(6).threads(), 6);
    assert!(AiPool::from_env().threads() >= 1);
}

#[test]
fn pools_of_any_size_play_the_same_game() {
    let hashes = |threads: usize| {
        let mut g = game(4);
        AiPool::new(threads).play(&mut g, 5).expect("game runs");
        g.host().log().iter().map(|e| e.hash).collect::<Vec<_>>()
    };
    let one = hashes(1);
    assert!(!one.is_empty());
    assert_eq!(one, hashes(3));
}
