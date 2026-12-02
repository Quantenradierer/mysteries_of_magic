# T-095: Contact, relations and diplomacy points
Status: ready
Epic: Diplomacy and AI
Depends on: T-047, T-024
Architecture: §8 AI architecture ("What is rules, not AI"), §7 Turns and multiplayer (diplomacy phase)
Requirements: DIP-01, DIP-02, DIP-13
Tests: AT-DIP-01, AT-DIP-02

## Goal
Wizards meet when they see each other; each AI keeps a relation score that drifts and is shifted by temporary modifiers.

## Scope
- Contact matrix set when a wizard's vision includes another's unit or city; diplomacy commands refused before contact.
- DP per pair (range from data), base value by personality, drift per turn, temporary modifiers with recovery; `diplomacy` phase.
- Relation exposure in the seat view (mood) per visibility rules.

## Acceptance criteria
- [ ] AT-DIP-01: diplomacy unavailable before contact, available after units meet.
- [ ] AT-DIP-02: DP 30 with base 10 ⇒ 25 after 5 turns.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
