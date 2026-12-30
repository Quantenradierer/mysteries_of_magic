//! Treaty breaking by attack (T-096a, DIP-15, AT-DIP-06) and automatic war (T-096c1, DIP-17).
//! Seat 0 is a human, seats 1 and 2 are AIs; the human's units start at (1,1).

use std::collections::{BTreeMap, BTreeSet};

use crate::common::{run, spawn, t, wizard};
use mysteries_core::diplomacy::{
    at_war, broken_treaty, hidden_relation, TREATY_ALLIANCE, TREATY_NONE, TREATY_PACT, TREATY_WAR,
};
use mysteries_core::options::OptionValue;
use mysteries_core::ruleset::{BreakRules, ConquestRules, DiploRules, Ruleset};
use mysteries_core::state::{
    City, CityWriter, Components, MetaWriter, Relation, SeatController, WizardWriter, OWNER,
};
use mysteries_core::tx::transact;
use mysteries_core::units::WALKING;
use mysteries_core::{Command, EventKind, GameState, Outcome, Reject};
use mysteries_map::path::CostTable;
use mysteries_map::{MapState, TileRef};
use mysteries_std::ids::{CityId, SeatId, WizardId};
use mysteries_std::value::Value;

const FORTRESS: &str = "test:city/fortress";
const POP: &str = "test:city/population";

fn ruleset() -> Ruleset {
    let mut costs = CostTable::default();
    costs.set(WALKING, 0, 2);
    Ruleset {
        move_costs: costs,
        max_stack: 9,
        vision_radius: 2,
        move_points: 60,
        battle_width: 21,
        battle_height: 22,
        combat_base_chance: 30,
        combat_min_chance: 10,
        city_keys: mysteries_core::ruleset::CityKeys {
            population: POP.into(),
            ..Default::default()
        },
        conquest: Some(ConquestRules {
            size_floors: vec![1, 5, 9, 13, 17],
            occupy_fame: vec![0, 0, 1, 2, 3],
            raze_divisor: 10,
            fortress_key: FORTRESS.into(),
            ..Default::default()
        }),
        diplomacy: Some(DiploRules {
            pact_min_dp: 11,
            pact_gain: 20,
            alliance_min_dp: 51,
            alliance_gain: 20,
            threat_temp: -50,
            threat_core: -30,
            breaking: Some(BreakRules {
                relation_die: 20,
                modifier: -200,
                others: -5,
                oath_pact: -10,
                oath_alliance: -20,
                oath_factors: BTreeMap::from([("lawful".to_string(), 2)]),
            }),
            peace: None,
            offers: None,
            ..Default::default()
        }),
        ..Default::default()
    }
}

/// Seat 0 a human, seats 1 and 2 AIs, all in contact.
fn game() -> GameState {
    let mut s = GameState::new_debug(7, 60, 40);
    s.map = MapState::with_seats(s.map.planes.clone(), 3).unwrap();
    *s.ruleset_mut() = ruleset();
    for seat in 0..3u32 {
        let controller = if seat == 0 {
            SeatController::LocalHuman
        } else {
            SeatController::AiProfile {
                profile: "test".into(),
            }
        };
        run(
            &mut s,
            seat,
            Command::SetSeat {
                seat: SeatId(seat),
                controller,
            },
        )
        .unwrap();
        run(&mut s, seat, Command::CreateWizard { seat: SeatId(seat) }).unwrap();
    }
    let ids: Vec<WizardId> = (0..3).map(|seat| wizard(&s, seat)).collect();
    transact(&mut s, |tx| {
        let mut pairs = BTreeSet::new();
        for a in &ids {
            for b in &ids {
                if a < b {
                    pairs.insert((*a, *b));
                }
            }
        }
        MetaWriter::new(tx, ()).set_contacts(pairs);
        Ok::<(), Reject>(())
    })
    .unwrap();
    s
}

/// The AI `ai`'s relation toward `other`, set with a treaty status.
fn set_relation(s: &mut GameState, ai: WizardId, other: WizardId, dp: i64, pact: u8) {
    transact(s, |tx| {
        let mut relations = tx.state().wizards.get(&ai).unwrap().relations.clone();
        relations.insert(
            other,
            Relation {
                dp,
                base: dp,
                initialised: true,
                pact,
                ..Relation::default()
            },
        );
        WizardWriter::new(tx, ai).set_relations(relations);
        Ok::<(), Reject>(())
    })
    .unwrap();
}

