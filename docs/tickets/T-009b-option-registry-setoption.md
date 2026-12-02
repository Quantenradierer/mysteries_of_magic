# T-009b: mom-core: option registry and SetOption
Status: ready
Epic: Core foundations
Depends on: T-009, T-013
Architecture: §3 Commands and events ("Settings that change rules"), §6 Mod system ("Fidelity layer: 1.31 bugs and deviations")
Requirements: NFR-07
Tests: new unit tests

## Goal
Rule-relevant per-wizard options, changed only by a logged command and held in state, so they enter the lock.

## Scope
- `SetOption { wizard, option, value }`: validated against the option registry, applied through `Tx`, emits `option.set`.
- Option registry with the `ruleConstants.options` shape: id, scope, default, kind `deviation` or `option`. Test content only (ADR-0004); the data loader comes with the mod tickets (T-018, T-019).
- An `enabledIf` gate is stored with each option; rules evaluate it once the expression language lands (T-014).
- Options live in wizard state, so changing one changes the state hash.

## Out of scope
- Quirk rows that reproduce 1.31 bugs (blocked by ADR-0004).
- The ruleset lock itself (T-025); this ticket only makes options part of the hashed state.

## Acceptance criteria
- [ ] Changing an option through `SetOption` is logged and changes a test stat (through the `mom-rules` stat registry, T-013).
- [ ] Changing an option changes the state hash (options are in the lock).
- [ ] An unknown option, or a value of the wrong kind, is rejected and changes nothing.
- [ ] Golden hashes unchanged, or re-recorded on purpose with the reason in the commit message.
- [ ] CI green: `pnpm check` and `cargo deny check` pass.

## Notes
- Split from T-009. Rule options such as Strategic Combat Only (CMB-02), Raze City (CTY-18) and Random Events (EVT-08) are the first real entries; their content waits for ADR-0004.
