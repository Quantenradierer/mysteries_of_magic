// The seat hook of a hotseat game and the banner colours of its seats (T-851, LP-09). The bottom bar
// that repeated gold, mana and food is gone (UX-29): the main screen's own resource bar shows them.
// Only the AI-vs-AI watch strip still listens to `SeatHud`.
import type { HotseatSeatHud } from "client-sdk";

/** What the hotseat session drives: the numbers of the seat on turn, or `null` at a handover. */
export interface SeatHud {
  show(hud: HotseatSeatHud | null): void;
}

/** The banner colours of a game's seats: seat 0 takes the picked banner, the others the free ones in palette order (SET-14). */
export function seatBanners(palette: string[], picked: string, seats: number): string[] {
  const free = palette.filter((b) => b !== picked);
  return Array.from({ length: seats }, (_, seat) => (seat === 0 ? picked : (free[seat - 1] ?? picked)));
}

/**
 * The banner colours when seats picked their own (T-861, LP-09): `picked[seat]` is the seat's banner, or
 * empty for a seat that did not pick (an AI seat). Those seats take the next free palette colour in seat
 * order, as the core does.
 */
export function seatBannersPicked(palette: string[], picked: string[], seats: number): string[] {
  const used = new Set(picked.filter((b) => b !== ""));
  const free = palette.filter((b) => !used.has(b));
  let next = 0;
  return Array.from({ length: seats }, (_, seat) => picked[seat] || (free[next++] ?? palette[0] ?? ""));
}
