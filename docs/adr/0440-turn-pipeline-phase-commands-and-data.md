# ADR-0440: Turn pipeline phases: SysPhase, registry, order and log seat

Status: proposed (provisional, written by T-023)

## Context

Architecture §7 makes end of turn an ordered list of named phases in `ruleConstants.turnPipeline`, each run as one `SysPhase` command. The docs do not say where the list lives, how a phase names its rule, which seat a host-issued command is logged under, or what happens when a phase fails. T-023 must ship before any real phase body exists, and `ruleConstants` in the loader holds only integers (`BTreeMap<String, i64>`, `deny_unknown_fields`), so the list cannot be stored there yet.

## Decision

1. **`SysPhase { phase, rule }` is a core command.** `phase` is the pipeline ID (its event is `phase.<phase>`); `rule` names the rule function. The core keeps the rule registry, as it keeps the decision continuations (`mom-core/src/phase.rs`). Only test rules are registered now; the phases that own real bodies add their rows.
2. **The order is host data.** `mom-session::pipeline::TurnPipeline` is built from a base list plus mod phases, each with one `before` or `after` anchor, in the order the mods list them. It is not in state, so it is not hashed and it does not move the golden hashes. Until a content record kind carries it, the test list is `data/test-content/pipeline/turn-pipeline.json`, outside the `content/*.json` glob the loader reads.
3. **Host-issued only.** A client's `SysPhase` is refused (`SystemOnly`). The host runs the phases when every acting seat is ready (`run_end_of_turn`), one logged entry and one hash checkpoint each.
4. **Log seat.** A phase is logged under the seat whose `TurnReady` closed the turn. With no acting seat, the first seat with a controller is used. Replay checks the seat, so this choice is part of the log format and is fixed now.
5. **A failing phase stops the run.** Phases before it stay logged. The cursor stays at the failing phase, and the next `run_end_of_turn` resumes there. The core rolls back the failing phase's own writes (ADR-0031).
6. **The turn does not advance here.** When the pipeline ends, the scheduler begins the same turn again with the same acting seats. The turn number moves in the turn-start phase (architecture §7, TRN-01, T-030).

## Consequences

- No state field changes, so `GameState` canonical bytes and the golden hashes are unchanged. `Command`, `EventKind`, `Reject` and `SessionError` gained variants, so the TypeScript export changes.
- Moving the list into content needs a pipeline record kind in `mom-modhost`, which is follow-up T-023b.
- Window phases (the AI turn, which waits for seats) are not built here; they are follow-up T-023a.
- If the owner wants the phase list in state (so saves carry it), `Meta` gains a field and every hash moves; do that before saves exist (T-025).
- If the owner wants `SysPhase` logged under a system seat rather than the closing seat, `LogEntry` needs an optional seat, and every replayed log changes.
