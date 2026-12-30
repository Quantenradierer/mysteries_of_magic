//! Item creation at a forge (ITM-02, AT-ITM-02 mechanic form, T-077a).

use std::collections::{BTreeMap, BTreeSet};

use mysteries_core::forge::{ForgePower, ForgeRules, ForgeType, ItemDesign};
use mysteries_core::options::OptionValue;
use mysteries_core::state::{GameState, Item, Wizard, WizardWriter};
use mysteries_core::tx::transact;
use mysteries_core::{Command, Reject, SeatController};
use mysteries_std::ids::{ItemId, SeatId, WizardId};

const FORGE_RELIC: &str = "test:spell/forge-relic";
const ARTIFICER: &str = "test:wizardTrait/artificer";
const RUNEMASTER: &str = "test:wizardTrait/runemaster";
const SWORD: &str = "test:itemType/sword";
const FLAMING: &str = "test:itemPower/flaming";
const MANA: i64 = 1000;

/// Forge rules for the mechanic test: a sword (base 100, 10 per bonus point), Flaming (300) and a
/// fire-realm power. Artificer takes 50% and Runemaster 25% off the mana paid.
fn rules() -> ForgeRules {
    ForgeRules {
        grants: BTreeSet::from([FORGE_RELIC.to_string()]),
        types: BTreeMap::from([(
            SWORD.to_string(),
            ForgeType {
                base_cost: 100,
                bonus_cost: 10,
            },
        )]),
        powers: BTreeMap::from([(
            FLAMING.to_string(),
            ForgePower {
                cost: 300,
                realm: None,
                min_books: 0,
                ..Default::default()
            },
        )]),
        reductions: BTreeMap::from([(ARTIFICER.to_string(), 50), (RUNEMASTER.to_string(), 25)]),
        ..ForgeRules::default()
    }
}

/// A fresh game: seat 0 is a local human with one wizard holding `MANA`, the forge rules installed.
fn game() -> (GameState, WizardId) {
    let mut s = GameState::new(7, 60, 40);
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    s.ruleset_mut().forge = Some(rules());
    let wizard = *s.wizards.iter().next().expect("the seat's wizard").0;
    transact(&mut s, |tx| {
        WizardWriter::new(tx, wizard).set_mana(MANA);
        Ok(())
    })
    .unwrap();
    (s, wizard)
}

/// Gives the wizard a known spell, or a held wizard_trait (an option set to true).
fn learn(s: &mut GameState, wizard: WizardId, spell: Option<&str>, wizard_trait: Option<&str>) {
    transact(s, |tx| {
        let _ = tx.update::<Wizard, _>(&wizard, |w| {
            if let Some(spell) = spell {
                w.known.insert(spell.to_string());
            }
            if let Some(wizard_trait) = wizard_trait {
                w.options
                    .insert(wizard_trait.to_string(), OptionValue::Bool(true));
            }
        });
        Ok(())
    })
    .unwrap();
}

fn sword_with_flaming(attack_points: u32) -> Command {
    Command::ItemCreate {
        design: ItemDesign {
            record: SWORD.into(),
            bonus: attack_points,
            powers: vec![FLAMING.into()],
            ..Default::default()
        },
    }
}

fn mana(s: &GameState, wizard: WizardId) -> i64 {
    s.wizards.get(&wizard).expect("the wizard").mana
}

/// Starts the design and finishes its cast, as the casting phase does.
fn forged(s: &mut GameState, wizard: WizardId, cmd: &Command) {
    s.apply(cmd).unwrap();
    transact(s, |tx| {
        WizardWriter::new(tx, wizard).set_casting(None);
        mysteries_core::forge::complete(tx, wizard)?;
        Ok::<(), Reject>(())
    })
    .unwrap();
}

/// The one item row, if any.
fn only_item(s: &GameState) -> Option<(ItemId, Item)> {
    s.items.iter().next().map(|(id, item)| (*id, item.clone()))
}

