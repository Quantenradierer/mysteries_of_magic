use mysteries_modhost::parse_manifest;

fn parse(tier: &str, scripts: &str) -> Result<(), String> {
    let json = format!(
        r#"{{ "id": "m", "version": "1.0.0", "tier": "{tier}", "engine": "^1.0.0",
            "schemaVersion": 1, "scripts": {scripts} }}"#
    );
    parse_manifest(json.as_bytes())
        .map(|_| ())
        .map_err(|e| format!("{e:?}"))
}

#[test]
fn a_script_manifest_reads_every_section() {
    let json = r#"{ "id": "m", "version": "1.0.0", "tier": "script", "engine": "^1.0.0",
        "schemaVersion": 1,
        "scripts": { "files": ["a.rhai"], "hooks": { "turn.end": "f" },
          "around": { "core:r": "g" }, "replace": { "core:s": "h" },
          "commands": { "go": "c" }, "ai": { "ai.score": "a" }, "fields": ["x"],
          "budget": { "perCall": 100, "perTurn": 500 } } }"#;
    let m = parse_manifest(json.as_bytes()).unwrap();
    let s = m.scripts.unwrap();
    assert_eq!(s.hooks["turn.end"], "f");
    assert_eq!(s.around["core:r"], "g");
    assert_eq!(s.replace["core:s"], "h");
    assert_eq!(s.commands["go"], "c");
    assert_eq!(s.ai["ai.score"], "a");
    assert_eq!(s.fields, ["x"]);
    assert_eq!(
        (s.budget.per_call, s.budget.per_turn),
        (Some(100), Some(500))
    );
}

#[test]
fn bad_scripts_sections_are_refused() {
    assert!(
        parse("script", "null").is_err(),
        "script tier needs a section"
    );
    assert!(parse("data", r#"{ "files": ["a.rhai"] }"#).is_err());
    assert!(parse("script", r#"{ "files": [] }"#).is_err());
    assert!(parse(
        "script",
        r#"{ "files": ["a"], "hooks": { "h": "not a name" } }"#
    )
    .is_err());
    assert!(parse(
        "script",
        r#"{ "files": ["a"], "around": { "r": "f" }, "replace": { "r": "g" } }"#
    )
    .is_err());
    assert!(parse(
        "script",
        r#"{ "files": ["a"], "budget": { "perTurn": 0 } }"#
    )
    .is_err());
    assert!(parse("script", r#"{ "files": ["a"], "bogus": 1 }"#).is_err());
}

#[test]
fn a_data_mod_may_say_null() {
    assert!(parse("data", "null").is_ok());
}
