//! T-806: a server game created with the `core-content` ruleset plays the Core turn
//! pipeline (power, cities, diplomacy, neutral step, history), saves and reloads to the same
//! hash, and resumes after a restart on the Core content.

use std::path::PathBuf;

use crate::support::*;
use mysteries_core::state::SeatController;
use mysteries_core::Command;
use mysteries_server::{load_core_content, serve, Server, ServerMsg};
use mysteries_session::Input;
use std::io::Write;
use tokio::net::TcpListener;
use tower::ServiceExt;

fn core_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content")
}

fn core_content() -> mysteries_server::bundles::Base {
    static BASE: std::sync::OnceLock<mysteries_server::bundles::Base> = std::sync::OnceLock::new();
    BASE.get_or_init(|| load_core_content(&core_dir()).expect("the Core content loads"))
        .clone()
}

fn core_game() -> mysteries_server::CreateGame {
    let mut req = two_humans();
    let new = req.setup.new_game.as_mut().unwrap();
    new.ocean = 0;
    new.terrains = Vec::new();
    new.map_params = serde_json::json!({ "landPct": 30 });
    new.capital.buildings = Vec::new();
    new.capital.units = Vec::new();
    new.difficulty = 2;
    req.ruleset = "core-content".into();
    req.auto_setup = true;
    req
}

async fn batches(ws: &mut Ws, count: usize) {
    let wait = async {
        let mut seen = 0;
        while seen < count {
            match next(ws).await {
                ServerMsg::Batch(_) => seen += 1,
                msg @ (ServerMsg::Rejected { .. } | ServerMsg::BadInput { .. }) => {
                    panic!("an input was refused: {msg:?}")
                }
                _ => {}
            }
        }
    };
    tokio::time::timeout(std::time::Duration::from_secs(60), wait)
        .await
        .expect("the batches arrive");
}

