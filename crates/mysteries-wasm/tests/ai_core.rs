//! T-808: the browser AI planner on Core content over a started Core game. A seat with a
//! capital and a settler plans real build, research and settle commands, and the synced hostility
//! and hidden maps reach military targeting and the raze decision.

use std::path::PathBuf;

use mysteries_core::Command;
use mysteries_session::view::{project, ViewScope};
use mysteries_std::ids::SeatId;
use mysteries_wasm::ai::SeatPlanner;
use serde::{Deserialize, Serialize};
use serde_json::json;

#[derive(Serialize)]
struct Setup {
    seat: u32,
    planes: Vec<mysteries_map::PlaneDef>,
    fog_slots: u8,
    seed: String,
    entities: Vec<(mysteries_core::state::TableKey, Vec<u8>, Vec<u8>)>,
    terrain: Vec<(u32, u32)>,
    content: Vec<serde_json::Value>,
    content_schema: u32,
    profile_id: Option<String>,
}

#[derive(Deserialize)]
struct Step {
    cmd: Option<Command>,
}

fn rows() -> Vec<serde_json::Value> {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content/content");
    let mut files: Vec<_> = std::fs::read_dir(dir)
        .unwrap()
        .map(|e| e.unwrap().path())
        .collect();
    files.sort();
    let mut rows = Vec::new();
    for f in files {
        rows.extend(
            serde_json::from_str::<Vec<serde_json::Value>>(&std::fs::read_to_string(f).unwrap())
                .unwrap(),
        );
    }
    rows
}

fn start_request(rows: &[serde_json::Value]) -> mysteries_wasm::start::StartRequest {
    let of_kind = |k: &str| {
        rows.iter()
            .filter(move |r| r["kind"] == k)
            .collect::<Vec<_>>()
    };
    let mut diffs = of_kind("difficulty");
    diffs.sort_by_key(|r| r["index"].as_u64());
    let mut banners = of_kind("banner");
    banners.sort_by_key(|r| r["index"].as_u64());
    let mut constants = serde_json::Map::new();
    for r in of_kind("ruleConstants") {
        constants.extend(r["values"].as_object().unwrap().clone());
    }
    let mut terrains = of_kind("terrain");
    terrains.sort_by_key(|r| r["id"].as_str().unwrap().to_string());
    let ocean = terrains.iter().position(|r| r["sailable"] == true).unwrap();
    let land: Vec<usize> = (0..terrains.len())
        .filter(|&i| i != ocean && terrains[i]["moveCost"].as_u64() > Some(0))
        .collect();
    let body = json!({
        "content": rows, "content_schema": 1,
        "seed": "9", "difficulty": "core:difficulty/normal", "opponents": 1,
        "land": "large", "magic": "normal", "width": 60, "height": 40, "banner": "",
        "difficulties": diffs.iter().map(|r| json!([r["id"], r["startingGold"]])).collect::<Vec<_>>(),
        "banners": banners.iter().map(|r| r["id"].clone()).collect::<Vec<_>>(),
        "constants": constants, "ocean": ocean, "terrains": land,
        "ai_profile": of_kind("aiProfile")[0]["id"].clone(),
        "races": ["core:race/human", "core:race/human"],
    });
    rmp_serde::from_slice(&rmp_serde::to_vec_named(&body).unwrap()).unwrap()
}

