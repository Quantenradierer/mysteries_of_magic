# ADR-0050: Mod loading pipeline choices

Status: proposed (provisional, written by T-018a)

## Context

T-018a adds the loading pipeline to `mom-modhost`: discover each mod's `mod.json`, resolve the load order (ADR-0040), match the `content` and `patches` globs, parse content as JSON and hand the results on in load order. Architecture §6 gives the order of stages but not their shapes: what a mod is as input, how globs behave, what is handed on, and how errors are labelled. T-018a needed a choice on each.

## Decision

1. **A mod is one file map.** Each input is a `ModSource { label, files }`, where `files` is a `ModFiles` holding that mod's root. Discovery means finding `mod.json` at the root of the map. A map without one is a manifest error that carries the label.
2. **Sources are canonically ordered first.** The pipeline sorts sources by label, then by files, before any check. Load order, errors and the hand-off are therefore the same for any input order, including the error reported when several inputs are broken. The label is caller-chosen free text (a folder or zip name) and is only used in messages.
3. **Glob syntax is segment-based.** `/` separates segments. `**` matches any number of whole segments; a trailing `**` needs at least one segment. `*` and `?` work inside one segment and never cross `/`. There are no braces, character classes or escapes. A `**` that is not a whole segment is read as two `*`.
4. **A file that matches both globs goes to both lists.** The content parse still runs on it, so a file that is named by `content` must be JSON whatever else matches it.
5. **Content is handed over as one JSON value per file.** The pipeline does not split files into records; that is the schema stage's job (T-019), which knows the record shape.
6. **Patches are handed over as bytes.** They are not parsed here (T-020).
7. **JSON errors carry the position.** A content file that fails to parse stops the load with `ModError::Content`, which names the mod, the source label, the file, and the 1-based line and column.
8. **The output keeps the file map.** Each `LoadedMod` holds the mod's `ModFiles`, so the caller builds the `RulesetLock` without reading the mod again.

Provisional: each point above is the most reversible option. The owner may prefer, for example, a multi-mod archive as a single input, braces in globs, or records split by the pipeline.

## Consequences

- `tests/pipeline.rs` pins permuted inputs, the JSON error position, the manifest error label, glob selection and the patch hand-off.
- `ModError::Manifest` gained a `source` field. Manifests parsed on their own (`parse_manifest`) carry an empty label.
- Golden replay hashes are unchanged; nothing in `mom-core` or `mom-std` changed.
- T-019 takes the `serde_json::Value` per file and splits it into typed records; T-020 parses the patch bytes.
