//! T-126e6: the battle and site acceptance tests on the full Core content, through the
//! `Scenario` harness (`Scenario::with_content`, which builds the whole standard). Units
//! and terrain are Core records; a duel's figures are set by debug where the AT needs a sure
//! kill, as the mechanic-form tests do.

use mysteries_combat::{Act, Cell};
use mysteries_core::battle::{DEFENCE_KEY, FIGURES_KEY, HITS_KEY, MELEE_KEY};
use mysteries_core::debug::DebugOp;
use mysteries_core::{Command, EventKind};
use mysteries_map::TileRef;
use mysteries_rules_core::combat::EXPERIENCE;
use mysteries_scenarios::core_wizards::core_frozen;
use mysteries_scenarios::Scenario;
use mysteries_session::HostMsg;
use mysteries_std::ids::{BattleId, UnitId};
use mysteries_std::value::Value;

const SWORDSMEN: &str = "core:unit/human-swordsmen";
const SPEARMEN: &str = "core:unit/human-spearmen";
const GRASS: &str = "core:terrain/grassland";

fn t(x: u16, y: u16) -> TileRef {
    TileRef { plane: 0, x, y }
}

/// A scenario on the full Core content with `seats` human seats, grassland along row 5.
fn core_game(at: &'static str, seats: u8) -> Scenario {
    // A combatant carries its own record's allowance (), so a battle needs more than the
    // one-point default to cross the field in a phase: the mechanic tests give every record 60.
    core_game_with(at, seats, |st| {
        st.ruleset_mut().move_points = 60;
        for row in st.ruleset_mut().unit_movement.values_mut() {
            row.moves = Some(60);
        }
    })
}

/// Like `core_game`, with an edit of the start state (the ruleset, say) before the game opens.
fn core_game_with(
    at: &'static str,
    seats: u8,
    edit: fn(&mut mysteries_core::GameState),
) -> Scenario {
    let frozen = core_frozen();
    let mut s = Scenario::new(at);
    s.with_content(frozen.content().clone())
        .with_state_edit(edit)
        .hotseat(7, seats);
    let grass = s.terrain_code(GRASS);
    for x in 0..12 {
        s.set_terrain(0, x, 5, grass);
    }
    // Upkeep disbands units of a wizard with no gold (ECO-13), so every wizard starts rich.
    let wizards: Vec<u32> = s.state().wizards.iter().map(|(id, _)| id.0).collect();
    for wizard in wizards {
        s.give_gold(0, wizard, 10_000);
    }
    s
}

fn spawned(msg: &HostMsg) -> u32 {
    msg.events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::Spawned { unit, .. } => Some(unit),
            _ => None,
        })
        .expect("a spawn event")
}

fn battle_of(msg: &HostMsg) -> u32 {
    msg.events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::BattleStarted { battle, .. } => Some(battle),
            _ => None,
        })
        .expect("the move starts a battle")
}

/// Spawns a unit of `record` for `seat` at (x, 5).
fn spawn_typed(s: &mut Scenario, seat: u8, x: u16, record: &str) -> u32 {
    let unit = spawned(&s.submit(seat, Command::Spawn { x, y: 5 }));
    s.debug(
        seat,
        DebugOp::SetUnitType {
            unit,
            record: record.into(),
        },
    );
    unit
}

fn set_component(s: &mut Scenario, seat: u8, unit: u32, key: &str, value: i64) {
    s.debug(
        seat,
        DebugOp::SetUnitComponent {
            unit,
            key: key.into(),
            value,
        },
    );
}

/// Sets figures, hit points, melee and defence by debug (a battle copies them when it starts).
fn set_profile(s: &mut Scenario, seat: u8, unit: u32, p: (i64, i64, i64, i64)) {
    for (key, value) in [
        (FIGURES_KEY, p.0),
        (HITS_KEY, p.1),
        (MELEE_KEY, p.2),
        (DEFENCE_KEY, p.3),
    ] {
        set_component(s, seat, unit, key, value);
    }
}

/// Seat 0's attacker next to seat 1's defender, both Core units; the attack is the first move
/// of the next turn. Returns the battle once the attacker has moved in.
fn duel(s: &mut Scenario, attacker: (i64, i64, i64, i64)) -> (u32, u32, u32) {
    let a = spawn_typed(s, 0, 4, SWORDSMEN);
    set_profile(s, 0, a, attacker);
    s.ready(0);
    let d = spawn_typed(s, 1, 5, SPEARMEN);
    set_profile(s, 1, d, (1, 1, 0, 0));
    s.ready(1);
    s.end_of_turn();
    let msg = s.submit(
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(4, 5), t(5, 5)],
        },
    );
    (a, d, battle_of(&msg))
}

fn walk_below(s: &Scenario, battle: u32, a: u32, d: u32) -> Vec<Cell> {
    let combatants = &s
        .state()
        .battles
        .get(&BattleId(battle))
        .expect("a battle")
        .combatants;
    let from = combatants[&UnitId(a)].at;
    let target = combatants[&UnitId(d)].at;
    let to = Cell {
        x: target.x,
        y: target.y + 1,
    };
    let mut path = vec![from];
    let mut here = from;
    while here.y != to.y {
        here.y = if here.y < to.y {
            here.y + 1
        } else {
            here.y - 1
        };
        path.push(here);
    }
    while here.x != to.x {
        here.x = if here.x < to.x {
            here.x + 1
        } else {
            here.x - 1
        };
        path.push(here);
    }
    path
}

