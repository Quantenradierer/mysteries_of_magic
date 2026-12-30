# client-sdk

The only TypeScript that touches the core (architecture §11).

- `generated/` is written by `pnpm types` (ts-rs from `mysteries-core` and `mysteries-wasm`, behind their `ts` features). Never edit it by hand; CI fails if it drifts from the Rust types. Only `pnpm types` (`scripts/types.sh`) writes it: a plain `cargo test` with `ts` features exports to `target/ts-rs-stray`.
- Add a boundary type by deriving `ts_rs::TS` behind the crate's `ts` feature, then re-export it from `index.ts`.
- u64 values are `bigint` (ts-rs default for u64); they cross as MessagePack integers and are decoded with `useBigInt64`.
- `commands.ts`: one typed builder per `Command` variant (`builders`), typed from `generated/Command`. Add a variant there when the Rust enum gains one; `pnpm --filter client-sdk test` runs its check.
- No rule logic here.
- `CoreClient` makes one round trip per call: a command, a seat view or the hash. Review checklist: no per-entity getters or per-tile calls cross the boundary; a view is one `seatView(seat)` call.
- The core Worker bootstrap is `serveCore(load)` (`core-worker.ts`); the wire protocol is `protocol.ts`. Both sides use the same message shapes, and byte buffers are transferred, not copied.
- The map view's reads (`mapPieces`, `pathPreview`) cross once each: pieces are units, cities and the seat's visible tiles, and a preview is one path with its cost. Units are not decoded in TypeScript; their rows stay bytes, so the pieces come from the core as their own type.
- `OnlineCoreClient` and `serveView` (T-046c, design): the online variant of the map's answers. The seat's view core runs in its own Worker and is fed the server's frames as raw bytes (`OnlineSocket` passes them to `onMessage`). It has `mapPieces`, `pathPreview` and `battleView` (T-046b, design): the battle the seat leads a side of.
- `OnlineMap` (T-046e, design): an online seat's map state for the page. Terrain from the frames (snapshot terrain, batch `Tile` ops) in a `SeatStore`; pieces and previews from the view core. `pick` is the click flow (select, preview, move as a `UnitMove`, clear); it runs no rule.
- `SeatSummary` (T-106a, T-106b) also lists each unit's context `actions` (the core's own validation of Build, Purify and Meld), the wizard's `mana` and the world's `planes`; `Piece` carries its `plane`. The settings record has a `keymap` of the player's key overrides.
- `bundles.ts` (T-122): `fetchLock`, `fetchBundle` and `uploadBundle` for `mysteries-server`'s mod bundles; content hashes are decimal strings. `OnlineSocket.open` takes the lock hash to join with; the server refuses a mismatch with 409.
