# T-114: Announcements, animations and ending sequences
Status: ready
Epic: User interface
Depends on: T-107, T-086, T-104
Architecture: §11 Presentation ("Events drive presentation time")
Requirements: UI-09, UI-10, SYS-03, WIN-04, MAG-17
Tests: AT-UI-08, AT-UI-09, AT-WIN-03 (placeholder forms)

## Goal
Big moments get full-screen announcements and short skippable sequences, driven by events and placeholder art.

## Scope
- Presentation queue entries for global casts, ultimate-spell casting, summons, new spells (full-screen with the caster's banner), city effects (city-view overlay), each obeying user toggles.
- Placeholder sequences: intro, wizard conquered, wizard returns, magic win and loss, game win and loss; all skippable.

## Acceptance criteria
- [ ] AT-UI-08: a rival's global cast shows a full-screen announcement (Playwright).
- [ ] AT-UI-09 and AT-WIN-03 placeholder forms: each sequence plays and can be skipped.
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Original cinematics and art are not recreated (ADR-0004); final art follows the owner's art direction.
