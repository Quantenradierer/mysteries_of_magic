//! T-046c acceptance (Rust side): a seat's view core (`mysteries-wasm`, feature `view`, design) built
//! from the server's frames alone answers the seat's map pieces and path previews as the server's
//! own state does. The server's state is mirrored by a local `SessionHost` built the same way
//! (`mysteries_server::session_host`), as online.rs does.

use std::collections::BTreeMap;

use mysteries_core::state::SeatController;
use mysteries_core::Command;
use mysteries_map::TileRef;
use mysteries_server::{session_host, Server, ServerMsg};
use mysteries_session::view::{map_pieces, path_preview, seat_summary, ViewScope};
use mysteries_session::{ControllerKind, SessionHost};
use mysteries_std::ids::{SeatId, UnitId};
use mysteries_wasm::view_core::ViewCore;

use crate::support::seat as seat_id;
use crate::support::*;

/// Both seats' sockets, the view cores they feed, and the server's state mirror.
struct Play {
    _server: Server,
    ws: [Ws; 2],
    views: [ViewCore; 2],
    replica: SessionHost,
}

impl Play {
    async fn start() -> Self {
        let (server, addr) = start().await;
        let created = server.create_game(two_humans()).unwrap();
        let mut ws = [
            join(addr, created.game, &token_of(&created, 0))
                .await
                .unwrap(),
            join(addr, created.game, &token_of(&created, 1))
                .await
                .unwrap(),
        ];
        let kinds: BTreeMap<SeatId, ControllerKind> = [
            (seat_id(0), ControllerKind::Remote),
            (seat_id(1), ControllerKind::Remote),
        ]
        .into_iter()
        .collect();
        let replica = session_host(initial(), kinds);
        let mut views = Vec::new();
        for socket in ws.iter_mut() {
            let (bytes, msg) = next_frame(socket).await;
            assert!(matches!(msg, ServerMsg::Snapshot(_)), "a snapshot first");
            views.push(ViewCore::from_snapshot(&bytes).expect("the view core takes the snapshot"));
        }
        let views: [ViewCore; 2] = views.try_into().ok().expect("two seats");
        let play = Self {
            _server: server,
            ws,
            views,
            replica,
        };
        play.check();
        play
    }

    /// One player command. An accepted one gives each seat one batch, which both view cores apply
    /// and the mirror applies too; a refused one reaches only its sender. Returns whether it was
    /// accepted.
    async fn command(&mut self, by: usize, cmd: Command) -> bool {
        send(&mut self.ws[by], seat_id(by as u32), cmd.clone()).await;
        let (bytes, msg) = next_frame(&mut self.ws[by]).await;
        if !matches!(msg, ServerMsg::Batch(_)) {
            return false;
        }
        self.replica
            .submit(seat_id(by as u32), cmd)
            .expect("the mirror admits what the server admits");
        self.views[by].apply(&bytes).expect("the batch applies");
        let other = 1 - by;
        let (other_bytes, other_msg) = next_frame(&mut self.ws[other]).await;
        assert!(
            matches!(other_msg, ServerMsg::Batch(_)),
            "the other seat gets the batch"
        );
        self.views[other]
            .apply(&other_bytes)
            .expect("the batch applies");
        self.check();
        true
    }

    /// Both view cores answer what the mirror's state answers for their seats: the map pieces, and
    /// the path of each of the seat's units to the tiles around it.
    fn check(&self) {
        for s in 0..2u32 {
            let state = self.replica.state();
            let want = map_pieces(state, ViewScope::Seat(seat_id(s)));
            assert_eq!(
                self.views[s as usize].map_pieces(),
                want,
                "seat {s}'s map pieces"
            );
            let want = seat_summary(state, seat_id(s), state.meta().turn);
            assert_eq!(
                self.views[s as usize].seat_summary(),
                want,
                "seat {s}'s summary"
            );
            for unit in state
                .units
                .iter()
                .filter(|(_, u)| u.owner == self.replica.wizard_for(seat_id(s)))
                .map(|(id, _)| id.0)
            {
                let at = state.units.get(&UnitId(unit)).unwrap();
                for dy in -2i32..=2 {
                    for dx in -2i32..=2 {
                        let (Ok(x), Ok(y)) = (
                            u16::try_from(at.x as i32 + dx),
                            u16::try_from(at.y as i32 + dy),
                        ) else {
                            continue;
                        };
                        let want = path_preview(state, seat_id(s), UnitId(unit), x, y);
                        let got = self.views[s as usize].path_preview(unit, x, y);
                        assert_eq!(got, want, "seat {s}'s path to ({x}, {y}) for unit {unit}");
                    }
                }
            }
        }
    }
}

