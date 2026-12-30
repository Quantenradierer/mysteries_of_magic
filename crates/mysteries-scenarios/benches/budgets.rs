//! Native benchmarks with budgets (T-116, architecture §14, NFR-04).
//!
//! Each benchmark has two gates, both checked after criterion has run:
//!
//! - an absolute budget from the Core column of §14 (or the large-mod column where the
//!   core one does not exist), in nanoseconds, in `BUDGETS_NS`;
//! - a regression gate: the mean must stay within 110% of the stored baseline in
//!   `benches/baseline.json` (integer maths, so the rule maths lints stay clean).
//!
//! Record the baseline on the reference runner with `MYSTERIES_BENCH_RECORD=1 cargo bench -p
//! mysteries-scenarios --bench budgets`, and commit the file with the reason. Run the gate with the
//! same cargo command without the variable. It is not part of `pnpm check`: the benches take
//! several minutes. Tolerant runner settings: see design.
//!
//! The harness is `test = false` and `harness = false`, so `cargo test` never builds or runs it.
//! Everything here uses the scenario builder's test content, which is neutral (the Core data
//! mod is not transcribed yet, T-124 to T-126). The map is 60 x 40 with 5 seats, except the
//! large save load (240 x 160, 14 seats), which has no content pipeline.

use std::collections::BTreeMap;
use std::fs;
use std::hint::black_box;
use std::path::PathBuf;
use std::time::Duration;

use criterion::{BatchSize, Criterion};
use mysteries_core::{Command, EventKind};
use mysteries_map::TileRef;
use mysteries_modhost::RulesetLock;
use mysteries_persist::{initial_state, GameSetup, SaveMeta, TurnMode};
use mysteries_rules::EffectIndex;
use mysteries_scenarios::Scenario;
use mysteries_session::explain::{debug_rules, explain, ExplainQuery, ExplainSubject, DEBUG_STAT};
use mysteries_session::{ControllerKind, HostMsg, SessionHost};
use mysteries_std::ids::SeatId;

const AT: &str = "T-116";
const SEED: u64 = 116;
const CORE_SEATS: u8 = 5;
const LARGE_SEATS: u8 = 14;
const MOVE_TILES: u16 = 10;

const MS: u64 = 1_000_000;
const SECOND: u64 = 1_000_000_000;

/// Absolute budgets, in ns, from architecture §14 (native, core column).
const BUDGETS_NS: &[(&str, u64)] = &[
    ("move/apply_10_tiles", 2 * MS),
    ("end_of_turn/core_5_seats", 50 * MS),
    ("explain/world_debug_stat", MS),
    ("load/core_5_seats", 300 * MS),
    ("load/large_14_seats", 2 * SECOND),
];

/// Regression tolerance: fail above `base * 110 / 100`, and never for less than `NOISE_FLOOR_NS`
/// more than the baseline (a 150 ns explain is 20% over 120 ns on scheduler jitter alone).
const TOLERANCE_PERCENT: u64 = 110;
const NOISE_FLOOR_NS: u64 = 50_000;

const BASELINE_FILE: &str = "benches/baseline.json";

/// Benchmark names, in run order. Each has a budget or a baseline entry, or both.
const NAMES: &[&str] = &[
    "move/apply_10_tiles",
    "end_of_turn/core_5_seats",
    "explain/world_debug_stat",
    "save/core_5_seats",
    "load/core_5_seats",
    "load/large_14_seats",
];

fn t(x: u16, y: u16) -> TileRef {
    TileRef { plane: 0, x, y }
}

/// The unit a message's `Spawned` event names.
fn spawned(msg: &HostMsg) -> u32 {
    msg.events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::Spawned { unit, .. } => Some(unit),
            _ => None,
        })
        .expect("a spawn event")
}

fn setup_for(width: u16, height: u16) -> GameSetup {
    GameSetup {
        seed: SEED,
        width,
        height,
        debug: true,
        new_game: None,
        online: false,
        turn: TurnMode::Sequential,
        map_demo: false,
        script_mods: Vec::new(),
    }
}

