# skins/placeholder

Placeholder art for the modern skin (architecture "Team and workflow": placeholder art until the owner decides).

- `manifest.json` maps logical keys (`unit/<id>/figure`, `terrain/<id>/tile`, `ui/button/<name>`) to files.
- Keys are the renderer's contract; add a key here before the renderer uses it. Shapes: `unit/<id>/…`, `city/<id>/…` (T-043), `terrain/<id>/…`, `spell/<id>/icon`, `building/<id>/icon`, `wizard-trait/<id>/icon`, `race/<id>/emblem`, `wizard/<id>/portrait`, `wizard/<id>/portrait-static`, `ui/<group>/<name>` (incl. `ui/resource/<name>`, `ui/badge/level-<n>`), `sfx/<name>`, `building/<id>/sprite` (100x100 skyline sprite, ground at y=90), `city/backdrop/<plane>` (1000x100), `city/house/<1-4>` and `city/wall/<segment|tower>` (48x40), `city/citizen/<farmer|worker|rebel>` (24x36), `scene/<id>/art`, `event/<id>/picture`, `item/<type>/icon`. `unit/<id>/picture` is the unit in a panel; `wizard/stranger-<0-13>/portrait` are the faces of custom wizards.
- `*.webp` files are rendered from 3D models: `docs/art/pictures-3d.md`. Never edit or draw them by hand. `drawings/` holds the flat SVG sources of the icons (spells, wizardTraits, resources, badges); they are not shipped.

Key shapes also include `unit/<category>/figure`, `city/<tier>/figure` and `feature/<kind>/figure` (T-830). The renderer loads every key of `allFigureKeys()`, so a skin must supply them all. Spell icons (S1, S2): `spell/<id>/icon` for every core spell of the Arcane, Life, Death, Chaos, Nature and Sorcery realms, and `spell/<realm>/icon` as the realm fallback; their drawings come from `tools/gen-spell-icons.ts`.

Terrain art (T-868): `manifest.json` has `atlases` (`<plane>@<scale>` to `build/atlas-<plane>@<scale>.png`, with a `.json` frame table beside it). They are build output of `pnpm assets build placeholder` and not in git; the renderer falls back to flat colours without them. Frame keys inside the atlas are `terrain/<id>/tile/<v>`, `terrain/<id>/edge/<sides>-<corners>`, `terrain/<id>/coast/<sides>-<corners>`, `feature/river/<mask>` (a 4th segment is allowed).

Map objects: `ground/<plane>/<kind>/<back|front>` (kinds in `packages/renderer/src/ground.ts`) is the ground an object stands in, drawn by `tools/gen-map-places.ts`; optional for a skin. See `docs/art/terrain.md`, "round 5".