/// The defender hands over, the attacker walks next to it and strikes: the battle ends.
fn finish_duel(s: &mut Scenario, battle: u32, a: u32, d: u32) -> HostMsg {
    s.submit(
        1,
        Command::BattleAct {
            battle,
            act: Act::Done { unit: d },
        },
    );
    let path = walk_below(s, battle, a, d);
    s.submit(
        0,
        Command::BattleAct {
            battle,
            act: Act::Move { unit: a, path },
        },
    );
    s.submit(
        0,
        Command::BattleAct {
            battle,
            act: Act::Melee { unit: a, target: d },
        },
    )
}

fn xp_of(s: &Scenario, unit: u32) -> Option<Value> {
    s.state()
        .units
        .get(&UnitId(unit))
        .and_then(|u| u.c.get(EXPERIENCE))
        .cloned()
}

/// AT-UNT-08: moving into an enemy stack starts a combat.
#[test]
fn at_unt_08_core_stack_moves_into_an_enemy_stack_and_combat_starts() {
    let mut s = core_game("AT-UNT-08", 2);
    let (_a, _d, battle) = duel(&mut s, (1, 1, 5, 0));
    assert!(s.state().battles.contains(&BattleId(battle)));
}

/// AT-UNT-04: a battle awards 2 XP per kill but holds a normal unit at the cap of 120.
#[test]
fn at_unt_04_core_battle_experience_stops_at_the_normal_cap() {
    let mut s = core_game("AT-UNT-04", 2);
    let (a, d, battle) = duel(&mut s, (1, 1, 90, 0));
    // 119 + 2 would pass the cap; the unit leaves the battle at 120.
    set_component(&mut s, 0, a, EXPERIENCE, 119);
    let msg = finish_duel(&mut s, battle, a, d);
    assert!(msg
        .events
        .iter()
        .any(|e| matches!(e.kind, EventKind::BattleEnded { .. })));
    assert_eq!(
        xp_of(&s, a),
        Some(Value::Int(120)),
        "119 + 2 is held at 120"
    );
}

/// AT-UNT-04: a normal unit with 119 XP is Elite at 120 after a turn end, and stops there; with
/// Tactician and Crusade its level shows Champion.
#[test]
fn at_unt_04_core_119_xp_is_elite_at_120_and_commander_plus_crusade_make_a_champion() {
    use mysteries_core::state::{Components, Unit};
    use mysteries_core::tx::transact;
    use mysteries_rules_core::abilities::{CRUSADE_ID, COMMANDER_ID};
    use mysteries_rules_core::experience::{unit_level, XpContent, ABILITIES};
    use mysteries_std::ids::WizardId;

    let frozen = core_frozen();
    let mut s = Scenario::new("AT-UNT-04");
    s.with_content(frozen.content().clone())
        .with_state_edit(|st| {
            // Two units for the first wizard, which `hotseat` creates after this edit.
            transact(st, |tx| {
                for abilities in [false, true] {
                    let mut c = Components::new();
                    c.insert(EXPERIENCE.into(), Value::Int(119));
                    if abilities {
                        c.insert(
                            ABILITIES.into(),
                            Value::List(vec![
                                Value::Text(COMMANDER_ID.into()),
                                Value::Text(CRUSADE_ID.into()),
                            ]),
                        );
                    }
                    tx.create_unit(Unit {
                        x: 3,
                        y: 3,
                        c,
                        // IDs are shared: the two units take 1 and 2, so the wizard is 3.
                        owner: Some(WizardId(3)),
                        moves_left: 2,
                    });
                }
                Ok::<_, mysteries_core::Reject>(())
            })
            .expect("the units are created");
        })
        .hotseat(7, 1);
    s.give_gold(0, 3, 10_000);
    let xp = XpContent::new(&core_values(&s)).expect("the Core xp content");
    s.ready(0).end_of_turn();
    let (plain, lord) = (UnitId(1), UnitId(2));
    assert_eq!(
        xp_of(&s, 1),
        Some(Value::Int(120)),
        "119 + 1 reaches the cap"
    );
    assert_eq!(unit_level(&xp, s.state(), plain), Some(3), "Elite at 120");
    s.ready(0).end_of_turn();
    s.ready(0).end_of_turn();
    assert_eq!(xp_of(&s, 1), Some(Value::Int(120)), "XP stops at 120");
    assert_eq!(
        unit_level(&xp, s.state(), lord),
        Some(5),
        "Elite plus Tactician and Crusade is Champion"
    );
}

fn core_values(s: &Scenario) -> std::collections::BTreeMap<String, i64> {
    let mut out = std::collections::BTreeMap::new();
    for entry in s.content().entries() {
        if let mysteries_modhost::content::Record::RuleConstants(r) = &entry.record {
            out.extend(r.values.clone());
        }
    }
    out
}

fn tile_of(s: &Scenario, unit: u32) -> (u16, u16) {
    let u = s.state().units.get(&UnitId(unit)).expect("a unit");
    (u.x, u.y)
}

