# ADR-0040: Mod manifest and resolver choices

Status: proposed (provisional, written by T-018)

## Context

Architecture §6 sketches the manifest, the load order and the ruleset lock, but leaves several details open. T-018 needed a decision on each to build the resolver and the lock. The ticket also says "parse JSON (YAML accepted)" and lists `tier` values only by example.

## Decision

1. **`affectsSim` defaults to `true`** when the manifest omits it. A mod that forgets the field stays in the ruleset lock, so a simulation change cannot slip past the lock.
2. **JSON only.** Manifests are parsed as JSON. YAML is not accepted yet. The pipeline in T-018a stays JSON-only; YAML can come later as a parser in front of the same types.
3. **Tiers are `data` and `script`.** `official` (Rust module) and `client-only` are not manifest tiers in this ticket. Architecture §6 lists them as tiers, but they are not loaded from a manifest.
4. **Unknown manifest members are ignored.** Schema checks belong to T-019, which can reject them once the schema is known.
5. **`base` is not parsed.** The manifest example has `"base": "classic-content@^1.31"`. Its meaning (a dependency, or a separate field) is for T-019 and the owner to decide, so it is ignored for now.
6. **The engine version is an input.** `resolve_order` takes the engine version from the caller. The crate never reads the build version.
7. **Ordering is canonical.** Mods are sorted by ID before any check, so load order, errors and the lock do not depend on input order. Soft references (`loadAfter`, `loadBefore`) to absent mods are ignored; `dependsOn` to an absent mod is an error.
8. **Content hash covers every file in the mod's map.** That includes `mod.json` and the file paths, not only the files matched by globs. This is the most conservative choice: any byte change in the mod changes its hash.
9. **The lock hash is xxh3 over the postcard bytes of the lock struct.** Field order and types of `RulesetLock` are therefore part of the hash. Changing them moves every lock hash and needs a migration, like any stored format.

Provisional: each point above is the most reversible option. The owner may prefer another, for example that `affectsSim` must be written out explicitly, or that `base` is a normal dependency.

## Consequences

- `tests/resolve.rs` and `tests/lock.rs` pin the behaviour above: permuted inputs, error reports naming both mods, and the lock hash.
- Golden replay hashes are unchanged; nothing in `mom-core` or `mom-std` changed.
- T-018a adds discovery and the pipeline; T-019 decides `base` and the schema checks.
