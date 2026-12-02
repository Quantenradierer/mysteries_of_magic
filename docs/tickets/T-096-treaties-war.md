# T-096: Treaties, exchanges, threats and war
Status: ready
Epic: Diplomacy and AI
Depends on: T-095, T-081
Architecture: §3 Commands and events (decisions), §8 AI architecture
Requirements: DIP-04, DIP-05, DIP-14, DIP-15, DIP-16, DIP-17
Tests: AT-DIP-04, AT-DIP-05, AT-DIP-06, AT-DIP-07, AT-DIP-08, AT-DIP-09

## Goal
Proposals, treaties and their breaking follow data thresholds; AI acceptance is a rule, not AI choice.

## Scope
- `DiploPropose { to, offer }`: pact, alliance, peace, spell/gold exchange, threat, war, ask ally to join; to a human ⇒ decision with deadline (default refuse).
- Acceptance thresholds and effects from data; peace only for the losing side; duration roll.
- Treaty breaking: attack or units too close to a partner's city over turns; penalties on both and on others.
- War checks after threats and from low DP; no AI-initiated war on humans before a configured turn; automatic war for city capture or fortress attack.

## Acceptance criteria
- [ ] AT-DIP-04: pact refused at DP 10, accepted at 11 (+20).
- [ ] AT-DIP-05: peace accepted only while the AI is losing; lasts the data range.
- [ ] AT-DIP-06 and -07: attacking a partner breaks the pact with penalties; a unit next to its city costs DP on turn 1 and breaks the pact after turn 3.
- [ ] AT-DIP-08: no AI-initiated war before turn 100, possible from 100.
- [ ] AT-DIP-09: a threat gives −50 temporary, −30 core.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
