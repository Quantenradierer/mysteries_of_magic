//! Battlefields (T-088; CMB-12, CMB-14, CMB-20; AT-CMB-01, AT-CMB-13; design to design). A
//! city battle's field has a walled block when the city has the walls building. A defender on a
//! wall cell gets the wall bonus and every defender of a city battle the city bonus; a unit with
//! Wall Crusher breaches an adjacent wall on a 1d10 roll (50% in the test content). The dice are
//! replayed on the battle's combat stream, as the other combat tests do.
use crate::common::{act, profile, run, spawn, t};

use mysteries_combat::{figure_strike, succeeds, wound, Act, Cell};
use mysteries_core::battle::{CityBattle, COMBAT_STREAM};
use mysteries_core::debug::DebugOp;
use mysteries_core::ruleset::{CityKeys, Ruleset, UnitProfile};
use mysteries_core::state::{BattleKind, City, Components, GameState, SeatController, OWNER};
use mysteries_core::tx::transact;
use mysteries_core::{Command, EventKind, Reject};
use mysteries_map::path::CostTable;
use mysteries_map::MapState;
use mysteries_rules_core::abilities::WALL_CRUSHER_ID;
use mysteries_rules_core::combat::{
    city_battle_from_values, install_city_battles, MissingBattleConstant,
};
use mysteries_rules_core::setup::{BUILDINGS, UNIT_TYPE};
use mysteries_std::hash::stream_seed;
use mysteries_std::ids::{BattleId, SeatId, UnitId};
use mysteries_std::rng::Rng;
use mysteries_std::value::Value;

use std::collections::BTreeMap;

const PLAIN: u8 = 0;
const HILLS: u8 = 2;
const WALLS: &str = "test:building/city-walls";
const KNIGHT: &str = "test:unit/knight";

/// The test field: 21 × 22, a 4 × 4 city block at (5, 10) with walls on its edge.
fn block() -> CityBattle {
    CityBattle {
        block_x: 5,
        block_y: 10,
        block_size: 4,
        walls: WALLS.into(),
        wall_defence: 3,
        city_defence: 3,
        breach_pct: 50,
        breach_ranged_pct: 25,
    }
}

/// Two seats with a wizard each, the core rules and the city battle constants installed. Units
/// of the knight record have Wall Crusher.
fn game(seed: u64) -> GameState {
    let mut s = GameState::new_debug(seed, 60, 40);
    s.map = MapState::with_seats(s.map.planes.clone(), 2).unwrap();
    let mut costs = CostTable::default();
    costs.set("walking", PLAIN, 2);
    costs.set("walking", HILLS, 4);
    costs.set("flying", PLAIN, 2);
    costs.set("flying", HILLS, 4);
    *s.ruleset_mut() = Ruleset {
        move_costs: costs,
        max_stack: 9,
        vision_radius: 2,
        move_points: 60,
        battle_width: 21,
        battle_height: 22,
        combat_base_chance: 30,
        combat_min_chance: 10,
        city_keys: CityKeys {
            buildings: BUILDINGS.into(),
            ..Default::default()
        },
        unit_type_key: UNIT_TYPE.into(),
        ..Default::default()
    };
    s.ruleset_mut().unit_profiles.insert(
        KNIGHT.into(),
        UnitProfile {
            figures: 1,
            hits: 1,
            melee: 1,
            defence: 1,
            ..Default::default()
        },
    );
    s.ruleset_mut()
        .unit_abilities
        .insert(KNIGHT.into(), vec![WALL_CRUSHER_ID.into()]);
    mysteries_rules_core::install(&mut s);
    install_city_battles(&mut s, block());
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

/// A city at (x, y) owned by `owner`, with the listed buildings.
fn city(s: &mut GameState, x: u16, y: u16, owner: i64, buildings: &[&str]) {
    transact(s, |tx| {
        let mut c = Components::new();
        let list = buildings.iter().map(|b| Value::Text((*b).into())).collect();
        c.insert(BUILDINGS.into(), Value::List(list));
        c.insert(OWNER.into(), Value::Int(owner));
        Ok::<u32, Reject>(tx.create_city(City { x, y, c }))
    })
    .unwrap();
}

fn set_terrain(s: &mut GameState, x: u16, y: u16, terrain: u8) {
    run(
        s,
        0,
        Command::Debug {
            op: DebugOp::SetTerrain {
                x,
                y,
                terrain: u32::from(terrain),
            },
        },
    )
    .unwrap();
}

fn set_type(s: &mut GameState, unit: u32, record: &str) {
    run(
        s,
        0,
        Command::Debug {
            op: DebugOp::SetUnitType {
                unit,
                record: record.into(),
            },
        },
    )
    .unwrap();
}

/// A city battle at (8, 8), where seat 1 holds a city with `buildings` and one defender, and
/// seat 0's attacker walks in from (7, 8). Profiles and the attacker's record are set first, as a
/// battle copies them when it starts. Returns the attacker, the defender and the battle.
fn siege(s: &mut GameState, buildings: &[&str], attacker: Option<&str>) -> (u32, u32, BattleId) {
    city(s, 8, 8, 1, buildings);
    let a = spawn(s, 0, 7, 8);
    let d = spawn(s, 1, 8, 8);
    if let Some(record) = attacker {
        set_type(s, a, record);
    }
    profile(s, a, 6, 2, 3, 0);
    profile(s, d, 2, 6, 0, 2);
    let out = run(
        s,
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(7, 8), t(8, 8)],
        },
    )
    .unwrap();
    let battle = out
        .events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::BattleStarted { battle, .. } => Some(BattleId(battle)),
            _ => None,
        })
        .expect("an attack on a city starts a battle");
    (a, d, battle)
}

