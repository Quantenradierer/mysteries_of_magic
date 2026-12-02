# ADR-0090: Setup window, rule profile names and how a wizard's profile is derived

Status: proposed (provisional, written by T-008a)

## Context

Architecture §2 says a wizard's `rule_profile` is fixed at setup and that AI takeover never changes it. It names the values `ClassicHuman` and `ClassicAi`. T-008a asks for `Human` and `Ai`, and for setup commands (`SetSeat`, `CreateWizard`) to be accepted only in "the setup window". The docs do not say when the setup window closes, or what a wizard's profile is derived from. Two other questions came up while building it: whether one seat may hold several wizards, and whether a seat that already has a wizard may change controller during setup.

## Decision

1. **Names.** The engine enum is `RuleProfile { Human, Ai }`. The architecture's `ClassicHuman` and `ClassicAi` are the same two rules, and the names can be changed when the Classic rules arrive (T-013 onward) without touching stored data, because the tag is only written once a wizard exists.
2. **Setup window.** The setup window is turn 1 (`meta.turn == 1`). `SetSeat` and `CreateWizard` are rejected with `NotSetupWindow` from turn 2 on, and they change nothing. Nothing in the setup window ends the window early. This is the cheapest rule to reverse: a later ticket can open the window longer or let a session host close it.
3. **Derivation.** `CreateWizard` takes only the seat. The handler derives the profile from the seat's controller at that moment: `AiProfile` gives `Ai`, `LocalHuman` and `RemoteHuman` give `Human`. An `Empty` seat cannot have a wizard. Every human wizard therefore gets `Human`, which matches architecture §2 ("in multiplayer every human wizard gets ClassicHuman").
4. **One wizard per seat.** A seat holds at most one wizard, so the seat-to-wizard link is one-to-one.
5. **Seat locked by its wizard.** `SetSeat` is rejected with `SeatHasWizard` for a seat that already has a wizard. The derived profile therefore always matches the seat's controller during setup.
6. **No command writes `rule_profile` after creation.** The field has a generated setter (`mom-derive`), but no handler calls it.

## Consequences

- Golden hashes change once, because the `seats` table is part of the canonical bytes (re-recorded in T-008a).
- AI takeover (T-052) changes a seat's controller after setup. It does not touch a wizard's profile, so a wizard created for an AI seat keeps `Ai` when a human reclaims that seat.
- The session host (T-022) decides which seat a command comes from. This ADR does not authenticate seats.
- If the owner prefers that the setup window closes at an explicit command, rule 2 changes, and the `NotSetupWindow` checks move into one helper.
