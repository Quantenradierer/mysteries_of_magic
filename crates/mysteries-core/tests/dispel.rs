//! Dispelling an enchantment (MAG-15, AT-MAG-15, T-086, T-250).

use mysteries_core::state::{Enchantment, GameState, TargetRef, WizardWriter};
use mysteries_core::tx::transact;
use mysteries_core::{Command, EventKind, SeatController};
use mysteries_std::ids::{EnchId, SeatId, WizardId};

/// The mana the test wizard starts with.
const MANA: i64 = 1000;

/// A fresh game with seat 0 a local human who has a wizard holding `MANA`, and one enchantment of
/// cost 100 on the world. Each seed is a new game, so the trials are independent.
fn game_with_enchantment(seed: u64) -> (GameState, EnchId) {
    let mut s = GameState::new(seed, 60, 40);
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    let wizard = s
        .wizards
        .iter()
        .next()
        .map(|(id, _)| *id)
        .expect("the seat's wizard");
    transact(&mut s, |tx| {
        WizardWriter::new(tx, wizard).set_mana(MANA);
        Ok(())
    })
    .unwrap();
    let (id, _) = transact(&mut s, |tx| {
        Ok(tx.create_enchantment(Enchantment {
            target: TargetRef::World,
            caster: WizardId(1),
            record: "test:spell/ward".into(),
            upkeep: 0,
            cost: 100,
        }))
    })
    .unwrap();
    (s, id)
}

fn seat_mana(s: &GameState) -> i64 {
    s.wizards.iter().next().expect("the wizard").1.mana
}

fn dispel(s: &mut GameState, id: EnchId, strength: i64, factor: i64) -> bool {
    let before = s.enchantments.contains(&id);
    s.apply(&Command::Dispel {
        enchantment: id.0,
        strength,
        factor,
        mana: 0,
    })
    .unwrap();
    before && !s.enchantments.contains(&id)
}

/// How many of `trials` fresh games (seeds 0..trials) a dispel of `strength` and `factor` clears.
/// The games are independent, so they are played on a few threads (4 s per test on one).
fn removed_in(trials: u64, strength: i64, factor: i64) -> usize {
    let seeds: Vec<u64> = (0..trials).collect();
    std::thread::scope(|scope| {
        let workers: Vec<_> = seeds
            .chunks(125)
            .map(|chunk| {
                scope.spawn(move || {
                    chunk
                        .iter()
                        .filter(|seed| {
                            let (mut s, id) = game_with_enchantment(**seed);
                            dispel(&mut s, id, strength, factor)
                        })
                        .count()
                })
            })
            .collect();
        workers
            .into_iter()
            .map(|w| w.join().expect("a chunk"))
            .sum()
    })
}

#[test]
fn strength_equal_to_cost_removes_about_half_the_time() {
    let trials = 1000;
    let removed = removed_in(trials, 100, 1);
    assert!(
        (450..=550).contains(&removed),
        "removed {removed} of {trials}"
    );
}

#[test]
fn grand_magus_factor_drops_the_chance_to_about_a_third() {
    let trials = 1000;
    let removed = removed_in(trials, 100, 2);
    assert!(
        (300..=370).contains(&removed),
        "removed {removed} of {trials}"
    );
}

#[test]
fn refused_dispel_changes_nothing() {
    let (mut s, id) = game_with_enchantment(3);
    let hash = s.hash();
    let bad = [
        Command::Dispel {
            enchantment: id.0,
            strength: -1,
            factor: 1,
            mana: 0,
        },
        Command::Dispel {
            enchantment: id.0,
            strength: 10,
            factor: 0,
            mana: 0,
        },
        Command::Dispel {
            enchantment: id.0,
            strength: 10,
            factor: 1,
            mana: -5,
        },
        Command::Dispel {
            enchantment: 9999,
            strength: 10,
            factor: 1,
            mana: 0,
        },
        Command::Dispel {
            enchantment: id.0,
            strength: 10,
            factor: 1,
            mana: MANA + 1,
        },
    ];
    for cmd in &bad {
        assert!(s.apply(cmd).is_err(), "{cmd:?} should be refused");
    }
    assert_eq!(s.hash(), hash);
    assert!(s.enchantments.contains(&id));
    assert_eq!(seat_mana(&s), MANA);
}

#[test]
fn the_caster_pays_the_mana_in_the_same_transaction() {
    // Strength 0 gives a 0% chance, so the dispel fails; the mana is spent all the same.
    let (mut s, id) = game_with_enchantment(4);
    s.apply(&Command::Dispel {
        enchantment: id.0,
        strength: 0,
        factor: 1,
        mana: 40,
    })
    .expect("dispel is accepted");
    assert_eq!(seat_mana(&s), MANA - 40);
    assert!(s.enchantments.contains(&id));
}

#[test]
fn a_dispel_may_spend_all_the_mana_the_caster_has() {
    let (mut s, id) = game_with_enchantment(7);
    s.apply(&Command::Dispel {
        enchantment: id.0,
        strength: 1_000_000,
        factor: 1,
        mana: MANA,
    })
    .expect("dispel is accepted");
    assert_eq!(seat_mana(&s), 0);
    assert!(!s.enchantments.contains(&id));
}

#[test]
fn a_failed_dispel_announces_itself_and_keeps_the_enchantment() {
    // Strength 0 gives a 0% chance, so every roll fails (T-210).
    let (mut s, id) = game_with_enchantment(5);
    let out = s
        .apply(&Command::Dispel {
            enchantment: id.0,
            strength: 0,
            factor: 1,
            mana: 0,
        })
        .expect("dispel is accepted");
    assert!(s.enchantments.contains(&id), "the enchantment stays");
    let failed = out.events.iter().find_map(|e| match &e.kind {
        EventKind::DispelFailed {
            enchantment,
            wizard,
        } => Some((*enchantment, *wizard)),
        _ => None,
    });
    let row = s.enchantments.get(&id).expect("row").clone();
    assert_eq!(failed, Some((id.0, row.caster.0)));
}

#[test]
fn a_successful_dispel_emits_no_failure_event() {
    // Strength far above the cost always removes the enchantment.
    let (mut s, id) = game_with_enchantment(6);
    let out = s
        .apply(&Command::Dispel {
            enchantment: id.0,
            strength: 1_000_000,
            factor: 1,
            mana: 0,
        })
        .expect("dispel is accepted");
    assert!(!s.enchantments.contains(&id));
    assert!(!out
        .events
        .iter()
        .any(|e| matches!(e.kind, EventKind::DispelFailed { .. })));
}
