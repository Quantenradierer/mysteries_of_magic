//! Items: hero slots by hero type, equipping, and items as effect providers (T-077; ITM-01,
//! ITM-02, AT-ITM-01 mechanic form). Test content only: the records are `data/test-content`'s
//! `items.json` shapes, read here as plain structs.

use mysteries_core::state::{Item, Unit};
use mysteries_core::tx::transact;
use mysteries_core::GameState;
use mysteries_rules::{ContentId, Rules, StatCtx};
use mysteries_rules_core::combat::{define_combat_stats, HERO, UNIT_MELEE};
use mysteries_rules_core::items::{
    equip, hero_slots, item_effects, EquipError, HeroSlots, ItemCatalogue, ItemPowerDef,
    ItemTypeDef,
};
use mysteries_rules_core::setup::UNIT_TYPE;
use mysteries_std::ids::{ItemId, UnitId, WizardId};
use mysteries_std::value::Value;

const WIZARD: WizardId = WizardId(1);
const FIGHTER: &str = "test:unit/hero-fighter";
const SCOUT: &str = "test:unit/hero-scout";
const SWORD: &str = "test:itemType/sword";
const HELM: &str = "test:itemType/helm";
const MIGHT: &str = "test:itemPower/might";
const HAND: &str = "test:slot/hand";
const HEAD: &str = "test:slot/head";
const MIGHT_KEY: ContentId = ContentId(7001);

/// Two hero types: the fighter has a hand and a head, the scout has two hands.
fn slots() -> HeroSlots {
    let mut table = HeroSlots::new();
    table.insert(FIGHTER.into(), vec![HAND.into(), HEAD.into()]);
    table.insert(SCOUT.into(), vec![HAND.into(), HAND.into()]);
    table
}

fn catalogue() -> ItemCatalogue {
    let mut c = ItemCatalogue::new();
    c.insert_type(
        SWORD,
        ItemTypeDef {
            slot: HAND.into(),
            base_cost: 30,
        },
    );
    c.insert_type(
        HELM,
        ItemTypeDef {
            slot: HEAD.into(),
            base_cost: 20,
        },
    );
    c.insert_power(
        MIGHT,
        ItemPowerDef {
            key: MIGHT_KEY,
            cost: 40,
            realm: Some("test:realm/life".into()),
            min_books: 1,
            stats: vec![(UNIT_MELEE, 2)],
        },
    );
    c
}

/// A unit of `record` type. Heroes carry the `HERO` marker, as `hire_hero` gives them.
fn unit(s: &mut GameState, record: &str, hero: bool) -> UnitId {
    let mut c = mysteries_core::state::Components::new();
    c.insert(UNIT_TYPE.into(), Value::Text(record.into()));
    if hero {
        c.insert(HERO.into(), Value::Bool(true));
    }
    let (id, _) = transact(s, |tx| {
        Ok::<_, mysteries_core::Reject>(tx.create_unit(Unit {
            x: 1,
            y: 1,
            c,
            owner: Some(WIZARD),
            moves_left: 1,
        }))
    })
    .expect("the unit is created");
    id
}

fn item(s: &mut GameState, record: &str, powers: &[&str]) -> ItemId {
    let id = ItemId(s.items.len() as u32 + 1);
    s.items.insert(
        id,
        Item {
            value: 10,
            record: record.into(),
            powers: powers.iter().map(|p| (*p).into()).collect(),
            holder: None,
            paid: 10,
            owner: None,
            ..Default::default()
        },
    );
    id
}

/// Equips through a transaction that commits nothing on refusal (`equip` writes last).
fn equip_in(s: &mut GameState, item: ItemId, hero: UnitId) -> Result<(), EquipError> {
    transact(s, |tx| {
        Ok::<_, mysteries_core::Reject>(equip(tx, &catalogue(), &slots(), item, hero))
    })
    .expect("no rejection")
    .0
}

fn melee_of(s: &GameState, hero: UnitId) -> i64 {
    let catalogue = catalogue();
    let index = item_effects(s, &catalogue);
    let holder = mysteries_rules::Holder::Unit {
        id: hero,
        owner: WIZARD,
    };
    let modifiers = index
        .modifiers(UNIT_MELEE, holder, &[])
        .expect("the modifiers read");
    let ctx = StatCtx {
        unit: Some(hero),
        wizard: None,
        modifiers,
    };
    let mut rules = Rules::new();
    define_combat_stats(&mut rules, 0).expect("combat stats define once");
    rules
        .stat(UNIT_MELEE, &ctx)
        .to_int(mysteries_std::fixed::Rounding::Trunc)
}

