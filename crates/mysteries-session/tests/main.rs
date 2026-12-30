//! The mysteries-session integration tests, built as one binary (see `Cargo.toml`). Each module is one
//! former `tests/*.rs` file; shared helpers live in `common`. `ts` builds only with the `ts`
//! feature.

mod battle_auto;
mod battlecast;
mod between_turns;
mod common;
mod defender_choice;
mod diplomacy_view;
mod events;
mod filter;
mod host;
mod hotseat;
mod insight_view;
mod pause_involved;
mod pipeline;
mod simultaneous;
mod takeover;
mod timeout;
mod ts;
mod unit_actions;
mod until_contact;
mod view;
mod window;
