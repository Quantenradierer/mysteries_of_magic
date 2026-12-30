//! T-801 acceptance: the shared ruleset builder reads the Core content into a full `Ruleset`
//! (build catalogue, move costs, combat rules, conquest, forge, items, spells, unit profiles).

use std::path::PathBuf;

use mysteries_core::forge::{ItemDesign, CHARGES_MAX};
use mysteries_core::state::{GameState, Wizard};
use mysteries_core::tx::transact;
use mysteries_core::units::WALKING;
use mysteries_core::{Command, Reject, SeatController};
use mysteries_modhost::{build_content, load_mods, Content, ModSource};
use mysteries_persist::setup::{content_rule_constants, ruleset_from_content, terrain_code_of};
use mysteries_std::ids::SeatId;
use semver::Version;

use crate::common::read_mod_dir;

fn core() -> Content {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content");
    let source = ModSource {
        label: "data/core-content".into(),
        files: read_mod_dir(&dir),
    };
    let loaded = load_mods(vec![source], &Version::new(1, 0, 0)).expect("loads");
    build_content(&loaded).expect("builds")
}

#[test]
fn core_content_builds_a_full_ruleset() {
    let content = core();
    let r = ruleset_from_content(&content).expect("the standard builds");

    // Build catalogue: buildings and units.
    assert!(r.builds.len() > 100, "{} builds", r.builds.len());
    assert!(r.builds.values().any(|b| b.unit));
    assert!(r.builds.values().any(|b| !b.unit));

    // Terrain move costs: grassland costs 1 MP (2 half points) walking.
    let grass = terrain_code_of(&content, "core:terrain/grassland").expect("grassland code");
    assert_eq!(r.move_costs.cost(WALKING, grass), 2);
    assert!(r.move_costs.has_profile(WALKING));

    // rules-combat.json: strategic constants, battle fame, and the city block keys.
    let strategic = r.strategic.as_ref().expect("strategic combat rules");
    assert_eq!(strategic.hit_scale, 3);
    assert_eq!(strategic.defence_pct, vec![50, 60, 70, 80]);
    assert_eq!(strategic.ranged_rounds, 3);
    // The per-ability strength terms (T-824): every `strategicMelee.<ability>` and
    // `strategicRanged.<ability>` key of rules-combat.json lands in the ruleset's maps.
    assert_eq!(
        strategic.melee_terms["core:ability/death-touch"], 3,
        "strategicMelee.death-touch"
    );
    // The three gazes of the Rift Fiend add standard's 1200.
    assert_eq!(strategic.gaze_terms.values().sum::<i64>(), 1200);
    assert_eq!(strategic.thrown_pct, 150, "strategicThrownPct");
    assert_eq!(
        strategic.ranged_terms["core:ability/creature-summoning"], 2,
        "strategicRanged.creature-summoning"
    );
    assert_eq!(
        strategic.ranged_terms.get("core:ability/doom-gaze"),
        None,
        "no ranged term for a melee-only ability"
    );
    let fame = r.battle_fame.as_ref().expect("battle fame");
    assert!(fame.kills > 0);
    let values = content_rule_constants(&content);
    assert_eq!(values["battleCityX"], 8);
    assert_eq!(values["battleCityY"], 5);
    assert_eq!(values["battleCitySize"], 6);
    assert!(r.flee.is_some());
    assert!(r.battle_width > 0 && r.battle_height > 0);

    // Conquest, loot, diplomacy, nodes.
    let conquest = r.conquest.as_ref().expect("conquest rules");
    assert_eq!(conquest.size_floors.len(), 5);
    assert_eq!(conquest.occupy_fame.len(), 5);
    assert!(conquest
        .return_spells
        .contains("core:spell/rite-of-recall"));
    assert_eq!(r.loot.as_ref().expect("loot").fame, 5);
    assert!(r.diplomacy.is_some());
    assert_eq!(r.nodes.guardian_sides, 4);
    assert!(r.nodes.melders.contains("core:unit/magic-spirit"));

    // Forge and items.
    let forge = r.forge.as_ref().expect("forge rules");
    assert!(forge.grants.contains("core:spell/enchant-item"));
    assert!(!forge.types.is_empty() && !forge.powers.is_empty());
    assert_eq!(forge.limits["core:spell/enchant-item"], 200);
    assert!(!forge.reductions.is_empty(), "Artificer and Runemaster");
    // ITM-06 (T-862): the forge lists the item-eligible spells with their per-charge cost, which is
    // the spell's combat cost times 20 (spec 04, standard). Fire Bolt costs 5 in battle.
    assert!(!forge.spells.is_empty(), "item spells listed");
    assert_eq!(forge.spells["core:spell/fire-bolt"], 100);
    let items = r.items.as_ref().expect("item rules");
    assert_eq!(items.vault_cap, 4);
    assert!(!items.slot_of.is_empty() && !items.hero_slots.is_empty());

    // Combat spells and unit profiles.
    assert!(!r.combat_spell_costs.is_empty());
    assert!(!r.overland_spell_costs.is_empty());
    assert!(!r
        .overland_spell_costs
        .contains_key("core:spell/phantom-warriors"));
    assert!(!r
        .overland_spell_costs
        .contains_key("core:spell/earth-elemental"));
    assert!(r
        .overland_spell_costs
        .contains_key("core:spell/magic-spirit"));
    assert!(!r.combat_effects.is_empty());
    assert!(r.unit_profiles.len() > 50);
    assert!(!r.unit_abilities.is_empty());
    assert_eq!(r.counter_magic_record, "core:spell/counter-magic");
}

