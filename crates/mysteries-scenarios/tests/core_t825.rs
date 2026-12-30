//! T-825: the Core fields that were missing from the schema (sight radii, starting unit level,
//! spell-rank cuts, race plane and traits, wizard_trait effects, terrain gold, Nightshade) and the rule
//! constants that moved out of Rust, read from `data/core-content`.

use std::collections::BTreeMap;

use mysteries_modhost::content::{RacePlane, Record};
use mysteries_rules_core::city::CityConstants;
use mysteries_rules_core::economy::EconomyConstants;
use mysteries_rules_core::magic::PowerConstants;
use mysteries_scenarios::core_wizards::core_frozen;

fn constants() -> BTreeMap<String, i64> {
    let frozen = core_frozen();
    let mut out = BTreeMap::new();
    for entry in frozen.content().entries() {
        if let Record::RuleConstants(r) = &entry.record {
            out.extend(r.values.clone());
        }
    }
    out
}

fn records() -> Vec<Record> {
    core_frozen()
        .content()
        .entries()
        .iter()
        .map(|e| e.record.clone())
        .collect()
}

/// The two constant readers load Core's own key names, with no remapping.
#[test]
fn city_and_economy_constants_load_from_core_content_as_they_are() {
    let values = constants();
    CityConstants::from_values(&values).expect("Core city constants");
    let economy = EconomyConstants::from_values(&values).expect("Core economy constants");
    assert_eq!(economy.default_tax_half_gold, 2);
}

/// The fortress, Grand Magus and Mana Well numbers come from `ruleConstants`, not from Rust.
#[test]
fn power_numbers_are_read_from_the_content() {
    let mut values = constants();
    let core = PowerConstants::from_values(&values);
    assert_eq!(
        (
            core.fortress_per_book,
            core.fortress_lunarius,
            core.grand_magus_skill_pct,
            core.mana_well_pct
        ),
        (1, 5, 150, 125)
    );
    values.insert("fortressLunariusPower".into(), 7);
    values.insert("fortressPowerPerBook".into(), 2);
    let changed = PowerConstants::from_values(&values);
    assert_eq!((changed.fortress_lunarius, changed.fortress_per_book), (7, 2));
}

#[test]
fn buildings_and_spells_carry_vision_and_starting_levels() {
    let mut seen = 0;
    for record in records() {
        match record {
            Record::Building(b) => {
                let want = match b.id.as_str() {
                    "core:building/oracle" => (4, 0),
                    "core:building/city-walls" => (3, 0),
                    "core:building/fighters-guild" => (0, 1),
                    "core:building/war-college" => (0, 2),
                    _ => (0, 0),
                };
                assert_eq!((b.vision_radius, b.start_level), want, "{}", b.id);
                seen += usize::from(want != (0, 0));
            }
            Record::Spell(s) => {
                let want = match s.id.as_str() {
                    "core:spell/natures-eye" => (5, 0),
                    "core:spell/altar-of-battle" => (0, 3),
                    _ => (0, 0),
                };
                assert_eq!((s.vision_radius, s.start_level), want, "{}", s.id);
                seen += usize::from(want != (0, 0));
            }
            _ => {}
        }
    }
    assert_eq!(seen, 6);
}

#[test]
fn spell_ranks_carry_the_research_and_casting_cuts() {
    let mut cuts = BTreeMap::new();
    for record in records() {
        if let Record::SpellRanks(r) = record {
            assert_eq!(r.research_cut_pct, r.cast_cut_pct, "{}", r.id);
            cuts.insert(r.books, r.research_cut_pct);
        }
    }
    let want: Vec<(u32, u32)> = (1..=12)
        .map(|b| (b, if b < 8 { 0 } else { (b - 7) * 10 }))
        .collect();
    assert_eq!(cuts.into_iter().collect::<Vec<_>>(), want);
}