#[test]
fn at_itm_01_two_hero_classes_get_their_slot_kinds() {
    let table = slots();
    assert_eq!(hero_slots(&table, FIGHTER), vec![HAND, HEAD]);
    assert_eq!(hero_slots(&table, SCOUT), vec![HAND, HAND]);
    assert!(hero_slots(&table, "test:unit/nobody").is_empty());
}

#[test]
fn equip_fills_a_slot_of_the_items_kind_and_refuses_a_full_one() {
    let mut s = GameState::new(1, 20, 20);
    let fighter = unit(&mut s, FIGHTER, true);
    let sword_a = item(&mut s, SWORD, &[]);
    let sword_b = item(&mut s, SWORD, &[]);
    let helm = item(&mut s, HELM, &[]);

    equip_in(&mut s, sword_a, fighter).expect("the hand is free");
    let full = equip_in(&mut s, sword_b, fighter);
    assert_eq!(full.err(), Some(EquipError::NoFreeSlot(HAND.into())));
    assert_eq!(s.items.get(&sword_b).and_then(|i| i.holder), None);
    equip_in(&mut s, helm, fighter).expect("the head is free");
    assert_eq!(s.items.get(&helm).and_then(|i| i.holder), Some(fighter));
}

#[test]
fn the_scout_has_two_hands_and_takes_both_swords() {
    let mut s = GameState::new(1, 20, 20);
    let scout = unit(&mut s, SCOUT, true);
    let a = item(&mut s, SWORD, &[]);
    let b = item(&mut s, SWORD, &[]);
    equip_in(&mut s, a, scout).expect("first hand");
    equip_in(&mut s, b, scout).expect("second hand");
    // The fighter has one hand: the same two swords would not both fit on it.
    let fighter = unit(&mut s, FIGHTER, true);
    let c = item(&mut s, SWORD, &[]);
    equip_in(&mut s, c, fighter).expect("one hand");
}

#[test]
fn equip_refuses_a_non_hero_and_an_item_already_held() {
    let mut s = GameState::new(1, 20, 20);
    let plain = unit(&mut s, FIGHTER, false);
    let hero = unit(&mut s, FIGHTER, true);
    let sword = item(&mut s, SWORD, &[]);
    assert_eq!(
        equip_in(&mut s, sword, plain).err(),
        Some(EquipError::NotAHero(plain))
    );
    equip_in(&mut s, sword, hero).expect("equipped");
    assert_eq!(
        equip_in(&mut s, sword, hero).err(),
        Some(EquipError::AlreadyHeld(sword))
    );
}

#[test]
fn an_equipped_item_changes_its_holders_stat_through_a_modifier() {
    let mut s = GameState::new(1, 20, 20);
    let fighter = unit(&mut s, FIGHTER, true);
    let might = item(&mut s, SWORD, &[MIGHT]);
    assert_eq!(melee_of(&s, fighter), 0, "no item, no bonus");

    equip_in(&mut s, might, fighter).expect("equipped");
    assert_eq!(melee_of(&s, fighter), 2, "+2 melee from the equipped power");

    // A loose item (no holder) and a different unit give nothing.
    let other = unit(&mut s, FIGHTER, true);
    assert_eq!(melee_of(&s, other), 0);
}

