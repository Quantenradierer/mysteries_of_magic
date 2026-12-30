//! T-812c, T-820: movement, gate and unit-enchantment rules read from the live enchantment rows
//! (MAG-13, MAG-15, UNT-03, WLD-03, WLD-06). Each effect changes a `Command::UnitMove`, the turn
//! start or a dispel while its row stands, and stops when the row is removed. Rules are inserted
//! by hand as `Catalogue::from_effects` would make them from the Core records.

use mysteries_core::ruleset::{Ruleset, UnitMovement};
use mysteries_core::state::{
    City, Components, Enchantment, SeatController, TargetRef, UnitWriter, OWNER,
};
use mysteries_core::tx::transact;
use mysteries_core::units;
use mysteries_core::{Command, CommandEnvelope, EventKind, GameState, Outcome, Reject};
use mysteries_map::path::CostTable;
use mysteries_map::{MapState, PlaneDef, TileRef};
use mysteries_rules_core::enchant_effects::Catalogue;
use mysteries_std::ids::{EnchId, SeatId, UnitId, WizardId};
use mysteries_std::value::Value;

const PLAIN: u8 = 0;
const HILLS: u8 = 1;
const OCEAN: u8 = 2;
const UNIT_TYPE: &str = "core:unit/type";
const SHIP: &str = "test:unit/ship";
const CITY_PLANE: &str = "test:city/plane";

/// Plains 2 half points, hills 4, ocean closed for walking; flying 2 everywhere; swimming as
/// walking and 2 on ocean; pathfinding 1 on land; sailing 2 on ocean. A unit has 4 half points.
fn ruleset() -> Ruleset {
    let mut costs = CostTable::default();
    for (profile, plain, hills, ocean) in [
        ("walking", 2, 4, 0),
        ("flying", 2, 2, 2),
        ("swimming", 2, 4, 2),
        ("pathfinding", 1, 1, 0),
        ("sailing", 0, 0, 2),
    ] {
        for (terrain, cost) in [(PLAIN, plain), (HILLS, hills), (OCEAN, ocean)] {
            if cost > 0 {
                costs.set(profile, terrain, cost);
            }
        }
    }
    let mut r = Ruleset {
        move_costs: costs,
        max_stack: 9,
        vision_radius: 2,
        move_points: 4,
        unit_type_key: UNIT_TYPE.into(),
        city_keys: mysteries_core::ruleset::CityKeys {
            plane: CITY_PLANE.into(),
            ..Default::default()
        },
        ..Default::default()
    };
    r.unit_movement.insert(
        SHIP.into(),
        UnitMovement {
            profile: "sailing".into(),
            capacity: 2,
            moves: None,
        },
    );
    r
}

/// Two seats with a wizard each (wizard 1 is seat 0), the core rules installed, on two planes.
fn game() -> GameState {
    let mut s = GameState::new_debug(7, 60, 40);
    let plane = |id: u8| PlaneDef {
        id,
        key: "test:plane/main".into(),
        width: 60,
        height: 40,
        wrap_x: true,
        wrap_y: false,
        temporary: false,
    };
    s.map = MapState::with_seats(vec![plane(0), plane(1)], 2).unwrap();
    *s.ruleset_mut() = ruleset();
    mysteries_rules_core::install(&mut s);
    for seat in 0..2u32 {
        run(
            &mut s,
            seat,
            Command::SetSeat {
                seat: SeatId(seat),
                controller: SeatController::LocalHuman,
            },
        )
        .unwrap();
        run(&mut s, seat, Command::CreateWizard { seat: SeatId(seat) }).unwrap();
    }
    s
}

fn run(s: &mut GameState, seat: u32, cmd: Command) -> Result<Outcome, Reject> {
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(seat),
        turn: s.meta().turn,
        client_ref: None,
        cmd,
    };
    s.apply_envelope(&env)
}

fn t(plane: u8, x: u16, y: u16) -> TileRef {
    TileRef { plane, x, y }
}

fn wizard(s: &GameState, seat: u32) -> WizardId {
    s.wizards
        .iter()
        .find(|(_, w)| w.seat == SeatId(seat))
        .map(|(id, _)| *id)
        .unwrap()
}

