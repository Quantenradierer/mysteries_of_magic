//! The neutral player's rules (T-064; AT-WLD-24, AT-WLD-25; WLD-39 to WLD-42, WLD-43 in part).
//! The phase runs as a `SysPhase` command, as the host runs it. The map is all land (terrain 0).

use std::collections::BTreeMap;

use mysteries_core::portal::CLEARED;
use mysteries_core::state::{
    City, Components, GameState, MetaWriter, RuleProfile, Site, Unit, Wizard, OWNER,
};
use mysteries_core::tx::transact;
use mysteries_core::{Command, CommandEnvelope, Tx};
use mysteries_rules_core::capacity::UnitCapacity;
use mysteries_rules_core::encounter::Creature;
use mysteries_rules_core::encounter_sites::REALM_KEY;
use mysteries_rules_core::experience::{unit_level, XpContent};
use mysteries_rules_core::neutral::{
    install_neutral_phase, NeutralConstants, NeutralContent, MONSTER_ACC, NEUTRAL, RAIDER_ACC,
};
use mysteries_rules_core::setup::{BUILDINGS, FORTRESS, POPULATION, UNIT_TYPE};
use mysteries_rules_core::site_mapgen::KIND_KEY;
use mysteries_std::ids::{SeatId, UnitId, WizardId};
use mysteries_std::value::Value;

const SPEARMAN: &str = "test:unit/spearman";
const SWORDSMAN: &str = "test:unit/swordsman";
const SHIP: &str = "test:unit/ship";
const GHOUL: &str = "test:unit/ghoul";
const WOLF: &str = "test:unit/wolf";
const LAIR: &str = "test:site/lair";
const NATURE: &str = "test:realm/nature";
const LIFE: &str = "test:realm/life";
const NORMAL: &str = "test:realm/normal";
const DEATH: &str = "test:realm/death";
const GRANARY: &str = "test:building/granary";

fn constants() -> BTreeMap<String, i64> {
    [
        ("neutralRaiderThreshold", 30),
        ("neutralRaiderFailMonsters", 15),
        ("neutralMonsterThreshold", 50),
        ("neutralMonsterStep", 5),
        ("neutralMonsterTurn", 50),
        ("neutralRaiderDivisor", 6),
        ("neutralUnitsPerRaider", 3),
        ("neutralBudgetDivisor", 5),
        ("neutralLunariusPlane", 1),
        ("neutralLunariusUntil", 200),
        ("neutralFortressRaidersNum", 2),
        ("neutralFortressRaidersDen", 3),
        ("neutralFortressMonstersNum", 1),
        ("neutralFortressMonstersDen", 2),
        ("neutralTries", 1000),
        ("neutralRaiderRecruitUntil", 40),
        ("neutralRaiderRegularUntil", 120),
        ("neutralRaiderVeteranUntil", 250),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v))
    .collect()
}

fn creature(id: &str, realm: &str, cost: u32) -> Creature {
    Creature {
        id: id.into(),
        realm: realm.into(),
        cost,
    }
}

/// Normal difficulty (index 2), as the acceptance tests name it.
fn content() -> NeutralContent {
    NeutralContent {
        constants: NeutralConstants::from_values(&constants()).unwrap(),
        difficulty: 2,
        ocean: 9,
        raider_excluded: vec![SHIP.into()],
        lair_kinds: vec![LAIR.into()],
        life_realm: LIFE.into(),
        normal_realm: NORMAL.into(),
        death_realm: DEATH.into(),
        units: vec![
            creature(SPEARMAN, NORMAL, 5),
            creature(SWORDSMAN, NORMAL, 6),
            creature(SHIP, NORMAL, 30),
            creature(GHOUL, DEATH, 3),
            creature(WOLF, NATURE, 3),
        ],
        support: [(GRANARY.to_string(), 2)].into_iter().collect(),
        unit_capacity: UnitCapacity {
            table_limit: 1000,
            refuse_human: 980,
            refuse_ai: 950,
        },
    }
}

/// A game with the base ruleset and the neutral phase, one human wizard (ID 1) and one AI wizard
/// (ID 2), on an all-land plane.
fn game() -> (GameState, WizardId, WizardId) {
    let mut s = GameState::new_debug(7, 60, 40);
    mysteries_rules_core::install(&mut s);
    install_neutral_phase(&mut s, content());
    walk_costs(&mut s, 2, 2);
    s.ruleset_mut().battle_width = 21;
    s.ruleset_mut().battle_height = 22;
    let (human, _) = transact(&mut s, |tx| {
        Ok(tx.create_wizard(wizard(0, RuleProfile::Human)))
    })
    .unwrap();
    let (ai, _) = transact(
        &mut s,
        |tx| Ok(tx.create_wizard(wizard(1, RuleProfile::Ai))),
    )
    .unwrap();
    (s, human, ai)
}

