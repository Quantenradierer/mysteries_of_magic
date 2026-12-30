//! T-660: a summon spell creates its creature on the caster's Summoning Circle, and the circle
//! spell moves it (UNT-10, AT-UNT-10 cast form). Neutral test content, cast through the
//! overland phase and answered through `Decide`.

use mysteries_core::state::{City, Components, GameState, SeatController, WizardWriter, OWNER};
use mysteries_core::targeting::TargetRule;
use mysteries_core::tx::transact;
use mysteries_core::{Command, EventKind, Reject};
use mysteries_rules_core::combat::SUMMONED;
use mysteries_rules_core::overland::{self, spell_casting_phase, CastCosts};
use mysteries_rules_core::setup::{FORTRESS, UNIT_TYPE};
use mysteries_rules_core::spells::{RankRow, Rarity, SpellCatalogue, SpellContent, SpellSpec};
use mysteries_rules_core::summoning::{circle_city, install_casts};
use mysteries_std::ids::{CityId, SeatId, WizardId};
use mysteries_std::value::Value;

const LIFE: &str = "core:realm/life";
const ME: u32 = 1;
const WIZARD: WizardId = WizardId(ME);
const RIVAL: u32 = 2;
const CIRCLE_SPELL: &str = "life/summoning-circle";
const HOUNDS_SPELL: &str = "life/hell-hounds";
const HELL_HOUNDS: &str = "test:unit/hell-hounds";

fn spell(id: &str, target: Option<&str>) -> SpellSpec {
    SpellSpec {
        category: String::new(),
        id: id.into(),
        realm: LIFE.into(),
        rarity: Rarity::Common,
        research_cost: Some(20),
        overland_cost: Some(10),
        target: target.map(|t| TargetRule::parse(t).unwrap()),
        global: false,
        enchantment: false,
        upkeep: None,
    }
}

fn catalogue() -> SpellCatalogue {
    SpellCatalogue::new(SpellContent {
        spells: vec![
            spell(CIRCLE_SPELL, Some("own-city")),
            spell(HOUNDS_SPELL, None),
        ],
        rows: vec![RankRow {
            books: 1,
            counts: [4, 0, 0, 0],
            starts: [0; 4],
        }],
    })
    .unwrap()
}

struct Game {
    s: GameState,
    fortress: CityId,
    second: CityId,
    rival_city: CityId,
}

/// `ME` knows both spells, has 100 mana and skill 20. Its fortress city and a second city are
/// its own; the rival owns a third.
fn game() -> Game {
    let mut s = GameState::new(7, 60, 40);
    mysteries_rules_core::install(&mut s);
    overland::install(&mut s, catalogue(), CastCosts::plain());
    install_casts(&mut s, CIRCLE_SPELL, &[(HOUNDS_SPELL, HELL_HOUNDS)]);
    for seat in [0, 1] {
        s.apply(&Command::SetSeat {
            seat: SeatId(seat),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat: SeatId(seat) })
            .unwrap();
    }
    let ((fortress, second, rival_city), _) = transact(&mut s, |tx| {
        let mut city = |owner: u32, x: u16, fort: bool| {
            let mut c = Components::new();
            c.insert(OWNER.into(), Value::Int(i64::from(owner)));
            if fort {
                c.insert(FORTRESS.into(), Value::Bool(true));
            }
            CityId(tx.create_city(City { x, y: 5, c }))
        };
        let fortress = city(ME, 2, true);
        let second = city(ME, 9, false);
        let rival = city(RIVAL, 20, false);
        let mut w = WizardWriter::new(tx, WizardId(ME));
        w.set_skill_points(mysteries_core::magic::points_for_skill(20));
        w.set_mana(100);
        w.set_known(
            [CIRCLE_SPELL, HOUNDS_SPELL]
                .into_iter()
                .map(String::from)
                .collect(),
        );
        Ok::<_, Reject>((fortress, second, rival))
    })
    .unwrap();
    Game {
        s,
        fortress,
        second,
        rival_city,
    }
}