/// AT-UNT-07: Move, Go To, Patrol, Wait, Done, Sentry and Disband on Core units, each accepted
/// and carried out; an illegal path is refused.
#[test]
fn at_unt_07_core_orders_are_accepted_and_executed() {
    use mysteries_core::units::{self, Order};

    // Core units have one move point: a step a turn.
    let mut s = core_game_with("AT-UNT-07", 1, |_| {});
    let walker = spawn_typed(&mut s, 0, 1, SWORDSMEN);
    let sentry = spawn_typed(&mut s, 0, 6, SWORDSMEN);
    let waiter = spawn_typed(&mut s, 0, 7, SWORDSMEN);
    let idler = spawn_typed(&mut s, 0, 8, SWORDSMEN);
    let patroller = spawn_typed(&mut s, 0, 9, SWORDSMEN);
    let doomed = spawn_typed(&mut s, 0, 10, SWORDSMEN);
    let order = |units: Vec<u32>, order: Order| Command::UnitOrder { units, order };
    s.expect_refused(
        0,
        order(
            vec![walker],
            Order::GoTo {
                path: vec![t(1, 5), t(3, 5)],
            },
        ),
    );
    s.submit(
        0,
        order(
            vec![walker],
            Order::GoTo {
                path: vec![t(1, 5), t(2, 5), t(3, 5), t(4, 5)],
            },
        ),
    );
    s.submit(0, order(vec![sentry], Order::Sentry));
    s.submit(0, order(vec![waiter], Order::Wait));
    s.submit(0, order(vec![idler], Order::Done));
    s.submit(0, order(vec![patroller], Order::Patrol));
    s.submit(
        0,
        Command::UnitDisband {
            units: vec![doomed],
        },
    );
    assert!(
        s.state().units.get(&UnitId(doomed)).is_none(),
        "Disband removes the unit"
    );
    // Move: one step costs the whole point.
    s.submit(
        0,
        Command::UnitMove {
            units: vec![sentry],
            path: vec![t(6, 5), t(7, 5)],
        },
    );
    assert_eq!(tile_of(&s, sentry), (7, 5), "Move walks the stack");
    s.ready(0).end_of_turn();
    assert_eq!(tile_of(&s, walker), (2, 5), "the Go To walks a step a turn");
    assert!(units::standing_order(s.state(), UnitId(walker)).is_some());
    assert!(
        units::turn_order(s.state(), UnitId(waiter)).is_none()
            && units::turn_order(s.state(), UnitId(idler)).is_none(),
        "Wait and Done last one turn"
    );
    assert_eq!(
        units::standing_order(s.state(), UnitId(patroller)),
        Some(Order::Patrol),
        "Patrol stays until it is changed"
    );
    s.ready(0).end_of_turn();
    s.ready(0).end_of_turn();
    assert_eq!(
        tile_of(&s, walker),
        (4, 5),
        "the Go To ends at its last tile"
    );
    assert!(units::standing_order(s.state(), UnitId(walker)).is_none());
}

/// AT-UNT-07: Build Road and Purify are open to units with the Construction and Purify abilities
/// and refused to the rest; Build Outpost founds a city with a Settlers unit.
#[test]
fn at_unt_07_core_build_road_purify_and_build_outpost() {
    use mysteries_core::units::Order;

    let mut s = core_game_with("AT-UNT-07", 1, |_| {});
    let engineers = spawn_typed(&mut s, 0, 2, "core:unit/orcs-engineers");
    let swordsmen = spawn_typed(&mut s, 0, 3, SWORDSMEN);
    let settlers = spawn_typed(&mut s, 0, 8, "core:unit/human-settlers");
    s.expect_refused(
        0,
        Command::UnitOrder {
            units: vec![swordsmen],
            order: Order::BuildRoad,
        },
    );
    s.expect_refused(
        0,
        Command::UnitOrder {
            units: vec![engineers],
            order: Order::Purify,
        },
    );
    s.submit(
        0,
        Command::UnitOrder {
            units: vec![engineers],
            order: Order::BuildRoad,
        },
    );
    // The Core grassland road takes two turns of work (TRN-02), so the order completes across
    // turns without re-issuing it.
    for _ in 0..2 {
        s.ready(0).end_of_turn();
    }
    let tile = s.state().map.index(t(2, 5)).expect("on the map");
    assert!(
        s.state()
            .map
            .get(mysteries_map::LayerKey::Flags, tile)
            .unwrap()
            & u32::from(mysteries_map::flag::ROAD)
            != 0,
        "the engineers' Build Road leaves a road on their tile"
    );
    s.submit(0, Command::UnitFoundCity { unit: settlers });
    assert!(
        s.state().units.get(&UnitId(settlers)).is_none(),
        "Build Outpost uses the settlers up"
    );
    assert_eq!(s.state().cities.iter().count(), 1, "and founds an outpost");
}

/// AT-UNT-08: moving into an enemy city with a garrison starts a combat.
#[test]
fn at_unt_08_core_stack_moves_into_an_enemy_city_and_combat_starts() {
    use mysteries_core::state::{City, Components, Unit, OWNER};
    use mysteries_core::tx::transact;
    use mysteries_rules_core::setup::{BUILDINGS, FARMERS, POPULATION, UNIT_TYPE};
    use mysteries_std::ids::WizardId;

    let mut s = core_game_with("AT-UNT-08", 2, |st| {
        st.ruleset_mut().move_points = 60;
        for row in st.ruleset_mut().unit_movement.values_mut() {
            row.moves = Some(60);
        }
        // The city (ID 1) and its garrison (ID 2) come before the two wizards (3 and 4); seat 1's
        // wizard owns them.
        transact(st, |tx| {
            let mut cc = Components::new();
            cc.insert(OWNER.into(), Value::Int(4));
            cc.insert(POPULATION.into(), Value::Int(5));
            cc.insert(FARMERS.into(), Value::Int(3));
            cc.insert(BUILDINGS.into(), Value::List(vec![]));
            tx.create_city(City { x: 5, y: 5, c: cc });
            let mut uc = Components::new();
            uc.insert(UNIT_TYPE.into(), Value::Text(SPEARMEN.into()));
            tx.create_unit(Unit {
                x: 5,
                y: 5,
                c: uc,
                owner: Some(WizardId(4)),
                moves_left: 2,
            });
            Ok::<_, mysteries_core::Reject>(())
        })
        .expect("the city is created");
    });
    let a = spawn_typed(&mut s, 0, 4, SWORDSMEN);
    s.ready(0);
    s.ready(1);
    s.end_of_turn();
    let msg = s.submit(
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(4, 5), t(5, 5)],
        },
    );
    assert!(
        battle_of(&msg) > 0,
        "moving into the enemy city starts a battle"
    );
}

