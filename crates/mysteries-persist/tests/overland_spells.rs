//! T-811, T-813, T-813a, T-813b acceptance: the Core runtime (T-801) resolves the overland
//! summon, hero summon, volcano, corruption, damage, heal, reveal, recall, terrain and
//! wizard-targeted spells through the effects the Core spell records name.

use std::path::PathBuf;

use mysteries_core::state::{
    City, Components, GameState, RuleProfile, SeatController, Unit, WizardWriter, OWNER,
};
use mysteries_core::tx::transact;
use mysteries_core::{Command, Reject};
use mysteries_map::{flag, FogLayer, LayerKey, MapState, PlaneDef, TileRef};
use mysteries_modhost::{build_content, load_mods, Content, ModSource, Record, UnitClass};
use mysteries_persist::setup::{install_core_runtime, ruleset_from_content, terrain_code_of};
use mysteries_rules_core::combat::{HERO, SUMMONED};
use mysteries_rules_core::setup::{BUILDINGS, FORTRESS, POPULATION, UNIT_TYPE};
use mysteries_std::ids::{CityId, SeatId, UnitId, WizardId};
use mysteries_std::value::Value;
use semver::Version;

use crate::common::read_mod_dir;

const ME: WizardId = WizardId(1);
const RIVAL: WizardId = WizardId(2);

fn core() -> Content {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content");
    let source = ModSource {
        label: "data/core-content".into(),
        files: read_mod_dir(&dir),
    };
    let loaded = load_mods(vec![source], &Version::new(1, 0, 0)).expect("loads");
    build_content(&loaded).expect("builds")
}

fn at(plane: u8, x: u16, y: u16) -> TileRef {
    TileRef { plane, x, y }
}

/// A two-plane, two-wizard Core game with each wizard's fortress city, wizard 1 at (2, 2) and
/// wizard 2 at (10, 10).
fn game(content: &Content) -> GameState {
    game_with(content, false)
}

/// As [`game`]; with `ai_first` wizard 1 is an AI wizard.
fn game_with(content: &Content, ai_first: bool) -> GameState {
    let mut s = GameState::new_debug(7, 20, 20);
    *s.ruleset_mut() = ruleset_from_content(content).expect("ruleset");
    let plane = |id: u8| PlaneDef {
        id,
        key: format!("test:plane/{id}"),
        width: 20,
        height: 20,
        wrap_x: true,
        wrap_y: false,
        temporary: false,
    };
    s.map = MapState::with_seats(vec![plane(0), plane(1)], 2).unwrap();
    install_core_runtime(&mut s, content).expect("installs");
    for seat in [0u32, 1] {
        s.apply(&Command::SetSeat {
            seat: SeatId(seat),
            controller: if ai_first && seat == 0 {
                SeatController::AiProfile {
                    profile: "core:aiProfile/none".into(),
                }
            } else {
                SeatController::LocalHuman
            },
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat: SeatId(seat) })
            .unwrap();
    }
    let grass = terrain_code_of(content, "core:terrain/grassland").unwrap();
    transact(&mut s, |tx| {
        for plane in 0..2u8 {
            for x in 0..20u16 {
                for y in 0..20u16 {
                    tx.set_tile(at(plane, x, y), LayerKey::Terrain, u32::from(grass))?;
                }
            }
        }
        for (wizard, x, y) in [(ME, 2u16, 2u16), (RIVAL, 10, 10)] {
            let mut c = Components::new();
            c.insert(OWNER.into(), Value::Int(i64::from(wizard.0)));
            c.insert(FORTRESS.into(), Value::Bool(true));
            c.insert(POPULATION.into(), Value::Int(9));
            c.insert(
                BUILDINGS.into(),
                Value::List(
                    [
                        "core:building/granary",
                        "core:building/shrine",
                        "core:building/barracks",
                        "core:building/marketplace",
                        "core:building/library",
                        "core:building/smithy",
                    ]
                    .iter()
                    .map(|b| Value::Text((*b).into()))
                    .collect(),
                ),
            );
            tx.create_city(City { x, y, c });
        }
        for w in [ME, RIVAL] {
            let mut writer = WizardWriter::new(tx, w);
            writer.set_mana(5000);
            writer.set_skill_points(mysteries_core::magic::points_for_skill(40));
        }
        Ok::<_, Reject>(())
    })
    .unwrap();
    s
}

fn effect(s: &GameState, spell: &str) -> mysteries_core::phase::SpellEffect {
    s.phase_rules()
        .spell_effect(&format!("core:spell/{spell}"))
        .unwrap_or_else(|| panic!("{spell} has an effect"))
}

fn cast(
    s: &mut GameState,
    wizard: WizardId,
    spell: &str,
    option: Option<&str>,
) -> Result<(), Reject> {
    let f = effect(s, spell);
    transact(s, |tx| f(tx, wizard, option)).map(|_| ())
}

fn put_unit(s: &mut GameState, record: &str, owner: Option<WizardId>, tile: TileRef) -> UnitId {
    let moves = s.ruleset().move_points;
    let (id, _) = transact(s, |tx| {
        let mut c = Components::new();
        c.insert(UNIT_TYPE.into(), Value::Text(record.into()));
        let mut unit = Unit {
            x: tile.x,
            y: tile.y,
            c,
            owner,
            moves_left: moves,
        };
        if tile.plane != 0 {
            unit.c.insert(
                "core:component/plane".into(),
                Value::Int(i64::from(tile.plane)),
            );
        }
        Ok::<_, Reject>(tx.create_unit(unit))
    })
    .unwrap();
    id
}

fn units_of(s: &GameState, owner: WizardId) -> Vec<(UnitId, String)> {
    s.units
        .iter()
        .filter(|(_, u)| u.owner == Some(owner))
        .map(|(id, u)| {
            let Some(Value::Text(t)) = u.c.get(UNIT_TYPE) else {
                panic!("typed unit");
            };
            (*id, t.clone())
        })
        .collect()
}

/// The unit record of the class with the lowest resistance and a combat profile.
fn weakest(s: &GameState, content: &Content, class: UnitClass) -> String {
    content
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Unit(u) if u.class == class => s
                .ruleset()
                .unit_profiles
                .get(&u.id)
                .map(|p| (p.resistance, u.id.clone())),
            _ => None,
        })
        .min()
        .expect("a unit of the class")
        .1
}

fn flags(s: &GameState, tile: TileRef) -> u32 {
    s.map
        .get(LayerKey::Flags, s.map.index(tile).unwrap())
        .unwrap()
}

fn terrain(s: &GameState, tile: TileRef) -> u32 {
    s.map
        .get(LayerKey::Terrain, s.map.index(tile).unwrap())
        .unwrap()
}

// --- T-811 ---

#[test]
fn every_core_summon_spell_is_bound() {
    let content = core();
    let s = game(&content);
    let mut seen = 0;
    for entry in content.entries() {
        let Record::Spell(spell) = &entry.record else {
            continue;
        };
        for e in &spell.effects {
            if e.starts_with("summon:") {
                seen += 1;
                assert!(
                    s.phase_rules().spell_effect(&spell.id).is_some(),
                    "{} is bound",
                    spell.id
                );
            }
        }
    }
    assert_eq!(seen, 36, "36 Core summon spells");
}

#[test]
fn a_completed_summon_spawns_the_creature_on_the_circle_with_its_upkeep() {
    let content = core();
    let mut s = game(&content);
    // Cast Hell Hounds through the spell-casting phase, as a real game does.
    transact(&mut s, |tx| {
        let mut w = WizardWriter::new(tx, ME);
        w.set_casting(Some("core:spell/hell-hounds".into()));
        w.set_cast_spent(0);
        Ok::<_, Reject>(())
    })
    .unwrap();
    let phase = s.phase_rules().get("core:spellCasting").unwrap();
    for _ in 0..3 {
        transact(&mut s, |tx| phase(tx)).unwrap();
    }
    assert_eq!(s.wizards.get(&ME).unwrap().casting, None, "the cast ended");
    let units = units_of(&s, ME);
    assert_eq!(units.len(), 1);
    assert_eq!(units[0].1, "core:unit/hell-hounds");
    let unit = s.units.get(&units[0].0).unwrap();
    assert_eq!((unit.x, unit.y), (2, 2), "on the Summoning Circle");
    assert!(unit.c.contains_key(SUMMONED));
    let Record::Unit(rec) = &content.get("core:unit/hell-hounds").unwrap().record else {
        panic!("a unit");
    };
    assert!(rec.upkeep_mana > 0, "a summon pays mana upkeep");
}

