# mom-persist

Save files (architecture §12, ADR-0430). `std`: rmp-serde needs it. Not linked into the browser core yet (T-025b).

- A save is `u32` header length, MessagePack `SaveHeader`, then DEFLATE (`miniz_oxide`, level 6) of MessagePack `SaveBody`. Changing the layout, the level or a field name changes the bytes: bump `FORMAT` and add a migration (T-055).
- `save` takes the setup the game started from; `load` rebuilds that initial state and replays the whole log through `SessionHost::replay`. Every log entry's hash is the checkpoint.
- `read_header` reads only the header, so save-slot lists never touch the body.
- `saved_at` and the lock come from the host (`SaveMeta`). No clock here.
- Snapshots, compact saves, mod data and thumbnails are not written yet (T-025a).