fn paint(s: &mut GameState, x: u16, y: u16, terrain: u32) {
    run(
        s,
        0,
        Command::Debug {
            op: mysteries_core::debug::DebugOp::SetTerrain { x, y, terrain },
        },
    )
    .unwrap();
}

fn spawn(s: &mut GameState, seat: u32, x: u16, y: u16) -> u32 {
    let out = run(s, seat, Command::Spawn { x, y }).unwrap();
    match out.events[0].kind {
        EventKind::Spawned { unit, .. } => unit,
        ref other => panic!("not a spawn: {other:?}"),
    }
}

fn type_unit(s: &mut GameState, unit: u32, record: &str) {
    transact(s, |tx| {
        UnitWriter::new(tx, UnitId(unit))
            .set_component(UNIT_TYPE.into(), Value::Text(record.into()));
        Ok(())
    })
    .unwrap();
}

fn turn_start(s: &mut GameState) {
    run(
        s,
        0,
        Command::SysPhase {
            phase: "test:phase/turnStart".into(),
            rule: mysteries_rules_core::phase::TURN_START.into(),
        },
    )
    .unwrap();
}

fn points(s: &GameState, unit: u32) -> u16 {
    s.units.get(&UnitId(unit)).unwrap().moves_left
}

fn mv(s: &mut GameState, units: &[u32], path: Vec<TileRef>) -> Result<Outcome, Reject> {
    run(
        s,
        0,
        Command::UnitMove {
            units: units.to_vec(),
            path,
        },
    )
}

/// Reads the rules of Core-style effect strings into the ruleset: `(record, effects)`.
fn rules(s: &mut GameState, records: &[(&str, &[&str])]) {
    let table = records
        .iter()
        .map(|(r, e)| (r.to_string(), e.iter().map(|x| x.to_string()).collect()))
        .collect();
    s.ruleset_mut().enchant_rules = Catalogue::from_effects(&table)
        .expect("the effect strings parse")
        .into_rules();
}

fn enchant(s: &mut GameState, record: &str, target: TargetRef, caster: WizardId) -> EnchId {
    transact(s, |tx| {
        Ok::<EnchId, Reject>(tx.create_enchantment(Enchantment {
            target,
            caster,
            record: record.into(),
            upkeep: 0,
            cost: 0,
        }))
    })
    .unwrap()
    .0
}

fn cancel(s: &mut GameState, id: EnchId) {
    transact(s, |tx| {
        mysteries_core::enchant::remove(tx, id, false);
        Ok::<(), Reject>(())
    })
    .unwrap();
}

fn city(
    s: &mut GameState,
    plane: u8,
    x: u16,
    y: u16,
    owner: WizardId,
) -> mysteries_std::ids::CityId {
    let (id, _) = transact(s, |tx| {
        let mut c = Components::new();
        c.insert(OWNER.into(), Value::Int(i64::from(owner.0)));
        c.insert(CITY_PLANE.into(), Value::Int(i64::from(plane)));
        Ok::<u32, Reject>(tx.create_city(City { x, y, c }))
    })
    .unwrap();
    mysteries_std::ids::CityId(id)
}

#[test]
fn endurance_adds_a_movement_point_at_turn_start_until_cancelled() {
    let mut s = game();
    rules(&mut s, &[("t:endurance", &["unit:movePoints=2"])]);
    let u = spawn(&mut s, 0, 3, 3);
    let w = wizard(&s, 0);
    let row = enchant(&mut s, "t:endurance", TargetRef::Unit(UnitId(u)), w);
    turn_start(&mut s);
    assert_eq!(points(&s, u), 6, "4 half points and 2 more");
    cancel(&mut s, row);
    turn_start(&mut s);
    assert_eq!(points(&s, u), 4);
}