#[test]
fn the_circle_spell_moves_the_circle_to_an_own_city() {
    let content = core();
    let mut s = game(&content);
    let (second, _) = transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(OWNER.into(), Value::Int(1));
        Ok::<_, Reject>(tx.create_city(City { x: 6, y: 6, c }))
    })
    .unwrap();
    let option = format!("city:{}", second);
    cast(&mut s, ME, "summoning-circle", Some(&option)).unwrap();
    assert_eq!(
        mysteries_rules_core::summoning::circle_city(&s, ME),
        Some(CityId(second))
    );
    cast(&mut s, ME, "magic-spirit", None).unwrap();
    let spirit = units_of(&s, ME);
    assert_eq!(spirit.len(), 1);
    assert_eq!(
        (
            s.units.get(&spirit[0].0).unwrap().x,
            s.units.get(&spirit[0].0).unwrap().y
        ),
        (6, 6)
    );
}

fn heroes_of(s: &GameState, owner: WizardId) -> Vec<String> {
    s.units
        .iter()
        .filter(|(_, u)| u.owner == Some(owner) && u.c.contains_key(HERO))
        .filter_map(|(_, u)| match u.c.get(UNIT_TYPE) {
            Some(Value::Text(t)) => Some(t.clone()),
            _ => None,
        })
        .collect()
}

#[test]
fn summon_hero_champion_and_incarnation_recruit_free() {
    let content = core();
    let mut s = game(&content);
    let mut hero_entries: Vec<(&str, &str, usize, String)> = content
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Unit(u) if u.class == UnitClass::Hero && !u.no_offer => {
                Some((e.mod_id.as_str(), e.file.as_str(), e.index, u.id.clone()))
            }
            _ => None,
        })
        .collect();
    hero_entries.sort_by(|a, b| (a.0, a.1, a.2, a.3.as_str()).cmp(&(b.0, b.1, b.2, b.3.as_str())));
    let heroes: Vec<String> = hero_entries.into_iter().map(|(_, _, _, id)| id).collect();
    assert_eq!(heroes.len(), 34);
    assert_eq!(heroes[0], "core:unit/dain");
    assert_eq!(heroes[23], "core:unit/vane");
    assert_eq!(heroes[24], "core:unit/enigma");
    assert_eq!(heroes[33], "core:unit/grom");
    let gold = s.wizards.get(&ME).unwrap().gold;
    let mana = s.wizards.get(&ME).unwrap().mana;
    cast(&mut s, ME, "call-champion", None).unwrap();
    let first = heroes_of(&s, ME);
    assert_eq!(first.len(), 1);
    assert!(heroes[..24].contains(&first[0]), "from the first 24 types");
    cast(&mut s, ME, "call-legend", None).unwrap();
    let both = heroes_of(&s, ME);
    assert_eq!(both.len(), 2);
    let champion = both.iter().find(|h| **h != first[0]).unwrap();
    assert!(
        heroes[24..34].contains(champion),
        "from Enigma and the champions"
    );
    cast(&mut s, ME, "incarnation", None).unwrap();
    assert!(heroes_of(&s, ME).contains(&"core:unit/gabriel".to_string()));
    // Gabriel is held, so a second Incarnation changes nothing.
    cast(&mut s, ME, "incarnation", None).unwrap();
    assert_eq!(heroes_of(&s, ME).len(), 3);
    let w = s.wizards.get(&ME).unwrap();
    assert_eq!((w.gold, w.mana), (gold, mana), "no gold or mana at resolve");
}

#[test]
fn summon_champion_uses_record_order_and_enforces_requires_books() {
    let content = core();
    let allowed_champions: std::collections::BTreeSet<&str> = [
        "core:unit/enigma",
        "core:unit/shadowfang",
        "core:unit/seraphina",
        "core:unit/godfrey",
        "core:unit/sir-gawain",
    ]
    .into_iter()
    .collect();
    let champions: std::collections::BTreeSet<&str> = [
        "core:unit/enigma",
        "core:unit/celestia",
        "core:unit/shadowfang",
        "core:unit/seraphina",
        "core:unit/godfrey",
        "core:unit/morte",
        "core:unit/thalindra",
        "core:unit/sir-gawain",
        "core:unit/mordecai",
        "core:unit/grom",
    ]
    .into_iter()
    .collect();

    for seed in 1..=25 {
        let mut s = game(&content);
        s.rng = GameState::new_debug(seed, 20, 20).rng;
        transact(&mut s, |tx| {
            let mut w = WizardWriter::new(tx, ME);
            w.set_realm_books(
                [("core:realm/life".to_string(), 11)]
                    .into_iter()
                    .collect(),
            );
            Ok::<_, Reject>(())
        })
        .unwrap();

        cast(&mut s, ME, "call-legend", None).unwrap();
        let got = heroes_of(&s, ME);
        assert_eq!(got.len(), 1, "seed {seed}");
        assert!(
            allowed_champions.contains(got[0].as_str()),
            "seed {seed}: summon-champion picked {} instead of a Life-eligible champion",
            got[0]
        );

        let mut s_hero = game(&content);
        s_hero.rng = GameState::new_debug(seed, 20, 20).rng;
        cast(&mut s_hero, ME, "call-champion", None).unwrap();
        let got_hero = heroes_of(&s_hero, ME);
        assert_eq!(got_hero.len(), 1, "seed {seed}");
        assert!(
            !champions.contains(got_hero[0].as_str()),
            "seed {seed}: summon-hero picked champion {}",
            got_hero[0]
        );
    }
}

#[test]
fn raise_volcano_and_corruption_change_the_tile_and_its_cost() {
    let content = core();
    let mut s = game(&content);
    let volcano = terrain_code_of(&content, "core:terrain/volcano").unwrap();
    let tile = at(0, 5, 5);
    let table = s.ruleset().move_costs.clone();
    let before = mysteries_core::move_costs::build_layer(&s, &table, "walking")
        .cost_at(s.map.index(tile).unwrap());
    assert!(before > 0 && before < mysteries_map::path::IMPASSABLE);
    cast(&mut s, ME, "raise-volcano", Some("tile:0,5,5")).unwrap();
    assert_eq!(terrain(&s, tile), u32::from(volcano));
    assert_eq!(
        mysteries_rules_core::volcano::volcano_owner(&s, tile, volcano),
        Some(ME)
    );
    // The derived layer sees the new terrain at once.
    let after = mysteries_core::move_costs::layer_for(&s, &table, "walking")
        .cost_at(s.map.index(tile).unwrap());
    assert_eq!(
        after,
        mysteries_map::path::IMPASSABLE,
        "a volcano closes the square"
    );
    // Corruption takes the volcano over and marks the square.
    cast(&mut s, RIVAL, "corruption", Some("tile:0,5,5")).unwrap();
    assert_eq!(
        mysteries_rules_core::volcano::volcano_owner(&s, tile, volcano),
        Some(RIVAL)
    );
    assert_ne!(flags(&s, tile) & u32::from(flag::CORRUPTED), 0);
    cast(&mut s, ME, "corruption", Some("tile:0,7,7")).unwrap();
    assert_ne!(flags(&s, at(0, 7, 7)) & u32::from(flag::CORRUPTED), 0);
    // Water takes neither spell.
    let ocean = terrain_code_of(&content, "core:terrain/ocean").unwrap();
    transact(&mut s, |tx| {
        tx.set_tile(at(0, 9, 3), LayerKey::Terrain, u32::from(ocean))
    })
    .unwrap();
    assert!(cast(&mut s, ME, "raise-volcano", Some("tile:0,9,3")).is_err());
}

