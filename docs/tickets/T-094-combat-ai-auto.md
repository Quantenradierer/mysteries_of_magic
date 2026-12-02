# T-094: Combat AI and the Auto toggle
Status: ready
Epic: Tactical and strategic combat
Depends on: T-093
Architecture: §8 AI architecture (combat row), §10 Tactical combat
Requirements: CMB-29, CMB-02
Tests: AT-CMB-02, new combat AI scenarios

## Goal
A computer side fights tactical battles: moves, attacks, and one scored spell per turn; humans can hand a side to it.

## Scope
- Create `crates/mom-ai` (`CLAUDE.md`) with the `AiPlayer` trait from §8 if T-098 has not landed yet; implement `next_battle_action`: target choice, movement toward targets, ranged first.
- Spell scoring against the battle state with target pickers; weights from `aiProfile` data.
- `BattleAct::Auto { side }` toggles AI control for a human side; also used on human-vs-human combat-turn timeout (T-051).

## Acceptance criteria
- [ ] AT-CMB-02: with the option off and Auto pressed, the AI finishes the battle for the human.
- [ ] 100 seeded AI-vs-AI tactical battles finish without stalls; the stronger side wins most.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
