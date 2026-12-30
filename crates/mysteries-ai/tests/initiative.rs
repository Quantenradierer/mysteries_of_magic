//! T-101a acceptance (AI-02, DIP-04): an AI answers hero and mercenary offers by its gold and sends
//! treaty proposals to a human as decisions, which the human answers.

use mysteries_ai::core::CoreAi;
use mysteries_ai::{AiPlayer, AiSetup, Budget};
use mysteries_core::debug::DebugOp;
use mysteries_core::diplomacy::{TREATY_ALLIANCE, TREATY_KIND, TREATY_PACT};
use mysteries_core::ruleset::DiploRules;
use mysteries_core::state::{Components, Decision, SeatController};
use mysteries_core::{Command, CommandEnvelope, DiploOffer, EventKind, GameState, Outcome, Reject};
use mysteries_map::{FogLayer, MapState};
use mysteries_rules_core::ai_build::BuildProfile;
use mysteries_rules_core::ai_magic::MagicProfile;
use mysteries_rules_core::offers::{HERO_KIND, MERCENARY_KIND, OFFER_PRICE};
use mysteries_session::view::{project, ViewScope};
use mysteries_std::ids::{SeatId, WizardId};
use mysteries_std::value::Value;

const AI: SeatId = SeatId(0);
const HUMAN: SeatId = SeatId(1);

/// A 20 x 20 explored plain with an AI seat (wizard 0) and a human seat, each with a wizard.
struct World {
    state: GameState,
    seq: u64,
    ai_wizard: WizardId,
    human_wizard: WizardId,
}

impl World {
    fn new(dp: i64) -> World {
        let mut state = GameState::new_debug(7, 20, 20);
        state.map = MapState::with_seats(state.map.planes.clone(), 2).unwrap();
        mysteries_rules_core::install(&mut state);
        state.ruleset_mut().diplomacy = Some(DiploRules {
            pact_min_dp: 10,
            pact_gain: 20,
            alliance_min_dp: 50,
            alliance_gain: 30,
            ..Default::default()
        });
        for seat in 0..2u8 {
            for i in 0..state.map.total_tiles() {
                for layer in [FogLayer::Explored, FogLayer::Visible] {
                    state.map.write_fog(layer, seat, i, 1).unwrap();
                }
            }
        }
        let mut w = World {
            state,
            seq: 0,
            ai_wizard: WizardId(0),
            human_wizard: WizardId(0),
        };
        w.send(
            AI,
            Command::SetSeat {
                seat: AI,
                controller: SeatController::AiProfile {
                    profile: "test:ai".into(),
                },
            },
        )
        .unwrap();
        w.send(
            HUMAN,
            Command::SetSeat {
                seat: HUMAN,
                controller: SeatController::LocalHuman,
            },
        )
        .unwrap();
        w.send(AI, Command::CreateWizard { seat: AI }).unwrap();
        w.send(HUMAN, Command::CreateWizard { seat: HUMAN })
            .unwrap();
        let of = |s: &GameState, seat| {
            s.wizards
                .iter()
                .find(|(_, w)| w.seat == seat)
                .map(|(id, _)| *id)
                .unwrap()
        };
        w.ai_wizard = of(&w.state, AI);
        w.human_wizard = of(&w.state, HUMAN);
        // The human has a unit in the AI's sight; the AI's own relation toward it holds `dp`.
        w.debug(DebugOp::AddUnit { x: 5, y: 5 });
        let unit = w.state.units.iter().map(|(id, _)| id.0).max().unwrap();
        w.debug(DebugOp::SetUnitOwner {
            unit,
            wizard: w.human_wizard.0,
        });
        w.debug(DebugOp::SetRelation {
            wizard: w.ai_wizard.0,
            other: w.human_wizard.0,
            pact: 0,
            dp,
            contact: true,
        });
        w
    }