#[test]
fn raise_volcano_refuses_city_outpost_node_and_lair_tiles() {
    let content = core();
    let mut s = game(&content);
    let volcano = terrain_code_of(&content, "core:terrain/volcano").unwrap();

    // City tile (ME's capital at (2, 2)) must be refused.
    assert!(cast(&mut s, ME, "raise-volcano", Some("tile:0,2,2")).is_err());
    assert_ne!(terrain(&s, at(0, 2, 2)), u32::from(volcano));

    // Outpost tile (city row with houses and no population) must be refused.
    transact(&mut s, |tx| {
        let mut c = mysteries_core::state::Components::new();
        c.insert(
            mysteries_core::state::OWNER.into(),
            Value::Int(i64::from(ME.0)),
        );
        c.insert(mysteries_rules_core::setup::HOUSES.into(), Value::Int(3));
        tx.create_city(mysteries_core::state::City { x: 6, y: 6, c });
        Ok::<_, Reject>(())
    })
    .unwrap();
    assert!(cast(&mut s, ME, "raise-volcano", Some("tile:0,6,6")).is_err());
    assert_ne!(terrain(&s, at(0, 6, 6)), u32::from(volcano));

    // Node and Lair tiles (rows in `sites`) must be refused.
    transact(&mut s, |tx| {
        let mut node_c = mysteries_core::state::Components::new();
        node_c.insert(
            tx.state().ruleset().nodes.kind_key.clone(),
            Value::Text(tx.state().ruleset().nodes.kind.clone()),
        );
        tx.create_site(mysteries_core::state::Site {
            x: 7,
            y: 7,
            plane: 0,
            portal_to: None,
            c: node_c,
        })?;
        let mut lair_c = mysteries_core::state::Components::new();
        lair_c.insert(
            "core:component/site-kind".into(),
            Value::Text("core:site/lair".into()),
        );
        tx.create_site(mysteries_core::state::Site {
            x: 8,
            y: 8,
            plane: 0,
            portal_to: None,
            c: lair_c,
        })?;
        Ok::<_, Reject>(())
    })
    .unwrap();
    assert!(cast(&mut s, ME, "raise-volcano", Some("tile:0,7,7")).is_err());
    assert_ne!(terrain(&s, at(0, 7, 7)), u32::from(volcano));
    assert!(cast(&mut s, ME, "raise-volcano", Some("tile:0,8,8")).is_err());
    assert_ne!(terrain(&s, at(0, 8, 8)), u32::from(volcano));
}

#[test]
fn stored_layer_is_ignored_and_terrain_change_updates_cost() {
    let content = core();
    let mut s = game(&content);
    mysteries_core::move_costs::store_current_layer(&mut s, "walking").unwrap();
    let table = s.ruleset().move_costs.clone();
    let index = s.map.index(at(0, 5, 5)).unwrap();
    let before = mysteries_core::move_costs::layer_for(&s, &table, "walking").cost_at(index);
    cast(&mut s, ME, "raise-volcano", Some("tile:0,5,5")).unwrap();
    let after = mysteries_core::move_costs::layer_for(&s, &table, "walking").cost_at(index);
    assert_ne!(before, after, "raising a volcano updates the movement cost");
}

// --- T-813 ---

/// The unit record of the class with the most total hits.
fn sturdiest(s: &GameState, content: &Content, class: UnitClass) -> String {
    content
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Unit(u) if u.class == class => s
                .ruleset()
                .unit_profiles
                .get(&u.id)
                .map(|p| (i64::from(p.hits) * i64::from(p.figures), u.id.clone())),
            _ => None,
        })
        .max()
        .expect("a unit of the class")
        .1
}

#[test]
fn fire_and_ice_storm_hit_the_whole_target_stack() {
    let content = core();
    let mut s = game(&content);
    let tough = sturdiest(&s, &content, UnitClass::Normal);
    let stack = at(0, 15, 15);
    let a = put_unit(&mut s, &tough, Some(RIVAL), stack);
    let b = put_unit(&mut s, &tough, Some(RIVAL), stack);
    let far = put_unit(&mut s, &tough, Some(RIVAL), at(0, 3, 15));
    let option = format!("unit:{}", a.0);
    let hurt = |s: &GameState, id: UnitId| match s.units.get(&id) {
        None => true,
        Some(u) => {
            u.c.contains_key(mysteries_core::battle::WOUNDS_KEY)
                || u.c.contains_key(mysteries_core::battle::FIGURES_KEY)
        }
    };
    cast(&mut s, ME, "ice-storm", Some(&option)).unwrap();
    assert!(hurt(&s, a) && hurt(&s, b), "both hit by Ice Storm");
    assert!(!hurt(&s, far), "a unit elsewhere is untouched");
    // Fire Storm and Ice Storm together are enough to kill some units; repeat until the stack falls.
    for _ in 0..40 {
        if !s.units.contains(&a) {
            break;
        }
        cast(&mut s, ME, "fire-storm", Some(&option)).unwrap();
    }
    assert!(
        !s.units.contains(&a) && !s.units.contains(&b),
        "the stack falls"
    );
    assert!(s.units.contains(&far));
}

#[test]
fn black_wind_kills_a_stack_that_fails_to_resist() {
    let content = core();
    let mut s = game(&content);
    let weak = weakest(&s, &content, UnitClass::Normal);
    let stack = at(0, 15, 15);
    let a = put_unit(&mut s, &weak, Some(RIVAL), stack);
    let b = put_unit(&mut s, &weak, Some(RIVAL), stack);
    let far = put_unit(&mut s, &weak, Some(RIVAL), at(0, 3, 15));
    // Each cast rolls a d10 per unit; with a low resistance most roll lose, and repeated casts
    // finish the stack.
    for _ in 0..40 {
        let Some(&lead) = [a, b].iter().find(|u| s.units.contains(u)) else {
            break;
        };
        cast(&mut s, ME, "black-wind", Some(&format!("unit:{}", lead.0))).unwrap();
    }
    assert!(!s.units.contains(&a) && !s.units.contains(&b));
    assert!(s.units.contains(&far), "another stack is untouched");
}

#[test]
fn death_wish_and_great_unsummoning_spare_the_casters_units() {
    let content = core();
    let mut s = game(&content);
    let normal = weakest(&s, &content, UnitClass::Normal);
    let summon = weakest(&s, &content, UnitClass::Summon);
    let mine = put_unit(&mut s, &normal, Some(ME), at(0, 4, 4));
    let theirs = put_unit(&mut s, &normal, Some(RIVAL), at(0, 8, 8));
    let their_summon = put_unit(&mut s, &summon, Some(RIVAL), at(0, 9, 8));
    transact(&mut s, |tx| {
        mysteries_core::state::UnitWriter::new(tx, their_summon)
            .set_component(SUMMONED.into(), Value::Bool(true));
        Ok::<_, Reject>(())
    })
    .unwrap();
    cast(&mut s, ME, "great-unsummoning", None).unwrap();
    assert!(
        !s.units.contains(&their_summon),
        "a rival summon is destroyed"
    );
    assert!(s.units.contains(&theirs), "a normal unit stays");
    for _ in 0..40 {
        if !s.units.contains(&theirs) {
            break;
        }
        cast(&mut s, ME, "death-wish", None).unwrap();
    }
    assert!(!s.units.contains(&theirs), "a rival unit dies");
    assert!(s.units.contains(&mine), "the caster's own unit lives");
}

#[test]
fn earthquake_and_call_the_void_hit_the_city() {
    let content = core();
    let mut s = game(&content);
    let city = *s
        .cities
        .iter()
        .find(|(_, c)| (c.x, c.y) == (10, 10))
        .map(|(id, _)| id)
        .unwrap();
    let option = format!("city:{}", city.0);
    let buildings = |s: &GameState| match s.cities.get(&city).unwrap().c.get(BUILDINGS) {
        Some(Value::List(l)) => l.len(),
        _ => 0,
    };
    assert_eq!(buildings(&s), 6);
    // Each building falls at 15 percent (standard), so a few casts bring one down.
    for _ in 0..20 {
        if buildings(&s) < 6 {
            break;
        }
        cast(&mut s, ME, "earthquake", Some(&option)).unwrap();
    }
    assert!(buildings(&s) < 6, "an earthquake brings buildings down");
    // Each land square near the city is corrupted at 50 percent (standard).
    for _ in 0..12 {
        cast(&mut s, ME, "call-the-void", Some(&option)).unwrap();
        if flags(&s, at(0, 11, 10)) & u32::from(flag::CORRUPTED) != 0 {
            break;
        }
    }
    let Some(Value::Int(pop)) = s.cities.get(&city).unwrap().c.get(POPULATION) else {
        panic!("population");
    };
    assert!(*pop < 9, "population falls");
    assert_ne!(
        flags(&s, at(0, 11, 10)) & u32::from(flag::CORRUPTED),
        0,
        "land corrupted"
    );
    assert_eq!(flags(&s, at(0, 15, 15)) & u32::from(flag::CORRUPTED), 0);
}

