//! T-069: the build list is what a city may build now (CTY-12, CTY-16, CTY-17; design). Races,
//! terrain and replacement are data on the build catalogue; the city's race and tile come from
//! its components. The mechanic forms of AT-CTY-11 and AT-CTY-13 run here on neutral test data.

use std::collections::{BTreeMap, BTreeSet};

use crate::common::set_build;
use mysteries_core::cities::build_list;
use mysteries_core::ruleset::{Build, CityKeys, Ruleset};
use mysteries_core::state::{City, Components, SeatController, OWNER};
use mysteries_core::tx::transact;
use mysteries_core::{Command, GameState, Reject};
use mysteries_map::{LayerKey, TileRef};
use mysteries_std::ids::{CityId, SeatId};
use mysteries_std::value::Value;

const POP: &str = "test:component/population";
const BUILDINGS: &str = "test:component/buildings";
const BUILD: &str = "test:component/build";
const RACE: &str = "test:component/race";
const PLANE: &str = "test:component/plane";

const PLAIN_RACE: &str = "test:race/plainsfolk";
const HILL_RACE: &str = "test:race/hillfolk";

const OCEAN: u8 = 2;
const MOUNTAIN: u8 = 3;

const HARBOUR: &str = "test:building/harbour";
const FORGE: &str = "test:building/forge";
const STABLES: &str = "test:building/stables";
const TEMPLE: &str = "test:building/temple";
const CATHEDRAL: &str = "test:building/cathedral";
const MINE: &str = "test:building/mine";
const SPEARMAN: &str = "test:unit/spearman";

/// The city stands at (3, 4) on plane 0.
const CITY_AT: (u16, u16) = (3, 4);

fn build(cost: i64) -> Build {
    Build {
        cost,
        ..Build::default()
    }
}

fn ruleset() -> Ruleset {
    let builds = BTreeMap::from([
        (
            HARBOUR.to_string(),
            Build {
                needs_adjacent: BTreeSet::from([OCEAN]),
                ..build(6)
            },
        ),
        (
            FORGE.to_string(),
            Build {
                deny_races: BTreeSet::from([HILL_RACE.to_string()]),
                ..build(8)
            },
        ),
        (
            STABLES.to_string(),
            Build {
                races: BTreeSet::from([PLAIN_RACE.to_string()]),
                ..build(5)
            },
        ),
        (TEMPLE.to_string(), build(7)),
        (
            CATHEDRAL.to_string(),
            Build {
                replaces: BTreeSet::from([TEMPLE.to_string()]),
                ..build(12)
            },
        ),
        (
            MINE.to_string(),
            Build {
                needs_tile: BTreeSet::from([MOUNTAIN]),
                ..build(9)
            },
        ),
        (
            SPEARMAN.to_string(),
            Build {
                unit: true,
                races: BTreeSet::from([PLAIN_RACE.to_string()]),
                ..build(20)
            },
        ),
    ]);
    Ruleset {
        builds,
        city_keys: CityKeys {
            population: POP.into(),
            buildings: BUILDINGS.into(),
            build: BUILD.into(),
            race: RACE.into(),
            plane: PLANE.into(),
            ..CityKeys::default()
        },
        ..Ruleset::default()
    }
}

/// A game with one city of the given race (none for `None`), owned by wizard 1, on land.
fn game(race: Option<&str>) -> (GameState, u32) {
    let mut s = GameState::new(7, 60, 40);
    *s.ruleset_mut() = ruleset();
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    let (city, _) = transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(POP.into(), Value::Int(4));
        c.insert(BUILDINGS.into(), Value::List(vec![]));
        c.insert(OWNER.into(), Value::Int(1));
        if let Some(race) = race {
            c.insert(RACE.into(), Value::Text(race.into()));
        }
        Ok::<u32, Reject>(tx.create_city(City {
            x: CITY_AT.0,
            y: CITY_AT.1,
            c,
        }))
    })
    .unwrap();
    (s, city)
}

/// Sets the terrain code of one tile of plane 0.
fn set_terrain(s: &mut GameState, x: u16, y: u16, code: u8) {
    transact(s, |tx| {
        tx.set_tile(
            TileRef { plane: 0, x, y },
            LayerKey::Terrain,
            u32::from(code),
        )
    })
    .unwrap();
}

/// Puts buildings into the city's list, as the phases do (test setup only).
fn add_buildings(s: &mut GameState, city: u32, ids: &[&str]) {
    let list = ids.iter().map(|id| Value::Text((*id).into())).collect();
    transact(s, |tx| {
        let mut writer = mysteries_core::state::CityWriter::new(tx, CityId(city));
        writer.set_component(BUILDINGS.into(), Value::List(list));
        Ok::<(), Reject>(())
    })
    .unwrap();
}