/// Cells from `from` to `to`: along x on the row of `from`, then along y (both ends included).
fn route(from: Cell, to: Cell) -> Vec<Cell> {
    let mut out = vec![from];
    let mut at = from;
    while at.x != to.x {
        at.x = if at.x < to.x { at.x + 1 } else { at.x - 1 };
        out.push(at);
    }
    while at.y != to.y {
        at.y = if at.y < to.y { at.y + 1 } else { at.y - 1 };
        out.push(at);
    }
    out
}

fn cell_of(s: &GameState, battle: BattleId, unit: u32) -> Cell {
    s.battles.get(&battle).unwrap().combatants[&UnitId(unit)].at
}

/// The defender walks to `to` and passes. The attacker, now acting, walks to (4, 10), beside the
/// wall corner (5, 10) of the block.
fn attacker_beside_the_wall(s: &mut GameState, battle: BattleId, a: u32, d: u32, to: Option<Cell>) {
    if let Some(to) = to {
        let path = route(cell_of(s, battle, d), to);
        act(s, 1, battle, Act::Move { unit: d, path }).unwrap();
    }
    act(s, 1, battle, Act::Done { unit: d }).unwrap();
    let path = route(cell_of(s, battle, a), Cell { x: 4, y: 10 });
    act(s, 0, battle, Act::Move { unit: a, path }).unwrap();
}

/// The combat stream of `battle`, replayed as the rules draw from it.
fn replay(s: &GameState, battle: BattleId) -> Rng {
    Rng::from_seed(stream_seed(
        s.meta().seed,
        COMBAT_STREAM,
        u64::from(battle.0),
    ))
}

fn walls_of(s: &GameState, battle: BattleId) -> Vec<Cell> {
    let f = &s.battles.get(&battle).unwrap().field;
    (0..f.height)
        .flat_map(|y| (0..f.width).map(move |x| Cell { x, y }))
        .filter(|c| f.wall_at(*c))
        .collect()
}

#[test]
fn a_walled_city_on_hills_fights_on_a_21_by_22_field_with_a_walled_4_by_4_block() {
    // AT-CMB-01: a walled city on hills.
    let mut s = game(7);
    set_terrain(&mut s, 8, 8, HILLS);
    let (_, _, battle) = siege(&mut s, &[WALLS], None);
    let b = s.battles.get(&battle).unwrap();
    assert_eq!(b.kind, BattleKind::City);
    assert_eq!((b.field.width, b.field.height), (21, 22));
    assert!(
        b.field.terrain.iter().all(|t| *t == HILLS),
        "hills everywhere"
    );
    let walls = walls_of(&s, battle);
    assert_eq!(walls.len(), 12, "the edge of a 4 × 4 block");
    assert!(walls.iter().all(|c| {
        (5..=8).contains(&c.x)
            && (10..=13).contains(&c.y)
            && (c.x == 5 || c.x == 8 || c.y == 10 || c.y == 13)
    }));
    assert!(!b.field.wall_at(Cell { x: 6, y: 11 }), "the inside is open");
}

#[test]
fn a_city_without_the_walls_building_has_no_walls() {
    let mut s = game(7);
    let (_, _, battle) = siege(&mut s, &[], None);
    assert!(walls_of(&s, battle).is_empty());
}

#[test]
fn a_defender_on_a_wall_cell_gets_the_wall_bonus() {
    // AT-CMB-13 (CMB-12): the wall cell gives +3.
    for seed in 1..=40u64 {
        let mut s = game(seed);
        let (a, d, battle) = siege(&mut s, &[WALLS], None);
        // Set a gate on the wall cell so the defender can walk through it (T-816a).
        transact(&mut s, |tx| {
            let b = tx.state().battles.get(&battle).unwrap();
            let mut field = b.field.clone();
            field.set_gate(Cell { x: 5, y: 10 }, true);
            mysteries_core::state::BattleWriter::new(tx, battle).set_field(field);
            Ok::<(), Reject>(())
        })
        .unwrap();
        attacker_beside_the_wall(&mut s, battle, a, d, Some(Cell { x: 5, y: 10 }));
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();

        // Six attacking figures (melee 3) strike the defender's defence 2 + 3;
        // the two defending figures strike back at the attacker's defence 0 with melee 0.
        let defence = 2 + 3;
        let mut rng = replay(&s, battle);
        let mut onto_target = 0u32;
        {
            let mut die = || rng.die(10);
            for _ in 0..6 {
                onto_target += figure_strike(3, defence, 30, 30, &mut die).damage();
            }
        }
        let mut onto_attacker = 0u32;
        {
            let mut die = || rng.die(10);
            for _ in 0..2 {
                onto_attacker += figure_strike(0, 0, 30, 30, &mut die).damage();
            }
        }
        let (mut af, mut aw) = (6u8, 0u8);
        let (mut df, mut dw) = (2u8, 0u8);
        wound(&mut af, &mut aw, 2, onto_attacker);
        wound(&mut df, &mut dw, 6, onto_target);
        let b = s.battles.get(&battle).unwrap();
        let state = |u: u32| {
            b.combatants
                .get(&UnitId(u))
                .map_or((0, 0), |c| (c.figures, c.wounds))
        };
        assert_eq!(
            (state(a), state(d)),
            ((af, aw), (df, dw)),
            "seed {seed}"
        );
    }
}