#[test]
fn flight_and_water_walking_cross_the_ocean_until_cancelled() {
    for (record, effect) in [
        ("t:flight", "unit:flying"),
        ("t:water-walking", "unit:swimming"),
    ] {
        let mut s = game();
        rules(&mut s, &[(record, &[effect])]);
        paint(&mut s, 4, 3, u32::from(OCEAN));
        let u = spawn(&mut s, 0, 3, 3);
        let path = vec![t(0, 3, 3), t(0, 4, 3)];
        assert!(mv(&mut s, &[u], path.clone()).is_err(), "{record}: closed");
        let w = wizard(&s, 0);
        let row = enchant(&mut s, record, TargetRef::Unit(UnitId(u)), w);
        assert!(mv(&mut s, &[u], path.clone()).is_ok(), "{record}: crosses");
        assert_eq!(units::tile_of(s.units.get(&UnitId(u)).unwrap()), t(0, 4, 3));
        let back = vec![t(0, 4, 3), t(0, 3, 3)];
        assert!(mv(&mut s, &[u], back).is_ok(), "{record}: land step");
        cancel(&mut s, row);
        // Back on land: the unit walks again, and the ocean is closed to it once more.
        turn_start(&mut s);
        assert!(
            mv(&mut s, &[u], path.clone()).is_err(),
            "{record}: closed again"
        );
        // Cancelling while standing on Ocean drowns the unit.
        let row2 = enchant(&mut s, record, TargetRef::Unit(UnitId(u)), w);
        assert!(mv(&mut s, &[u], path).is_ok(), "{record}: crosses again");
        cancel(&mut s, row2);
        assert!(
            s.units.get(&UnitId(u)).is_none(),
            "{record}: cancelling on ocean drowns unit"
        );
    }
}

#[test]
fn pathfinding_pays_a_half_point_a_land_square() {
    let mut s = game();
    rules(&mut s, &[("t:pathfinding", &["unit:pathfinding"])]);
    for x in 4..=9 {
        paint(&mut s, x, 3, u32::from(HILLS));
    }
    let at = |s: &GameState, u: u32| units::tile_of(s.units.get(&UnitId(u)).unwrap());
    let path = |from: u16, to: u16| -> Vec<TileRef> { (from..=to).map(|x| t(0, x, 3)).collect() };
    let u = spawn(&mut s, 0, 3, 3);
    // Hills cost 4 half points: the 4 points pay one step.
    mv(&mut s, &[u], path(3, 9)).unwrap();
    assert_eq!(at(&s, u), t(0, 4, 3), "one hills step");
    let w = wizard(&s, 0);
    let row = enchant(&mut s, "t:pathfinding", TargetRef::Unit(UnitId(u)), w);
    turn_start(&mut s);
    mv(&mut s, &[u], path(4, 9)).unwrap();
    assert_eq!(at(&s, u), t(0, 8, 3), "four steps at a half point each");
    cancel(&mut s, row);
    turn_start(&mut s);
    mv(&mut s, &[u], path(8, 9)).unwrap();
    assert_eq!(at(&s, u), t(0, 9, 3));
    assert_eq!(points(&s, u), 0, "the last step cost the whole turn again");
}

#[test]
fn wind_walking_flies_the_whole_stack() {
    let mut s = game();
    rules(&mut s, &[("t:wind-walking", &["unit:windWalking"])]);
    paint(&mut s, 4, 3, u32::from(OCEAN));
    let (a, b) = (spawn(&mut s, 0, 3, 3), spawn(&mut s, 0, 3, 3));
    let path = vec![t(0, 3, 3), t(0, 4, 3)];
    assert!(mv(&mut s, &[a, b], path.clone()).is_err());
    let w = wizard(&s, 0);
    enchant(&mut s, "t:wind-walking", TargetRef::Unit(UnitId(a)), w);
    mv(&mut s, &[a, b], path).unwrap();
    for u in [a, b] {
        assert_eq!(units::tile_of(s.units.get(&UnitId(u)).unwrap()), t(0, 4, 3));
    }
}

