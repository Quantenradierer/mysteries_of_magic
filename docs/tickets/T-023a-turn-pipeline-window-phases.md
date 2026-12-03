# T-023a: mom-session: window phases in the turn pipeline (AI turn)
Status: done
Epic: Core foundations
Depends on: T-023
Architecture: §7 Turns and multiplayer ("Classic turn pipeline", phase 2 aiTurn), §8 AI architecture
Requirements: AI-02, AI-04, WLD-39 – WLD-42, SYS-07
Tests: new unit tests

## Goal
A pipeline phase can be a window that waits for seats instead of one command, so the AI seats act inside the end of turn.

## Scope
- A window phase kind in `PhaseDef`: the host opens it, does not issue a `SysPhase`, and waits until the seats it names are done.
- Window phases log their own entries (one per seat action or close), with hash checkpoints, under the rule of ADR-0440.
- Test window in a test pipeline: the window closes when the test seat signals done, and the phase after it runs in order.

## Out of scope
- The AI seats' actions (T-064, T-098).
- A pipeline loaded from content (T-023b).

## Acceptance criteria
- [x] A window phase waits for its seats; the phases after it do not run before it closes (test).
- [x] Every window entry is logged once with a hash checkpoint, and the log replays (test).
- [x] CI green: `pnpm check` and `cargo deny check` pass

## Notes
Written after T-023 by the split rule in docs/tickets/README.md. The window's log entry format is provisional until its ADR is accepted; written as ADR-0490 (provisional) by the builder. The ticket suggested the 0441–0449 series; 0490–0499 was assigned for provisional ADRs.
