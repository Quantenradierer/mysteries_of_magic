# T-127: Version 1 gate report
Status: blocked (owner decision ADR-0004; needs the base content pack)
Epic: Base content pack
Depends on: T-126, T-115, T-118, T-052, T-055
Architecture: §16 Roadmap
Requirements: NFR-01, NFR-04
Tests: all non-excluded AT-xxx

## Goal
Show that version 1 is complete: every non-excluded acceptance test passes on the base content, natively and in the browser.

## Scope
- `docs/gates/version-1.md`: AT results, benchmark results, open issues, play-test checklist for the owner (single-player, hotseat, online sequential and simultaneous, 14 wizards).

## Acceptance criteria
- [ ] Coverage report shows no `pending` ATs.
- [ ] Owner play-test recorded in the report.
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
The architecture's "Classic parity gate" is not used; see README epic notes.
