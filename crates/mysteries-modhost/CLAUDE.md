# mysteries-modhost

Mod manifests (`manifest.rs`), load-order resolver (`resolve.rs`), ruleset lock (`lock.rs`), errors (`error.rs`), JSON Merge Patch and JSON Patch with key selectors (`patch.rs`, design). Architecture §6.

- `no_std` + `alloc`. No I/O: a mod is an in-memory file map (`ModFiles`), read by the caller.
- Input order never matters. Mods are sorted by ID before any check, so load order, errors and the lock are the same for permuted inputs.
- Ties in the topological sort go to the lower mod ID.
- Versions are semver (`semver` crate, default features off). Ranges are semver `VersionReq`.
- Only `affectsSim` mods enter the `RulesetLock`. The lock hash is xxh3 over postcard bytes (`mysteries_std::hash::state_hash`).
- The engine version is passed in by the caller, never read from the environment.
- Manifests are JSON only for now. YAML is not accepted yet.
- Content (`content.rs`, `records.rs`, design): each content file is a JSON array of records with a `kind`. Read the kind first, then the struct, so JSON paths stay exact. Interned IDs are sorted by string; never index by file or mod order. `turnPipeline` records hold the end-of-turn phases: `turn_pipeline_phases` splits them into base and mod phases. Schemas in `data/schemas/<CURRENT_SCHEMA_VERSION>/` are generated: regenerate with `MYSTERIES_WRITE_SCHEMAS=1 cargo test -p mysteries-modhost --test mysteries_modhost schemas`. Older folders are frozen snapshots; never regenerate them.
- Schema versions and migrations (`migrate.rs`, T-121): the loader upgrades a mod's records from its `schemaVersion` to the current one before parsing. A change that renames or moves a field needs a bumped `CURRENT_SCHEMA_VERSION`, a snapshot of the old schema folder, and a `Step` in `STEPS`; a new version without its step is a bug. Manifests outside the supported range are refused.
- `startingCity` (T-030a, design) holds the capital spec. It has its own record kind and schema file; the current schema folder's `startingCity.json` is generated like the others.
- Content records may carry `nameKey` and `descKey` (catalogue keys, T-042b, design). They are optional in the loader; test content must set them, and the loader test checks that they resolve in `packages/i18n/en.json`.
- `difficulty` and `banner` kinds (T-056, design) have schema files like the others.
- `realm` and `wizardTrait` kinds (T-057, design): `exclusiveWith` names realms and is reference-checked. A wizardTrait's `requires` and a race's `availability` are expressions that the modhost does not compile (their context is built by `mysteries-rules-core::wizard`).
- `spell` and `spellRanks` kinds (T-080, design): a spell's `realm` is reference-checked; rank rows are plain data with starting-pick columns. Costs and values the spec tabs do not give are absent, not zero.
- `save` block (T-121a): `save.dataVersion` (default 1, at least 1) and `save.removable` (default false) are parsed into `Manifest`. The migration steps for mod save data are Rust functions registered by the host (`mysteries_persist::mod_data`), not read from the manifest.
- `scripts` block (T-120): `Manifest::scripts` holds hooks, `around`/`replace`, commands, AI hooks, declared fields and budgets of a tier-2 mod. A `script` tier needs the section, a `data` tier must not have one. The host that runs it is `mysteries-script`.
