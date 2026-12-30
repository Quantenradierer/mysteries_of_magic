//! T-821: a condition event persists in `Meta::accumulators` across turns, blocks a second copy of
//! itself while it runs, loses population to its victim each turn and ends through
//! `event_effects::ends` after its `afterTurns` (EVT-04, EVT-06). Rebellion never takes the
//! fortress city or a city with a hero (EVT-05).

use std::collections::BTreeMap;

use mysteries_core::options::{set_game_option, OptionValue};
use mysteries_core::state::{City, Components, GameState, MetaWriter, RuleProfile, Wizard, OWNER};
use mysteries_core::tx::transact;
use mysteries_core::{Command, CommandEnvelope, EventKind, Reject};
use mysteries_rules_core::event_effects::{EndChance, EventEffect};
use mysteries_rules_core::event_pick::EventType;
use mysteries_rules_core::events::{EventRules, ACTIVE, EVENTS, LAST_EVENT};
use mysteries_rules_core::outpost::DIFFICULTY_OPTION;
use mysteries_rules_core::setup::{FORTRESS, POPULATION};
use mysteries_std::ids::{CityId, SeatId, WizardId};
use mysteries_std::value::Value;

const PLAGUE: &str = "t:event/plague";

fn values() -> BTreeMap<String, i64> {
    [
        ("eventDieSides", 512),
        ("eventChancePct0", 100),
        ("eventChancePct1", 100),
        ("eventChancePct2", 100),
        ("eventChancePct3", 100),
        ("eventChancePct4", 100),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v))
    .collect()
}

fn plague() -> EventType {
    EventType {
        id: PLAGUE.into(),
        weight: 1,
        good: false,
        picks_victim: true,
        exclusivity_group: None,
        minimum_turn: 0,
        effects: vec![EventEffect::PopulationLoss {
            amount: 1,
            chance_base: 1,
            chance_per_pop_pct: 100,
            floor: 2,
        }],
        end: Some(EndChance {
            after_turns: 2,
            pct: 100,
            pct_per_turn: 0,
            per_turn_from: 0,
        }),
    }
}

fn wizard() -> Wizard {
    Wizard {
        gold: 0,
        power: 0,
        mana: 0,
        research: 0,
        skill_points: 0,
        split: Default::default(),
        seat: SeatId(0),
        rule_profile: RuleProfile::Human,
        options: BTreeMap::new(),
        fame: 0,
        books: 0,
        realm_books: BTreeMap::new(),
        learnable: Default::default(),
        known: Default::default(),
        researching: None,
        research_spent: 0,
        offered: Default::default(),
        personality: None,
        relations: Default::default(),
        casting: None,
        cast_spent: 0,
    }
}

fn game(types: Vec<EventType>) -> GameState {
    let mut s = GameState::new(11, 20, 20);
    mysteries_rules_core::install(&mut s);
    let numbers = EventRules::from_values(&values())
        .expect("the record is whole")
        .with_types(types);
    let strength: mysteries_rules_core::events::Strength = std::sync::Arc::new(|_, _| 100);
    mysteries_rules_core::events::register(s.phase_rules_mut(), numbers, strength);
    set_game_option(&mut s, DIFFICULTY_OPTION, OptionValue::Int(4));
    transact(&mut s, |tx| {
        tx.create_wizard(wizard());
        let mut c = Components::new();
        c.insert(POPULATION.into(), Value::Int(12));
        c.insert(OWNER.into(), Value::Int(1));
        tx.create_city(City { x: 3, y: 3, c });
        Ok::<(), Reject>(())
    })
    .unwrap();
    s
}

fn set_turn(s: &mut GameState, turn: u32) {
    transact(s, |tx| {
        MetaWriter::new(tx, ()).set_turn(turn);
        Ok::<(), Reject>(())
    })
    .unwrap();
}

fn run(s: &mut GameState) -> Vec<EventKind> {
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::SysPhase {
            phase: EVENTS.into(),
            rule: EVENTS.into(),
        },
    };
    s.apply_envelope(&env)
        .expect("the events phase runs")
        .events
        .into_iter()
        .map(|e| e.kind)
        .collect()
}

fn pop(s: &GameState) -> i64 {
    match s
        .cities
        .get(&CityId(1))
        .or_else(|| s.cities.iter().next().map(|(_, c)| c))
    {
        Some(c) => match c.c.get(POPULATION) {
            Some(Value::Int(p)) => *p,
            _ => -1,
        },
        None => -1,
    }
}

