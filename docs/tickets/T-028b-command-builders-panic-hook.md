# T-028b: typed command builders and core panic hook
Status: done
Epic: Core foundations
Depends on: T-028
Architecture: §11 Presentation ("Data flow": input becomes commands through `client-sdk` builders), §1 Layering
Requirements: —
Tests: Node or Playwright check that a panic reports the command and hash

## Goal
The UI builds commands with typed helpers, and a core panic names the command and the state hash it died on.

## Scope
- Typed command builders in `packages/client-sdk` (`commands.ts`) for each `Command` variant, generated types only: no hand-written boundary types.
- Panic hook in `mom-wasm` (session feature): on panic, report the last submitted command bytes and the state hash through the console and the reply.

## Out of scope
- Explain (T-028a).

## Acceptance criteria
- [x] Each `Command` variant has one builder, type-checked against the generated `Command`.
- [x] A forced panic in a test build reports the command and the hash.
- [x] Golden hashes unchanged; `pnpm check` and `cargo deny check` pass

## Notes
The panic hook may need `console_error_panic_hook` (a new dependency: check `cargo deny check` licences and advisories).

Done (branch t-028b-command-builders): the panic check is a Rust unit test in `mom-wasm` (`panic_report::tests`) that forces a panic inside `GameHandle::submit` and reads the hook's sink, not a Node or Playwright check. The panic hook has no new dependency: see ADR-0560 (provisional). The builders are checked by `packages/client-sdk/commands.test.ts` (`pnpm --filter client-sdk test`, run by `pnpm check`) and by `tsc`.