/// The tile of the Core lair the site scenarios attack.
const LAIR_TILE: (u16, u16) = (5, 5);

/// Places a Core strong lair on (5, 5) with its guardians, cuts them to one guardian with one hit
/// point (the record keeps what was drawn; the fight is then one strike), and gives the ruleset the
/// item rules built from the Core item types.
fn place_lair(st: &mut mysteries_core::GameState, treasure: Option<i64>) {
    place_site(st, "core:site/lair-strong", treasure);
}

/// Places a Core site of `kind` (a lair or a node) with the guardians cut down to one.
fn place_site(st: &mut mysteries_core::GameState, kind: &str, treasure: Option<i64>) {
    use mysteries_core::state::{Components, Site, Unit, UnitWriter};
    use mysteries_core::tx::transact;
    use mysteries_persist::setup::guardian_tables;
    use mysteries_rules_core::encounter_sites::{self, TREASURE_KEY};
    use mysteries_rules_core::site_mapgen::KIND_KEY;

    let kind = kind.to_string();
    let is_lair = kind.contains("lair");
    let frozen = core_frozen();
    let content = frozen.content();
    st.ruleset_mut().move_points = 60;
    for row in st.ruleset_mut().unit_movement.values_mut() {
        row.moves = Some(60);
    }
    st.ruleset_mut().items = Some(core_item_rules(content, 4));
    let tables = guardian_tables(content, 4);
    let tile = t(LAIR_TILE.0, LAIR_TILE.1);
    transact(st, |tx| {
        let mut c = Components::new();
        c.insert(KIND_KEY.into(), Value::Text(kind.clone()));
        let id = tx.create_site(Site {
            x: tile.x,
            y: tile.y,
            plane: 0,
            portal_to: None,
            c,
        })?;
        let lair_type = encounter_sites::LairTypeSpec {
            id: "core:lair/monster-lair".into(),
            realms: vec![("core:realm/nature".into(), 4)],
            book_realm: None,
        };
        let lair = is_lair.then_some(&lair_type);
        encounter_sites::place(tx, &tables, &kind, lair, id, tile, false)
            .map_err(|_| mysteries_core::Reject::OutOfBounds)?;
        if let Some(worth) = treasure {
            let mut reward = std::collections::BTreeMap::new();
            reward.insert("kind".to_string(), Value::Text("item".into()));
            reward.insert("amount".to_string(), Value::Int(worth));
            tx.update::<Site, _>(&id, |site| {
                site.c
                    .insert(TREASURE_KEY.into(), Value::List(vec![Value::Map(reward)]));
            });
        }
        Ok(())
    })
    .expect("the lair is placed");
    // Cut the guardians down in a second step, once the placement is in the state.
    let guards: Vec<UnitId> = st
        .units
        .iter()
        .filter(|(_, u)| u.owner.is_none() && (u.x, u.y) == (tile.x, tile.y))
        .map(|(id, _)| *id)
        .collect();
    assert!(!guards.is_empty(), "placement put guardians on the lair");
    let unit_type_key = st.ruleset().unit_type_key.clone();
    transact(st, |tx| {
        for id in &guards[1..] {
            tx.remove::<Unit>(id);
        }
        let mut w = UnitWriter::new(tx, guards[0]);
        for (key, value) in [
            (FIGURES_KEY, 1),
            (HITS_KEY, 1),
            (MELEE_KEY, 0),
            (DEFENCE_KEY, 0),
        ] {
            w.set_component(key.into(), Value::Int(value));
        }
        // Strip abilities so the guardian is always a plain ground target (T-817a combat
        // logic blocks melee on flyers and ranged on invisible units).
        w.set_component("abilities".into(), Value::List(vec![]));
        // Also set the unit type to a ground unit so the guardian is never a flyer (CMB-07, T-817a).
        w.set_component(
            unit_type_key.as_str().into(),
            Value::Text("core:unit/human-swordsmen".into()),
        );
        Ok::<_, mysteries_core::Reject>(())
    })
    .expect("the guardians are cut down");
}

/// The item rules of the Core content: the vault of four and each item type as a prefab at its
/// base cost (the Core content has no premade relic list yet).
fn core_item_rules(
    content: &mysteries_modhost::Content,
    cap: u32,
) -> mysteries_core::items::ItemRules {
    use mysteries_core::items::{ItemRules, PrefabItem};
    use mysteries_modhost::content::Record;
    let mut slot_of = std::collections::BTreeMap::new();
    let mut prefabs = Vec::new();
    for entry in content.entries() {
        if let Record::ItemType(item) = &entry.record {
            slot_of.insert(item.id.clone(), item.slot.clone());
            prefabs.push(PrefabItem {
                record: item.id.clone(),
                powers: vec![],
                value: item.base_cost,
                books: Default::default(),
                ..Default::default()
            });
        }
    }
    ItemRules {
        vault_cap: cap,
        anvil_pct: 50,
        send_mana: 20,
        slot_of,
        hero_slots: Default::default(),
        prefabs,
    }
}

