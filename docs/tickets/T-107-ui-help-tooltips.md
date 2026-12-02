# T-107: Context help and explain tooltips everywhere
Status: ready
Epic: User interface
Depends on: T-106
Architecture: §11 Presentation ("Tooltips that show the maths (LP-05)")
Requirements: UI-03, UI-05 (right-click help), UNT-02, NFR-06, LP-05
Tests: AT-UI-03, AT-UNT-02

## Goal
Right-click (or long press) on anything opens help; every number can show its maths.

## Scope
- Help window component: entity help from content `descKey`, rule-term glossary from data, button help.
- Unit info window: stats with explain, enchantments, XP and level, abilities with help.
- Explain table renderer (step, source, effect, running value) used by every number.

## Acceptance criteria
- [ ] AT-UI-03: right-click on a unit, city, tile, button and spell each opens help (Playwright).
- [ ] AT-UNT-02 mechanic: an enchanted veteran test unit's window shows stats, enchantments, XP and abilities with help.
- [ ] CI green: `pnpm check` and `cargo deny check` pass
