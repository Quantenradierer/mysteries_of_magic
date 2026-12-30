//! Bug report submission and persistence on `mysteries-server`.

use axum::body::Body;
use axum::http::{header, Request, StatusCode};
use mysteries_server::{router, server_version, BugReportCreated, Server, ServerVersion};
use tower::ServiceExt;

use crate::support::two_humans;

async fn post_bug_report(server: &Server, json_body: &str) -> (StatusCode, Vec<u8>) {
    let req = Request::builder()
        .method("POST")
        .uri("/bug-reports")
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(json_body.to_owned()))
        .unwrap();
    let response = router(server.clone()).oneshot(req).await.unwrap();
    let status = response.status();
    let bytes = axum::body::to_bytes(response.into_body(), usize::MAX)
        .await
        .unwrap();
    (status, bytes.to_vec())
}

#[tokio::test]
async fn bug_report_saves_client_state_and_description() {
    let dir = std::env::temp_dir().join(format!(
        "mysteries-bug-reports-client-{}",
        std::process::id()
    ));
    let _ = std::fs::remove_dir_all(&dir);
    let server = Server::default().with_bug_reports_dir(&dir).unwrap();

    // "TEST_STATE" in base64 is "VEVTVF9TVEFURQ=="
    let body = r#"{
        "description": "Unit got stuck on river tile",
        "state_base64": "VEVTVF9TVEFURQ==",
        "metadata": { "mode": "local", "turn": 5 }
    }"#;
    let (status, bytes) = post_bug_report(&server, body).await;
    assert_eq!(status, StatusCode::CREATED);
    let created: BugReportCreated = serde_json::from_slice(&bytes).unwrap();
    assert!(created.has_state);
    assert!(created.id.starts_with("bug-"));

    let meta_path = dir.join(format!("{}.json", created.id));
    let state_path = dir.join(format!("{}.myst", created.id));
    assert!(meta_path.is_file());
    assert!(state_path.is_file());
    assert_eq!(std::fs::read(&state_path).unwrap(), b"TEST_STATE");

    let meta: serde_json::Value =
        serde_json::from_slice(&std::fs::read(&meta_path).unwrap()).unwrap();
    assert_eq!(meta["description"], "Unit got stuck on river tile");
    assert_eq!(meta["has_state"], true);
    assert_eq!(meta["state_bytes"], 10);
    assert_eq!(meta["metadata"]["mode"], "local");
    let expected_ver = server_version();
    assert_eq!(meta["server_version"]["version"], expected_ver.version);
    assert_eq!(meta["server_version"]["git_sha"], expected_ver.git_sha);
    assert_eq!(meta["server_version"]["git_dirty"], expected_ver.git_dirty);
    assert_eq!(
        meta["server_version"]["build_time"],
        expected_ver.build_time
    );

    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test]
async fn bug_report_captures_online_game_state_from_server() {
    let dir = std::env::temp_dir().join(format!(
        "mysteries-bug-reports-online-{}",
        std::process::id()
    ));
    let _ = std::fs::remove_dir_all(&dir);
    let server = Server::default().with_snapshot_dir(&dir).unwrap();
    let created_game = server.create_game(two_humans()).unwrap();

    let body = format!(
        r#"{{"description":"Online desync on turn 1","game_id":{},"metadata":{{"mode":"online"}}}}"#,
        created_game.game
    );
    let (status, bytes) = post_bug_report(&server, &body).await;
    assert_eq!(status, StatusCode::CREATED);
    let created: BugReportCreated = serde_json::from_slice(&bytes).unwrap();
    assert!(created.has_state);

    let report_dir = dir.join("bug-reports");
    let state_bytes = std::fs::read(report_dir.join(format!("{}.myst", created.id))).unwrap();
    assert!(!state_bytes.is_empty());
    assert!(mysteries_persist::load(&state_bytes).is_ok());

    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test]
async fn bug_report_rejects_empty_description_and_bad_base64() {
    let server = Server::default();

    let (status, _) = post_bug_report(&server, r#"{"description":"   "}"#).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);

    let (status, _) = post_bug_report(
        &server,
        r#"{"description":"valid","state_base64":"not!valid!base64"}"#,
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn version_endpoint_returns_build_metadata() {
    let req = Request::builder()
        .method("GET")
        .uri("/version")
        .body(Body::empty())
        .unwrap();
    let response = router(Server::default()).oneshot(req).await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let bytes = axum::body::to_bytes(response.into_body(), usize::MAX)
        .await
        .unwrap();
    let parsed: ServerVersion = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(parsed, server_version());
    assert!(!parsed.version.is_empty());
    assert!(!parsed.git_sha.is_empty());
    assert!(!parsed.build_time.is_empty());
}