    fn send(&mut self, seat: SeatId, cmd: Command) -> Result<Outcome, Reject> {
        self.seq += 1;
        let env = CommandEnvelope {
            seq: self.seq,
            seat,
            turn: self.state.meta().turn,
            client_ref: None,
            cmd,
        };
        self.state.apply_envelope(&env)
    }

    fn debug(&mut self, op: DebugOp) {
        self.send(AI, Command::Debug { op }).expect("debug op");
    }

    /// The core AI of the AI seat, built from the world as it stands.
    fn ai(&self, profile: MagicProfile) -> CoreAi {
        let mut ai = CoreAi::new(BuildProfile::default()).with_magic(profile);
        ai.init(&AiSetup {
            seat: AI,
            planes: self.state.map.planes.clone(),
            fog_slots: 2,
            seed: 1,
            snapshot: project(&self.state, ViewScope::Seat(AI)),
            ruleset: self.state.ruleset().clone(),
            city: self.state.battle_rules().city().cloned(),
            city_rules: self.state.city_rules().clone(),
        })
        .expect("the AI view builds");
        ai.begin_turn(1);
        ai
    }

    fn pact(&self) -> u8 {
        self.state
            .wizards
            .get(&self.ai_wizard)
            .unwrap()
            .relations
            .get(&self.human_wizard)
            .map_or(0, |r| r.pact)
    }

    fn treaty_decision(&self) -> Option<u32> {
        self.state
            .decisions
            .iter()
            .find(|(_, d)| d.kind == TREATY_KIND)
            .map(|(id, _)| id.0)
    }
}

fn profile() -> MagicProfile {
    MagicProfile {
        hero_gold_pct: 90,
        mercenary_min_turn: 5,
        mercenary_gold_divisor: 2,
        proposal_cooldown: 5,
        ..Default::default()
    }
}

fn budget() -> Budget {
    Budget {
        deadline_ms: None,
        work_left: 1_000,
    }
}

fn offer(kind: &str, price: i64) -> Decision {
    let mut c = Components::new();
    c.insert(OFFER_PRICE.into(), Value::Int(price));
    Decision {
        seat: AI,
        kind: kind.into(),
        options: vec!["accept".into(), "decline".into()],
        default: "decline".into(),
        deadline: 1,
        c,
    }
}

#[test]
fn an_ai_proposes_a_pact_to_a_human_as_a_decision_the_human_accepts() {
    let mut w = World::new(15);
    let mut ai = w.ai(profile());
    let cmd = ai.next_command(&mut budget()).expect("a proposal");
    assert_eq!(
        cmd,
        Command::DiploPropose {
            to: w.human_wizard.0,
            offer: DiploOffer::Pact
        }
    );
    let out = w.send(AI, cmd).expect("the host takes the proposal");
    assert!(out.events.iter().any(|e| matches!(
        e.kind,
        EventKind::DecisionRequired { seat, .. } if seat == HUMAN.0
    )));
    assert_eq!(w.pact(), 0, "nothing changes until the human answers");
    let decision = w.treaty_decision().expect("the human's decision");
    // Only the asked seat may answer.
    assert!(w
        .send(
            AI,
            Command::Decide {
                decision,
                option: "accept".into()
            }
        )
        .is_err());
    let out = w
        .send(
            HUMAN,
            Command::Decide {
                decision,
                option: "accept".into(),
            },
        )
        .expect("the human answers");
    assert!(out.events.iter().any(|e| matches!(
        e.kind,
        EventKind::DiplomacyProposal {
            accepted: true,
            offer: DiploOffer::Pact,
            ..
        }
    )));
    assert_eq!(w.pact(), TREATY_PACT);
    assert_eq!(
        w.state.wizards.get(&w.ai_wizard).unwrap().relations[&w.human_wizard].dp,
        35,
        "the pact's gain"
    );
}