#[test]
fn races_carry_a_plane_that_agrees_with_lunarias_and_their_traits() {
    let (mut count, mut lunarius) = (0, 0);
    for record in records() {
        if let Record::Race(r) = record {
            lunarius += usize::from(r.plane == RacePlane::Lunarius);
            assert_eq!(r.plane == RacePlane::Lunarius, r.lunarias, "{}", r.id);
            if r.id == "core:race/halflings" {
                assert_eq!(r.farmer_food, 3);
                assert_eq!(r.unit_abilities, ["core:ability/lucky"]);
                assert_eq!(r.unit_bonuses.get("resistance"), Some(&2));
            }
            if r.id == "core:race/high-elves" {
                assert_eq!(r.power_fraction, 5);
            }
            count += 1;
        }
    }
    assert!(count >= 14, "the 14 player races and any helper races");
    assert_eq!(lunarius, 5, "five Lunarius races (SET-13)");
}

#[test]
fn wizard_traits_carry_their_effects() {
    let mut with = 0;
    for record in records() {
        if let Record::WizardTrait(r) = record {
            assert!(!r.effects.is_empty(), "{} has effect fields", r.id);
            with += 1;
            if r.id == "core:wizardTrait/grand-magus" {
                assert_eq!(r.effects.get("dispelFactorPct"), Some(&200));
            }
            if r.id == "core:wizardTrait/artificer" {
                assert_eq!(r.start_spells.len(), 2);
            }
        }
    }
    assert_eq!(with, 18);
}

#[test]
fn terrain_and_specials_carry_gold_and_nightshade() {
    for record in records() {
        match record {
            Record::Terrain(t) => {
                let want = match t.id.as_str() {
                    "core:terrain/river" => 20,
                    "core:terrain/shore" => 10,
                    _ => 0,
                };
                assert_eq!(t.gold_pct, want, "{}", t.id);
            }
            Record::Special(s) if s.id == "core:special/nightshade" => {
                assert_eq!(s.dispels_curses_with.len(), 4);
            }
            _ => {}
        }
    }
}

/// Every wizard_trait `effects` key is accounted for: either the ticket documents the existing rule that
/// covers the mechanic, or a rule reads the field. A new key that no rule reads and no ticket
/// documents fails here, so the coverage table in T-825a cannot silently go stale.
#[test]
fn every_wizard_trait_effect_key_is_covered_by_a_documented_rule() {
    let covered: &[&str] = &[
        // Alchemy (ECO-12, UNT-03)
        "goldPerMana",
        "magicWeapons",
        // Grand Magus (MAG-15)
        "skillPointsPct",
        "dispelFactorPct",
        // Artificer (ITM-05)
        "itemCostPct",
        // Ley-Weaver
        "combatDistanceMax",
        "enchantUpkeepPct",
        "summonUpkeepPct",
        // Charismatic
        "hirePricePct",
        "betterDiplomacy",
        // Summoner
        "summonResearchPct",
        "summonUpkeepRoundUp",
        "excludesHeroSummons",
        // Divine / Dark Pact
        "religiousPowerPct",
        "religiousUnrestPct",
        // Renowned
        "startFame",
        "offerChanceMult",
        "offerChanceCapPct",
        // Mana Well (ECO-09)
        "manaPct",
        // Lunarias
        "startsOnLunarius",
        // Nexus Mastery and the realm masteries
        "nodePowerMult",
        "nodeDispelImmune",
        // Runemaster
        "arcaneResearchPct",
        "dispelStrengthPct",
        // Loremaster
        "researchPct",
        // Tactician
        "unitLevels",
        // Chaos / Nature / Sorcery Mastery
        "realmResearchPct",
        "dispelResistPct",
    ];
    let mut seen = 0;
    for record in records() {
        if let Record::WizardTrait(r) = record {
            for key in r.effects.keys() {
                assert!(
                    covered.contains(&key.as_str()),
                    "wizard_trait {} has effect `{}` that no rule reads and the T-825a ticket does not \
                     document; add the mapping to the ticket's coverage table",
                    r.id,
                    key
                );
                seen += 1;
            }
        }
    }
    assert!(seen > 0, "the wizard_traits carry effect fields to check");
}
