# ADR-0470: Conflict report keys, deletes and return value

Status: proposed (provisional, written by T-020c)

## Context

ADR-0410 point 7 fixes which writes the conflict report records, but not how a key is spelled in a
pointer, whether a delete counts, or where the report is returned. T-020c needed each of these to
build `apply_patches` and its report.

## Decision

1. **Keys are escaped in leaf pointers.** A merge or an added record writes leaves named as JSON
   Pointers (RFC 6901): `~` becomes `~0` and `/` becomes `~1`, so a key `x/y` writes `/flags/x~1y`,
   the same string a JSON Patch `path` with that key would use.
2. **Deletes are not reported.** A `delete` entry (ADR-0450) writes no path and is not a conflict.
   A conflict on a record that a later delete removes is still reported: the report records what
   the mods wrote, and the content no longer holds the record.
3. **A mod is listed once per pair.** Writes of one mod are contiguous in load order, so a mod that
   writes a path several times, or writes it through two entries, is one writer and not a conflict.
4. **The report is returned, not stored.** `apply_patches` returns `Result<Vec<Conflict>, ModError>`,
   sorted by record ID, then path. The report is not a field of `LoadedMod`; the caller decides
   whether to show or log it. Warnings never stop the load.
5. **Merge writes its own `id` leaf.** A merge that sets `id` to the target's own ID writes `/id`
   like any other leaf, so two mods that both repeat the ID are reported. The ID rule (ADR-0410
   point 5) still refuses any other value.

## Consequences

- `conflicts.rs` holds the `Conflict` type and the write record; `patch_files.rs` calls it after
  each entry applies.
- Keys containing `~` or `/` are reported under their escaped spelling; a mod browser that shows
  paths must unescape them to show the key.
- If the owner prefers the report to ignore deleted records, or to keep it on `LoadedMod`, point 2
  or 4 changes; both are local to `conflicts.rs` and the return of `apply_patches`.
