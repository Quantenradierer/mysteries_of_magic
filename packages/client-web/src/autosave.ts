// When the Continue save is due (SYS-04, B-04): each time a turn opens. main.ts listens for it and writes the save.
import type { Event } from "client-sdk";

/** The phase tokens that open a turn (the toy core's and Core's); protocol tokens, not text. */
const TURN_START_TOKENS: readonly string[] = ["turnStart", "core:phase/turnStart"];

/** The number of the turn a reply's events open, or undefined when the reply opens none. */
export function turnOpenedBy(events: readonly Event[]): number | undefined {
  let opened: number | undefined;
  for (const event of events) {
    if (event.kind.t === "TurnStarted") opened = event.kind.turn;
    else if (event.kind.t === "PhaseRaised" && TURN_START_TOKENS.includes(event.kind.phase)) opened = event.turn;
  }
  return opened;
}
