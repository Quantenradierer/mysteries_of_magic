// Banner colours for the colour-blind-safe palette (LP-08, T-115b): the Okabe-Ito set, which stays
// distinguishable under the common colour vision deficiencies. The standard palette is the content's colour.
import { PALETTES, type DisplaySettings } from "client-sdk";

import data from "./palette.json";

const SAFE: readonly string[] = data.safe;

/** The numeric display fields of the settings, in screen order. */
export const DISPLAY_FIELDS = data.fields as ReadonlyArray<"scale" | "text">;

/** The colour a banner is drawn in: the content's own, or the safe palette's entry for its palette order. */
export function bannerColour(banner: { index: number; colour: string }, palette: DisplaySettings["palette"] | undefined): string {
  if (palette !== PALETTES[1]) return banner.colour;
  return SAFE[banner.index % SAFE.length]!;
}
