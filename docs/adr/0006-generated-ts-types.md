# ADR-0006: Generated TypeScript types for the boundary (provisional)

Status: proposed (provisional, written by T-002; for owner approval)

## Context

Architecture §1 says every boundary type derives `ts_rs::TS` and that CI fails when the generated `.d.ts` files drift. Two details are open:

1. **u64 on the wire.** Architecture §1 and `crates/mom-wasm/CLAUDE.md` allow u64 values to cross as strings or BigInt. rmp-serde writes the smallest MessagePack integer form, so a u64 that happens to be below 2^32 arrives as a JS `number` when decoded with `useBigInt64`. A `bigint` type would then be wrong for some values.
2. **`no_std` and ts-rs.** ts-rs's generated code uses `std`. The core must stay `no_std` in every build that reaches WASM (architecture §4).

## Decision

- `Outcome.hash` crosses as a decimal string (`#[serde(with = "u64_as_string")]`, typed `string`). This matches `GameHandle::hash()`, which already returns a string. Other u64 fields do not exist on the boundary yet; the same rule applies to new ones.
- The `ts` cargo features (`mom-core/ts`, `mom-wasm/ts`) are export-only and off by default. They are the only builds that drop `no_std`. The WASM and default builds stay `no_std`.
- Bindings are written to `packages/client-sdk/generated/` as `<Type>.d.ts`, by `pnpm types`. `pnpm types:check` regenerates and fails when the working tree differs. CI runs it.

## Consequences

- The spike's `Reply` JSON now shows the hash as a string. Golden hashes are unchanged: they come from the canonical state bytes, not from `Outcome`.
- Any later u64 on the boundary needs the same string treatment, or an ADR that picks another option.
- If the owner prefers BigInt, the change is local: one serde attribute, one `ts(type)`, and the decode path in `core.worker.ts`.
