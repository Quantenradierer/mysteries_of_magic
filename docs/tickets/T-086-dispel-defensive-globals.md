# T-086: Dispelling and defensive enchantments
Status: ready
Epic: Magic
Depends on: T-084
Architecture: §5 Rules engine (hooks `spell.beforeCast`)
Requirements: MAG-15, MAG-16, MAG-17
Tests: AT-MAG-15

## Goal
Dispel effects remove enchantments by a chance formula; defensive effects block or counter casting.

## Scope
- Dispel chance = strength / (strength + cost × factors), with retort modifiers as stats; area and single-target variants; targets' owner bonuses.
- Defensive effects as `spell.beforeCast` triggers: city ward by realm, combat counter-dispel, global suppression; information effects (see others' current spell).
- `global.cast` event for announcements, refusal or replacement when the same global exists.

## Acceptance criteria
- [ ] AT-MAG-15: strength 100 vs cost 100 over 1,000 seeded casts ⇒ about 50% removed; with the defending retort about 33%.
- [ ] Scenario: a warded city refuses a matching-realm curse.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