/// A started Core game made debuggable, so a test can hand seat 1 a settler and an offered
/// spell (a fresh start has neither). Rebuilt over the same state, so the rows stay real.
fn debug_host(
    rows: &[serde_json::Value],
    seat: u32,
    offer: bool,
) -> mysteries_session::SessionHost {
    use mysteries_core::debug::DebugOp;
    let (_, host, _) =
        mysteries_wasm::start::start(start_request(rows)).unwrap_or_else(|e| panic!("{e}"));
    let mut state = host.state().clone();
    let mut meta = state.meta().clone();
    meta.debug = true;
    state.meta.insert((), meta);
    let controllers = state
        .seats
        .iter()
        .map(|(id, _)| (*id, mysteries_session::ControllerKind::Local))
        .collect();
    let mut host = mysteries_session::SessionHost::sequential(state, controllers);
    let wizard = host
        .state()
        .wizards
        .iter()
        .find(|(_, w)| w.seat == SeatId(seat))
        .map(|(id, _)| id.0)
        .expect("wizard of seat");
    let (x, y) = host
        .state()
        .cities
        .iter()
        .find(|(_, c)| {
            matches!(c.c.get(mysteries_core::state::OWNER), Some(mysteries_std::value::Value::Int(n)) if *n == i64::from(wizard))
        })
        .map(|(_, c)| (c.x, c.y))
        .expect("a city of the seat");
    // A fresh start knows only a few tiles; explore the area so the settler can judge sites.
    {
        let mut st = host.state().clone();
        let plane = st.map.planes[0].clone();
        for dy in -10i32..=10 {
            for dx in -10i32..=10 {
                let (tx, ty) = (i32::from(x) + dx, i32::from(y) + dy);
                if tx < 0 || ty < 0 || tx >= i32::from(plane.width) || ty >= i32::from(plane.height)
                {
                    continue;
                }
                let index = st
                    .map
                    .index(mysteries_map::TileRef {
                        plane: 0,
                        x: tx as u16,
                        y: ty as u16,
                    })
                    .unwrap();
                for layer in [
                    mysteries_map::FogLayer::Explored,
                    mysteries_map::FogLayer::Visible,
                ] {
                    st.map.write_fog(layer, seat as u8, index, 1).unwrap();
                }
            }
        }
        let controllers = st
            .seats
            .iter()
            .map(|(id, _)| (*id, mysteries_session::ControllerKind::Local))
            .collect();
        host = mysteries_session::SessionHost::sequential(st, controllers);
    }
    let ops = |host: &mut mysteries_session::SessionHost, op: DebugOp| {
        host.submit(SeatId(0), Command::Debug { op })
            .unwrap_or_else(|e| panic!("debug op refused: {e:?}"));
    };
    ops(&mut host, DebugOp::AddUnit { x, y });
    let unit = host.state().units.iter().map(|(id, _)| id.0).max().unwrap();
    ops(
        &mut host,
        DebugOp::SetUnitType {
            unit,
            record: "core:unit/human-settlers".into(),
        },
    );
    ops(&mut host, DebugOp::SetUnitOwner { unit, wizard });
    if offer {
        ops(
            &mut host,
            DebugOp::OfferSpell {
                wizard,
                spell: "core:spell/magic-spirit".into(),
            },
        );
    }
    // A debug unit arrives with no move points; give it a turn's worth.
    let mut st = host.state().clone();
    let id = mysteries_std::ids::UnitId(unit);
    let mut row = st.units.get(&id).expect("unit").clone();
    row.moves_left = 40;
    st.units.insert(id, row);
    let controllers = st
        .seats
        .iter()
        .map(|(id, _)| (*id, mysteries_session::ControllerKind::Local))
        .collect();
    let mut host = mysteries_session::SessionHost::sequential(st, controllers);
    for s in 0..seat {
        host.turn_ready(SeatId(s)).expect("advance to target seat");
    }
    host
}

fn planner(seat: u32, offer: bool) -> (SeatPlanner, mysteries_session::SessionHost) {
    let rows = rows();
    let host = debug_host(&rows, seat, offer);
    let view = project(host.state(), ViewScope::Seat(SeatId(seat)));
    let setup = Setup {
        seat,
        planes: host.state().map.planes.clone(),
        fog_slots: 2,
        seed: "42".into(),
        entities: view
            .entities
            .iter()
            .map(|((t, k), r)| (*t, k.clone(), r.clone()))
            .collect(),
        terrain: view.terrain.iter().map(|(i, t)| (*i, *t)).collect(),
        content: rows,
        content_schema: 1,
        profile_id: Some("core:aiProfile/balanced".into()),
    };
    let p = SeatPlanner::new(&rmp_serde::to_vec_named(&setup).unwrap()).expect("core setup");
    (p, host)
}

#[derive(serde::Serialize)]
struct ViewWire {
    entities: Vec<(mysteries_core::state::TableKey, Vec<u8>, Vec<u8>)>,
    terrain: Vec<(u32, u32)>,
    events: Vec<mysteries_core::Event>,
}

fn drain(
    p: &mut SeatPlanner,
    host: &mut mysteries_session::SessionHost,
    seat: u32,
    calls: usize,
) -> Vec<Command> {
    p.begin_turn("5", 5000).expect("turn");
    let mut out = Vec::new();
    for _ in 0..calls {
        let step: Step = rmp_serde::from_slice(&p.next_command()).expect("step");
        match step.cmd {
            Some(c) => {
                let msg = host
                    .submit(mysteries_std::ids::SeatId(seat), c.clone())
                    .expect("submit");
                let view = project(
                    host.state(),
                    ViewScope::Seat(mysteries_std::ids::SeatId(seat)),
                );
                let wire = ViewWire {
                    entities: view
                        .entities
                        .iter()
                        .map(|((t, k), r)| (*t, k.clone(), r.clone()))
                        .collect(),
                    terrain: view.terrain.iter().map(|(i, t)| (*i, *t)).collect(),
                    events: msg.events,
                };
                p.observe_view(&rmp_serde::to_vec_named(&wire).unwrap())
                    .expect("observe");
                out.push(c);
            }
            None => break,
        }
    }
    out
}

