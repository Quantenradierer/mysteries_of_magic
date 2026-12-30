//! The item vault, equipping and the anvil (ITM-05, AT-ITM-05, T-078).

use std::collections::BTreeMap;

use mysteries_core::items::{ItemRules, VAULT_KIND};
use mysteries_core::state::{Components, GameState, Item, Unit, WizardWriter};
use mysteries_core::tx::transact;
use mysteries_core::{Command, Reject, SeatController};
use mysteries_std::ids::{DecisionId, ItemId, SeatId, UnitId, WizardId};
use mysteries_std::value::Value;

const SWORD: &str = "test:itemType/sword";
const PLATE: &str = "test:itemType/plate";
const HERO: &str = "test:unit/hero";

fn rules() -> ItemRules {
    ItemRules {
        vault_cap: 4,
        anvil_pct: 50,
        send_mana: 20,
        slot_of: BTreeMap::from([
            (SWORD.into(), "weapon".into()),
            (PLATE.into(), "armor".into()),
        ]),
        hero_slots: BTreeMap::from([(HERO.into(), vec!["weapon".into(), "armor".into()])]),
        prefabs: Vec::new(),
    }
}

fn game() -> (GameState, WizardId) {
    let mut s = GameState::new(7, 60, 40);
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    s.ruleset_mut().items = Some(rules());
    s.ruleset_mut().unit_type_key = "core:unit/type".into();
    let wizard = *s.wizards.iter().next().expect("the wizard").0;
    transact(&mut s, |tx| {
        WizardWriter::new(tx, wizard).set_mana(100);
        Ok(())
    })
    .unwrap();
    (s, wizard)
}

fn hero(s: &mut GameState, wizard: WizardId) -> UnitId {
    transact(s, |tx| {
        let mut c = Components::new();
        c.insert("core:unit/type".into(), Value::Text(HERO.into()));
        Ok(tx.create_unit(Unit {
            x: 3,
            y: 3,
            c,
            owner: Some(wizard),
            moves_left: 0,
        }))
    })
    .unwrap()
    .0
}

fn item(s: &mut GameState, wizard: WizardId, record: &str, value: u32) -> ItemId {
    transact(s, |tx| {
        Ok(tx.create_item(Item {
            value,
            record: record.into(),
            powers: Vec::new(),
            holder: None,
            paid: value,
            owner: Some(wizard),
            ..Default::default()
        }))
    })
    .unwrap()
    .0
}

fn mana(s: &GameState, w: WizardId) -> i64 {
    s.wizards.get(&w).unwrap().mana
}

/// Completes the cast of the designed item (ITM-03), as the casting phase does.
fn finish_forge(s: &mut GameState, wizard: WizardId) {
    mysteries_core::tx::transact(s, |tx| {
        WizardWriter::new(tx, wizard).set_casting(None);
        mysteries_core::forge::complete(tx, wizard)
    })
    .unwrap();
}

#[test]
fn at_itm_05_a_full_vault_forces_a_decision_and_the_anvil_pays_half() {
    let (mut s, wizard) = game();
    let ids: Vec<ItemId> = (0..4).map(|_| item(&mut s, wizard, SWORD, 200)).collect();
    assert_eq!(mysteries_core::items::vault_of(&s, wizard).len(), 4);
    // A fifth item arrives (a forge): it opens the decision and no item row is made yet.
    s.ruleset_mut().forge = Some(mysteries_core::forge::ForgeRules {
        grants: ["g".to_string()].into(),
        types: BTreeMap::from([(
            SWORD.to_string(),
            mysteries_core::forge::ForgeType {
                base_cost: 10,
                bonus_cost: 0,
            },
        )]),
        ..Default::default()
    });
    transact(&mut s, |tx| {
        let _ = tx.update::<mysteries_core::state::Wizard, _>(&wizard, |w| {
            w.known.insert("g".into());
        });
        Ok(())
    })
    .unwrap();
    let h = hero(&mut s, wizard);
    s.apply(&Command::ItemCreate {
        design: mysteries_core::forge::ItemDesign {
            record: SWORD.into(),
            bonus: 0,
            powers: vec![],
            ..Default::default()
        },
    })
    .unwrap();
    finish_forge(&mut s, wizard);
    assert_eq!(s.items.len(), 4, "the fifth item waits on the decision");
    let (did, row) = s
        .decisions
        .iter()
        .next()
        .map(|(i, d)| (*i, d.clone()))
        .unwrap();
    assert_eq!(row.kind, VAULT_KIND);
    assert!(row.options.contains(&"discard".to_string()));
    assert!(row.options.contains(&format!("equip:{}", h.0)));
    assert!(row.options.contains(&format!("drop:{}", ids[0].0)));
    // Equipping it onto the hero fills the hero's weapon slot, the vault stays at four.
    s.apply(&Command::Decide {
        decision: did.0,
        option: format!("equip:{}", h.0),
    })
    .unwrap();
    assert_eq!(s.items.len(), 5);
    assert_eq!(mysteries_core::items::held_by(&s, h).len(), 1);
    assert_eq!(mysteries_core::items::vault_of(&s, wizard).len(), 4);
    // The anvil: a 200-value item returns 100 mana.
    let before = mana(&s, wizard);
    s.apply(&Command::ItemBreak { item: ids[0].0 }).unwrap();
    assert_eq!(mana(&s, wizard), before + 100);
    assert!(s.items.get(&ids[0]).is_none());
}