fn cast(s: &mut GameState, spell: &str) {
    s.apply(&Command::SpellCast {
        wizard: ME,
        spell: spell.into(),
        extra_mana: 0,
    })
    .unwrap();
}

/// Runs one casting turn and returns the first decision it opened.
fn turn(s: &mut GameState) -> Option<u32> {
    let cat = catalogue();
    let (events, _) = transact(s, |tx| spell_casting_phase(tx, &cat, &CastCosts::plain())).unwrap();
    events.iter().find_map(|(kind, _)| match kind {
        EventKind::DecisionRequired { decision, .. } => Some(*decision),
        _ => None,
    })
}

fn decide(s: &mut GameState, decision: u32, option: &str) -> Result<(), Reject> {
    s.apply(&Command::Decide {
        decision,
        option: option.into(),
    })
    .map(|_| ())
}

#[test]
fn at_unt_10_cast_form_circle_on_b_then_hounds_appear_in_b() {
    let Game {
        mut s,
        fortress,
        second,
        ..
    } = game();
    assert_eq!(circle_city(&s, WIZARD), Some(fortress));

    cast(&mut s, CIRCLE_SPELL);
    let decision = turn(&mut s).expect("the circle spell asks for a city");
    decide(&mut s, decision, &format!("city:{}", second.0)).unwrap();
    assert_eq!(circle_city(&s, WIZARD), Some(second));

    cast(&mut s, HOUNDS_SPELL);
    assert_eq!(turn(&mut s), None, "a summon needs no answer");
    let units: Vec<_> = s.units.iter().collect();
    assert_eq!(units.len(), 1);
    let (_, unit) = units[0];
    let b = s.cities.get(&second).unwrap();
    assert_eq!((unit.x, unit.y), (b.x, b.y));
    assert_eq!(unit.owner, Some(WizardId(ME)));
    assert_eq!(
        unit.c.get(UNIT_TYPE),
        Some(&Value::Text(HELL_HOUNDS.into()))
    );
    assert!(unit.c.contains_key(SUMMONED));
}

#[test]
fn a_circle_answer_on_a_rival_city_is_refused_and_the_circle_stays() {
    let Game {
        mut s,
        fortress,
        rival_city,
        ..
    } = game();
    cast(&mut s, CIRCLE_SPELL);
    let decision = turn(&mut s).expect("the circle spell asks for a city");
    let before = s.hash();
    assert!(decide(&mut s, decision, &format!("city:{}", rival_city.0)).is_err());
    assert_eq!(s.hash(), before);
    assert_eq!(circle_city(&s, WIZARD), Some(fortress));
}

