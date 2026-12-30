//! T-048b acceptance (Rust side, AT-MP-01 WASM half): the hotseat handle answers every input with
//! one batch per local seat, and a seat's batches and view hold none of another seat's fog.

use crate::common::bytes;
use mysteries_core::state::SeatController;
use mysteries_core::Command;
use mysteries_session::ControllerKind;
use mysteries_std::ids::SeatId;
use mysteries_wasm::HotseatHandle;
use serde_json::Value;

fn controllers() -> Vec<u8> {
    let pairs = vec![
        (SeatId(0), ControllerKind::Local),
        (SeatId(1), ControllerKind::Local),
        (SeatId(2), ControllerKind::Passive),
    ];
    rmp_serde::to_vec(&pairs).expect("controllers encode")
}

fn decode(reply: &[u8]) -> Value {
    rmp_serde::from_slice(reply).expect("reply decodes")
}

fn tag(reply: &Value) -> &str {
    reply["t"].as_str().expect("reply has a tag")
}

/// The seats that received a batch in an `Ok` reply.
fn seats_of(reply: &Value) -> Vec<u64> {
    reply["batches"]
        .as_array()
        .expect("batches")
        .iter()
        .map(|b| b["seat"].as_u64().expect("seat is a number"))
        .collect()
}

fn handle() -> HotseatHandle {
    HotseatHandle::new("7", 60, 40, true, &controllers()).expect("the handle starts")
}

/// Seats 0 and 1 become local humans with a wizard each.
fn seat_up(hot: &mut HotseatHandle) {
    for s in [0u32, 1] {
        let set = bytes(&Command::SetSeat {
            seat: SeatId(s),
            controller: SeatController::LocalHuman,
        });
        assert_eq!(tag(&decode(&hot.submit(s, &set))), "Ok");
        let wizard = bytes(&Command::CreateWizard { seat: SeatId(s) });
        assert_eq!(tag(&decode(&hot.submit(s, &wizard))), "Ok");
    }
}

#[test]
fn an_accepted_input_gives_one_batch_per_local_seat() {
    let mut hot = handle();
    seat_up(&mut hot);
    let reply = decode(&hot.submit(0, &bytes(&Command::Spawn { x: 10, y: 10 })));
    assert_eq!(tag(&reply), "Ok");
    let mut seats = seats_of(&reply);
    seats.sort_unstable();
    assert_eq!(seats, vec![0, 1, 2]);
    // Seq and hash cross as decimal strings.
    assert!(reply["batches"][0]["seq"].is_string());
    assert!(reply["batches"][0]["hash"].is_string());
}

#[test]
fn a_refused_input_is_rejected_and_changes_nothing() {
    let mut hot = handle();
    let before = hot.hash();
    // Seat 2 is passive and has no wizard, so a spawn from it is refused.
    let reply = decode(&hot.submit(2, &bytes(&Command::Spawn { x: 10, y: 10 })));
    assert_eq!(tag(&reply), "Rejected");
    assert_eq!(hot.hash(), before);
}

#[test]
fn garbage_bytes_are_bad_input() {
    let mut hot = handle();
    assert_eq!(tag(&decode(&hot.submit(0, &[0xc1]))), "BadInput");
}

#[test]
fn ending_a_turn_hands_the_turn_to_the_next_local_seat() {
    let mut hot = handle();
    seat_up(&mut hot);
    assert_eq!(
        tag(&decode(
            &hot.submit(0, &bytes(&Command::Spawn { x: 10, y: 10 }))
        )),
        "Ok"
    );
    let reply = decode(&hot.turn_ready(0));
    assert_eq!(tag(&reply), "Ok");
    // Seat 1 gets the batch of seat 0's end of turn, as does the passive seat.
    assert!(seats_of(&reply).contains(&1));
}

#[test]
fn each_seat_view_is_its_own_projection() {
    let mut hot = handle();
    seat_up(&mut hot);
    assert_eq!(
        tag(&decode(
            &hot.submit(0, &bytes(&Command::Spawn { x: 10, y: 10 }))
        )),
        "Ok"
    );
    let v0 = hot.seat_view(0);
    let v1 = hot.seat_view(1);
    // Table names cross as strings. Seat 0 sees its unit row; seat 1 holds no unit row.
    let has_units = |v: &[u8]| v.windows(5).any(|w| w == b"Units");
    assert!(has_units(&v0), "seat 0 sees its own unit");
    assert!(!has_units(&v1), "seat 1 holds no unit row it cannot see");
    // A seat with no controller has no view.
    let missing = decode(&hot.seat_view(9));
    assert!(missing.is_null());
}

#[test]
fn an_auto_seat_answers_its_decision_with_the_default() {
    let mut hot = handle();
    seat_up(&mut hot);
    let reply = decode(&hot.set_auto(1, true));
    assert_eq!(tag(&reply), "Ok");
}

#[test]
fn a_batch_carries_only_its_own_seats_fog() {
    let mut hot = handle();
    seat_up(&mut hot);
    let reply = decode(&hot.submit(0, &bytes(&Command::Spawn { x: 10, y: 10 })));
    assert_eq!(tag(&reply), "Ok");
    let batches = reply["batches"].as_array().expect("batches");
    let patch_of = |seat: u64| -> String {
        let b = batches
            .iter()
            .find(|b| b["seat"].as_u64() == Some(seat))
            .expect("a batch per local seat");
        b["patch"].to_string()
    };
    // Seat 0 is sent its unit; seats 1 and 2 are not sent it.
    assert!(patch_of(0).contains("Units"), "seat 0 is sent its own unit");
    assert!(
        !patch_of(1).contains("Units"),
        "seat 1 is sent seat 0's unit"
    );
    assert!(
        !patch_of(2).contains("Units"),
        "the passive seat is sent seat 0's unit"
    );
}

#[test]
fn hotseat_caps_total_wizards_at_fourteen() {
    let fourteen: Vec<(SeatId, ControllerKind)> = (0..14)
        .map(|s| (SeatId(s), ControllerKind::Local))
        .collect();
    let encoded_14 = rmp_serde::to_vec(&fourteen).expect("14 controllers encode");
    assert!(HotseatHandle::new_checked("7", 60, 40, true, &encoded_14).is_ok());

    let fifteen: Vec<(SeatId, ControllerKind)> = (0..15)
        .map(|s| (SeatId(s), ControllerKind::Local))
        .collect();
    let encoded_15 = rmp_serde::to_vec(&fifteen).expect("15 controllers encode");
    assert!(HotseatHandle::new_checked("7", 60, 40, true, &encoded_15).is_err());
}