/// Plain tiles in a line, as online.rs picks them: the walk starts on the first one.
fn plain_line(state: &mysteries_core::GameState) -> Option<(u16, u16, i32, i32)> {
    let plain = |x: i32, y: i32| {
        let (Ok(x), Ok(y)) = (u16::try_from(x), u16::try_from(y)) else {
            return false;
        };
        state
            .map
            .index(TileRef { plane: 0, x, y })
            .ok()
            .and_then(|i| state.map.get(mysteries_map::LayerKey::Terrain, i))
            .is_some_and(|t| t == 0)
    };
    (0..40i32)
        .flat_map(|y| (0..50i32).map(move |x| (x, y)))
        .flat_map(|(x, y)| [(1, 0), (0, 1)].map(|(dx, dy)| (x, y, dx, dy)))
        .find(|&(x, y, dx, dy)| (1..=4).all(|k| plain(x + k * dx, y + k * dy)))
        .map(|(x, y, dx, dy)| (x as u16, y as u16, dx, dy))
}

#[tokio::test]
async fn a_seats_view_core_answers_as_the_servers_state_does() {
    let mut p = Play::start().await;
    // Setup, as online.rs does: each seat takes its controller and wizard, then its capital.
    for s in 0..2u32 {
        assert!(
            p.command(
                s as usize,
                Command::SetSeat {
                    seat: seat_id(s),
                    controller: SeatController::RemoteHuman
                }
            )
            .await
        );
    }
    for s in 0..2u32 {
        assert!(
            p.command(s as usize, Command::CreateWizard { seat: seat_id(s) })
                .await
        );
    }
    let cities: Vec<u32> = p
        .replica
        .state()
        .cities
        .iter()
        .map(|(id, _)| id.0)
        .collect();
    for s in 0..2u32 {
        let wizard = p.replica.wizard_for(seat_id(s)).expect("a wizard").0;
        assert!(
            p.command(
                s as usize,
                Command::SetCityOwner {
                    city: cities[s as usize],
                    wizard
                }
            )
            .await
        );
    }
    // Seat 0 spawns a unit and walks it along a line of plain tiles; each step changes what it sees.
    let (x0, y0, dx, dy) = plain_line(p.replica.state()).expect("a line of plain tiles");
    assert!(p.command(0, Command::Spawn { x: x0, y: y0 }).await);
    let unit = p
        .replica
        .state()
        .units
        .iter()
        .find(|(_, u)| u.owner == p.replica.wizard_for(seat_id(0)))
        .map(|(id, _)| id.0)
        .expect("seat 0's unit");
    let mut accepted = 0;
    for _ in 0..3 {
        // Each step walks from the unit's tile to the next one along the line, if the server takes it.
        let from = state_unit_tile(&p, unit);
        let to = TileRef {
            plane: 0,
            x: (from.x as i32 + dx) as u16,
            y: (from.y as i32 + dy) as u16,
        };
        // UnitMove stamps the unit's vision as it walks; the legacy Move does not (T-046d).
        if p.command(
            0,
            Command::UnitMove {
                units: vec![unit],
                path: vec![from, to],
            },
        )
        .await
        {
            accepted += 1;
        }
    }
    assert!(accepted >= 1, "seat 0's unit moves at least once");
}

fn state_unit_tile(p: &Play, unit: u32) -> TileRef {
    let u = p
        .replica
        .state()
        .units
        .get(&UnitId(unit))
        .expect("the unit");
    TileRef {
        plane: 0,
        x: u.x,
        y: u.y,
    }
}

#[tokio::test]
async fn a_batch_out_of_sequence_is_refused() {
    let mut p = Play::start().await;
    send(
        &mut p.ws[0],
        seat_id(0),
        Command::SetSeat {
            seat: seat_id(0),
            controller: SeatController::RemoteHuman,
        },
    )
    .await;
    let (bytes, msg) = next_frame(&mut p.ws[0]).await;
    assert!(
        matches!(msg, ServerMsg::Batch(_)),
        "the setup command is accepted"
    );
    p.views[0].apply(&bytes).expect("the next batch applies");
    assert!(
        p.views[0].apply(&bytes).is_err(),
        "a repeated batch is refused"
    );
}