fn decision_of(msg: &HostMsg) -> u32 {
    msg.events
        .iter()
        .find_map(|e| match &e.kind {
            EventKind::DecisionRequired { decision, kind, .. }
                if kind == mysteries_core::encounter::ENCOUNTER_KIND =>
            {
                Some(*decision)
            }
            _ => None,
        })
        .expect("a move onto guardians opens the enter prompt")
}

/// Walks seat 0's strong attacker onto the lair and answers the prompt; returns the message of the
/// answer, which carries the battle.
#[expect(dead_code, reason = "used by the AT-ITM-04 test")]
fn enter_lair(s: &mut Scenario) -> (u32, HostMsg, HostMsg) {
    use mysteries_core::encounter::YES;
    let a = spawn_typed(s, 0, 4, SWORDSMEN);
    set_profile(s, 0, a, (1, 1, 90, 0));
    let prompt = s.submit(
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(4, 5), t(LAIR_TILE.0, LAIR_TILE.1)],
        },
    );
    let decision = decision_of(&prompt);
    let answer = s.submit(
        0,
        Command::Decide {
            decision,
            option: YES.into(),
        },
    );
    (a, prompt, answer)
}

/// AT-UNT-08: moving onto a lair asks first; no cancels, yes starts the combat.
#[test]
fn at_unt_08_core_stack_moves_into_a_lair_and_combat_starts_after_confirmation() {
    use mysteries_core::encounter::NO;
    let mut s = core_game_with("AT-UNT-08", 1, |st| place_lair(st, None));
    let a = spawn_typed(&mut s, 0, 4, SWORDSMEN);
    let prompt = s.submit(
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(4, 5), t(LAIR_TILE.0, LAIR_TILE.1)],
        },
    );
    assert!(
        !prompt
            .events
            .iter()
            .any(|e| matches!(e.kind, EventKind::BattleStarted { .. })),
        "no battle before the answer"
    );
    let decision = decision_of(&prompt);
    let no = s.submit(
        0,
        Command::Decide {
            decision,
            option: NO.into(),
        },
    );
    assert!(!no
        .events
        .iter()
        .any(|e| matches!(e.kind, EventKind::BattleStarted { .. })));
    assert_eq!(tile_of(&s, a), (4, 5), "no leaves the stack where it stood");
    let (_, _, answer) = enter_lair_again(&mut s, a);
    assert!(battle_of(&answer) > 0, "yes starts the battle");
}

fn enter_lair_again(s: &mut Scenario, a: u32) -> (u32, HostMsg, HostMsg) {
    use mysteries_core::encounter::YES;
    let prompt = s.submit(
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(4, 5), t(LAIR_TILE.0, LAIR_TILE.1)],
        },
    );
    let decision = decision_of(&prompt);
    let answer = s.submit(
        0,
        Command::Decide {
            decision,
            option: YES.into(),
        },
    );
    (a, prompt, answer)
}

/// AT-ITM-04: clearing a lair with an item reward puts the item in the vault.
#[test]
fn at_itm_04_core_a_cleared_lair_puts_its_item_in_the_vault() {
    use mysteries_core::encounter::YES;
    let mut s = core_game_with("AT-ITM-04", 1, |st| place_lair(st, Some(500)));
    // Bowmen: the lair guardian can be a flyer (CMB-07, T-817a), which only ranged units can
    // strike, and bowmen have ammo.
    let a = spawn_typed(&mut s, 0, 4, "core:unit/human-bowmen");
    set_profile(&mut s, 0, a, (1, 1, 90, 0));
    set_component(&mut s, 0, a, "combat.ammo", 8);
    let prompt = s.submit(
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(4, 5), t(LAIR_TILE.0, LAIR_TILE.1)],
        },
    );
    let decision = decision_of(&prompt);
    let answer = s.submit(
        0,
        Command::Decide {
            decision,
            option: YES.into(),
        },
    );
    let _battle = battle_of(&answer);
    // the guardian plays its turn under the neutral AI, walks at the bowmen and strikes;
    // the counter-attack (melee 90) cuts it down for good, so the attacker wins the battle on the
    // spot and the lair is cleared.
    assert!(
        answer.events.iter().any(|e| matches!(
            e.kind,
            EventKind::BattleEnded {
                winner: Some(_),
                ..
            }
        )),
        "the counter-attack clears the lair"
    );
    assert_eq!(
        tile_of(&s, a),
        (LAIR_TILE.0, LAIR_TILE.1),
        "the winning stack advances onto the lair"
    );
    let items: Vec<_> = s.state().items.iter().collect();
    assert_eq!(items.len(), 1, "one item reward gives one item");
    assert_eq!(items[0].1.holder, None, "it waits in the vault");
    assert!(items[0].1.owner.is_some());
}

