# mom-modhost

Mod manifests (`manifest.rs`), load-order resolver (`resolve.rs`), ruleset lock (`lock.rs`), errors (`error.rs`), JSON Merge Patch and JSON Patch with key selectors (`patch.rs`, ADR-0390). Architecture §6.

- `no_std` + `alloc`. No I/O: a mod is an in-memory file map (`ModFiles`), read by the caller.
- Input order never matters. Mods are sorted by ID before any check, so load order, errors and the lock are the same for permuted inputs.
- Ties in the topological sort go to the lower mod ID.
- Versions are semver (`semver` crate, default features off). Ranges are semver `VersionReq`.
- Only `affectsSim` mods enter the `RulesetLock`. The lock hash is xxh3 over postcard bytes (`mom_std::hash::state_hash`).
- The engine version is passed in by the caller, never read from the environment.
- Manifests are JSON only for now. YAML is not accepted yet (see ADR-0040).
- Content (`content.rs`, `records.rs`, ADR-0360): each content file is a JSON array of records with a `kind`. Read the kind first, then the struct, so JSON paths stay exact. Interned IDs are sorted by string; never index by file or mod order. `turnPipeline` records hold the end-of-turn phases (ADR-0500): `turn_pipeline_phases` splits them into base and mod phases. Schemas in `data/schemas/1/` are generated: regenerate with `MOM_WRITE_SCHEMAS=1 cargo test -p mom-modhost --test schemas`.
