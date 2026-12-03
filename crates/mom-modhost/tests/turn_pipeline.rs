//! T-023b: the turn pipeline is a content record. It loads through the public loader like any
//! other record, and a second test mod inserts a phase that runs in its anchored position.
//! Neutral test content only (docs/tickets/README.md, Content rule).

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use mom_core::state::SeatController;
use mom_core::{Command, GameState};
use mom_modhost::{
    build_content, load_mods, turn_pipeline_phases, Content, ModFiles, ModSource, TurnPhase,
};
use mom_session::pipeline::{PhaseDef, TurnPipeline};
use mom_session::{ControllerKind, Input, SessionHost};
use mom_std::ids::SeatId;
use semver::Version;

const NOOP: &str = "test:phase/noop";
const COUNTER: &str = "test:phase/counter";
const TURN_START: &str = "test:phase/turnStart";

/// Read every file under `data/test-content` into a mod file map, keyed by relative path.
fn read_mod_dir(dir: &Path) -> ModFiles {
    fn walk(root: &Path, dir: &Path, out: &mut ModFiles) {
        for entry in fs::read_dir(dir).expect("read mod dir") {
            let path = entry.expect("dir entry").path();
            if path.is_dir() {
                walk(root, &path, out);
            } else {
                let rel = path.strip_prefix(root).expect("under root");
                let key = rel.to_string_lossy().replace('\\', "/");
                out.insert(key, fs::read(&path).expect("read file"));
            }
        }
    }
    let mut out = ModFiles::new();
    walk(dir, dir, &mut out);
    out
}

fn test_content() -> ModSource {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/test-content");
    ModSource {
        label: "data/test-content".into(),
        files: read_mod_dir(&dir),
    }
}

/// A second test mod. It inserts `test:phase/mod-tally` after the base noop phase and
/// `test:phase/mod-tail` before the base counter phase, both through its own content file.
fn second_mod() -> ModSource {
    let manifest = r#"{"id":"test-pipeline-mod","version":"0.1.0","tier":"data","engine":"^1.0.0","schemaVersion":1,"content":["content/*.json"],"patches":[]}"#;
    let content = r#"[{"kind":"turnPipeline","id":"test-pipeline-mod:turnPipeline/inserts","provenance":{"source":"test"},"phases":[
        {"id":"test:phase/mod-tally","rule":"test:noop","after":"test:phase/noop"},
        {"id":"test:phase/mod-tail","rule":"test:counter","before":"test:phase/counter"}
    ]}]"#;
    let mut files = ModFiles::new();
    files.insert("mod.json".into(), manifest.as_bytes().to_vec());
    files.insert("content/pipeline.json".into(), content.as_bytes().to_vec());
    ModSource {
        label: "test-pipeline-mod".into(),
        files,
    }
}

fn engine() -> Version {
    Version::new(1, 2, 0)
}

fn load(sources: Vec<ModSource>) -> Content {
    let loaded = load_mods(sources, &engine()).expect("mods load");
    build_content(&loaded).expect("records parse and intern")
}

/// The loader's pipeline input, turned into the session's `PhaseDef`s.
fn pipeline_from(content: &Content) -> TurnPipeline {
    let input = turn_pipeline_phases(content);
    let defs = |phases: &[TurnPhase]| -> Vec<PhaseDef> {
        phases
            .iter()
            .map(|p| PhaseDef {
                id: p.id.clone(),
                rule: p.rule.clone(),
                window: false,
                before: p.before.clone(),
                after: p.after.clone(),
            })
            .collect()
    };
    TurnPipeline::build(&defs(&input.base), &defs(&input.mods)).expect("valid pipeline")
}

fn ids(pipeline: &TurnPipeline) -> Vec<&str> {
    pipeline.phases().iter().map(|p| p.id.as_str()).collect()
}

fn seat(n: u32) -> SeatId {
    SeatId(n)
}

/// Two human seats with wizards and an open turn, running the loaded pipeline.
fn game(pipeline: TurnPipeline) -> SessionHost {
    let controllers: BTreeMap<SeatId, ControllerKind> = [
        (seat(0), ControllerKind::Local),
        (seat(1), ControllerKind::Remote),
    ]
    .into_iter()
    .collect();
    let mut host =
        SessionHost::sequential(GameState::new(7, 60, 40), controllers).with_pipeline(pipeline);
    for (s, controller) in [
        (0, SeatController::LocalHuman),
        (1, SeatController::RemoteHuman),
    ] {
        host.submit(
            seat(s),
            Command::SetSeat {
                seat: seat(s),
                controller,
            },
        )
        .unwrap();
        host.submit(seat(s), Command::CreateWizard { seat: seat(s) })
            .unwrap();
    }
    host
}

#[test]
fn the_test_pipeline_loads_as_a_content_record() {
    let content = load(vec![test_content()]);
    let input = turn_pipeline_phases(&content);
    let base: Vec<&str> = input.base.iter().map(|p| p.id.as_str()).collect();
    assert_eq!(base, [NOOP, COUNTER, TURN_START]);
    assert!(input.mods.is_empty());
    assert_eq!(ids(&pipeline_from(&content)), [NOOP, COUNTER, TURN_START]);
}

#[test]
fn a_second_mod_phase_runs_in_its_anchored_position() {
    let content = load(vec![test_content(), second_mod()]);
    let pipeline = pipeline_from(&content);
    assert_eq!(
        ids(&pipeline),
        [
            NOOP,
            "test:phase/mod-tally",
            "test:phase/mod-tail",
            COUNTER,
            TURN_START
        ]
    );

    let mut host = game(pipeline);
    host.turn_ready(seat(0)).unwrap();
    host.turn_ready(seat(1)).unwrap();
    host.run_end_of_turn().unwrap();
    let ran: Vec<String> = host
        .log()
        .iter()
        .filter_map(|entry| match &entry.input {
            Input::Command {
                cmd: Command::SysPhase { phase, .. },
            } => Some(phase.clone()),
            _ => None,
        })
        .collect();
    assert_eq!(
        ran,
        [
            NOOP,
            "test:phase/mod-tally",
            "test:phase/mod-tail",
            COUNTER,
            TURN_START
        ]
    );
}

#[test]
fn the_order_of_the_mods_given_to_the_loader_does_not_change_the_pipeline() {
    let forward = load(vec![test_content(), second_mod()]);
    let backward = load(vec![second_mod(), test_content()]);
    assert_eq!(
        ids(&pipeline_from(&forward)),
        ids(&pipeline_from(&backward))
    );
}