#[test]
fn planar_travel_astral_gate_and_the_seal() {
    let mut s = game();
    rules(
        &mut s,
        &[
            ("t:planar", &["unit:planarTravel"]),
            ("t:astral", &["city:astralGate"]),
            ("t:seal", &["global:planarSeal"]),
        ],
    );
    let w = wizard(&s, 0);
    let u = spawn(&mut s, 0, 3, 3);
    let across = vec![t(0, 3, 3), t(1, 3, 3)];
    assert!(mv(&mut s, &[u], across.clone()).is_err(), "no way across");
    let travel = enchant(&mut s, "t:planar", TargetRef::Unit(UnitId(u)), w);
    let seal = enchant(&mut s, "t:seal", TargetRef::World, w);
    assert!(mv(&mut s, &[u], across.clone()).is_err(), "sealed");
    cancel(&mut s, seal);
    let before = points(&s, u);
    mv(&mut s, &[u], across.clone()).unwrap();
    assert_eq!(units::tile_of(s.units.get(&UnitId(u)).unwrap()).plane, 1);
    assert_eq!(
        points(&s, u),
        before,
        "standard: a plane step spends no movement"
    );
    cancel(&mut s, travel);
    // An Astral Gate in an own city: any unit steps through, from the city's square.
    let c = city(&mut s, 1, 3, 3, w);
    let back = vec![t(1, 3, 3), t(0, 3, 3)];
    turn_start(&mut s);
    assert!(mv(&mut s, &[u], back.clone()).is_err(), "no gate yet");
    let gate = enchant(&mut s, "t:astral", TargetRef::City(c), w);
    mv(&mut s, &[u], back).unwrap();
    assert_eq!(units::tile_of(s.units.get(&UnitId(u)).unwrap()).plane, 0);
    cancel(&mut s, gate);
}

#[test]
fn planar_travel_path_preview_crosses_planes_and_respects_seal() {
    let mut s = game();
    rules(
        &mut s,
        &[
            ("t:planar", &["unit:planarTravel"]),
            ("t:seal", &["global:planarSeal"]),
        ],
    );
    let w = wizard(&s, 0);
    let u = spawn(&mut s, 0, 3, 3);
    let dest = t(1, 3, 3);
    assert!(
        units::path_preview(&s, SeatId(0), UnitId(u), dest).is_none(),
        "without planar travel, cross-plane preview is None"
    );

    let travel = enchant(&mut s, "t:planar", TargetRef::Unit(UnitId(u)), w);
    assert_eq!(
        units::path_preview(&s, SeatId(0), UnitId(u), dest),
        Some((vec![t(0, 3, 3), dest], 0)),
        "planar travel preview crosses at same (x, y) with 0 cost"
    );
    assert_eq!(
        units::stack_path_preview(&s, SeatId(0), &[u], dest),
        Some((vec![t(0, 3, 3), dest], 0))
    );

    let seal = enchant(&mut s, "t:seal", TargetRef::World, w);
    assert!(
        units::path_preview(&s, SeatId(0), UnitId(u), dest).is_none(),
        "Planar Seal blocks cross-plane preview"
    );
    cancel(&mut s, seal);
    cancel(&mut s, travel);

    // Also verify innate planar_travel_ability works in path_preview.
    s.ruleset_mut().planar_travel_ability = "t:ability/plane-shift".into();
    s.ruleset_mut()
        .unit_abilities
        .insert("t:unit/demon".into(), vec!["t:ability/plane-shift".into()]);
    let unit_type_key = s.ruleset().unit_type_key.clone();
    mysteries_core::tx::transact(&mut s, |tx| {
        tx.update::<mysteries_core::state::Unit, _>(&UnitId(u), |row| {
            row.c.insert(
                unit_type_key.clone(),
                mysteries_std::value::Value::Text("t:unit/demon".into()),
            );
        });
        Ok(())
    })
    .unwrap();
    assert_eq!(
        units::path_preview(&s, SeatId(0), UnitId(u), dest),
        Some((vec![t(0, 3, 3), dest], 0))
    );
    mv(&mut s, &[u], vec![t(0, 3, 3), dest]).unwrap();
    assert_eq!(units::tile_of(s.units.get(&UnitId(u)).unwrap()), dest);
}