/// AT-UNT-09: a Core Trireme carries two land units across the water and refuses a third.
#[test]
fn at_unt_09_core_trireme_carries_two_and_refuses_a_third() {
    use mysteries_core::transport;
    let mut s = core_game("AT-UNT-09", 1);
    let ocean = s.terrain_code("core:terrain/ocean");
    let grass = s.terrain_code(GRASS);
    for x in 11..=13 {
        s.set_terrain(0, x, 5, ocean);
    }
    s.set_terrain(0, 14, 5, grass);
    let ship = spawn_typed(&mut s, 0, 11, "core:unit/trireme");
    let walkers: Vec<u32> = (0..3)
        .map(|_| spawn_typed(&mut s, 0, 10, SPEARMEN))
        .collect();
    let carried = |s: &Scenario, unit: u32| {
        s.state()
            .units
            .get(&UnitId(unit))
            .and_then(transport::transported_by)
            .map(|id| id.0)
    };
    for walker in &walkers[..2] {
        s.submit(
            0,
            Command::UnitMove {
                units: vec![*walker],
                path: vec![t(10, 5), t(11, 5)],
            },
        );
        assert_eq!(carried(&s, *walker), Some(ship), "the walker is aboard");
    }
    s.expect_refused(
        0,
        Command::UnitMove {
            units: vec![walkers[2]],
            path: vec![t(10, 5), t(11, 5)],
        },
    );
    assert_eq!(
        tile_of(&s, walkers[2]),
        (10, 5),
        "the third unit stays ashore"
    );
    s.submit(
        0,
        Command::UnitMove {
            units: vec![ship],
            path: vec![t(11, 5), t(12, 5), t(13, 5)],
        },
    );
    assert_eq!(tile_of(&s, ship), (13, 5), "the ship sails");
    assert_eq!(
        tile_of(&s, walkers[0]),
        (13, 5),
        "its passengers sail with it"
    );
    s.submit(
        0,
        Command::UnitMove {
            units: vec![walkers[0]],
            path: vec![t(13, 5), t(14, 5)],
        },
    );
    assert_eq!(tile_of(&s, walkers[0]), (14, 5), "an unloaded unit lands");
    assert_eq!(carried(&s, walkers[0]), None);
}

/// A Core hero (Dain) of seat 1 at (5, 5) holding one sword, made before the wizards. `destroyed`
/// tags the hero as killed by a destroying effect. The IDs are shared: the hero takes 1, so the
/// wizards are 2 (seat 0) and 3 (seat 1).
fn place_hero_with_item(st: &mut mysteries_core::GameState, destroyed: bool) {
    use mysteries_core::items::ItemRules;
    use mysteries_core::state::{Components, Item, Unit};
    use mysteries_core::tx::transact;
    use mysteries_rules_core::combat::HERO;
    use mysteries_rules_core::heroes::{DEATH_TAGS, DESTROYS_ITEMS};
    use mysteries_rules_core::setup::UNIT_TYPE;
    use mysteries_std::ids::WizardId;

    st.ruleset_mut().move_points = 60;
    for row in st.ruleset_mut().unit_movement.values_mut() {
        row.moves = Some(60);
    }
    st.ruleset_mut().items = Some(ItemRules {
        vault_cap: 4,
        anvil_pct: 50,
        ..Default::default()
    });
    transact(st, |tx| {
        let mut c = Components::new();
        c.insert(UNIT_TYPE.into(), Value::Text("core:unit/dain".into()));
        c.insert(HERO.into(), Value::Bool(true));
        c.insert(FIGURES_KEY.into(), Value::Int(1));
        c.insert(HITS_KEY.into(), Value::Int(1));
        c.insert(MELEE_KEY.into(), Value::Int(0));
        c.insert(DEFENCE_KEY.into(), Value::Int(0));
        if destroyed {
            c.insert(
                DEATH_TAGS.into(),
                Value::List(vec![Value::Text(DESTROYS_ITEMS.into())]),
            );
        }
        let hero = tx.create_unit(Unit {
            x: 5,
            y: 5,
            c,
            owner: Some(WizardId(4)),
            moves_left: 2,
        });
        tx.create_item(Item {
            value: 200,
            record: "core:itemType/sword".into(),
            powers: vec![],
            holder: Some(hero),
            paid: 200,
            owner: Some(WizardId(4)),
            ..Default::default()
        });
        Ok::<_, mysteries_core::Reject>(())
    })
    .expect("the hero and its item are made");
}

/// The attacker of seat 0 kills the hero at (5, 5); returns the wizard of seat 0 and the battle's
/// end state.
fn kill_the_hero(s: &mut Scenario) -> u32 {
    let a = spawn_typed(s, 0, 4, SWORDSMEN);
    set_profile(s, 0, a, (1, 1, 90, 0));
    s.ready(0);
    s.ready(1);
    s.end_of_turn();
    let msg = s.submit(
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(4, 5), t(5, 5)],
        },
    );
    let battle = battle_of(&msg);
    let hero = s
        .state()
        .battles
        .get(&BattleId(battle))
        .expect("a battle")
        .combatants
        .keys()
        .copied()
        .find(|id| id.0 != a)
        .expect("the hero")
        .0;
    finish_duel(s, battle, a, hero);
    a
}

/// AT-HER-07: a hero with items dies in a won battle: the items go to the winner's vault.
#[test]
fn at_her_07_core_a_dead_heros_items_go_to_the_winner() {
    let mut s = core_game_with("AT-HER-07", 2, |st| place_hero_with_item(st, false));
    let a = kill_the_hero(&mut s);
    let winner = s
        .state()
        .units
        .get(&UnitId(a))
        .and_then(|u| u.owner)
        .unwrap();
    let items: Vec<_> = s.state().items.iter().collect();
    assert_eq!(items.len(), 1, "the item survives its hero");
    assert_eq!(items[0].1.owner, Some(winner), "and changes hands");
    assert_eq!(items[0].1.holder, None, "into the winner's vault");
}

/// AT-HER-07: a hero killed by a destroying effect (Disintegrate) leaves no items.
#[test]
fn at_her_07_core_a_disintegrated_heros_items_are_destroyed() {
    let mut s = core_game_with("AT-HER-07", 2, |st| place_hero_with_item(st, true));
    kill_the_hero(&mut s);
    assert!(
        s.state().items.is_empty(),
        "the items are destroyed with the hero"
    );
}

/// The wand's charge power. The Core item-power table has no row for spell charges (the spec
/// says only that staffs and wands can carry them), so the power ID is the scenario's own.
const WAND_CHARGES: &str = "core:itemPower/spell-charges";