#[test]
fn natures_cures_heal_and_resurrection_restores_a_dead_hero() {
    let content = core();
    let mut s = game(&content);
    let weak = weakest(&s, &content, UnitClass::Normal);
    let unit = put_unit(&mut s, &weak, Some(ME), at(0, 4, 4));
    transact(&mut s, |tx| {
        mysteries_core::state::UnitWriter::new(tx, unit)
            .set_component(mysteries_core::battle::WOUNDS_KEY.into(), Value::Int(1));
        Ok::<_, Reject>(())
    })
    .unwrap();
    cast(&mut s, ME, "natures-cures", None).unwrap();
    assert_eq!(
        s.units
            .get(&unit)
            .unwrap()
            .c
            .get(mysteries_core::battle::WOUNDS_KEY),
        Some(&Value::Int(0))
    );
    // A dead hero returns.
    let hero = put_unit(&mut s, "core:unit/dain", Some(ME), at(0, 4, 4));
    transact(&mut s, |tx| {
        mysteries_core::state::UnitWriter::new(tx, hero)
            .set_component(HERO.into(), Value::Bool(true));
        mysteries_rules_core::offers::mark_hero_dead(tx, hero);
        tx.remove::<Unit>(&hero);
        Ok::<_, Reject>(())
    })
    .unwrap();
    assert!(heroes_of(&s, ME).is_empty());
    cast(&mut s, ME, "resurrection", None).unwrap();
    assert_eq!(heroes_of(&s, ME), vec!["core:unit/dain".to_string()]);
    assert!(!s
        .meta()
        .accumulators
        .contains_key(&mysteries_rules_core::offers::hero_dead_key(
            ME,
            "core:unit/dain"
        )));
}

#[test]
fn resurrection_respects_hero_limit_and_max_stack() {
    let content = core();
    let mut s = game(&content);
    let dead_hero = put_unit(&mut s, "core:unit/dain", Some(ME), at(0, 4, 4));
    transact(&mut s, |tx| {
        mysteries_core::state::UnitWriter::new(tx, dead_hero)
            .set_component(HERO.into(), Value::Bool(true));
        mysteries_rules_core::offers::mark_hero_dead(tx, dead_hero);
        tx.remove::<Unit>(&dead_hero);
        Ok::<_, Reject>(())
    })
    .unwrap();
    let dead_key = mysteries_rules_core::offers::hero_dead_key(ME, "core:unit/dain");

    // 1. Full stack (9/9) on the Summoning Circle (2, 2): Resurrection fizzles and keeps the dead hero.
    let mut full_stack = s.clone();
    let weak = weakest(&full_stack, &content, UnitClass::Normal);
    for _ in 0..full_stack.ruleset().max_stack {
        put_unit(&mut full_stack, &weak, Some(ME), at(0, 2, 2));
    }
    cast(&mut full_stack, ME, "resurrection", None).unwrap();
    assert!(heroes_of(&full_stack, ME).is_empty());
    assert!(full_stack.meta().accumulators.contains_key(&dead_key));

    // 2. Full hero roster (6/6): Resurrection fizzles and keeps the dead hero.
    let mut full_heroes = s;
    for i in 0..full_heroes.ruleset().max_heroes {
        let u = put_unit(
            &mut full_heroes,
            "core:unit/dain",
            Some(ME),
            at(0, 10 + u16::from(i), 10),
        );
        transact(&mut full_heroes, |tx| {
            mysteries_core::state::UnitWriter::new(tx, u)
                .set_component(HERO.into(), Value::Bool(true));
            Ok::<_, Reject>(())
        })
        .unwrap();
    }
    cast(&mut full_heroes, ME, "resurrection", None).unwrap();
    assert_eq!(
        heroes_of(&full_heroes, ME).len(),
        usize::from(full_heroes.ruleset().max_heroes)
    );
    assert!(full_heroes.meta().accumulators.contains_key(&dead_key));
}

#[test]
fn earth_lore_explores_the_disc() {
    let content = core();
    let mut s = game(&content);
    let index = |s: &GameState, t: TileRef| s.map.index(t).unwrap();
    let probe = at(0, 12, 12);
    assert_ne!(s.map.fog(FogLayer::Explored, 0, index(&s, probe)), Some(1));
    cast(&mut s, ME, "earth-lore", Some("tile:0,12,12")).unwrap();
    assert_eq!(s.map.fog(FogLayer::Explored, 0, index(&s, probe)), Some(1));
    assert_ne!(
        s.map.fog(FogLayer::Explored, 0, index(&s, at(0, 19, 19))),
        Some(1),
        "outside the radius"
    );
    assert_ne!(
        s.map.fog(FogLayer::Explored, 1, index(&s, probe)),
        Some(1),
        "the other seat sees nothing"
    );
}

#[test]
fn plane_shift_and_recall_refuse_to_exceed_max_stack() {
    let content = core();
    let mut s = game(&content);
    let weak = weakest(&s, &content, UnitClass::Normal);
    let max_stack = usize::from(s.ruleset().max_stack);
    assert_eq!(max_stack, 9);

    // Put 7 friendly units on plane 1 (6, 6) and 3 friendly units on plane 0 (6, 6).
    for _ in 0..7 {
        put_unit(&mut s, &weak, Some(ME), at(1, 6, 6));
    }
    let mut src = Vec::new();
    for _ in 0..3 {
        src.push(put_unit(&mut s, &weak, Some(ME), at(0, 6, 6)));
    }
    // Plane Shift would create 7 + 3 = 10 > 9, so it must be refused.
    assert!(cast(
        &mut s,
        ME,
        "plane-shift",
        Some(&format!("unit:{}", src[0].0))
    )
    .is_err());
    for u in &src {
        assert_eq!(
            mysteries_core::units::tile_of(s.units.get(u).unwrap()),
            at(0, 6, 6)
        );
    }

    // Put 7 friendly units at home (0, 2, 2) and a ship with 2 passengers (3 units total) on ocean.
    let home = at(0, 2, 2);
    for _ in 0..7 {
        put_unit(&mut s, &weak, Some(ME), home);
    }
    let water = at(0, 8, 8);
    let idx = s.map.index(water).unwrap();
    s.map
        .write(mysteries_map::LayerKey::Terrain, idx, 1)
        .unwrap();
    let ship_id = s
        .ruleset()
        .unit_movement
        .iter()
        .find(|(_, m)| m.profile == mysteries_core::transport::SAILING && m.capacity >= 2)
        .map(|(k, _)| k.clone())
        .expect("core content has a ship");
    let ship = put_unit(&mut s, &ship_id, Some(ME), water);
    let p1 = put_unit(&mut s, &weak, Some(ME), water);
    let p2 = put_unit(&mut s, &weak, Some(ME), water);
    transact(&mut s, |tx| {
        mysteries_core::transport::board(tx, ship, &[p1.0, p2.0], 2)
    })
    .unwrap();
    // Recalling the ship brings 1 + 2 = 3 units, which would make 7 + 3 = 10 > 9 at home.
    assert!(cast(
        &mut s,
        ME,
        "word-of-recall",
        Some(&format!("unit:{}", ship.0))
    )
    .is_err());
    assert_eq!(
        mysteries_core::units::tile_of(s.units.get(&ship).unwrap()),
        water
    );

    // Recalling a single passenger (1 unit) fits: 7 + 1 = 8 <= 9.
    cast(
        &mut s,
        ME,
        "word-of-recall",
        Some(&format!("unit:{}", p1.0)),
    )
    .unwrap();
    assert_eq!(
        mysteries_core::units::tile_of(s.units.get(&p1).unwrap()),
        home
    );
}

