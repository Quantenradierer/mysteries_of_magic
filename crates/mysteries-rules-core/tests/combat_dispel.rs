//! Combat Dispel (MAG-15, T-250a): unit enchantments are rated at 1x and Invulnerability can be dispelled.

use mysteries_core::dispel::chance_percent;
use mysteries_core::state::{Enchantment, GameState, TargetRef};
use mysteries_core::tx::transact;
use mysteries_core::Command;
use mysteries_rules_core::combat::{
    combat_dispel, CombatDispelCast, CombatDispelRefusal, INVULNERABILITY,
};
use mysteries_rules_core::dispel::DispelConstants;
use mysteries_std::ids::{UnitId, WizardId};

const REALM: &str = "test:realm/sorcery";

fn constants() -> DispelConstants {
    DispelConstants {
        runemaster_pct: 200,
        true_spell_pct: 300,
        factor_base: 1,
        factor_grand_magus: 1,
        factor_mastery: 1,
    }
}

fn game(record: &str, target: TargetRef) -> (GameState, u32) {
    let mut s = GameState::new(11, 60, 40);
    let (id, _) = transact(&mut s, |tx| {
        Ok(tx.create_enchantment(Enchantment {
            target,
            caster: WizardId(1),
            record: record.into(),
            upkeep: 0,
            cost: 100,
        }))
    })
    .unwrap();
    (s, id.0)
}

fn cast(mana: i64) -> CombatDispelCast<'static> {
    CombatDispelCast {
        mana,
        caster_wizard_traits: &[],
        true_spell: false,
        target_wizard_traits: &[],
        realm: REALM,
    }
}

fn unit() -> TargetRef {
    TargetRef::Unit(UnitId(1))
}

fn dispel(record: &str) -> Result<Command, CombatDispelRefusal> {
    let (s, id) = game(record, unit());
    combat_dispel(&s, id, &cast(100), &constants())
}

#[test]
fn combat_dispel_rates_a_unit_enchantment_at_1x_its_cost() {
    let Command::Dispel {
        strength,
        factor,
        mana,
        ..
    } = dispel("test:spell/ward").unwrap()
    else {
        panic!("a combat dispel is a Dispel command");
    };
    assert_eq!((strength, mana), (100, 100));
    assert_eq!(factor, 1);
    let pct = chance_percent(strength, 100, factor).unwrap();
    assert_eq!(pct, 50);
}

#[test]
fn combat_dispel_can_remove_invulnerability() {
    assert!(dispel(INVULNERABILITY).is_ok());
}

#[test]
fn only_unit_enchantments_are_combat_targets() {
    let (s, id) = game("test:spell/ward", TargetRef::World);
    assert_eq!(
        combat_dispel(&s, id, &cast(100), &constants()),
        Err(CombatDispelRefusal::NotUnit)
    );
}