fn wizard(seat: u32, rule_profile: RuleProfile) -> Wizard {
    Wizard {
        gold: 0,
        power: 0,
        mana: 0,
        research: 0,
        skill_points: 0,
        split: Default::default(),
        seat: SeatId(seat),
        rule_profile,
        options: BTreeMap::new(),
        fame: 0,
        books: 0,
        realm_books: BTreeMap::new(),
        learnable: Default::default(),
        known: Default::default(),
        researching: None,
        research_spent: 0,
        offered: Default::default(),
        personality: None,
        relations: Default::default(),
        casting: None,
        cast_spent: 0,
    }
}

fn owned(owner: WizardId) -> Components {
    let mut c = Components::new();
    c.insert(OWNER.into(), Value::Int(i64::from(owner.0)));
    c
}

/// A city at (x, y); a neutral city when `owner` is `None`.
fn city(tx: &mut Tx, x: u16, y: u16, owner: Option<WizardId>, pop: i64, buildings: &[&str]) -> u32 {
    let mut c = owner.map(owned).unwrap_or_default();
    c.insert(POPULATION.into(), Value::Int(pop));
    c.insert(
        BUILDINGS.into(),
        Value::List(buildings.iter().map(|b| Value::Text((*b).into())).collect()),
    );
    c.insert(FORTRESS.into(), Value::Bool(false));
    tx.create_city(City { x, y, c })
}

fn unit(tx: &mut Tx, x: u16, y: u16, kind: &str) -> UnitId {
    let mut c = Components::new();
    c.insert(UNIT_TYPE.into(), Value::Text(kind.into()));
    tx.create_unit(Unit {
        x,
        y,
        c,
        owner: None,
        moves_left: 0,
    })
}

fn set_state(s: &mut GameState, turn: u32, raiders: i64, monsters: i64) {
    transact(s, |tx| {
        MetaWriter::new(tx, ()).set_turn(turn);
        let mut all = BTreeMap::new();
        all.insert(RAIDER_ACC.to_string(), raiders);
        all.insert(MONSTER_ACC.to_string(), monsters);
        MetaWriter::new(tx, ()).set_accumulators(all);
        Ok(())
    })
    .unwrap();
}

fn run_phase(s: &mut GameState) {
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::SysPhase {
            phase: NEUTRAL.into(),
            rule: NEUTRAL.into(),
        },
    };
    s.apply_envelope(&env).unwrap();
}

fn acc(s: &GameState, key: &str) -> i64 {
    s.meta().accumulators.get(key).copied().unwrap_or(0)
}

/// Owner-less units of a type on a square, as `(x, y)` pairs.
fn units_of(s: &GameState, kind: &str) -> Vec<(u16, u16)> {
    s.units
        .iter()
        .filter(|(_, u)| u.owner.is_none())
        .filter(|(_, u)| matches!(u.c.get(UNIT_TYPE), Some(Value::Text(t)) if t == kind))
        .map(|(_, u)| (u.x, u.y))
        .collect()
}

/// Spawned stacks walk one square after they appear (T-064a3), so a fresh stack is within two
/// squares of its spawn square.
fn near_spawn(a: (u16, u16), b: (u16, u16)) -> bool {
    a.0.abs_diff(b.0) <= 2 && a.1.abs_diff(b.1) <= 2
}

fn garrison_at(s: &GameState, x: u16, y: u16) -> usize {
    s.units
        .iter()
        .filter(|(_, u)| u.owner.is_none() && u.x == x && u.y == y)
        .count()
}

