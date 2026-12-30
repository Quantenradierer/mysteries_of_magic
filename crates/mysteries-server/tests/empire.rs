//! T-850: the empire screens and the city panel online. A seat asks the server for each screen's
//! data and gets the view the browser Worker would build for it, from its own seat only.

use std::path::PathBuf;

use crate::support::*;
use mysteries_core::forge::ItemDesign;
use mysteries_server::{load_core_content, serve, ClientMsg, SeatQuery, Server, ServerMsg};
use mysteries_session::explain::{ExplainQuery, ExplainSubject};
use mysteries_std::ids::{CityId, SeatId};
use mysteries_wasm::game::{city_view_of, explain_reply, ui_view_bytes};
use mysteries_wasm::ui_views::UiContent;
use tokio::net::TcpListener;

fn core_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content")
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

async fn ask(ws: &mut Ws, id: u32, query: SeatQuery) -> Vec<u8> {
    send_msg(ws, &ClientMsg::Query { id, query }).await;
    loop {
        let (_, msg) = next_frame(ws).await;
        match &msg {
            ServerMsg::Answer { id: got, body } => {
                assert_eq!(*got, id, "the answer echoes the query's id");
                return body.clone();
            }
            ServerMsg::Rejected { .. } | ServerMsg::BadInput { .. } => panic!("refused: {msg:?}"),
            _ => {}
        }
    }
}

const NIL: [u8; 1] = [0xc0];

