//! The mysteries-modhost integration tests, built as one binary (see `Cargo.toml`). Each module is one
//! former `tests/*.rs` file; shared helpers live in `common`.

mod common;
mod conflicts;
mod content;
mod event_records;
mod lock;
mod migrations;
mod patch;
mod patch_delete;
mod patch_files;
mod pipeline;
mod reference;
mod resolve;
mod schemas;
mod setup_content;
mod site_records;
mod starting_city;
mod test_content_mod;
mod turn_pipeline;
mod unit_records;
