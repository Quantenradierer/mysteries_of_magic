# T-042: client-sdk store, i18n keys and skin asset-key layer
Status: ready
Epic: Vertical slice
Depends on: T-028
Architecture: §11 Presentation ("Data flow", "Skins"), §16 Roadmap ("Build first" item 9)
Requirements: LP-03
Tests: Vitest

## Goal
A client store that mirrors the seat view from patches, plus the i18n and asset-key layers every screen uses from day one.

## Scope
- Store in `packages/client-sdk`: applies `HostMsg` patches to the seat view; selector subscriptions; event queue for presentation.
- i18n: every UI string and content name is a key; English locale file; content `nameKey`/`descKey`.
- Skin manifest mapping logical keys (`unit/<id>/figure`, `terrain/<id>/tile`, `ui/button/next-turn`) to placeholder assets in `packages/skins/placeholder`.
- Vitest set up for the TS packages; MessagePack round-trip tests for boundary types.

## Out of scope
- Rendering (T-043).

## Acceptance criteria
- [ ] Vitest: applying the patch stream of a recorded game reproduces the final seat view.
- [ ] No hard-coded user-facing string in `packages/` (lint rule or test).
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Placeholder art only (architecture "Team and workflow"); no original assets.