#[tokio::test]
async fn t949_core_snapshot_path_previews_match_server_walking_costs() {
    use mysteries_map::path::IMPASSABLE;
    use mysteries_modhost::content::Record;
    use mysteries_persist::setup::terrain_code_of;
    use std::path::PathBuf;

    let core_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content");
    let loaded =
        mysteries_server::load_core_content(&core_dir).expect("Core content loads");
    let content = loaded.content.clone();
    let ruleset =
        mysteries_persist::setup::ruleset_from_content(&content).expect("standard");

    let terrain_code =
        |id: &str| terrain_code_of(&content, id).unwrap_or_else(|| panic!("missing terrain {id}"));
    let ocean_code = terrain_code("core:terrain/ocean");

    let server = Server::default().with_core_content(loaded);
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(mysteries_server::serve(listener, server.clone()));

    let mut req = two_humans();
    req.ruleset = "core-content".into();
    req.auto_setup = true;
    let new = req.setup.new_game.as_mut().unwrap();
    new.ocean = ocean_code;
    new.terrains = Vec::new();
    new.map_params = serde_json::json!({ "landPct": 40 });
    new.capital.buildings = Vec::new();
    new.capital.units = Vec::new();

    let created = server.create_game(req).unwrap();
    let mut ws = join(addr, created.game, &token_of(&created, 0))
        .await
        .unwrap();
    let (bytes, msg) = next_frame(&mut ws).await;
    let ServerMsg::Snapshot(snap) = msg else {
        panic!("expected snapshot first");
    };
    let move_costs = snap
        .move_costs
        .as_ref()
        .expect("snapshot must carry the server ruleset's move_costs");
    assert_eq!(
        move_costs,
        ruleset.move_costs.profiles(),
        "snapshot must carry the server ruleset's move_costs"
    );
    assert_eq!(
        snap.road_costs,
        ruleset.road_costs.map(|r| (r.road, r.enchanted)),
        "snapshot must carry road_costs"
    );
    let view = ViewCore::from_snapshot(&bytes).expect("ViewCore builds from Core snapshot");
    let unit = view.seat_summary().units[0].clone();
    let w = snap.width;
    let h = snap.height;

    // Check every explored tile in ViewCore's 1-step neighbourhood matches server walking costs.
    let tile_terrain = |x: u16, y: u16| -> Option<u8> {
        let idx = u32::from(y) * u32::from(w) + u32::from(x);
        snap.terrain
            .iter()
            .find(|(i, _)| *i == idx)
            .and_then(|(_, t)| u8::try_from(*t).ok())
    };
    let mut checked_neighbours = 0usize;
    for dy in -1i32..=1 {
        for dx in -1i32..=1 {
            if (dx, dy) == (0, 0) {
                continue;
            }
            let ny_i = i32::from(unit.y) + dy;
            if ny_i < 0 || ny_i >= i32::from(h) {
                continue;
            }
            let nx = ((i32::from(unit.x) + dx + i32::from(w)) % i32::from(w)) as u16;
            let ny = ny_i as u16;
            let Some(code) = tile_terrain(nx, ny) else {
                continue;
            };
            let server_cost = ruleset.move_costs.cost("walking", code);
            let preview = view.path_preview(unit.id, nx, ny);
            if server_cost == IMPASSABLE {
                assert!(
                    preview.is_none(),
                    "terrain code {code} should be impassable"
                );
            } else {
                let p =
                    preview.unwrap_or_else(|| panic!("terrain code {code} should be reachable"));
                assert_eq!(
                    p.cost,
                    u32::from(server_cost),
                    "walking cost of terrain code {code}"
                );
            }
            checked_neighbours += 1;
        }
    }
    assert!(checked_neighbours >= 5, "checked explored neighbours");

    // Verify all Core terrains listed in content match their ruleset walking cost.
    for entry in content.entries() {
        if let Record::Terrain(t) = &entry.record {
            let code = terrain_code(&t.id);
            let got = move_costs
                .get("walking")
                .and_then(|row| row.get(usize::from(code)))
                .copied()
                .unwrap_or(IMPASSABLE);
            assert_eq!(got, ruleset.move_costs.cost("walking", code), "{}", t.id);
        }
    }
}

