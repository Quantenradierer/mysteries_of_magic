//! Effect providers, the per-stat index and grants (architecture §5, "Collecting and ordering
//! modifiers"; UNT-06 mechanic form on test content).

use crate::common::{base10, OWNER, SOURCE, UNIT, WORLD};
use mysteries_rules::expr::{Expr, Field, Ty, Value};
use mysteries_rules::{
    ContentId, CtxShape, Effect, EffectIndex, Holder, Op, Phase, ProviderError, Rules, Scope,
    StatCtx, StatDef, StatId, TagId,
};
use mysteries_std::fixed::{Fx, Rounding::Floor};
use mysteries_std::ids::{UnitId, WizardId};

const MELEE: StatId = StatId(1);
const FIRST_STRIKE: TagId = TagId(1);

const DEF: ContentId = ContentId(10);
const ITEM: ContentId = ContentId(20);

const OTHER: WizardId = WizardId(2);
const OTHER_UNIT: UnitId = UnitId(8);

fn unit(id: UnitId, owner: WizardId) -> Holder {
    Holder::Unit { id, owner }
}

fn rules() -> Rules {
    let mut rules = Rules::new();
    rules
        .define_stat(StatDef {
            id: MELEE,
            ctx: CtxShape::Unit,
            base: base10,
            round: Floor,
            clamp: None,
        })
        .unwrap();
    rules
}

fn schema() -> Vec<Field<'static>> {
    vec![Field {
        path: "unit.realm",
        ty: Ty::Text,
    }]
}

fn flat(key: ContentId, scope: Scope, when: Option<&str>, operand: i64) -> Effect {
    Effect::Modifier {
        key,
        stat: MELEE,
        scope,
        when: when.map(|src| Expr::compile_cond(src, &schema()).unwrap()),
        phase: Phase::Flat,
        priority: 0,
        op: Op::Add,
        operand: Fx::from_int(operand),
        group: None,
        round: None,
    }
}

fn grant(key: ContentId, scope: Scope, when: Option<&str>) -> Effect {
    Effect::Grant {
        key,
        tag: FIRST_STRIKE,
        scope,
        when: when.map(|src| Expr::compile_cond(src, &schema()).unwrap()),
    }
}

