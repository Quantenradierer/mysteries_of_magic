# T-109: Magic, research and spellbook screens
Status: ready
Epic: User interface
Depends on: T-107, T-083, T-081, T-095
Architecture: §11 Presentation
Requirements: ECO-08, ECO-12, MAG-04, MAG-08, MAG-14, DIP-03, DIP-12
Tests: AT-ECO-08 (UI), AT-MAG-08, AT-DIP-03

## Goal
Players manage power, research and casting from three screens.

## Scope
- Magic screen: three linked share sliders with locks, mana/research/skill, alchemy, known wizards with treaty state and mood, overland enchantments with cancel, mirror view of a rival (books, retorts, reserves, fame, heroes as visible).
- Research screen: choices with costs.
- Spellbook: pages by category with cost and turns; cast and target selection on the map.

## Acceptance criteria
- [ ] AT-MAG-08: spellbook pages by category with cost and turns (Playwright).
- [ ] AT-DIP-03: treaty state per known wizard; current spell shown when an information effect is active.
- [ ] CI green: `pnpm check` and `cargo deny check` pass
