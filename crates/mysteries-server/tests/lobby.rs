//! T-053 server part: accounts (display name + token), the lobby (open games with options, list,
//! seat claims that return a seat token), and the game starting once every human seat is claimed.
//! HTTP goes through the router in-process; the seats then join over the WebSocket as usual.

use std::path::PathBuf;

use axum::body::Body;
use axum::http::{header, Request, StatusCode};
use mysteries_server::{load_core_content, router, serve, Server, ServerMsg};
use mysteries_session::SessionHost;
use mysteries_std::ids::SeatId;
use serde_json::{json, Value};
use tokio::net::TcpListener;
use tower::ServiceExt;

use crate::support::{join, next, setup};

async fn call(
    server: &Server,
    method: &str,
    uri: &str,
    token: Option<&str>,
    body: Option<Value>,
) -> (StatusCode, Value) {
    let mut req = Request::builder().method(method).uri(uri);
    if let Some(token) = token {
        req = req.header(header::AUTHORIZATION, format!("Bearer {token}"));
    }
    let body = match body {
        Some(value) => {
            req = req.header(header::CONTENT_TYPE, "application/json");
            Body::from(value.to_string())
        }
        None => Body::empty(),
    };
    let response = router(server.clone())
        .oneshot(req.body(body).unwrap())
        .await
        .unwrap();
    let status = response.status();
    let bytes = axum::body::to_bytes(response.into_body(), usize::MAX)
        .await
        .unwrap();
    (
        status,
        serde_json::from_slice(&bytes).unwrap_or(Value::Null),
    )
}

