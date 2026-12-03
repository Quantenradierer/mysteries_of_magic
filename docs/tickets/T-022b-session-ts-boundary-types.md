# T-022b: mom-session: ts-rs export of session boundary types
Status: ready
Epic: Core foundations
Depends on: T-022, T-002
Architecture: §1 Layering ("Generated types"), §15 Project structure ("Tooling")
Requirements: —
Tests: `pnpm types:check` drift check

## Goal
The session host's boundary types (`ControllerKind`, `Input`, `LogEntry`, `HostMsg`, `SessionError`) are generated for TypeScript like the core's, so the client never hand-writes them.

## Scope
- `ts` feature in `mom-session` (export-only, never built into WASM) with `ts-rs` derives on the boundary types; `u64` fields (`seq`, `hash`) as strings (ADR-0006).
- Add `mom-session` to the `types` script in `package.json`; generated files in `packages/client-sdk/generated`.

## Out of scope
- Typed command builders and `CoreClient` (T-028).

## Acceptance criteria
- [ ] `pnpm types:check` passes with the session types generated and committed.
- [ ] `seq` and `hash` are generated as `string` (ADR-0006).
- [ ] mom-session builds without the `ts` feature, and the WASM build is unchanged in size and behaviour.
- [ ] Golden hashes unchanged
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
If T-022a has landed, the generated `Input` also includes `Timeout`.