#[test]
fn at_itm_02_cost_is_base_plus_bonus_and_powers_reduced_by_wizard_traits() {
    // AT-ITM-02: Forge Relic known, Artificer. Sword +3 attack with Flaming:
    // cost = (100 + 3 x 10 + 300) x 50% = 215 mana.
    let (mut s, wizard) = game();
    learn(&mut s, wizard, Some(FORGE_RELIC), Some(ARTIFICER));
    forged(&mut s, wizard, &sword_with_flaming(3));
    let (_, item) = only_item(&s).expect("the item is created");
    assert_eq!(item.record, SWORD);
    assert_eq!(item.powers, vec![FLAMING.to_string()]);
    assert_eq!(item.holder, None);
    assert_eq!(item.value, 215, "the stored value matches what was paid");
    assert_eq!(item.paid, 215, "the cast costs the reduced price");
}

#[test]
fn reductions_add_and_apply_once_and_update_value() {
    // Artificer -50% and Runemaster -25% add to 75% off: paid 430 x 25% = 108 (rounded half up).
    let (mut s, wizard) = game();
    learn(&mut s, wizard, Some(FORGE_RELIC), Some(ARTIFICER));
    learn(&mut s, wizard, None, Some(RUNEMASTER));
    forged(&mut s, wizard, &sword_with_flaming(3));
    let (_, item) = only_item(&s).expect("the item is created");
    assert_eq!(item.value, 108);
    assert_eq!(item.paid, 108);
    let back = i64::from(item.value) / 2;
    assert!(back <= i64::from(item.paid));
}

#[test]
fn without_a_forge_spell_nothing_is_created_or_paid() {
    let (mut s, wizard) = game();
    learn(&mut s, wizard, None, Some(ARTIFICER));
    let err = s.apply(&sword_with_flaming(3)).unwrap_err();
    assert_eq!(err, Reject::NoForgeGrant);
    assert!(only_item(&s).is_none());
    assert_eq!(mana(&s, wizard), MANA);
}

#[test]
fn unknown_records_are_refused_and_charge_nothing() {
    let (mut s, wizard) = game();
    learn(&mut s, wizard, Some(FORGE_RELIC), None);
    let unknown_type = Command::ItemCreate {
        design: ItemDesign {
            record: "test:itemType/nothing".into(),
            bonus: 0,
            powers: vec![],
            ..Default::default()
        },
    };
    assert!(matches!(
        s.apply(&unknown_type),
        Err(Reject::UnknownItemType(_))
    ));
    let unknown_power = Command::ItemCreate {
        design: ItemDesign {
            record: SWORD.into(),
            bonus: 0,
            powers: vec!["test:itemPower/nothing".into()],
            ..Default::default()
        },
    };
    assert!(matches!(
        s.apply(&unknown_power),
        Err(Reject::UnknownItemPower(_))
    ));
    assert!(only_item(&s).is_none());
    assert_eq!(mana(&s, wizard), MANA);
}

#[test]
fn itm_03_a_design_is_cast_overland_and_no_item_exists_until_the_cast_completes() {
    let (mut s, wizard) = game();
    learn(&mut s, wizard, Some(FORGE_RELIC), None);
    // Dearer than the reserve: the casting turns collect the price.
    s.apply(&sword_with_flaming(100)).unwrap();
    let row = s.wizards.get(&wizard).unwrap();
    assert_eq!(row.casting.as_deref(), Some(FORGE_RELIC));
    assert_eq!(row.cast_spent, 0);
    assert_eq!(row.mana, MANA, "nothing is paid up front");
    let (_, item) = only_item(&s).expect("the design is kept");
    assert_eq!(item.owner, None, "no wizard holds the item yet");
    assert_eq!(item.paid, 1400);
    // One cast at a time.
    assert_eq!(
        s.apply(&sword_with_flaming(0)).unwrap_err(),
        Reject::AlreadyCasting
    );
    // Cancelling drops the design.
    s.apply(&Command::SpellCancel { wizard: wizard.0 }).unwrap();
    assert!(only_item(&s).is_none());
}