/// (CMB-12, AT-CMB-13): a walled defender meets `wallsFlyerBonus` (+1) instead of the
/// full +3 when the attacker flies, and the attacker itself gains no wall defence. Both sides
/// carry melee 3 and defence 2 here, so a leaked attacker bonus would show in the counter damage.
#[test]
fn a_walled_defender_gets_the_flyer_bonus_and_the_attacker_none_against_flying_attackers() {
    let mut differed_wall = false;
    let mut differed_buff = false;
    for seed in 1..=40u64 {
        let mut s = game(seed);
        s.ruleset_mut()
            .cast_constants
            .insert("wallsFlyerBonus".into(), 1);
        let (a, d, battle) = flyer_siege(&mut s);
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();

        // The defender's defence reads 2 + 1 (the flyer bonus, not the +3 wall) and the
        // attacker's stays at 2: the wall never buffs the attacker.
        let (af, aw, df, dw) = outcome(&s, battle, 3, 2);
        let b = s.battles.get(&battle).unwrap();
        let state = |u: u32| {
            b.combatants
                .get(&UnitId(u))
                .map_or((0, 0), |c| (c.figures, c.wounds))
        };
        assert_eq!(
            (state(a), state(d)),
            ((af, aw), (df, dw)),
            "seed {seed}: the defender meets +1, the attacker gains nothing"
        );
        // The two bugs this replaces: the defender keeping the full +3, and the attacker
        // gaining the +1 defence. Some seed must tell each apart.
        let (_, _, df3, dw3) = outcome(&s, battle, 5, 2);
        differed_wall |= (df, dw) != (df3, dw3);
        let (af0, aw0, _, _) = outcome(&s, battle, 3, 3);
        differed_buff |= (af, aw) != (af0, aw0);
    }
    assert!(
        differed_wall,
        "some seed tells the +1 flyer bonus from +3 apart"
    );
    assert!(
        differed_buff,
        "some seed tells an unbuffed attacker from a +1 one apart"
    );

    /// Replays the battle's dice: 6 attacker figures at melee 3 strike the wall defender's
    /// `wall_def`, then the defender's 2 figures at melee 3 strike the attacker's `att_def`.
    fn outcome(s: &GameState, battle: BattleId, wall_def: u8, att_def: u8) -> (u8, u8, u8, u8) {
        let mut rng = replay(s, battle);
        let mut onto_target = 0u32;
        {
            let mut die = || rng.die(10);
            for _ in 0..6 {
                onto_target += figure_strike(3, wall_def, 30, 30, &mut die).damage();
            }
        }
        let mut onto_attacker = 0u32;
        {
            let mut die = || rng.die(10);
            for _ in 0..2 {
                onto_attacker += figure_strike(3, att_def, 30, 30, &mut die).damage();
            }
        }
        let (mut af, mut aw) = (6u8, 0u8);
        let (mut df, mut dw) = (2u8, 0u8);
        wound(&mut af, &mut aw, 2, onto_attacker);
        wound(&mut df, &mut dw, 6, onto_target);
        (af, aw, df, dw)
    }
}

/// A siege where the attacker flies at the walled city; both sides have melee 3 and defence 2 so
/// the counter-attack reads the attacker's own defence.
fn flyer_siege(s: &mut GameState) -> (u32, u32, BattleId) {
    const FLYER: &str = "test:unit/flyer";
    s.ruleset_mut().unit_profiles.insert(
        FLYER.into(),
        UnitProfile {
            figures: 1,
            hits: 1,
            ..Default::default()
        },
    );
    s.ruleset_mut().unit_movement.insert(
        FLYER.into(),
        mysteries_core::ruleset::UnitMovement {
            profile: "flying".into(),
            capacity: 0,
            moves: None,
        },
    );
    city(s, 8, 8, 1, &[WALLS]);
    let a = spawn(s, 0, 7, 8);
    let d = spawn(s, 1, 8, 8);
    set_type(s, a, FLYER);
    profile(s, a, 6, 2, 3, 2);
    profile(s, d, 2, 6, 3, 2);
    let out = run(
        s,
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(7, 8), t(8, 8)],
        },
    )
    .unwrap();
    let battle = out
        .events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::BattleStarted { battle, .. } => Some(BattleId(battle)),
            _ => None,
        })
        .expect("an attack on a city starts a battle");
    // Set a gate on the wall cell so the defender can walk through it (T-816a).
    transact(s, |tx| {
        let b = tx.state().battles.get(&battle).unwrap();
        let mut field = b.field.clone();
        field.set_gate(Cell { x: 5, y: 10 }, true);
        mysteries_core::state::BattleWriter::new(tx, battle).set_field(field);
        Ok::<(), Reject>(())
    })
    .unwrap();
    attacker_beside_the_wall(s, battle, a, d, Some(Cell { x: 5, y: 10 }));
    (a, d, battle)
}

