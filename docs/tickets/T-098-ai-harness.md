# T-098: mom-ai: AiPlayer trait, budgets, what-if views, AI-only runner
Status: ready
Epic: Diplomacy and AI
Depends on: T-047, T-023a
Architecture: §8 AI architecture, §16 Roadmap
Requirements: AI-02 (harness), NFR-04 (budgets)
Tests: new unit tests

## Goal
The AI is a client of its seat view with a budget, able to evaluate hypothetical plans.

## Scope
- `crates/mom-ai` (create it, or extend it if T-094 already did): `AiPlayer` trait (`init`, `observe`, `next_command`, `decide`, `next_battle_action`), `Budget { deadline_ms, work_left }`.
- AI view kept from filtered patches; cheap fork for what-if evaluation with the rules engine; per-turn seed from the host.
- Host integration: AI seats run in the aiTurn window; work-unit budgets in tests; observer seat; `run_ai_game(setup, turns)` helper for AI-only games.
- Replace the passive controller with a trivial AI that ends its turn (keeps tests green).

## Acceptance criteria
- [ ] An AI-only game of 20 turns with trivial AIs runs to the same hash twice on work-unit budgets.
- [ ] The AI cannot read entities outside its view (test with a hidden entity ID).
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
