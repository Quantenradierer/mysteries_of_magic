# T-101: AI magic, research and diplomacy initiative; AI-only game test
Status: ready
Epic: Diplomacy and AI
Depends on: T-100, T-086, T-096, T-079
Architecture: §8 AI architecture (magic and diplomacy rows)
Requirements: AI-02, DIP-04 (AI side), DIP-06
Tests: AT-AI-02

## Goal
AIs research, cast, hire heroes and propose treaties; a full AI-only game shows every behaviour.

## Scope
- Research and overland casting priority lists per category from `aiProfile` data; curses on hostile wizards.
- Hire decisions for offers; diplomacy proposals to humans as decisions.
- AT-AI-02 scenario: AI-only game with an observer for 100 turns.

## Acceptance criteria
- [ ] AT-AI-02: AIs found cities, research, hire heroes, clear sites and attack within 100 turns (counted from events).
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