/// AT-WLD-24: Normal, turn 60, a neutral city with 6 units, raider accumulator 29: two raiders
/// next to the city; the garrison is unchanged.
#[test]
fn at_wld_24_raiders_leave_next_to_the_city_and_the_garrison_stays() {
    let (mut s, human, _) = game();
    transact(&mut s, |tx| {
        city(tx, 10, 10, None, 8, &[]);
        city(tx, 30, 10, Some(human), 3, &[]);
        for _ in 0..6 {
            unit(tx, 10, 10, SPEARMAN);
        }
        Ok(())
    })
    .unwrap();
    set_state(&mut s, 60, 29, 0);

    run_phase(&mut s);

    let raiders = units_of(&s, SPEARMAN);
    assert_eq!(raiders.len(), 8, "6 garrison units and 2 raiders");
    let fresh: Vec<_> = raiders.iter().filter(|p| **p != (10, 10)).collect();
    assert_eq!(fresh.len(), 2);
    assert!(fresh.iter().all(|p| near_spawn(**p, (10, 10))));
    assert_eq!(
        garrison_at(&s, 10, 10),
        6,
        "2 raiders take no garrison unit"
    );
    assert_eq!(acc(&s, RAIDER_ACC), 0, "the accumulator resets");
}

/// The unit level of each raider a raid at `turn` spawns (WLD-40): a neutral city with six
/// spearmen and raider accumulator 29, so the party is two raiders.
fn raider_levels_at(turn: u32) -> Vec<u8> {
    let (mut s, human, _) = game();
    transact(&mut s, |tx| {
        city(tx, 10, 10, None, 8, &[]);
        city(tx, 30, 10, Some(human), 3, &[]);
        for _ in 0..6 {
            unit(tx, 10, 10, SPEARMAN);
        }
        Ok(())
    })
    .unwrap();
    set_state(&mut s, turn, 29, 0);
    run_phase(&mut s);

    let xp = XpContent::new(
        &[
            ("xpRegular", 20),
            ("xpVeteran", 60),
            ("xpElite", 120),
            ("xpNormalCap", 120),
        ]
        .into_iter()
        .map(|(k, v)| (k.to_string(), v))
        .collect(),
    )
    .unwrap();
    let raiders: Vec<UnitId> = s
        .units
        .iter()
        .filter(|(_, u)| u.owner.is_none() && (u.x, u.y) != (10, 10))
        .map(|(id, _)| *id)
        .collect();
    assert_eq!(raiders.len(), 2);
    raiders
        .iter()
        .map(|id| unit_level(&xp, &s, *id).unwrap())
        .collect()
}

/// WLD-40: a raider's level follows the turn bands, Recruit to 40, Regular to 120, Veteran to 250,
/// Elite after; each band includes its end turn.
#[test]
fn raider_levels_follow_the_turn_bands() {
    for (turn, level) in [
        (1, 0),
        (40, 0),
        (41, 1),
        (120, 1),
        (121, 2),
        (250, 2),
        (251, 3),
    ] {
        assert_eq!(raider_levels_at(turn), vec![level, level], "turn {turn}");
    }
}

/// AT-WLD-25: at turn 49 a monster reset makes no stack; at turn 50 the same reset sends a stack
/// from the lair, next to it, with budget (1d3 + 1d3) × 50 / 5.
#[test]
fn at_wld_25_monsters_reset_at_49_and_come_from_a_lair_at_50() {
    let (mut s, human, _) = game();
    transact(&mut s, |tx| {
        city(tx, 40, 30, Some(human), 3, &[]);
        let mut c = Components::new();
        c.insert(KIND_KEY.into(), Value::Text(LAIR.into()));
        c.insert(REALM_KEY.into(), Value::Text(NATURE.into()));
        tx.create_site(Site {
            x: 20,
            y: 20,
            plane: 0,
            portal_to: None,
            c,
        })
        .unwrap();
        Ok(())
    })
    .unwrap();
    let before = s.units.iter().count();

    set_state(&mut s, 49, 0, 39);
    run_phase(&mut s);
    assert_eq!(acc(&s, MONSTER_ACC), 0, "the accumulator resets at 49");
    assert_eq!(s.units.iter().count(), before, "no stack before turn 50");

    set_state(&mut s, 50, 0, 39);
    run_phase(&mut s);
    assert_eq!(acc(&s, MONSTER_ACC), 0);
    let stack = units_of(&s, WOLF);
    assert!(!stack.is_empty(), "a stack leaves the lair");
    assert!(stack.iter().all(|p| near_spawn(*p, (20, 20))));
    assert!(stack.len() <= 9, "at most 9 units in a stack");
}

/// A raid with no raider-eligible unit fails: the monster accumulator gains 15 (WLD-40).
#[test]
fn a_failed_raid_adds_fifteen_to_the_monsters() {
    let (mut s, human, _) = game();
    transact(&mut s, |tx| {
        city(tx, 10, 10, None, 8, &[]);
        city(tx, 30, 10, Some(human), 3, &[]);
        unit(tx, 10, 10, SHIP);
        Ok(())
    })
    .unwrap();
    set_state(&mut s, 60, 29, 0);

    run_phase(&mut s);

    assert_eq!(units_of(&s, SHIP).len(), 1, "no ship leaves the city");
    let monsters = acc(&s, MONSTER_ACC);
    assert!(
        (16..=18).contains(&monsters),
        "15 plus a 1d3 gain, got {monsters}"
    );
}

