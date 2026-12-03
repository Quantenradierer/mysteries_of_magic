# ADR-0380: Reference checks, freeze shape and equality of Rules

Status: proposed (provisional, written by T-019a)

## Context

T-019a checks the typed records from T-019 against each other and freezes them into `Rules` (architecture §6, "Loading is one pipeline"). Four things were open: where a compiled expression is stored, what the `Rules` value holds before any stat is content-driven, how "equal Rules" is defined when stats hold function pointers, and which fields a building condition can read.

## Decision

1. **The freeze returns a pair.** `mom_modhost::freeze(Content)` checks the content and returns `Frozen { content, rules }`. Records stay in `Content`; `Rules` holds only what the rules engine evaluates. Stat definitions still come from Rust code, not content.
2. **Compiled expressions live in `Rules` under `<content ID>#<field>`** (for example `test:building/hall#condition`). `Rules::define_expr` refuses a duplicate key and `Rules::expr` reads one back.
3. **`Rules` equality compares data, not stat base functions.** Stats compare by ID, context shape, rounding and clamp. Base functions are code, and comparing function pointers is not meaningful (clippy denies it). Two freezes of the same content in any mod order are therefore equal.
4. **Error order is fixed**: references, then building cycles, then expressions, each in interned index order. The first error is reported, so one error per load.
5. **Building conditions read a neutral context** (`site.level` integer, `site.ready` boolean). Real fields come with the stats that need them (T-016 and later).
6. **The reference check also checks kind.** An ID must exist and name the kind the field expects (`unit.race` must be a `race` ID).

## Consequences

- `mom-modhost` depends on `mom-rules` (one way). `mom-rules` gained an expression table and a manual `PartialEq`; neither is reached from the WASM core's exports, so the core gzip size is unchanged (363106 bytes).
- If the owner wants stats to be content-driven, `Rules` gets content-built stats and equality needs a different key for base functions.
- If the owner prefers one error per record instead of the first error per load, only `checks.rs` changes.
- The field names of the neutral context are placeholders until ADR-0004 is accepted.