/// Seat 0's hero (Vaelen) at (4, 5) holding a wand of two Fire Bolt charges, made before the
/// wizards: the hero is 1, the wand 2, the wizards 3 and 4.
fn place_hero_with_wand(st: &mut mysteries_core::GameState) {
    use mysteries_core::state::{Components, Item, Unit};
    use mysteries_core::tx::transact;
    use mysteries_rules_core::combat::HERO;
    use mysteries_rules_core::setup::UNIT_TYPE;
    use mysteries_std::ids::WizardId;

    st.ruleset_mut().move_points = 60;
    for row in st.ruleset_mut().unit_movement.values_mut() {
        row.moves = Some(60);
    }
    st.ruleset_mut()
        .item_charges
        .insert(WAND_CHARGES.into(), ("core:spell/fire-bolt".into(), 2));
    transact(st, |tx| {
        let mut c = Components::new();
        c.insert(UNIT_TYPE.into(), Value::Text("core:unit/vaelen".into()));
        c.insert(HERO.into(), Value::Bool(true));
        for (key, value) in [
            (FIGURES_KEY, 1),
            (HITS_KEY, 50),
            (MELEE_KEY, 1),
            (DEFENCE_KEY, 1),
        ] {
            c.insert(key.into(), Value::Int(value));
        }
        let hero = tx.create_unit(Unit {
            x: 4,
            y: 5,
            c,
            owner: Some(WizardId(3)),
            moves_left: 2,
        });
        tx.create_item(Item {
            value: 200,
            record: "core:itemType/wand".into(),
            powers: vec![WAND_CHARGES.into()],
            holder: Some(hero),
            paid: 200,
            owner: Some(WizardId(3)),
            ..Default::default()
        });
        Ok::<_, mysteries_core::Reject>(())
    })
    .expect("the hero and its wand are made");
}

/// AT-ITM-06: a wand with 2 Fire Bolt charges casts twice in one battle and a third cast is
/// refused; no wizard mana is used.
#[test]
fn at_itm_06_core_a_wand_with_two_fire_bolt_charges_casts_twice_without_wizard_mana() {
    let mut s = core_game_with("AT-ITM-06", 2, place_hero_with_wand);
    let hero = 1;
    s.ready(0);
    let d = spawn_typed(&mut s, 1, 5, SPEARMEN);
    set_profile(&mut s, 1, d, (1, 20, 0, 0));
    let wizard = s
        .state()
        .wizards
        .iter()
        .next()
        .map(|(id, _)| *id)
        .expect("a wizard");
    let mana = |s: &Scenario| s.state().wizards.get(&wizard).expect("wizard").mana;
    let before = mana(&s);
    s.ready(1);
    s.end_of_turn();
    let msg = s.submit(
        0,
        Command::UnitMove {
            units: vec![hero],
            path: vec![t(4, 5), t(5, 5)],
        },
    );
    let battle = battle_of(&msg);
    let cast_cmd = || Command::BattleCast {
        battle,
        unit: hero,
        spell: "core:spell/fire-bolt".into(),
        target: Some(d),
        extra_mana: 0,
    };
    let act_done = |s: &mut Scenario, seat: u8, unit: u32| {
        s.submit(
            seat,
            Command::BattleAct {
                battle,
                act: Act::Done { unit },
            },
        );
    };
    act_done(&mut s, 1, d);
    s.submit(0, cast_cmd());
    act_done(&mut s, 0, hero);
    act_done(&mut s, 1, d);
    s.submit(0, cast_cmd());
    act_done(&mut s, 0, hero);
    act_done(&mut s, 1, d);
    s.expect_refused(0, cast_cmd());
    assert_eq!(mana(&s), before, "no wizard mana was used");
}

/// AT-UNT-06: First Strike from a unit record, an item and a spell goes through the same rule
/// code path (the ability registry) and gives the same answer where its scope reaches. The unit
/// source is the Core Starwardens record, checked in a real battle.
#[test]
fn at_unt_06_core_first_strike_from_a_unit_an_item_and_a_spell_takes_one_path() {
    use mysteries_rules::{EffectIndex, Holder, Scope, SourceRank};
    use mysteries_rules_core::abilities::{
        battle_index, core_registry, FIRST_STRIKE, FIRST_STRIKE_ID,
    };
    use mysteries_std::ids::WizardId;

    let frozen = core_frozen();
    let lords = match &frozen
        .content()
        .get("core:unit/starwardens")
        .unwrap()
        .record
    {
        mysteries_modhost::content::Record::Unit(u) => u.clone(),
        other => panic!("not a unit: {other:?}"),
    };
    assert!(lords.abilities.iter().any(|a| a == FIRST_STRIKE_ID));

    // The unit source in a real battle: the Starwardens have the tag, the Spearmen opposite do not.
    let mut s = core_game("AT-UNT-06", 2);
    let a = spawn_typed(&mut s, 0, 4, "core:unit/starwardens");
    set_profile(&mut s, 0, a, (1, 1, 1, 1));
    s.ready(0);
    let d = spawn_typed(&mut s, 1, 5, SPEARMEN);
    set_profile(&mut s, 1, d, (1, 1, 1, 1));
    s.ready(1);
    s.end_of_turn();
    let msg = s.submit(
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(4, 5), t(5, 5)],
        },
    );
    let index = battle_index(s.state(), BattleId(battle_of(&msg)));
    let owner = s
        .state()
        .units
        .get(&UnitId(a))
        .and_then(|u| u.owner)
        .unwrap();
    let foe = s
        .state()
        .units
        .get(&UnitId(d))
        .and_then(|u| u.owner)
        .unwrap();
    let holder = |id: u32, owner: WizardId| Holder::Unit {
        id: UnitId(id),
        owner,
    };
    assert!(index.has_tag(FIRST_STRIKE, holder(a, owner), &[]).unwrap());
    assert!(!index.has_tag(FIRST_STRIKE, holder(d, foe), &[]).unwrap());

    // Item and spell sources: same registry, different scope; the answers match the unit's where
    // the scope reaches (the carrier itself; the owner's other units; everyone).
    let registry = core_registry();
    let names = vec![FIRST_STRIKE_ID.to_string()];
    let carrier = holder(100, owner);
    let own_other = holder(101, owner);
    let rival = holder(102, foe);
    for (label, at, scope, reaches_own, reaches_rival) in [
        ("unit", carrier, Scope::Self_, false, false),
        ("item", Holder::Wizard(owner), Scope::Owner, true, false),
        ("spell", Holder::World, Scope::World, true, true),
    ] {
        let mut index = EffectIndex::new();
        for effect in registry.grants(&names, scope).unwrap() {
            index.insert(at, 0, SourceRank(0), effect).unwrap();
        }
        assert!(
            index.has_tag(FIRST_STRIKE, carrier, &[]).unwrap(),
            "{label}: carrier"
        );
        assert_eq!(
            index.has_tag(FIRST_STRIKE, own_other, &[]).unwrap(),
            reaches_own,
            "{label}"
        );
        assert_eq!(
            index.has_tag(FIRST_STRIKE, rival, &[]).unwrap(),
            reaches_rival,
            "{label}"
        );
    }
}

