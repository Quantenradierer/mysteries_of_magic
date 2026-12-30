//! AT-UNT-06 (mechanic form; UNT-06): one "first strike"-style ability on a unit, on an item and on
//! an enchantment takes the same rule path and gives the same answer where its scope reaches.

use mysteries_rules::{ContentId, Effect, EffectIndex, Holder, Scope, SourceRank, TagId};
use mysteries_rules_core::abilities::{AbilityError, AbilityRegistry};
use mysteries_std::ids::{UnitId, WizardId};

const FIRST_STRIKE: TagId = TagId(1);
const FIRST_STRIKE_ID: &str = "test:ability/first-strike";

fn registry() -> AbilityRegistry {
    AbilityRegistry::new([(FIRST_STRIKE_ID, FIRST_STRIKE, ContentId(501))]).unwrap()
}

fn names() -> Vec<String> {
    vec![FIRST_STRIKE_ID.to_string()]
}

/// `has_tag` for one subject, with the grants of one source alone in the index.
fn answers(holder: Holder, effects: Vec<Effect>, subject: Holder) -> bool {
    let mut index = EffectIndex::new();
    for effect in effects {
        index
            .insert(holder, 0, SourceRank(0), effect)
            .expect("slot is free");
    }
    index.has_tag(FIRST_STRIKE, subject, &[]).unwrap()
}

#[test]
fn the_same_ability_gives_the_same_answer_from_a_unit_an_item_and_an_enchantment() {
    let reg = registry();
    let owner = WizardId(1);
    let carrier = Holder::Unit {
        id: UnitId(10),
        owner,
    };
    let own_unit = Holder::Unit {
        id: UnitId(12),
        owner,
    };
    let foreign_unit = Holder::Unit {
        id: UnitId(11),
        owner: WizardId(2),
    };
    // (where the ability sits, the grants it makes, whether it reaches the owner's unit, whether
    // it reaches a rival's unit).
    let sources = [
        (
            "unit",
            carrier,
            reg.grants(&names(), Scope::Self_).unwrap(),
            false,
            false,
        ),
        (
            "item",
            Holder::Wizard(owner),
            reg.grants(&names(), Scope::Owner).unwrap(),
            true,
            false,
        ),
        (
            "enchantment",
            Holder::World,
            reg.grants(&names(), Scope::World).unwrap(),
            true,
            true,
        ),
    ];
    for (label, holder, effects, reaches_own, reaches_foreign) in sources {
        // The carrier itself has the ability whatever the scope.
        assert!(
            answers(holder, effects.clone(), carrier),
            "{label}: carrier"
        );
        assert_eq!(
            answers(holder, effects.clone(), own_unit),
            reaches_own,
            "{label}: owner's other unit"
        );
        assert_eq!(
            answers(holder, effects, foreign_unit),
            reaches_foreign,
            "{label}: rival's unit"
        );
    }
}

#[test]
fn the_three_sources_share_one_index_and_removing_one_removes_only_its_grant() {
    let reg = registry();
    let owner = WizardId(1);
    let unit = Holder::Unit {
        id: UnitId(10),
        owner,
    };
    let mut index = EffectIndex::new();
    for (holder, scope) in [
        (unit, Scope::Self_),
        (Holder::Wizard(owner), Scope::Owner),
        (Holder::World, Scope::World),
    ] {
        for effect in reg.grants(&names(), scope).unwrap() {
            index.insert(holder, 0, SourceRank(0), effect).unwrap();
        }
    }
    assert!(index.has_tag(FIRST_STRIKE, unit, &[]).unwrap());
    index.remove_holder(Holder::World);
    assert!(
        index.has_tag(FIRST_STRIKE, unit, &[]).unwrap(),
        "unit and item still grant it"
    );
    index.remove_holder(unit);
    index.remove_holder(Holder::Wizard(owner));
    assert!(!index.has_tag(FIRST_STRIKE, unit, &[]).unwrap());
}

#[test]
fn a_name_the_registry_lacks_is_refused() {
    let reg = registry();
    let err = reg
        .grants(&["test:ability/none".to_string()], Scope::Self_)
        .unwrap_err();
    assert_eq!(err, AbilityError::Unknown("test:ability/none".into()));
}

#[test]
fn a_repeated_ability_id_is_refused() {
    let err = AbilityRegistry::new([
        (FIRST_STRIKE_ID, FIRST_STRIKE, ContentId(501)),
        (FIRST_STRIKE_ID, TagId(2), ContentId(502)),
    ])
    .unwrap_err();
    assert_eq!(err, AbilityError::Duplicate(FIRST_STRIKE_ID.into()));
}

/// Verify that the core registry contains both T-817a and T-817b abilities with distinct
/// tags and content IDs after the merge conflict resolution.
#[test]
fn core_registry_contains_all_merged_abilities() {
    use mysteries_rules_core::abilities::core_registry;

    let reg = core_registry();

    // T-817a abilities
    let magic_immunity = reg.get("core:ability/magic-immunity").unwrap();
    let illusion = reg.get("core:ability/illusion").unwrap();
    let flying = reg.get("core:ability/swimming-sailing-flying").unwrap();
    let fire_immunity = reg.get("core:ability/fire-immunity").unwrap();

    // T-817b abilities
    let armour_piercing = reg.get("core:ability/armour-piercing").unwrap();
    let large_shield = reg.get("core:ability/large-shield").unwrap();
    let lucky = reg.get("core:ability/lucky").unwrap();
    let holy_bonus = reg.get("core:ability/holy-bonus").unwrap();
    let leadership = reg.get("core:ability/leadership").unwrap();
    let resistance_to_all = reg.get("core:ability/resistance-to-all").unwrap();

    // All should have distinct tags
    let tags = vec![
        magic_immunity.tag,
        illusion.tag,
        flying.tag,
        fire_immunity.tag,
        armour_piercing.tag,
        large_shield.tag,
        lucky.tag,
        holy_bonus.tag,
        leadership.tag,
        resistance_to_all.tag,
    ];
    let mut sorted_tags = tags.clone();
    sorted_tags.sort();
    sorted_tags.dedup();
    assert_eq!(
        sorted_tags.len(),
        tags.len(),
        "All merged abilities must have distinct TagIds"
    );

    // All should have distinct content IDs
    let content_ids = vec![
        magic_immunity.content,
        illusion.content,
        flying.content,
        fire_immunity.content,
        armour_piercing.content,
        large_shield.content,
        lucky.content,
        holy_bonus.content,
        leadership.content,
        resistance_to_all.content,
    ];
    let mut sorted_content = content_ids.clone();
    sorted_content.sort();
    sorted_content.dedup();
    assert_eq!(
        sorted_content.len(),
        content_ids.len(),
        "All merged abilities must have distinct ContentIds"
    );
}