/// A lair guarded by Life is never picked, and a cleared lair is never picked (WLD-41).
#[test]
fn life_guarded_and_cleared_lairs_send_nothing() {
    let (mut s, human, _) = game();
    transact(&mut s, |tx| {
        city(tx, 40, 30, Some(human), 3, &[]);
        let mut guarded = Components::new();
        guarded.insert(KIND_KEY.into(), Value::Text(LAIR.into()));
        guarded.insert(REALM_KEY.into(), Value::Text(LIFE.into()));
        tx.create_site(Site {
            x: 20,
            y: 20,
            plane: 0,
            portal_to: None,
            c: guarded,
        })
        .unwrap();
        let mut cleared = Components::new();
        cleared.insert(KIND_KEY.into(), Value::Text(LAIR.into()));
        cleared.insert(REALM_KEY.into(), Value::Text(NATURE.into()));
        cleared.insert(CLEARED.into(), Value::Bool(true));
        tx.create_site(Site {
            x: 50,
            y: 5,
            plane: 0,
            portal_to: None,
            c: cleared,
        })
        .unwrap();
        Ok(())
    })
    .unwrap();
    set_state(&mut s, 60, 0, 39);

    run_phase(&mut s);

    assert!(units_of(&s, WOLF).is_empty());
    assert!(units_of(&s, GHOUL).is_empty());
}

/// Garrison above population plus support is disbanded, cheapest unit first (WLD-43). The
/// granary adds 2 to the limit.
#[test]
fn the_garrison_is_disbanded_to_population_plus_support_cheapest_first() {
    let (mut s, _, _) = game();
    transact(&mut s, |tx| {
        city(tx, 10, 10, None, 2, &[GRANARY]);
        for _ in 0..3 {
            unit(tx, 10, 10, SPEARMAN);
        }
        for _ in 0..2 {
            unit(tx, 10, 10, SWORDSMAN);
        }
        Ok(())
    })
    .unwrap();
    set_state(&mut s, 10, 0, 0);

    run_phase(&mut s);

    assert_eq!(garrison_at(&s, 10, 10), 4, "population 2 plus granary 2");
    assert_eq!(
        units_of(&s, SPEARMAN).len(),
        2,
        "one spearman, the cheapest, leaves"
    );
    assert_eq!(units_of(&s, SWORDSMAN).len(), 2);
}

#[test]
fn missing_or_zero_constants_are_refused() {
    let mut values = constants();
    values.remove("neutralTries");
    assert!(NeutralConstants::from_values(&values).is_err());
    let mut values = constants();
    values.insert("neutralRaiderDivisor".into(), 0);
    assert!(NeutralConstants::from_values(&values).is_err());
}

#[test]
fn the_neutral_phase_is_registered_by_name() {
    let (s, _, _) = game();
    assert!(s.phase_rules().get(NEUTRAL).is_some());
}

/// T-064a3 (WLD-39, AI-04): a spawned stack walks one square per turn toward the nearest wizard's
/// city on its landmass, and stops next to it.
#[test]
fn a_stack_walks_toward_the_nearest_wizard_city_on_its_landmass() {
    let (mut s, human, _) = game();
    transact(&mut s, |tx| {
        city(tx, 20, 10, Some(human), 3, &[]);
        Ok(())
    })
    .unwrap();
    let stack = transact(&mut s, |tx| Ok(unit(tx, 10, 10, WOLF))).unwrap().0;
    set_state(&mut s, 5, 0, 0);
    run_phase(&mut s);
    let after = s.units.get(&stack).unwrap();
    assert!(
        after.x == 11 && (9..=11).contains(&after.y),
        "one square toward the city per turn, got ({}, {})",
        after.x,
        after.y
    );
}

