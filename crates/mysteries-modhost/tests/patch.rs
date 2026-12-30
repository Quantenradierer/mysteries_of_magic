//! JSON Merge Patch (RFC 7396) and JSON Patch (RFC 6902) with key selectors.

use mysteries_modhost::patch::{json_patch, merge_patch};
use serde_json::{json, Value};

fn merged(target: Value, patch: Value) -> Value {
    let mut out = target;
    merge_patch(&mut out, &patch);
    out
}

fn patched(doc: Value, ops: Value) -> Result<Value, mysteries_modhost::patch::PatchError> {
    let mut out = doc;
    json_patch(&mut out, &ops)?;
    Ok(out)
}

fn unit() -> Value {
    json!({
        "id": "test:unit/spearman",
        "cost": 10,
        "effects": [
            { "key": "cost", "scope": "self" },
            { "key": "melee", "scope": "self" }
        ]
    })
}

// Merge patch.

#[test]
fn merge_replaces_scalars_and_adds_members() {
    let out = merged(unit(), json!({ "cost": 12, "moves": 2 }));
    assert_eq!(out["cost"], 12);
    assert_eq!(out["moves"], 2);
    assert_eq!(out["id"], "test:unit/spearman");
}

#[test]
fn merge_null_removes_a_member() {
    let out = merged(unit(), json!({ "cost": null }));
    assert!(out.get("cost").is_none());
}

#[test]
fn merge_recurses_into_objects_and_replaces_arrays_whole() {
    let target = json!({ "stats": { "a": 1, "b": 2 }, "tags": [1, 2, 3] });
    let out = merged(target, json!({ "stats": { "b": 5 }, "tags": [9] }));
    assert_eq!(out, json!({ "stats": { "a": 1, "b": 5 }, "tags": [9] }));
}

#[test]
fn merge_with_a_non_object_replaces_the_target() {
    assert_eq!(merged(unit(), json!(7)), json!(7));
    let out = merged(json!(7), json!({ "a": 1 }));
    assert_eq!(out, json!({ "a": 1 }));
}

// JSON Patch on plain paths.

#[test]
fn add_replace_and_remove_on_an_object() {
    let ops = json!([
        { "op": "add", "path": "/moves", "value": 2 },
        { "op": "replace", "path": "/cost", "value": 11 },
        { "op": "remove", "path": "/id" }
    ]);
    let out = patched(unit(), ops).unwrap();
    assert_eq!(out["moves"], 2);
    assert_eq!(out["cost"], 11);
    assert!(out.get("id").is_none());
}

#[test]
fn array_index_and_dash_append() {
    let doc = json!({ "xs": [1, 2] });
    let ops = json!([
        { "op": "add", "path": "/xs/1", "value": 9 },
        { "op": "add", "path": "/xs/-", "value": 3 },
        { "op": "replace", "path": "/xs/0", "value": 0 },
        { "op": "remove", "path": "/xs/2" }
    ]);
    assert_eq!(patched(doc, ops).unwrap(), json!({ "xs": [0, 9, 3] }));
}

#[test]
fn move_and_copy() {
    let doc = json!({ "a": { "v": 1 }, "b": 0 });
    let ops = json!([
        { "op": "copy", "from": "/a/v", "path": "/c" },
        { "op": "move", "from": "/a", "path": "/b" }
    ]);
    assert_eq!(
        patched(doc, ops).unwrap(),
        json!({ "b": { "v": 1 }, "c": 1 })
    );
}

#[test]
fn test_op_passes_or_fails_the_whole_patch() {
    let ok = json!([{ "op": "test", "path": "/cost", "value": 10 }]);
    assert!(patched(unit(), ok).is_ok());
    let bad = json!([
        { "op": "replace", "path": "/cost", "value": 1 },
        { "op": "test", "path": "/cost", "value": 10 }
    ]);
    let err = patched(unit(), bad).unwrap_err();
    assert_eq!(err.op, 1);
}

