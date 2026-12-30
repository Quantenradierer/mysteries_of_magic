//! Magic nodes (T-062; WLD-12, WLD-13, WLD-15, SET-05; AT-SET-06, AT-WLD-09, AT-WLD-10). Commands
//! go through `apply_envelope`, and turn start runs the core phase, so each check is the real rule.

use std::collections::{BTreeMap, BTreeSet};

use mysteries_core::node::WARP;
use mysteries_core::portal::CLEARED;
use mysteries_core::ruleset::Ruleset;
use mysteries_core::state::{SeatController, Site, UnitWriter, OWNER};
use mysteries_core::tx::transact;
use mysteries_core::{Command, CommandEnvelope, GameState, Outcome, Reject};
use mysteries_map::{MapState, PlaneDef};
use mysteries_rules_core::nodes::{node_rules, NODE_KIND};
use mysteries_rules_core::site_mapgen::{scaled_power, KIND_KEY, POWER_KEY};
use mysteries_std::ids::{SeatId, SiteId, UnitId, WizardId};
use mysteries_std::value::Value;

const UNIT_TYPE: &str = "core:unit/type";
const SPIRIT: &str = "magic-spirit";
const GUARDIAN: &str = "guardian-spirit";
const FREE_SPIRIT: &str = "magic-spirit-plain";

fn constants() -> BTreeMap<String, i64> {
    [("warpDrain", 5), ("guardianMeldSides", 4)]
        .into_iter()
        .map(|(k, v)| (k.to_string(), v))
        .collect()
}

fn set(items: &[&str]) -> BTreeSet<String> {
    items.iter().map(|s| s.to_string()).collect()
}

/// One seat with a wizard and the core rules, on one plane. The node rules name the spirit
/// records as melders, and the guardian as the one a rival must beat on the die.
fn game(seed: u64) -> GameState {
    let mut s = GameState::new_debug(seed, 60, 40);
    let plane = PlaneDef {
        id: 0,
        key: "test:plane/main".into(),
        width: 60,
        height: 40,
        wrap_x: true,
        wrap_y: false,
        temporary: false,
    };
    s.map = MapState::with_seats(vec![plane], 1).unwrap();
    *s.ruleset_mut() = Ruleset {
        unit_type_key: UNIT_TYPE.into(),
        move_points: 2,
        max_stack: 9,
        vision_radius: 2,
        nodes: node_rules(
            &constants(),
            set(&[SPIRIT, GUARDIAN, FREE_SPIRIT]),
            set(&[GUARDIAN]),
        )
        .unwrap(),
        ..Default::default()
    };
    mysteries_rules_core::install(&mut s);
    run(
        &mut s,
        Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        },
    )
    .unwrap();
    run(&mut s, Command::CreateWizard { seat: SeatId(0) }).unwrap();
    s
}

fn run(s: &mut GameState, cmd: Command) -> Result<Outcome, Reject> {
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd,
    };
    s.apply_envelope(&env)
}

fn wizard(s: &GameState) -> WizardId {
    s.wizards.iter().next().map(|(id, _)| *id).unwrap()
}

fn power_of(s: &GameState) -> i64 {
    s.wizards.get(&wizard(s)).unwrap().power
}

/// A node on plane 0 at (x, y): kind, power, and the optional components of the test.
fn add_node(
    s: &mut GameState,
    x: u16,
    y: u16,
    power: i64,
    cleared: bool,
    melder: Option<&str>,
    owner: Option<i64>,
) -> SiteId {
    let mut c = mysteries_core::state::Components::new();
    c.insert(KIND_KEY.into(), Value::Text(NODE_KIND.into()));
    c.insert(POWER_KEY.into(), Value::Int(power));
    if cleared {
        c.insert(CLEARED.into(), Value::Bool(true));
    }
    if let Some(m) = melder {
        c.insert(mysteries_core::node::MELDER.into(), Value::Text(m.into()));
    }
    if let Some(w) = owner {
        c.insert(OWNER.into(), Value::Int(w));
    }
    let mut id = None;
    transact(s, |tx| {
        id = Some(tx.create_site(Site {
            x,
            y,
            plane: 0,
            portal_to: None,
            c,
        })?);
        Ok(())
    })
    .unwrap();
    id.unwrap()
}

/// Warps a node: the curse component that stops melds and drains its owner (WLD-13, WLD-15).
fn warp(s: &mut GameState, node: SiteId) {
    transact(s, |tx| {
        tx.update::<Site, _>(&node, |site| {
            site.c.insert(WARP.into(), Value::Bool(true));
        })
        .unwrap();
        Ok(())
    })
    .unwrap();
}

