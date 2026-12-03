//! Committed content schemas (`data/schemas/1/`) match the Rust types (drift check, T-019).
//! Run with `MOM_WRITE_SCHEMAS=1 cargo test -p mom-modhost --test schemas` to regenerate them.

use std::fs;
use std::path::PathBuf;

use mom_modhost::schema_files;

#[test]
fn committed_schemas_match_the_rust_types() {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/schemas/1");
    let write = std::env::var_os("MOM_WRITE_SCHEMAS").is_some();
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
                    "{} is missing; regenerate with MOM_WRITE_SCHEMAS=1",
                    path.display()
                )
            });
            assert_eq!(
                committed, text,
                "{name} drifted; regenerate with MOM_WRITE_SCHEMAS=1"
            );
        }
    }
}
