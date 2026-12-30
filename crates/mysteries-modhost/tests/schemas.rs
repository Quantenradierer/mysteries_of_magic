//! Committed content schemas for the current schema version (`data/schemas/<n>/`) match the Rust
//! types (drift check, T-019). Older folders are frozen snapshots and are not checked here.
//! Run with `MYSTERIES_WRITE_SCHEMAS=1 cargo test -p mysteries-modhost --test schemas` to regenerate them.

use std::fs;
use std::path::PathBuf;

use mysteries_modhost::migrate::CURRENT_SCHEMA_VERSION;
use mysteries_modhost::schema_files;

#[test]
fn committed_schemas_match_the_rust_types() {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join(format!("../../data/schemas/{CURRENT_SCHEMA_VERSION}"));
    let write = std::env::var_os("MYSTERIES_WRITE_SCHEMAS").is_some();
    if write {
        fs::create_dir_all(&dir).expect("create schema dir");
    }
    for (name, text) in schema_files() {
        let path = dir.join(name);
        if write {
            fs::write(&path, &text).expect("write schema");
        } else {
            let committed = fs::read_to_string(&path).unwrap_or_else(|_| {
                panic!(
                    "{} is missing; regenerate with MYSTERIES_WRITE_SCHEMAS=1",
                    path.display()
                )
            });
            assert_eq!(
                committed, text,
                "{name} drifted; regenerate with MYSTERIES_WRITE_SCHEMAS=1"
            );
        }
    }
}