/// A sequential host with `seats` local human seats and a wizard each, as setup commands.
fn host_with_seats(setup: &GameSetup, seats: u8) -> SessionHost {
    let state = initial_state(setup).expect("the bench setup is valid");
    let controllers: BTreeMap<SeatId, ControllerKind> = (0..seats)
        .map(|s| (SeatId(s.into()), ControllerKind::Local))
        .collect();
    let mut host = SessionHost::sequential(state, controllers);
    for s in 0..seats {
        let seat = SeatId(s.into());
        for cmd in [
            Command::SetSeat {
                seat,
                controller: mysteries_core::state::SeatController::LocalHuman,
            },
            Command::CreateWizard { seat },
        ] {
            host.submit(seat, cmd).expect("seat setup is accepted");
        }
    }
    host
}

/// A scenario with a plain road of `MOVE_TILES + 1` tiles and one spawned unit at its start.
fn move_setup() -> (Scenario, u32) {
    let mut s = Scenario::new(AT);
    s.with_test_content().hotseat(SEED, 1);
    let plain = s.terrain_code("test:terrain/plain");
    for x in 0..=MOVE_TILES {
        s.set_terrain(0, x, 0, plain);
    }
    let unit = spawned(&s.submit(0, Command::Spawn { x: 0, y: 0 }));
    (s, unit)
}

/// A core-sized new game (capitals, wizards) with every seat ready, so the next end of turn
/// is due.
fn end_of_turn_setup() -> Scenario {
    let mut s = Scenario::new(AT);
    s.with_test_content().new_game(SEED, CORE_SEATS);
    for seat in 0..CORE_SEATS {
        s.ready(seat);
    }
    s
}

fn save_meta() -> SaveMeta {
    SaveMeta {
        title: AT.into(),
        saved_at: "2026-12-04T10:00:00Z".into(),
        lock: RulesetLock {
            engine: "0.0.1".into(),
            mods: Vec::new(),
            options: BTreeMap::new(),
        },
    }
}

/// Where criterion writes its estimates. `CARGO_TARGET_DIR` if set, else the workspace target.
fn criterion_dir() -> PathBuf {
    let target = std::env::var_os("CARGO_TARGET_DIR").map_or_else(
        || PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../target"),
        PathBuf::from,
    );
    target.join("criterion")
}

fn bench_all(c: &mut Criterion) {
    c.bench_function("move/apply_10_tiles", |b| {
        b.iter_batched(
            move_setup,
            |(mut s, unit)| {
                let path = (0..=MOVE_TILES).map(|x| t(x, 0)).collect();
                black_box(s.submit(
                    0,
                    Command::UnitMove {
                        units: vec![unit],
                        path,
                    },
                ))
            },
            BatchSize::PerIteration,
        );
    });

    c.bench_function("end_of_turn/core_5_seats", |b| {
        b.iter_batched(
            end_of_turn_setup,
            |mut s| black_box(s.end_turn_events()),
            BatchSize::PerIteration,
        );
    });

    let core = setup_for(60, 40);
    let host = host_with_seats(&core, 1);
    let rules = debug_rules();
    let effects = EffectIndex::new();
    let query = ExplainQuery {
        stat: DEBUG_STAT.0,
        subject: ExplainSubject::World,
    };
    c.bench_function("explain/world_debug_stat", |b| {
        b.iter(|| black_box(explain(&host, &rules, &effects, SeatId(0), &query).expect("explain")));
    });

    let core_host = host_with_seats(&core, CORE_SEATS);
    c.bench_function("save/core_5_seats", |b| {
        b.iter(|| {
            black_box(mysteries_persist::save(
                &core_host,
                &core,
                save_meta(),
            ))
        });
    });
    let core_bytes = mysteries_persist::save(&core_host, &core, save_meta())
        .expect("the core save is accepted");
    c.bench_function("load/core_5_seats", |b| {
        b.iter(|| black_box(mysteries_persist::load(&core_bytes).expect("load")));
    });

    let large = setup_for(240, 160);
    let large_host = host_with_seats(&large, LARGE_SEATS);
    let large_bytes = mysteries_persist::save(&large_host, &large, save_meta())
        .expect("the large save is accepted");
    c.bench_function("load/large_14_seats", |b| {
        b.iter(|| black_box(mysteries_persist::load(&large_bytes).expect("load")));
    });
}

