//! A designed item is cast over overland turns and arrives when the cast completes (ITM-03).

use std::collections::{BTreeMap, BTreeSet};

use mysteries_core::forge::{ForgeRules, ForgeType, ItemDesign};
use mysteries_core::state::{GameState, WizardWriter};
use mysteries_core::tx::transact;
use mysteries_core::{Command, EventKind, Reject, SeatController};
use mysteries_rules_core::overland::{self, spell_casting_phase, CastCosts};
use mysteries_rules_core::spells::{SpellCatalogue, SpellContent};
use mysteries_std::ids::{SeatId, WizardId};

const ENCHANT: &str = "test:spell/enchant-item";
const SWORD: &str = "test:itemType/sword";
const SKILL: i64 = 20;
const COST: i64 = 50;
const MANA: i64 = 100;

fn catalogue() -> SpellCatalogue {
    SpellCatalogue::new(SpellContent {
        spells: vec![],
        rows: vec![],
    })
    .unwrap()
}

#[test]
fn a_designed_item_arrives_when_its_cast_completes() {
    let mut s = GameState::new(7, 60, 40);
    mysteries_rules_core::install(&mut s);
    overland::install(&mut s, catalogue(), CastCosts::plain());
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    s.ruleset_mut().forge = Some(ForgeRules {
        grants: BTreeSet::from([ENCHANT.to_string()]),
        types: BTreeMap::from([(
            SWORD.to_string(),
            ForgeType {
                base_cost: COST,
                bonus_cost: 0,
            },
        )]),
        ..ForgeRules::default()
    });
    let wizard: WizardId = *s.wizards.iter().next().expect("the seat's wizard").0;
    transact(&mut s, |tx| {
        let mut w = WizardWriter::new(tx, wizard);
        w.set_skill_points(mysteries_core::magic::points_for_skill(SKILL));
        w.set_mana(MANA);
        w.set_known([ENCHANT.to_string()].into_iter().collect());
        Ok::<(), Reject>(())
    })
    .unwrap();

    s.apply(&Command::ItemCreate {
        design: ItemDesign {
            record: SWORD.into(),
            ..Default::default()
        },
    })
    .unwrap();
    let held = |s: &GameState| mysteries_core::forge::pending(s, wizard).is_some();

    // Two turns pay 20 each and nothing arrives yet; the third pays the last 10.
    for turn in 1..=3 {
        let (events, _) = transact(&mut s, |tx| {
            spell_casting_phase(tx, &catalogue(), &CastCosts::plain())
        })
        .unwrap();
        let created = events
            .iter()
            .any(|(e, _)| matches!(e, EventKind::ItemCreated { .. }));
        assert_eq!(created, turn == 3, "turn {turn}");
        assert_eq!(held(&s), turn < 3, "turn {turn}");
    }
    let w = s.wizards.get(&wizard).unwrap();
    assert_eq!((w.mana, w.casting.clone()), (MANA - COST, None));
    assert_eq!(s.items.iter().count(), 1);
}
