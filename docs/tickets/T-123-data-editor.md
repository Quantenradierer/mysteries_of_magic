# T-123: In-browser data editor
Status: ready
Epic: Mod tooling
Depends on: T-122
Architecture: §6 Mod system ("Editor"), §15 Project structure (`packages/editor`, `mom-editor`)
Requirements: LP-02
Tests: new Playwright test

## Goal
Modders edit content in forms generated from the JSON Schema, preview final stats with explain, and export a zip.

## Scope
- `crates/mom-editor` exports validation and preview to WASM; `packages/editor` builds forms from schemas, shows validator errors inline, previews a unit's stats with the explain trace, exports the zip.

## Acceptance criteria
- [ ] Playwright: change a test unit's melee, see the preview update and the exported mod validate.
- [ ] CI green: `pnpm check` and `cargo deny check` pass