fn names(cmds: &[Command]) -> Vec<String> {
    cmds.iter().map(|c| format!("{c:?}")).collect()
}

#[test]
fn a_started_core_seat_plans_a_build_and_a_research_pick() {
    let (mut p, mut host) = planner(1, true);
    let names = names(&drain(&mut p, &mut host, 1, 10));
    assert!(
        names.iter().any(|n| n.starts_with("CitySetBuild")),
        "{names:#?}"
    );
    assert!(
        names.iter().any(|n| n.starts_with("ResearchPick")),
        "{names:#?}"
    );
}

#[test]
fn a_started_core_seat_moves_or_founds_with_its_settler() {
    let (mut p, mut host) = planner(0, false);
    let names = names(&drain(&mut p, &mut host, 0, 12));
    assert!(
        names
            .iter()
            .any(|n| n.starts_with("UnitMove") || n.starts_with("UnitFoundCity")),
        "no settler command in {names:#?}"
    );
}

/// Every AI of a watched game (all seats AI, the hotseat spectate start) plays `turns` turns, each
/// with a fresh planner of the page's own kind.
fn watched(difficulty: &str, seed: &str, turns: u32) -> mysteries_session::SessionHost {
    let rows = rows();
    let mut req = start_request(&rows);
    req.seed = seed.into();
    req.difficulty = difficulty.into();
    req.opponents = 3;
    req.races = ["core:race/human"; 4].map(String::from).to_vec();
    req.spectate = true;
    let (_, mut host, _) =
        mysteries_wasm::start::start_with(req, Some(&[])).unwrap_or_else(|e| panic!("{e}"));
    for _ in 0..turns {
        for seat in 0..4 {
            play(&mut host, &rows, seat);
            let _ = host.turn_ready(SeatId(seat));
        }
        if host.end_of_turn_due() {
            host.run_end_of_turn_through_windows()
                .expect("the end of turn runs");
        }
    }
    host
}

fn play(host: &mut mysteries_session::SessionHost, rows: &[serde_json::Value], seat: u32) {
    let view = project(host.state(), ViewScope::Seat(SeatId(seat)));
    let setup = Setup {
        seat,
        planes: host.state().map.planes.clone(),
        fog_slots: 4,
        seed: "42".into(),
        entities: view
            .entities
            .iter()
            .map(|((t, k), r)| (*t, k.clone(), r.clone()))
            .collect(),
        terrain: view.terrain.iter().map(|(i, t)| (*i, *t)).collect(),
        content: rows.to_vec(),
        content_schema: 1,
        profile_id: Some("core:aiProfile/balanced".into()),
    };
    let mut p = SeatPlanner::new(&rmp_serde::to_vec_named(&setup).unwrap()).expect("setup");
    p.begin_turn("5", 5000).expect("turn");
    for _ in 0..30 {
        let step: Step = rmp_serde::from_slice(&p.next_command()).expect("step");
        let Some(c) = step.cmd else { break };
        let Ok(msg) = host.submit(SeatId(seat), c) else {
            break;
        };
        let view = project(host.state(), ViewScope::Seat(SeatId(seat)));
        let wire = ViewWire {
            entities: view
                .entities
                .iter()
                .map(|((t, k), r)| (*t, k.clone(), r.clone()))
                .collect(),
            terrain: view.terrain.iter().map(|(i, t)| (*i, *t)).collect(),
            events: msg.events,
        };
        p.observe_view(&rmp_serde::to_vec_named(&wire).unwrap())
            .expect("observe");
    }
}

/// The AI wizards of a started game use their magic over a run of turns: skill and mana grow,
/// research completes and creatures are summoned.
#[test]
fn started_ai_wizards_research_cast_and_summon() {
    let start = watched("core:difficulty/hard", "9", 0);
    let after = watched("core:difficulty/hard", "9", 45);
    assert_eq!(after.state().meta().turn, start.state().meta().turn + 45);
    let mut learned = 0;
    for (id, w) in after.state().wizards.iter() {
        let before = start.state().wizards.get(id).unwrap();
        assert!(w.skill_points > before.skill_points, "seat {}", w.seat.0);
        assert!(w.mana > before.mana, "seat {}", w.seat.0);
        learned += w.known.len() - before.known.len();
    }
    assert!(learned > 0, "no research finished");
    let summoned = after
        .state()
        .units
        .iter()
        .filter(|(_, u)| u.c.contains_key(mysteries_rules_core::combat::SUMMONED))
        .count();
    assert!(summoned > 0, "nothing was summoned");
}