#[test]
fn a_breach_needs_the_wall_crusher_ability_and_a_standing_adjacent_wall() {
    let mut s = game(7);
    let (a, d, battle) = siege(&mut s, &[WALLS], None);
    attacker_beside_the_wall(&mut s, battle, a, d, None);
    assert_eq!(
        act(
            &mut s,
            0,
            battle,
            Act::Breach {
                unit: a,
                target: Cell { x: 5, y: 12 },
            },
        ),
        Err(Reject::OutOfRange),
        "(5, 12) is a standing wall two cells from (4, 10)"
    );
    assert_eq!(
        act(
            &mut s,
            0,
            battle,
            Act::Breach {
                unit: a,
                target: Cell { x: 4, y: 11 },
            },
        ),
        Err(Reject::NotAWall),
        "(4, 11) is adjacent to (4, 10) but has no standing wall"
    );
    assert_eq!(
        act(
            &mut s,
            0,
            battle,
            Act::Breach {
                unit: a,
                target: Cell { x: 5, y: 10 },
            },
        ),
        Err(Reject::CannotBreach(a)),
        "a unit with no record abilities cannot breach"
    );
}

#[test]
fn a_wall_crusher_breaches_the_wall_only_on_a_successful_roll_and_then_has_struck() {
    // AT-CMB-13: the breach roll is the battle's first draw, and succeeds at 50%.
    let mut s = game(7);
    let (a, d, battle) = siege(&mut s, &[WALLS], Some(KNIGHT));
    attacker_beside_the_wall(&mut s, battle, a, d, None);
    let mut rng = replay(&s, battle);
    let clears = succeeds(rng.die(10), 50);
    let target = Cell { x: 5, y: 10 };
    act(&mut s, 0, battle, Act::Breach { unit: a, target }).unwrap();
    assert_eq!(!walls_of(&s, battle).contains(&target), clears);
    assert_eq!(
        act(&mut s, 0, battle, Act::Breach { unit: a, target }),
        Err(Reject::AlreadyStruck(a)),
        "the breach used the unit's strike"
    );
}

#[test]
fn a_breach_clears_about_half_the_walls_it_attacks() {
    // AT-CMB-13: about 50% over many battles (200 seeds; the band is about four standard errors).
    let mut cleared = 0u32;
    for seed in 1..=200u64 {
        let mut s = game(seed);
        let (a, d, battle) = siege(&mut s, &[WALLS], Some(KNIGHT));
        attacker_beside_the_wall(&mut s, battle, a, d, None);
        act(
            &mut s,
            0,
            battle,
            Act::Breach {
                unit: a,
                target: Cell { x: 5, y: 10 },
            },
        )
        .unwrap();
        if !walls_of(&s, battle).contains(&Cell { x: 5, y: 10 }) {
            cleared += 1;
        }
    }
    assert!((60..=140).contains(&cleared), "cleared {cleared} of 200");
}

#[test]
fn the_city_battle_constants_come_from_rule_constants_and_refuse_a_missing_key() {
    let mut values: BTreeMap<String, i64> = [
        ("battleCityX", 5),
        ("battleCityY", 10),
        ("battleCitySize", 4),
        ("battleWallDefence", 3),
        ("battleCityDefence", 3),
        ("battleWallBreachPct", 50),
        ("battleWallBreachRangedPct", 25),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v))
    .collect();
    assert_eq!(city_battle_from_values(&values, WALLS.into()), Ok(block()));
    values.remove("battleWallBreachPct");
    assert_eq!(
        city_battle_from_values(&values, WALLS.into()),
        Err(MissingBattleConstant("battleWallBreachPct"))
    );
}

#[test]
fn a_ranged_act_needs_shots_and_an_enemy_target() {
    // CMB-09 (T-089): the unit has no shots (no `combat.ammo` component), so it cannot fire.
    let mut s = game(7);
    let (a, d, battle) = siege(&mut s, &[WALLS], None);
    attacker_beside_the_wall(&mut s, battle, a, d, None);
    assert_eq!(
        act(&mut s, 0, battle, Act::Ranged { unit: a, target: d }),
        Err(Reject::NoAmmo(a)),
        "a unit with no ammunition cannot shoot"
    );
}

// ---- T-812c: battle effects of city and global enchantments ----

use mysteries_core::state::{Enchantment, TargetRef};
use mysteries_rules_core::battle_enchant::{light, light_bonus, Light};
use mysteries_rules_core::enchant_effects::Catalogue;
use mysteries_std::ids::{CityId, EnchId, WizardId};

const ARCHER: &str = "test:unit/archer";
const LIFER: &str = "test:unit/life-creature";
const GHOST: &str = "test:unit/weapon-immune";

