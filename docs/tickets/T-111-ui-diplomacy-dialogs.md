# T-111: Diplomacy screen, offer and site dialogs, level-ups
Status: ready
Epic: User interface
Depends on: T-107, T-096, T-079, T-063
Architecture: §11 Presentation, §3 Commands and events (decisions)
Requirements: DIP-04, UI-11, UI-12, WLD-17
Tests: AT-WLD-11 (UI), new Playwright tests

## Goal
Every decision the core raises has a dialog, and diplomacy has its own screen.

## Scope
- Diplomacy screen: portrait placeholder, dialogue text keys, action menu sending `DiploPropose`.
- Generic decision dialog driven by decision kind and options, plus specialised dialogs: hire/mercenary/merchant offers, site confirmation naming guardians (or "unknown"), treasure list, hero level-up, raze-or-occupy, research pick.
- Deadline countdown when a decision has one.

## Acceptance criteria
- [ ] Playwright: a site confirmation shows guardian names; a hero offer can be accepted and rejected.
- [ ] Every decision kind registered in the core has a dialog (test over the registry).
- [ ] CI green: `pnpm check` and `cargo deny check` pass
