//! Neutral raider city capture (T-823, design; standard). Test content only: the
//! numbers come from a test ruleset, not from the reference tabs.

use crate::common::{two_seat_game, wizard};
use mysteries_core::conquest::{self, CITY_LOST_HOOK, FORTRESS_LOST_HOOK, NEUTRAL_CAPTURE_HOOK};
use mysteries_core::ruleset::{CityKeys, ConquestRules, Ruleset};
use mysteries_core::state::{City, CityWriter, Components, OWNER};
use mysteries_core::tx::transact;
use mysteries_core::{cities, GameState, Reject};
use mysteries_map::path::CostTable;
use mysteries_map::TileRef;
use mysteries_std::ids::{CityId, WizardId};
use mysteries_std::value::Value;

const POP: &str = "test:city/population";
const BUILDINGS: &str = "test:city/buildings";
const FORTRESS: &str = "test:city/fortress";
const SUMMON: &str = "test:unit/summoned";

fn ruleset() -> Ruleset {
    let mut costs = CostTable::default();
    costs.set(mysteries_core::units::WALKING, 0, 2);
    Ruleset {
        move_costs: costs,
        max_stack: 9,
        vision_radius: 2,
        move_points: 60,
        battle_width: 21,
        battle_height: 22,
        combat_base_chance: 30,
        combat_min_chance: 10,
        city_keys: CityKeys {
            population: POP.into(),
            buildings: BUILDINGS.into(),
            ..Default::default()
        },
        conquest: Some(ConquestRules {
            size_floors: vec![1, 5, 9, 13, 17],
            occupy_fame: vec![0, 0, 1, 2, 3],
            raze_divisor: 10,
            fortress_key: FORTRESS.into(),
            raze_tenth: std::collections::BTreeSet::new(),
            reset_build: String::new(),
            summon_key: SUMMON.into(),
            return_spells: std::collections::BTreeSet::new(),
        }),
        ..Default::default()
    }
}

fn game() -> GameState {
    two_seat_game(ruleset())
}

/// A city of `population` owned by `owner`, with `buildings` in it. Returns its ID.
fn city(
    s: &mut GameState,
    owner: WizardId,
    at: TileRef,
    population: i64,
    buildings: &[&str],
) -> u32 {
    let mut c = Components::new();
    c.insert(OWNER.into(), Value::Int(i64::from(owner.0)));
    c.insert(POP.into(), Value::Int(population));
    c.insert(
        BUILDINGS.into(),
        Value::List(buildings.iter().map(|b| Value::Text((*b).into())).collect()),
    );
    let (id, _) = transact(s, |tx| {
        Ok::<u32, Reject>(tx.create_city(City {
            x: at.x,
            y: at.y,
            c,
        }))
    })
    .unwrap();
    id
}

fn t(x: u16, y: u16) -> TileRef {
    TileRef { plane: 0, x, y }
}

/// The owner of `city`, if any.
fn owner(s: &GameState, city: u32) -> Option<Value> {
    s.cities
        .get(&CityId(city))
        .and_then(|c| c.c.get(OWNER).cloned())
}

/// A neutral raider stack takes the city: `conquest::neutral_take` runs inside a transaction.
fn neutral_take(s: &mut GameState, city: u32) -> Vec<String> {
    let (events, _) = transact(s, |tx| conquest::neutral_take(tx, CityId(city))).unwrap();
    let mut raised = Vec::new();
    for (kind, _) in events {
        if let mysteries_core::EventKind::HookRaised { hook } = kind {
            raised.push(hook);
        }
    }
    raised
}

#[test]
fn a_neutral_raider_take_drops_the_owner_and_keeps_the_city() {
    let mut s = game();
    let w1 = wizard(&s, 1);
    // Two more cities, so the owner keeps at least two and no `wizard.cityLost` fires.
    city(&mut s, w1, t(9, 9), 6, &[]);
    city(&mut s, w1, t(12, 12), 6, &[]);
    let target = city(&mut s, w1, t(3, 1), 10, &[]);

    let raised = neutral_take(&mut s, target);

    assert!(owner(&s, target).is_none(), "the owner is removed");
    // The city's population stays as it is.
    assert_eq!(
        s.cities.get(&CityId(target)).unwrap().c.get(POP),
        Some(&Value::Int(10))
    );
    // No fortress stood, so only the neutral capture hook is raised.
    assert_eq!(raised, vec![NEUTRAL_CAPTURE_HOOK.to_string()]);
}

#[test]
fn a_neutral_raider_take_of_one_of_two_cities_does_not_raise_city_lost() {
    let mut s = game();
    let w1 = wizard(&s, 1);
    // The owner holds exactly two cities (this one plus one more). Losing this one leaves them
    // with a city, so they are not banished and no `wizard.cityLost` fires.
    city(&mut s, w1, t(9, 9), 6, &[]);
    let target = city(&mut s, w1, t(3, 1), 10, &[]);

    let raised = neutral_take(&mut s, target);

    assert!(owner(&s, target).is_none());
    assert!(
        !raised.contains(&CITY_LOST_HOOK.to_string()),
        "still owns a city"
    );
    assert!(!conquest::is_eliminated(&s, w1));
}

