# T-113: Battle screen complete
Status: ready
Epic: User interface
Depends on: T-045, T-091, T-092, T-094
Architecture: §11 Presentation, §10 Tactical combat
Requirements: CMB-05, CMB-06, CMB-15, CMB-04, CMB-02
Tests: AT-CMB-02 (UI), new Playwright tests

## Goal
All battle actions are available in the browser.

## Scope
- Ranged targeting with hit-chance preview from explain, Cast (spell list with costs, target picking), Wait, Done, Flee, Auto, Info; city walls and structures drawn; results dialog with raze/occupy follow-up.

## Acceptance criteria
- [ ] AT-CMB-02 UI: no pre-battle choice; Auto hands control to the AI and back.
- [ ] Playwright: cast a test spell, shoot, flee.
- [ ] CI green: `pnpm check` and `cargo deny check` pass
