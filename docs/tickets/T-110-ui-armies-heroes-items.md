# T-110: Armies, hero, vault and item designer screens
Status: ready
Epic: User interface
Depends on: T-107, T-078
Architecture: §11 Presentation
Requirements: UI-02 (Armies), ITM-03, ITM-05, HER-04
Tests: new Playwright tests

## Goal
Players see all units and heroes, manage items, and design items.

## Scope
- Armies list with upkeep; hero detail with slots and abilities; vault with equip/swap and anvil; overflow decision dialog.
- Item designer: base type, bonuses, powers (filtered by the core), name, cost preview with explain.

## Acceptance criteria
- [ ] Playwright: equip an item from the vault onto a hero; design an item and see the cost match the core.
- [ ] CI green: `pnpm check` and `cargo deny check` pass
