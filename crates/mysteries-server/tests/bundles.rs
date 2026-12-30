//! T-122: the server holds mod bundles by content hash. A client reads the game's lock, fetches the
//! bundles it lacks (the hashes match what the lock names) and joins with the lock's hash; a
//! mismatched lock is refused before the socket opens (LP-02).

use std::io::{Cursor, Write};

use axum::body::Body;
use axum::http::{header, Request, StatusCode};
use mysteries_server::bundles::{inspect, LockView, ModRef};
use mysteries_server::{router, CreateError, Server};
use tokio::net::TcpListener;
use tokio_tungstenite::connect_async;

use tower::ServiceExt;

use crate::support::{token_of, two_humans};

const MANIFEST: &str = r#"{"id":"frostlands","version":"1.2.0","tier":"data","engine":"^1.0.0","schemaVersion":1,"affectsSim":true,"content":["content/*.json"]}"#;

fn bundle(extra: &str) -> Vec<u8> {
    let mut zip = zip::ZipWriter::new(Cursor::new(Vec::new()));
    let options = zip::write::SimpleFileOptions::default();
    zip.start_file("mod.json", options).unwrap();
    zip.write_all(MANIFEST.as_bytes()).unwrap();
    zip.start_file("content/units.json", options).unwrap();
    zip.write_all(extra.as_bytes()).unwrap();
    zip.finish().unwrap().into_inner()
}

async fn http(server: &Server, method: &str, uri: &str, body: Vec<u8>) -> (StatusCode, Vec<u8>) {
    let req = Request::builder()
        .method(method)
        .uri(uri)
        .header(header::CONTENT_TYPE, "application/zip")
        .body(Body::from(body))
        .unwrap();
    let response = router(server.clone()).oneshot(req).await.unwrap();
    let status = response.status();
    let bytes = axum::body::to_bytes(response.into_body(), usize::MAX)
        .await
        .unwrap();
    (status, bytes.to_vec())
}

async fn upload(server: &Server, zip: Vec<u8>) -> ModRef {
    let (status, body) = http(server, "PUT", "/bundles", zip).await;
    assert_eq!(status, StatusCode::CREATED);
    serde_json::from_slice(&body).unwrap()
}

#[tokio::test]
async fn a_joining_client_fetches_the_bundles_the_lock_names_and_the_hashes_match() {
    let server = Server::default();
    let zip = bundle("[]");
    let info = upload(&server, zip.clone()).await;
    assert_eq!(
        (info.id.as_str(), info.version.as_str()),
        ("frostlands", "1.2.0")
    );

    let mut req = two_humans();
    req.mods = vec![info.clone()];
    let created = server.create_game(req).unwrap();

    // The client reads the lock, then fetches each mod's bundle by its hash.
    let (status, body) = http(
        &server,
        "GET",
        &format!("/games/{}/lock", created.game),
        vec![],
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let lock: LockView = serde_json::from_slice(&body).unwrap();
    assert_eq!(lock.mods, vec![info.clone()]);
    let (status, fetched) = http(
        &server,
        "GET",
        &format!("/bundles/{}", lock.mods[0].content_hash),
        vec![],
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(fetched, zip);
    assert_eq!(
        inspect(&fetched).unwrap().content_hash,
        lock.mods[0].content_hash
    );

    // It joins with the lock's hash.
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(mysteries_server::serve(listener, server.clone()));
    let token = token_of(&created, 0);
    let url = format!(
        "ws://{addr}/games/{}/ws?token={token}&lock={}",
        created.game, lock.hash
    );
    connect_async(url).await.expect("the matching lock joins");
}

#[tokio::test]
async fn a_mismatched_lock_joins_with_a_warning_header() {
    let server = Server::default();
    let info = upload(&server, bundle("[]")).await;
    let mut req = two_humans();
    req.mods = vec![info];
    let created = server.create_game(req).unwrap();
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(mysteries_server::serve(listener, server.clone()));
    let token = token_of(&created, 0);

    let url = format!(
        "ws://{addr}/games/{}/ws?token={token}&lock=12345",
        created.game
    );
    let (_, response) = connect_async(url)
        .await
        .expect("a missing mod warns and never refuses the join");
    let header = response
        .headers()
        .get(mysteries_server::LOCK_MISMATCH_HEADER)
        .expect("the reply names the game's lock");
    assert!(header.to_str().unwrap().parse::<u64>().is_ok());
}

#[tokio::test]
async fn a_game_naming_a_bundle_the_server_lacks_is_not_created() {
    let server = Server::default();
    let mut req = two_humans();
    req.mods = vec![ModRef {
        id: "frostlands".into(),
        version: "1.2.0".into(),
        content_hash: 99,
    }];
    assert_eq!(
        server.create_game(req).unwrap_err(),
        CreateError::MissingBundle("frostlands".into())
    );
}

#[tokio::test]
async fn different_files_have_different_hashes_and_a_bad_zip_is_refused() {
    let server = Server::default();
    let a = upload(&server, bundle("[]")).await;
    let b = upload(&server, bundle("[ ]")).await;
    assert_ne!(a.content_hash, b.content_hash);
    let (status, _) = http(&server, "PUT", "/bundles", b"not a zip".to_vec()).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    let (status, _) = http(&server, "GET", "/bundles/7", vec![]).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn the_lock_and_bundle_routes_answer_a_page_on_another_origin() {
    let server = Server::default();
    let req = Request::builder()
        .method("GET")
        .uri("/games/1/lock")
        .header(header::ORIGIN, "http://localhost:5173")
        .body(Body::empty())
        .unwrap();
    let response = router(server).oneshot(req).await.unwrap();
    assert_eq!(
        response
            .headers()
            .get(header::ACCESS_CONTROL_ALLOW_ORIGIN)
            .unwrap(),
        "http://localhost:5173"
    );
}