#[test]
fn a_failing_patch_changes_nothing() {
    let ops = json!([
        { "op": "replace", "path": "/cost", "value": 99 },
        { "op": "remove", "path": "/missing" }
    ]);
    let mut doc = unit();
    let before = doc.clone();
    let err = json_patch(&mut doc, &ops).unwrap_err();
    assert_eq!(err.op, 1);
    assert_eq!(doc, before);
}

#[test]
fn pointer_escapes_are_decoded() {
    let doc = json!({ "a/b": { "c~d": 1 } });
    let ops = json!([{ "op": "replace", "path": "/a~1b/c~0d", "value": 2 }]);
    assert_eq!(patched(doc, ops).unwrap(), json!({ "a/b": { "c~d": 2 } }));
}

#[test]
fn empty_path_replaces_the_whole_document() {
    let ops = json!([{ "op": "replace", "path": "", "value": [1] }]);
    assert_eq!(patched(unit(), ops).unwrap(), json!([1]));
}

// Key selectors: `name[key=value]` picks the one array element whose `key` member is `value`.

#[test]
fn key_selector_patches_one_effect_in_a_list() {
    let ops = json!([
        { "op": "replace", "path": "/effects[key=cost]/scope", "value": "otherWizards" }
    ]);
    let out = patched(unit(), ops).unwrap();
    assert_eq!(
        out["effects"][0],
        json!({ "key": "cost", "scope": "otherWizards" })
    );
    assert_eq!(
        out["effects"][1],
        json!({ "key": "melee", "scope": "self" })
    );
}

#[test]
fn key_selector_removes_one_element() {
    let ops = json!([{ "op": "remove", "path": "/effects[key=melee]" }]);
    let out = patched(unit(), ops).unwrap();
    assert_eq!(out["effects"], json!([{ "key": "cost", "scope": "self" }]));
}

#[test]
fn key_selector_replaces_a_whole_element() {
    let ops = json!([
        { "op": "replace", "path": "/effects[key=melee]", "value": { "key": "melee", "scope": "none" } }
    ]);
    let out = patched(unit(), ops).unwrap();
    assert_eq!(out["effects"][1]["scope"], "none");
}

#[test]
fn key_selector_with_an_escaped_value() {
    let doc = json!({ "xs": [{ "key": "a/b", "v": 1 }] });
    let ops = json!([{ "op": "replace", "path": "/xs[key=a~1b]/v", "value": 2 }]);
    assert_eq!(patched(doc, ops).unwrap()["xs"][0]["v"], 2);
}

#[test]
fn selector_matching_nothing_is_an_error() {
    let ops = json!([{ "op": "replace", "path": "/effects[key=none]/scope", "value": "x" }]);
    let err = patched(unit(), ops).unwrap_err();
    assert_eq!(err.op, 0);
    assert_eq!(err.path, "/effects[key=none]/scope");
}

#[test]
fn selector_matching_twice_is_an_error() {
    let doc = json!({ "xs": [{ "key": "k" }, { "key": "k" }] });
    let ops = json!([{ "op": "remove", "path": "/xs[key=k]" }]);
    assert!(patched(doc, ops).is_err());
}

#[test]
fn selector_cannot_be_an_insertion_point() {
    let ops = json!([{ "op": "add", "path": "/effects[key=cost]", "value": {} }]);
    assert!(patched(unit(), ops).is_err());
}

#[test]
fn selector_needs_an_array() {
    let ops = json!([{ "op": "replace", "path": "/cost[key=cost]", "value": 1 }]);
    assert!(patched(unit(), ops).is_err());
}

#[test]
fn malformed_operations_are_errors() {
    for ops in [
        json!({ "op": "add", "path": "/x", "value": 1 }),
        json!([{ "op": "frob", "path": "/x" }]),
        json!([{ "op": "add", "value": 1 }]),
        json!([{ "op": "add", "path": "no-slash", "value": 1 }]),
        json!([{ "op": "remove", "path": "/effects/9" }]),
        json!([{ "op": "add", "path": "/effects/01", "value": 1 }]),
    ] {
        assert!(patched(unit(), ops).is_err());
    }
}
