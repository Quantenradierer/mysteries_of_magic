# ADR-0580: Turn-start phase in the core rule list, calendar as a pure date function

Status: proposed (provisional, written by T-030; owner to accept)

## Context
The turn counter only moved through the `EndTurn` command, but the host ends a turn through its
pipeline and says the turn number "moves on in the turn-start phase (T-030)". TRN-01 needs the date
to follow the turn. Phase bodies are not registered by name yet (T-029b), and the core holds a fixed
rule list for the phase table (`phase.rs`).

## Decision
- The turn-start body is the rule `classic:turnStart` in `mom-core`'s phase rule list. It moves
  `meta.turn` on by one through `Tx`. It is appended as the last phase of the test pipeline.
- The calendar is `mom-rules-classic::calendar::date(turn, start_year)`: integers only, turn 1 is
  month 0 of the start year, one turn is one month. Month names stay i18n keys.
- The start year is `calendarStartYear` in the test `ruleConstants`.

## Consequences
- The shipped core gains one small rule function. Its size against the WASM budget is measured in
  the T-030 report; the budget is not raised.
- `EndTurn` still moves the turn on too. Removing it, or moving the body into T-029b's registration,
  is for a later ticket.
- The pipeline's phase count changes in the test content; tests that count phases were updated.