#[test]
fn a_neutral_raider_take_clears_a_fortress_and_raises_its_hooks() {
    let mut s = game();
    let w1 = wizard(&s, 1);
    // Two more cities, so the owner keeps at least two and no `wizard.cityLost` fires.
    city(&mut s, w1, t(9, 9), 6, &[]);
    city(&mut s, w1, t(12, 12), 6, &[]);
    let target = city(&mut s, w1, t(3, 1), 10, &[]);
    transact(&mut s, |tx| {
        CityWriter::new(tx, CityId(target)).set_component(FORTRESS.into(), Value::Bool(true));
        Ok::<(), Reject>(())
    })
    .unwrap();

    let raised = neutral_take(&mut s, target);

    assert!(owner(&s, target).is_none());
    assert!(
        !cities::is_fortress(s.cities.get(&CityId(target)).unwrap(), FORTRESS),
        "the fortress is cleared"
    );
    assert_eq!(
        raised,
        vec![
            NEUTRAL_CAPTURE_HOOK.to_string(),
            FORTRESS_LOST_HOOK.to_string()
        ]
    );
}

#[test]
fn a_neutral_raider_take_can_eliminate_the_last_owner() {
    let mut s = game();
    let w1 = wizard(&s, 1);
    // The owner holds exactly this city, so losing it eliminates him (summon key set).
    let target = city(&mut s, w1, t(3, 1), 10, &[]);

    let raised = neutral_take(&mut s, target);

    assert!(owner(&s, target).is_none());
    assert!(raised.contains(&CITY_LOST_HOOK.to_string()));
    assert!(conquest::is_eliminated(&s, w1));
}

#[test]
fn a_neutral_raider_take_leaves_an_already_ownerless_city_alone() {
    let mut s = game();
    let w1 = wizard(&s, 1);
    let target = city(&mut s, w1, t(3, 1), 10, &[]);
    // Strip the owner first: a razed or already-neutral city is left alone.
    transact(&mut s, |tx| {
        CityWriter::new(tx, CityId(target)).remove_component(OWNER);
        Ok::<(), Reject>(())
    })
    .unwrap();

    let raised = neutral_take(&mut s, target);

    assert!(raised.is_empty());
}

#[test]
fn battle_finish_emits_city_destroyed_and_game_ended_when_losses_raze_last_city() {
    use mysteries_combat::Act;
    use mysteries_core::battle::{self, COMBAT_END, RETREAT_RULE};
    use mysteries_core::state::{BattleKind, Unit};
    use mysteries_core::{Command, EventKind};
    use mysteries_std::ids::UnitId;

    let mut s = game();
    s.battle_rules_mut()
        .register_end(COMBAT_END, |_tx, _id, _winner| Ok(Vec::new()));
    s.battle_rules_mut()
        .register_retreat(RETREAT_RULE, |_s, _b, _u| Ok(()));
    let w1 = wizard(&s, 1);
    // Population 0 (an outpost) in a city battle is destroyed by battle_losses.
    let target = city(&mut s, w1, t(3, 1), 0, &[]);
    let bid = transact(&mut s, |tx| {
        let mut def_c = Components::new();
        def_c.insert(mysteries_core::units::PLANE.into(), Value::Int(0));
        let def_id = UnitId(9001);
        tx.insert(
            def_id,
            Unit {
                x: 3,
                y: 1,
                c: def_c,
                owner: Some(w1),
                moves_left: 0,
            },
        );
        let mut att_c = Components::new();
        att_c.insert(mysteries_core::units::PLANE.into(), Value::Int(0));
        att_c.insert(conquest::FANTASTIC_KEY.into(), Value::Bool(true));
        let att_id = UnitId(9002);
        tx.insert(
            att_id,
            Unit {
                x: 2,
                y: 1,
                c: att_c,
                owner: None,
                moves_left: 0,
            },
        );
        let start_ev = battle::start(
            tx,
            t(3, 1),
            BattleKind::City,
            (Some(w1), vec![def_id]),
            (None, vec![att_id]),
        )?;
        let bid = start_ev
            .iter()
            .find_map(|(k, _)| match k {
                EventKind::BattleStarted { battle, .. } => Some(*battle),
                _ => None,
            })
            .expect("battle started");
        conquest::add_damage(tx, CityId(target), 100);
        Ok::<_, Reject>((bid, def_id))
    })
    .unwrap()
    .0;

    let (bid, def_id) = bid;
    let out = crate::common::run(
        &mut s,
        1,
        Command::BattleAct {
            battle: bid,
            act: Act::Flee { unit: def_id.0 },
        },
    )
    .unwrap();
    assert!(
        !s.cities.contains(&CityId(target)),
        "city must be removed when battle_losses drops population to 0"
    );
    assert!(
        out.events
            .iter()
            .any(|e| matches!(e.kind, EventKind::CityDestroyed { city } if city == target)),
        "expected CityDestroyed event, got {:?}",
        out.events
    );
    assert!(
        out.events.iter().any(|e| matches!(
            e.kind,
            EventKind::GameEnded {
                wizard,
                victory: false,
                ..
            } if wizard == w1.0
        )),
        "expected GameEnded(victory: false) for defeated wizard, got {:?}",
        out.events
    );
}
