# T-090: Attack sequence: first strike, special attacks, resistance rolls
Status: ready
Epic: Tactical and strategic combat
Depends on: T-089
Architecture: §10 Tactical combat ("Resistance")
Requirements: CMB-08, CMB-10, CMB-11, CMB-25
Tests: AT-CMB-08, AT-CMB-11, AT-CMB-12 (mechanic forms)

## Goal
Attacks resolve in a data-defined sequence of steps, with save-or-suffer effects decided by resistance rolls.

## Scope
- Attack step pipeline from data: pre-melee steps (gaze-like, breath-like, thrown-like), first strike vs simultaneous, poison/drain-like after-damage steps; abilities hook steps.
- Negation abilities (for example negate first strike).
- Stat `combat.resistanceVs` and rule `resist`: 1d10 fails when roll > resistance + modifier; immunity and bonus modifiers by realm.

## Acceptance criteria
- [ ] AT-CMB-08: with first strike the attacker's damage applies first; negated in the second case.
- [ ] AT-CMB-11 mechanic: a test creature's pre-melee gaze step resolves before melee damage.
- [ ] AT-CMB-12 mechanic: resistance 5 vs a −0 effect over 1,000 casts ⇒ about 50% fail; a +30 immunity never fails.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