#[test]
fn planar_travel_onto_unexplored_ocean_returns_path_blocked_not_path_broken() {
    let mut s = game();
    rules(&mut s, &[("t:planar", &["unit:planarTravel"])]);
    let w = wizard(&s, 0);
    let u = spawn(&mut s, 0, 10, 10);
    let dest = t(1, 10, 10);
    transact(&mut s, |tx| {
        tx.set_tile(dest, mysteries_map::LayerKey::Terrain, u32::from(OCEAN))
    })
    .unwrap();
    let _travel = enchant(&mut s, "t:planar", TargetRef::Unit(UnitId(u)), w);

    // Unexplored ocean on plane 1 is assumed passable by path_preview, so preview returns a
    // 2-tile cross-plane path.
    assert_eq!(
        units::path_preview(&s, SeatId(0), UnitId(u), dest),
        Some((vec![t(0, 10, 10), dest], 0))
    );
    // Moving directly onto that ocean tile is rejected as PathBlocked(1), never PathBroken(1).
    assert_eq!(
        mv(&mut s, &[u], vec![t(0, 10, 10), dest]),
        Err(Reject::PathBlocked(1))
    );
    // A multi-step path ending on unexplored ocean truncates at the step before the ocean.
    let step_start = t(0, 9, 10);
    let u2 = spawn(&mut s, 0, 9, 10);
    let _travel2 = enchant(&mut s, "t:planar", TargetRef::Unit(UnitId(u2)), w);
    mv(&mut s, &[u2], vec![step_start, t(0, 10, 10), dest]).unwrap();
    assert_eq!(
        units::tile_of(s.units.get(&UnitId(u2)).unwrap()),
        t(0, 10, 10)
    );
}

#[test]
fn earth_gate_joins_two_own_cities_with_gates() {
    let mut s = game();
    rules(&mut s, &[("t:earth", &["city:earthGate"])]);
    let w = wizard(&s, 0);
    let (a, b) = (city(&mut s, 0, 3, 3, w), city(&mut s, 0, 30, 20, w));
    let u = spawn(&mut s, 0, 3, 3);
    let jump = vec![t(0, 3, 3), t(0, 30, 20)];
    assert!(mv(&mut s, &[u], jump.clone()).is_err());
    let ea = enchant(&mut s, "t:earth", TargetRef::City(a), w);
    assert!(
        mv(&mut s, &[u], jump.clone()).is_err(),
        "one gate is not enough"
    );
    let eb = enchant(&mut s, "t:earth", TargetRef::City(b), w);
    mv(&mut s, &[u], jump).unwrap();
    assert_eq!(
        units::tile_of(s.units.get(&UnitId(u)).unwrap()),
        t(0, 30, 20)
    );
    cancel(&mut s, ea);
    cancel(&mut s, eb);
}

#[test]
fn wind_mastery_speeds_own_ships_and_slows_rivals() {
    let mut s = game();
    rules(&mut s, &[("t:wind", &["global:windMastery=50"])]);
    let (own, rival) = (spawn(&mut s, 0, 3, 3), spawn(&mut s, 1, 9, 9));
    type_unit(&mut s, own, SHIP);
    type_unit(&mut s, rival, SHIP);
    turn_start(&mut s);
    assert_eq!((points(&s, own), points(&s, rival)), (4, 4));
    let w = wizard(&s, 0);
    let row = enchant(&mut s, "t:wind", TargetRef::World, w);
    turn_start(&mut s);
    assert_eq!((points(&s, own), points(&s, rival)), (6, 2));
    // standard: two Wind Masteries cancel for every ship (net count 0).
    let w1 = wizard(&s, 1);
    let other = enchant(&mut s, "t:wind", TargetRef::World, w1);
    turn_start(&mut s);
    assert_eq!((points(&s, own), points(&s, rival)), (4, 4));
    cancel(&mut s, other);
    cancel(&mut s, row);
    turn_start(&mut s);
    assert_eq!((points(&s, own), points(&s, rival)), (4, 4));
}