fn chosen(events: &[EventKind]) -> bool {
    events
        .iter()
        .any(|e| matches!(e, EventKind::EventChosen { .. }))
}

#[test]
fn a_plague_persists_blocks_a_second_one_and_ends_after_its_turns() {
    let mut s = game(vec![plague()]);
    // Fire it: turn 500 at 100% is 500 in 512 per check.
    set_turn(&mut s, 500);
    let mut fired = false;
    for _ in 0..200 {
        if chosen(&run(&mut s)) {
            fired = true;
            break;
        }
    }
    assert!(fired, "the plague fires");
    assert_eq!(
        s.meta().accumulators.get(&format!("{ACTIVE}{PLAGUE}")),
        Some(&500)
    );
    // While it runs no second plague is picked, however often the check fires.
    set_turn(&mut s, 501);
    for _ in 0..50 {
        let events = run(&mut s);
        assert!(!chosen(&events), "a running event is not picked again");
    }
    assert!(pop(&s) < 12, "the plague cost population while it ran");
    // Past `afterTurns` (2) the end roll (100%) removes it.
    set_turn(&mut s, 503);
    run(&mut s);
    assert!(!s
        .meta()
        .accumulators
        .contains_key(&format!("{ACTIVE}{PLAGUE}")));
    let _ = LAST_EVENT;
}

#[test]
fn rebellion_never_takes_the_fortress_city() {
    let rebellion = EventType {
        id: "t:event/rebellion".into(),
        effects: vec![EventEffect::Rebellion],
        end: None,
        ..plague()
    };
    let mut s = game(vec![rebellion]);
    // City 1 becomes the fortress; city 2 is the only one the event may take.
    transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(POPULATION.into(), Value::Int(5));
        c.insert(OWNER.into(), Value::Int(1));
        tx.create_city(City { x: 8, y: 8, c });
        Ok::<(), Reject>(())
    })
    .unwrap();
    let fortress = *s.cities.iter().next().unwrap().0;
    transact(&mut s, |tx| {
        mysteries_core::state::CityWriter::new(tx, fortress)
            .set_component(FORTRESS.to_string(), Value::Int(1));
        Ok::<(), Reject>(())
    })
    .unwrap();
    set_turn(&mut s, 500);
    let mut taken = false;
    let mut places = Vec::new();
    for _ in 0..300 {
        places.extend(run(&mut s).into_iter().filter_map(|e| match e {
            EventKind::EventPlace {
                event,
                city,
                plane,
                x,
                y,
                ..
            } => Some((event, city, plane, x, y)),
            _ => None,
        }));
        if s.cities.iter().any(|(_, c)| !c.c.contains_key(OWNER)) {
            taken = true;
            break;
        }
    }
    assert!(taken, "the other city rebels");
    let rebel = s.cities.iter().find(|(_, c)| !c.c.contains_key(OWNER));
    assert_eq!(
        places,
        vec![(
            "t:event/rebellion".to_string(),
            rebel.map(|(id, _)| id.0),
            0,
            8,
            8
        )],
        "the news names the city that rebelled, once"
    );
    assert!(
        s.cities.get(&fortress).unwrap().c.contains_key(OWNER),
        "the fortress city stays"
    );
    let _ = (WizardId(0), CityId(0));
}

#[test]
fn growth_boost_is_cancelled_when_victim_has_no_eligible_city() {
    let boom = EventType {
        id: "t:event/boom".into(),
        weight: 1,
        good: true,
        picks_victim: true,
        exclusivity_group: None,
        minimum_turn: 1,
        effects: vec![EventEffect::GrowthBoost { pct: 200 }],
        end: Some(EndChance {
            after_turns: 4,
            pct: 5,
            pct_per_turn: 0,
            per_turn_from: 0,
        }),
    };
    let mut s = game(vec![boom]);
    // Destroy the only city so strike_candidates is empty.
    let city_ids: Vec<CityId> = s.cities.iter().map(|(id, _)| *id).collect();
    transact(&mut s, |tx| {
        for id in city_ids {
            tx.remove::<City>(&id);
        }
        Ok::<(), Reject>(())
    })
    .unwrap();
    for turn in 6..26 {
        set_turn(&mut s, turn);
        let events = run(&mut s);
        assert!(
            !events
                .iter()
                .any(|e| matches!(e, EventKind::EventChosen { .. })),
            "GrowthBoost must not fire or start running without an eligible city"
        );
        assert!(
            !s.meta()
                .accumulators
                .contains_key("core:events/active/t:event/boom"),
            "no active key should be stored when cancelled"
        );
    }
}