#[test]
fn equipped_jewelry_item_grants_passive_abilities_to_its_holder() {
    use mysteries_combat::{Cell, Combatant, Field};
    use mysteries_core::state::{Battle, BattleKind, BattleSide};
    use mysteries_map::TileRef;
    use mysteries_rules::Holder;
    use mysteries_rules_core::abilities::{
        battle_index, FLYING, FLYING_ID, INVISIBILITY, INVISIBILITY_ID, MAGIC_IMMUNITY,
        MAGIC_IMMUNITY_ID, REGENERATION, REGENERATION_ID,
    };
    use mysteries_rules_core::experience::unit_abilities;
    use mysteries_rules_core::healing::regenerates;
    use std::collections::BTreeMap;

    let mut s = GameState::new(1, 20, 20);
    let hero = unit(&mut s, FIGHTER, true);
    let ring = item(
        &mut s,
        "test:itemType/jewelry",
        &[
            "core:itemPower/flight",
            "core:itemPower/invisibility",
            "core:itemPower/regeneration",
            "core:itemPower/magic-immunity",
        ],
    );
    assert!(unit_abilities(&s, hero).is_empty());
    assert!(!regenerates(&s, hero, s.units.get(&hero).unwrap()));

    transact(&mut s, |tx| {
        tx.update::<Item, _>(&ring, |it| {
            it.holder = Some(hero);
        });
        Ok(())
    })
    .unwrap();

    let abilities = unit_abilities(&s, hero);
    assert!(abilities.iter().any(|a| a == FLYING_ID));
    assert!(abilities.iter().any(|a| a == INVISIBILITY_ID));
    assert!(abilities.iter().any(|a| a == REGENERATION_ID));
    assert!(abilities.iter().any(|a| a == MAGIC_IMMUNITY_ID));
    assert!(regenerates(&s, hero, s.units.get(&hero).unwrap()));

    let mut combatants = BTreeMap::new();
    combatants.insert(
        hero,
        Combatant {
            at: Cell { x: 1, y: 1 },
            moves: 4,
            waiting: false,
            done: false,
            figures: 1,
            wounds: 0,
            hits: 5,
            melee: 3,
            defence: 3,
            to_hit: 0,
            to_block: 0,
            ammo: 0,
            struck: false,
        },
    );
    let (battle_id, _) = transact(&mut s, |tx| {
        Ok(tx.create_battle(Battle {
            site: TileRef {
                plane: 0,
                x: 1,
                y: 1,
            },
            kind: BattleKind::Field,
            field: Field::uniform(16, 12, 0),
            sides: [
                BattleSide {
                    wizard: Some(WIZARD),
                    units: vec![hero],
                    cast_turn: 0,
                },
                BattleSide {
                    wizard: None,
                    units: Vec::new(),
                    cast_turn: 0,
                },
            ],
            turn: 1,
            active: 0,
            combatants,
        }))
    })
    .unwrap();
    let idx = battle_index(&s, battle_id);
    let holder = Holder::Unit {
        id: hero,
        owner: WIZARD,
    };
    assert_eq!(idx.has_tag(FLYING, holder, &[]), Ok(true));
    assert_eq!(idx.has_tag(INVISIBILITY, holder, &[]), Ok(true));
    assert_eq!(idx.has_tag(REGENERATION, holder, &[]), Ok(true));
    assert_eq!(idx.has_tag(MAGIC_IMMUNITY, holder, &[]), Ok(true));
}

#[test]
fn held_item_combat_powers_and_spell_bonuses_are_wired() {
    use mysteries_rules_core::abilities::{
        ARMOUR_PIERCING_ID, DEATH_TOUCH_ID, ILLUSION_ID, MISSILE_IMMUNITY_ID, STONING_GAZE_ID,
        WEAPON_IMMUNITY_ID,
    };
    use mysteries_rules_core::battle_enchant::{
        defense_bonus_vs, ranged_magic_defense_bonus_vs, resistance_bonus,
    };
    use mysteries_rules_core::combat::caster_pool;
    use mysteries_rules_core::experience::unit_abilities;

    let mut s = GameState::new(1, 20, 20);
    let hero = unit(&mut s, FIGHTER, true);
    let weapon = item(
        &mut s,
        SWORD,
        &[
            "core:itemPower/guardian-wind",
            "core:itemPower/invulnerability",
            "core:itemPower/lightning",
            "core:itemPower/mirage",
            "core:itemPower/vampiric",
            "core:itemPower/death",
            "core:itemPower/stoning",
            "core:itemPower/bless",
            "core:itemPower/resist-elements",
            "core:itemPower/elemental-armour",
            "core:itemPower/righteousness",
        ],
    );
    transact(&mut s, |tx| {
        tx.update::<Item, _>(&weapon, |it| {
            it.holder = Some(hero);
            it.bonuses.insert("spellSkill".into(), 10);
        });
        Ok(())
    })
    .unwrap();

    let abilities = unit_abilities(&s, hero);
    for expected in [
        MISSILE_IMMUNITY_ID,
        WEAPON_IMMUNITY_ID,
        ARMOUR_PIERCING_ID,
        ILLUSION_ID,
        DEATH_TOUCH_ID,
        STONING_GAZE_ID,
    ] {
        assert!(
            abilities.iter().any(|a| a == expected),
            "missing ability {expected}"
        );
    }

    assert_eq!(caster_pool(&s, hero), 10);
    assert_eq!(resistance_bonus(&s, hero, "core:realm/death"), 3);
    assert_eq!(resistance_bonus(&s, hero, "core:realm/chaos"), 16);
    assert_eq!(
        defense_bonus_vs(&s, hero, Some("core:realm/chaos"), None),
        16
    );
    assert_eq!(
        ranged_magic_defense_bonus_vs(&s, hero, Some("core:realm/death"), true),
        50
    );
}