#[test]
fn a_declined_proposal_changes_nothing_and_is_not_repeated_within_the_cooldown() {
    let mut w = World::new(15);
    let mut ai = w.ai(profile());
    let cmd = ai.next_command(&mut budget()).expect("a proposal");
    w.send(AI, cmd).unwrap();
    let decision = w.treaty_decision().unwrap();
    w.send(
        HUMAN,
        Command::Decide {
            decision,
            option: "decline".into(),
        },
    )
    .unwrap();
    assert_eq!(w.pact(), 0);
    assert_eq!(
        ai.next_command(&mut budget()),
        None,
        "no second proposal inside the cooldown"
    );
}

#[test]
fn an_ai_with_too_few_points_or_hostile_proposes_nothing() {
    let w = World::new(9);
    assert_eq!(w.ai(profile()).next_command(&mut budget()), None);
    let mut w = World::new(15);
    let mut ai = w.ai(profile());
    ai.sync_attitudes(&[(w.human_wizard, 2)].into(), &Default::default());
    assert_eq!(ai.next_command(&mut budget()), None, "hostile");
    // A proposal needs a profile that allows it.
    let mut quiet = w.ai(MagicProfile::default());
    assert_eq!(quiet.next_command(&mut budget()), None);
    // Nor does it propose again once a decision is open: the host refuses a second one.
    let cmd = w.ai(profile()).next_command(&mut budget()).unwrap();
    w.send(AI, cmd.clone()).unwrap();
    assert!(w.send(AI, cmd).is_err());
}

#[test]
fn an_ai_with_a_pact_proposes_an_alliance_at_the_higher_threshold() {
    let mut w = World::new(60);
    w.debug(DebugOp::SetRelation {
        wizard: w.ai_wizard.0,
        other: w.human_wizard.0,
        pact: TREATY_PACT,
        dp: 60,
        contact: true,
    });
    let mut ai = w.ai(profile());
    let cmd = ai.next_command(&mut budget()).expect("a proposal");
    assert_eq!(
        cmd,
        Command::DiploPropose {
            to: w.human_wizard.0,
            offer: DiploOffer::Alliance
        }
    );
    w.send(AI, cmd).unwrap();
    let decision = w.treaty_decision().unwrap();
    w.send(
        HUMAN,
        Command::Decide {
            decision,
            option: "accept".into(),
        },
    )
    .unwrap();
    assert_eq!(w.pact(), TREATY_ALLIANCE);
}

#[test]
fn an_ai_hires_a_hero_it_can_pay_and_turns_down_one_it_cannot() {
    let mut w = World::new(0);
    w.debug(DebugOp::SetWizardGold {
        wizard: w.ai_wizard.0,
        gold: 1000,
    });
    let mut ai = w.ai(profile());
    let mut b = budget();
    assert_eq!(ai.decide(&offer(HERO_KIND, 900), &mut b), "accept");
    assert_eq!(ai.decide(&offer(HERO_KIND, 901), &mut b), "decline");
    // Mercenaries wait for the first turn the profile names (turn 1 here), then need half the gold.
    assert_eq!(ai.decide(&offer(MERCENARY_KIND, 400), &mut b), "decline");
}

#[test]
fn mercenaries_are_hired_from_the_profile_turn_while_the_gold_covers_them() {
    let mut w = World::new(0);
    w.debug(DebugOp::SetWizardGold {
        wizard: w.ai_wizard.0,
        gold: 1000,
    });
    let mut p = profile();
    p.mercenary_min_turn = 1;
    let mut ai = w.ai(p);
    let mut b = budget();
    assert_eq!(ai.decide(&offer(MERCENARY_KIND, 500), &mut b), "accept");
    assert_eq!(ai.decide(&offer(MERCENARY_KIND, 501), &mut b), "decline");
}

