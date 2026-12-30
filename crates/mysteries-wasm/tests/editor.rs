//! T-123: the page's editor entry points (`mysteries_wasm::editor`) are the `mysteries-editor` functions. The
//! native half of the acceptance test is `crates/mysteries-editor/tests/editor.rs`; this file checks the
//! MessagePack request path the browser uses, and `packages/client-web/test/editor-wasm.test.ts` runs
//! the built module.

use std::collections::BTreeMap;
use std::path::Path;

use serde::Serialize;

#[derive(Serialize)]
struct Source {
    label: String,
    files: BTreeMap<String, serde_bytes_like::Bin>,
}

mod serde_bytes_like {
    use serde::{Serialize, Serializer};

    /// A file's bytes as MessagePack `bin`.
    pub struct Bin(pub Vec<u8>);

    impl Serialize for Bin {
        fn serialize<S: Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
            s.serialize_bytes(&self.0)
        }
    }
}

#[derive(Serialize)]
struct Preview {
    sources: Vec<Source>,
    unit: String,
}

#[derive(Serialize)]
struct Export {
    files: BTreeMap<String, serde_bytes_like::Bin>,
}

#[test]
fn the_message_pack_entry_points_validate_preview_and_export() {
    let full = |melee: u8| {
        let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../data/test-content");
        let mut out = BTreeMap::new();
        let mut stack = vec![root.clone()];
        while let Some(dir) = stack.pop() {
            for entry in std::fs::read_dir(dir).unwrap() {
                let path = entry.unwrap().path();
                if path.is_dir() {
                    stack.push(path);
                } else {
                    let key = path
                        .strip_prefix(&root)
                        .unwrap()
                        .to_string_lossy()
                        .replace('\\', "/");
                    let mut bytes = std::fs::read(&path).unwrap();
                    if key == "content/units.json" {
                        let text = String::from_utf8(bytes).unwrap();
                        bytes = text
                            .replacen("\"melee\":1", &format!("\"melee\":{melee}"), 1)
                            .into_bytes();
                    }
                    out.insert(key, serde_bytes_like::Bin(bytes));
                }
            }
        }
        out
    };
    let request = Preview {
        sources: vec![Source {
            label: "test-content".into(),
            files: full(4),
        }],
        unit: "test:unit/spearman".into(),
    };
    let bytes = rmp_serde::to_vec_named(&request).unwrap();
    let json: serde_json::Value =
        serde_json::from_str(&mysteries_editor::preview_bytes(&bytes).unwrap()).unwrap();
    assert_eq!(json["stats"][0]["stat"], "melee");
    assert_eq!(json["stats"][0]["points"], 4);

    let project = rmp_serde::to_vec_named(&serde_json::json!({
        "sources": [{"label": "test-content", "files": {}}]
    }))
    .unwrap();
    let report: serde_json::Value =
        serde_json::from_str(&mysteries_editor::validate_bytes(&project).unwrap()).unwrap();
    assert_eq!(report["ok"], false, "an empty mod does not validate");

    let export = rmp_serde::to_vec_named(&Export { files: full(4) }).unwrap();
    let zip = mysteries_editor::export_bytes(&export).unwrap();
    assert_eq!(&zip[..4], b"PK\x03\x04");
}
