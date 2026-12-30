// Who plays which seat on this page (T-828). The map sends a command for every seat the page plays and
// leaves the other seats to their controllers, so it holds no seat numbers of its own. A single-player
// game plays seat 0 and the core's AI seats answer for themselves; the map demo plays both of its seats;
// the AI Worker pool (T-808, `AiPool`) and the hotseat handover (T-828a) plug in here as further controllers.
import type { CoreClient, SeatSummary, SessionReply, Command } from "client-sdk";

export interface SessionController {
  /** The seats the page plays, from the game's own summary of its first seat. */
  seats(summary: SeatSummary): number[];
  /** Handles `EndTurn` when the controller owns turn advancement (e.g. Hotseat handover, T-828a). */
  endTurn?(core: CoreClient): Promise<SessionReply>;
  /** What the sidebar calls the seat on turn: the wizard's name. Without it the sidebar says "Seat N" (UX-29). */
  seatLabel?(seat: number): string | undefined;
  /** Runs after the page's seats have ended the turn (the AI seats' moves go here). Optional. */
  afterEndTurn?(core: CoreClient): Promise<void>;
}

/** Single player: the human holds seat 0; every other seat is an AI the core runs. */
export const singlePlayer: SessionController = { seats: () => [0] };

/** The map demo: both seats of the demo game are local humans, so Next turn ends the round for each. */
export const demoSeats: SessionController = { seats: (summary) => Array.from({ length: summary.seats }, (_, i) => i) };

/**
 * Submits `cmd` for the first of the controller's seats; an end of turn goes for each of its seats in
 * turn, and the last reply is the one returned (the page shows it).
 */
export async function submitForSeats(core: CoreClient, controller: SessionController, summary: SeatSummary, cmd: Command): Promise<SessionReply> {
  if (cmd.t === "EndTurn" && controller.endTurn) {
    return controller.endTurn(core);
  }
  const [first = 0, ...rest] = controller.seats(summary);
  let reply = await core.submit(first, cmd);
  if (cmd.t === "EndTurn") {
    for (const seat of rest) reply = await core.submit(seat, cmd);
    await controller.afterEndTurn?.(core);
  }
  return reply;
}
