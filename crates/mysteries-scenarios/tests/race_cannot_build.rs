//! T-185: a city never offers or accepts what its race cannot build (CTY-04). For each of the 14
//! races of `data/core-content`, every building the race may not build is absent from the
//! build roster and refused by `CitySetBuild`, and so is every unit that needs one of them.
//! A unit or building that needs a banned building is banned too, even when that
//! building is already built (the race changed after it was built).

use std::collections::BTreeSet;

use mysteries_core::cities::build_list;
use mysteries_core::ruleset::{CityKeys, Ruleset};
use mysteries_core::state::{City, Components, SeatController, OWNER};
use mysteries_core::tx::transact;
use mysteries_core::{Command, GameState, Reject};
use mysteries_modhost::{Content, Record};
use mysteries_rules_core::world_mapgen::{PLANE_KEY, RACE_KEY};
use mysteries_scenarios::core_wizards::core_frozen;
use mysteries_scenarios::content_builds;
use mysteries_std::ids::SeatId;
use mysteries_std::value::Value;

const POPULATION: &str = "test:component/population";
const BUILDINGS: &str = "test:component/buildings";

const DWARVES: &str = "core:race/dwarves";
const WARSHIP: &str = "core:unit/warship";
const SHIPYARD: &str = "core:building/shipyard";
const MARITIME_GUILD: &str = "core:building/maritime-guild";

/// The city stands at (3, 4) on plane 0 of a 60 × 40 map.
const CITY_AT: (u16, u16) = (3, 4);

/// The Core build catalogue with the city keys of this test. `content_ruleset` needs the test
/// content's rule constants, which the Core content does not carry.
fn core_ruleset(content: &Content) -> Ruleset {
    Ruleset {
        builds: content_builds(content),
        city_keys: CityKeys {
            population: POPULATION.into(),
            buildings: BUILDINGS.into(),
            build: mysteries_core::state::BUILD.into(),
            race: RACE_KEY.into(),
            plane: PLANE_KEY.into(),
            ..CityKeys::default()
        },
        ..Ruleset::default()
    }
}

/// The 14 playable races of the Core content (the standard race and the summoned holder race are never offered).
fn playable_races() -> BTreeSet<String> {
    let frozen = core_frozen();
    let races: BTreeSet<String> = frozen
        .content()
        .entries()
        .iter()
        .filter_map(|entry| match &entry.record {
            Record::Race(r) if !r.standard && r.availability.as_deref() != Some("false") => {
                Some(r.id.clone())
            }
            _ => None,
        })
        .collect();
    assert_eq!(races.len(), 14, "playable races");
    races
}

/// A game with one city of `race`, owned by wizard 1 (seat 0), holding `built`.
fn city_game(ruleset: Ruleset, race: &str, built: &[String]) -> (GameState, u32) {
    let keys = ruleset.city_keys.clone();
    let mut s = GameState::new(7, 60, 40);
    *s.ruleset_mut() = ruleset;
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    let (city, _) = transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(keys.population.clone(), Value::Int(4));
        c.insert(
            keys.buildings.clone(),
            Value::List(built.iter().map(|b| Value::Text(b.clone())).collect()),
        );
        c.insert(OWNER.into(), Value::Int(1));
        c.insert(keys.race.clone(), Value::Text(race.into()));
        Ok::<u32, Reject>(tx.create_city(City {
            x: CITY_AT.0,
            y: CITY_AT.1,
            c,
        }))
    })
    .unwrap();
    (s, city)
}

/// The buildings a city of `race` must never have: the direct bans of its race.
fn banned_buildings(ruleset: &Ruleset, race: &str) -> Vec<String> {
    ruleset
        .builds
        .iter()
        .filter(|(_, b)| !b.unit && b.deny_races.contains(race))
        .map(|(id, _)| id.clone())
        .collect()
}

/// The units that need a building in `banned`, directly or through a building that needs one.
fn units_needing(ruleset: &Ruleset, banned: &[String]) -> Vec<String> {
    ruleset
        .builds
        .iter()
        .filter(|(_, b)| b.unit && b.requires.iter().any(|r| banned.contains(r)))
        .map(|(id, _)| id.clone())
        .collect()
}

#[test]
fn a_race_never_builds_or_is_offered_what_its_cannot_build_list_bans() {
    let frozen = core_frozen();
    let ruleset = core_ruleset(frozen.content());
    let races = playable_races();
    let mut checked = 0;
    for race in &races {
        let banned = banned_buildings(&ruleset, race);
        let banned_units = units_needing(&ruleset, &banned);
        checked += banned.len();

        // Pass A: every building the race may build is already built, so the race gate is what
        // refuses the banned ones.
        let allowed: Vec<String> = ruleset
            .builds
            .iter()
            .filter(|(_, b)| !b.unit && !b.deny_races.contains(race))
            .map(|(id, _)| id.clone())
            .collect();
        let (mut s, city) = city_game(ruleset.clone(), race, &allowed);
        let roster = build_list(&s, city);
        for item in &banned {
            assert!(!roster.contains(item), "{race} offers banned {item}");
            assert!(
                s.apply(&Command::CitySetBuild {
                    city,
                    item: item.clone(),
                })
                .is_err(),
                "{race} accepts banned {item}"
            );
        }
        for unit in &banned_units {
            assert!(
                !roster.contains(unit),
                "{race} offers {unit}, which needs a ban"
            );
        }

        // Pass B: every building is built, banned ones included, so only the derived ban
        // (a unit or building that needs a banned building) can refuse the unit.
        let every: Vec<String> = ruleset
            .builds
            .iter()
            .filter(|(_, b)| !b.unit)
            .map(|(id, _)| id.clone())
            .collect();
        let (s, city) = city_game(ruleset.clone(), race, &every);
        let roster = build_list(&s, city);
        for unit in &banned_units {
            assert!(
                !roster.contains(unit),
                "{race} offers {unit} with its prerequisite built"
            );
        }
    }
    assert!(checked > 0, "some race bans were checked");
}

#[test]
fn a_dwarf_city_cannot_build_a_warship() {
    let frozen = core_frozen();
    let ruleset = core_ruleset(frozen.content());
    let banned = banned_buildings(&ruleset, DWARVES);
    assert!(
        banned.contains(&SHIPYARD.to_string()),
        "dwarves may not build a Shipyard"
    );
    assert!(
        banned.contains(&MARITIME_GUILD.to_string()),
        "dwarves may not build a Maritime Guild"
    );

    // The prerequisites are missing, as they are in a real dwarf city.
    let (mut s, city) = city_game(ruleset.clone(), DWARVES, &[]);
    assert!(!build_list(&s, city).contains(&WARSHIP.to_string()));
    assert!(s
        .apply(&Command::CitySetBuild {
            city,
            item: WARSHIP.into(),
        })
        .is_err());

    // Even with the Maritime Guild and the Barracks present, the derived ban refuses it.
    let every: Vec<String> = ruleset
        .builds
        .iter()
        .filter(|(_, b)| !b.unit)
        .map(|(id, _)| id.clone())
        .collect();
    let (s, city) = city_game(ruleset, DWARVES, &every);
    assert!(!build_list(&s, city).contains(&WARSHIP.to_string()));
}
