//! T-118: the AI seat planner behind `AiHandle`, driven as the AI Worker drives it: a
//! setup, whole-view and patch observations, a turn with a work budget, and the command steps.

use std::collections::BTreeMap;

use mysteries_core::state::{GameState, SeatController, TableKey};
use mysteries_core::Command;
use mysteries_map::PlaneDef;
use mysteries_session::view::{project, ViewScope};
use mysteries_session::{ControllerKind, SessionHost};
use mysteries_std::ids::SeatId;
use mysteries_wasm::ai::{diff_views, SeatPlanner};
use serde::{Deserialize, Serialize};

#[derive(Serialize)]
struct Setup {
    seat: u32,
    planes: Vec<PlaneDef>,
    fog_slots: u8,
    seed: String,
    entities: Vec<(TableKey, Vec<u8>, Vec<u8>)>,
    terrain: Vec<(u32, u32)>,
    content: Vec<serde_json::Value>,
    content_schema: u32,
    profile_id: Option<String>,
}

#[derive(Serialize)]
struct ViewMsg {
    entities: Vec<(TableKey, Vec<u8>, Vec<u8>)>,
    terrain: Vec<(u32, u32)>,
}

#[derive(Deserialize)]
struct Step {
    cmd: Option<Command>,
    work_left: u64,
}

fn host() -> SessionHost {
    let controllers: BTreeMap<SeatId, ControllerKind> =
        [(SeatId(0), ControllerKind::Local)].into_iter().collect();
    let mut host = SessionHost::sequential(GameState::new_debug(7, 20, 12), controllers);
    host.submit(
        SeatId(0),
        Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::AiProfile {
                profile: "p".into(),
            },
        },
    )
    .expect("seat");
    host.submit(SeatId(0), Command::CreateWizard { seat: SeatId(0) })
        .expect("wizard");
    host
}

fn view_bytes(host: &SessionHost) -> (Vec<u8>, mysteries_session::view::SeatView) {
    let view = project(host.state(), ViewScope::Seat(SeatId(0)));
    let wire = ViewMsg {
        entities: view
            .entities
            .iter()
            .map(|((t, k), r)| (*t, k.clone(), r.clone()))
            .collect(),
        terrain: view.terrain.iter().map(|(i, t)| (*i, *t)).collect(),
    };
    (rmp_serde::to_vec_named(&wire).unwrap(), view)
}

fn core_rows() -> Vec<serde_json::Value> {
    let dir = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../data/core-content/content");
    let mut files: Vec<_> = std::fs::read_dir(dir)
        .unwrap()
        .map(|e| e.unwrap().path())
        .collect();
    files.sort();
    let mut rows = Vec::new();
    for f in files {
        let text = std::fs::read_to_string(f).unwrap();
        rows.extend(serde_json::from_str::<Vec<serde_json::Value>>(&text).unwrap());
    }
    rows
}

fn setup_bytes(
    host: &SessionHost,
    content: Vec<serde_json::Value>,
    profile_id: Option<&str>,
) -> Vec<u8> {
    let (_, view) = view_bytes(host);
    let setup = Setup {
        seat: 0,
        planes: host.state().map.planes.clone(),
        fog_slots: 1,
        seed: "42".into(),
        entities: view
            .entities
            .iter()
            .map(|((t, k), r)| (*t, k.clone(), r.clone()))
            .collect(),
        terrain: view.terrain.iter().map(|(i, t)| (*i, *t)).collect(),
        content,
        content_schema: 1,
        profile_id: profile_id.map(Into::into),
    };
    rmp_serde::to_vec_named(&setup).unwrap()
}

#[test]
fn a_setup_with_core_content_builds_the_content_ruleset_and_profile() {
    let host = host();
    let bytes = setup_bytes(&host, core_rows(), Some("core:aiProfile/balanced"));
    let mut p = SeatPlanner::new(&bytes).expect("core setup accepted");
    p.begin_turn("5", 50).expect("turn");
    for _ in 0..10 {
        let _: Step = rmp_serde::from_slice(&p.next_command()).expect("a step");
    }
}

#[test]
fn a_setup_with_bad_content_is_an_error() {
    let host = host();
    let bytes = setup_bytes(&host, vec![serde_json::json!({"kind": "nonsense"})], None);
    assert!(SeatPlanner::new(&bytes).is_err());
}

fn planner(host: &SessionHost) -> SeatPlanner {
    let (_, view) = view_bytes(host);
    let setup = Setup {
        seat: 0,
        planes: host.state().map.planes.clone(),
        fog_slots: 1,
        seed: "42".into(),
        entities: view
            .entities
            .iter()
            .map(|((t, k), r)| (*t, k.clone(), r.clone()))
            .collect(),
        terrain: view.terrain.iter().map(|(i, t)| (*i, *t)).collect(),
        content: Vec::new(),
        content_schema: 1,
        profile_id: None,
    };
    SeatPlanner::new(&rmp_serde::to_vec_named(&setup).unwrap()).expect("setup accepted")
}

#[test]
fn a_planning_call_costs_one_unit_and_an_empty_budget_ends_the_turn() {
    let host = host();
    let mut p = planner(&host);
    p.begin_turn("99", 2).expect("turn");
    let first: Step = rmp_serde::from_slice(&p.next_command()).expect("a step");
    assert_eq!(first.work_left, 1);
    let second: Step = rmp_serde::from_slice(&p.next_command()).expect("a step");
    assert_eq!(second.work_left, 0);
    let third: Step = rmp_serde::from_slice(&p.next_command()).expect("a step");
    assert!(third.cmd.is_none(), "no work left, no command");
}

#[test]
fn the_same_view_and_seed_plan_the_same_commands() {
    let host = host();
    let run = || {
        let mut p = planner(&host);
        p.begin_turn("5", 50).expect("turn");
        let mut out = Vec::new();
        for _ in 0..10 {
            out.push(p.next_command());
        }
        out
    };
    assert_eq!(run(), run());
}

#[test]
fn a_whole_view_is_taken_as_the_patch_between_the_views() {
    let host = host();
    let mut p = planner(&host);
    let (_, before) = view_bytes(&host);
    // The seat learns a tile and loses nothing.
    let mut after = before.clone();
    after.terrain.insert(5, 1);
    let patch = diff_views(&before, &after);
    assert_eq!(patch.ops.len(), 1);
    assert!(diff_views(&after, &after).ops.is_empty());
    let wire = ViewMsg {
        entities: after
            .entities
            .iter()
            .map(|((t, k), r)| (*t, k.clone(), r.clone()))
            .collect(),
        terrain: after.terrain.iter().map(|(i, t)| (*i, *t)).collect(),
    };
    let bytes = rmp_serde::to_vec_named(&wire).unwrap();
    p.observe_view(&bytes).expect("view taken");
    // Taking the same view again changes nothing.
    p.observe_view(&bytes).expect("view taken");
    // A wizard row that is gone is a removal.
    let mut gone = after.clone();
    gone.entities.clear();
    assert!(diff_views(&after, &gone)
        .ops
        .iter()
        .any(|op| matches!(op, mysteries_session::filter::ViewOp::Remove { .. })));
}

#[test]
fn a_bad_setup_or_view_is_an_error_not_a_panic() {
    assert!(SeatPlanner::new(&[1, 2, 3]).is_err());
    let host = host();
    let mut p = planner(&host);
    assert!(p.observe_view(&[0xc1]).is_err());
    assert!(p.begin_turn("not a number", 1).is_err());
}