#[test]
fn t822a_merchant_offers_are_accepted_when_affordable_and_vault_has_room() {
    use mysteries_rules_core::offers::MERCHANT_KIND;

    let mut w = World::new(0);
    w.debug(DebugOp::SetWizardGold {
        wizard: w.ai_wizard.0,
        gold: 1000,
    });
    w.state.ruleset_mut().items = Some(mysteries_core::items::ItemRules {
        vault_cap: 4,
        anvil_pct: 50,
        ..Default::default()
    });
    let mut p = profile();
    p.merchant_gold_pct = 50;
    let mut ai = w.ai(p);
    let mut b = budget();
    assert_eq!(ai.decide(&offer(MERCHANT_KIND, 500), &mut b), "accept");
    assert_eq!(ai.decide(&offer(MERCHANT_KIND, 501), &mut b), "decline");
}

#[test]
fn t822a_ai_proposes_tribute_exchange_and_join_war_to_ai_partners() {
    use mysteries_core::diplomacy::TREATY_WAR;
    use mysteries_core::ruleset::OfferRules;
    use mysteries_core::state::{Relation, WizardWriter};
    use mysteries_core::tx::transact;
    use mysteries_core::DiploTerms;

    let mut w = World::new(0);
    let ai2 = w.ai_wizard;
    let other_ai = w.human_wizard;
    transact(&mut w.state, |tx| {
        WizardWriter::new(tx, other_ai).set_rule_profile(mysteries_core::state::RuleProfile::Ai);
        WizardWriter::new(tx, ai2).set_gold(500);
        WizardWriter::new(tx, other_ai).set_relations(std::collections::BTreeMap::from([(
            ai2,
            Relation {
                dp: 0,
                base: 0,
                initialised: true,
                ..Default::default()
            },
        )]));
        Ok::<(), Reject>(())
    })
    .unwrap();
    w.state.ruleset_mut().diplomacy = Some(DiploRules {
        pact_min_dp: 11,
        alliance_min_dp: 51,
        offers: Some(OfferRules {
            tribute_gold_per_dp: 25,
            exchange_min_dp: 20,
            join_war_min_dp: 51,
            ..Default::default()
        }),
        ..Default::default()
    });

    // 1. Tribute when below pact threshold and holding gold >= 200.
    let mut p = profile();
    p.proposal_cooldown = 1;
    let mut ai = w.ai(p.clone());
    let mut b = budget();
    let cmd = ai.next_command(&mut b).expect("proposes tribute");
    assert!(matches!(
        cmd,
        Command::DiploProposeTerms {
            to,
            offer: DiploOffer::Tribute,
            terms: DiploTerms { gold: 50, .. },
        } if to == other_ai.0
    ));

    // 2. ExchangeSpells is NOT proposed blindly when rival's known spells are hidden in seat view,
    //    preventing `Core(InvalidOption("exchange-take-unknown"))` refusals.
    transact(&mut w.state, |tx| {
        WizardWriter::new(tx, ai2).set_known(["sp/give".into()].into_iter().collect());
        WizardWriter::new(tx, other_ai).set_known(["sp/take".into()].into_iter().collect());
        WizardWriter::new(tx, other_ai).set_relations(std::collections::BTreeMap::from([(
            ai2,
            Relation {
                dp: 25,
                base: 25,
                initialised: true,
                ..Default::default()
            },
        )]));
        Ok::<(), Reject>(())
    })
    .unwrap();
    p.research_cost.insert("sp/give".into(), 20);
    p.research_cost.insert("sp/take".into(), 20);
    let mut ai = w.ai(p.clone());
    assert_eq!(
        ai.next_command(&mut b),
        None,
        "must not guess ExchangeSpells when rival's known spells are hidden"
    );
    // When rival's known spells ARE visible in the view, ExchangeSpells proposes a known spell.
    let full_snap = project(&w.state, mysteries_session::view::ViewScope::All);
    let mut ai_visible = CoreAi::new(BuildProfile::default()).with_magic(p.clone());
    ai_visible
        .init(&AiSetup {
            seat: AI,
            planes: w.state.map.planes.clone(),
            fog_slots: 2,
            seed: 1,
            snapshot: full_snap,
            ruleset: w.state.ruleset().clone(),
            city: w.state.battle_rules().city().cloned(),
            city_rules: w.state.city_rules().clone(),
        })
        .expect("ai_visible builds");
    ai_visible.begin_turn(1);
    let cmd = ai_visible.next_command(&mut b).expect("proposes exchange");
    assert!(matches!(
        cmd,
        Command::DiploProposeTerms {
            to,
            offer: DiploOffer::ExchangeSpells,
            terms: DiploTerms { give: Some(ref g), take: Some(ref t), .. },
        } if to == other_ai.0 && g == "sp/give" && t == "sp/take"
    ));

    // 3. AskJoinWar when allied and at war with a third wizard.
    w.send(
        HUMAN,
        Command::SetSeat {
            seat: SeatId(2),
            controller: SeatController::AiProfile {
                profile: "test:ai".into(),
            },
        },
    )
    .ok();
    let (third, _) = transact(&mut w.state, |tx| {
        let mut third_w = tx.state().wizards.get(&other_ai).unwrap().clone();
        third_w.seat = SeatId(2);
        third_w.relations.clear();
        let third = tx.create_wizard(third_w);
        WizardWriter::new(tx, ai2).set_relations(std::collections::BTreeMap::from([
            (
                other_ai,
                Relation {
                    dp: 60,
                    pact: TREATY_ALLIANCE,
                    initialised: true,
                    ..Default::default()
                },
            ),
            (
                third,
                Relation {
                    dp: -50,
                    pact: TREATY_WAR,
                    initialised: true,
                    ..Default::default()
                },
            ),
        ]));
        WizardWriter::new(tx, other_ai).set_relations(std::collections::BTreeMap::from([(
            ai2,
            Relation {
                dp: 60,
                pact: TREATY_ALLIANCE,
                initialised: true,
                ..Default::default()
            },
        )]));
        Ok::<_, Reject>(third)
    })
    .unwrap();
    let mut ai = w.ai(p);
    let cmd = ai.next_command(&mut b).expect("proposes ask join war");
    assert!(matches!(
        cmd,
        Command::DiploProposeTerms {
            to,
            offer: DiploOffer::AskJoinWar,
            terms: DiploTerms { third: Some(t), .. },
        } if to == other_ai.0 && t == third.0
    ));
}

