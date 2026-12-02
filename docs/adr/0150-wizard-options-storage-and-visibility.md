# ADR-0150: Wizard options: storage, who may set them, visibility (provisional, written by T-009b)

Status: proposed (provisional, written by T-009b)

## Context

Architecture §3 says rule-relevant switches are per-wizard options held in state and changed only by a logged `SetOption` command. §6 says the registry has the `ruleConstants.options` shape. Neither says where a wizard's values are stored, who may send `SetOption`, whether it is limited to certain turns, or whether `option.set` is public. The open-decisions list also asks about "rule-relevant options in multiplayer", so visibility is the owner's call in the end.

## Decision

1. **Values live in the wizard row.** `Wizard::options` is a map from registry ID to `OptionValue` (`Bool` or `Int`). It is written through `WizardWriter::set_option`, which records one `Set` op whose inverse restores the previous map. No new table is added, so `GameState`'s encoding does not change for games without wizards.
2. **Defaults are copied at creation.** `CreateWizard` fills the map with every registry default. A later change to a default (for example by a mod) does not change a wizard that already exists, which matches the idea that the ruleset is fixed when the game is created.
3. **Only the wizard's own seat may set an option, at any turn.** A `SetOption` from another seat is refused with `NotYourWizard`, as `Decide` is refused for another seat. There is no setup-window limit, since the spec's switches may be changed mid-game. The owner can narrow this later.
4. **The value must match the option's kind.** The kind is the variant of the registry default. A different variant is refused with `WrongOptionKind`, and an unknown ID with `UnknownOption`. Rejected commands change nothing.
5. **`option.set` is visible to `All`.** Every seat needs the same rules to play the same game, and the value is part of the ruleset lock. `Owner` would hide a switch such as Random Events from the other players while it still changes what they see.
6. **`enabledIf` is stored, not evaluated.** Each registry row carries an optional gate string. Rules evaluate it once the expression language arrives (T-014). Until then a gate has no effect.
7. **Test content only.** The registry holds three neutral `test:option/...` rows (ADR-0004). No Classic option is transcribed.

Everything here is the most reversible choice that keeps the state hash honest. The owner can change any point before T-025 (the ruleset lock) relies on it.

## Consequences

- `Command::SetOption`, `EventKind::OptionSet`, `OptionValue` and four new `Reject` variants are boundary types. `pnpm types` regenerates them.
- The `mom-rules` stat that reads an option is fed by a modifier built from the option value. Stats cannot read state directly (`BaseFn` takes only the stat context), so the wiring from options to modifiers belongs to the providers of T-016. The test in `tests/options.rs` builds that modifier by hand.
- `mom-core` takes a dev-dependency on `mom-rules` for that test only. Its shipped dependencies are unchanged.
- The golden log has no wizard, so no golden hash moved.
