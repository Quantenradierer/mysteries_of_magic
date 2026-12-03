# T-029b: mom-rules-classic: register stats, rule functions and phase bodies by name
Status: ready
Epic: Vertical slice
Depends on: T-029
Architecture: §5 Rules engine, §7 Classic turn pipeline, §15 Project structure
Requirements: —
Tests: registration tests in `crates/mom-rules-classic`

## Goal
The base ruleset registers its stats, rule functions and phase bodies by name with `mom-rules` and `mom-session`, so that the turn pipeline (T-023b) can name them.

## Scope
- A registration function in `mom-rules-classic` that defines the base stats in `mom-rules` and the named rule functions for the pipeline.
- Change `mom-core`'s fixed phase table (`phase.rs`) so the rule functions come from the registry, not a `const` list (decision recorded as an ADR, provisional).
- Tests that every name in `data/test-content/content/pipeline.json` resolves to a registered rule.

## Out of scope
- The real phase bodies (their own tickets) and the classic stat values (content, T-033 and later).

## Acceptance criteria
- [ ] Every rule name in the test pipeline resolves; an unknown name is a load error, not a panic.
- [ ] Golden hashes unchanged, or re-recorded on purpose with the reason in the commit.
- [ ] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Do not add rule data in Rust: numbers live in content.
