# client-sdk

The only TypeScript that touches the core (architecture §11).

- `generated/` is written by `pnpm types` (ts-rs from `mom-core` and `mom-wasm`, behind their `ts` features). Never edit it by hand; CI fails if it drifts from the Rust types.
- Add a boundary type by deriving `ts_rs::TS` behind the crate's `ts` feature, then re-export it from `index.ts`.
- u64 values are `bigint` (ts-rs default for u64); they cross as MessagePack integers and are decoded with `useBigInt64`.
- `commands.ts`: one typed builder per `Command` variant (`builders`), typed from `generated/Command`. Add a variant there when the Rust enum gains one; `pnpm --filter client-sdk test` runs its check.
- No rule logic here.
- `CoreClient` makes one round trip per call: a command, a seat view or the hash. Review checklist: no per-entity getters or per-tile calls cross the boundary; a view is one `seatView(seat)` call.
- The core Worker bootstrap is `serveCore(load)` (`core-worker.ts`); the wire protocol is `protocol.ts`. Both sides use the same message shapes, and byte buffers are transferred, not copied.