/// Records the effect strings of `records` as the ruleset's enchantment rules.
fn rules(s: &mut GameState, records: &[(&str, &[&str])]) {
    let table = records
        .iter()
        .map(|(r, e)| (r.to_string(), e.iter().map(|x| x.to_string()).collect()))
        .collect();
    s.ruleset_mut().enchant_rules = Catalogue::from_effects(&table).unwrap().into_rules();
}

fn enchant(s: &mut GameState, record: &str, target: TargetRef, caster: u32) -> EnchId {
    transact(s, |tx| {
        Ok::<EnchId, Reject>(tx.create_enchantment(Enchantment {
            target,
            caster: WizardId(caster),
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

/// Makes the Life creature record: one figure, one hit, of the Life realm.
fn life_creature(s: &mut GameState) {
    s.ruleset_mut().unit_profiles.insert(
        LIFER.into(),
        UnitProfile {
            figures: 1,
            hits: 1,
            ..Default::default()
        },
    );
    s.ruleset_mut()
        .unit_realms
        .insert(LIFER.into(), "core:realm/life".into());
}

/// An enchantment of `caster` on the only city of the game.
fn on_city(s: &mut GameState, record: &str, caster: u32) -> EnchId {
    let city = the_city(s);
    enchant(s, record, TargetRef::City(city), caster)
}

/// The only city of the game.
fn the_city(s: &GameState) -> CityId {
    *s.cities.iter().next().map(|(id, _)| id).unwrap()
}

/// A siege where the attacker stands beside the wall, adjacent to the defender on the wall.
fn at_the_wall(s: &mut GameState, attacker: Option<&str>) -> (u32, u32, BattleId) {
    let (a, d, battle) = siege(s, &[WALLS], attacker);
    // Set a gate on the wall cell so the defender can walk through it (T-816a).
    transact(s, |tx| {
        let b = tx.state().battles.get(&battle).unwrap();
        let mut field = b.field.clone();
        field.set_gate(Cell { x: 5, y: 10 }, true);
        mysteries_core::state::BattleWriter::new(tx, battle).set_field(field);
        Ok::<(), Reject>(())
    })
    .unwrap();
    attacker_beside_the_wall(s, battle, a, d, Some(Cell { x: 5, y: 10 }));
    (a, d, battle)
}

#[test]
fn flying_fortress_walls_the_city_block_against_walkers_but_not_flyers() {
    // design, standard: the floating city is walled all
    // round; strikes across its edge are not stopped.
    for (flying, record) in [(false, KNIGHT), (true, ARCHER)] {
        let mut s = game(7);
        s.ruleset_mut().unit_profiles.insert(
            ARCHER.into(),
            UnitProfile {
                figures: 1,
                hits: 1,
                ..Default::default()
            },
        );
        s.ruleset_mut().unit_movement.insert(
            ARCHER.into(),
            mysteries_core::ruleset::UnitMovement {
                profile: "flying".into(),
                capacity: 0,
                moves: None,
            },
        );
        rules(&mut s, &[("t:fortress", &["city:flying"])]);
        let (a, d, battle) = siege(&mut s, &[], Some(record));
        attacker_beside_the_wall(&mut s, battle, a, d, Some(Cell { x: 5, y: 10 }));
        let row = on_city(&mut s, "t:fortress", 2);
        let enter = Act::Move {
            unit: a,
            path: vec![Cell { x: 4, y: 10 }, Cell { x: 5, y: 11 }],
        };
        if flying {
            assert!(act(&mut s, 0, battle, enter).is_ok(), "a flyer enters");
        } else {
            assert_eq!(
                act(&mut s, 0, battle, enter.clone()),
                Err(Reject::PathBlocked(1))
            );
            assert!(
                act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).is_ok(),
                "a strike across the edge is not stopped"
            );
            cancel(&mut s, row);
        }
    }
}

/// Teleporting and Merging cross the Flying Fortress barrier like a flyer; a plain walker does not
/// (CMB-08, T-817a).
#[test]
fn teleporting_and_merging_units_cross_the_flying_fortress_edge() {
    use mysteries_rules_core::abilities::{MERGING_ID, TELEPORTING_ID};
    for (ability, crosses) in [
        (None, false),
        (Some(TELEPORTING_ID), true),
        (Some(MERGING_ID), true),
    ] {
        let mut s = game(7);
        if let Some(id) = ability {
            s.ruleset_mut()
                .unit_abilities
                .insert(KNIGHT.into(), vec![id.into()]);
        }
        rules(&mut s, &[("t:fortress", &["city:flying"])]);
        let (a, d, battle) = siege(&mut s, &[], Some(KNIGHT));
        attacker_beside_the_wall(&mut s, battle, a, d, Some(Cell { x: 5, y: 10 }));
        let _row = on_city(&mut s, "t:fortress", 2);
        let enter = Act::Move {
            unit: a,
            path: vec![Cell { x: 4, y: 10 }, Cell { x: 5, y: 11 }],
        };
        let result = act(&mut s, 0, battle, enter);
        assert_eq!(result.is_ok(), crosses, "{ability:?}");
    }
}

#[test]
fn a_wall_of_darkness_stops_shots_from_outside_the_city() {
    let mut s = game(7);
    s.ruleset_mut().unit_profiles.insert(
        ARCHER.into(),
        UnitProfile {
            figures: 1,
            hits: 1,
            ranged: 1,
            ammo: 8,
            ..Default::default()
        },
    );
    rules(&mut s, &[("t:dark-wall", &["city:darkWall"])]);
    let (a, d, battle) = at_the_wall(&mut s, Some(ARCHER));
    let row = on_city(&mut s, "t:dark-wall", 2);
    let shoot = |s: &mut GameState| act(s, 0, battle, Act::Ranged { unit: a, target: d });
    assert!(shoot(&mut s).is_err(), "attackers outside cannot shoot in");
    cancel(&mut s, row);
    assert!(shoot(&mut s).is_ok(), "the wall is gone");
}

#[test]
fn a_wall_of_fire_burns_a_unit_that_walks_into_the_city() {
    // design, standard: the burn comes with the step into the block.
    for on in [false, true] {
        let mut s = game(7);
        s.ruleset_mut().combat_base_chance = 100;
        s.ruleset_mut()
            .cast_constants
            .insert("enchantBattleFireWallStrength".into(), 1);
        rules(&mut s, &[("t:fire", &["city:fireWall"])]);
        let (a, d, battle) = siege(&mut s, &[], None);
        if on {
            on_city(&mut s, "t:fire", 2);
        }
        attacker_beside_the_wall(&mut s, battle, a, d, Some(Cell { x: 8, y: 13 }));
        let outside = s.battles.get(&battle).unwrap().combatants[&UnitId(a)];
        assert_eq!((outside.figures, outside.wounds), (6, 0), "no burn outside");
        let path = vec![Cell { x: 4, y: 10 }, Cell { x: 5, y: 10 }];
        act(&mut s, 0, battle, Act::Move { unit: a, path }).unwrap();
        let hurt = s.battles.get(&battle).unwrap().combatants[&UnitId(a)];
        assert_eq!(
            (hurt.figures, hurt.wounds) != (6, 0),
            on,
            "fire wall {on}: six figures at defence 0 take a hit each"
        );
    }
}

#[test]
fn true_light_darkness_and_eternal_night_move_life_and_death_creatures() {
    let mut s = game(7);
    life_creature(&mut s);
    rules(
        &mut s,
        &[
            ("t:heavenly", &["city:trueLight"]),
            ("t:shadow", &["city:darkness"]),
            ("t:night", &["global:eternalNight"]),
        ],
    );
    let (a, _d, battle) = siege(&mut s, &[], Some(LIFER));
    let bonus = |s: &GameState| (light(s, battle), light_bonus(s, battle, UnitId(a)));
    assert_eq!(bonus(&s), (Light::Normal, 0));
    let night = enchant(&mut s, "t:night", TargetRef::World, 2);
    assert_eq!(bonus(&s), (Light::Darkness, -1), "Eternal Night");
    let bright = on_city(&mut s, "t:heavenly", 1);
    assert_eq!(
        bonus(&s),
        (Light::TrueLight, 1),
        "True Light exempts the city"
    );
    cancel(&mut s, bright);
    cancel(&mut s, night);
    let dark = on_city(&mut s, "t:shadow", 2);
    assert_eq!(bonus(&s), (Light::Darkness, -1), "Cloud of Shadow");
    cancel(&mut s, dark);
    assert_eq!(bonus(&s), (Light::Normal, 0));
}

/// The light changes a melee outcome: a Life creature of melee 5 against defence 4 at a 100%
/// chance does 1 damage in plain light and 2 under True Light.
#[test]
fn true_light_adds_to_a_life_creatures_melee() {
    for (lit, left) in [(false, 2), (true, 1)] {
        let mut s = game(7);
        s.ruleset_mut().combat_base_chance = 100;
        life_creature(&mut s);
        rules(&mut s, &[("t:heavenly", &["city:trueLight"])]);
        let (a, d, battle) = siege(&mut s, &[], Some(LIFER));
        if lit {
            on_city(&mut s, "t:heavenly", 2);
        }
        let b = s.battles.get_mut(&battle).unwrap();
        for (unit, figures, melee, defence) in [(a, 1, 5, 0), (d, 3, 0, 4)] {
            let c = b.combatants.get_mut(&UnitId(unit)).unwrap();
            (c.figures, c.hits, c.melee, c.defence) = (figures, 1, melee, defence);
        }
        attacker_beside_the_wall(&mut s, battle, a, d, Some(Cell { x: 5, y: 10 }));
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        let figures = s.battles.get(&battle).unwrap().combatants[&UnitId(d)].figures;
        assert_eq!(figures, left, "lit {lit}");
    }
}

/// Holy Arms makes the owner's normal units magical against Weapon Immunity (T-812c).
#[test]
fn holy_arms_gives_a_magical_weapon_against_weapon_immunity() {
    use mysteries_rules_core::abilities::WEAPON_IMMUNITY_ID;
    for arms in [false, true] {
        let mut s = game(7);
        s.ruleset_mut().combat_base_chance = 100;
        s.ruleset_mut()
            .cast_constants
            .insert("weaponImmunityMinShields".into(), 10);
        s.ruleset_mut().unit_profiles.insert(
            GHOST.into(),
            UnitProfile {
                figures: 1,
                hits: 1,
                ..Default::default()
            },
        );
        s.ruleset_mut()
            .unit_abilities
            .insert(GHOST.into(), vec![WEAPON_IMMUNITY_ID.into()]);
        s.ruleset_mut().enchant_modifiers.insert(
            "core:spell/holy-weapon".into(),
            vec![mysteries_core::ruleset::EnchantBonus {
                stat: "toHit".into(),
                amount: 1,
            }],
        );
        rules(&mut s, &[("t:holy-arms", &["global:holyArms"])]);
        if arms {
            let owner = crate::common::wizard_of(&s, 0);
            enchant(&mut s, "t:holy-arms", TargetRef::World, owner.0);
        }
        let (a, d, battle) = siege(&mut s, &[], None);
        let b = s.battles.get_mut(&battle).unwrap();
        for (unit, figures, melee) in [(a, 1, 3), (d, 5, 0)] {
            let c = b.combatants.get_mut(&UnitId(unit)).unwrap();
            (c.figures, c.hits, c.melee, c.defence) = (figures, 1, melee, 0);
        }
        set_type(&mut s, d, GHOST);
        attacker_beside_the_wall(&mut s, battle, a, d, Some(Cell { x: 5, y: 10 }));
        act(&mut s, 0, battle, Act::Melee { unit: a, target: d }).unwrap();
        let figures = s.battles.get(&battle).unwrap().combatants[&UnitId(d)].figures;
        assert_eq!(figures, if arms { 2 } else { 5 }, "holy arms {arms}");
    }
}

#[test]
fn holy_arms_gives_hero_holy_weapon_overland_and_in_battle() {
    use mysteries_core::state::Unit;
    use mysteries_rules_core::battle_enchant::HOLY_ARMS_LABEL;
    use mysteries_rules_core::combat::{HERO, TO_HIT};
    use mysteries_rules_core::unit_numbers::unit_numbers;
    use mysteries_std::fixed::Fx;
    use mysteries_std::value::Value;

    let mut s = game(7);
    s.ruleset_mut().combat_base_chance = 30;
    s.ruleset_mut().enchant_modifiers.insert(
        "core:spell/holy-weapon".into(),
        vec![mysteries_core::ruleset::EnchantBonus {
            stat: "toHit".into(),
            amount: 1,
        }],
    );
    rules(&mut s, &[("t:holy-arms", &["global:holyArms"])]);
    let owner = crate::common::wizard_of(&s, 0);
    let hero = mysteries_core::tx::transact(&mut s, |tx| {
        let id = tx.create_unit(Unit {
            owner: Some(owner),
            x: 2,
            y: 2,
            moves_left: 2,
            c: [
                (
                    "core:component/unit-type".into(),
                    Value::Text("core:unit/gabriel".into()),
                ),
                (HERO.into(), Value::Int(1)),
                ("core:component/figures".into(), Value::Int(1)),
                ("core:component/hits".into(), Value::Int(12)),
                ("core:component/melee".into(), Value::Int(12)),
                ("core:component/defence".into(), Value::Int(7)),
            ]
            .into_iter()
            .collect(),
        });
        Ok(id)
    })
    .unwrap()
    .0;

    let has_holy_arms = |ctx: &mysteries_rules::StatCtx| -> bool {
        ctx.modifiers
            .iter()
            .any(|m| m.content == HOLY_ARMS_LABEL && m.operand == Fx::from_int(10))
    };
    let before = unit_numbers(&s, hero).expect("overland hero numbers");
    assert!(!has_holy_arms(before.context(TO_HIT).unwrap()));

    enchant(&mut s, "t:holy-arms", TargetRef::World, owner.0);
    let after_overland = unit_numbers(&s, hero).expect("overland hero numbers with holy arms");
    assert!(
        has_holy_arms(after_overland.context(TO_HIT).unwrap()),
        "overland hero to_hit must include HOLY_ARMS_LABEL +10"
    );

    // Also verify in tactical battle.
    let (a, _d, battle) = siege(&mut s, &[], None);
    let a_id = UnitId(a);
    mysteries_core::tx::transact(&mut s, |tx| {
        tx.update::<Unit, _>(&a_id, |u| {
            u.c.insert(HERO.into(), Value::Int(1));
        });
        Ok(())
    })
    .unwrap();
    let in_battle = unit_numbers(&s, a_id).expect("battle hero numbers");
    assert_eq!(
        mysteries_rules_core::battle_enchant::battle_of(&s, a_id),
        Some(battle)
    );
    assert!(
        has_holy_arms(in_battle.context(TO_HIT).unwrap()),
        "tactical battle hero to_hit must include HOLY_ARMS_LABEL +10"
    );
}

/// Charm of Life raises the owner's hits per figure by 25 percent, and by at least 1.
#[test]
fn charm_of_life_raises_hits_per_figure_in_battle() {
    let mut s = game(7);
    rules(&mut s, &[("t:charm", &["global:charmOfLife=25"])]);
    let wizard = crate::common::wizard_of(&s, 1);
    enchant(&mut s, "t:charm", TargetRef::World, wizard.0);
    let (a, d, battle) = siege(&mut s, &[WALLS], None);
    // The attacker (seat 0) has 2 hits and no charm; the defender has 6 and Charm of Life.
    let b = s.battles.get(&battle).unwrap();
    assert_eq!(b.combatants[&UnitId(a)].hits, 2);
    assert_eq!(
        b.combatants[&UnitId(d)].hits,
        7,
        "6 + 25 percent, rounded down"
    );
}

/// `legal_acts` lists a breach only for a unit with the Wall Crusher ability — the act
/// the core rules refuse without it — and never for anyone else.
#[test]
fn legal_acts_gate_breach_on_the_wall_crusher_ability() {
    let mut s = game(7);
    let (a, d, battle) = siege(&mut s, &[WALLS], None);
    attacker_beside_the_wall(&mut s, battle, a, d, None);
    let acts = mysteries_core::battle::legal_acts(&s, SeatId(0), battle);
    assert!(
        !acts.iter().any(|act| matches!(act, Act::Breach { .. })),
        "a unit without Wall Crusher lists a breach: {acts:?}"
    );
    let mut s = game(7);
    let (a, d, battle) = siege(&mut s, &[WALLS], Some(KNIGHT));
    attacker_beside_the_wall(&mut s, battle, a, d, None);
    let acts = mysteries_core::battle::legal_acts(&s, SeatId(0), battle);
    assert!(
        acts.iter().any(|act| matches!(act, Act::Breach { .. })),
        "a Wall Crusher beside a wall lists no breach: {acts:?}"
    );
}

#[test]
fn core_city_block_encloses_all_defender_deployment_slots() {
    let mut s = game(7);
    install_city_battles(
        &mut s,
        CityBattle {
            block_x: 8,
            block_y: 5,
            block_size: 6,
            ..block()
        },
    );
    let (_a, _d, battle) = siege(&mut s, &[WALLS], None);
    let b = s.battles.get(&battle).unwrap();
    for unit in &b.sides[0].units {
        let cell = b.combatants[unit].at;
        assert!(!b.field.wall_at(cell), "defender {unit:?} on wall {cell:?}");
        assert!(
            (9..=12).contains(&cell.x) && (6..=9).contains(&cell.y),
            "defender {unit:?} outside city block interior: {cell:?}"
        );
    }
    for unit in &b.sides[1].units {
        let cell = b.combatants[unit].at;
        assert!(
            cell.y >= 14,
            "attacker {unit:?} not outside city block: {cell:?}"
        );
    }
}

#[test]
fn warp_reality_gives_non_chaos_units_minus_20_to_hit_and_spares_chaos_creatures() {
    use mysteries_rules::Rules;
    use mysteries_rules_core::battle_enchant::{
        warp_reality_to_hit, WARP_REALITY_PENALTY, WARP_REALITY_SPELL,
    };
    use mysteries_rules_core::combat::{define_combat_stats, TO_HIT};
    use mysteries_rules_core::unit_numbers::unit_numbers;
    use mysteries_std::fixed::Rounding;

    const CHAOS_CREATURE: &str = "test:unit/chaos-creature";
    let mut s = game(7);
    life_creature(&mut s);
    s.ruleset_mut().unit_profiles.insert(
        CHAOS_CREATURE.into(),
        UnitProfile {
            figures: 1,
            hits: 1,
            melee: 4,
            ..Default::default()
        },
    );
    s.ruleset_mut()
        .unit_realms
        .insert(CHAOS_CREATURE.into(), "core:realm/chaos".into());

    let (a, d, battle) = siege(&mut s, &[], None);
    set_type(&mut s, d, CHAOS_CREATURE);
    let site = s.battles.get(&battle).unwrap().site;

    assert_eq!(warp_reality_to_hit(&s, battle, UnitId(a)), 0);
    assert_eq!(warp_reality_to_hit(&s, battle, UnitId(d)), 0);

    let row = enchant(&mut s, WARP_REALITY_SPELL, TargetRef::Tile(site), 0);
    assert_eq!(
        warp_reality_to_hit(&s, battle, UnitId(a)),
        WARP_REALITY_PENALTY
    );
    assert_eq!(warp_reality_to_hit(&s, battle, UnitId(d)), 0);

    let mut rules = Rules::new();
    define_combat_stats(&mut rules, 10).unwrap();
    let normal_hit = rules
        .stat(
            TO_HIT,
            unit_numbers(&s, UnitId(a))
                .unwrap()
                .context(TO_HIT)
                .unwrap(),
        )
        .to_int(Rounding::Trunc);
    let chaos_hit = rules
        .stat(
            TO_HIT,
            unit_numbers(&s, UnitId(d))
                .unwrap()
                .context(TO_HIT)
                .unwrap(),
        )
        .to_int(Rounding::Trunc);
    assert_eq!(normal_hit, 10, "base 30 - 20 warp reality = 10");
    assert_eq!(chaos_hit, 30, "chaos creature keeps base 30 to-hit");

    set_type(&mut s, a, LIFER);
    assert_eq!(
        warp_reality_to_hit(&s, battle, UnitId(a)),
        WARP_REALITY_PENALTY
    );

    cancel(&mut s, row);
    assert_eq!(warp_reality_to_hit(&s, battle, UnitId(a)), 0);
}