#[test]
fn discarding_and_dropping_resolve_the_decision() {
    let (mut s, wizard) = game();
    let ids: Vec<ItemId> = (0..4).map(|_| item(&mut s, wizard, SWORD, 10)).collect();
    let arrive = |s: &mut GameState| {
        transact(s, |tx| {
            mysteries_core::items::grant(
                tx,
                wizard,
                mysteries_core::items::NewItem {
                    record: SWORD.into(),
                    powers: vec![],
                    value: 77,
                    paid: 77,
                    ..Default::default()
                },
            )
        })
        .unwrap()
    };
    assert_eq!(arrive(&mut s).0.len(), 1);
    let did = *s.decisions.iter().next().unwrap().0;
    s.apply(&Command::Decide {
        decision: did.0,
        option: "discard".into(),
    })
    .unwrap();
    assert_eq!(s.items.len(), 4);
    arrive(&mut s);
    let did = *s.decisions.iter().next().unwrap().0;
    // An answer the decision does not list is refused and changes nothing.
    assert!(s
        .apply(&Command::Decide {
            decision: did.0,
            option: "equip:999".into(),
        })
        .is_err());
    s.apply(&Command::Decide {
        decision: did.0,
        option: format!("drop:{}", ids[1].0),
    })
    .unwrap();
    assert!(s.items.get(&ids[1]).is_none());
    assert_eq!(s.items.len(), 4);
    assert!(s.items.iter().any(|(_, i)| i.value == 77));
}

#[test]
fn equip_swap_unequip_and_the_send_cost() {
    let (mut s, wizard) = game();
    let h = hero(&mut s, wizard);
    let a = item(&mut s, wizard, SWORD, 10);
    let b = item(&mut s, wizard, SWORD, 20);
    let _plate = item(&mut s, wizard, PLATE, 30);
    // No fortress rule: every hero is away, so each send costs 20 mana.
    s.apply(&Command::ItemEquip {
        item: a.0,
        hero: h.0,
    })
    .unwrap();
    assert_eq!(mana(&s, wizard), 80);
    // The weapon slot is taken.
    assert_eq!(
        s.apply(&Command::ItemEquip {
            item: b.0,
            hero: h.0
        })
        .unwrap_err(),
        Reject::NoItemSlot(h.0)
    );
    assert_eq!(mana(&s, wizard), 80, "a refusal charges nothing");
    // Swapping two swords: b takes a's slot, a goes to the vault.
    s.apply(&Command::ItemSwap {
        item: b.0,
        other: a.0,
    })
    .unwrap();
    assert_eq!(s.items.get(&b).unwrap().holder, Some(h));
    assert_eq!(s.items.get(&a).unwrap().holder, None);
    assert_eq!(mana(&s, wizard), 60);
    s.apply(&Command::ItemUnequip { item: b.0 }).unwrap();
    assert_eq!(s.items.get(&b).unwrap().holder, None);
}

#[test]
fn another_wizards_item_and_a_non_hero_are_refused() {
    let (mut s, wizard) = game();
    let a = item(&mut s, wizard, SWORD, 10);
    let not_hero = transact(&mut s, |tx| {
        Ok(tx.create_unit(Unit {
            x: 1,
            y: 1,
            c: Components::new(),
            owner: Some(wizard),
            moves_left: 0,
        }))
    })
    .unwrap()
    .0;
    assert_eq!(
        s.apply(&Command::ItemEquip {
            item: a.0,
            hero: not_hero.0
        })
        .unwrap_err(),
        Reject::NotAHero(not_hero.0)
    );
    assert_eq!(
        s.apply(&Command::ItemBreak { item: 9999 }).unwrap_err(),
        Reject::UnknownItem(9999)
    );
    let _ = DecisionId(0);
}

#[test]
fn disbanding_a_hero_unequips_held_items_back_to_vault() {
    let (mut s, wizard) = game();
    let h = hero(&mut s, wizard);
    let sword = item(&mut s, wizard, SWORD, 10);
    s.apply(&Command::ItemEquip {
        item: sword.0,
        hero: h.0,
    })
    .unwrap();
    assert_eq!(s.items.get(&sword).unwrap().holder, Some(h));

    s.apply(&Command::UnitDisband { units: vec![h.0] }).unwrap();
    assert!(s.units.get(&h).is_none(), "hero was removed");
    let it = s.items.get(&sword).expect("item remains in wizard's vault");
    assert_eq!(it.owner, Some(wizard));
    assert_eq!(it.holder, None, "holder must be cleared on disband");
}