#[test]
fn a_realm_power_needs_a_book_of_that_realm() {
    let (mut s, wizard) = game();
    learn(&mut s, wizard, Some(FORGE_RELIC), None);
    s.ruleset_mut().forge.as_mut().unwrap().powers.insert(
        FLAMING.into(),
        ForgePower {
            cost: 300,
            realm: Some("test:realm/fire".into()),
            min_books: 2,
            ..Default::default()
        },
    );
    let err = s.apply(&sword_with_flaming(0)).unwrap_err();
    assert_eq!(err, Reject::PowerNeedsRealm(FLAMING.into()));
    transact(&mut s, |tx| {
        let _ = tx.update::<Wizard, _>(&wizard, |w| {
            w.realm_books.insert("test:realm/fire".into(), 2);
        });
        Ok(())
    })
    .unwrap();
    forged(&mut s, wizard, &sword_with_flaming(0));
    assert!(only_item(&s).is_some());
}

#[test]
fn a_forge_with_no_rules_refuses_every_design() {
    let (mut s, wizard) = game();
    learn(&mut s, wizard, Some(FORGE_RELIC), None);
    s.ruleset_mut().forge = None;
    assert_eq!(
        s.apply(&sword_with_flaming(0)).unwrap_err(),
        Reject::NoRules
    );
}

#[test]
fn item_ids_are_never_reused() {
    let (mut s, wizard) = game();
    learn(&mut s, wizard, Some(FORGE_RELIC), Some(ARTIFICER));
    forged(&mut s, wizard, &sword_with_flaming(0));
    forged(&mut s, wizard, &sword_with_flaming(0));
    let ids: Vec<u32> = s.items.iter().map(|(id, _)| id.0).collect();
    assert_eq!(ids.len(), 2);
    assert_ne!(ids[0], ids[1]);
}

const ENCHANT_ITEM: &str = "test:spell/enchant-item";

/// Rules for AT-ITM-03: Enchant Item caps one power at 200, Forge Relic has no cap, and an
/// item carries at most 4 powers. Powers cost 100, 200, 300 and 400.
fn limited_game() -> (GameState, WizardId) {
    let (mut s, wizard) = game();
    let f = s.ruleset_mut().forge.as_mut().unwrap();
    f.grants.insert(ENCHANT_ITEM.into());
    f.limits.insert(ENCHANT_ITEM.into(), 200);
    f.max_powers = Some(4);
    for (i, cost) in [100, 200, 300, 400].into_iter().enumerate() {
        f.powers.insert(
            format!("test:itemPower/p{i}"),
            ForgePower {
                cost,
                realm: None,
                min_books: 0,
                ..Default::default()
            },
        );
    }
    f.powers.remove(FLAMING);
    (s, wizard)
}

fn design(powers: &[&str]) -> Command {
    Command::ItemCreate {
        design: ItemDesign {
            record: SWORD.into(),
            bonus: 0,
            powers: powers.iter().map(|p| p.to_string()).collect(),
            ..Default::default()
        },
    }
}

#[test]
fn at_itm_03_enchant_item_offers_only_powers_up_to_its_limit() {
    let (mut s, wizard) = limited_game();
    learn(&mut s, wizard, Some(ENCHANT_ITEM), None);
    let offered = mysteries_core::forge::offered_powers(&s, SeatId(0));
    assert_eq!(offered, vec!["test:itemPower/p0", "test:itemPower/p1"]);
    // A power over the cap is refused and charges nothing.
    assert_eq!(
        s.apply(&design(&["test:itemPower/p2"])).unwrap_err(),
        Reject::PowerOverLimit("test:itemPower/p2".into())
    );
    assert!(only_item(&s).is_none());
    assert_eq!(mana(&s, wizard), MANA);
    forged(&mut s, wizard, &design(&["test:itemPower/p1"]));
    assert!(only_item(&s).is_some());
}

