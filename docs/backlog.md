# Backlog

Tickets sized for one agent session each. Take the lowest-numbered `ready` ticket whose dependencies are `done`, set it to `in progress` with your branch name in the same PR, and set it to `done` when the PR merges. Read only the architecture sections and spec IDs a ticket names.

Content rule until [ADR-0004](adr/0004-base-content.md) is accepted: use the neutral test content in `data/test-content` (generic names such as `test:unit/spearmen`), never content transcribed from the spec's reference tabs.

| ID | Title | Depends on | Status |
| --- | --- | --- | --- |
| T-001 | Toolchain spike: native + WASM, Worker, MessagePack, golden hashes in 3 browsers | — | done |
| T-002 | Generated TS types (ts-rs) for boundary types + CI drift check | T-001 | ready |
| T-003 | Rhai hook in the spike: integer-only engine, op limit, same hash native/WASM | T-001 | ready |
| T-004 | `mom-std`: `Fx` fixed-point and `mul_div` with named rounding | T-001 | ready |
| T-005 | `mom-core`: entity tables, `Tx` with recorded patch ops, apply/inverse | T-004 | ready |
| T-006 | `mom-core`: seats vs wizards, `rule_profile`, command envelope with seq | T-005 | ready |
| T-007 | `mom-core`: RNG streams per subsystem stored in state | T-005 | ready |
| T-008 | `mom-map`: N planes × W × H layers, wrap, portals, fog bitmap per seat | T-005 | ready |
| T-009 | `mom-rules`: stats, modifier phases, expression language, explain traces | T-005 | ready |
| T-010 | `mom-modhost`: data-mod loader, JSON Schema validation, patches, ruleset lock | T-009 | ready |
| T-011 | `data/test-content`: neutral test data mod loaded through the public loader | T-010 | ready |
| T-012 | `mom-session`: host, command log, sequential scheduler, turn pipeline as data | T-006, T-007 | ready |
| T-013 | `mom-persist`: save = setup + log + snapshots, MessagePack + deflate | T-012 | ready |
| T-014 | `proptest` determinism properties (replay, save/load, patch inverse) | T-005, T-013 | ready |
| T-015 | `mom-combat`: battle table, grid, seeded hit/block rolls, results | T-009, T-012 | ready |
| T-016 | `mom-server`: axum WebSocket host, per-seat filtered patches | T-012 | ready |
| T-017 | Vertical slice UI: Pixi map, React panels, two clients online | T-008, T-015, T-016 | ready |

## Ticket notes

**T-002** Architecture §1 ("Generated types"). Derive `ts_rs::TS` on `Command`, `Event`, `Reject`, `Outcome`; write `.d.ts` into `packages/client-sdk/generated`; CI fails when committed files differ.

**T-003** Architecture §4 ("Deterministic scripts"), §6 (ADR-02). Rhai with `only_i64`, `no_float`, `Engine::new_raw`, `set_max_operations`. One hook that changes a value in the toy state; add it to the golden fixture; confirm in the Playwright test.

**T-004** Architecture §4 ("Classic integer behaviour"). No floats; every rounding call names `Floor`, `Trunc` or `HalfUp`. Table-driven unit tests.

**T-005** Architecture §2. Rule code gets `&GameState` + `&mut Tx`, never `&mut GameState`. IDs from one counter, never reused. Replace the toy state; keep the golden test (re-record hashes on purpose).

**T-006** Architecture §2 ("Seats are not wizards"), §3. No "is human" checks anywhere.

**T-008** Architecture §9. Struct-of-arrays layers; index = offset[plane] + y × width + x; map sizes up to 240 × 160 (NFR-01). Tests: AT-WLD-02, AT-WLD-04.

**T-009** Architecture §5. Total order: phase, priority, source rank, content ID, entity ID. `explain` re-runs the same list and records steps.

**T-010 / T-011** Architecture §6 ("Data mods in detail"). The base content takes the same path as any mod. Test content covers what the vertical slice needs: one race, two melee units, three buildings, three terrains.

**T-012** Architecture §3, §7. End-of-turn phases run as logged `SysPhase` commands from a pipeline held in data. Tests: AT-TRN-01.

**T-015** Architecture §10. Tests: AT-CMB-05, AT-CMB-07 (30% ± 1% over 10,000 rounds), AT-CMB-18.

**T-016 / T-017** Architecture §7 (ADR-03), §11, §16 ("Vertical slice gate"). Tests: AT-MP-02, AT-MP-03, AT-MP-10. The gate also needs the owner's play-test.