fn relation(s: &GameState, ai: WizardId, other: WizardId) -> Relation {
    s.wizards.get(&ai).unwrap().relations[&other].clone()
}

fn moves(s: &mut GameState, seat: u32, unit: u32, path: &[TileRef]) -> Result<Outcome, Reject> {
    run(
        s,
        seat,
        Command::UnitMove {
            units: vec![unit],
            path: path.to_vec(),
        },
    )
}

/// The human's unit at (1,1) attacks the AI's unit at (2,1).
fn human_attacks_ai_unit(s: &mut GameState) -> Outcome {
    let attacker = spawn(s, 0, 1, 1);
    spawn(s, 1, 2, 1);
    moves(s, 0, attacker, &[t(1, 1), t(2, 1)]).expect("the attack starts a battle")
}

/// AT-DIP-06: attacking a pact partner breaks the pact with the DIP-15 penalties: the mutual
/// relation falls by 1d20 (the spec's -40 is the unverified LP figure; DIP-15 follows standard
/// `core rule`), the modifiers go to -200, both are marked as treaty breakers and the other
/// AI's hidden relation toward the breaker falls by 5.
#[test]
fn at_dip_06_attacking_a_pact_partner_breaks_the_pact_with_penalties() {
    let mut s = game();
    let (human, ai, other) = (wizard(&s, 0), wizard(&s, 1), wizard(&s, 2));
    set_relation(&mut s, ai, human, 40, TREATY_PACT);
    let out = human_attacks_ai_unit(&mut s);
    assert!(out
        .events
        .iter()
        .any(|e| matches!(e.kind, EventKind::BattleStarted { .. })));
    let r = relation(&s, ai, human);
    assert_eq!(r.pact, TREATY_NONE, "the pact breaks");
    assert!((20..=39).contains(&r.dp), "DP falls by 1d20, got {}", r.dp);
    assert_eq!((r.treaty, r.exchange, r.peace), (-200, -200, -200));
    assert_eq!(broken_treaty(&s, human, ai), Some(TREATY_PACT));
    assert_eq!(broken_treaty(&s, ai, human), Some(TREATY_PACT));
    assert_eq!(
        hidden_relation(&s, other, human),
        -5,
        "other AIs' relations fall"
    );
    assert_eq!(
        hidden_relation(&s, ai, human),
        -10,
        "the oath-breaker penalty"
    );
    assert!(!at_war(&s, human, ai), "an attack alone is not a war");
}