#[test]
fn the_same_content_builds_the_same_ruleset() {
    let content = core();
    assert_eq!(
        ruleset_from_content(&content).unwrap(),
        ruleset_from_content(&content).unwrap()
    );
}

/// ITM-06 (T-862): a Core wizard who knows a spell can design an item with that spell and
/// charges, and the cost is the spell's per-charge cost times the charges. The Core forge lists
/// the item-eligible spells (their combat cost times 20), so a charged design is accepted; an
/// unknown or ineligible spell is refused.
#[test]
fn a_core_wizard_forges_a_charged_item_at_the_spell_cost_times_charges() {
    let content = core();
    let r = ruleset_from_content(&content).expect("the standard builds");
    let forge = r.forge.clone().expect("forge rules");

    // Fire Bolt is a combat spell (cost 5), so one charge costs 100.
    let fire_bolt = "core:spell/fire-bolt";
    assert_eq!(forge.spells[fire_bolt], 100);

    // A fresh game with the Core forge rules and a wizard that knows Enchant Item and Fire Bolt.
    let mut s = GameState::new(7, 60, 40);
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    let wizard = *s.wizards.iter().next().expect("the seat's wizard").0;
    s.ruleset_mut().forge = Some(forge);
    transact(&mut s, |tx| {
        let _ = tx.update::<Wizard, _>(&wizard, |w| {
            w.known.insert("core:spell/enchant-item".to_string());
            w.known.insert(fire_bolt.to_string());
            w.mana = 10_000;
        });
        Ok(())
    })
    .unwrap();

    // A wand with two Fire Bolt charges: base 200 + 2 x 100 = 400.
    let design = ItemDesign {
        record: "core:itemType/wand".into(),
        spell: Some(fire_bolt.into()),
        charges: 2,
        ..Default::default()
    };
    let price =
        mysteries_core::forge::price(&s, SeatId(0), &design).expect("the charged design is priced");
    assert_eq!(price.spell, 200, "two charges at the spell cost per charge");
    assert_eq!(price.value, 400, "base 200 plus two charges of 100");

    // The design is accepted end to end and the item keeps its spell and charges.
    s.apply(&Command::ItemCreate { design }).unwrap();
    // ITM-03: the item arrives when the cast completes.
    mysteries_core::tx::transact(&mut s, |tx| {
        mysteries_core::state::WizardWriter::new(tx, wizard).set_casting(None);
        mysteries_core::forge::complete(tx, wizard)
    })
    .unwrap();
    let (_, item) = s.items.iter().next().expect("the item is created");
    assert_eq!(item.spell.as_deref(), Some(fire_bolt));
    assert_eq!(item.charges, 2);
    assert_eq!(item.value, 400);

    // An unknown spell is refused.
    let unknown = ItemDesign {
        record: "core:itemType/wand".into(),
        spell: Some("core:spell/no-such-spell".into()),
        charges: 1,
        ..Default::default()
    };
    assert_eq!(
        mysteries_core::forge::price(&s, SeatId(0), &unknown).unwrap_err(),
        Reject::UnknownItemSpell("core:spell/no-such-spell".into())
    );

    // A spell the wizard does not know is refused even though it is item-eligible.
    let unlearned = ItemDesign {
        record: "core:itemType/wand".into(),
        spell: Some("core:spell/confusion".into()),
        charges: 1,
        ..Default::default()
    };
    assert_eq!(
        mysteries_core::forge::price(&s, SeatId(0), &unlearned).unwrap_err(),
        Reject::UnknownItemSpell("core:spell/confusion".into())
    );

    // A charge count over the limit is refused.
    let too_many = ItemDesign {
        record: "core:itemType/wand".into(),
        spell: Some(fire_bolt.into()),
        charges: CHARGES_MAX + 1,
        ..Default::default()
    };
    assert!(matches!(
        mysteries_core::forge::price(&s, SeatId(0), &too_many).unwrap_err(),
        Reject::BadCharges(_)
    ));

    // The casting cost is paid by the cast, so designing charged nothing.
    assert_eq!(s.wizards.get(&wizard).expect("the wizard").mana, 10_000);
}