#[tokio::test]
async fn a_seat_asks_for_its_empire_screens_and_never_sees_a_rivals() {
    let server =
        Server::default().with_core_content(load_core_content(&core_dir()).unwrap());
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(serve(listener, server.clone()));
    let created = server.create_game(core_game()).expect("the game builds");
    let mut ws = [
        join(addr, created.game, &token_of(&created, 0))
            .await
            .unwrap(),
        join(addr, created.game, &token_of(&created, 1))
            .await
            .unwrap(),
    ];
    send_ready(&mut ws[0]).await;
    batches(&mut ws[0], 1).await;
    send_ready(&mut ws[1]).await;
    batches(&mut ws[0], 2).await;

    let saved = server.save_game(created.game, "empire", "").await.unwrap();
    let base = load_core_content(&core_dir()).unwrap();
    let host = mysteries_persist::load_with_content(&saved, &base.content).unwrap();
    let state = host.state();
    let city = mysteries_persist::setup::city_content(&base.content).unwrap();
    let ui = UiContent::from_content(&base.content).unwrap();
    let want = |s: u32, kind: u8, arg: &[u8]| {
        ui_view_bytes(state, SeatId(s), kind, arg, Some(&ui), Some(&city))
    };
    let tile = rmp_serde::to_vec(&(0u8, 3u16, 4u16)).unwrap();
    let design = ItemDesign {
        record: "x".into(),
        bonus: 0,
        powers: Vec::new(),
        ..Default::default()
    };
    let simple = [
        (SeatQuery::Magic, 0u8, Vec::new()),
        (SeatQuery::Spells, 1, Vec::new()),
        (SeatQuery::Armies, 2, Vec::new()),
        (SeatQuery::Designer, 3, Vec::new()),
        (SeatQuery::History, 7, Vec::new()),
        (SeatQuery::Astrologer, 8, Vec::new()),
        (SeatQuery::Tax, 9, Vec::new()),
        (SeatQuery::ScoreBreakdown, 14, Vec::new()),
        (SeatQuery::CitiesOverview, 15, Vec::new()),
        (
            SeatQuery::Tile {
                plane: 0,
                x: 3,
                y: 4,
            },
            6,
            tile.clone(),
        ),
        (
            SeatQuery::Treasure {
                plane: 0,
                x: 3,
                y: 4,
            },
            10,
            tile,
        ),
        (
            SeatQuery::Quote {
                design: design.clone(),
            },
            4,
            rmp_serde::to_vec_named(&design).unwrap(),
        ),
    ];
    for (n, (query, kind, arg)) in simple.into_iter().enumerate() {
        for s in 0..2u32 {
            let got = ask(&mut ws[s as usize], n as u32, query.clone()).await;
            assert_eq!(got, want(s, kind, &arg), "{query:?} for seat {s}");
        }
    }
    // Each seat's Magic sheet is its own.
    assert_ne!(
        ask(&mut ws[0], 90, SeatQuery::Magic).await,
        ask(&mut ws[1], 91, SeatQuery::Magic).await
    );

    // Cities: every row of a seat's overview is its own, and the city panel answers for those
    // only. A rival's city answers nil (the leak test).
    let rows = |s: u32| -> Vec<u32> {
        let v: serde_json::Value = rmp_serde::from_slice(&want(s, 15, &[])).unwrap();
        v["cities"]
            .as_array()
            .map(|a| a.iter().map(|r| r["id"].as_u64().unwrap() as u32).collect())
            .unwrap_or_default()
    };
    let (own0, own1) = (rows(0), rows(1));
    assert!(
        !own0.is_empty() && !own1.is_empty(),
        "each wizard has a capital"
    );
    for id in &own0 {
        assert!(!own1.contains(id));
        let got = ask(&mut ws[0], 100, SeatQuery::CityView { city: *id }).await;
        assert_eq!(
            got,
            rmp_serde::to_vec_named(&city_view_of(state, SeatId(0), CityId(*id), &city)).unwrap()
        );
        assert_ne!(got, NIL);
        assert_eq!(
            ask(&mut ws[1], 101, SeatQuery::CityView { city: *id }).await,
            NIL
        );
        let q = ExplainQuery {
            stat: 0,
            subject: ExplainSubject::City { id: *id },
        };
        let got = ask(&mut ws[0], 102, SeatQuery::Explain { query: q.clone() }).await;
        let rules = mysteries_rules::Rules::new();
        let effects = mysteries_rules::EffectIndex::new();
        let reply = explain_reply(&host, &rules, &effects, Some(&city), SeatId(0), &q);
        assert_eq!(got, rmp_serde::to_vec_named(&reply).unwrap());
    }
    let seen: serde_json::Value =
        rmp_serde::from_slice(&ask(&mut ws[1], 103, SeatQuery::CitiesOverview).await).unwrap();
    for row in seen["cities"].as_array().unwrap() {
        assert!(!own0.contains(&(row["id"].as_u64().unwrap() as u32)));
    }

    // Debug query with scope "all" exposes all cities (including seat 0's cities to seat 1).
    use axum::body::Body;
    use axum::http::Request;
    use tower::ServiceExt as _;
    let app = mysteries_server::router(server.clone());
    let req = Request::post(format!("/games/{}/debug/query", created.game))
        .header("content-type", "application/json")
        .body(Body::from(
            serde_json::json!({
                "seat": 1,
                "scope": "all",
                "query": { "q": "CitiesOverview" }
            })
            .to_string(),
        ))
        .unwrap();
    let resp = app.clone().oneshot(req).await.unwrap();
    let all_overview_bytes = axum::body::to_bytes(resp.into_body(), 1 << 20)
        .await
        .unwrap();
    let all_overview: serde_json::Value = rmp_serde::from_slice(&all_overview_bytes).unwrap();
    let all_ids: Vec<u32> = all_overview["cities"]
        .as_array()
        .unwrap()
        .iter()
        .map(|row| row["id"].as_u64().unwrap() as u32)
        .collect();
    for id in &own0 {
        assert!(
            all_ids.contains(id),
            "scope=all CitiesOverview should include city {id}"
        );
        let req = Request::post(format!("/games/{}/debug/query", created.game))
            .header("content-type", "application/json")
            .body(Body::from(
                serde_json::json!({
                    "seat": 1,
                    "scope": "all",
                    "query": { "q": "CityView", "city": id }
                })
                .to_string(),
            ))
            .unwrap();
        let resp = app.clone().oneshot(req).await.unwrap();
        let city_bytes = axum::body::to_bytes(resp.into_body(), 1 << 20)
            .await
            .unwrap();
        let city_view: Option<serde_json::Value> = rmp_serde::from_slice(&city_bytes).unwrap();
        assert!(
            city_view.is_some(),
            "scope=all CityView should return city {id}"
        );
    }

    // Unexplored tile at (0, 39, 19) is hidden from seat 1 but revealed under scope=all.
    let seat_tile = rmp_serde::from_slice::<serde_json::Value>(
        &ask(
            &mut ws[1],
            104,
            SeatQuery::Tile {
                plane: 0,
                x: 39,
                y: 19,
            },
        )
        .await,
    )
    .unwrap();
    assert_eq!(seat_tile["explored"], serde_json::json!(false));

    let req = Request::post(format!("/games/{}/debug/query", created.game))
        .header("content-type", "application/json")
        .body(Body::from(
            serde_json::json!({
                "seat": 1,
                "scope": "all",
                "query": { "q": "Tile", "plane": 0, "x": 39, "y": 19 }
            })
            .to_string(),
        ))
        .unwrap();
    let resp = app.clone().oneshot(req).await.unwrap();
    let all_tile_bytes = axum::body::to_bytes(resp.into_body(), 1 << 20)
        .await
        .unwrap();
    let all_tile: serde_json::Value = rmp_serde::from_slice(&all_tile_bytes).unwrap();
    assert_eq!(all_tile["explored"], serde_json::json!(true));
}

#[tokio::test]
async fn a_game_without_the_core_content_answers_the_screens_nil() {
    let (server, addr) = start().await;
    let created = server.create_game(two_humans()).unwrap();
    let mut ws = join(addr, created.game, &token_of(&created, 0))
        .await
        .unwrap();
    for (n, query) in [
        SeatQuery::Magic,
        SeatQuery::Spells,
        SeatQuery::Armies,
        SeatQuery::CitiesOverview,
        SeatQuery::CityView { city: 1 },
    ]
    .into_iter()
    .enumerate()
    {
        assert_eq!(ask(&mut ws, n as u32, query).await, NIL);
    }
}