/// Spawns a unit at (x, y), typed with `record`.
fn spawn_typed(s: &mut GameState, x: u16, y: u16, record: &str) -> u32 {
    let out = run(s, Command::Spawn { x, y }).unwrap();
    let id = match out.events[0].kind {
        mysteries_core::EventKind::Spawned { unit, .. } => unit,
        ref other => panic!("not a spawn: {other:?}"),
    };
    transact(s, |tx| {
        UnitWriter::new(tx, UnitId(id)).set_component(UNIT_TYPE.into(), Value::Text(record.into()));
        Ok(())
    })
    .unwrap();
    id
}

fn turn_start(s: &mut GameState) {
    run(
        s,
        Command::SysPhase {
            phase: "test:phase/turnStart".into(),
            rule: mysteries_rules_core::phase::TURN_START.into(),
        },
    )
    .unwrap();
}

fn owner_of(s: &GameState, site: SiteId) -> Option<i64> {
    match s.sites.get(&site).unwrap().c.get(OWNER) {
        Some(Value::Int(w)) => Some(*w),
        _ => None,
    }
}

// ------------------------------------------------------------------ AT-SET-06

#[test]
fn a_power_six_node_gives_three_six_or_nine_under_the_magic_settings() {
    // Weak, Normal, Powerful: 50, 100 and 150 percent of the rolled power (SET-05).
    assert_eq!(scaled_power(6, 50), 3);
    assert_eq!(scaled_power(6, 100), 6);
    assert_eq!(scaled_power(6, 150), 9);
    // Half points round up: 5 at Weak is 3 (2.5 rounded half up).
    assert_eq!(scaled_power(5, 50), 3);
    // The node term these values feed is tested in `magic.rs`.
}

// ------------------------------------------------------------ AT-WLD-09

#[test]
fn a_meld_owns_the_cleared_node_and_turn_start_leaves_the_stock() {
    let mut s = game(11);
    let node = add_node(&mut s, 10, 10, 6, true, None, None);
    let spirit = spawn_typed(&mut s, 10, 10, SPIRIT);

    run(&mut s, Command::Meld { unit: spirit }).unwrap();
    assert_eq!(owner_of(&s, node), Some(i64::from(wizard(&s).0)));
    assert!(
        !s.units.contains(&UnitId(spirit)),
        "the spirit joins the node"
    );
    // The owned node is a power term of the power phase, not added to the stock.
    turn_start(&mut s);
    assert_eq!(power_of(&s), 0, "turn start leaves the stock alone");
}

#[test]
fn a_guarded_warped_or_unlisted_meld_is_refused_and_changes_nothing() {
    let mut s = game(12);
    add_node(&mut s, 10, 10, 6, false, None, None);
    let spirit = spawn_typed(&mut s, 10, 10, SPIRIT);
    assert_eq!(
        run(&mut s, Command::Meld { unit: spirit }),
        Err(Reject::NodeGuarded(spirit))
    );
    assert!(
        s.units.contains(&UnitId(spirit)),
        "a refused meld leaves the spirit"
    );

    let mut s = game(12);
    let node = add_node(&mut s, 10, 10, 6, true, None, None);
    warp(&mut s, node);
    let spirit = spawn_typed(&mut s, 10, 10, SPIRIT);
    assert_eq!(
        run(&mut s, Command::Meld { unit: spirit }),
        Err(Reject::NodeWarped(spirit))
    );

    let mut s = game(12);
    add_node(&mut s, 10, 10, 6, true, None, None);
    let other = spawn_typed(&mut s, 10, 10, "not-a-spirit");
    assert_eq!(
        run(&mut s, Command::Meld { unit: other }),
        Err(Reject::Incapable(other))
    );

    let mut s = game(12);
    let spirit = spawn_typed(&mut s, 3, 3, SPIRIT);
    assert_eq!(
        run(&mut s, Command::Meld { unit: spirit }),
        Err(Reject::NoNode(spirit))
    );
}

#[test]
fn a_wizard_cannot_meld_its_own_node_again() {
    let mut s = game(13);
    let me = i64::from(wizard(&s).0);
    add_node(&mut s, 10, 10, 6, true, Some(FREE_SPIRIT), Some(me));
    let spirit = spawn_typed(&mut s, 10, 10, SPIRIT);
    assert_eq!(
        run(&mut s, Command::Meld { unit: spirit }),
        Err(Reject::OwnNode(spirit))
    );
}

// ------------------------------------------------------------ AT-WLD-10

