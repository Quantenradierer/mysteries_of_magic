//! T-104: victory and defeat (WIN-01, WIN-02, WIN-03; AT-WIN-01 and AT-WIN-02 as mechanic forms
//! on neutral test content). The score part is T-104a.
use mysteries_core::conquest::{banish_rivals, begin};
use mysteries_core::options::{OptionValue, RAZE_CITY};
use mysteries_core::outcome::{after_magic, is_defeated, is_ended};
use mysteries_core::ruleset::ConquestRules;
use mysteries_core::state::{City, Components, GameState, SeatController, WizardWriter, OWNER};
use mysteries_core::tx::transact;
use mysteries_core::{Command, EventKind, Reject, Visibility};
use mysteries_rules_core::install_score;
use mysteries_rules_core::score::ScoreConstants;
use mysteries_std::ids::{CityId, SeatId, WizardId};
use mysteries_std::value::Value;

const FORTRESS: &str = "test:city/fortress";
const PLAYER: u32 = 1;
const RIVAL: u32 = 2;
const THIRD: u32 = 3;

/// Wizards `1..=count`, each on its own seat, with the conquest rules naming the fortress.
fn game(count: u32) -> GameState {
    let mut s = GameState::new(7, 60, 40);
    mysteries_rules_core::install(&mut s);
    s.ruleset_mut().conquest = Some(ConquestRules {
        fortress_key: FORTRESS.into(),
        ..Default::default()
    });
    for seat in 0..count {
        s.apply(&Command::SetSeat {
            seat: SeatId(seat),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat: SeatId(seat) })
            .unwrap();
    }
    for wizard in 1..=count {
        // Occupy at once: no raze-or-occupy prompt in these tests.
        transact(&mut s, |tx| {
            WizardWriter::new(tx, WizardId(wizard))
                .set_option(RAZE_CITY.into(), OptionValue::Bool(false));
            Ok::<(), Reject>(())
        })
        .unwrap();
    }
    s
}

/// Gives `owner` a city, with the fortress component when `fortress`. Returns its ID.
fn add_city(s: &mut GameState, owner: u32, fortress: bool) -> CityId {
    let mut c = Components::new();
    c.insert(OWNER.into(), Value::Int(i64::from(owner)));
    if fortress {
        c.insert(FORTRESS.into(), Value::Int(1));
    }
    let (id, _) = transact(s, |tx| {
        Ok::<u32, Reject>(tx.create_city(City { x: 1, y: 1, c }))
    })
    .unwrap();
    CityId(id)
}

fn ended_events(events: &[(EventKind, Visibility)]) -> Vec<(u32, bool)> {
    events
        .iter()
        .filter_map(|(e, _)| match e {
            EventKind::GameEnded {
                wizard, victory, ..
            } => Some((*wizard, *victory)),
            _ => None,
        })
        .collect()
}

/// AT-WIN-01: the player takes the last city of its only rival, and the rival is defeated and
/// the player wins.
#[test]
fn capturing_the_last_rival_city_wins_the_game() {
    let mut s = game(2);
    let rival_city = add_city(&mut s, RIVAL, false);
    let (events, _) = transact(&mut s, |tx| begin(tx, rival_city, WizardId(PLAYER))).unwrap();
    assert_eq!(
        ended_events(&events),
        vec![(RIVAL, false), (PLAYER, true)],
        "the rival is defeated, then the player wins: {events:?}"
    );
    assert!(is_ended(&s));
    assert!(is_defeated(&s, WizardId(RIVAL)));
}

/// AT-WIN-02: the player loses its last city, and the player is defeated (the rival wins).
#[test]
fn losing_the_last_city_is_defeat() {
    let mut s = game(2);
    let player_city = add_city(&mut s, PLAYER, false);
    let (events, _) = transact(&mut s, |tx| begin(tx, player_city, WizardId(RIVAL))).unwrap();
    assert_eq!(ended_events(&events), vec![(PLAYER, false), (RIVAL, true)]);
    assert!(is_defeated(&s, WizardId(PLAYER)));
}

/// Multiplayer: with three wizards, one defeat leaves the game going on, with no winner yet.
#[test]
fn the_game_goes_on_while_two_or_more_remain() {
    let mut s = game(3);
    let rival_city = add_city(&mut s, RIVAL, false);
    add_city(&mut s, THIRD, false);
    let (events, _) = transact(&mut s, |tx| begin(tx, rival_city, WizardId(PLAYER))).unwrap();
    assert_eq!(ended_events(&events), vec![(RIVAL, false)]);
    assert!(!is_ended(&s));
    assert!(!is_defeated(&s, WizardId(PLAYER)));
    assert!(!is_defeated(&s, WizardId(THIRD)));
}