#[test]
fn plane_shift_recall_and_move_fortress_relocate() {
    let content = core();
    let mut s = game(&content);
    let weak = weakest(&s, &content, UnitClass::Normal);
    let a = put_unit(&mut s, &weak, Some(ME), at(0, 6, 6));
    let b = put_unit(&mut s, &weak, Some(ME), at(0, 6, 6));
    cast(&mut s, ME, "plane-shift", Some(&format!("unit:{}", a.0))).unwrap();
    assert_eq!(
        mysteries_core::units::tile_of(s.units.get(&a).unwrap()),
        at(1, 6, 6)
    );
    assert_eq!(
        mysteries_core::units::tile_of(s.units.get(&b).unwrap()),
        at(1, 6, 6),
        "the stack goes"
    );
    // Planar Seal blocks it.
    transact(&mut s, |tx| {
        tx.create_enchantment(mysteries_core::state::Enchantment {
            target: mysteries_core::state::TargetRef::World,
            caster: RIVAL,
            record: "core:spell/planar-seal".into(),
            upkeep: 5,
            cost: 500,
        });
        Ok::<_, Reject>(())
    })
    .unwrap();
    assert!(cast(&mut s, ME, "plane-shift", Some(&format!("unit:{}", a.0))).is_err());
    assert_eq!(
        mysteries_core::units::tile_of(s.units.get(&a).unwrap()),
        at(1, 6, 6)
    );
    // Word of Recall goes to the fortress.
    cast(&mut s, ME, "word-of-recall", Some(&format!("unit:{}", a.0))).unwrap();
    assert_eq!(
        mysteries_core::units::tile_of(s.units.get(&a).unwrap()),
        at(0, 2, 2)
    );
    // Move Fortress.
    let (second, _) = transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(OWNER.into(), Value::Int(1));
        Ok::<_, Reject>(tx.create_city(City { x: 6, y: 6, c }))
    })
    .unwrap();
    cast(
        &mut s,
        ME,
        "move-fortress",
        Some(&format!("city:{}", second)),
    )
    .unwrap();
    assert_eq!(
        mysteries_rules_core::offers::fortress_tile(&s, ME),
        Some(at(0, 6, 6))
    );
    let rival_city = s
        .cities
        .iter()
        .find(|(_, c)| (c.x, c.y) == (10, 10))
        .map(|(id, _)| id.0)
        .unwrap();
    assert!(
        cast(
            &mut s,
            ME,
            "move-fortress",
            Some(&format!("city:{rival_city}"))
        )
        .is_err(),
        "not an own city"
    );
}

// --- T-813a ---

#[test]
fn transmute_change_terrain_and_enchant_road() {
    let content = core();
    let mut s = game(&content);
    let special = |id: &str| -> u32 {
        let specials: Vec<&str> = content
            .entries()
            .iter()
            .filter_map(|e| match &e.record {
                Record::Special(sp) => Some(sp.id.as_str()),
                _ => None,
            })
            .collect();
        specials.iter().position(|s| *s == id).unwrap() as u32 + 1
    };
    let coal = special("core:special/coal");
    let gems = special("core:special/gems");
    let tile = at(0, 5, 5);
    transact(&mut s, |tx| tx.set_tile(tile, LayerKey::Special, coal)).unwrap();
    cast(&mut s, ME, "transmute", Some("tile:0,5,5")).unwrap();
    assert_eq!(
        s.map.get(LayerKey::Special, s.map.index(tile).unwrap()),
        Some(gems)
    );
    cast(&mut s, ME, "transmute", Some("tile:0,5,5")).unwrap();
    assert_eq!(
        s.map.get(LayerKey::Special, s.map.index(tile).unwrap()),
        Some(coal)
    );
    assert!(
        cast(&mut s, ME, "transmute", Some("tile:0,6,6")).is_err(),
        "a square with no mineral is refused"
    );
    // Change Terrain: desert becomes grassland and the walking cost follows.
    let desert = terrain_code_of(&content, "core:terrain/desert").unwrap();
    let grass = terrain_code_of(&content, "core:terrain/grassland").unwrap();
    let swamp = terrain_code_of(&content, "core:terrain/swamp").unwrap();
    transact(&mut s, |tx| {
        tx.set_tile(at(0, 8, 8), LayerKey::Terrain, u32::from(swamp))
    })
    .unwrap();
    let table = s.ruleset().move_costs.clone();
    let index = s.map.index(at(0, 8, 8)).unwrap();
    let swamp_cost = mysteries_core::move_costs::layer_for(&s, &table, "walking").cost_at(index);
    cast(&mut s, ME, "change-terrain", Some("tile:0,8,8")).unwrap();
    assert_eq!(terrain(&s, at(0, 8, 8)), u32::from(grass));
    let grass_cost = mysteries_core::move_costs::layer_for(&s, &table, "walking").cost_at(index);
    assert!(grass_cost < swamp_cost, "walking costs follow the terrain");
    assert!(
        cast(&mut s, ME, "change-terrain", Some("tile:0,8,8")).is_err(),
        "grassland is not eligible"
    );
    let mountains = terrain_code_of(&content, "core:terrain/mountains").unwrap();
    let hills = terrain_code_of(&content, "core:terrain/hills").unwrap();
    transact(&mut s, |tx| {
        tx.set_tile(at(0, 8, 8), LayerKey::Terrain, u32::from(mountains))
    })
    .unwrap();
    cast(&mut s, ME, "change-terrain", Some("tile:0,8,8")).unwrap();
    assert_eq!(terrain(&s, at(0, 8, 8)), u32::from(hills));
    cast(&mut s, ME, "change-terrain", Some("tile:0,8,8")).unwrap();
    assert_eq!(terrain(&s, at(0, 8, 8)), u32::from(grass));
    let _ = desert;
    // Enchant Road.
    assert!(
        cast(&mut s, ME, "enchant-road", Some("tile:0,12,3")).is_err(),
        "a roadless square is refused"
    );
    transact(&mut s, |tx| {
        for x in 12..15u16 {
            tx.set_tile(at(0, x, 3), LayerKey::Flags, u32::from(flag::ROAD))?;
        }
        Ok::<_, Reject>(())
    })
    .unwrap();
    cast(&mut s, ME, "enchant-road", Some("tile:0,12,3")).unwrap();
    for x in 12..15u16 {
        assert_ne!(flags(&s, at(0, x, 3)) & u32::from(flag::ENCHANTED_ROAD), 0);
    }
    let enchanted = s.ruleset().road_costs.expect("road costs").enchanted;
    let layer = mysteries_core::move_costs::layer_for(&s, &table, "walking");
    assert_eq!(layer.cost_at(s.map.index(at(0, 13, 3)).unwrap()), enchanted);
}

// --- T-813b ---

fn mana(s: &GameState, w: WizardId) -> i64 {
    s.wizards.get(&w).unwrap().mana
}

#[test]
fn drain_power_rolls_fixed_range() {
    let content = core();
    let mut s = game(&content);
    let mut direct = s.clone();
    let taken = transact(&mut direct, |tx| {
        mysteries_rules_core::overland_effects::apply_drain_power(tx, RIVAL)
    })
    .unwrap()
    .0;
    cast(&mut s, ME, "drain-power", Some("wizard:2")).unwrap();
    assert_eq!(mana(&s, RIVAL), 5000 - taken);
    assert!((50..=150).contains(&taken));
}

#[test]
fn subversion_leaves_ai_casters_own_relation_untouched() {
    let content = core();
    let mut s = game_with(&content, true);
    assert_eq!(s.wizards.get(&ME).unwrap().rule_profile, RuleProfile::Ai);
    transact(&mut s, |tx| {
        let mut relations = std::collections::BTreeMap::new();
        relations.insert(
            RIVAL,
            mysteries_core::state::Relation {
                dp: 10,
                ..Default::default()
            },
        );
        WizardWriter::new(tx, ME).set_relations(relations);
        Ok::<_, Reject>(())
    })
    .unwrap();
    cast(&mut s, ME, "subversion", Some("wizard:2")).unwrap();
    let dp = s
        .wizards
        .get(&ME)
        .unwrap()
        .relations
        .get(&RIVAL)
        .unwrap()
        .dp;
    assert_eq!(dp, 10);
}