/// design: a stack next to a wizard's city steps onto its square and fights the garrison there.
#[test]
fn a_stack_next_to_a_wizard_city_enters_it_and_a_battle_starts() {
    let (mut s, human, _) = game();
    transact(&mut s, |tx| {
        city(tx, 11, 10, Some(human), 3, &[]);
        owned_unit(tx, 11, 10, human);
        Ok(())
    })
    .unwrap();
    let walker = transact(&mut s, |tx| Ok(unit(tx, 10, 10, WOLF))).unwrap().0;
    set_state(&mut s, 5, 0, 0);
    run_phase(&mut s);
    assert_eq!(
        walker_at(&s, walker),
        (11, 10),
        "the walker enters the city square"
    );
    assert_eq!(
        s.battles.iter().count(),
        1,
        "a battle opens on the city square"
    );
}

/// design: a wizard's city with no garrison is entered without a battle.
#[test]
fn a_stack_enters_an_empty_wizard_city_without_a_battle() {
    let (mut s, human, _) = game();
    transact(&mut s, |tx| {
        city(tx, 11, 10, Some(human), 3, &[]);
        Ok(())
    })
    .unwrap();
    let walker = transact(&mut s, |tx| Ok(unit(tx, 10, 10, WOLF))).unwrap().0;
    set_state(&mut s, 5, 0, 0);
    run_phase(&mut s);
    assert_eq!(walker_at(&s, walker), (11, 10));
    assert_eq!(s.battles.iter().count(), 0);
}

/// design: a neutral stack next to a neutral city, or next to another neutral stack, starts no
/// battle.
#[test]
fn neutral_contact_starts_no_battle() {
    let (mut s, _, _) = game();
    transact(&mut s, |tx| {
        city(tx, 11, 10, None, 3, &[]);
        Ok(())
    })
    .unwrap();
    transact(&mut s, |tx| Ok(unit(tx, 11, 11, WOLF))).unwrap();
    let walker = transact(&mut s, |tx| Ok(unit(tx, 10, 10, WOLF))).unwrap().0;
    set_state(&mut s, 5, 0, 0);
    run_phase(&mut s);
    assert_eq!(
        s.battles.iter().count(),
        0,
        "no battle between neutral parties"
    );
    assert!(s.units.get(&walker).is_some());
}

/// Sets the walking profile's cost for every terrain to `cost` and the points a unit gets each
/// turn to `points` (half points, T-064a4).
fn walk_costs(s: &mut GameState, cost: u8, points: u16) {
    for terrain in 0..u8::MAX {
        s.ruleset_mut().move_costs.set("walking", terrain, cost);
    }
    s.ruleset_mut().move_points = points;
    s.ruleset_mut().max_stack = 9;
}

/// A unit of `owner` at (x, y), so it does not walk and counts toward a square's stack.
fn owned_unit(tx: &mut Tx, x: u16, y: u16, owner: WizardId) -> UnitId {
    let mut c = Components::new();
    c.insert(UNIT_TYPE.into(), Value::Text(WOLF.into()));
    tx.create_unit(Unit {
        x,
        y,
        c,
        owner: Some(owner),
        moves_left: 0,
    })
}

fn walker_at(s: &GameState, id: UnitId) -> (u16, u16) {
    let u = s.units.get(&id).unwrap();
    (u.x, u.y)
}

/// T-064a4 (WLD-39): a walker spends each terrain's cost from its points, so two-point terrain
/// gives one square a turn and one-point terrain gives two.
#[test]
fn terrain_cost_limits_the_walk() {
    let (mut s, human, _) = game();
    transact(&mut s, |tx| {
        city(tx, 20, 10, Some(human), 3, &[]);
        Ok(())
    })
    .unwrap();
    let stack = transact(&mut s, |tx| Ok(unit(tx, 10, 10, WOLF))).unwrap().0;
    walk_costs(&mut s, 1, 2);
    set_state(&mut s, 5, 0, 0);
    run_phase(&mut s);
    assert_eq!(
        walker_at(&s, stack).0,
        12,
        "two squares at cost 1 with 2 points"
    );

    walk_costs(&mut s, 3, 2);
    set_state(&mut s, 6, 0, 0);
    run_phase(&mut s);
    assert_eq!(
        walker_at(&s, stack).0,
        12,
        "a cost above the points left stops the walk"
    );
}

/// T-064a4 (WLD-39): a stack does not enter a square that already holds the stack cap, and goes
/// round it.
#[test]
fn the_stack_cap_is_enforced_on_entry() {
    let (mut s, human, _) = game();
    transact(&mut s, |tx| {
        city(tx, 20, 10, Some(human), 3, &[]);
        for _ in 0..9 {
            owned_unit(tx, 11, 10, human);
        }
        Ok(())
    })
    .unwrap();
    let stack = transact(&mut s, |tx| Ok(unit(tx, 10, 10, WOLF))).unwrap().0;
    walk_costs(&mut s, 2, 2);
    set_state(&mut s, 5, 0, 0);
    run_phase(&mut s);
    let (x, y) = walker_at(&s, stack);
    assert!(
        x == 11 && y != 10,
        "a full square is not entered; the walker goes round it, got ({x}, {y})"
    );
}