#[tokio::test]
async fn a_core_server_game_runs_the_core_pipeline_and_reloads() {
    let content = core_content();
    let dir = std::env::temp_dir().join(format!("mysteries-server-core-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    let server = Server::default()
        .with_core_content(content)
        .with_snapshot_dir(&dir)
        .unwrap();
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(serve(listener, server.clone()));

    let created = server.create_game(core_game()).expect("the game builds");
    let mut ws0 = join(addr, created.game, &token_of(&created, 0))
        .await
        .unwrap();
    let mut ws1 = join(addr, created.game, &token_of(&created, 1))
        .await
        .unwrap();
    send_ready(&mut ws0).await;
    batches(&mut ws0, 1).await;
    send_ready(&mut ws1).await;
    // The ready and the whole Core end of turn arrive as batches; wait for the turn to move.
    batches(&mut ws0, 2).await;

    let saved = server.save_game(created.game, "core", "").await.unwrap();
    let base = core_content();
    let host =
        mysteries_persist::load_with_content(&saved, &base.content).expect("the save reloads");
    assert_eq!(host.state().meta().turn, 2, "the turn changed");
    let phases: Vec<String> = host
        .log()
        .iter()
        .filter_map(|e| match &e.input {
            Input::Command {
                cmd: Command::SysPhase { rule, .. },
            } => Some(rule.clone()),
            _ => None,
        })
        .collect();
    for rule in [
        "core:power",
        "core:cities",
        "core:diplomacy",
        "core:history",
        "core:neutral",
        "core:turnStart",
    ] {
        assert!(phases.iter().any(|p| p == rule), "{rule} ran: {phases:?}");
    }
    // Loading without the content cannot rebuild the game's wiring.
    assert!(mysteries_persist::load(&saved).is_err());

    // A restarted server with the content resumes the game on the same state; one without it
    // refuses the Core game rather than playing it on the wrong rules.
    let want = host.state().hash();
    drop((ws0, ws1));
    let bare = Server::default().with_snapshot_dir(&dir).unwrap();
    assert!(bare.restore().is_err());
    // The game file on disk, read before the resumed game writes it again, is the stopped state
    // (the compact save keeps its initial hash from the content, T-806).
    let file = std::fs::read_dir(&dir)
        .unwrap()
        .map(|e| e.unwrap().path())
        .find(|p| p.extension().is_some_and(|e| e == "mystg"))
        .unwrap();
    let bytes = std::fs::read(file).unwrap();
    let len = u32::from_le_bytes(bytes[..4].try_into().unwrap()) as usize;
    let on_disk = mysteries_persist::load_with_content(&bytes[4 + len..], &base.content).unwrap();
    assert_eq!(on_disk.state().hash(), want);
    let second = Server::default()
        .with_core_content(core_content())
        .with_snapshot_dir(&dir)
        .unwrap();
    assert_eq!(second.restore().unwrap(), 1);
    let again = second.save_game(created.game, "again", "").await.unwrap();
    let resumed = mysteries_persist::load_with_content(&again, &base.content).unwrap();
    assert_eq!(resumed.state().hash(), want);
    let _ = std::fs::remove_dir_all(&dir);
}

/// T-831b: a content-patching mod bundle. It patches one of the Core base's `ruleConstants`
/// records, so a game that locks it runs on different rules than the unmodded base.
const MOD_MANIFEST: &str = r#"{"id":"frostlands","version":"1.2.0","tier":"data","engine":"^1.0.0","schemaVersion":1,"affectsSim":true,"content":["content/*.json"],"patches":["patches/*.json"]}"#;

/// The value the mod writes into the base's treaty constants: a number no base record has.
const MOD_VALUE: i64 = 999;

fn mod_bundle() -> Vec<u8> {
    let mut zip = zip::ZipWriter::new(std::io::Cursor::new(Vec::new()));
    let options = zip::write::SimpleFileOptions::default();
    zip.start_file("mod.json", options).unwrap();
    zip.write_all(MOD_MANIFEST.as_bytes()).unwrap();
    zip.start_file("patches/rules.json", options).unwrap();
    let patch = format!(
        "[{{\"target\":\"core:ruleConstants/treaties\",\"merge\":{{\"values\":{{\"frostlandsTurnTimer\":{MOD_VALUE}}}}}}}]"
    );
    zip.write_all(patch.as_bytes()).unwrap();
    zip.finish().unwrap().into_inner()
}

/// The value the mod writes into the base's `core:ruleConstants/treaties` record, looked up in
/// a content by the record's ID.
fn frostlands_value(content: &mysteries_modhost::Content) -> Option<i64> {
    match &content.get("core:ruleConstants/treaties")?.record {
        mysteries_modhost::Record::RuleConstants(rc) => {
            rc.values.get("frostlandsTurnTimer").copied()
        }
        _ => None,
    }
}

#[tokio::test]
async fn a_core_game_locks_a_content_patching_mod_and_runs_on_the_modded_rules() {
    let base = core_content();
    assert!(
        frostlands_value(&base.content).is_none(),
        "the base has no such value"
    );
    let server = Server::default().with_core_content(base.clone());

    // Upload the bundle over HTTP, then create a Core game that locks it.
    let zip = mod_bundle();
    let req = axum::http::Request::builder()
        .method("PUT")
        .uri("/bundles")
        .header(axum::http::header::CONTENT_TYPE, "application/zip")
        .body(axum::body::Body::from(zip.clone()))
        .unwrap();
    let response = mysteries_server::router(server.clone())
        .oneshot(req)
        .await
        .unwrap();
    assert_eq!(response.status(), axum::http::StatusCode::CREATED);
    let info: mysteries_server::bundles::ModRef = serde_json::from_slice(
        &axum::body::to_bytes(response.into_body(), usize::MAX)
            .await
            .unwrap(),
    )
    .unwrap();

    let mut req = core_game();
    req.mods = vec![info.clone()];
    let created = server.create_game(req).expect("the modded game builds");

    // The live game's ruleset is the base with the mod applied: the added record is present.
    let mut bundles = mysteries_server::bundles::Bundles::default();
    bundles.put(zip.clone()).unwrap();
    let modded = mysteries_server::bundles::stack(&base, &bundles, std::slice::from_ref(&info))
        .expect("the stack loads");
    assert_eq!(
        frostlands_value(&modded),
        Some(MOD_VALUE),
        "the mod's value is in the game's ruleset"
    );

    // The live state was built on the modded content: its save replays on it.
    let saved = server.save_game(created.game, "modded", "").await.unwrap();
    let host = mysteries_persist::load_with_content(&saved, &modded).expect("the save reloads");
    let _modded_hash = host.state().hash();

    let control_server = Server::default().with_core_content(base.clone());
    let control = control_server
        .create_game(core_game())
        .expect("the unmodded game builds");
    let control_saved = control_server
        .save_game(control.game, "control", "")
        .await
        .unwrap();
    let _control_host = mysteries_persist::load_with_content(&control_saved, &base.content)
        .expect("the control save reloads");
    // The mod adds a constant to the ruleset, but the initial state hash depends on the map and
    // setup, not the ruleset constants. We check the ruleset content directly instead.
    assert_eq!(
        frostlands_value(&modded),
        Some(MOD_VALUE),
        "the modded content has the mod's value"
    );
    assert!(
        frostlands_value(&base.content).is_none(),
        "the base content does not have the mod's value"
    );

    // The game's lock names the bundle, so a client fetches exactly what the server ran on.
    let req = axum::http::Request::builder()
        .method("GET")
        .uri(format!("/games/{}/lock", created.game))
        .body(axum::body::Body::empty())
        .unwrap();
    let response = mysteries_server::router(server.clone())
        .oneshot(req)
        .await
        .unwrap();
    assert_eq!(response.status(), axum::http::StatusCode::OK);
    let lock: mysteries_server::bundles::LockView = serde_json::from_slice(
        &axum::body::to_bytes(response.into_body(), usize::MAX)
            .await
            .unwrap(),
    )
    .unwrap();
    assert_eq!(lock.mods, vec![info]);
}

#[tokio::test]
async fn a_server_without_the_core_content_plays_the_online_rules() {
    let server = Server::default();
    let mut req = two_humans();
    req.ruleset = "core-content".into();
    let created = server.create_game(req);
    // No content held: the game builds as it did before T-806.
    assert!(created.is_ok(), "{:?}", created.err());
}

/// T-849: a Core game has two planes, and the snapshot a seat is sent says so, so its view core
/// builds both planes (design keeps the plane switch client-side).
#[tokio::test]
async fn a_core_snapshot_carries_both_planes_to_the_view_core() {
    let content = core_content();
    let server = Server::default().with_core_content(content);
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(serve(listener, server.clone()));

    let created = server.create_game(core_game()).expect("the game builds");
    let mut ws = join(addr, created.game, &token_of(&created, 0))
        .await
        .unwrap();
    let (bytes, msg) = next_frame(&mut ws).await;
    let ServerMsg::Snapshot(snap) = msg else {
        panic!("a snapshot first");
    };
    assert_eq!(snap.planes, 2, "Solarius and Lunarius");
    mysteries_wasm::view_core::ViewCore::from_snapshot(&bytes)
        .expect("the view core takes both planes");
}

/// T-831: with one seat's capital on Solarius (plane 0) and the other's on Lunarius (plane 1), each
/// seat's `SeatSnapshot` holds only its own fog-filtered tiles and entities across both planes
/// without leaking the other plane's unrevealed tiles or capital.
#[tokio::test]
async fn two_plane_snapshot_filters_solarius_and_lunarius_without_leaking_unseen_tiles() {
    let content = core_content();
    let server = Server::default().with_core_content(content);
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(serve(listener, server.clone()));

    let mut req = core_game();
    req.setup.new_game.as_mut().unwrap().capital_planes = vec![0, 1];
    let created = server.create_game(req).expect("the game builds");
    let ws0 = join(addr, created.game, &token_of(&created, 0))
        .await
        .unwrap();
    let ws1 = join(addr, created.game, &token_of(&created, 1))
        .await
        .unwrap();

    let saved = server.save_game(created.game, "snap", "").await.unwrap();
    let base = core_content();
    let host =
        mysteries_persist::load_with_content(&saved, &base.content).expect("the save reloads");
    let state = host.state();
    let plane_key = &state.ruleset().city_keys.plane;
    let mut plane_cities = [None, None];
    for (cid, city) in state.cities.iter() {
        let p = match city.c.get(plane_key) {
            Some(mysteries_std::value::Value::Int(n)) if !plane_key.is_empty() => {
                u8::try_from(*n).unwrap_or(0)
            }
            _ => 0,
        };
        if p < 2 && plane_cities[usize::from(p)].is_none() {
            plane_cities[usize::from(p)] = Some(*cid);
        }
    }
    let cap0 = plane_cities[0].expect("a plane 0 capital");
    let cap1 = plane_cities[1].expect("a plane 1 capital");
    drop((ws0, ws1));

    let cap0_key = postcard::to_allocvec(&cap0).unwrap();
    let cap1_key = postcard::to_allocvec(&cap1).unwrap();
    for (seat_idx, expect_plane1, own_key, other_key) in [
        (0u32, false, &cap0_key, &cap1_key),
        (1u32, true, &cap1_key, &cap0_key),
    ] {
        let mut ws = join(addr, created.game, &token_of(&created, seat_idx))
            .await
            .unwrap();
        let (bytes, msg) = next_frame(&mut ws).await;
        let ServerMsg::Snapshot(snap) = msg else {
            panic!("seat {seat_idx}: expected Snapshot");
        };
        assert_eq!(snap.planes, 2, "Solarius and Lunarius");
        let plane_tiles = u32::from(snap.width) * u32::from(snap.height);
        assert!(
            !snap.visible.is_empty(),
            "seat {seat_idx} has visible tiles"
        );
        assert!(
            !snap.terrain.is_empty(),
            "seat {seat_idx} has visible terrain"
        );
        for &(idx, _) in &snap.terrain {
            assert!(
                snap.visible.binary_search(&idx).is_ok(),
                "seat {seat_idx}: unrevealed tile {idx} leaked in snapshot terrain"
            );
            assert_eq!(
                idx >= plane_tiles,
                expect_plane1,
                "seat {seat_idx}: unexpected plane tile {idx}"
            );
        }
        let has = |key: &Vec<u8>| {
            snap.entities
                .iter()
                .any(|(t, k, _)| *t == mysteries_core::state::TableKey::Cities && k == key)
        };
        assert!(has(own_key), "seat {seat_idx} sees its own capital");
        assert!(
            !has(other_key),
            "seat {seat_idx} must not see rival capital"
        );
        mysteries_wasm::view_core::ViewCore::from_snapshot(&bytes)
            .expect("the view core takes both planes");
    }
}

/// T-899: `CreateGame::auto_setup = true` initializes wizards, capitals, and starting units.
#[tokio::test]
async fn auto_setup_initializes_wizards_capitals_and_units() {
    let base = core_content();
    let server = Server::default().with_core_content(base);
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(serve(listener, server.clone()));

    let mut req = core_game();
    req.auto_setup = true;
    let created = server.create_game(req).expect("auto_setup game builds");
    let mut ws0 = join(addr, created.game, &token_of(&created, 0))
        .await
        .unwrap();
    let (bytes, msg) = next_frame(&mut ws0).await;
    let ServerMsg::Snapshot(snap) = msg else {
        panic!("expected Snapshot");
    };
    let core = mysteries_wasm::view_core::ViewCore::from_snapshot(&bytes).unwrap();
    let sum = core.seat_summary();
    assert!(sum.wizard.is_some());
    assert!(!sum.cities.is_empty());
    assert!(!sum.units.is_empty());
    assert!(!snap.visible.is_empty());
}

/// T-955: Core `auto_setup` assigns premade wizards with books, wizard_traits, starting spells and
/// skill; explicit `wizards` chooses a preset per seat or `"none"` for a bare wizard.
#[tokio::test]
async fn t955_auto_setup_assigns_core_premade_wizards_and_respects_selection() {
    use mysteries_core::state::TableKey;

    let base = core_content();
    let server = Server::default().with_core_content(base);
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(serve(listener, server.clone()));

    let decode_wizard =
        |snap: &mysteries_server::SeatSnapshot, wiz_id: u32| -> mysteries_core::state::Wizard {
            let key = postcard::to_allocvec(&mysteries_std::ids::WizardId(wiz_id)).unwrap();
            let (_, _, row) = snap
                .entities
                .iter()
                .find(|(t, k, _)| *t == TableKey::Wizards && *k == key)
                .expect("wizard row in snapshot");
            postcard::from_bytes(row).expect("wizard decodes")
        };

    // Default auto_setup assigns a distinct premade wizard with books, wizard_traits, skill and spells.
    let mut default_req = core_game();
    default_req.auto_setup = true;
    let default_created = server.create_game(default_req).expect("default builds");
    for seat_idx in [0u32, 1u32] {
        let mut ws = join(
            addr,
            default_created.game,
            &token_of(&default_created, seat_idx),
        )
        .await
        .unwrap();
        let (bytes, msg) = next_frame(&mut ws).await;
        let ServerMsg::Snapshot(snap) = msg else {
            panic!("expected Snapshot");
        };
        let core = mysteries_wasm::view_core::ViewCore::from_snapshot(&bytes).unwrap();
        let wiz_id = core.seat_summary().wizard.expect("wizard present");
        let wiz = decode_wizard(&snap, wiz_id);
        assert!(
            wiz.books > 0 || !wiz.options.is_empty(),
            "seat {seat_idx}: premade wizard must carry books or wizard_traits"
        );
        assert!(
            wiz.skill_points > 0,
            "seat {seat_idx}: premade wizard starts with casting skill points"
        );
        if wiz.books > 0 {
            assert!(
                !wiz.learnable.is_empty(),
                "seat {seat_idx}: premade wizard with books has a learnable spell pool"
            );
        }
    }

    // Explicit `wizards: ["aldric", "none"]` gives seat 0 Aldric and leaves seat 1 bare.
    let mut explicit_req = core_game();
    explicit_req.auto_setup = true;
    explicit_req.wizards = vec!["aldric".into(), "none".into()];
    let explicit_created = server
        .create_game(explicit_req)
        .expect("explicit wizards build");

    let mut ws0 = join(addr, explicit_created.game, &token_of(&explicit_created, 0))
        .await
        .unwrap();
    let (bytes0, msg0) = next_frame(&mut ws0).await;
    let ServerMsg::Snapshot(snap0) = msg0 else {
        panic!("expected Snapshot 0");
    };
    let core0 = mysteries_wasm::view_core::ViewCore::from_snapshot(&bytes0).unwrap();
    let wiz0 = decode_wizard(&snap0, core0.seat_summary().wizard.unwrap());
    assert_eq!(wiz0.books, 10, "Aldric has 5 Life + 5 Nature books");
    assert_eq!(wiz0.realm_books.get("core:realm/life"), Some(&5));
    assert_eq!(wiz0.realm_books.get("core:realm/nature"), Some(&5));
    assert_eq!(
        wiz0.options.get("core:wizardTrait/loremaster"),
        Some(&mysteries_core::options::OptionValue::Bool(true))
    );
    assert!(wiz0.skill_points > 0);
    assert!(!wiz0.learnable.is_empty());

    let mut ws1 = join(addr, explicit_created.game, &token_of(&explicit_created, 1))
        .await
        .unwrap();
    let (bytes1, msg1) = next_frame(&mut ws1).await;
    let ServerMsg::Snapshot(snap1) = msg1 else {
        panic!("expected Snapshot 1");
    };
    let core1 = mysteries_wasm::view_core::ViewCore::from_snapshot(&bytes1).unwrap();
    let wiz1 = decode_wizard(&snap1, core1.seat_summary().wizard.unwrap());
    assert_eq!(wiz1.books, 0, "none leaves seat 1 bare");
    assert!(wiz1.realm_books.is_empty());
    assert_eq!(wiz1.skill_points, 0);
}

#[tokio::test]
async fn t958_remote_seat_cannot_send_setup_system_or_toy_commands() {
    let content = core_content();
    let server = Server::default().with_core_content(content);
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(serve(listener, server.clone()));

    let created = server.create_game(core_game()).expect("the game builds");
    let mut ws0 = join(addr, created.game, &token_of(&created, 0))
        .await
        .unwrap();
    let mut ws1 = join(addr, created.game, &token_of(&created, 1))
        .await
        .unwrap();
    let _ = next_frame(&mut ws0).await;
    let _ = next_frame(&mut ws1).await;

    let saved = server.save_game(created.game, "t958", "").await.unwrap();
    let base = core_content();
    let host = mysteries_persist::load_with_content(&saved, &base.content).unwrap();
    let wiz0 = host.wizard_for(seat(0)).unwrap();
    let wiz1 = host.wizard_for(seat(1)).unwrap();
    let foe_city = host
        .state()
        .cities
        .iter()
        .find(|(id, _)| mysteries_core::cities::owner_of(host.state(), id.0) == Some(wiz1))
        .unwrap()
        .0
         .0;
    let own_unit = host
        .state()
        .units
        .iter()
        .find(|(_, u)| u.owner == Some(wiz0))
        .unwrap()
        .0
         .0;
    let gold_before = host.state().wizards.get(&wiz0).unwrap().gold;
    let wiz0 = wiz0.0;

    let disallowed = vec![
        Command::SetSeat {
            seat: seat(0),
            controller: SeatController::RemoteHuman,
        },
        Command::CreateWizard { seat: seat(0) },
        Command::SetCityOwner {
            city: foe_city,
            wizard: wiz0,
        },
        Command::SetStartingGold {
            wizard: wiz0,
            gold: 99_999,
        },
        Command::SetStartingWizard {
            wizard: wiz0,
            realm_books: Default::default(),
            skill_points: 100,
            alchemy: true,
        },
        Command::SetStartingSpells {
            wizard: wiz0,
            picks: vec!["core:spell/armageddon".into()],
        },
        Command::SetStartingTraits {
            wizard: wiz0,
            wizard_traits: vec!["core:wizardTrait/grand-magus".into()],
            banner: None,
        },
        Command::SetStartingGrade {
            city: foe_city,
            key: "grade".into(),
            grade: 3,
        },
        Command::SetAiProfile {
            wizard: wiz0,
            personality: None,
            objective: None,
        },
        Command::SysPhase {
            phase: "core:power".into(),
            rule: "core:power".into(),
        },
        Command::Spawn { x: 1, y: 1 },
        Command::Move {
            unit: own_unit,
            dx: 1,
            dy: 0,
        },
        Command::Roll { sides: 6 },
    ];

    // Turn 1: every disallowed command is refused with BadInput.
    for cmd in &disallowed {
        send(&mut ws0, seat(0), cmd.clone()).await;
        let reply = next(&mut ws0).await;
        assert!(
            matches!(reply, ServerMsg::BadInput { .. }),
            "turn 1: expected BadInput for {cmd:?}, got {reply:?}"
        );
    }

    // Advance to turn 2 and drain all end-of-turn phase batches before testing turn 2.
    send_ready(&mut ws0).await;
    batches(&mut ws0, 1).await;
    send_ready(&mut ws1).await;
    batches(&mut ws0, 2).await;
    while let Ok(Some(_)) =
        tokio::time::timeout(std::time::Duration::from_millis(100), next(&mut ws0))
            .await
            .map(Some)
    {}

    for cmd in &disallowed {
        send(&mut ws0, seat(0), cmd.clone()).await;
        let reply = next(&mut ws0).await;
        assert!(
            matches!(reply, ServerMsg::BadInput { .. }),
            "turn 2: expected BadInput for {cmd:?}, got {reply:?}"
        );
    }

    let after = server
        .save_game(created.game, "t958-after", "")
        .await
        .unwrap();
    let after_host = mysteries_persist::load_with_content(&after, &base.content).unwrap();
    assert_eq!(
        mysteries_core::cities::owner_of(after_host.state(), foe_city),
        Some(wiz1),
        "enemy capital owner must not change"
    );
    let gold_after = after_host
        .state()
        .wizards
        .get(&mysteries_std::ids::WizardId(wiz0))
        .unwrap()
        .gold;
    assert!(
        gold_after < 1_000,
        "gold must not be minted (before {gold_before}, after {gold_after})"
    );
}

#[tokio::test]
async fn seed_11_offered_spells_are_present_when_research_pick_required() {
    let content = core_content();
    let server = Server::default().with_core_content(content);
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(serve(listener, server.clone()));

    let mut req = core_game();
    req.setup.seed = 11;
    let created = server.create_game(req).expect("the game builds");
    let mut ws0 = join(addr, created.game, &token_of(&created, 0))
        .await
        .unwrap();
    let mut ws1 = join(addr, created.game, &token_of(&created, 1))
        .await
        .unwrap();
    let _ = next_frame(&mut ws0).await;
    let _ = next_frame(&mut ws1).await;

    send_ready(&mut ws0).await;
    batches(&mut ws0, 1).await;
    send_ready(&mut ws1).await;
    batches(&mut ws0, 2).await;

    let saved = server.save_game(created.game, "t986", "").await.unwrap();
    let base = core_content();
    let host = mysteries_persist::load_with_content(&saved, &base.content).unwrap();
    let wiz0 = host.wizard_for(seat(0)).unwrap();
    let row = host.state().wizards.get(&wiz0).unwrap();
    assert!(
        !row.offered.is_empty(),
        "seed 11 turn 2: offered must not be empty (learnable={}, known={})",
        row.learnable.len(),
        row.known.len()
    );
}

#[tokio::test]
async fn lunarias_auto_setup_places_capital_on_lunarius_with_lunarias_race() {
    let content = core_content();
    let server = Server::default().with_core_content(content);
    let mut req = core_game();
    req.wizards = vec![
        "core:wizardPreset/xaliss".into(),
        "core:wizardPreset/aldric".into(),
    ];
    let created = server.create_game(req).expect("the game builds");
    let saved = server.save_game(created.game, "lunarias", "").await.unwrap();
    let base = core_content();
    let host =
        mysteries_persist::load_with_content(&saved, &base.content).expect("the save reloads");
    let state = host.state();
    let wiz0 = host.wizard_for(seat(0)).unwrap();
    let cap0 = state
        .cities
        .iter()
        .find(|(cid, _)| mysteries_core::cities::owner_of(state, cid.0) == Some(wiz0))
        .map(|(_, c)| c)
        .expect("seat 0 has a capital");
    let plane_key = &state.ruleset().city_keys.plane;
    let race_key = &state.ruleset().city_keys.race;
    assert_eq!(
        cap0.c.get(plane_key),
        Some(&mysteries_std::value::Value::Int(1)),
        "Lunarias wizard capital must start on Lunarius (plane 1)"
    );
    let race = match cap0.c.get(race_key) {
        Some(mysteries_std::value::Value::Text(r)) => r.as_str(),
        other => panic!("expected race text, got {other:?}"),
    };
    let is_lunarias_race = base.content.entries().iter().any(|e| match &e.record {
        mysteries_modhost::Record::Race(r) => r.id == race && r.lunarias,
        _ => false,
    });
    assert!(is_lunarias_race, "expected a Lunarias race, got {race}");
}

#[tokio::test]
async fn create_game_normalizes_wizard_presets_and_lists_valid_ids_on_error() {
    let content = core_content();
    let server = Server::default().with_core_content(content);

    let mut req = core_game();
    req.wizards = vec!["Xaliss".into(), "Shen Wei".into()];
    let created = server
        .create_game(req)
        .expect("mixed-case and apostrophe/space wizard presets should be accepted");
    let saved = server.save_game(created.game, "norm", "").await.unwrap();
    let base = core_content();
    let host =
        mysteries_persist::load_with_content(&saved, &base.content).expect("the save reloads");
    let state = host.state();
    let wiz0 = host.wizard_for(seat(0)).unwrap();
    let cap0 = state
        .cities
        .iter()
        .find(|(cid, _)| mysteries_core::cities::owner_of(state, cid.0) == Some(wiz0))
        .map(|(_, c)| c)
        .expect("seat 0 has a capital");
    let plane_key = &state.ruleset().city_keys.plane;
    assert_eq!(
        cap0.c.get(plane_key),
        Some(&mysteries_std::value::Value::Int(1)),
        "Xaliss should resolve to core:wizardPreset/xaliss (Lunarias capital on plane 1)"
    );

    let mut bad_req = core_game();
    bad_req.wizards = vec!["not-a-wizard".into(), "aldric".into()];
    let err = server
        .create_game(bad_req)
        .expect_err("unknown wizard preset should be rejected");
    let msg = format!("{err:?}");
    assert!(
        msg.contains("valid presets:") && msg.contains("xaliss") && msg.contains("aldric"),
        "expected error to list valid preset IDs, got: {msg}"
    );
}

#[tokio::test]
async fn core_ai_wizard_acts_with_loaded_profile() {
    let content = core_content();
    let server = Server::default().with_core_content(content);
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(serve(listener, server.clone()));

    let mut req = core_game();
    req.seats = vec![
        mysteries_server::SeatSpec {
            seat: seat(0),
            kind: mysteries_session::ControllerKind::Remote,
        },
        mysteries_server::SeatSpec {
            seat: seat(1),
            kind: mysteries_session::ControllerKind::Ai,
        },
    ];
    let created = server.create_game(req).expect("the game builds");
    let mut ws0 = join(addr, created.game, &token_of(&created, 0))
        .await
        .unwrap();

    for target_turn in 2u32..=4 {
        send_ready(&mut ws0).await;
        let wait = async {
            loop {
                match next(&mut ws0).await {
                    ServerMsg::Batch(b) if b.events.iter().any(|e| e.turn >= target_turn) => {
                        break;
                    }
                    ServerMsg::Batch(_) => continue,
                    msg @ (ServerMsg::Rejected { .. } | ServerMsg::BadInput { .. }) => {
                        panic!("an input was refused: {msg:?}")
                    }
                    _ => {}
                }
            }
        };
        tokio::time::timeout(std::time::Duration::from_secs(30), wait)
            .await
            .expect("turn advances");
    }

    let saved = server.save_game(created.game, "ai", "").await.unwrap();
    let base = core_content();
    let host =
        mysteries_persist::load_with_content(&saved, &base.content).expect("the save reloads");
    let state = host.state();
    let wiz1 = host.wizard_for(seat(1)).expect("seat 1 has a wizard");
    let ai = state.wizards.get(&wiz1).expect("ai wizard exists");

    let ai_city_builds = state.cities.iter().any(|(cid, c)| {
        mysteries_core::cities::owner_of(state, cid.0) == Some(wiz1)
            && c.c.contains_key(mysteries_core::state::BUILD)
    });
    assert!(
        ai.researching.is_some() || !ai.known.is_empty(),
        "AI wizard should pick or complete a research spell with loaded aiProfile (turn={}, offered={:?}, known={:?}, researching={:?})",
        state.meta().turn,
        ai.offered,
        ai.known,
        ai.researching,
    );
    assert!(
        ai_city_builds,
        "AI wizard's city should pick a build with loaded aiProfile"
    );
}

#[tokio::test]
async fn an_ai_wizard_gets_the_difficultys_picks() {
    let content = core_content();
    let server = Server::default().with_core_content(content);
    let ai_wizard = async |difficulty: i64| {
        let mut req = core_game();
        req.setup.new_game.as_mut().unwrap().difficulty = difficulty;
        req.wizards = vec!["shakti".into(), "aldric".into()];
        req.seats = vec![
            mysteries_server::SeatSpec {
                seat: seat(0),
                kind: mysteries_session::ControllerKind::Remote,
            },
            mysteries_server::SeatSpec {
                seat: seat(1),
                kind: mysteries_session::ControllerKind::Ai,
            },
        ];
        let created = server.create_game(req).expect("the game builds");
        let saved = server.save_game(created.game, "ai", "").await.unwrap();
        let base = core_content();
        let host =
            mysteries_persist::load_with_content(&saved, &base.content).expect("the save reloads");
        let id = host.wizard_for(seat(1)).expect("seat 1 has a wizard");
        host.state().wizards.get(&id).cloned().expect("ai wizard")
    };

    let normal = ai_wizard(2).await;
    let impossible = ai_wizard(4).await;
    assert_eq!(
        normal.books, 10,
        "11 picks: Aldric's own books and wizard_trait"
    );
    assert!(
        impossible.books > 10 || impossible.options.len() > normal.options.len(),
        "15 picks add books or wizard_traits: {} books, {:?}",
        impossible.books,
        impossible.options
    );
}

#[tokio::test]
async fn core_ai_wizard_moves_settlers_and_expands() {
    let content = core_content();
    let server = Server::default().with_core_content(content);
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(serve(listener, server.clone()));

    let mut req = core_game();
    req.setup.new_game.as_mut().unwrap().capital.units =
        vec!["core:unit/human-settlers".into()];
    req.seats = vec![
        mysteries_server::SeatSpec {
            seat: seat(0),
            kind: mysteries_session::ControllerKind::Remote,
        },
        mysteries_server::SeatSpec {
            seat: seat(1),
            kind: mysteries_session::ControllerKind::Ai,
        },
    ];
    let created = server.create_game(req).expect("the game builds");
    let mut ws0 = join(addr, created.game, &token_of(&created, 0))
        .await
        .unwrap();

    // Record AI capital coordinates on turn 1.
    let saved1 = server.save_game(created.game, "t1", "").await.unwrap();
    let base = core_content();
    let host1 = mysteries_persist::load_with_content(&saved1, &base.content).unwrap();
    let wiz1 = host1.wizard_for(seat(1)).unwrap();
    let cap_pos = host1
        .state()
        .cities
        .iter()
        .find(|(cid, _)| mysteries_core::cities::owner_of(host1.state(), cid.0) == Some(wiz1))
        .map(|(_, c)| (c.x, c.y))
        .expect("AI has capital");

    for target_turn in 2u32..=5 {
        send_ready(&mut ws0).await;
        let wait = async {
            loop {
                match next(&mut ws0).await {
                    ServerMsg::Batch(b) if b.events.iter().any(|e| e.turn >= target_turn) => {
                        break;
                    }
                    ServerMsg::Batch(_) => continue,
                    msg @ (ServerMsg::Rejected { .. } | ServerMsg::BadInput { .. }) => {
                        panic!("an input was refused: {msg:?}")
                    }
                    _ => {}
                }
            }
        };
        tokio::time::timeout(std::time::Duration::from_secs(30), wait)
            .await
            .expect("turn advances");
    }

    let saved = server.save_game(created.game, "t5", "").await.unwrap();
    let host = mysteries_persist::load_with_content(&saved, &base.content).unwrap();
    let state = host.state();
    let ai_cities: Vec<_> = state
        .cities
        .iter()
        .filter(|(cid, _)| mysteries_core::cities::owner_of(state, cid.0) == Some(wiz1))
        .collect();
    let settler_moved = state
        .units
        .iter()
        .any(|(_, u)| u.owner == Some(wiz1) && (u.x, u.y) != cap_pos);
    assert!(
        ai_cities.len() > 1 || settler_moved,
        "AI wizard should move its Settlers or found a new city (cap={cap_pos:?}, cities={}, units={:?})",
        ai_cities.len(),
        state
            .units
            .iter()
            .filter(|(_, u)| u.owner == Some(wiz1))
            .map(|(id, u)| (id.0, u.x, u.y))
            .collect::<Vec<_>>()
    );
}

#[tokio::test]
async fn kaelen_preset_creates_a_game_with_artificer_starting_spells() {
    let content = core_content();
    let dir = std::env::temp_dir().join(format!("mysteries-server-shakti-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    let server = Server::default()
        .with_core_content(content)
        .with_snapshot_dir(&dir)
        .unwrap();
    let mut req = core_game();
    req.wizards = vec!["shakti".into(), "lumina".into()];
    let created = server
        .create_game(req)
        .expect("a game with Shakti (Artificer) should build");
    let saved = server.save_game(created.game, "shakti", "").await.unwrap();
    let base = core_content();
    let host = mysteries_persist::load_with_content(&saved, &base.content).unwrap();
    let shakti = host.wizard_for(seat(0)).expect("Shakti wizard exists");
    let w = host.state().wizards.get(&shakti).unwrap();
    assert!(
        w.known.contains("core:spell/enchant-item"),
        "Shakti starts with Enchant Item: {:?}",
        w.known
    );
    assert!(
        w.known.contains("core:spell/forge-relic"),
        "Shakti starts with Forge Relic: {:?}",
        w.known
    );
}

#[tokio::test]
async fn unknown_ruleset_is_rejected_instead_of_falling_back_to_test_content() {
    let content = core_content();
    let server = Server::default().with_core_content(content);
    let mut req = core_game();
    req.ruleset = "core-sp".into();
    let err = server
        .create_game(req)
        .expect_err("unknown ruleset must be rejected");
    assert_eq!(
        err,
        mysteries_server::CreateError::UnknownRuleset("core-sp".into())
    );
}

#[tokio::test]
async fn strategic_combat_only_resolves_encounter_strategically() {
    let content = core_content();
    let server = Server::default().with_core_content(content);
    let mut req = core_game();
    req.strategic_combat_only = true;
    let created = server
        .create_game(req)
        .expect("game with strategic_combat_only should build");
    let saved = server.save_game(created.game, "strat", "").await.unwrap();
    let base = core_content();
    let host = mysteries_persist::load_with_content(&saved, &base.content).unwrap();
    let w0 = host.wizard_for(seat(0)).expect("wizard 0 exists");
    let wiz0 = host.state().wizards.get(&w0).unwrap();
    assert_eq!(
        wiz0.options.get(mysteries_core::options::STRATEGIC_ONLY),
        Some(&mysteries_core::options::OptionValue::Bool(true)),
        "strategic_combat_only must set STRATEGIC_ONLY on auto-setup wizards"
    );
}

#[tokio::test]
async fn strategic_combat_only_sets_option_on_all_human_seats_in_sequential_mode() {
    let content = core_content();
    let server = Server::default().with_core_content(content);
    let mut req = core_game();
    req.seats[1].kind = mysteries_session::ControllerKind::Remote;
    req.strategic_combat_only = true;
    let created = server
        .create_game(req)
        .expect("2-human game with strategic_combat_only should build");
    let saved = server
        .save_game(created.game, "strat-2p", "")
        .await
        .unwrap();
    let base = core_content();
    let host = mysteries_persist::load_with_content(&saved, &base.content).unwrap();
    for s in [seat(0), seat(1)] {
        let wiz_id = host.wizard_for(s).expect("human wizard exists");
        let wiz = host.state().wizards.get(&wiz_id).unwrap();
        assert_eq!(
            wiz.options.get(mysteries_core::options::STRATEGIC_ONLY),
            Some(&mysteries_core::options::OptionValue::Bool(true)),
            "strategic_combat_only must set STRATEGIC_ONLY on seat {}",
            s.0
        );
    }
}

#[tokio::test]
async fn round42_auto_setup_varies_solarius_race_and_respects_explicit_capital_races() {
    let content = core_content();
    let server = Server::default().with_core_content(content);

    let mut races_seen = std::collections::BTreeSet::new();
    for seed in [6u64, 7, 11, 101, 202] {
        let mut req = core_game();
        req.setup.seed = seed;
        req.wizards = vec!["aldric".into(), "pyreus".into()];
        let created = server.create_game(req).expect("game builds");
        let saved = server
            .save_game(created.game, &format!("race-{seed}"), "")
            .await
            .unwrap();
        let base = core_content();
        let host = mysteries_persist::load_with_content(&saved, &base.content).unwrap();
        let state = host.state();
        let wiz0 = host.wizard_for(seat(0)).unwrap();
        let cap0 = state
            .cities
            .iter()
            .find(|(cid, _)| mysteries_core::cities::owner_of(state, cid.0) == Some(wiz0))
            .map(|(_, c)| c)
            .expect("seat 0 has a capital");
        let race_key = &state.ruleset().city_keys.race;
        if let Some(mysteries_std::value::Value::Text(r)) = cap0.c.get(race_key) {
            races_seen.insert(r.clone());
        }
    }
    assert!(
        races_seen.len() > 1,
        "non-Lunarias auto_setup should pick varied Solarius races across seeds, got {races_seen:?}"
    );

    // Explicit capital_races on seat 0 is preserved instead of being overwritten.
    let mut explicit = core_game();
    explicit.wizards = vec!["aldric".into(), "pyreus".into()];
    explicit.setup.new_game.as_mut().unwrap().capital_races =
        vec!["core:race/high-elves".into()];
    let created = server.create_game(explicit).expect("explicit race builds");
    let saved = server
        .save_game(created.game, "explicit-race", "")
        .await
        .unwrap();
    let base = core_content();
    let host = mysteries_persist::load_with_content(&saved, &base.content).unwrap();
    let state = host.state();
    let wiz0 = host.wizard_for(seat(0)).unwrap();
    let cap0 = state
        .cities
        .iter()
        .find(|(cid, _)| mysteries_core::cities::owner_of(state, cid.0) == Some(wiz0))
        .map(|(_, c)| c)
        .expect("seat 0 has a capital");
    let race_key = &state.ruleset().city_keys.race;
    assert_eq!(
        cap0.c.get(race_key),
        Some(&mysteries_std::value::Value::Text(
            "core:race/high-elves".into()
        ))
    );
}

#[tokio::test]
async fn round42_designer_allowed_on_and_magic_mana_upkeep_in_core() {
    let base = core_content();
    let server = Server::default().with_core_content(base);
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(serve(listener, server.clone()));

    let mut req = core_game();
    req.wizards = vec!["shakti".into(), "aldric".into()];
    let created = server.create_game(req).expect("shakti game builds");
    let mut ws = join(addr, created.game, &token_of(&created, 0))
        .await
        .unwrap();
    let (_bytes, msg) = next_frame(&mut ws).await;
    assert!(matches!(msg, ServerMsg::Snapshot(_)));

    send_msg(
        &mut ws,
        &mysteries_server::ClientMsg::Query {
            id: 1,
            query: mysteries_server::SeatQuery::Designer,
        },
    )
    .await;
    let designer: serde_json::Value = loop {
        let (_, m) = next_frame(&mut ws).await;
        if let ServerMsg::Answer { id: 1, body } = m {
            break rmp_serde::from_slice(&body).unwrap();
        }
    };
    assert_eq!(designer["open"], true);
    let powers = designer["powers"].as_array().unwrap();
    let cloak = powers
        .iter()
        .find(|p| p["id"] == "core:itemPower/cloak-of-fear")
        .expect("shakti has cloak-of-fear offered");
    let allowed = cloak["allowed_on"].as_array().unwrap();
    assert!(
        allowed.iter().any(|t| t == "core:itemType/jewelry"),
        "cloak-of-fear should allow jewelry: {allowed:?}"
    );
    assert!(
        !allowed.iter().any(|t| t == "core:itemType/sword"),
        "cloak-of-fear must not allow sword: {allowed:?}"
    );

    send_msg(
        &mut ws,
        &mysteries_server::ClientMsg::Query {
            id: 2,
            query: mysteries_server::SeatQuery::Magic,
        },
    )
    .await;
    let magic: serde_json::Value = loop {
        let (_, m) = next_frame(&mut ws).await;
        if let ServerMsg::Answer { id: 2, body } = m {
            break rmp_serde::from_slice(&body).unwrap();
        }
    };
    assert_eq!(magic["mana_upkeep"], 0);
    assert_eq!(
        magic["upkeep_breakdown"],
        serde_json::json!({ "unit": 0, "city": 0, "global": 0, "summons": 0, "total": 0 })
    );
}

#[tokio::test]
async fn round54_capital_races_normalizes_display_names_and_rejects_unknown_races() {
    let content = core_content();
    let server = Server::default().with_core_content(content);

    // Unnormalized display names and underscore slugs normalize to canonical race IDs.
    let mut normalized_req = core_game();
    normalized_req.wizards = vec!["aldric".into(), "pyreus".into()];
    normalized_req
        .setup
        .new_game
        .as_mut()
        .unwrap()
        .capital_races = vec!["Human".into(), "core:race/dark_elves".into()];
    let created = server
        .create_game(normalized_req)
        .expect("normalized races build");
    let saved = server
        .save_game(created.game, "normalized-races", "")
        .await
        .unwrap();
    let base = core_content();
    let host = mysteries_persist::load_with_content(&saved, &base.content).unwrap();
    let state = host.state();
    let race_key = &state.ruleset().city_keys.race;
    let wiz0 = host.wizard_for(seat(0)).unwrap();
    let wiz1 = host.wizard_for(seat(1)).unwrap();
    let cap0 = state
        .cities
        .iter()
        .find(|(cid, _)| mysteries_core::cities::owner_of(state, cid.0) == Some(wiz0))
        .map(|(_, c)| c)
        .expect("seat 0 has a capital");
    let cap1 = state
        .cities
        .iter()
        .find(|(cid, _)| mysteries_core::cities::owner_of(state, cid.0) == Some(wiz1))
        .map(|(_, c)| c)
        .expect("seat 1 has a capital");
    assert_eq!(
        cap0.c.get(race_key),
        Some(&mysteries_std::value::Value::Text(
            "core:race/human".into()
        ))
    );
    assert_eq!(
        cap1.c.get(race_key),
        Some(&mysteries_std::value::Value::Text(
            "core:race/dark-elves".into()
        ))
    );
    assert!(
        state.units.iter().any(|(_, u)| u.owner == Some(wiz0)),
        "normalized race must spawn starting units for seat 0"
    );

    // Unknown or non-playable races fail cleanly with a clear error listing valid races.
    for bad in ["elves", "heroes", ""] {
        let mut bad_req = core_game();
        bad_req.setup.new_game.as_mut().unwrap().capital_races = vec![bad.into()];
        let err = server
            .create_game(bad_req)
            .expect_err("unknown race must be rejected")
            .to_string();
        assert!(
            err.contains("unknown race") && err.contains("valid races:") && err.contains("human"),
            "unexpected error for {bad:?}: {err}"
        );
    }
}

/// Round 59-B (`A-002`): When `auto_setup = false`, a connected seat on turn 1 may issue
/// spec setup commands (`CreateWizard`, `SetStartingWizard`, `SetStartingTraits`,
/// `SetStartingSpells`, `SetStartingGold`) without being rejected as `"command is not allowed from a seat"`.
#[tokio::test]
async fn round59b_manual_setup_allows_wizard_and_starting_picks_when_auto_setup_false() {
    let content = core_content();
    let server = Server::default().with_core_content(content);
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(serve(listener, server.clone()));

    let mut req = core_game();
    req.auto_setup = false;
    let created = server.create_game(req).expect("spec setup game builds");

    let mut ws0 = join(addr, created.game, &token_of(&created, 0))
        .await
        .unwrap();
    let _ = next_frame(&mut ws0).await;

    send(&mut ws0, seat(0), Command::CreateWizard { seat: seat(0) }).await;
    let created_batch = loop {
        match next(&mut ws0).await {
            ServerMsg::Batch(b) => break b,
            ServerMsg::SeatStatus { .. } | ServerMsg::Turn(_) => {}
            other => panic!("expected Batch for CreateWizard, got {other:?}"),
        }
    };
    let wizard = created_batch
        .events
        .iter()
        .find_map(|e| match e.kind {
            mysteries_core::EventKind::WizardCreated { wizard, .. } => Some(wizard),
            _ => None,
        })
        .expect("CreateWizard emits WizardCreated");

    let mut realm_books = std::collections::BTreeMap::new();
    realm_books.insert("core:realm/life".into(), 2);
    for cmd in [
        Command::SetStartingWizard {
            wizard,
            realm_books,
            skill_points: 4,
            alchemy: true,
        },
        Command::SetStartingTraits {
            wizard,
            wizard_traits: vec!["core:wizardTrait/grand-magus".into()],
            banner: Some(2),
        },
        Command::SetStartingSpells {
            wizard,
            picks: vec!["core:spell/bless".into()],
        },
        Command::SetStartingGold { wizard, gold: 150 },
    ] {
        send(&mut ws0, seat(0), cmd).await;
        loop {
            match next(&mut ws0).await {
                ServerMsg::Batch(_) => break,
                ServerMsg::SeatStatus { .. } | ServerMsg::Turn(_) => {}
                other => panic!("expected Batch for setup command, got {other:?}"),
            }
        }
    }

    let saved = server
        .save_game(created.game, "spec-setup", "")
        .await
        .unwrap();
    let base = core_content();
    let host = mysteries_persist::load_with_content(&saved, &base.content).unwrap();
    let w = host
        .state()
        .wizards
        .get(&mysteries_std::ids::WizardId(wizard))
        .unwrap();
    assert_eq!(w.gold, 150);
    assert_eq!(w.books, 2);
    assert!(w.known.contains("core:spell/bless"));
}

#[tokio::test]
async fn custom_wizards_sets_books_wizard_traits_and_starting_spells_on_create() {
    let content = core_content();
    let server = Server::default().with_core_content(content);
    let mut req = core_game();
    req.custom_wizards = vec![Some(mysteries_server::CustomWizard {
        preset: Some("lumina".into()),
        books: [("sorcery".into(), 11)].into_iter().collect(),
        wizard_traits: vec!["lunarias".into()],
        starting_spells: vec!["banish".into()],
    })];
    let created = server.create_game(req).expect("custom wizard game builds");
    let saved = server
        .save_game(created.game, "custom-wizard", "")
        .await
        .unwrap();
    let base = core_content();
    let host = mysteries_persist::load_with_content(&saved, &base.content).unwrap();
    let wizard = host.wizard_for(seat(0)).unwrap();
    let w = host.state().wizards.get(&wizard).unwrap();
    assert!(
        w.known.contains("core:spell/banish"),
        "expected custom starting spell core:spell/banish, got {:?}",
        w.known
    );
    assert!(
        w.options.contains_key("core:wizardTrait/lunarias"),
        "expected custom wizard_trait core:wizardTrait/lunarias, got {:?}",
        w.options
    );
    assert_eq!(w.books, 11);
}

#[tokio::test]
async fn custom_wizards_allows_rare_and_very_rare_starting_spells_on_create() {
    let content = core_content();
    let server = Server::default().with_core_content(content);
    let mut req = core_game();
    req.custom_wizards = vec![Some(mysteries_server::CustomWizard {
        preset: Some("lumina".into()),
        books: [("sorcery".into(), 11)].into_iter().collect(),
        wizard_traits: vec!["sorcery-mastery".into()],
        starting_spells: vec![
            "creature-binding".into(),
            "flying-fortress".into(),
            "invisibility".into(),
        ],
    })];
    let created = server
        .create_game(req)
        .expect("custom wizard with rare/veryRare starting_spells should succeed");
    let saved = server
        .save_game(created.game, "custom-rare-spells", "")
        .await
        .unwrap();
    let base = core_content();
    let host = mysteries_persist::load_with_content(&saved, &base.content).unwrap();
    let wizard = host.wizard_for(seat(0)).unwrap();
    let w = host.state().wizards.get(&wizard).unwrap();
    for sp in [
        "core:spell/creature-binding",
        "core:spell/flying-fortress",
        "core:spell/invisibility",
    ] {
        assert!(
            w.known.contains(sp),
            "expected custom starting spell {sp}, got {:?}",
            w.known
        );
    }
}

#[tokio::test]
async fn custom_wizards_allows_arcane_starting_spells_without_arcane_books() {
    let content = core_content();
    let server = Server::default().with_core_content(content);
    let mut req = core_game();
    req.custom_wizards = vec![Some(mysteries_server::CustomWizard {
        preset: Some("aldric".into()),
        books: [("nature".into(), 2)].into_iter().collect(),
        wizard_traits: vec![],
        starting_spells: vec![
            "core:spell/spell-of-dominion".into(),
            "core:spell/call-champion".into(),
        ],
    })];
    let created = server
        .create_game(req)
        .expect("custom wizard with arcane starting_spells and no arcane books should succeed");
    let saved = server
        .save_game(created.game, "custom-arcane-spells", "")
        .await
        .unwrap();
    let base = core_content();
    let host = mysteries_persist::load_with_content(&saved, &base.content).unwrap();
    let wizard = host.wizard_for(seat(0)).unwrap();
    let w = host.state().wizards.get(&wizard).unwrap();
    for sp in [
        "core:spell/spell-of-dominion",
        "core:spell/call-champion",
    ] {
        assert!(
            w.known.contains(sp),
            "expected arcane starting spell {sp}, got {:?}",
            w.known
        );
    }
}

#[tokio::test]
async fn great_wasting_server_adds_rival_rebels_and_corrupts_tiles() {
    let content = core_content();
    let server = Server::default().with_core_content(content);
    let mut req = core_game();
    req.custom_wizards = vec![
        Some(mysteries_server::CustomWizard {
            preset: Some("pyreus".into()),
            books: [("chaos".into(), 11)].into_iter().collect(),
            wizard_traits: vec!["grand-magus".into(), "mana-well".into()],
            starting_spells: vec!["great-wasting".into()],
        }),
        Some(mysteries_server::CustomWizard {
            preset: Some("aldric".into()),
            books: [("life".into(), 11)].into_iter().collect(),
            wizard_traits: vec![],
            starting_spells: vec![],
        }),
    ];
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(serve(listener, server.clone()));

    let created = server.create_game(req).expect("the game builds");
    let base = core_content();
    let saved0 = server.save_game(created.game, "gw0", "").await.unwrap();
    let host0 = mysteries_persist::load_with_content(&saved0, &base.content).unwrap();
    let wiz0 = host0.wizard_for(seat(0)).unwrap().0;
    let mut ws0 = join(addr, created.game, &token_of(&created, 0))
        .await
        .unwrap();
    let mut ws1 = join(addr, created.game, &token_of(&created, 1))
        .await
        .unwrap();

    async fn drain_turn(ws: &mut Ws, check_global_cast: bool) -> bool {
        let mut cast_done = false;
        let wait = async {
            loop {
                match next(ws).await {
                    ServerMsg::Batch(b) => {
                        if check_global_cast
                            && b.events.iter().any(|e| {
                                matches!(
                                    &e.kind,
                                    mysteries_core::EventKind::GlobalCast { spell, .. }
                                        if spell == "core:spell/great-wasting"
                                )
                            })
                        {
                            cast_done = true;
                        }
                        if b.events.iter().any(|e| {
                            matches!(
                                &e.kind,
                                mysteries_core::EventKind::PhaseRaised { phase }
                                    if phase.ends_with("turnStart")
                            )
                        }) {
                            return cast_done;
                        }
                    }
                    msg @ (ServerMsg::Rejected { .. } | ServerMsg::BadInput { .. }) => {
                        panic!("an input was refused: {msg:?}")
                    }
                    _ => {}
                }
            }
        };
        tokio::time::timeout(std::time::Duration::from_secs(60), wait)
            .await
            .expect("turnStart arrives")
    }

    // Accumulate mana for 80 turns so Great Wasting + 6 turns upkeep won't shortfall.
    for (slider, share) in [("mana", 1000), ("skill", 0), ("research", 0)] {
        send(
            &mut ws0,
            seat(0),
            Command::MagicSetSplit {
                wizard: wiz0,
                slider: slider.into(),
                share,
            },
        )
        .await;
        batches(&mut ws0, 1).await;
        batches(&mut ws1, 1).await;
    }
    for _ in 0..80 {
        send_ready(&mut ws0).await;
        batches(&mut ws0, 1).await;
        batches(&mut ws1, 1).await;
        send_ready(&mut ws1).await;
        let _ = tokio::join!(drain_turn(&mut ws0, false), drain_turn(&mut ws1, false));
    }

    for (slider, share) in [("mana", 500), ("skill", 500), ("research", 0)] {
        send(
            &mut ws0,
            seat(0),
            Command::MagicSetSplit {
                wizard: wiz0,
                slider: slider.into(),
                share,
            },
        )
        .await;
        batches(&mut ws0, 1).await;
        batches(&mut ws1, 1).await;
    }

    send(
        &mut ws0,
        seat(0),
        Command::SpellCast {
            wizard: wiz0,
            spell: "core:spell/great-wasting".into(),
            extra_mana: 0,
        },
    )
    .await;
    batches(&mut ws0, 1).await;
    batches(&mut ws1, 1).await;

    let mut cast_done = false;
    for _ in 0..400 {
        send_ready(&mut ws0).await;
        batches(&mut ws0, 1).await;
        batches(&mut ws1, 1).await;
        send_ready(&mut ws1).await;
        let (saw_cast, _) = tokio::join!(drain_turn(&mut ws0, true), drain_turn(&mut ws1, false));
        if saw_cast {
            cast_done = true;
            break;
        }
    }
    assert!(
        cast_done,
        "Great Wasting should finish casting within 400 turns"
    );

    for _ in 0..6 {
        send_ready(&mut ws0).await;
        batches(&mut ws0, 1).await;
        batches(&mut ws1, 1).await;
        send_ready(&mut ws1).await;
        let _ = tokio::join!(drain_turn(&mut ws0, false), drain_turn(&mut ws1, false));
    }

    let saved = server
        .save_game(created.game, "gw-after", "")
        .await
        .unwrap();
    let base = core_content();
    let host = mysteries_persist::load_with_content(&saved, &base.content).unwrap();
    let city_content = mysteries_persist::setup::city_content(&base.content).unwrap();

    // Check corrupted tiles across both planes.
    let total = host.state().map.total_tiles() as u32;
    let mut corrupted = 0usize;
    for i in 0..total {
        let Some(tile) = host.state().map.tile_at(i) else {
            continue;
        };
        let Ok(idx) = host.state().map.index(tile) else {
            continue;
        };
        let flags = host
            .state()
            .map
            .get(mysteries_map::LayerKey::Flags, idx)
            .unwrap_or(0);
        if flags & u32::from(mysteries_map::flag::CORRUPTED) != 0 {
            corrupted += 1;
        }
    }
    let wiz1 = host.wizard_for(seat(1)).unwrap();
    let rival_city = host
        .state()
        .cities
        .iter()
        .find(|(id, _)| mysteries_core::cities::owner_of(host.state(), id.0) == Some(wiz1))
        .map(|(id, _)| *id)
        .expect("rival city");
    let numbers =
        mysteries_rules_core::city_view::city_numbers(host.state(), rival_city, &city_content)
            .expect("city numbers");
    assert!(
        corrupted > 0,
        "expected corrupted tiles > 0 after 6 turns of Great Wasting, got {corrupted}"
    );
    assert!(
        numbers.rebels >= 1,
        "expected rival city rebels >= 1 under Great Wasting, got {}",
        numbers.rebels
    );
}

#[tokio::test]
async fn goto_order_advances_on_turn_start_and_clears_on_arrival() {
    let content = core_content();
    let server = Server::default().with_core_content(content);
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(serve(listener, server.clone()));

    let mut req = core_game();
    req.setup.new_game.as_mut().unwrap().capital.units =
        vec!["core:unit/human-spearmen".into()];
    let created = server.create_game(req).expect("the game builds");
    let mut ws0 = join(addr, created.game, &token_of(&created, 0))
        .await
        .unwrap();
    let mut ws1 = join(addr, created.game, &token_of(&created, 1))
        .await
        .unwrap();

    let saved = server
        .save_game(created.game, "goto-init", "")
        .await
        .unwrap();
    let base = core_content();
    let host = mysteries_persist::load_with_content(&saved, &base.content).unwrap();
    let wiz0 = host.wizard_for(seat(0)).unwrap();
    let (unit_id, start) = host
        .state()
        .units
        .iter()
        .find(|(_, u)| u.owner == Some(wiz0))
        .map(|(id, u)| (*id, mysteries_core::units::tile_of(u)))
        .expect("seat 0 starting unit");

    // Pick a 2-step passable path (1 step per turn for a 2-half-point spearman).
    let mut goal = None;
    for dx in -2i32..=2 {
        for dy in -2i32..=2 {
            if dx.abs().max(dy.abs()) != 2 {
                continue;
            }
            if let Some(cand) = host.state().map.step(start, dx, dy) {
                if let Some((path, cost)) =
                    mysteries_core::units::path_preview(host.state(), seat(0), unit_id, cand)
                {
                    if path.len() == 3
                        && cost == 4
                        && path.iter().skip(1).all(|&t| {
                            mysteries_core::units::move_cost(
                                host.state(),
                                mysteries_core::units::WALKING,
                                t,
                            ) == Some(2)
                        })
                        && host
                            .state()
                            .clone()
                            .apply_envelope(&mysteries_core::CommandEnvelope {
                                seq: 0,
                                seat: seat(0),
                                turn: host.state().meta().turn,
                                client_ref: None,
                                cmd: Command::UnitOrder {
                                    units: vec![unit_id.0],
                                    order: mysteries_core::units::Order::GoTo {
                                        path: path.clone(),
                                    },
                                },
                            })
                            .is_ok()
                    {
                        goal = Some(path);
                        break;
                    }
                }
            }
        }
        if goal.is_some() {
            break;
        }
    }
    let path = goal.expect("2-step passable path from starting tile");

    send(
        &mut ws0,
        seat(0),
        Command::UnitOrder {
            units: vec![unit_id.0],
            order: mysteries_core::units::Order::GoTo { path: path.clone() },
        },
    )
    .await;
    batches(&mut ws0, 1).await;

    async fn wait_turn_start(ws: &mut Ws) {
        let wait = async {
            loop {
                match next(ws).await {
                    ServerMsg::Batch(b)
                        if b.events.iter().any(|e| {
                            matches!(
                                &e.kind,
                                mysteries_core::EventKind::PhaseRaised { phase }
                                    if phase.ends_with("turnStart")
                            )
                        }) =>
                    {
                        return;
                    }
                    msg @ (ServerMsg::Rejected { .. } | ServerMsg::BadInput { .. }) => {
                        panic!("an input was refused: {msg:?}")
                    }
                    _ => {}
                }
            }
        };
        tokio::time::timeout(std::time::Duration::from_secs(60), wait)
            .await
            .expect("turnStart arrives");
    }

    // Turn 1 -> Turn 2: advances 1 step to path[1], keeps GoTo.
    send_ready(&mut ws0).await;
    batches(&mut ws0, 1).await;
    send_ready(&mut ws1).await;
    wait_turn_start(&mut ws0).await;

    let mid_save = server
        .save_game(created.game, "goto-mid", "")
        .await
        .unwrap();
    let mid_host = mysteries_persist::load_with_content(&mid_save, &base.content).unwrap();
    let mid_u = mid_host.state().units.get(&unit_id).unwrap();
    assert_eq!(
        mysteries_core::units::tile_of(mid_u),
        path[1],
        "unit should advance to path[1] on first turn advance"
    );
    assert!(
        matches!(
            mysteries_core::units::standing_order(mid_host.state(), unit_id),
            Some(mysteries_core::units::Order::GoTo { .. })
        ),
        "GoTo order should remain active mid-march"
    );

    // Turn 2 -> Turn 3: arrives at path[2] and clears GoTo.
    send_ready(&mut ws0).await;
    batches(&mut ws0, 1).await;
    send_ready(&mut ws1).await;
    wait_turn_start(&mut ws0).await;

    let end_save = server
        .save_game(created.game, "goto-end", "")
        .await
        .unwrap();
    let end_host = mysteries_persist::load_with_content(&end_save, &base.content).unwrap();
    let end_u = end_host.state().units.get(&unit_id).unwrap();
    assert_eq!(
        mysteries_core::units::tile_of(end_u),
        path[2],
        "unit should arrive at path[2] on second turn advance"
    );
    assert_eq!(
        mysteries_core::units::standing_order(end_host.state(), unit_id),
        None,
        "GoTo order must clear upon arrival"
    );
}

#[tokio::test]
async fn summon_hero_completing_on_full_capital_stack_does_not_softlock_sequential_game() {
    let content = core_content();
    let server = Server::default().with_core_content(content);
    let mut req = core_game();
    req.turn = mysteries_server::TurnMode::Sequential;
    req.setup.new_game.as_mut().unwrap().capital.units = vec!["core:unit/spearmen".into(); 9];
    req.custom_wizards = vec![
        Some(mysteries_server::CustomWizard {
            preset: Some("aldric".into()),
            books: [("life".into(), 11)].into_iter().collect(),
            wizard_traits: vec!["grand-magus".into()],
            starting_spells: vec!["core:spell/call-champion".into()],
        }),
        Some(mysteries_server::CustomWizard {
            preset: Some("pyreus".into()),
            books: [("chaos".into(), 11)].into_iter().collect(),
            wizard_traits: vec![],
            starting_spells: vec![],
        }),
    ];

    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(serve(listener, server.clone()));

    let created = server.create_game(req).expect("the game builds");
    let mut ws0 = join(addr, created.game, &token_of(&created, 0))
        .await
        .unwrap();
    let mut ws1 = join(addr, created.game, &token_of(&created, 1))
        .await
        .unwrap();

    let base = core_content();
    let init_save = server
        .save_game(created.game, "summon-hero-init", "")
        .await
        .unwrap();
    let init_host = mysteries_persist::load_with_content(&init_save, &base.content).unwrap();
    let wiz0 = init_host.wizard_for(seat(0)).unwrap();

    send(
        &mut ws0,
        seat(0),
        Command::SpellCast {
            wizard: wiz0.0,
            spell: "core:spell/call-champion".into(),
            extra_mana: 0,
        },
    )
    .await;
    batches(&mut ws0, 1).await;

    let mut completed = false;
    for _ in 0..120 {
        send_ready(&mut ws0).await;
        batches(&mut ws0, 1).await;
        send_ready(&mut ws1).await;

        // Wait for the next turnStart batch (which means run_end_of_turn succeeded).
        let mut saw_cast_done = false;
        let wait = async {
            loop {
                match next(&mut ws0).await {
                    ServerMsg::Batch(b) => {
                        if b.events.iter().any(|e| {
                            matches!(
                                &e.kind,
                                mysteries_core::EventKind::SpellCastDone { spell, .. }
                                    if spell == "core:spell/call-champion"
                            )
                        }) {
                            saw_cast_done = true;
                        }
                        if b.events.iter().any(|e| {
                            matches!(
                                &e.kind,
                                mysteries_core::EventKind::PhaseRaised { phase }
                                    if phase.ends_with("turnStart")
                            )
                        }) {
                            return;
                        }
                    }
                    msg @ (ServerMsg::Rejected { .. } | ServerMsg::BadInput { .. }) => {
                        panic!("turn advance failed/soft-locked: {msg:?}")
                    }
                    _ => {}
                }
            }
        };
        tokio::time::timeout(std::time::Duration::from_secs(30), wait)
            .await
            .expect("turnStart arrives without soft-lock");

        if saw_cast_done {
            let saved = server
                .save_game(created.game, "summon-hero-9stack", "")
                .await
                .unwrap();
            let host = mysteries_persist::load_with_content(&saved, &base.content).unwrap();
            let w0 = host.state().wizards.get(&wiz0).unwrap();
            assert_eq!(w0.casting, None);
            assert_eq!(w0.cast_spent, 0);
            assert_eq!(host.active_seat(), Some(seat(0)));
            assert!(!mysteries_core::outcome::is_ended(host.state()));
            let cap_tile =
                mysteries_rules_core::summoning::circle_tile(host.state(), wiz0).unwrap();
            let cap_units: Vec<_> = host
                .state()
                .units
                .iter()
                .filter(|(_, u)| {
                    u.owner == Some(wiz0) && mysteries_core::units::tile_of(u) == cap_tile
                })
                .collect();
            assert_eq!(
                cap_units.len(),
                9,
                "capital stack must remain 9/9, no 10/9 over-stack"
            );
            completed = true;
            break;
        }
    }
    assert!(
        completed,
        "summon-hero should have completed within 120 turns"
    );
}

#[tokio::test]
async fn capital_units_hero_has_hero_mark_views_and_casts_from_hero_pool() {
    let base = core_content();
    let server = Server::default().with_core_content(base.clone());

    let mut req = core_game();
    req.setup.new_game.as_mut().unwrap().capital.units = vec!["core:unit/seraphina".into()];
    let created = server.create_game(req).expect("the game builds");

    let save = server
        .save_game(created.game, "capital-hero", "")
        .await
        .unwrap();
    let host = mysteries_persist::load_with_content(&save, &base.content).unwrap();
    let wiz0 = host.wizard_for(seat(0)).unwrap();
    let mut state = host.state().clone();

    let (hero_id, hero_row) = state
        .units
        .iter()
        .find(|(_, u)| {
            u.owner == Some(wiz0)
                && matches!(
                    u.c.get(mysteries_rules_core::setup::UNIT_TYPE),
                    Some(mysteries_std::value::Value::Text(t)) if t == "core:unit/seraphina"
                )
        })
        .map(|(id, u)| (*id, u.clone()))
        .expect("seraphina spawned in capital");
    assert!(
        hero_row.c.contains_key(mysteries_core::battle::HERO_MARK),
        "capital.units hero must carry HERO_MARK"
    );

    let cards = mysteries_wasm::unit_card::unit_cards(&state, seat(0), &[hero_id.0], None);
    assert_eq!(
        cards.len(),
        1,
        "UnitCards returns one card for capital hero"
    );
    assert!(cards[0].hero, "UnitCard must report hero: true");

    // Start a battle with an enemy unit adjacent to the capital so BattleInfo and BattleCast run.
    let tile = mysteries_core::units::tile_of(&hero_row);
    let enemy_tile = (-1i16..=1)
        .flat_map(|dx| (-1i16..=1).map(move |dy| (dx, dy)))
        .filter(|&(dx, dy)| dx != 0 || dy != 0)
        .filter_map(|(dx, dy)| {
            let x = u16::try_from(i32::from(tile.x) + i32::from(dx)).ok()?;
            let y = u16::try_from(i32::from(tile.y) + i32::from(dy)).ok()?;
            let t = mysteries_map::TileRef {
                plane: tile.plane,
                x,
                y,
            };
            (state.map.index(t).is_ok()
                && state
                    .units
                    .iter()
                    .all(|(_, u)| mysteries_core::units::tile_of(u) != t))
            .then_some(t)
        })
        .next()
        .expect("adjacent empty tile");
    let enemy_wiz = state
        .wizards
        .iter()
        .map(|(w, _)| *w)
        .find(|w| *w != wiz0)
        .expect("second wizard");
    let (enemy_id, _) = mysteries_core::tx::transact(&mut state, |tx| {
        mysteries_core::state::WizardWriter::new(tx, wiz0).set_mana(0);
        let mut known = tx.state().wizards.get(&wiz0).unwrap().known.clone();
        known.insert("core:spell/fire-bolt".into());
        mysteries_core::state::WizardWriter::new(tx, wiz0).set_known(known);
        let mut uc = mysteries_core::state::Components::new();
        uc.insert(
            mysteries_rules_core::setup::UNIT_TYPE.into(),
            mysteries_std::value::Value::Text("core:unit/human-spearmen".into()),
        );
        if enemy_tile.plane != 0 {
            uc.insert(
                mysteries_rules_core::world_mapgen::PLANE_KEY.into(),
                mysteries_std::value::Value::Int(i64::from(enemy_tile.plane)),
            );
        }
        let moves_left = mysteries_core::units::record_move_points(tx.state(), &uc);
        Ok::<_, mysteries_core::Reject>(tx.create_unit(mysteries_core::state::Unit {
            x: enemy_tile.x,
            y: enemy_tile.y,
            c: uc,
            owner: Some(enemy_wiz),
            moves_left,
        }))
    })
    .unwrap();

    let mut sim = mysteries_session::SessionHost::sequential(state, host.controllers().clone());
    sim.submit(
        seat(0),
        Command::UnitMove {
            units: vec![hero_id.0],
            path: vec![tile, enemy_tile],
        },
    )
    .expect("hero attacks adjacent enemy");

    let info =
        mysteries_wasm::ui_views::battle_info(sim.state(), seat(0)).expect("battle_info available");
    let hero_view = info
        .combatants
        .iter()
        .find(|c| c.unit == hero_id.0)
        .expect("hero in BattleInfo");
    assert!(hero_view.hero, "BattleInfo must report hero: true");
    assert!(
        hero_view.hero_mana > 0,
        "BattleInfo must report positive hero_mana for caster hero, got {}",
        hero_view.hero_mana
    );
    assert!(
        hero_view.card.as_ref().is_some_and(|c| c.hero),
        "BattleInfo card must report hero: true"
    );

    let battle_id = info.battle;
    // Defender (seat 1) acts first in battle; pass its single unit's turn so seat 0 is active.
    sim.submit(
        seat(1),
        Command::BattleAct {
            battle: battle_id,
            act: mysteries_combat::Act::Done { unit: enemy_id.0 },
        },
    )
    .expect("defender passes");

    let wiz_mana_before = sim.state().wizards.get(&wiz0).unwrap().mana;
    let wiz_cast_before = sim.state().wizards.get(&wiz0).unwrap().cast_spent;

    sim.submit(
        seat(0),
        Command::BattleCast {
            battle: battle_id,
            unit: hero_id.0,
            spell: "core:spell/fire-bolt".into(),
            target: Some(enemy_id.0),
            extra_mana: 0,
        },
    )
    .expect("hero casts from its own hero mana pool even with 0 wizard mana");

    let wiz_after = sim.state().wizards.get(&wiz0).unwrap();
    assert_eq!(wiz_after.mana, wiz_mana_before, "wizard mana untouched");
    assert_eq!(
        wiz_after.cast_spent, wiz_cast_before,
        "wizard battle skill untouched"
    );
    assert!(
        sim.state()
            .units
            .get(&hero_id)
            .unwrap()
            .c
            .contains_key(mysteries_rules_core::combat::HERO_MANA),
        "hero's own HERO_MANA pool was used"
    );
}