/// The median point estimate in ns for one benchmark, from criterion's `estimates.json`. The
/// median, not the mean: one slow sample from a busy runner moves the mean far more.
fn median_ns(name: &str) -> Result<u64, String> {
    // Criterion turns the `/` of a benchmark id into `_` in its directory names.
    let dir = name.replace('/', "_");
    let path = criterion_dir().join(dir).join("new").join("estimates.json");
    let text = fs::read_to_string(&path).map_err(|e| format!("{}: {e}", path.display()))?;
    let value: serde_json::Value =
        serde_json::from_str(&text).map_err(|e| format!("{}: {e}", path.display()))?;
    let point = value["median"]["point_estimate"]
        .as_f64()
        .ok_or_else(|| format!("{name}: no median in estimates"))?;
    // A cast, not arithmetic: nanoseconds fit in u64 with room to spare.
    Ok(point as u64)
}

fn baseline_path() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(BASELINE_FILE)
}

fn read_baseline() -> Result<BTreeMap<String, u64>, String> {
    let path = baseline_path();
    let text = fs::read_to_string(&path).map_err(|e| format!("{}: {e}", path.display()))?;
    serde_json::from_str(&text).map_err(|e| format!("{}: {e}", path.display()))
}

/// Checks each benchmark against its budget and baseline. Returns the failures, one line each.
fn gate(record: bool) -> Result<Vec<String>, String> {
    let mut measured = BTreeMap::new();
    for name in NAMES {
        measured.insert((*name).to_string(), median_ns(name)?);
    }
    if record {
        let text = serde_json::to_string_pretty(&measured).map_err(|e| e.to_string())?;
        fs::write(baseline_path(), format!("{text}\n")).map_err(|e| e.to_string())?;
        println!("recorded {}", baseline_path().display());
        return Ok(Vec::new());
    }
    let baseline = read_baseline()?;
    let mut failures = Vec::new();
    for (name, now) in &measured {
        if let Some((_, budget)) = BUDGETS_NS.iter().find(|(n, _)| n == name) {
            if now > budget {
                failures.push(format!("{name}: {now} ns is over the {budget} ns budget"));
            }
        }
        match baseline.get(name) {
            None => failures.push(format!(
                "{name}: no baseline (record one, see benches/budgets.rs)"
            )),
            Some(base) if *now * 100 > base * TOLERANCE_PERCENT && *now > base + NOISE_FLOOR_NS => {
                failures.push(format!(
                    "{name}: {now} ns is more than 10% over the {base} ns baseline"
                ));
            }
            Some(_) => {}
        }
    }
    Ok(failures)
}

fn main() {
    // Each bench must do what it claims before it is timed: the move is accepted and the end of
    // turn raises events. A bench that silently does nothing would look fast.
    let (mut s, unit) = move_setup();
    let path = (0..=MOVE_TILES).map(|x| t(x, 0)).collect();
    s.submit(
        0,
        Command::UnitMove {
            units: vec![unit],
            path,
        },
    );
    let mut s = end_of_turn_setup();
    assert!(
        !s.end_turn_events().is_empty(),
        "the core end of turn raised no events"
    );

    let record = std::env::var_os("MYSTERIES_BENCH_RECORD").is_some();
    let mut criterion = Criterion::default()
        .output_directory(&criterion_dir())
        .sample_size(30)
        .warm_up_time(Duration::from_millis(500))
        .measurement_time(Duration::from_secs(4))
        .configure_from_args();
    bench_all(&mut criterion);
    criterion.final_summary();

    match gate(record) {
        Ok(failures) if failures.is_empty() => {
            println!("bench gate: all budgets and baselines hold")
        }
        Ok(failures) => {
            for line in &failures {
                eprintln!("bench gate: {line}");
            }
            std::process::exit(1);
        }
        Err(e) => {
            eprintln!("bench gate: {e}");
            std::process::exit(1);
        }
    }
}