#[test]
fn an_inland_city_cannot_build_a_harbour_and_the_command_is_refused() {
    // AT-CTY-11 (mechanic form): the city and its eight neighbours are plain land.
    let (mut s, city) = game(Some(PLAIN_RACE));
    assert!(!build_list(&s, city).contains(&HARBOUR.to_string()));
    let before = s.hash();
    let refused = s.apply(&set_build(city, HARBOUR)).err();
    assert_eq!(refused, Some(Reject::NotBuildable(HARBOUR.into())));
    assert_eq!(s.hash(), before, "a refusal changes nothing");
}

#[test]
fn a_coastal_city_can_build_a_harbour() {
    let (mut s, city) = game(Some(PLAIN_RACE));
    set_terrain(&mut s, CITY_AT.0 + 1, CITY_AT.1, OCEAN);
    assert!(build_list(&s, city).contains(&HARBOUR.to_string()));
    assert!(s.apply(&set_build(city, HARBOUR)).is_ok());
}

#[test]
fn a_tile_requirement_looks_at_the_city_own_tile() {
    let (mut s, city) = game(Some(PLAIN_RACE));
    assert!(!build_list(&s, city).contains(&MINE.to_string()));
    set_terrain(&mut s, CITY_AT.0, CITY_AT.1, MOUNTAIN);
    assert!(build_list(&s, city).contains(&MINE.to_string()));
}

#[test]
fn a_race_on_the_deny_list_does_not_see_the_building() {
    // AT-CTY-13 (mechanic form): the hill race is denied the forge, the plains race is not.
    let (s_hill, hill) = game(Some(HILL_RACE));
    let (s_plain, plain) = game(Some(PLAIN_RACE));
    assert!(!build_list(&s_hill, hill).contains(&FORGE.to_string()));
    assert!(build_list(&s_plain, plain).contains(&FORGE.to_string()));
}

#[test]
fn an_allow_list_is_the_roster_of_the_race() {
    // CTY-17: the stables and the spearman are in the plains race's list only.
    let (s_hill, hill) = game(Some(HILL_RACE));
    let (s_plain, plain) = game(Some(PLAIN_RACE));
    let hill_list = build_list(&s_hill, hill);
    let plain_list = build_list(&s_plain, plain);
    for item in [STABLES, SPEARMAN] {
        assert!(
            !hill_list.contains(&item.to_string()),
            "{item} for hillfolk"
        );
        assert!(
            plain_list.contains(&item.to_string()),
            "{item} for plainsfolk"
        );
    }
}

#[test]
fn a_city_without_a_race_builds_only_what_names_no_race() {
    let (s, city) = game(None);
    let list = build_list(&s, city);
    assert!(
        list.contains(&FORGE.to_string()),
        "a deny list does not stop a raceless city"
    );
    assert!(!list.contains(&STABLES.to_string()), "an allow list does");
}

#[test]
fn a_replacing_building_takes_the_replaced_one_off_the_list() {
    let (mut s, city) = game(Some(PLAIN_RACE));
    assert!(build_list(&s, city).contains(&TEMPLE.to_string()));
    add_buildings(&mut s, city, &[CATHEDRAL]);
    let list = build_list(&s, city);
    assert!(!list.contains(&TEMPLE.to_string()));
    assert!(!list.contains(&CATHEDRAL.to_string()), "already built");
    assert_eq!(
        s.apply(&set_build(city, TEMPLE)).err(),
        Some(Reject::NotBuildable(TEMPLE.into()))
    );
}

#[test]
fn the_list_is_empty_for_an_unknown_city() {
    let (s, _) = game(Some(PLAIN_RACE));
    assert!(build_list(&s, 999).is_empty());
}

#[test]
fn needs_catchment_checks_catchment_squares_and_skips_cut_corners() {
    const FOREST: u8 = 4;
    const SAWMILL: &str = "test:building/sawmill";
    let (mut s, city) = game(Some(PLAIN_RACE));
    s.ruleset_mut().builds.insert(
        SAWMILL.to_string(),
        Build {
            needs_catchment: BTreeSet::from([FOREST]),
            ..build(10)
        },
    );
    assert!(
        !build_list(&s, city).contains(&SAWMILL.to_string()),
        "no forest in catchment"
    );
    // Cut corner (dx=2, dy=2) is outside the 21-square catchment.
    set_terrain(&mut s, CITY_AT.0 + 2, CITY_AT.1 + 2, FOREST);
    assert!(
        !build_list(&s, city).contains(&SAWMILL.to_string()),
        "cut corner forest does not count"
    );
    // (dx=2, dy=0) is inside the 21-square catchment.
    set_terrain(&mut s, CITY_AT.0 + 2, CITY_AT.1, FOREST);
    assert!(
        build_list(&s, city).contains(&SAWMILL.to_string()),
        "forest in catchment enables Sawmill"
    );
}
