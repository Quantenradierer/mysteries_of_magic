// How the path preview looks on both maps (three.js and PixiJS).

/** How a path is drawn: the turn each of its tiles is reached in (0 is this one), a fight at its end, and a mere look (the mouse rests there). */
export interface PathLook {
  turns: readonly number[];
  hostile?: boolean;
  faint?: boolean;
}

/** The colours of a path: this turn's part, the part of later turns, and an attack. */
export const PATH_COLOURS = { today: 0x7fdbff, later: 0xffa03c, hostile: 0xff5a4d } as const;
