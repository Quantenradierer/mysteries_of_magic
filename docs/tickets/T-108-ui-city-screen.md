# T-108: City screen and production list
Status: ready
Epic: User interface
Depends on: T-107, T-070, T-065, T-067
Architecture: §11 Presentation
Requirements: UI-05 (city screen), CTY-06, CTY-11, CTY-12, CTY-13, CTY-15
Tests: AT-UI-04

## Goal
One screen to manage a city: citizens, resources, buildings, garrison, enchantments, catchment, production.

## Scope
- Population row with farmer/worker drag (minimum enforced by the core), rebels; resource summary with explain; building grid with sell; garrison window (up to the stack limit); enchantments with cancel; catchment map; production list with cost and turns; buy with price.
- Enemy and neutral city view (as scouted); outpost view.

## Acceptance criteria
- [ ] AT-UI-04: building view, garrison up to 9, upkeep summary (Playwright).
- [ ] Changing farmers below the minimum shows the core's reason.
- [ ] CI green: `pnpm check` and `cargo deny check` pass