/// A city lost without its owner being eliminated (another city remains) is no defeat.
#[test]
fn losing_one_of_several_cities_is_not_defeat() {
    let mut s = game(2);
    let player_city = add_city(&mut s, PLAYER, false);
    add_city(&mut s, PLAYER, false);
    let (events, _) = transact(&mut s, |tx| begin(tx, player_city, WizardId(RIVAL))).unwrap();
    assert!(ended_events(&events).is_empty(), "{events:?}");
    assert!(!is_ended(&s));
}

/// WIN-02 and WIN-03: a magic victory defeats every other wizard and ends the game once.
#[test]
fn a_magic_victory_ends_the_game_once() {
    let mut s = game(2);
    add_city(&mut s, RIVAL, true);
    transact(&mut s, |tx| banish_rivals(tx, WizardId(PLAYER))).unwrap();
    let (events, _) = transact(&mut s, after_magic).unwrap();
    assert_eq!(ended_events(&events), vec![(RIVAL, false), (PLAYER, true)]);
    let (again, _) = transact(&mut s, after_magic).unwrap();
    assert!(again.is_empty(), "the outcome is recorded once");
}

/// T-260 (WIN-05, AT-WIN-01 score part): the victory event carries the winner's score and
/// percentage, and the defeated wizard's event carries its own. Test constants, Intro difficulty.
#[test]
fn the_victory_event_carries_the_score() {
    let mut s = game(2);
    install_score(
        &mut s,
        ScoreConstants {
            fame_per_point: 2,
            per_spell: 1,
            population_divisor: 2,
            per_defeated_wizard: 50,
            mastery_cast: 250,
            turn_base: 2000,
            turn_step: 2,
            percent_of: 100,
            difficulty_pct: [100, 100, 100, 100, 100],
        },
    );
    let rival_city = add_city(&mut s, RIVAL, false);
    let (events, _) = transact(&mut s, |tx| begin(tx, rival_city, WizardId(PLAYER))).unwrap();
    let figures: Vec<(u32, bool, Option<i64>, Option<i64>)> = events
        .iter()
        .filter_map(|(e, _)| match e {
            EventKind::GameEnded {
                wizard,
                victory,
                score,
                percent,
            } => Some((*wizard, *victory, *score, *percent)),
            _ => None,
        })
        .collect();
    // The player defeated one wizard (50 points), owns no population and no fortress, and the
    // turn term does not apply: 50 raw points, so score 50 and percent 50.
    assert_eq!(
        figures,
        vec![
            (RIVAL, false, Some(0), Some(0)),
            (PLAYER, true, Some(50), Some(50)),
        ]
    );
}

fn ended_kinds(events: &[mysteries_core::Event]) -> Vec<(u32, bool)> {
    let pairs: Vec<(EventKind, Visibility)> = events
        .iter()
        .map(|e| (e.kind.clone(), e.vis.clone()))
        .collect();
    ended_events(&pairs)
}

fn resign(s: &mut GameState, seat: u32) -> Result<mysteries_core::Outcome, Reject> {
    s.apply_envelope(&mysteries_core::CommandEnvelope {
        seq: 0,
        seat: SeatId(seat),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::Resign,
    })
}

/// T-848: a seat with no wizard cannot resign, and the refusal changes nothing.
#[test]
fn resign_from_a_seat_without_a_wizard_is_rejected_and_changes_nothing() {
    let mut s = game(2);
    add_city(&mut s, PLAYER, false);
    let before = s.clone();
    assert_eq!(resign(&mut s, 9).map(|_| ()), Err(Reject::NoWizard(9)));
    assert_eq!(s, before);
}

/// T-848: with two wizards, resigning ends the game and the other wizard wins; the resigned
/// wizard's cities are released.
#[test]
fn resigning_in_a_duel_hands_the_win_to_the_other_wizard() {
    let mut s = game(2);
    let mine = add_city(&mut s, PLAYER, false);
    add_city(&mut s, RIVAL, false);
    let out = resign(&mut s, 0).unwrap();
    assert_eq!(
        ended_kinds(&out.events),
        vec![(PLAYER, false), (RIVAL, true)]
    );
    assert!(is_ended(&s) && is_defeated(&s, WizardId(PLAYER)));
    assert!(mysteries_core::cities::owner_of(&s, mine.0).is_none());
}