#[test]
fn subversion_initializes_missing_relations_for_wizards_in_contact() {
    let content = core();
    let mut s = game(&content);
    // Add a 3rd and 4th human wizard. Wizard 1 casts Subversion on Wizard 2; Wizard 3 is in
    // contact with Wizard 2 (with no pre-existing relation row), while Wizard 4 is not.
    let mut w3 = WizardId(0);
    let mut w4 = WizardId(0);
    for seat in [2u32, 3] {
        s.apply(&Command::SetSeat {
            seat: SeatId(seat),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        let reply = s
            .apply(&Command::CreateWizard { seat: SeatId(seat) })
            .unwrap();
        let wid = reply
            .events
            .iter()
            .find_map(|e| match e.kind {
                mysteries_core::EventKind::WizardCreated { wizard, .. } => Some(WizardId(wizard)),
                _ => None,
            })
            .unwrap();
        if seat == 2 {
            w3 = wid;
        } else {
            w4 = wid;
        }
    }
    transact(&mut s, |tx| {
        let mut contacts = tx.state().meta().contacts.clone();
        contacts.insert((ME, RIVAL));
        contacts.insert((RIVAL, w3));
        mysteries_core::state::MetaWriter::new(tx, ()).set_contacts(contacts);
        Ok::<_, Reject>(())
    })
    .unwrap();
    assert!(s.wizards.get(&w3).unwrap().relations.is_empty());

    cast(&mut s, ME, "subversion", Some("wizard:2")).unwrap();

    // Human caster's own relation is untouched when human.
    assert!(!s.wizards.get(&ME).unwrap().relations.contains_key(&RIVAL));
    // Wizard 3 was in contact with target, so its missing Relation row is initialized and lowered.
    assert_eq!(
        s.wizards
            .get(&w3)
            .unwrap()
            .relations
            .get(&RIVAL)
            .unwrap()
            .dp,
        -25
    );
    // Wizard 4 was not in contact and had no relation row, so it remains unaffected.
    assert!(!s.wizards.get(&w4).unwrap().relations.contains_key(&RIVAL));
}

#[test]
fn subversion_via_spell_cast_drops_ai_rivals_dp_toward_target() {
    let content = core();
    let mut s = game(&content);
    s.apply(&Command::SetSeat {
        seat: SeatId(2),
        controller: SeatController::AiProfile {
            profile: "core:aiProfile/none".into(),
        },
    })
    .unwrap();
    let reply = s.apply(&Command::CreateWizard { seat: SeatId(2) }).unwrap();
    let target = reply
        .events
        .iter()
        .find_map(|e| match e.kind {
            mysteries_core::EventKind::WizardCreated { wizard, .. } => Some(WizardId(wizard)),
            _ => None,
        })
        .unwrap();
    let rival = RIVAL;
    transact(&mut s, |tx| {
        let mut contacts = tx.state().meta().contacts.clone();
        contacts.insert((ME, target));
        contacts.insert((rival, target));
        mysteries_core::state::MetaWriter::new(tx, ()).set_contacts(contacts);

        let mut known = tx.state().wizards.get(&ME).unwrap().known.clone();
        known.insert("core:spell/subversion".into());
        WizardWriter::new(tx, ME).set_known(known);
        WizardWriter::new(tx, ME).set_skill_points(mysteries_core::magic::points_for_skill(200));

        let mut rival_rel = std::collections::BTreeMap::new();
        rival_rel.insert(
            target,
            mysteries_core::state::Relation {
                dp: 39,
                initialised: true,
                ..Default::default()
            },
        );
        WizardWriter::new(tx, rival).set_relations(rival_rel);

        let mut target_rel = std::collections::BTreeMap::new();
        target_rel.insert(
            rival,
            mysteries_core::state::Relation {
                dp: 39,
                initialised: true,
                ..Default::default()
            },
        );
        WizardWriter::new(tx, target).set_relations(target_rel);
        Ok::<_, Reject>(())
    })
    .unwrap();

    s.apply(&Command::SpellCast {
        wizard: ME.0,
        spell: "core:spell/subversion".into(),
        extra_mana: 0,
    })
    .unwrap();
    s.apply(&Command::SysPhase {
        phase: "casting".into(),
        rule: mysteries_rules_core::overland::SPELL_CASTING.into(),
    })
    .unwrap();

    let decision = s
        .decisions
        .iter()
        .find_map(|(id, d)| (d.kind == "spell.target" && d.seat == SeatId(0)).then_some(*id))
        .expect("spell target decision for subversion");

    let resolved = s
        .apply(&Command::Decide {
            decision: decision.0,
            option: format!("wizard:{}", target.0),
        })
        .unwrap();
    assert!(resolved.events.iter().any(|e| matches!(
        &e.kind,
        mysteries_core::EventKind::SpellCastDone { wizard, spell }
            if *wizard == ME.0 && spell == "core:spell/subversion"
    )));

    // Rival's dp toward the Subversion target drops by 25.
    let rival_dp_to_target = s
        .wizards
        .get(&rival)
        .unwrap()
        .relations
        .get(&target)
        .unwrap()
        .dp;
    assert_eq!(rival_dp_to_target, 39 - 25);

    // Target's own dp toward the rival is not lowered by Subversion.
    let target_dp_to_rival = s
        .wizards
        .get(&target)
        .unwrap()
        .relations
        .get(&rival)
        .unwrap()
        .dp;
    assert_eq!(target_dp_to_rival, 39);
}

#[test]
fn mind_shatter_spell_blast_and_spell_binding() {
    let content = core();
    let mut s = game(&content);
    let before = s.wizards.get(&RIVAL).unwrap().skill_points;
    cast(&mut s, ME, "mind-shatter", Some("wizard:2")).unwrap();
    assert!(s.wizards.get(&RIVAL).unwrap().skill_points < before);
    // Spell Blast cancels the rival's cast and costs the caster its progress.
    transact(&mut s, |tx| {
        let mut w = WizardWriter::new(tx, RIVAL);
        w.set_casting(Some("core:spell/hell-hounds".into()));
        w.set_cast_spent(30);
        Ok::<_, Reject>(())
    })
    .unwrap();
    let mine = mana(&s, ME);
    cast(&mut s, ME, "spell-blast", Some("wizard:2")).unwrap();
    assert_eq!(s.wizards.get(&RIVAL).unwrap().casting, None);
    assert_eq!(mana(&s, ME), mine - 30);
    // Spell Binding steals a rival global once the contest is won; a strength far above the
    // cost always wins, so give the global a low cost.
    transact(&mut s, |tx| {
        tx.create_enchantment(mysteries_core::state::Enchantment {
            target: mysteries_core::state::TargetRef::World,
            caster: RIVAL,
            record: "core:spell/planar-seal".into(),
            upkeep: 5,
            cost: 1,
        });
        Ok::<_, Reject>(())
    })
    .unwrap();
    for _ in 0..1 {
        cast(&mut s, ME, "spell-binding", None).unwrap();
    }
    let owner = s
        .enchantments
        .iter()
        .find(|(_, e)| e.record == "core:spell/planar-seal")
        .map(|(_, e)| e.caster);
    assert_eq!(owner, Some(ME), "the global changed hands");
}

#[test]
fn earthquake_collateral_leaves_outposts_standing() {
    let content = core();
    let mut s = game(&content);
    let (outpost, _) = transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(OWNER.into(), Value::Int(2));
        c.insert(mysteries_rules_core::setup::HOUSES.into(), Value::Int(1));
        Ok::<_, Reject>(tx.create_city(City { x: 15, y: 15, c }))
    })
    .unwrap();
    cast(&mut s, ME, "earthquake", Some(&format!("city:{}", outpost))).unwrap();
    assert!(s.cities.contains(&CityId(outpost)));
}