/// T-064a6 (WLD-39): a walker takes the cheaper route by terrain cost, not the shorter one by
/// steps. The direct route to the city runs over costly ground; a longer detour over cheap ground
/// costs less, so the walker goes round.
#[test]
fn a_walker_takes_the_cheaper_route_by_terrain_cost() {
    const COSTLY: u8 = 7;
    let (mut s, human, _) = game();
    transact(&mut s, |tx| {
        city(tx, 13, 10, Some(human), 3, &[]);
        Ok(())
    })
    .unwrap();
    let stack = transact(&mut s, |tx| Ok(unit(tx, 10, 10, WOLF))).unwrap().0;
    walk_costs(&mut s, 1, 100);
    s.ruleset_mut().move_costs.set("walking", COSTLY, 9);
    for (x, y) in [(11, 9), (11, 10), (11, 11), (12, 9), (12, 10)] {
        let at = mysteries_map::TileRef { plane: 0, x, y };
        let index = s.map.index(at).unwrap();
        s.map
            .write(mysteries_map::LayerKey::Terrain, index, u32::from(COSTLY))
            .unwrap();
    }
    set_state(&mut s, 5, 0, 0);
    run_phase(&mut s);
    assert_eq!(
        walker_at(&s, stack),
        (13, 10),
        "the walker takes the cheap route and enters the wizard's city square"
    );
}

/// T-299: a neutral walker that enters a wizard's city fights the garrison. Once the garrison's
/// side passes its turn, the neutral combat AI moves the walker toward the garrison and acts for
/// it, with no seat sending its acts.
#[test]
fn a_neutral_walker_moves_and_attacks_in_the_battle_it_starts() {
    use mysteries_combat::Act;
    use mysteries_core::EventKind;
    let (mut s, human, _) = game();
    let garrison = transact(&mut s, |tx| {
        city(tx, 11, 10, Some(human), 3, &[]);
        Ok(owned_unit(tx, 11, 10, human))
    })
    .unwrap()
    .0;
    let walker = transact(&mut s, |tx| Ok(unit(tx, 10, 10, WOLF))).unwrap().0;
    set_state(&mut s, 5, 0, 0);
    run_phase(&mut s);
    let battle = *s
        .battles
        .iter()
        .next()
        .expect("the walker opens a battle")
        .0;
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::BattleAct {
            battle: battle.0,
            act: Act::Done { unit: garrison.0 },
        },
    };
    let out = s
        .apply_envelope(&env)
        .expect("the garrison passes its turn");
    let acted = out
        .events
        .iter()
        .any(|e| matches!(e.kind, EventKind::BattleActed { unit, .. } if unit == walker.0));
    assert!(acted, "the neutral walker acts once the garrison is done");
}

#[test]
fn mysteries_991_site_guardians_stay_on_their_site() {
    use mysteries_core::state::Site;
    let (mut s, human, _) = game();
    let guardian = transact(&mut s, |tx| {
        city(tx, 12, 10, Some(human), 3, &[]);
        tx.create_site(Site {
            x: 10,
            y: 10,
            plane: 0,
            portal_to: None,
            c: Components::new(),
        })?;
        Ok(unit(tx, 10, 10, WOLF))
    })
    .unwrap()
    .0;
    set_state(&mut s, 1, 0, 0);
    run_phase(&mut s);
    assert_eq!(
        walker_at(&s, guardian),
        (10, 10),
        "guardians standing on a site must not walk toward wizard cities"
    );
}

#[test]
fn mysteries_992_neutral_walker_fights_wizard_unit_outside_city() {
    let (mut s, human, _) = game();
    transact(&mut s, |tx| {
        city(tx, 13, 10, Some(human), 3, &[]);
        owned_unit(tx, 11, 9, human);
        owned_unit(tx, 11, 10, human);
        owned_unit(tx, 11, 11, human);
        Ok(unit(tx, 10, 10, WOLF))
    })
    .unwrap();
    set_state(&mut s, 5, 0, 0);
    run_phase(&mut s);
    assert!(
        !s.battles.is_empty(),
        "a neutral walker stepping onto a wizard's unit starts a field battle"
    );
}