/// The melee of `subject` in `index`, through the same path a rule uses.
fn melee(index: &EffectIndex, rules: &Rules, subject: Holder, values: &[Value<'_>]) -> Fx {
    let modifiers = index.modifiers(MELEE, subject, values).unwrap();
    rules.stat(
        MELEE,
        &StatCtx {
            unit: match subject {
                Holder::Unit { id, .. } => Some(id),
                _ => None,
            },
            wizard: None,
            modifiers,
        },
    )
}

#[test]
fn definition_component_and_world_effects_evaluate_through_one_path() {
    // UNT-06 mechanic: a unit's definition, an item-like component and a world effect are all
    // registered the same way and reach the stat through the same index and evaluation.
    let rules = rules();
    let mut index = EffectIndex::new();
    let u = unit(UNIT, OWNER);
    let chaos = [Value::Text("chaos")];

    index
        .insert(u, 1, SOURCE, flat(DEF, Scope::Self_, None, 2))
        .unwrap();
    index
        .insert(u, 2, SOURCE, flat(ITEM, Scope::Self_, None, 1))
        .unwrap();
    index
        .insert(
            Holder::World,
            1,
            SOURCE,
            flat(WORLD, Scope::AllUnits, Some("unit.realm == 'chaos'"), 3),
        )
        .unwrap();

    assert_eq!(melee(&index, &rules, u, &chaos), Fx::from_int(16));
    // The world effect is gated by its condition, the other two are not.
    assert_eq!(
        melee(&index, &rules, u, &[Value::Text("life")]),
        Fx::from_int(13)
    );
}

#[test]
fn grants_from_definition_item_and_world_reach_has_tag_the_same_way() {
    let mut index = EffectIndex::new();
    let u = unit(UNIT, OWNER);
    let no_values: [Value<'_>; 0] = [];

    index
        .insert(u, 1, SOURCE, grant(DEF, Scope::Self_, None))
        .unwrap();
    assert!(index.has_tag(FIRST_STRIKE, u, &no_values).unwrap());
    assert!(!index
        .has_tag(FIRST_STRIKE, unit(OTHER_UNIT, OWNER), &no_values)
        .unwrap());

    index.remove(u, 1);
    index
        .insert(u, 2, SOURCE, grant(ITEM, Scope::Self_, None))
        .unwrap();
    assert!(index.has_tag(FIRST_STRIKE, u, &no_values).unwrap());

    index.remove(u, 2);
    index
        .insert(
            Holder::World,
            1,
            SOURCE,
            grant(WORLD, Scope::AllUnits, Some("unit.realm == 'undead'")),
        )
        .unwrap();
    assert!(!index
        .has_tag(FIRST_STRIKE, u, &[Value::Text("life")])
        .unwrap());
    assert!(index
        .has_tag(FIRST_STRIKE, u, &[Value::Text("undead")])
        .unwrap());
}

#[test]
fn owner_and_owner_units_scopes_reach_only_the_owner_side() {
    let rules = rules();
    let mut index = EffectIndex::new();
    let none: [Value<'_>; 0] = [];

    // An owner's trait (a wizard-held effect) and a unit-held Leadership-like effect.
    index
        .insert(
            Holder::Wizard(OWNER),
            1,
            SOURCE,
            flat(DEF, Scope::Owner, None, 1),
        )
        .unwrap();
    index
        .insert(
            unit(UNIT, OWNER),
            1,
            SOURCE,
            flat(ITEM, Scope::OwnerUnits, None, 2),
        )
        .unwrap();

    assert_eq!(
        melee(&index, &rules, unit(UNIT, OWNER), &none),
        Fx::from_int(13)
    );
    assert_eq!(
        melee(&index, &rules, unit(OTHER_UNIT, OWNER), &none),
        Fx::from_int(13)
    );
    assert_eq!(
        melee(&index, &rules, unit(OTHER_UNIT, OTHER), &none),
        Fx::from_int(10)
    );
}

#[test]
fn other_wizards_scope_excludes_the_holder() {
    let mut index = EffectIndex::new();
    index
        .insert(
            Holder::Wizard(OWNER),
            1,
            SOURCE,
            grant(DEF, Scope::OtherWizards, None),
        )
        .unwrap();
    let none: [Value<'_>; 0] = [];
    assert!(!index
        .has_tag(FIRST_STRIKE, Holder::Wizard(OWNER), &none)
        .unwrap());
    assert!(index
        .has_tag(FIRST_STRIKE, Holder::Wizard(OTHER), &none)
        .unwrap());
}

#[test]
fn scopes_that_need_missing_data_are_refused_not_ignored() {
    let index = {
        let mut index = EffectIndex::new();
        index
            .insert(
                unit(UNIT, OWNER),
                1,
                SOURCE,
                flat(DEF, Scope::Target, None, 1),
            )
            .unwrap();
        index
    };
    let err = index.modifiers(MELEE, unit(UNIT, OWNER), &[]).unwrap_err();
    assert_eq!(err, ProviderError::UnsupportedScope(Scope::Target));
}

#[test]
fn a_failing_condition_is_an_error_not_a_silent_miss() {
    let mut index = EffectIndex::new();
    let expr = Expr::compile_cond("unit.realm == 'chaos'", &schema()).unwrap();
    index
        .insert(
            Holder::World,
            1,
            SOURCE,
            Effect::Modifier {
                key: WORLD,
                stat: MELEE,
                scope: Scope::World,
                when: Some(expr),
                phase: Phase::Flat,
                priority: 0,
                op: Op::Add,
                operand: Fx::from_int(1),
                group: None,
                round: None,
            },
        )
        .unwrap();
    // The context lacks the field the condition reads. The index reports it.
    let err = index.modifiers(MELEE, unit(UNIT, OWNER), &[]).unwrap_err();
    assert!(matches!(err, ProviderError::Eval(_)));
}

#[test]
fn index_follows_create_set_and_delete_patches() {
    let rules = rules();
    let mut index = EffectIndex::new();
    let u = unit(UNIT, OWNER);
    let none: [Value<'_>; 0] = [];

    // Create.
    index
        .insert(u, 1, SOURCE, flat(DEF, Scope::Self_, None, 2))
        .unwrap();
    assert_eq!(melee(&index, &rules, u, &none), Fx::from_int(12));
    assert_eq!(
        index.insert(u, 1, SOURCE, flat(DEF, Scope::Self_, None, 5)),
        Err(ProviderError::DuplicateSlot(u, 1))
    );

    // Set replaces the effect in place, and sets an empty slot too.
    index
        .set(u, 1, SOURCE, flat(DEF, Scope::Self_, None, 5))
        .unwrap();
    assert_eq!(melee(&index, &rules, u, &none), Fx::from_int(15));
    index
        .set(u, 2, SOURCE, grant(ITEM, Scope::Self_, None))
        .unwrap();
    assert!(index.has_tag(FIRST_STRIKE, u, &none).unwrap());
    // A set that swaps a modifier for a grant moves it out of the stat index.
    index
        .set(u, 1, SOURCE, grant(DEF, Scope::Self_, None))
        .unwrap();
    assert_eq!(melee(&index, &rules, u, &none), Fx::from_int(10));

    // Delete one slot, then the whole holder.
    assert!(index.remove(u, 2));
    assert!(!index.remove(u, 2));
    // Slot 1 still grants the tag until it is removed too.
    assert!(index.has_tag(FIRST_STRIKE, u, &none).unwrap());
    assert!(index.remove(u, 1));
    assert!(!index.has_tag(FIRST_STRIKE, u, &none).unwrap());
    index
        .insert(u, 3, SOURCE, flat(ITEM, Scope::Self_, None, 4))
        .unwrap();
    index.remove_holder(u);
    assert!(index.content_on(u).is_empty());
    assert_eq!(melee(&index, &rules, u, &none), Fx::from_int(10));
    // Other holders keep their effects when one is cleared.
    index
        .insert(
            unit(OTHER_UNIT, OWNER),
            1,
            SOURCE,
            flat(DEF, Scope::Self_, None, 1),
        )
        .unwrap();
    index.remove_holder(u);
    assert_eq!(index.content_on(unit(OTHER_UNIT, OWNER)).len(), 1);
}

fn city(id: u32, owner: WizardId) -> Holder {
    Holder::City {
        id: mysteries_std::ids::CityId(id),
        owner,
    }
}

#[test]
fn owner_and_owner_cities_scopes_reach_city_subjects_by_owner() {
    let rules = rules();
    let mut index = EffectIndex::new();
    let none: [Value<'_>; 0] = [];

    // A wizard's Owner effect and a city-held OwnerCities effect (both on OWNER's side).
    index
        .insert(
            Holder::Wizard(OWNER),
            1,
            SOURCE,
            flat(DEF, Scope::Owner, None, 1),
        )
        .unwrap();
    index
        .insert(
            city(4, OWNER),
            1,
            SOURCE,
            flat(ITEM, Scope::OwnerCities, None, 2),
        )
        .unwrap();

    // The owner's city gets both, the holder city gets its own OwnerCities effect too.
    assert_eq!(
        melee(&index, &rules, city(4, OWNER), &none),
        Fx::from_int(13)
    );
    assert_eq!(
        melee(&index, &rules, city(5, OWNER), &none),
        Fx::from_int(13)
    );
    // Another wizard's city reaches neither.
    assert_eq!(
        melee(&index, &rules, city(6, OTHER), &none),
        Fx::from_int(10)
    );
}

#[test]
fn owner_cities_from_a_wizard_holder_reaches_that_wizards_cities_only() {
    let rules = rules();
    let mut index = EffectIndex::new();
    let none: [Value<'_>; 0] = [];
    index
        .insert(
            Holder::Wizard(OTHER),
            1,
            SOURCE,
            flat(ITEM, Scope::OwnerCities, None, 3),
        )
        .unwrap();

    assert_eq!(
        melee(&index, &rules, city(7, OTHER), &none),
        Fx::from_int(13)
    );
    assert_eq!(
        melee(&index, &rules, city(8, OWNER), &none),
        Fx::from_int(10)
    );
}