#[test]
fn wall_of_stone_adds_city_walls_and_siege_wall_cells() {
    let content = core();
    let mut s = game(&content);
    let (city, _) = transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(OWNER.into(), Value::Int(i64::from(ME.0)));
        c.insert(POPULATION.into(), Value::Int(3));
        Ok::<_, Reject>(tx.create_city(City { x: 5, y: 5, c }))
    })
    .unwrap();

    assert!(
        !mysteries_core::cities::buildings_of(&s, city)
            .iter()
            .any(|b| b == "core:building/city-walls"),
        "city starts without city walls"
    );
    cast(&mut s, ME, "wall-of-stone", Some(&format!("city:{}", city))).unwrap();
    assert!(
        mysteries_core::cities::buildings_of(&s, city)
            .iter()
            .any(|b| b == "core:building/city-walls"),
        "wall-of-stone should construct core:building/city-walls"
    );

    // Re-casting on a city that already has city-walls is refused with AlreadyInEffect.
    assert_eq!(
        cast(&mut s, ME, "wall-of-stone", Some(&format!("city:{}", city))),
        Err(Reject::AlreadyInEffect(
            "core:spell/wall-of-stone".into()
        ))
    );
    let wall_count = mysteries_core::cities::buildings_of(&s, city)
        .iter()
        .filter(|b| *b == "core:building/city-walls")
        .count();
    assert_eq!(wall_count, 1);

    // Siege battlefield generated for this city includes wall cells.
    let field_rule = s
        .battle_rules()
        .field(mysteries_core::battle::FIELD_RULE)
        .expect("field rule installed");
    let field = transact(&mut s, |tx| {
        field_rule(
            tx,
            TileRef {
                plane: 0,
                x: 5,
                y: 5,
            },
            mysteries_core::state::BattleKind::City,
        )
    })
    .unwrap()
    .0;
    assert!(
        field.walls.iter().any(|&w| w != 0),
        "siege battlefield should have wall cells after wall-of-stone"
    );
}

#[test]
fn summon_hero_via_turn_pipeline_spawns_hero() {
    let content = core();
    let mut s = game(&content);
    transact(&mut s, |tx| {
        let mut w = WizardWriter::new(tx, ME);
        w.set_mana(1000);
        w.set_skill_points(mysteries_core::magic::points_for_skill(500));
        tx.state()
            .wizards
            .get(&ME)
            .ok_or(Reject::UnknownWizard(ME.0))?;
        Ok::<_, Reject>(())
    })
    .unwrap();
    // Add summon-hero to known_spells.
    transact(&mut s, |tx| {
        let mut sb = tx
            .state()
            .wizards
            .get(&ME)
            .map(|w| w.known.clone())
            .unwrap_or_default();
        sb.insert("core:spell/call-champion".into());
        WizardWriter::new(tx, ME).set_known(sb);
        Ok::<_, Reject>(())
    })
    .unwrap();
    s.apply(&Command::SpellCast {
        wizard: ME.0,
        spell: "core:spell/call-champion".into(),
        extra_mana: 0,
    })
    .unwrap();
    let pipeline = mysteries_persist::setup::turn_pipeline(&content).unwrap();
    let controllers = [
        (SeatId(0), mysteries_session::ControllerKind::Local),
        (SeatId(1), mysteries_session::ControllerKind::Local),
    ]
    .into_iter()
    .collect();
    let mut host =
        mysteries_session::SessionHost::sequential(s, controllers).with_pipeline(pipeline);
    host.turn_ready(SeatId(0)).unwrap();
    host.turn_ready(SeatId(1)).unwrap();
    let events = host.run_end_of_turn_through_windows().unwrap();
    let heroes = heroes_of(host.state(), ME);
    assert_eq!(
        heroes.len(),
        1,
        "summon-hero must spawn a hero; events={events:?}"
    );
}

#[test]
fn pestilence_adds_rebels_and_drains_population_on_rival_city() {
    let content = core();
    let mut s = game(&content);
    let city_content = mysteries_persist::setup::city_content(&content).unwrap();
    let own_city = *s
        .cities
        .iter()
        .find(|(_, c)| c.c.get(OWNER) == Some(&Value::Int(i64::from(ME.0))))
        .expect("own city")
        .0;
    let rival_city = *s
        .cities
        .iter()
        .find(|(_, c)| c.c.get(OWNER) == Some(&Value::Int(i64::from(RIVAL.0))))
        .expect("rival city")
        .0;
    s.cities.get_mut(&rival_city).unwrap().c.insert(
        mysteries_rules_core::setup::FARMERS.into(),
        Value::Int(4),
    );
    let rebels_before =
        mysteries_rules_core::city_view::city_numbers(&s, rival_city, &city_content)
            .expect("rival city numbers")
            .rebels;
    transact(&mut s, |tx| {
        tx.create_enchantment(mysteries_core::state::Enchantment {
            record: "core:spell/pestilence".into(),
            target: mysteries_core::state::TargetRef::City(rival_city),
            caster: ME,
            upkeep: 5,
            cost: 350,
        });
        Ok::<_, Reject>(())
    })
    .unwrap();
    let rebels_after =
        mysteries_rules_core::city_view::city_numbers(&s, rival_city, &city_content)
            .expect("rival city numbers")
            .rebels;
    assert_eq!(
        rebels_after,
        rebels_before + 2,
        "Pestilence adds +2 flat rebels (city:rebels=2)"
    );
    let pop = |s: &GameState, id: CityId| match s.cities.get(&id).unwrap().c.get(POPULATION) {
        Some(Value::Int(p)) => *p,
        _ => panic!("population"),
    };
    let own_pop_before = pop(&s, own_city);
    let rival_pop_before = pop(&s, rival_city);
    for _ in 0..12 {
        transact(&mut s, |tx| {
            mysteries_rules_core::enchant_turn::run(tx, &city_content)
                .map_err(|_| Reject::Overflow)
        })
        .unwrap();
    }
    assert_eq!(
        pop(&s, own_city),
        own_pop_before,
        "un-enchanted city does not lose population"
    );
    assert!(
        pop(&s, rival_city) < rival_pop_before,
        "Pestilence (city:popLoss=10) drains population over turns"
    );
}

#[test]
fn corruption_on_lunarius_plane_1_corrupts_tile_via_targeting() {
    let content = core();
    let mut s = game(&content);
    let tile = at(1, 12, 8);
    assert_eq!(flags(&s, tile) & u32::from(flag::CORRUPTED), 0);

    transact(&mut s, |tx| {
        let mut w = WizardWriter::new(tx, ME);
        w.set_known(["core:spell/corruption".into()].into_iter().collect());
        Ok::<_, Reject>(())
    })
    .unwrap();

    s.apply(&Command::SpellCast {
        wizard: ME.0,
        spell: "core:spell/corruption".into(),
        extra_mana: 0,
    })
    .unwrap();

    let phase = s.phase_rules().get("core:spellCasting").unwrap();
    transact(&mut s, |tx| phase(tx)).unwrap();

    let decision_id = s
        .decisions
        .iter()
        .find(|(_, d)| d.kind == mysteries_core::targeting::SPELL_TARGET_KIND)
        .map(|(id, _)| id.0)
        .expect("spell.target decision opened");

    s.apply(&Command::Decide {
        decision: decision_id,
        option: "tile:1,12,8".into(),
    })
    .unwrap();

    assert_eq!(s.wizards.get(&ME).unwrap().casting, None);
    assert_ne!(
        flags(&s, tile) & u32::from(flag::CORRUPTED),
        0,
        "Lunarius (plane 1) tile must be corrupted after answering spell.target"
    );
}