#[test]
fn at_itm_03_forge_relic_has_no_cap_and_an_item_takes_at_most_four_powers() {
    let (mut s, wizard) = limited_game();
    learn(&mut s, wizard, Some(FORGE_RELIC), None);
    transact(&mut s, |tx| {
        WizardWriter::new(tx, wizard).set_mana(2000);
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert_eq!(
        mysteries_core::forge::offered_powers(&s, SeatId(0)).len(),
        4
    );
    let five = [
        "test:itemPower/p0",
        "test:itemPower/p1",
        "test:itemPower/p2",
        "test:itemPower/p3",
        "test:itemPower/p0",
    ];
    assert_eq!(
        s.apply(&design(&five)).unwrap_err(),
        Reject::TooManyPowers(4)
    );
    assert!(only_item(&s).is_none());
    forged(&mut s, wizard, &design(&five[..4]));
    assert!(only_item(&s).is_some());
}

#[test]
fn the_most_generous_grant_applies_and_no_grant_offers_nothing() {
    let (mut s, wizard) = limited_game();
    assert!(mysteries_core::forge::offered_powers(&s, SeatId(0)).is_empty());
    learn(&mut s, wizard, Some(ENCHANT_ITEM), None);
    learn(&mut s, wizard, Some(FORGE_RELIC), None);
    assert_eq!(
        mysteries_core::forge::offered_powers(&s, SeatId(0)).len(),
        4
    );
}

const FIREBALL: &str = "test:spell/fireball";

/// ITM-02 / ITM-06: a named item with an icon and a charged spell. The spell costs 40 a charge,
/// three charges add 120 to the value, and the item keeps the name, icon, spell and charges.
#[test]
fn a_named_item_with_a_charged_spell_is_forged_and_priced() {
    let (mut s, wizard) = game();
    let mut r = rules();
    r.spells = BTreeMap::from([(FIREBALL.to_string(), 40)]);
    r.max_charges = Some(5);
    r.icons = Some(10);
    s.ruleset_mut().forge = Some(r);
    learn(&mut s, wizard, Some(FORGE_RELIC), None);
    learn(&mut s, wizard, Some(FIREBALL), None);
    let design = ItemDesign {
        record: SWORD.into(),
        icon: 7,
        name: Some("Dawnbringer".into()),
        spell: Some(FIREBALL.into()),
        charges: 3,
        ..Default::default()
    };
    forged(&mut s, wizard, &Command::ItemCreate { design });
    let (_, item) = only_item(&s).expect("the item is created");
    assert_eq!(item.name.as_deref(), Some("Dawnbringer"));
    assert_eq!((item.icon, item.charges), (7, 3));
    assert_eq!(item.spell.as_deref(), Some(FIREBALL));
    assert_eq!((item.value, item.paid), (220, 220));
}

/// A bad name, icon, spell or charge count is refused and changes nothing.
#[test]
fn a_bad_name_icon_spell_or_charges_are_refused_and_change_nothing() {
    let (mut s, wizard) = game();
    let mut r = rules();
    r.spells = BTreeMap::from([(FIREBALL.to_string(), 40)]);
    r.max_charges = Some(5);
    r.icons = Some(10);
    s.ruleset_mut().forge = Some(r);
    learn(&mut s, wizard, Some(FORGE_RELIC), None);
    let design = |f: &dyn Fn(&mut ItemDesign)| {
        let mut d = ItemDesign {
            record: SWORD.into(),
            ..Default::default()
        };
        f(&mut d);
        Command::ItemCreate { design: d }
    };
    let long = "x".repeat(31);
    let cases: Vec<(Command, Reject)> = vec![
        (
            design(&|d| d.name = Some(long.clone())),
            Reject::BadItemName,
        ),
        (design(&|d| d.name = Some("  ".into())), Reject::BadItemName),
        (design(&|d| d.icon = 10), Reject::BadItemIcon(10)),
        (
            design(&|d| {
                d.spell = Some(FIREBALL.into());
                d.charges = 1;
            }),
            // Not known yet.
            Reject::UnknownItemSpell(FIREBALL.into()),
        ),
        (design(&|d| d.charges = 2), Reject::BadCharges(5)),
    ];
    for (cmd, want) in cases {
        assert_eq!(s.apply(&cmd).unwrap_err(), want);
    }
    learn(&mut s, wizard, Some(FIREBALL), None);
    for charges in [0, 6] {
        let cmd = design(&|d| {
            d.spell = Some(FIREBALL.into());
            d.charges = charges;
        });
        assert_eq!(s.apply(&cmd).unwrap_err(), Reject::BadCharges(5));
    }
    assert!(only_item(&s).is_none());
    assert_eq!(mana(&s, wizard), MANA);
}

#[test]
fn offered_powers_for_and_item_create_enforce_allowed_on() {
    const RING: &str = "test:itemType/ring";
    const BLESS: &str = "test:itemPower/bless";
    let (mut s, wizard) = game();
    let f = s.ruleset_mut().forge.as_mut().unwrap();
    f.types.insert(
        RING.into(),
        ForgeType {
            base_cost: 50,
            bonus_cost: 10,
        },
    );
    f.powers.insert(
        FLAMING.into(),
        ForgePower {
            cost: 300,
            realm: None,
            min_books: 0,
            allowed_on: vec![SWORD.into()],
        },
    );
    f.powers.insert(
        BLESS.into(),
        ForgePower {
            cost: 200,
            realm: None,
            min_books: 0,
            allowed_on: vec![RING.into()],
        },
    );
    learn(&mut s, wizard, Some(FORGE_RELIC), None);

    assert_eq!(
        mysteries_core::forge::offered_powers_for(&s, SeatId(0), SWORD),
        vec![FLAMING.to_string()]
    );
    assert_eq!(
        mysteries_core::forge::offered_powers_for(&s, SeatId(0), RING),
        vec![BLESS.to_string()]
    );
    assert!(
        mysteries_core::forge::offered_powers_for(&s, SeatId(0), "test:itemType/missing")
            .is_empty()
    );

    assert_eq!(
        s.apply(&Command::ItemCreate {
            design: ItemDesign {
                record: RING.into(),
                powers: vec![FLAMING.into()],
                ..Default::default()
            },
        })
        .unwrap_err(),
        Reject::PowerNotAllowed(FLAMING.into())
    );
    assert!(only_item(&s).is_none());
    assert_eq!(mana(&s, wizard), MANA);

    let design = ItemDesign {
        record: RING.into(),
        powers: vec![BLESS.into()],
        ..Default::default()
    };
    forged(&mut s, wizard, &Command::ItemCreate { design });
    let (_, item) = only_item(&s).expect("ring with Bless created");
    assert_eq!(item.record, RING);
    assert_eq!(item.powers, vec![BLESS.to_string()]);

    // Duplicate powers are rejected.
    assert_eq!(
        s.apply(&Command::ItemCreate {
            design: ItemDesign {
                record: RING.into(),
                powers: vec![BLESS.into(), BLESS.into()],
                ..Default::default()
            },
        })
        .unwrap_err(),
        Reject::PowerNotAllowed(BLESS.into())
    );
}

#[test]
fn a_finished_forge_cast_emits_item_created_with_the_item_id() {
    let (mut s, wizard) = game();
    learn(&mut s, wizard, Some(FORGE_RELIC), None);
    let out = s
        .apply(&Command::ItemCreate {
            design: ItemDesign {
                record: SWORD.into(),
                ..Default::default()
            },
        })
        .unwrap();
    assert!(out
        .events
        .iter()
        .any(|e| matches!(&e.kind, mysteries_core::EventKind::SpellCastStarted { .. })));
    let (events, _) = transact(&mut s, |tx| {
        WizardWriter::new(tx, wizard).set_casting(None);
        mysteries_core::forge::complete(tx, wizard)
    })
    .unwrap();
    let (item_id, _) = only_item(&s).expect("item created");
    assert!(
        events.iter().any(|(kind, _)| matches!(
            kind,
            mysteries_core::EventKind::ItemCreated { item, wizard: w }
                if *item == item_id.0 && *w == wizard.0
        )),
        "expected ItemCreated event for item {}, got {events:?}",
        item_id.0
    );
}