#[test]
fn five_consecutive_item_creates_cannot_exceed_vault_cap() {
    let (mut s, wizard) = game();
    s.ruleset_mut().forge = Some(mysteries_core::forge::ForgeRules {
        grants: ["g".to_string()].into(),
        types: BTreeMap::from([(
            SWORD.to_string(),
            mysteries_core::forge::ForgeType {
                base_cost: 10,
                bonus_cost: 0,
            },
        )]),
        ..Default::default()
    });
    transact(&mut s, |tx| {
        let _ = tx.update::<mysteries_core::state::Wizard, _>(&wizard, |w| {
            w.known.insert("g".into());
        });
        Ok(())
    })
    .unwrap();

    for i in 0..4 {
        s.apply(&Command::ItemCreate {
            design: mysteries_core::forge::ItemDesign {
                record: SWORD.into(),
                bonus: 0,
                powers: vec![],
                ..Default::default()
            },
        })
        .unwrap();
        finish_forge(&mut s, wizard);
        assert_eq!(mysteries_core::items::vault_of(&s, wizard).len(), i + 1);
    }

    // 5th ItemCreate must NOT place a 5th item into the vault; it opens core:decision/item-vault.
    s.apply(&Command::ItemCreate {
        design: mysteries_core::forge::ItemDesign {
            record: SWORD.into(),
            bonus: 0,
            powers: vec![],
            ..Default::default()
        },
    })
    .unwrap();
    finish_forge(&mut s, wizard);
    assert_eq!(mysteries_core::items::vault_of(&s, wizard).len(), 4);
    assert_eq!(s.items.len(), 4);
    let did = s
        .decisions
        .iter()
        .find(|(_, d)| d.kind == VAULT_KIND)
        .map(|(id, _)| *id)
        .expect("5th ItemCreate opens item-vault decision");
    s.apply(&Command::Decide {
        decision: did.0,
        option: "discard".into(),
    })
    .unwrap();
    assert_eq!(mysteries_core::items::vault_of(&s, wizard).len(), 4);
    assert_eq!(s.items.len(), 4);
}

#[test]
fn engaged_hero_rejects_equip_unequip_swap_and_break() {
    let (mut s, wizard) = game();
    let h1 = hero(&mut s, wizard);
    let h2 = hero(&mut s, wizard);
    let sword = item(&mut s, wizard, SWORD, 100);
    let plate = item(&mut s, wizard, PLATE, 100);

    // Equip `sword` onto `h1` before battle starts.
    s.apply(&Command::ItemEquip {
        item: sword.0,
        hero: h1.0,
    })
    .unwrap();

    // Put `h1` into an active battle.
    transact(&mut s, |tx| {
        tx.create_battle(mysteries_core::state::Battle {
            kind: mysteries_core::state::BattleKind::Field,
            site: mysteries_map::TileRef {
                plane: 0,
                x: 3,
                y: 3,
            },
            sides: [
                mysteries_core::state::BattleSide {
                    wizard: Some(wizard),
                    units: vec![h1],
                    cast_turn: 0,
                },
                mysteries_core::state::BattleSide {
                    wizard: None,
                    units: vec![],
                    cast_turn: 0,
                },
            ],
            active: 0,
            turn: 1,
            field: mysteries_combat::Field::uniform(21, 22, 0),
            combatants: Default::default(),
        });
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert!(mysteries_core::battle::engaged(&s, h1));
    assert!(!mysteries_core::battle::engaged(&s, h2));

    // ItemEquip onto engaged hero rejects with Engaged.
    assert_eq!(
        s.apply(&Command::ItemEquip {
            item: plate.0,
            hero: h1.0,
        }),
        Err(Reject::Engaged(h1.0))
    );

    // ItemUnequip from engaged hero rejects with Engaged.
    assert_eq!(
        s.apply(&Command::ItemUnequip { item: sword.0 }),
        Err(Reject::Engaged(h1.0))
    );

    // ItemSwap involving engaged hero (as either `item` or `other`) rejects with Engaged.
    assert_eq!(
        s.apply(&Command::ItemSwap {
            item: sword.0,
            other: plate.0,
        }),
        Err(Reject::Engaged(h1.0))
    );
    assert_eq!(
        s.apply(&Command::ItemSwap {
            item: plate.0,
            other: sword.0,
        }),
        Err(Reject::Engaged(h1.0))
    );

    // ItemBreak of an item held by an engaged hero rejects with Engaged.
    assert_eq!(
        s.apply(&Command::ItemBreak { item: sword.0 }),
        Err(Reject::Engaged(h1.0))
    );

    // Unheld vault item can still be broken or equipped onto unengaged hero `h2`.
    s.apply(&Command::ItemEquip {
        item: plate.0,
        hero: h2.0,
    })
    .unwrap();
}
