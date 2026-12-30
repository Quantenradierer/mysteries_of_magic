//! Resistance rolls (T-090a; CMB-25, AT-CMB-12 mechanic form). The roll is `1d10` on the battle's
//! combat stream and fails when it exceeds the resistance plus its modifiers.
use mysteries_core::tx::transact;
use mysteries_core::GameState;
use mysteries_rules_core::combat::resist;
use mysteries_std::ids::BattleId;

fn game() -> GameState {
    GameState::new_debug(7, 60, 40)
}

/// Casts `count` resistance rolls against `resistance` on one battle and counts the failures.
fn failures(resistance: u32, count: u32) -> u32 {
    let mut s = game();
    let mut failed = 0;
    for _ in 0..count {
        let (fails, _) =
            transact(&mut s, |tx| Ok(resist(tx, BattleId(1), resistance, &[]))).unwrap();
        if fails {
            failed += 1;
        }
    }
    failed
}

#[test]
fn resistance_five_against_a_zero_effect_fails_about_half() {
    // AT-CMB-12: a roll of 6 to 10 fails against resistance 5, so about half of 1,000 casts.
    let failed = failures(5, 1_000);
    assert!((450..=550).contains(&failed), "failed {failed} of 1000");
}

#[test]
fn an_immunity_of_thirty_never_fails() {
    // A +30 immunity puts resistance at 35 or more, above every face of 1d10.
    assert_eq!(failures(35, 1_000), 0);
}
