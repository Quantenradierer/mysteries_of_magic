# T-097: AI profiles, hostility and difficulty rules
Status: ready
Epic: Diplomacy and AI
Depends on: T-096, T-057
Architecture: §8 AI architecture ("What is rules, not AI")
Requirements: AI-01, AI-03, AI-05, AI-07, AI-09, AI-10, WLD-31
Tests: AT-AI-01, AT-AI-03, AT-AI-05, AT-AI-06 (mechanic forms)

## Goal
Personalities, objectives, hostility levels and difficulty advantages as rules data keyed on rule profile and difficulty.

## Scope
- `aiProfile` content: personality modifier, objective weights; assignment at setup.
- Hostility levels per AI per wizard, re-evaluated on a data interval with climb chances from DP and personality; holy-war-style check at war.
- Difficulty modifiers on AI-profile cities (growth, production, gold, mana, food, research, building upkeep), AI extra picks and starting spells, AI race restrictions, by `rule_profile`.

## Acceptance criteria
- [ ] AT-AI-01: each of 4 AIs has a personality and an objective visible to the mirror view.
- [ ] AT-AI-03 mechanic: hardest difficulty AI city with 10 production ⇒ 40; unit gold upkeep halved.
- [ ] AT-AI-05: DP −60, the −50 personality, 1,000 re-evaluations ⇒ climb rate per the formula; a peaceful AI climbs less; war ⇒ 40% holy-war chance.
- [ ] AT-AI-06: picks 13 and 15 on the two top difficulties.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
