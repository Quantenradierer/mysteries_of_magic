#![allow(dead_code)]
//! Shared by the budget and soak tests (T-118): an AI-only game of core AIs on test content.

use mysteries_ai::core::CoreAi;
use mysteries_ai::runner::{AiGame, AiLimits};
use mysteries_ai::AiPlayer;
use mysteries_persist::setup::{
    ai_build_profile, ai_combat_profile, ai_magic_profile, ai_military_profile,
};
use mysteries_scenarios::Scenario;
use mysteries_std::ids::SeatId;

pub const PROFILE: &str = "test:aiProfile/economy";

pub type SendBox = Box<dyn AiPlayer + Send>;

/// An AI-only game of `seats` core AIs on planes of `size`, on test content.
pub fn ai_game(
    seed: u64,
    seats: u8,
    size: (u16, u16),
    limits: AiLimits,
) -> AiGame<dyn AiPlayer + Send> {
    let mut s = Scenario::new("T-118");
    s.with_test_content();
    s.map_size(size.0, size.1).with_second_plane().new_ai_game(
        seed,
        seats,
        PROFILE,
        "test:race/plainsfolk",
    );
    let content = s.content().clone();
    let host = s.take_host();
    let players: Vec<(SeatId, SendBox)> = (0..u32::from(seats))
        .map(|i| {
            let mut ai = CoreAi::new(ai_build_profile(&content, PROFILE).expect("build block"));
            if let Some(m) = ai_magic_profile(&content, PROFILE) {
                ai = ai.with_magic(m);
            }
            if let Some(c) = ai_combat_profile(&content, PROFILE) {
                ai = ai.with_combat(c);
            }
            if let Some(mil) = ai_military_profile(&content, PROFILE) {
                ai = ai.with_military(mil);
            }
            (SeatId(i), Box::new(ai) as SendBox)
        })
        .collect();
    AiGame::new(host, players, seats, limits).expect("runner builds")
}

/// The state hash after every logged input.
pub fn hashes(g: &AiGame<dyn AiPlayer + Send>) -> Vec<u64> {
    g.host().log().iter().map(|e| e.hash).collect()
}