#[test]
fn a642_ai_proposes_pact_to_contacted_human_even_when_out_of_sight() {
    use mysteries_core::state::{City, Unit};
    use mysteries_std::ids::{CityId, UnitId};
    let mut w = World::new(15);
    // Remove all human units and cities from the state so the AI has no sight of the human,
    // while keeping the established contact relation in `me.relations`.
    let human_units: Vec<UnitId> = w
        .state
        .units
        .iter()
        .filter(|(_, u)| u.owner == Some(w.human_wizard))
        .map(|(id, _)| *id)
        .collect();
    let human_cities: Vec<CityId> = w
        .state
        .cities
        .iter()
        .filter(|(id, _)| mysteries_core::cities::owner_of(&w.state, id.0) == Some(w.human_wizard))
        .map(|(id, _)| *id)
        .collect();
    mysteries_core::tx::transact(&mut w.state, |tx| {
        for u in human_units {
            tx.remove::<Unit>(&u);
        }
        for c in human_cities {
            tx.remove::<City>(&c);
        }
        Ok::<(), Reject>(())
    })
    .unwrap();

    let mut ai = w.ai(profile());
    let cmd = ai
        .next_command(&mut budget())
        .expect("proposes pact to contacted human even out of sight");
    assert_eq!(
        cmd,
        Command::DiploPropose {
            to: w.human_wizard.0,
            offer: DiploOffer::Pact
        }
    );
}
