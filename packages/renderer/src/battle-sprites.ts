// Clean-room battle figure helpers (T-830a): where a stack's figures stand inside its diamond and
// which banner crest a side carries. Pure, so tests need no canvas. Original art only.

/** A figure's offset from the cell centre, in pixels. */
export interface FigureOffset {
  dx: number;
  dy: number;
}

const FORMATIONS: readonly (readonly (readonly [number, number])[])[] = [
  [],
  [[0, 0]],
  [[-9, -3], [9, 3]],
  [[0, -8], [-11, 4], [11, 4]],
  [[0, -8], [-12, 0], [12, 0], [0, 8]],
  [[0, -9], [-12, -2], [12, -2], [-6, 8], [6, 8]],
  [[-7, -8], [7, -8], [-14, 2], [14, 2], [-7, 9], [7, 9]],
  [[0, -10], [-8, -5], [8, -5], [-14, 3], [14, 3], [-6, 10], [6, 10]],
  [[-6, -10], [6, -10], [-13, -3], [13, -3], [0, 0], [-13, 7], [13, 7], [0, 11]],
];

/** Figure offsets for a stack of `count` figures: up to eight are drawn, drawn back to front. */
export function formationOffsets(count: number): FigureOffset[] {
  const n = Math.max(0, Math.min(8, Math.floor(count)));
  return FORMATIONS[n].map(([dx, dy]) => ({ dx, dy }));
}

/** A banner crest: the side colour and a shape (0 square, 1 triangle). */
export interface Crest {
  colour: number;
  shape: 0 | 1;
}

/** The crest of `side`: defenders (0) a blue square, attackers (1) a red triangle. */
export function bannerCrest(side: number): Crest {
  return side === 0 ? { colour: 0x4f86d9, shape: 0 } : { colour: 0xd9573f, shape: 1 };
}
