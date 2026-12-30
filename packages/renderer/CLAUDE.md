# renderer

The map on a PixiJS v8 canvas (architecture §11, §14). Its only inputs are a `MapModel` the page passes in: the seat's terrain and fog and its map pieces. It never calls the core, and it has no rule logic.

- Terrain and fog are drawn into one texture per 16 × 16 chunk. `update` redraws only the chunks whose tile states changed (`dirtyChunks`); `stats()` reports the count for the browser test.
- Large maps (T-117a, design): only the chunks in view plus one around are drawn (`chunk-cache.ts`, `ChunkCache`); a changed chunk outside the view waits until it is in view; at most `TEXTURE_BUDGET` (96) chunk textures are kept, least recently used first. `setZoom` and `setView` (0.25 to 2), pooled sprites, no sprite for a piece outside the view; `renderStats()` is what `e2e/render-bench.spec.ts` reads.
- Keep geometry and chunk logic in pure modules (`geometry.ts`, `tile-state.ts`) with Vitest tests, so they run without a canvas. Only `map-renderer.ts` and `battle-renderer.ts` import PixiJS.
- Units and cities are sprites from skin keys (`UNIT_KEY`, `CITY_KEY`). Add a key to `packages/skins/placeholder` before the renderer uses it.
- Terrain colours and fog alphas are placeholders.
- The battlefield (T-045) is `battle-renderer.ts`, its own Pixi canvas, drawn on demand in `update` (no ticker; T-046g, design), with pure geometry in `battle-geometry.ts` (cells from pointers, neighbours, the stack on a cell). It draws the view it is given and reports the cell a pointer is released on; it computes no combat rule.
- The renderer has no user-facing text. Anything it shows to a player comes from `packages/i18n`.
- `pointOf(x, y)` (a tile's client point) and `centreOn(x, y)` let a browser test click a tile with real pointer events (T-046e).

## Sprites, features, zoom and pan (T-830)

- `src/sprites.ts` and `src/view-control.ts` are pure (Vitest-tested). `MapPiece`/`MapFeature` carry optional category, tier, banner colour and crest; unknown values fall back to the spearman and town figures. The renderer has no player-facing text: the stack badge is `×N` and the zoom buttons are symbols.
- Wheel, pinch, the corner `+`/`-`/reset buttons and drag-pan all go through `setView`; a drag never picks the tile it ends on. They call `onView`, so the page keeps its scroll origin and minimap window in step. Pointer maths goes through `contentBox` (the canvas may be letterboxed).

## Terrain art (T-868)

- `src/terrain-art.ts` is pure: terrain value to id, the variant hash of (plane, x, y), edge shapes (`src/edge-shape.ts`: sides and lone corners, import-free, shared with the asset pipeline) and `tileFrames` (base tile, then the edge of each higher terrain by precedence, spec docs/art/terrain.md section 4). East-west neighbours wrap; north and south clamp. Keep it in step with `packages/asset-pipeline/src/checker.ts`.
- `src/wash.ts` is pure and import-free (the asset pipeline imports it for the wash preview sheet): world-space tint over terrain, settings from the skin manifest `wash` key. Keep it free of imports.
- `MapRenderer` loads the `atlases` of the skin manifest (`<plane>@1x` PNG plus `.json` frame table) when the page serves them; a plane or terrain without art keeps the flat colour from `palette.ts`. Atlas textures load at resolution 1 (Pixi would read `@2x` in the name as 2) and a scale over the GPU texture limit is skipped. Fog stays an overlay drawn over the art. `MapModel.planeName` picks the atlas.

## The 3D map

- `src/map3d/map3d-renderer.ts` is the default overland map; `MapRenderer` is the 2D fallback (`?map=2d`, or no WebGL 2). Both have the same methods: a change to what the page calls goes into both.
- Pure, tested without a canvas: `relief.ts` (tile states to heights, colours, fog, trees), `ways3d.ts` (road and river lines), `looks.ts` (unit ID to body and colours). A new Core unit needs a look; `map3d.test.ts` fails without one.
- `models.ts` builds the unit stand-ins and `places/` the finished cities, sites, minerals and trees with `Kit` (`kit.ts`): one tile wide, standing at y = 0, facing +z. Shared geometry is cached by key in the renderer; chunks free only what they own.
- `relief.ts` levels the ground under what stands on it (`pads`) and darkens corrupted tiles (`blight`). Trees and thorns are instanced per chunk; keep a tree under about 130 triangles.
- The owner's badge is on the ground before the left foot of a piece (`BADGE`), turned with the camera, so it never covers a tall model.
- `materials.ts` patches three.js shader chunks for fog of war and water. Look at the map after a three.js upgrade.
- Frames are drawn on change. Only the sea animates when idle, and not on software WebGL or with reduced motion.

## The 3D battlefield

- `src/battle3d/battle3d-renderer.ts` is the default battlefield; `BattleRenderer` is the 2D fallback. A change to what the page calls goes into both. Tweens come from `planChanges` and `AnimationScheduler` for both.
- Pure and tested: `field3d.ts` (ground, formations, wall shapes, shots). `scenery.ts` has a model for every `battle/prop/*` of the skin; its test fails without one. `walls.ts`, `town.ts` and `shots.ts` hold the rest; `battle-models.ts` only exports them.
- `badge3d.ts` places the badges: on the front of the ring, or where they cover the fewest figures. They are placed again when stacks or the camera have moved, not while a stack walks.
- One cell is one unit. A stack is one instanced model; the hydra's figures are heads, so it is drawn once.
- `pointOf(cell)` gives a browser test the client point to click.

## Finished 3D models (docs/art/models-3d.md)

- `src/map3d/figures/` holds them, `figures/index.ts` lists them, with one list per batch in `figures/batches/`. Everything else is a stand-in from `models.ts`. A finished model is a `Kit` with a `Gait`; it gets reflections, baked shade (`bake.ts`) and moving parts.
- Troops: `soldier(kit, race, set, banner)` puts an `EquipmentSet` (`sets*.ts`) on a `Race` (`human.ts` is the pattern). A set reads places from `Fit` only and draws with the common colours of `soldier.ts` (a race's `gear` changes them), so it fits every race; `test-bodies.ts` has made-up bodies to check that. What one race wears differently goes into its `own`; shared body pieces are in `body.ts`. `horse.ts` takes a `HorseLook` (`mounts.ts`). `settlers.ts` is the wagon with one walker. A race in `RACE_BODIES` gets all its troops without an entry in `MADE`.
- Parts: `kit.part(name, pivot, build)`, nested parts hang on each other; `kit.soft(weight, build)` makes a soft joint. Names are in `rig.ts`. `L` is the figure's own left, +x.
- `motion.ts` is pure: from a `Motion` (0 to 1) to a `Pose`. Every motion must start and end at rest; the tests check it. The battle writes poses into one `PoseTable` texture, a row per figure, and the vertex shader reads it, so a stack stays one instanced model (`figureMaterials` in `materials.ts`; `instanceColor` holds the row and the tint, not a colour).
- The battlefield moves parts only through `act()` on the scheduler. A breath or a throw before a blow is `Gait.before`, played only when `strikeShotOf` gives the unit one; `mouths.ts` finds where the breath starts. There is no endless idle: a stack plays one `idle` when it is selected. The overland map shows the standing pose.
- Look at every model at `http://localhost:<port>/models.html` on the dev server (`dev/models-page.ts`): turn it, play its motions, compare triangles with the limit. `window.mystModels` drives it from a script. The page is not in the build. `packages/client-web/scripts/model-sheets.mjs` makes contact sheets of them. `catalogue.ts` lists what it shows; add new building blocks there.

## The start screen (docs/ui-visual-guide.md §2)

- `src/start3d/` is the scene behind the main menu: `start-scene.ts` puts it together, moves the camera, draws and disposes; `world.ts` (crags, ranges, towers), `castle.ts`, `stonework.ts` (walls and roofs stone by stone) and `letters.ts` (the title's outlines) are pure and tested; `air.ts` holds the shaders for sky, cloud, haze and magic; `airy()` adds the haze to a material of the game.
- `title-models.ts` lists every model by name in two sets; `wantsHigh` chooses, as on the map. `model-loader.ts` has them built by `title.worker.ts`; add a new model to its `ORDER`.
- `supple.ts` gives the dragons more joints than the game's (chains along neck, tail and wing tips), `flight.ts` moves them. The sails of the village's mill are the part `wheel`.
- `letters.ts` and `probe.ts` are in the page's first load: keep three.js out of them. The scene imports single models, never `figures/index.ts`, so it does not fetch all of them.
- `destroy()` must free everything: the menu opens and closes many times, and a browser has few WebGL contexts.
- `hold(seconds)` shows one moment, for scripts that take pictures (`window.mystStart.scene()` on the page).

## The picture studio (docs/art/pictures-3d.md)

- `studio/` builds the 3D models of the panel pictures and renders them to WebP files in the skin. It is dev-only: nothing in `src/` imports it. After a change to a unit's model, render its picture again (`packages/client-web/scripts/render-pictures.mjs units/<id>`).
