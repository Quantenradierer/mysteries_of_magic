# T-072: Conquest: occupy or raze, empty cities, fame
Status: ready
Epic: Economy and cities
Depends on: T-038, T-009
Architecture: §10 Tactical combat ("Resolution paths": `combat.captureEmptyCity`), §3 Commands and events (decisions)
Requirements: CTY-18, CMB-31, ECO-14, CMB-01 (city battles start)
Tests: AT-CTY-15, AT-UNT-08 (city part)

## Goal
Taking a city asks occupy or raze, and fame changes follow data rules.

## Scope
- Moving into an enemy city with units starts a city battle; with no units, `combat.captureEmptyCity` applies conquest directly (after the same treaty check an attack makes).
- Raze-or-occupy decision (asked while the wizard's raze option is on; otherwise occupy); occupy gives a gold share; raze removes the city and costs fame.
- Fame as a wizard field changed by rules: conquest of large towns, razing; `fortress city lost` hook for banishment (T-087).

## Acceptance criteria
- [ ] AT-CTY-15: occupy gives the gold share; raze (separate seed) removes the city and costs fame.
- [ ] AT-UNT-08 city part: moving into an enemy city starts combat.
- [ ] CMB-31 scenario: moving onto an empty enemy city captures it without a battle record and with no XP.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
