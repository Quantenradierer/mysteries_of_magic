// The per-seat setup of a hotseat game (T-861, LP-09, SET-14): the wizard and the spells, race and banner
// screens run once per human seat. This is the bookkeeping around them: which seats are human, what the
// earlier seats took, and how the picks fold into the start request.
import type { StartGameRequest } from "client-sdk";
import type { SetupChoice } from "ui";
import { setupPicks } from "./new-game-lists";

/** What one human seat chose across the wizard and setup screens. */
export interface SeatSetup {
  seat: number;
  name?: string;
  setup: SetupChoice;
  books: Record<string, number>;
  wizardTraits: string[];
}

/** The human seats of a hotseat game, in seat order: every seat that is not an AI seat. */
export function humanSeats(o: { wizards: number; autoSeats: number[] }): number[] {
  return Array.from({ length: o.wizards }, (_, seat) => seat).filter((seat) => !o.autoSeats.includes(seat));
}

/** The banners and races the earlier seats took; the next seat cannot pick them again. */
export function takenBy(done: SeatSetup[]): { banners: string[]; races: string[] } {
  return { banners: done.map((d) => d.setup.banner), races: done.map((d) => d.setup.race) };
}

/**
 * Folds the seats' picks into a start request: each human seat's own wizard start (`seats`), its race, and
 * seat 0's banner. AI seats keep the races the request gave them.
 */
export function withSeatSetups(request: StartGameRequest, done: SeatSetup[]): StartGameRequest {
  if (done.length === 0) return request;
  const races = [...(request.races ?? [])];
  for (const d of done) races[d.seat] = d.setup.race;
  const first = done.find((d) => d.seat === 0);
  return {
    ...request,
    ...(first ? { banner: first.setup.banner } : {}),
    races,
    seats: done.map((d) => ({ seat: d.seat, banner: d.setup.banner, picks: setupPicks(d.setup.spells), books: d.books, wizardTraits: d.wizardTraits })),
  };
}
