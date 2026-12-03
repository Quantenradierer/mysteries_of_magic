# ADR-0430: Save container, checkpoints and load by replay

Status: proposed (provisional, agent-written; owner to accept)

## Context
Architecture §12 names the save contents (`SaveHeader`, `SaveBody` with snapshots, log, hash checkpoints and mod data) but not the byte layout, how the header is split from the body, or whether checkpoints are separate from the log. T-025 needs a first format that saves, loads and detects corruption, without snapshots or compact saves.

## Decision
- Layout: `u32` LE header length, MessagePack header (`SaveHeader`, with `magic`, `format`, `engine`, `lock`, `turn`, `seats`, `title`, `saved_at`), then DEFLATE of MessagePack `SaveBody`. The header is decoded alone to list saves.
- Body for now: `GameSetup` (seed, size, debug flag), `initial_hash` (the hash of the state the setup builds) and the full log. Controllers live in the header's `seats`.
- Checkpoints: the hash in each log entry is the checkpoint. No separate `hashes` list yet. A wrong hash fails the replay with `Diverged`.
- Load: build the initial state from the setup (refuse if its hash is not `initial_hash`), then `SessionHost::replay`. Snapshots are a later optimisation (T-025a).
- `mom-persist` is `std` because rmp-serde requires it. It holds no clock and no I/O.
- Mod data and thumbnails are left out of the body until T-121/T-054 need them. Adding them later is a format change that needs `FORMAT` bump.

## Consequences
- Saves are replays: a full save is a bug report, as §12 says. Loading costs one full replay, which is fine for the vertical slice.
- The format is small and easy to migrate. Nothing has shipped, so a change now is cheap.
- If the owner wants separate checkpoints every N turns, they can be added in the same body without breaking the log.
