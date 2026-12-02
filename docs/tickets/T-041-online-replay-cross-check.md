# T-041: AT-MP-10: online game log replayed natively and in the browser
Status: ready
Epic: Vertical slice
Depends on: T-040, T-028
Architecture: §13 Testing ("Golden replays and regressions", "Native vs WASM cross-check")
Requirements: NFR-03
Tests: AT-MP-10

## Goal
A finished online game's command log replays to the same hash after every command, natively and in the browser.

## Scope
- Server writes the full save (T-025) of a finished test game into `fixtures/`.
- Native test and Playwright test replay it and compare every hash checkpoint.
- Add the fixture to the golden corpus policy in `crates/mom-scenarios/CLAUDE.md`.

## Acceptance criteria
- [ ] AT-MP-10 passes natively and in Chromium, Firefox and WebKit.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