#[test]
fn a_lawful_breaker_doubles_the_alliance_oath_penalty() {
    let mut s = game();
    let (ai, other) = (wizard(&s, 1), wizard(&s, 2));
    transact(&mut s, |tx| {
        WizardWriter::new(tx, ai).set_personality(Some("lawful".into()));
        Ok::<(), Reject>(())
    })
    .unwrap();
    set_relation(&mut s, ai, other, 60, TREATY_ALLIANCE);
    set_relation(&mut s, other, ai, 60, TREATY_ALLIANCE);
    transact(&mut s, |tx| {
        mysteries_core::diplomacy::break_treaties(tx, ai, other);
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert_eq!(hidden_relation(&s, other, ai), -40);
    let (a, b) = (relation(&s, ai, other), relation(&s, other, ai));
    assert_eq!((a.pact, b.pact), (TREATY_NONE, TREATY_NONE));
    assert_eq!(a.dp, b.dp, "the mutual relation is one value");
}

#[test]
fn attacking_without_a_treaty_changes_no_relation() {
    let mut s = game();
    let (human, ai) = (wizard(&s, 0), wizard(&s, 1));
    set_relation(&mut s, ai, human, 40, TREATY_NONE);
    human_attacks_ai_unit(&mut s);
    assert_eq!(relation(&s, ai, human).dp, 40);
    assert!(s.meta().accumulators.is_empty());
}

/// A city of `owner` at (3,1) with 3 citizens, with a fortress when `fortress`. Raze is off for the
/// human, so a capture occupies at once.
fn ai_city(s: &mut GameState, owner: WizardId, fortress: bool) -> u32 {
    let mut c = Components::new();
    c.insert(OWNER.into(), Value::Int(i64::from(owner.0)));
    c.insert(POP.into(), Value::Int(3));
    let (id, _) = transact(s, |tx| {
        Ok::<u32, Reject>(tx.create_city(City { x: 3, y: 1, c }))
    })
    .unwrap();
    if fortress {
        transact(s, |tx| {
            CityWriter::new(tx, CityId(id)).set_component(FORTRESS.into(), Value::Int(1));
            Ok::<(), Reject>(())
        })
        .unwrap();
    }
    let human = wizard(s, 0).0;
    run(
        s,
        0,
        Command::SetOption {
            wizard: human,
            option: mysteries_core::options::RAZE_CITY.into(),
            value: OptionValue::Bool(false),
        },
    )
    .unwrap();
    id
}

fn war_declared(out: &Outcome, by: WizardId, on: WizardId) -> bool {
    out.events.iter().any(
        |e| matches!(e.kind, EventKind::WarDeclared { by: b, on: o } if b == by.0 && o == on.0),
    )
}

fn approach() -> Vec<TileRef> {
    vec![t(1, 1), t(2, 1), t(3, 1)]
}

/// DIP-17: capturing an AI's city declares war between the two wizards, ending their pact.
#[test]
fn capturing_an_ai_city_declares_war() {
    let mut s = game();
    let (human, ai) = (wizard(&s, 0), wizard(&s, 1));
    set_relation(&mut s, ai, human, 40, TREATY_PACT);
    ai_city(&mut s, ai, false);
    let unit = spawn(&mut s, 0, 1, 1);
    let out = moves(&mut s, 0, unit, &approach()).unwrap();
    assert!(out
        .events
        .iter()
        .any(|e| matches!(e.kind, EventKind::CityCaptured { .. })));
    assert!(war_declared(&out, human, ai));
    assert!(at_war(&s, human, ai));
    assert_eq!(relation(&s, ai, human).pact, TREATY_WAR);
    assert_eq!(
        broken_treaty(&s, human, ai),
        Some(TREATY_PACT),
        "the war broke the pact"
    );
}

/// DIP-17: attacking an AI's fortress declares war as the battle starts.
#[test]
fn attacking_an_ai_fortress_declares_war() {
    let mut s = game();
    let (human, ai) = (wizard(&s, 0), wizard(&s, 1));
    set_relation(&mut s, ai, human, 0, TREATY_NONE);
    ai_city(&mut s, ai, true);
    spawn(&mut s, 1, 3, 1);
    let unit = spawn(&mut s, 0, 1, 1);
    let out = moves(&mut s, 0, unit, &approach()).unwrap();
    assert!(out
        .events
        .iter()
        .any(|e| matches!(e.kind, EventKind::BattleStarted { .. })));
    assert!(war_declared(&out, human, ai));
    assert!(at_war(&s, ai, human));
}

#[test]
fn attacking_any_ai_city_declares_war() {
    let mut s = game();
    let (human, ai) = (wizard(&s, 0), wizard(&s, 1));
    set_relation(&mut s, ai, human, 0, TREATY_NONE);
    ai_city(&mut s, ai, false);
    spawn(&mut s, 1, 3, 1);
    let unit = spawn(&mut s, 0, 1, 1);
    let out = moves(&mut s, 0, unit, &approach()).unwrap();
    assert!(war_declared(&out, human, ai));
    assert!(at_war(&s, human, ai));
}

#[test]
fn a_second_capture_while_at_war_declares_nothing_new() {
    let mut s = game();
    let (human, ai) = (wizard(&s, 0), wizard(&s, 1));
    set_relation(&mut s, ai, human, 0, TREATY_WAR);
    ai_city(&mut s, ai, false);
    let unit = spawn(&mut s, 0, 1, 1);
    let out = moves(&mut s, 0, unit, &approach()).unwrap();
    assert!(!war_declared(&out, human, ai));
    assert!(at_war(&s, human, ai));
}

fn threat_game() -> (GameState, WizardId, WizardId) {
    use mysteries_core::ruleset::{DiploRules, OfferRules, PeaceRules};
    fn pay_hook(
        tx: &mut mysteries_core::tx::Tx,
        _them: WizardId,
        me: WizardId,
        gold: i64,
    ) -> Result<i64, mysteries_core::Reject> {
        let cur = tx.state().wizards.get(&me).map_or(0, |w| w.gold);
        WizardWriter::new(tx, me).set_gold(cur.saturating_add(gold));
        Ok(gold)
    }
    let mut s = game();
    s.ruleset_mut().diplomacy = Some(DiploRules {
        threat_temp: -50,
        threat_core: -30,
        peace: Some(PeaceRules {
            gain: 40,
            duration_base: 7,
            duration_die: 6,
        }),
        offers: Some(OfferRules {
            threat_payout_pct: 25,
            ..Default::default()
        }),
        ..Default::default()
    });
    s.phase_rules_mut()
        .set_diplo_hooks(mysteries_core::DiploHooks {
            pay_after_threat: Some(pay_hook),
            ..Default::default()
        });
    let (human, ai) = (wizard(&s, 0), wizard(&s, 1));
    transact(&mut s, |tx| {
        MetaWriter::new(tx, ()).set_contacts(std::collections::BTreeSet::from([(human, ai)]));
        WizardWriter::new(tx, ai).set_gold(200);
        WizardWriter::new(tx, human).set_gold(10);
        Ok::<(), mysteries_core::Reject>(())
    })
    .unwrap();
    (s, human, ai)
}

#[test]
fn threat_pays_at_most_once_per_turn() {
    let (mut s, human, ai) = threat_game();
    set_relation(&mut s, ai, human, 40, TREATY_NONE);
    let cmd = mysteries_core::Command::DiploPropose {
        to: ai.0,
        offer: mysteries_core::DiploOffer::Threat,
    };
    let first = s
        .apply(&cmd)
        .unwrap()
        .events
        .iter()
        .any(|e| matches!(e.kind, EventKind::DiplomacyProposal { accepted: true, .. }));
    assert!(first, "first threat in a turn yields gold");
    assert_eq!(s.wizards.get(&human).unwrap().gold, 60);

    let second = s
        .apply(&cmd)
        .unwrap()
        .events
        .iter()
        .any(|e| matches!(e.kind, EventKind::DiplomacyProposal { accepted: true, .. }));
    assert!(!second, "second threat in the same turn must not pay gold");
    assert_eq!(s.wizards.get(&human).unwrap().gold, 60);
}

#[test]
fn threat_refuses_payout_below_cold_shoulder_threshold() {
    let (mut s, human, ai) = threat_game();
    // After -30 core and -50 cold_shoulder, dp + cold_shoulder = -110 < -100.
    set_relation(&mut s, ai, human, -30, TREATY_NONE);
    let out = s
        .apply(&mysteries_core::Command::DiploPropose {
            to: ai.0,
            offer: mysteries_core::DiploOffer::Threat,
        })
        .unwrap();
    assert!(out.events.iter().any(|e| matches!(
        e.kind,
        EventKind::DiplomacyProposal {
            accepted: false,
            ..
        }
    )));
    assert_eq!(s.wizards.get(&human).unwrap().gold, 10);
}

#[test]
fn threat_at_war_does_not_end_war() {
    let (mut s, human, ai) = threat_game();
    set_relation(&mut s, ai, human, 0, TREATY_WAR);
    let out = s
        .apply(&mysteries_core::Command::DiploPropose {
            to: ai.0,
            offer: mysteries_core::DiploOffer::Threat,
        })
        .unwrap();
    assert!(out.events.iter().any(|e| matches!(
        e.kind,
        EventKind::DiplomacyProposal {
            accepted: false,
            ..
        }
    )));
    assert!(at_war(&s, human, ai));
}

#[test]
fn two_human_wizards_can_be_at_war_via_declare_war() {
    let mut s = GameState::new_debug(9, 20, 20);
    s.map = MapState::with_seats(s.map.planes.clone(), 2).unwrap();
    *s.ruleset_mut() = ruleset();
    for seat in 0..2u32 {
        run(
            &mut s,
            seat,
            Command::SetSeat {
                seat: SeatId(seat),
                controller: SeatController::LocalHuman,
            },
        )
        .unwrap();
        run(&mut s, seat, Command::CreateWizard { seat: SeatId(seat) }).unwrap();
    }
    let p1 = wizard(&s, 0);
    let p2 = wizard(&s, 1);

    assert!(!at_war(&s, p1, p2));
    let ((ev, _), _) = transact(&mut s, |tx| {
        let ev = mysteries_core::diplomacy::declare_war(tx, p1, p2);
        Ok((ev, Vec::<()>::new()))
    })
    .unwrap();
    assert!(matches!(
        ev,
        Some((EventKind::WarDeclared { by, on }, _)) if by == p1.0 && on == p2.0
    ));
    assert!(at_war(&s, p1, p2));
    assert_eq!(mysteries_core::diplomacy::status(&s, p1, p2), TREATY_WAR);
}

#[test]
fn two_human_wizards_at_war_can_propose_and_accept_peace() {
    use mysteries_core::diplomacy::{TREATY_ALLIANCE, TREATY_KIND, TREATY_NONE, TREATY_PACT};
    use mysteries_core::state::MetaWriter;
    use mysteries_core::DiploOffer;

    let mut s = GameState::new_debug(11, 20, 20);
    s.map = MapState::with_seats(s.map.planes.clone(), 2).unwrap();
    *s.ruleset_mut() = ruleset();
    for seat in 0..2u32 {
        run(
            &mut s,
            seat,
            Command::SetSeat {
                seat: SeatId(seat),
                controller: SeatController::LocalHuman,
            },
        )
        .unwrap();
        run(&mut s, seat, Command::CreateWizard { seat: SeatId(seat) }).unwrap();
    }
    let p1 = wizard(&s, 0);
    let p2 = wizard(&s, 1);

    transact(&mut s, |tx| {
        let mut contacts = tx.state().meta().contacts.clone();
        contacts.insert((p1, p2));
        MetaWriter::new(tx, ()).set_contacts(contacts);
        mysteries_core::diplomacy::declare_war(tx, p1, p2);
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert!(at_war(&s, p1, p2));

    let pending_treaty = |s: &GameState| {
        s.decisions
            .iter()
            .find(|(_, d)| d.kind == TREATY_KIND)
            .map(|(id, _)| id.0)
            .expect("treaty decision opened for seat 1")
    };

    // Seat 0 proposes Peace to seat 1.
    run(
        &mut s,
        0,
        Command::DiploPropose {
            to: p2.0,
            offer: DiploOffer::Peace,
        },
    )
    .unwrap();
    let decision = pending_treaty(&s);

    // Seat 1 accepts Peace.
    let out = run(
        &mut s,
        1,
        Command::Decide {
            decision,
            option: "accept".into(),
        },
    )
    .unwrap();
    assert!(out.events.iter().any(|e| matches!(
        e.kind,
        EventKind::DiplomacyProposal {
            from,
            to,
            offer: DiploOffer::Peace,
            accepted: true
        } if from == p1.0 && to == p2.0
    )));
    assert!(!at_war(&s, p1, p2));
    assert_eq!(mysteries_core::diplomacy::status(&s, p1, p2), TREATY_NONE);

    // Seat 0 proposes Pact, seat 1 accepts.
    run(
        &mut s,
        0,
        Command::DiploPropose {
            to: p2.0,
            offer: DiploOffer::Pact,
        },
    )
    .unwrap();
    let decision = pending_treaty(&s);
    run(
        &mut s,
        1,
        Command::Decide {
            decision,
            option: "accept".into(),
        },
    )
    .unwrap();
    assert_eq!(mysteries_core::diplomacy::status(&s, p1, p2), TREATY_PACT);

    // Seat 0 proposes Alliance, seat 1 accepts.
    run(
        &mut s,
        0,
        Command::DiploPropose {
            to: p2.0,
            offer: DiploOffer::Alliance,
        },
    )
    .unwrap();
    let decision = pending_treaty(&s);
    run(
        &mut s,
        1,
        Command::Decide {
            decision,
            option: "accept".into(),
        },
    )
    .unwrap();
    assert_eq!(
        mysteries_core::diplomacy::status(&s, p1, p2),
        TREATY_ALLIANCE
    );

    // Seat 0 breaks the alliance unilaterally.
    run(
        &mut s,
        0,
        Command::DiploPropose {
            to: p2.0,
            offer: DiploOffer::BreakAlliance,
        },
    )
    .unwrap();
    assert_eq!(mysteries_core::diplomacy::status(&s, p1, p2), TREATY_NONE);
}

#[test]
fn peace_is_refused_during_battle_and_war_clears_pending_treaty_offers() {
    let mut s = GameState::new_debug(7, 60, 40);
    s.map = mysteries_map::MapState::with_seats(s.map.planes.clone(), 2).unwrap();
    s.ruleset_mut()
        .move_costs
        .set(mysteries_core::units::WALKING, 0, 2);
    s.ruleset_mut().move_points = 4;
    s.ruleset_mut().max_stack = 9;
    s.ruleset_mut().battle_width = 21;
    s.ruleset_mut().battle_height = 22;
    for seat in 0..2u32 {
        run(
            &mut s,
            seat,
            Command::SetSeat {
                seat: SeatId(seat),
                controller: SeatController::LocalHuman,
            },
        )
        .unwrap();
        run(&mut s, seat, Command::CreateWizard { seat: SeatId(seat) }).unwrap();
    }
    let p1 = wizard(&s, 0);
    let p2 = wizard(&s, 1);

    transact(&mut s, |tx| {
        let mut contacts = tx.state().meta().contacts.clone();
        contacts.insert((p1, p2));
        MetaWriter::new(tx, ()).set_contacts(contacts);
        Ok::<(), Reject>(())
    })
    .unwrap();

    // Propose Pact, leaving a pending decision, then declare War: pending offer is cleared.
    run(
        &mut s,
        0,
        Command::DiploPropose {
            to: p2.0,
            offer: mysteries_core::diplomacy::DiploOffer::Pact,
        },
    )
    .unwrap();
    assert_eq!(s.decisions.len(), 1);
    run(
        &mut s,
        0,
        Command::DiploPropose {
            to: p2.0,
            offer: mysteries_core::diplomacy::DiploOffer::War,
        },
    )
    .unwrap();
    assert!(s.decisions.is_empty(), "war must clear stale treaty offers");

    // Open a battle between p1 and p2: Peace is refused while the battle is open.
    let a = spawn(&mut s, 0, 4, 4);
    let _d = spawn(&mut s, 1, 5, 4);
    run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![
                mysteries_map::TileRef {
                    plane: 0,
                    x: 4,
                    y: 4,
                },
                mysteries_map::TileRef {
                    plane: 0,
                    x: 5,
                    y: 4,
                },
            ],
        },
    )
    .unwrap();
    assert_eq!(s.battles.len(), 1);
    assert_eq!(
        run(
            &mut s,
            0,
            Command::DiploPropose {
                to: p2.0,
                offer: mysteries_core::diplomacy::DiploOffer::Peace,
            },
        ),
        Err(Reject::InvalidOption("in-battle".into()))
    );
}

#[test]
fn pact_is_refused_when_already_pact_or_allied() {
    let mut s = GameState::new_debug(7, 60, 40);
    s.map = mysteries_map::MapState::with_seats(s.map.planes.clone(), 2).unwrap();
    for seat in 0..2u32 {
        run(
            &mut s,
            seat,
            Command::SetSeat {
                seat: SeatId(seat),
                controller: SeatController::LocalHuman,
            },
        )
        .unwrap();
        run(&mut s, seat, Command::CreateWizard { seat: SeatId(seat) }).unwrap();
    }
    let p1 = wizard(&s, 0);
    let p2 = wizard(&s, 1);
    transact(&mut s, |tx| {
        let mut contacts = tx.state().meta().contacts.clone();
        contacts.insert((p1, p2));
        MetaWriter::new(tx, ()).set_contacts(contacts);
        Ok::<(), Reject>(())
    })
    .unwrap();

    run(
        &mut s,
        0,
        Command::DiploPropose {
            to: p2.0,
            offer: mysteries_core::diplomacy::DiploOffer::Pact,
        },
    )
    .unwrap();
    let d = s
        .decisions
        .iter()
        .find(|(_, d)| d.kind == mysteries_core::diplomacy::TREATY_KIND)
        .map(|(id, _)| id.0)
        .unwrap();
    run(
        &mut s,
        1,
        Command::Decide {
            decision: d,
            option: "accept".into(),
        },
    )
    .unwrap();
    assert_eq!(
        run(
            &mut s,
            0,
            Command::DiploPropose {
                to: p2.0,
                offer: mysteries_core::diplomacy::DiploOffer::Pact,
            },
        ),
        Err(Reject::InvalidOption("already-pact".into()))
    );
}

#[test]
fn propose_pact_and_exchange_succeed_after_parley_before_diplomacy_phase() {
    use mysteries_core::diplomacy::{DiploOffer, DiploTerms};
    use mysteries_core::ruleset::{DiploRules, OfferRules};
    use mysteries_core::state::{RuleProfile, WizardWriter};

    let mut s = GameState::new_debug(7, 60, 40);
    s.map = mysteries_map::MapState::with_seats(s.map.planes.clone(), 2).unwrap();
    run(
        &mut s,
        0,
        Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        },
    )
    .unwrap();
    run(&mut s, 0, Command::CreateWizard { seat: SeatId(0) }).unwrap();
    run(
        &mut s,
        1,
        Command::SetSeat {
            seat: SeatId(1),
            controller: SeatController::LocalHuman,
        },
    )
    .unwrap();
    run(&mut s, 1, Command::CreateWizard { seat: SeatId(1) }).unwrap();
    let p1 = wizard(&s, 0);
    let p2 = wizard(&s, 1);
    s.ruleset_mut().diplomacy = Some(DiploRules {
        pact_min_dp: 11,
        pact_gain: 20,
        offers: Some(OfferRules {
            exchange_min_dp: 20,
            exchange_roll_base: 100,
            exchange_gain: 5,
            exchange_temp: -10,
            exchange_fail: -20,
            ..Default::default()
        }),
        ..Default::default()
    });
    fn always_receivable(_s: &GameState, _w: WizardId, _sp: &str) -> bool {
        true
    }
    fn exchange_by_roll(_s: &GameState, listed: bool, roll_passes: bool) -> bool {
        listed && roll_passes
    }
    s.phase_rules_mut()
        .set_diplo_hooks(mysteries_core::phase::DiploHooks {
            exchange_accepted: Some(exchange_by_roll),
            spell_receivable: Some(std::sync::Arc::new(always_receivable)),
            ..Default::default()
        });
    transact(&mut s, |tx| {
        WizardWriter::new(tx, p2).set_rule_profile(RuleProfile::Ai);
        let mut known1 = tx.state().wizards.get(&p1).unwrap().known.clone();
        known1.insert("spell_a".into());
        WizardWriter::new(tx, p1).set_known(known1);
        let mut known2 = tx.state().wizards.get(&p2).unwrap().known.clone();
        known2.insert("spell_b".into());
        WizardWriter::new(tx, p2).set_known(known2);
        let mut contacts = tx.state().meta().contacts.clone();
        contacts.insert((p1, p2));
        MetaWriter::new(tx, ()).set_contacts(contacts);
        Ok::<(), Reject>(())
    })
    .unwrap();

    run(&mut s, 0, Command::Parley { wizard: p2.0 }).unwrap();

    let pact_events = run(
        &mut s,
        0,
        Command::DiploPropose {
            to: p2.0,
            offer: DiploOffer::Pact,
        },
    )
    .expect("Pact proposal should not fail with NoRelation after contact/parley");
    assert!(pact_events.events.iter().any(|e| matches!(
        e.kind,
        mysteries_core::EventKind::DiplomacyProposal {
            offer: DiploOffer::Pact,
            accepted: false,
            ..
        }
    )));

    let exchange_events = run(
        &mut s,
        0,
        Command::DiploProposeTerms {
            to: p2.0,
            offer: DiploOffer::ExchangeSpells,
            terms: DiploTerms {
                give: Some("spell_a".into()),
                take: Some("spell_b".into()),
                ..Default::default()
            },
        },
    )
    .expect("ExchangeSpells proposal should not fail with NoRelation after contact/parley");
    assert!(exchange_events.events.iter().any(|e| matches!(
        e.kind,
        mysteries_core::EventKind::DiplomacyProposal {
            offer: DiploOffer::ExchangeSpells,
            ..
        }
    )));
}