#[test]
fn core_forge_offers_priced_numeric_bonuses_that_reach_the_item() {
    use mysteries_core::forge;

    let ruleset = ruleset_from_content(&core()).expect("the standard builds");
    let rules = ruleset.forge.clone().expect("forge rules");
    let mut s = GameState::new(7, 60, 40);
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    let wizard = *s.wizards.iter().next().expect("the seat's wizard").0;
    s.ruleset_mut().forge = Some(rules.clone());
    transact(&mut s, |tx| {
        let _ = tx.update::<Wizard, _>(&wizard, |w| {
            w.known.insert("core:spell/enchant-item".to_string());
            w.mana = 10_000;
        });
        Ok(())
    })
    .unwrap();
    let design = |record: &str, powers: &[&str]| ItemDesign {
        record: record.into(),
        powers: powers.iter().map(|p| (*p).into()).collect(),
        ..ItemDesign::default()
    };

    let attack = "core:itemPower/attack-1";
    let sword = "core:itemType/sword";
    let jewelry = rules
        .types
        .keys()
        .find(|k| rules.numeric_cost_pct.get(*k) == Some(&200))
        .expect("jewelry");
    let price = |d: &ItemDesign| forge::price(&s, SeatId(0), d).expect("priced");
    let plain_sword = price(&design(sword, &[])).value;
    let with_attack = price(&design(sword, &[attack])).value;
    let plain_jewel = price(&design(jewelry, &[])).value;
    let jewel_attack = price(&design(jewelry, &[attack])).value;
    let cost = rules.powers[attack].cost;
    assert_eq!(with_attack - plain_sword, cost);
    assert_eq!(jewel_attack - plain_jewel, 2 * cost);

    // Two tiers of one stat are refused.
    let two = design(sword, &[attack, "core:itemPower/attack-2"]);
    assert!(matches!(
        forge::price(&s, SeatId(0), &two),
        Err(Reject::PowerNotAllowed(_))
    ));

    // "attack" lands on the stat the item type serves.
    let melee = forge::numeric_bonuses(&s, sword, &[attack.to_string()]);
    assert_eq!(melee.get("unitMelee"), Some(&1));
    let bow = forge::numeric_bonuses(&s, "core:itemType/bow", &[attack.to_string()]);
    assert_eq!(bow.get("unitRanged"), Some(&1));
    let ring = forge::numeric_bonuses(&s, jewelry, &[attack.to_string()]);
    assert_eq!(ring.len(), 2);

    // The forged item carries them.
    s.apply(&Command::ItemCreate {
        design: design(sword, &[attack]),
    })
    .unwrap();
    transact(&mut s, |tx| {
        mysteries_core::state::WizardWriter::new(tx, wizard).set_casting(None);
        forge::complete(tx, wizard)
    })
    .unwrap();
    let (_, item) = s.items.iter().next().expect("the item is created");
    assert_eq!(item.bonuses.get("unitMelee"), Some(&1));
}