/// T-848: with three wizards, one resignation leaves the game going on.
#[test]
fn resigning_with_three_wizards_lets_the_others_continue() {
    let mut s = game(3);
    add_city(&mut s, PLAYER, false);
    add_city(&mut s, RIVAL, false);
    add_city(&mut s, THIRD, false);
    let out = resign(&mut s, 1).unwrap();
    assert_eq!(ended_kinds(&out.events), vec![(RIVAL, false)]);
    assert!(!is_ended(&s));
    // Resigning twice is refused.
    assert!(resign(&mut s, 1).is_err());
    // The last two: the next resignation ends it.
    let out = resign(&mut s, 0).unwrap();
    assert_eq!(
        ended_kinds(&out.events),
        vec![(PLAYER, false), (THIRD, true)]
    );
}

#[test]
fn resigning_during_battle_closes_battle_and_opponent_wins() {
    let mut s = game(3);
    s.ruleset_mut()
        .move_costs
        .set(mysteries_core::units::WALKING, 0, 2);
    s.ruleset_mut().move_points = 4;
    s.ruleset_mut().max_stack = 9;
    s.ruleset_mut().battle_width = 21;
    s.ruleset_mut().battle_height = 22;
    add_city(&mut s, PLAYER, false);
    add_city(&mut s, RIVAL, false);
    add_city(&mut s, THIRD, false);

    let spawn_unit = |s: &mut GameState, seat: u32, x: u16, y: u16| -> u32 {
        let out = s
            .apply_envelope(&mysteries_core::CommandEnvelope {
                seq: 0,
                seat: SeatId(seat),
                turn: s.meta().turn,
                client_ref: None,
                cmd: Command::Spawn { x, y },
            })
            .unwrap();
        match out.events[0].kind {
            EventKind::Spawned { unit, .. } => unit,
            ref other => panic!("not a spawn: {other:?}"),
        }
    };
    let attacker = spawn_unit(&mut s, 0, 5, 5);
    let defender = spawn_unit(&mut s, 1, 6, 5);
    s.apply_envelope(&mysteries_core::CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::UnitMove {
            units: vec![attacker],
            path: vec![
                mysteries_map::TileRef {
                    plane: 0,
                    x: 5,
                    y: 5,
                },
                mysteries_map::TileRef {
                    plane: 0,
                    x: 6,
                    y: 5,
                },
            ],
        },
    })
    .unwrap();
    assert_eq!(s.battles.len(), 1);

    let out = resign(&mut s, 0).unwrap();
    assert!(s.battles.is_empty(), "open battle must close on resign");
    assert!(out.events.iter().any(|e| matches!(
        e.kind,
        EventKind::BattleEnded {
            winner: Some(RIVAL),
            ..
        }
    )));
    assert_eq!(ended_kinds(&out.events), vec![(PLAYER, false)]);
    assert!(s.units.contains(&mysteries_std::ids::UnitId(defender)));
}

#[test]
fn defeated_wizard_loses_units_and_commands_are_rejected_after_defeat_and_game_over() {
    let mut s = game(3);
    add_city(&mut s, PLAYER, false);
    let rival_city = add_city(&mut s, RIVAL, false);
    add_city(&mut s, THIRD, false);
    let rival_unit = transact(&mut s, |tx| {
        Ok::<_, Reject>(tx.create_unit(mysteries_core::state::Unit {
            x: 1,
            y: 1,
            c: std::collections::BTreeMap::new(),
            owner: Some(WizardId(RIVAL)),
            moves_left: 2,
        }))
    })
    .unwrap()
    .0;

    // Capturing RIVAL's only city defeats RIVAL and removes RIVAL's remaining units.
    transact(&mut s, |tx| begin(tx, rival_city, WizardId(PLAYER))).unwrap();
    assert!(is_defeated(&s, WizardId(RIVAL)));
    assert!(!s.units.contains(&rival_unit));

    // Gameplay commands from the defeated seat (seat 1) are rejected with GameOver.
    let err = s
        .apply_envelope(&mysteries_core::CommandEnvelope {
            seq: 0,
            seat: SeatId(1),
            turn: s.meta().turn,
            client_ref: None,
            cmd: Command::EndTurn,
        })
        .unwrap_err();
    assert_eq!(err, Reject::GameOver);

    // Once the last rival resigns, the game is over and the winner's gameplay commands are also rejected.
    resign(&mut s, 2).unwrap();
    assert!(is_ended(&s));
    let err = s
        .apply_envelope(&mysteries_core::CommandEnvelope {
            seq: 0,
            seat: SeatId(0),
            turn: s.meta().turn,
            client_ref: None,
            cmd: Command::EndTurn,
        })
        .unwrap_err();
    assert_eq!(err, Reject::GameOver);
}