#[test]
fn spell_lock_keeps_the_other_enchantments_of_the_unit_from_being_dispelled() {
    let mut s = game();
    rules(
        &mut s,
        &[
            ("t:lock", &["unit:spellLock"]),
            ("t:other", &["unit:flying"]),
        ],
    );
    let w1 = wizard(&s, 1);
    let w0 = wizard(&s, 0);
    let u = spawn(&mut s, 0, 3, 3);
    let other = enchant(&mut s, "t:other", TargetRef::Unit(UnitId(u)), w0);
    let lock = enchant(&mut s, "t:lock", TargetRef::Unit(UnitId(u)), w0);
    transact(&mut s, |tx| {
        mysteries_core::state::WizardWriter::new(tx, w1).set_mana(1_000);
        Ok::<(), Reject>(())
    })
    .unwrap();
    let dispel = |s: &mut GameState, row: EnchId| {
        run(
            s,
            1,
            Command::Dispel {
                enchantment: row.0,
                strength: 1_000_000,
                factor: 1,
                mana: 1,
            },
        )
        .unwrap()
    };
    let out = dispel(&mut s, other);
    assert!(s.enchantments.get(&other).is_some(), "locked");
    assert!(out
        .events
        .iter()
        .any(|e| matches!(e.kind, EventKind::DispelFailed { .. })));
    dispel(&mut s, lock);
    assert!(s.enchantments.get(&lock).is_none(), "the lock itself goes");
    dispel(&mut s, other);
    assert!(s.enchantments.get(&other).is_none(), "unlocked now");
}

#[test]
fn lycanthropy_turns_a_normal_unit_into_werewolves_and_black_channels_makes_it_undead() {
    use mysteries_rules_core::overland_spells::{install, OverlandEffect, Wiring};
    let mut s = game();
    install(
        &mut s,
        &Wiring::default(),
        &[
            (
                "t:lycanthropy".into(),
                OverlandEffect::Transform("test:unit/werewolves".into()),
            ),
            ("t:black-channels".into(), OverlandEffect::Undead),
        ],
    );
    s.ruleset_mut().undead_ability = "core:ability/undead".into();
    let w = wizard(&s, 0);
    let u = spawn(&mut s, 0, 3, 3);
    type_unit(&mut s, u, "test:unit/spearmen");
    transact(&mut s, |tx| {
        mysteries_core::state::UnitWriter::new(tx, UnitId(u)).set_component(
            mysteries_rules_core::combat::EXPERIENCE.into(),
            Value::Int(40),
        );
        Ok::<_, Reject>(())
    })
    .unwrap();
    let option = format!("unit:{u}");
    for spell in ["t:lycanthropy", "t:black-channels"] {
        let effect = s.phase_rules().spell_effect(spell).unwrap();
        transact(&mut s, |tx| effect(tx, w, Some(&option))).unwrap();
    }
    let row = s.units.get(&UnitId(u)).unwrap();
    assert_eq!(
        row.c.get(UNIT_TYPE),
        Some(&Value::Text("test:unit/werewolves".into()))
    );
    assert_eq!(
        row.c.get(mysteries_rules_core::combat::EXPERIENCE),
        None,
        "standard lycanthropy cast resets the experience"
    );
    assert_eq!(
        row.c.get(mysteries_rules_core::healing::NO_HEAL),
        Some(&Value::Bool(true)),
        "undead do not heal"
    );
    assert!(
        mysteries_rules_core::upkeep::is_gold_upkeep_free(&s, UnitId(u), row),
        "undead cost no gold"
    );
    let gold = std::collections::BTreeMap::from([("test:unit/werewolves".to_string(), 7)]);
    assert_eq!(
        mysteries_rules_core::upkeep::wizard_unit_gold_upkeep(&s, w, &gold),
        0
    );
    // A hero or a fantastic unit is refused and nothing changes.
    s.ruleset_mut()
        .unit_realms
        .insert("test:unit/werewolves".into(), "core:realm/death".into());
    let effect = s.phase_rules().spell_effect("t:lycanthropy").unwrap();
    let hash = s.hash();
    assert!(transact(&mut s, |tx| effect(tx, w, Some(&option))).is_err());
    assert_eq!(s.hash(), hash);
}

#[test]
fn natures_awareness_shows_the_whole_map_of_both_planes_until_cancelled() {
    use mysteries_map::FogLayer;
    let mut s = game();
    rules(&mut s, &[("t:awareness", &["global:revealMap"])]);
    let w = wizard(&s, 0);
    let far = s.map.index(t(1, 40, 30)).unwrap();
    let seen = |s: &GameState, layer| s.map.fog(layer, 0, far) == Some(1);
    assert!(!seen(&s, FogLayer::Explored));
    transact(&mut s, |tx| {
        mysteries_rules_core::defense::cast_global(tx, w, "t:awareness", 0, 0)
    })
    .unwrap();
    assert!(seen(&s, FogLayer::Explored) && seen(&s, FogLayer::Visible));
    // The rival's seat sees nothing of it.
    assert_ne!(s.map.fog(FogLayer::Visible, 1, far), Some(1));
    let row = s.enchantments.iter().next().map(|(id, _)| *id).unwrap();
    cancel(&mut s, row);
    assert!(
        !seen(&s, FogLayer::Visible),
        "the sight goes with the enchantment"
    );
}

