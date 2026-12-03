# ADR-0460: Snapshot points, compact save checkpoints and snapshot encoding

Status: proposed (provisional, agent-written; owner to accept)

## Context
T-025a adds snapshots and compact saves. Architecture §12 says snapshots are "canonical postcard state bytes" and that periodic snapshots exist, but it does not say at which seq a snapshot may be taken, what a trimmed log leaves behind, or how a snapshot is checked.

Two facts from the code shape the answer:
- The sequential scheduler keeps the turn's ready seats outside `GameState`. A snapshot taken after a seat has ended its turn would lose that, so a snapshot cannot be resumed from the state alone.
- `SeatController` is an internally tagged serde enum (`tag = "k"`). Postcard writes it but cannot read it back, so a populated `GameState` does not decode from postcard. Changing the encoding would move every state hash, so the state hash stays on postcard and the snapshot bytes use MessagePack.

## Decision
- **Snapshot point.** A seq may carry a snapshot only when no seat has ended its turn there (`SessionHost::is_snapshot_point`). Then the scheduler is the turn's seat order and nothing else, so `replay_from_seq` resumes from the state with `next_seq = seq + 1`. Until turns advance (T-023), this allows the state after setup and after any command before the first `TurnReady`. The "every N turns" policy belongs to the autosave ticket (T-054), which picks the seq and calls `save_compact`.
- **Snapshot bytes.** `snapshots: Vec<(seq, bytes)>` holds MessagePack (`rmp-serde`, named fields) of `GameState`. The hash is still `GameState::hash()`, over the canonical postcard bytes, so the snapshot's identity does not depend on its container encoding.
- **Compact save.** `save_compact(host, setup, meta, seq)` replays the prefix from the setup up to `seq`, which checks every trimmed hash, takes the snapshot, and keeps `hashes` = `(seq, hash)` for every trimmed entry and `log` = the entries after `seq`.
- **Load.** The latest snapshot is decoded, its hash must equal the checkpoint for its seq (else `SnapshotMismatch`), and the log tail is replayed from `seq + 1`. A compact host's `log()` holds only the tail.
- **Format.** Adding `snapshots` and `hashes` changes the body, so `FORMAT` is 2.

## Consequences
- A compact load checks the snapshot and the tail. It cannot re-check the trimmed hashes, because their inputs are gone. They were checked when the save was written, and they stay in the body as checkpoints for an external checker that holds the full log.
- A host loaded from a compact save cannot yet be saved again: the prefix needed to take a new snapshot is missing. Carrying the snapshot forward is follow-up work (see T-025a report).
- If the owner wants snapshot points at every N turns, that needs turn advancing (T-023) and is a policy in T-054; no format change.
- If the owner makes `SeatController` postcard-decodable (an externally tagged or custom encoding), that is a state-hash change and needs its own ADR and golden re-record. This ADR does not decide it.