#[test]
fn great_wasting_corrupts_land_and_adds_rival_rebels() {
    let content = core();
    let mut s = game(&content);
    let city_content = mysteries_persist::setup::city_content(&content).expect("city content");
    let rival_city = *s
        .cities
        .iter()
        .find(|(_, c)| c.c.get(OWNER) == Some(&Value::Int(i64::from(RIVAL.0))))
        .expect("rival city")
        .0;
    s.cities.get_mut(&rival_city).unwrap().c.insert(
        mysteries_rules_core::setup::FARMERS.into(),
        Value::Int(4),
    );
    let rebels_before =
        mysteries_rules_core::city_view::city_numbers(&s, rival_city, &city_content)
            .expect("rival city numbers")
            .rebels;

    transact(&mut s, |tx| {
        let mut w = WizardWriter::new(tx, ME);
        w.set_known(["core:spell/great-wasting".into()].into_iter().collect());
        w.set_mana(5000);
        w.set_skill_points(mysteries_core::magic::points_for_skill(1000));
        Ok::<_, Reject>(())
    })
    .unwrap();

    s.apply(&Command::SpellCast {
        wizard: ME.0,
        spell: "core:spell/great-wasting".into(),
        extra_mana: 0,
    })
    .unwrap();

    let spell_phase = s.phase_rules().get("core:spellCasting").unwrap();
    transact(&mut s, |tx| spell_phase(tx)).unwrap();

    assert!(
        s.enchantments
            .iter()
            .any(|(_, e)| e.record == "core:spell/great-wasting"),
        "Great Wasting enchantment should be active"
    );

    let rebels_after =
        mysteries_rules_core::city_view::city_numbers(&s, rival_city, &city_content)
            .expect("rival city numbers")
            .rebels;
    assert!(
        rebels_after > rebels_before,
        "Great Wasting should add +1 rebel in rival city (before={rebels_before}, after={rebels_after})"
    );

    let cities_phase = s.phase_rules().get("core:cities").unwrap();
    for _ in 0..3 {
        transact(&mut s, |tx| cities_phase(tx)).unwrap();
    }

    let mut corrupted = 0usize;
    for plane in 0..2u8 {
        for x in 0..20u16 {
            for y in 0..20u16 {
                if flags(&s, at(plane, x, y)) & u32::from(flag::CORRUPTED) != 0 {
                    corrupted += 1;
                }
            }
        }
    }
    assert!(
        corrupted >= 3,
        "Great Wasting should corrupt land tiles over 3 turns, got {corrupted}"
    );
}

#[test]
fn storm_giant_overland_summon_creates_storm_giant_at_summoning_circle() {
    let content = core();
    let mut s = game(&content);

    transact(&mut s, |tx| {
        let mut w = WizardWriter::new(tx, ME);
        w.set_known(["core:spell/storm-giant".into()].into_iter().collect());
        w.set_mana(5000);
        w.set_skill_points(mysteries_core::magic::points_for_skill(1000));
        Ok::<_, Reject>(())
    })
    .unwrap();

    let units_before = s.units.len();
    s.apply(&Command::SpellCast {
        wizard: ME.0,
        spell: "core:spell/storm-giant".into(),
        extra_mana: 0,
    })
    .unwrap();

    let spell_phase = s.phase_rules().get("core:spellCasting").unwrap();
    transact(&mut s, |tx| spell_phase(tx)).unwrap();

    assert_eq!(s.units.len(), units_before + 1);
    let summoned = s
        .units
        .iter()
        .find(|(_, u)| {
            u.owner == Some(ME)
                && u.c.get(UNIT_TYPE) == Some(&Value::Text("core:unit/storm-giant".into()))
        })
        .map(|(_, u)| u)
        .expect("Storm Giant should be summoned at the Summoning Circle");
    assert_eq!((summoned.x, summoned.y), (2, 2));
    assert_eq!(summoned.c.get(SUMMONED), Some(&Value::Bool(true)));
}

#[test]
fn suppress_magic_overland_cast_activates_global_and_counters_rival_spell() {
    let content = core();
    let mut s = game(&content);

    transact(&mut s, |tx| {
        let mut w = WizardWriter::new(tx, ME);
        w.set_known(
            ["core:spell/suppress-magic".into()]
                .into_iter()
                .collect(),
        );
        w.set_mana(5000);
        w.set_skill_points(mysteries_core::magic::points_for_skill(2000));
        Ok::<_, Reject>(())
    })
    .unwrap();

    s.apply(&Command::SpellCast {
        wizard: ME.0,
        spell: "core:spell/suppress-magic".into(),
        extra_mana: 0,
    })
    .unwrap();

    let spell_phase = s.phase_rules().get("core:spellCasting").unwrap();
    transact(&mut s, |tx| spell_phase(tx)).unwrap();

    assert!(
        s.enchantments.iter().any(|(_, e)| {
            e.record == "core:spell/suppress-magic"
                && e.caster == ME
                && e.target == mysteries_core::state::TargetRef::World
        }),
        "Suppress Magic global enchantment should be active on World"
    );
}

#[test]
fn corruption_and_change_terrain_reject_ocean_tiles_on_decide() {
    let content = core();
    let mut s = game(&content);
    let ocean = terrain_code_of(&content, "core:terrain/ocean").unwrap();
    let ocean_tile = at(0, 9, 3);
    transact(&mut s, |tx| {
        tx.set_tile(ocean_tile, LayerKey::Terrain, u32::from(ocean))
    })
    .unwrap();

    for spell in ["core:spell/corruption", "core:spell/change-terrain"] {
        transact(&mut s, |tx| {
            let mut w = WizardWriter::new(tx, ME);
            w.set_known([spell.into()].into_iter().collect());
            w.set_mana(5000);
            w.set_skill_points(mysteries_core::magic::points_for_skill(2000));
            Ok::<_, Reject>(())
        })
        .unwrap();

        s.apply(&Command::SpellCast {
            wizard: ME.0,
            spell: spell.into(),
            extra_mana: 0,
        })
        .unwrap();

        let phase = s.phase_rules().get("core:spellCasting").unwrap();
        transact(&mut s, |tx| phase(tx)).unwrap();

        let decision_id = s
            .decisions
            .iter()
            .find(|(_, d)| d.kind == mysteries_core::targeting::SPELL_TARGET_KIND)
            .map(|(id, _)| id.0)
            .expect("spell.target decision opened");

        assert!(
            !mysteries_core::targeting::is_valid_target(
                &s,
                mysteries_std::ids::DecisionId(decision_id),
                "tile:0,9,3"
            ),
            "{spell} must report ocean tile as invalid target"
        );
        if spell == "core:spell/change-terrain" {
            let mountains = terrain_code_of(&content, "core:terrain/mountains").unwrap();
            let grass = terrain_code_of(&content, "core:terrain/grassland").unwrap();
            transact(&mut s, |tx| {
                tx.set_tile(at(0, 8, 8), LayerKey::Terrain, u32::from(mountains))?;
                tx.set_tile(at(0, 8, 9), LayerKey::Terrain, u32::from(grass))
            })
            .unwrap();
            assert!(mysteries_core::targeting::is_valid_target(
                &s,
                mysteries_std::ids::DecisionId(decision_id),
                "tile:0,8,8"
            ));
            assert!(!mysteries_core::targeting::is_valid_target(
                &s,
                mysteries_std::ids::DecisionId(decision_id),
                "tile:0,8,9"
            ));
        }

        let err = s
            .apply(&Command::Decide {
                decision: decision_id,
                option: "tile:0,9,3".into(),
            })
            .unwrap_err();
        assert_eq!(
            err,
            Reject::InvalidOption("tile:0,9,3".into()),
            "{spell} must reject ocean tile on Decide"
        );
        // Decision remains open and ocean tile is unchanged.
        assert!(s
            .decisions
            .contains(&mysteries_std::ids::DecisionId(decision_id)));
        assert_eq!(terrain(&s, ocean_tile), u32::from(ocean));
        assert_eq!(flags(&s, ocean_tile) & u32::from(flag::CORRUPTED), 0);

        // Cancel cleanly before next iteration.
        s.apply(&Command::Decide {
            decision: decision_id,
            option: String::new(),
        })
        .unwrap();
    }
}

#[test]
fn core_overland_spell_cast_rejects_extra_mana_on_aura_of_majesty_and_allows_disjunction() {
    let content = core();
    let mut s = game(&content);
    transact(&mut s, |tx| {
        let mut w = WizardWriter::new(tx, ME);
        w.set_known(
            [
                "core:spell/aura-of-majesty".into(),
                "core:spell/sever-magic".into(),
            ]
            .into_iter()
            .collect(),
        );
        Ok::<_, Reject>(())
    })
    .unwrap();

    assert_eq!(
        s.apply(&Command::SpellCast {
            wizard: ME.0,
            spell: "core:spell/aura-of-majesty".into(),
            extra_mana: 25,
        }),
        Err(Reject::Unsupported)
    );
    assert_eq!(s.wizards.get(&ME).unwrap().casting, None);

    s.apply(&Command::SpellCast {
        wizard: ME.0,
        spell: "core:spell/sever-magic".into(),
        extra_mana: 25,
    })
    .expect("core:spell/sever-magic is variable and accepts extra_mana > 0");
}
