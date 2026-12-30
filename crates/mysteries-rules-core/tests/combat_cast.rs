//! T-530: a combat spell passes `spell.beforeCast`, so a rival's Counter Magic stops it, and a
//! warded city refuses a matching-realm spell (MAG-16).

use mysteries_core::state::{Enchantment, GameState, SeatController, TargetRef, WizardWriter};
use mysteries_core::tx::transact;
use mysteries_core::{Command, EventKind, Reject};
use mysteries_rules_core::combat::{cast_combat_spell, CombatCast, CombatSpellCast};
use mysteries_rules_core::defense::{counter_pool, set_counter_pool, set_ward};
use mysteries_std::ids::{CityId, SeatId, WizardId};

const CASTER: WizardId = WizardId(1);
const RIVAL: WizardId = WizardId(2);
const SPELL: &str = "test:spell/fire-bolt";
const SUPPRESS: &str = "test:spell/suppress-magic";
const STRONG: i64 = 1_000_000;

fn game() -> GameState {
    let mut s = GameState::new(7, 60, 40);
    for seat in [SeatId(0), SeatId(1)] {
        s.apply(&Command::SetSeat {
            seat,
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat }).unwrap();
    }
    transact(&mut s, |tx| {
        WizardWriter::new(tx, CASTER).set_mana(100);
        Ok::<(), Reject>(())
    })
    .unwrap();
    s
}

fn cast<'a>(
    counter: Option<mysteries_std::ids::EnchId>,
    city: Option<CityId>,
) -> CombatSpellCast<'a> {
    CombatSpellCast {
        caster: CASTER,
        spell: SPELL,
        cost: 10,
        realm: 1,
        city,
        counter,
        suppress: (SUPPRESS, 0),
    }
}

#[test]
fn a_rivals_counter_magic_counters_a_combat_spell() {
    let mut s = game();
    let id = transact(&mut s, |tx| {
        let id = tx.create_enchantment(Enchantment {
            target: TargetRef::Wizard(RIVAL),
            caster: RIVAL,
            record: "test:spell/counter-magic".into(),
            upkeep: 0,
            cost: 100,
        });
        set_counter_pool(tx, id, STRONG);
        Ok::<_, Reject>(id)
    })
    .unwrap()
    .0;
    let ((result, events), _) =
        transact(&mut s, |tx| cast_combat_spell(tx, &cast(Some(id), None))).unwrap();
    assert_eq!(result, CombatCast::Countered);
    assert!(matches!(
        events.as_slice(),
        [(EventKind::SpellCountered { wizard: 1, by, .. }, _)] if *by == id.0
    ));
    assert_eq!(s.wizards.get(&CASTER).unwrap().mana, 90);
    assert_eq!(counter_pool(&s, id), STRONG - 10);
}

#[test]
fn without_counter_magic_the_spell_resolves_and_costs_mana() {
    let mut s = game();
    let ((result, events), _) =
        transact(&mut s, |tx| cast_combat_spell(tx, &cast(None, None))).unwrap();
    assert_eq!(result, CombatCast::Resolved);
    assert!(events.is_empty());
    assert_eq!(s.wizards.get(&CASTER).unwrap().mana, 90);
}

#[test]
fn a_warded_city_refuses_a_matching_realm_and_not_another() {
    let mut s = game();
    transact(&mut s, |tx| set_ward(tx, CityId(5), Some(1))).unwrap();
    let hash = s.hash();
    let ((result, _), _) = transact(&mut s, |tx| {
        cast_combat_spell(tx, &cast(None, Some(CityId(5))))
    })
    .unwrap();
    assert_eq!(result, CombatCast::WardRefused);
    assert_eq!(s.hash(), hash);
    let mut other = cast(None, Some(CityId(5)));
    other.realm = 2;
    let ((result, _), _) = transact(&mut s, |tx| cast_combat_spell(tx, &other)).unwrap();
    assert_eq!(result, CombatCast::Resolved);
}

#[test]
fn too_little_mana_is_refused_unchanged() {
    let mut s = game();
    let hash = s.hash();
    let mut dear = cast(None, None);
    dear.cost = 500;
    let r = transact(&mut s, |tx| cast_combat_spell(tx, &dear));
    assert!(matches!(r, Err(Reject::InsufficientMana { .. })));
    assert_eq!(s.hash(), hash);
}

#[test]
fn battle_cost_wraps_across_east_west_map_edge() {
    let mut s = GameState::new(7, 24, 16);
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    transact(&mut s, |tx| {
        let mut c = std::collections::BTreeMap::new();
        c.insert(
            mysteries_core::state::OWNER.into(),
            mysteries_std::value::Value::Int(i64::from(CASTER.0)),
        );
        c.insert(
            mysteries_rules_core::setup::FORTRESS.into(),
            mysteries_std::value::Value::Bool(true),
        );
        tx.create_city(mysteries_core::state::City { x: 23, y: 7, c });
        Ok::<_, Reject>(())
    })
    .unwrap();
    let near_wrapped = mysteries_map::TileRef {
        plane: 0,
        x: 1,
        y: 9,
    };
    let cost =
        mysteries_rules_core::combat::battle_cost(&s, CASTER, near_wrapped, SPELL, 10).unwrap();
    assert_eq!(
        cost, 10,
        "distance 2 across the east-west wrap is within range 5 (1x base cost)"
    );
}