#[tokio::test]
async fn t957_view_core_matches_server_for_lunarius_flying_mountaineer_and_unexplored() {
    use mysteries_persist::setup::terrain_code_of;
    use std::path::PathBuf;

    let core_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content");
    let loaded =
        mysteries_server::load_core_content(&core_dir).expect("Core content loads");
    let content = loaded.content.clone();
    let ocean_code = terrain_code_of(&content, "core:terrain/ocean").expect("ocean code");
    let hills_code = terrain_code_of(&content, "core:terrain/hills").expect("hills code");
    let mountains_code =
        terrain_code_of(&content, "core:terrain/mountains").expect("mountains code");

    let server = Server::default().with_core_content(loaded);
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(mysteries_server::serve(listener, server.clone()));

    let mut req = two_humans();
    req.ruleset = "core-content".into();
    req.auto_setup = true;
    let new = req.setup.new_game.as_mut().unwrap();
    new.ocean = ocean_code;
    new.terrains = Vec::new();
    new.map_params = serde_json::json!({ "landPct": 40 });
    new.capital.buildings = Vec::new();
    new.capital.units = vec![
        "core:unit/drakes-spearmen".into(),
        "core:unit/dwarves-swordsmen".into(),
    ];
    new.capital.units_by_race = std::collections::BTreeMap::new();

    let created = server.create_game(req).unwrap();
    let mut ws = join(addr, created.game, &token_of(&created, 0))
        .await
        .unwrap();
    let (bytes, msg) = next_frame(&mut ws).await;
    let ServerMsg::Snapshot(snap) = msg else {
        panic!("expected snapshot first");
    };
    assert_eq!(
        snap.unit_type_key.as_deref(),
        Some("core:component/unit-type")
    );
    let profiles = snap
        .unit_move_profiles
        .as_ref()
        .expect("snapshot must carry non-walking profiles");
    assert_eq!(
        profiles
            .get("core:unit/drakes-spearmen")
            .map(String::as_str),
        Some("flying")
    );
    let abilities = snap
        .unit_terrain_abilities
        .as_ref()
        .expect("snapshot must carry terrain abilities");
    assert_eq!(
        abilities.get("core:unit/dwarves-swordsmen").cloned(),
        Some(vec!["mountaineer".into()])
    );
    assert_eq!(
        abilities.get("core:unit/high-elves-spearmen").cloned(),
        Some(vec!["forester".into()])
    );

    let view = ViewCore::from_snapshot(&bytes).expect("ViewCore builds from Core snapshot");
    let units = view.seat_summary().units;
    assert_eq!(units.len(), 2, "capital starts with 2 configured units");
    let flyer = &units[0];
    let mountaineer = &units[1];
    let w = snap.width;
    let h = snap.height;

    let tile_terrain = |x: u16, y: u16| -> Option<u8> {
        let idx = u32::from(y) * u32::from(w) + u32::from(x);
        snap.terrain
            .iter()
            .find(|(i, _)| *i == idx)
            .and_then(|(_, t)| u8::try_from(*t).ok())
    };
    for dy in -1i32..=1 {
        for dx in -1i32..=1 {
            if (dx, dy) == (0, 0) {
                continue;
            }
            let ny_i = i32::from(flyer.y) + dy;
            if ny_i < 0 || ny_i >= i32::from(h) {
                continue;
            }
            let nx = ((i32::from(flyer.x) + dx + i32::from(w)) % i32::from(w)) as u16;
            let ny = ny_i as u16;
            let Some(code) = tile_terrain(nx, ny) else {
                continue;
            };
            let fly_p = view
                .path_preview(flyer.id, nx, ny)
                .unwrap_or_else(|| panic!("flyer should enter terrain code {code}"));
            assert_eq!(fly_p.cost, 2, "flyer always pays 2 half-points per tile");
            if code == hills_code || code == mountains_code {
                let mnt_p = view
                    .path_preview(mountaineer.id, nx, ny)
                    .expect("mountaineer enters hills/mountains");
                assert_eq!(mnt_p.cost, 2, "mountaineer pays 2 half-points on {code}");
            }
        }
    }
    // Unexplored target far from capital still returns a preview for both units.
    let far_x = (flyer.x + w / 2) % w;
    let far_y = if flyer.y > 5 { 1 } else { h - 2 };
    assert!(view.path_preview(flyer.id, far_x, far_y).is_some());
    assert!(view.path_preview(mountaineer.id, far_x, far_y).is_some());
    let _ = ws.close(None).await;
}