#[test]
fn t950_spearmen_battle_on_hills_both_sides_advance_to_melee_and_decide_before_turn_50() {
    let mut s = core_game_with("T-950", 2, |_| {});
    let hills = s.terrain_code("core:terrain/hills");
    s.set_terrain(0, 5, 5, hills);

    let a = spawn_typed(&mut s, 0, 4, SPEARMEN);
    s.ready(0);
    let _d = spawn_typed(&mut s, 1, 5, SPEARMEN);
    s.ready(1);
    s.end_of_turn();

    let msg = s.submit(
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(4, 5), t(5, 5)],
        },
    );
    let battle = battle_of(&msg);

    let mut decided = None;
    for _ in 0..500 {
        let Some(b) = s.state().battles.get(&BattleId(battle)) else {
            break;
        };
        assert!(b.turn < 50, "hills battle stalled to turn {}", b.turn);
        let active = usize::from(b.active);
        let active_wizard = b.sides[active].wizard;
        let seat = [0u8, 1u8]
            .into_iter()
            .find(|&seat| {
                Some(crate::core_f_common::battle::wizard_of(
                    s.state(),
                    u32::from(seat),
                )) == active_wizard
            })
            .expect("seat owning active side");
        let unit = b.sides[active]
            .units
            .iter()
            .copied()
            .find(|u| {
                b.combatants
                    .get(u)
                    .is_some_and(|c| c.figures > 0 && !c.done)
            })
            .expect("active unit on hills battlefield");
        let me = b.combatants[&unit];
        let foes: Vec<(UnitId, mysteries_combat::Combatant)> = b.sides[1 - active]
            .units
            .iter()
            .filter_map(|u| {
                b.combatants
                    .get(u)
                    .filter(|c| c.figures > 0)
                    .map(|c| (*u, *c))
            })
            .collect();
        let dist = |c1: Cell, c2: Cell| c1.x.abs_diff(c2.x).max(c1.y.abs_diff(c2.y));
        let act = if let Some((target, _)) = foes
            .iter()
            .find(|(_, c)| dist(me.at, c.at) == 1 && !me.struck)
        {
            Act::Melee {
                unit: unit.0,
                target: target.0,
            }
        } else if me.moves > 0 && !foes.is_empty() {
            let foe_at = foes[0].1.at;
            let next = (-1i16..=1)
                .flat_map(|dy| (-1i16..=1).map(move |dx| (dx, dy)))
                .filter(|(dx, dy)| (*dx, *dy) != (0, 0))
                .filter_map(|(dx, dy)| {
                    Some(Cell {
                        x: u8::try_from(i16::from(me.at.x) + dx).ok()?,
                        y: u8::try_from(i16::from(me.at.y) + dy).ok()?,
                    })
                })
                .filter(|c| {
                    b.field.contains(*c)
                        && dist(*c, foe_at) >= 1
                        && dist(*c, foe_at) < dist(me.at, foe_at)
                        && !b
                            .combatants
                            .values()
                            .any(|other| other.figures > 0 && other.at == *c)
                })
                .min_by_key(|c| dist(*c, foe_at));
            match next {
                Some(to) => Act::Move {
                    unit: unit.0,
                    path: vec![me.at, to],
                },
                None => Act::Done { unit: unit.0 },
            }
        } else {
            Act::Done { unit: unit.0 }
        };
        let res = s.submit(seat, Command::BattleAct { battle, act });
        if let Some(ended) = res.events.iter().find_map(|e| match e.kind {
            EventKind::BattleEnded { winner, losses, .. } => Some((winner, losses)),
            _ => None,
        }) {
            assert!(
                ended.1[0] > 0 || ended.1[1] > 0,
                "hills battle should end with casualties, got {ended:?}"
            );
            assert!(
                ended.0.is_some(),
                "hills battle should have a winner, got {ended:?}"
            );
            decided = Some(ended);
            break;
        }
    }
    assert!(decided.is_some(), "hills battle finished before turn 50");
}
