# ADR-0450: Patch delete entries and the reference check

Status: proposed (provisional, written by T-020b)

## Context

Architecture §6 says a mod can remove a record only when nothing still refers to it. It does not say what a delete entry looks like, when the reference check runs (at the entry, or after the whole patch set), whether a deleted ID can come back, or whether the referrers of a deleted record count. T-020b needed each of these to implement delete entries.

## Decision

1. **Shape.** A delete entry is `{ "target": "ns:kind/name", "delete": true }`. Only the boolean `true` is accepted; any other member or value makes the entry malformed.
2. **The check runs once, after every patch file of the set.** Each delete is checked against the patched content, so a reference removed by a later patch in the same mod, or by a later mod in load order, counts. A delete is not checked where it stands in the file.
3. **Referrers.** A referrer is a record whose reference fields (the same fields the T-019a reference checks read) name the deleted ID. A record that is itself deleted in the set does not count, so a record and the record it refers to can be deleted together. Records that fail to parse are skipped here; `build_content` reports them.
4. **Refusal.** The error is `ModError::Patch` at the delete entry, with the reason `ID: referenced by REF at FILE [i].field; ...`, referrers in load order, then file order, then record index.
5. **No cascade.** A delete removes only its target. Nothing else is removed.
6. **Removal.** Deleted records are removed from their content arrays after every check has passed. Their IDs cannot be patched afterwards (`no record has this ID`) or added again (`the ID is already defined`) in the same load.

## Consequences

- Delete entries are in `patch_files.rs`; the reference fields are read from `checks.rs::references`, so a new reference field is checked for deletes as soon as T-019a checks it.
- A delete of a record that is referenced only by a record that would fail to parse is accepted here and rejected by `build_content`.
- If the owner prefers the check at the delete entry (so a reference removed later is still refused), only `apply_deletes` changes.
- The conflict report (T-020c) does not record deletes yet; if it should, the write rule is decided there.