#[test]
fn a_rival_meld_against_a_guardian_succeeds_about_a_quarter_of_the_time() {
    let trials = 1000u64;
    let mut wins = 0u32;
    for seed in 0..trials {
        let mut s = game(seed);
        // A rival (wizard 99) holds the node, melded by a Guardian Spirit.
        let node = add_node(&mut s, 10, 10, 6, true, Some(GUARDIAN), Some(99));
        let spirit = spawn_typed(&mut s, 10, 10, SPIRIT);
        run(&mut s, Command::Meld { unit: spirit }).unwrap();
        let won = owner_of(&s, node) == Some(i64::from(wizard(&s).0));
        if won {
            wins += 1;
            // The guardian status is lost: the new holder is the spirit that won.
            let melder = s
                .sites
                .get(&node)
                .unwrap()
                .c
                .get(mysteries_core::node::MELDER)
                .cloned();
            assert_eq!(melder, Some(Value::Text(SPIRIT.into())));
        } else {
            assert!(
                !s.units.contains(&UnitId(spirit)),
                "a lost contest kills the spirit"
            );
            assert_eq!(owner_of(&s, node), Some(99));
        }
    }
    // About 25% (AT-WLD-10): a 1 in 4 die over 1,000 seeded melds.
    assert!((200..=300).contains(&wins), "{wins} wins of {trials}");
}

#[test]
fn a_rival_meld_against_a_plain_holder_always_succeeds() {
    for seed in 0..100u64 {
        let mut s = game(seed);
        let node = add_node(&mut s, 10, 10, 6, true, Some(FREE_SPIRIT), Some(99));
        let spirit = spawn_typed(&mut s, 10, 10, SPIRIT);
        run(&mut s, Command::Meld { unit: spirit }).unwrap();
        assert_eq!(owner_of(&s, node), Some(i64::from(wizard(&s).0)));
    }
}

#[test]
fn meld_emits_node_melded_event() {
    let mut s = game(0);
    let node = add_node(&mut s, 10, 10, 7, true, None, None);
    let spirit = spawn_typed(&mut s, 10, 10, SPIRIT);
    let out = run(&mut s, Command::Meld { unit: spirit }).unwrap();
    assert!(
        out.events.iter().any(|e| matches!(
            e.kind,
            mysteries_core::EventKind::NodeMelded {
                site,
                wizard: w,
                won: true,
            } if site == node.0 && w == wizard(&s).0
        )),
        "expected NodeMelded event, got {:?}",
        out.events
    );
}

#[test]
fn enemy_unit_stepping_onto_undefended_melded_node_breaks_meld_and_power_bonus() {
    use mysteries_core::state::{Components, SeatController, Unit};
    use mysteries_map::TileRef;

    let mut s = game(0);
    s.map = MapState::with_seats(s.map.planes.clone(), 2).unwrap();
    s.ruleset_mut()
        .move_costs
        .set(mysteries_core::units::WALKING, 0, 2);
    let me = wizard(&s);
    // Add a rival wizard on seat 1.
    s.apply(&Command::SetSeat {
        seat: SeatId(1),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(1) }).unwrap();
    let rival = s
        .wizards
        .iter()
        .find(|(_, w)| w.seat == SeatId(1))
        .map(|(id, _)| *id)
        .unwrap();

    // Node at (10, 10) with power 7, melded by `me`.
    let node = add_node(&mut s, 10, 10, 7, true, Some(SPIRIT), Some(i64::from(me.0)));
    transact(&mut s, mysteries_core::node::turn_start).unwrap();
    let power_before = s.wizards.get(&me).unwrap().power;
    assert_eq!(power_before, 7, "melded node gives its owner 7 power");

    // Rival unit adjacent at (9, 10) moves onto the undefended melded node at (10, 10).
    let (enemy_unit, _) = transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(UNIT_TYPE.into(), Value::Text(SPIRIT.into()));
        Ok::<_, Reject>(tx.create_unit(Unit {
            owner: Some(rival),
            x: 9,
            y: 10,
            moves_left: 4,
            c,
        }))
    })
    .unwrap();

    crate::common::run(
        &mut s,
        1,
        Command::UnitMove {
            units: vec![enemy_unit.0],
            path: vec![
                TileRef {
                    plane: 0,
                    x: 9,
                    y: 10,
                },
                TileRef {
                    plane: 0,
                    x: 10,
                    y: 10,
                },
            ],
        },
    )
    .unwrap();

    let site = s.sites.get(&node).unwrap();
    assert!(!site.c.contains_key(OWNER), "node owner must be cleared");
    assert!(
        !site.c.contains_key(mysteries_core::node::MELDER),
        "node melder must be cleared"
    );
    transact(&mut s, mysteries_core::node::turn_start).unwrap();
    assert_eq!(
        s.wizards.get(&me).unwrap().power,
        power_before,
        "previous owner gains no more power from the broken node"
    );
}