#[test]
fn life_force_tranquility_and_natures_wrath_check_a_rivals_spell_of_their_realms() {
    use mysteries_rules_core::defense::realm_counter;
    let mut s = game();
    rules(
        &mut s,
        &[
            ("t:life-force", &["global:lifeForce"]),
            ("t:tranquility", &["global:tranquility"]),
            ("t:wrath", &["global:natureWrath"]),
        ],
    );
    for (spell, realm) in [
        ("t:death-spell", "core:realm/death"),
        ("t:chaos-spell", "core:realm/chaos"),
        ("t:life-spell", "core:realm/life"),
    ] {
        s.ruleset_mut()
            .spell_realm_ids
            .insert(spell.into(), realm.into());
    }
    let (owner, rival) = (wizard(&s, 0), wizard(&s, 1));
    let check = |s: &mut GameState, caster: WizardId, spell: &str| {
        transact(s, |tx| {
            Ok::<_, Reject>(realm_counter(tx, caster, 100, spell, 1_000_000))
        })
        .unwrap()
        .0
    };
    assert_eq!(
        check(&mut s, rival, "t:death-spell"),
        None,
        "no counter yet"
    );
    let force = enchant(&mut s, "t:life-force", TargetRef::World, owner);
    assert_eq!(check(&mut s, rival, "t:death-spell"), Some(force));
    assert_eq!(check(&mut s, rival, "t:chaos-spell"), None);
    assert_eq!(
        check(&mut s, owner, "t:death-spell"),
        None,
        "its own caster"
    );
    let calm = enchant(&mut s, "t:tranquility", TargetRef::World, owner);
    assert_eq!(check(&mut s, rival, "t:chaos-spell"), Some(calm));
    cancel(&mut s, force);
    cancel(&mut s, calm);
    // Nature's Wrath is no dispel contest: it punishes (design, standard core spell rules).
    let wrath = enchant(&mut s, "t:wrath", TargetRef::World, owner);
    assert_eq!(check(&mut s, rival, "t:chaos-spell"), None);
    cancel(&mut s, wrath);
}

#[test]
fn natures_wrath_strikes_the_cities_of_a_rival_who_casts_chaos_or_death() {
    use mysteries_rules_core::overland_spells::natures_wrath;
    let mut s = game();
    rules(&mut s, &[("t:wrath", &["global:natureWrath"])]);
    for (spell, realm) in [
        ("t:death-spell", "core:realm/death"),
        ("t:life-spell", "core:realm/life"),
    ] {
        s.ruleset_mut()
            .spell_realm_ids
            .insert(spell.into(), realm.into());
    }
    let constants = &mut s.ruleset_mut().cast_constants;
    constants.insert("natureWrathKillPct".into(), 100);
    constants.insert("natureWrathBuildingPct".into(), 0);
    let (owner, rival) = (wizard(&s, 0), wizard(&s, 1));
    city(&mut s, 0, 9, 9, rival);
    let unit = spawn(&mut s, 1, 9, 9);
    let wrath = |s: &mut GameState, caster: WizardId, spell: &str| {
        transact(s, |tx| natures_wrath(tx, caster, spell)).unwrap();
    };
    wrath(&mut s, rival, "t:death-spell");
    assert!(s.units.contains(&UnitId(unit)), "no Nature's Wrath yet");
    enchant(&mut s, "t:wrath", TargetRef::World, owner);
    wrath(&mut s, rival, "t:life-spell");
    assert!(
        s.units.contains(&UnitId(unit)),
        "a Life spell is not punished"
    );
    wrath(&mut s, rival, "t:death-spell");
    assert!(!s.units.contains(&UnitId(unit)), "the city's unit dies");
}