async fn account(server: &Server, name: &str) -> String {
    let (status, body) = call(
        server,
        "POST",
        "/accounts",
        None,
        Some(json!({ "name": name, "password": "correct horse" })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["name"], name);
    body["token"]
        .as_str()
        .expect("an account token")
        .to_string()
}

#[tokio::test]
async fn three_seats_two_humans_and_an_ai_claim_and_the_game_starts() {
    let server = Server::default();
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(serve(listener, server.clone()));

    let ann = account(&server, "Ann").await;
    let bob = account(&server, "Bob").await;

    // The host opens a game: 3 wizards (seat 2 is an AI), strategic combat only off.
    let open = json!({
        "setup": serde_json::to_value(setup()).unwrap(),
        "seats": ["human", "human", "ai"],
        "turn": "sequential",
        "battle_policy": "pause_involved",
        "strategic_combat_only": false,
    });
    let (status, created) = call(&server, "POST", "/lobby/games", Some(&ann), Some(open)).await;
    assert_eq!(status, StatusCode::CREATED);
    let game = created["game"].as_u64().unwrap();

    // It is listed as open, with its seats unclaimed.
    let (status, list) = call(&server, "GET", "/lobby/games", None, None).await;
    assert_eq!(status, StatusCode::OK);
    let row = &list.as_array().unwrap()[0];
    assert_eq!(row["game"], game);
    assert_eq!(row["wizards"], 3);
    assert_eq!(row["strategic_combat_only"], false);
    assert_eq!(row["ruleset"], "core-content");
    assert_eq!(row["seats"][2]["kind"], "ai");
    assert_eq!(row["seats"][0]["claimed"], false);

    // Only the host may set the per-game Strategic Combat Only option.
    let option = format!("/lobby/games/{game}/options");
    let (status, _) = call(
        &server,
        "PUT",
        &option,
        Some(&bob),
        Some(json!({ "strategic_combat_only": true })),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    let (status, _) = call(
        &server,
        "PUT",
        &option,
        Some(&ann),
        Some(json!({ "strategic_combat_only": true })),
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, list) = call(&server, "GET", "/lobby/games", None, None).await;
    assert_eq!(list[0]["strategic_combat_only"], true);

    // Claims: the AI seat cannot be claimed; a claimed seat cannot be claimed again.
    let claim = |seat: u32| format!("/lobby/games/{game}/seats/{seat}/claim");
    let (status, _) = call(&server, "POST", &claim(2), Some(&bob), None).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    let (status, _) = call(&server, "POST", &claim(0), Some("not-a-token"), None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    let (status, ann_seat) = call(&server, "POST", &claim(0), Some(&ann), None).await;
    assert_eq!(status, StatusCode::OK);
    let ann_seat_token = ann_seat["token"].as_str().unwrap().to_string();
    let (status, _) = call(&server, "POST", &claim(0), Some(&bob), None).await;
    assert_eq!(status, StatusCode::CONFLICT);

    // Bob claims the last human seat: the game starts and leaves the open list.
    let (status, bob_seat) = call(&server, "POST", &claim(1), Some(&bob), None).await;
    assert_eq!(status, StatusCode::OK);
    let bob_seat_token = bob_seat["token"].as_str().unwrap().to_string();
    assert_ne!(ann_seat_token, bob_seat_token);
    let (_, list) = call(&server, "GET", "/lobby/games", None, None).await;
    assert!(
        list.as_array().unwrap().is_empty(),
        "a started game is not open"
    );

    // Both clients join their seats with the tokens they received and get a snapshot.
    let mut ws0 = join(addr, game, &ann_seat_token).await.unwrap();
    let mut ws1 = join(addr, game, &bob_seat_token).await.unwrap();
    assert!(matches!(next(&mut ws0).await, ServerMsg::Snapshot(_)));
    assert!(matches!(next(&mut ws1).await, ServerMsg::Snapshot(_)));
}

/// A page on another origin (the web client) can call the lobby: its preflight is answered and
/// its responses carry the allow headers (T-053a).
#[tokio::test]
async fn lobby_answers_cross_origin_preflight_and_sets_allow_headers() {
    let server = Server::default();
    let preflight = Request::builder()
        .method("OPTIONS")
        .uri("/lobby/games")
        .header(header::ORIGIN, "http://localhost:4173")
        .header(header::ACCESS_CONTROL_REQUEST_METHOD, "POST")
        .header(
            header::ACCESS_CONTROL_REQUEST_HEADERS,
            "authorization, content-type",
        )
        .body(Body::empty())
        .unwrap();
    let response = router(server.clone()).oneshot(preflight).await.unwrap();
    assert_eq!(response.status(), StatusCode::NO_CONTENT);
    assert_eq!(
        response.headers()[header::ACCESS_CONTROL_ALLOW_ORIGIN],
        "http://localhost:4173"
    );
    assert!(response.headers()[header::ACCESS_CONTROL_ALLOW_METHODS]
        .to_str()
        .unwrap()
        .contains("POST"));

    let (status, _) = call(&server, "GET", "/lobby/games", None, None).await;
    assert_eq!(status, StatusCode::OK);
    let list = Request::builder()
        .uri("/lobby/games")
        .header(header::ORIGIN, "http://localhost:4173")
        .body(Body::empty())
        .unwrap();
    let response = router(server).oneshot(list).await.unwrap();
    assert_eq!(
        response.headers()[header::ACCESS_CONTROL_ALLOW_ORIGIN],
        "http://localhost:4173"
    );
}

async fn origin_answer(server: &Server, origin: Option<&str>) -> Option<String> {
    let mut req = Request::builder().uri("/lobby/games");
    if let Some(o) = origin {
        req = req.header(header::ORIGIN, o);
    }
    let response = router(server.clone())
        .oneshot(req.body(Body::empty()).unwrap())
        .await
        .unwrap();
    response
        .headers()
        .get(header::ACCESS_CONTROL_ALLOW_ORIGIN)
        .map(|v| v.to_str().unwrap().to_string())
}

/// T-834a: by default only local pages are allowed, never `*`; a list names exact origins.
#[tokio::test]
async fn cors_is_not_open_to_every_origin_by_default() {
    let server = Server::default();
    assert_eq!(origin_answer(&server, None).await, None);
    assert_eq!(
        origin_answer(&server, Some("https://evil.example")).await,
        None
    );
    assert_eq!(
        origin_answer(&server, Some("http://127.0.0.1:5173"))
            .await
            .as_deref(),
        Some("http://127.0.0.1:5173")
    );
    let server = Server::default().with_cors_origins("https://play.example, https://b.example");
    assert_eq!(
        origin_answer(&server, Some("https://play.example"))
            .await
            .as_deref(),
        Some("https://play.example")
    );
    assert_eq!(
        origin_answer(&server, Some("http://localhost:1")).await,
        None
    );
    assert_eq!(
        origin_answer(&server, Some("https://play.example.evil")).await,
        None
    );
    let server = Server::default().with_cors_origins("*");
    assert_eq!(
        origin_answer(&server, Some("https://x.example"))
            .await
            .as_deref(),
        Some("*")
    );
}

#[tokio::test]
async fn health_answers_ok() {
    let server = Server::default();
    let req = Request::builder()
        .uri("/health")
        .body(Body::empty())
        .unwrap();
    let response = router(server).oneshot(req).await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);
}

#[tokio::test]
async fn login_needs_the_password_and_rotates_the_token() {
    let server = Server::default();
    let old = account(&server, "Zed").await;
    let (status, _) = call(
        &server,
        "POST",
        "/accounts",
        None,
        Some(json!({"name": "Zed", "password": "correct horse"})),
    )
    .await;
    assert_eq!(status, StatusCode::CONFLICT);
    let (status, _) = call(
        &server,
        "POST",
        "/accounts",
        None,
        Some(json!({"name": "Short", "password": "abc"})),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    let (status, _) = call(
        &server,
        "POST",
        "/accounts/login",
        None,
        Some(json!({"name": "Zed", "password": "wrong password"})),
    )
    .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    let (status, _) = call(
        &server,
        "POST",
        "/accounts/login",
        None,
        Some(json!({"name": "Nobody", "password": "correct horse"})),
    )
    .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    let (status, body) = call(
        &server,
        "POST",
        "/accounts/login",
        None,
        Some(json!({"name": "Zed", "password": "correct horse"})),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let new = body["token"].as_str().unwrap().to_string();
    assert_ne!(new, old);
    let (status, _) = call(
        &server,
        "POST",
        "/lobby/games/1/seats/0/claim",
        Some(&old),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

/// T-834a: accounts and open games survive a restart, and no file on disk holds a raw token.
#[tokio::test]
async fn accounts_and_open_games_survive_a_restart_and_no_raw_token_is_stored() {
    let dir = std::env::temp_dir().join(format!("mysteries-server-lobby-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    let server = Server::default().with_snapshot_dir(&dir).unwrap();
    let ann = account(&server, "Ann").await;
    let bob = account(&server, "Bob").await;
    let open = json!({
        "setup": serde_json::to_value(setup()).unwrap(),
        "seats": ["human", "human"],
        "turn": "sequential",
        "battle_policy": "pause_involved",
        "strategic_combat_only": false,
    });
    let (_, created) = call(&server, "POST", "/lobby/games", Some(&ann), Some(open)).await;
    let game = created["game"].as_u64().unwrap();
    let claim = |seat: u32| format!("/lobby/games/{game}/seats/{seat}/claim");
    let (status, ann_seat) = call(&server, "POST", &claim(0), Some(&ann), None).await;
    assert_eq!(status, StatusCode::OK);
    let lobby = std::fs::read_to_string(dir.join("lobby.json")).unwrap();
    assert!(!lobby.contains(&ann) && !lobby.contains(&bob));
    assert!(!lobby.contains("correct horse"));
    let ann_seat = ann_seat["token"].as_str().unwrap().to_string();
    assert!(!lobby.contains(&ann_seat));

    // A new process on the same directory still knows the accounts and the open game.
    let server = Server::default().with_snapshot_dir(&dir).unwrap();
    server.restore().unwrap();
    let (_, list) = call(&server, "GET", "/lobby/games", None, None).await;
    assert_eq!(list[0]["game"], game);
    assert_eq!(list[0]["seats"][0]["claimed"], true);
    let (status, bob_seat) = call(&server, "POST", &claim(1), Some(&bob), None).await;
    assert_eq!(status, StatusCode::OK);
    let (status, body) = call(
        &server,
        "POST",
        "/accounts/login",
        None,
        Some(json!({"name": "Ann", "password": "correct horse"})),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_ne!(body["token"], json!(ann));

    // The game started; its file holds hashes, not the seat tokens.
    let bob_seat = bob_seat["token"].as_str().unwrap().to_string();
    for entry in std::fs::read_dir(&dir).unwrap() {
        let bytes = std::fs::read(entry.unwrap().path()).unwrap();
        let text = String::from_utf8_lossy(&bytes);
        assert!(!text.contains(&ann_seat) && !text.contains(&bob_seat));
    }
    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test]
async fn claimant_or_host_can_unclaim_a_waiting_seat_and_others_are_forbidden() {
    let server = Server::default();
    let ann = account(&server, "Ann").await;
    let bob = account(&server, "Bob").await;
    let carol = account(&server, "Carol").await;
    let open = json!({
        "setup": serde_json::to_value(setup()).unwrap(),
        "seats": ["human", "human"],
        "turn": "sequential",
        "battle_policy": "pause_involved",
        "strategic_combat_only": false,
        "node_power": 150,
    });
    let (status, created) = call(&server, "POST", "/lobby/games", Some(&ann), Some(open)).await;
    assert_eq!(status, StatusCode::CREATED);
    let game = created["game"].as_u64().unwrap();

    let claim0 = format!("/lobby/games/{game}/seats/0/claim");
    let unclaim0 = format!("/lobby/games/{game}/seats/0/unclaim");
    let (status, _) = call(&server, "POST", &claim0, Some(&bob), None).await;
    assert_eq!(status, StatusCode::OK);

    // Carol (neither host nor claimant) is refused.
    let (status, _) = call(&server, "POST", &unclaim0, Some(&carol), None).await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    // Bob (the claimant) can unclaim and free seat 0.
    let (status, _) = call(&server, "POST", &unclaim0, Some(&bob), None).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, list) = call(&server, "GET", "/lobby/games", None, None).await;
    assert_eq!(list[0]["seats"][0]["claimed"], false);

    // Another account (Carol) can now claim the released seat.
    let (status, _) = call(&server, "POST", &claim0, Some(&carol), None).await;
    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn invalid_node_power_is_rejected_on_open_and_create() {
    let server = Server::default();
    let ann = account(&server, "Ann").await;
    let open = json!({
        "setup": serde_json::to_value(setup()).unwrap(),
        "seats": ["human", "human"],
        "turn": "sequential",
        "battle_policy": "pause_involved",
        "strategic_combat_only": false,
        "node_power": 1,
    });
    let (status, body) = call(&server, "POST", "/lobby/games", Some(&ann), Some(open)).await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "lobby/games: {body}");

    let create = json!({
        "setup": serde_json::to_value(setup()).unwrap(),
        "seats": [{ "seat": 0, "kind": "remote" }, { "seat": 1, "kind": "ai" }],
        "ruleset": "core-content",
        "node_power": 1,
    });
    let (status, body) = call(&server, "POST", "/games", None, Some(create)).await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "POST /games: {body}");
}

/// Opens a Core lobby game with two humans and an AI, claims both human seats and returns the
/// started game's host. The body is what the web client's `LobbyClient.openGame` sends.
async fn started_core_game(options: Value) -> SessionHost {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content");
    let content = || load_core_content(&dir).expect("the Core content loads");
    let server = Server::default().with_core_content(content());
    let ann = account(&server, "Ann").await;
    let bob = account(&server, "Bob").await;
    let mut new_setup = setup();
    let new = new_setup.new_game.as_mut().unwrap();
    new.ocean = 3;
    new.terrains = Vec::new();
    new.map_params = json!({ "landPct": 20 });
    new.capital.buildings = Vec::new();
    new.capital.units = Vec::new();
    let mut open = json!({
        "setup": serde_json::to_value(new_setup).unwrap(),
        "seats": ["human", "human", "ai"],
        "turn": "sequential",
        "battle_policy": "pause_involved",
        "strategic_combat_only": false,
    });
    open.as_object_mut()
        .unwrap()
        .extend(options.as_object().unwrap().clone());
    let (status, created) = call(&server, "POST", "/lobby/games", Some(&ann), Some(open)).await;
    assert_eq!(status, StatusCode::CREATED);
    let game = created["game"].as_u64().unwrap();
    for (seat, token) in [(0, &ann), (1, &bob)] {
        let uri = format!("/lobby/games/{game}/seats/{seat}/claim");
        let (status, _) = call(&server, "POST", &uri, Some(token), None).await;
        assert_eq!(status, StatusCode::OK, "seat {seat} is claimed");
    }
    let saved = server.save_game(game, "lobby", "").await.unwrap();
    mysteries_persist::load_with_content(&saved, &content().content).expect("the save reloads")
}

/// A Core lobby game opened with `auto_setup` starts with a wizard and a capital on every
/// seat, the AI's included, and the per-seat wizard choices survive the open-game step.
#[tokio::test]
async fn a_lobby_game_with_auto_setup_gives_every_seat_its_wizard_and_capital() {
    let host =
        started_core_game(json!({ "auto_setup": true, "wizards": ["aldric", "none"] })).await;
    for seat in 0..3 {
        let wizard = host
            .wizard_for(SeatId(seat))
            .unwrap_or_else(|| panic!("seat {seat} has a wizard"));
        let capitals = host
            .state()
            .cities
            .iter()
            .filter(|(id, _)| mysteries_core::cities::owner_of(host.state(), id.0) == Some(wizard))
            .count();
        assert_eq!(capitals, 1, "seat {seat} has one capital");
        let books = &host.state().wizards.get(&wizard).unwrap().realm_books;
        match seat {
            0 => assert_eq!(
                books.get("core:realm/life"),
                Some(&5),
                "seat 0 is Aldric"
            ),
            1 => assert!(books.is_empty(), "seat 1 chose a bare wizard"),
            _ => {}
        }
    }
}

/// Without `auto_setup` a lobby game keeps spec setup: the seats make their own wizards.
#[tokio::test]
async fn a_lobby_game_without_auto_setup_leaves_the_setup_to_its_seats() {
    let host = started_core_game(json!({})).await;
    for seat in 0..3 {
        assert_eq!(host.wizard_for(SeatId(seat)), None, "seat {seat}");
    }
}