#[test]
fn targeted_water_summon_prompts_for_explored_water_tile_and_spawns_there() {
    const ISLAND_SPELL: &str = "sorcery/sky-isle";
    const SKY_ISLE: &str = "test:unit/sky-isle";
    const WATER: u8 = 7;
    const LAND: u8 = 1;

    let mut s = GameState::new(7, 20, 20);
    s.map = mysteries_map::MapState::with_seats(s.map.planes.clone(), 1).unwrap();
    mysteries_rules_core::install(&mut s);
    let make_cat = || {
        SpellCatalogue::new(SpellContent {
            spells: vec![spell(ISLAND_SPELL, Some("tile"))],
            rows: vec![RankRow {
                books: 1,
                counts: [4, 0, 0, 0],
                starts: [0; 4],
            }],
        })
        .unwrap()
    };
    overland::install(&mut s, make_cat(), CastCosts::plain());
    mysteries_rules_core::summoning::install_casts_with_water(
        &mut s,
        CIRCLE_SPELL,
        &[(ISLAND_SPELL, SKY_ISLE)],
        &[WATER],
    );
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();

    let land_tile = mysteries_map::TileRef {
        plane: 0,
        x: 2,
        y: 5,
    };
    let explored_water = mysteries_map::TileRef {
        plane: 0,
        x: 5,
        y: 5,
    };
    let unexplored_water = mysteries_map::TileRef {
        plane: 0,
        x: 8,
        y: 5,
    };
    transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(OWNER.into(), Value::Int(i64::from(ME)));
        c.insert(FORTRESS.into(), Value::Bool(true));
        tx.create_city(City { x: 2, y: 5, c });
        tx.set_tile(land_tile, mysteries_map::LayerKey::Terrain, u32::from(LAND))?;
        tx.set_tile(
            explored_water,
            mysteries_map::LayerKey::Terrain,
            u32::from(WATER),
        )?;
        tx.set_tile(
            unexplored_water,
            mysteries_map::LayerKey::Terrain,
            u32::from(WATER),
        )?;
        tx.set_fog(land_tile, 0, mysteries_map::FogLayer::Explored, 1)?;
        tx.set_fog(explored_water, 0, mysteries_map::FogLayer::Explored, 1)?;
        let mut w = WizardWriter::new(tx, WizardId(ME));
        w.set_skill_points(mysteries_core::magic::points_for_skill(20));
        w.set_mana(100);
        w.set_known([ISLAND_SPELL.into()].into_iter().collect());
        Ok::<_, Reject>(())
    })
    .unwrap();

    cast(&mut s, ISLAND_SPELL);
    let cat = make_cat();
    let (events, _) = transact(&mut s, |tx| {
        spell_casting_phase(tx, &cat, &CastCosts::plain())
    })
    .unwrap();
    let decision = events
        .iter()
        .find_map(|(kind, _)| match kind {
            EventKind::DecisionRequired { decision, .. } => Some(*decision),
            _ => None,
        })
        .expect("sky-isle opens a spell.target decision");

    // Land tile and unexplored water tile are both refused.
    assert!(decide(&mut s, decision, "tile:0,2,5").is_err());
    assert!(decide(&mut s, decision, "tile:0,8,5").is_err());
    assert_eq!(s.units.len(), 0);

    // Explored water tile succeeds and spawns on that tile, not the capital.
    decide(&mut s, decision, "tile:0,5,5").unwrap();
    assert_eq!(s.units.len(), 1);
    let (_, unit) = s.units.iter().next().unwrap();
    assert_eq!((unit.x, unit.y), (5, 5));
    assert_eq!(
        unit.c.get(UNIT_TYPE),
        Some(&Value::Text(SKY_ISLE.into()))
    );
}

#[test]
fn planar_seal_blocks_cross_plane_summoning_circle_relocation() {
    use mysteries_core::state::{Enchantment, TargetRef};
    use mysteries_rules_core::world_mapgen::PLANE_KEY;

    let Game {
        mut s,
        fortress,
        second,
        ..
    } = game();
    let (lunarius_city, _) = transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(OWNER.into(), Value::Int(i64::from(ME)));
        c.insert(PLANE_KEY.into(), Value::Int(1));
        Ok::<_, Reject>(CityId(tx.create_city(City { x: 14, y: 5, c })))
    })
    .unwrap();

    // Activate Planar Seal via the ruleset's world enchantment effect.
    s.ruleset_mut().enchant_rules.insert(
        "test:spell/planar-seal".into(),
        vec![("global:planarSeal".into(), 1)],
    );
    transact(&mut s, |tx| {
        tx.create_enchantment(Enchantment {
            target: TargetRef::World,
            caster: WizardId(RIVAL),
            record: "test:spell/planar-seal".into(),
            upkeep: 5,
            cost: 500,
        });
        Ok::<_, Reject>(())
    })
    .unwrap();

    cast(&mut s, CIRCLE_SPELL);
    let decision = turn(&mut s).expect("the circle spell asks for a city");
    // Relocating to a city on another plane is refused while Planar Seal is active.
    assert!(decide(&mut s, decision, &format!("city:{}", lunarius_city.0)).is_err());
    assert_eq!(circle_city(&s, WIZARD), Some(fortress));

    // Relocating to a city on the same plane still succeeds.
    decide(&mut s, decision, &format!("city:{}", second.0)).unwrap();
    assert_eq!(circle_city(&s, WIZARD), Some(second));
}
