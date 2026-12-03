# mom-persist

Save files (architecture §12, ADR-0430). `std`: rmp-serde needs it. Linked into WASM only through `mom-wasm`'s `persist` feature (T-025b): not in the shipped core, which is over budget with it (ADR-0480, T-025c).

- A save is `u32` header length, MessagePack `SaveHeader`, then DEFLATE (`miniz_oxide`, level 6) of MessagePack `SaveBody`. Changing the layout, the level or a field name changes the bytes: bump `FORMAT` and add a migration (T-055).
- `save` takes the setup the game started from; `load` rebuilds that initial state and replays the whole log through `SessionHost::replay`. Every log entry's hash is the checkpoint.
- `read_header` reads only the header, so save-slot lists never touch the body.
- `saved_at` and the lock come from the host (`SaveMeta`). No clock here.
- Compact saves (`save_compact`): one snapshot at a snapshot point (ADR-0460), its checkpoints and the log tail. The snapshot is MessagePack, not postcard. Bump `FORMAT` with any body change.
- Mod data and thumbnails are not written yet (T-121, T-054).
