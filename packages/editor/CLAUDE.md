# editor

The in-browser data editor's page (T-123a, architecture §6 "Editor"): forms from the JSON Schemas, the validator's errors beside the fields, a unit's preview with the explain trace, and the zip export. It is plain DOM, no framework.

- No rule logic and no validation here. Every check, preview and the zip come from `mysteries-editor` (T-123) through the `EditorApi` the page gives `mountEditor`; the page (`client-web`) wraps the `wasm-editor` module in a Worker.
- `form.ts` builds a form from one JSON Schema (`data/schemas/<schemaVersion>/<kind>.json`, generated from the Rust types): integers, strings, enums, booleans, string lists and nested objects get fields; anything else (maps, lists of objects) is a JSON text area. An emptied field removes its key, so a record keeps only what the author set. Each field carries `data-path` (`/combat/melee`).
- `records.ts` reads the records of a mod's `content/*.json` and writes one back (the files are JSON arrays of records); a patch entry's path in a loader error (`[0].combat.melee`) names the record index and the field path.
- Every visible string comes from `packages/i18n` (`ui/editor/*`). Tests are in `test/`.
