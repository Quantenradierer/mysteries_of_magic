// Which atlas frames draw the rivers and roads of a tile (WLD-07, WLD-23; docs/art/terrain.md section 5.1). Pure:
// tile flags and terrain in, placed frame keys out. East-west the map wraps; north and south it ends.
import { wrapX } from "./geometry";
import { idAt, tileHash } from "./terrain-art";

/** The way bits of a tile: the core's `mysteries_map::flag` values. */
export const WAY_ROAD = 1;
export const WAY_ENCHANTED_ROAD = 2;
export const WAY_RIVER = 8;
export const WAY_TOWN = 16;
export const WAY_MASK = WAY_ROAD | WAY_ENCHANTED_ROAD | WAY_RIVER | WAY_TOWN;

/** One frame to draw: its centre in tiles from the tile's own centre, its turn, and its stretch along its length. */
export interface WayPiece {
  key: string;
  dx: number;
  dy: number;
  /** Clockwise turn about its centre, in steps of 45 degrees. */
  turn: number;
  stretch: number;
}

/** The eight directions, clockwise from north. */
const DIRS: ReadonlyArray<readonly [number, number]> = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];

/** The river shape of each connection (1 = N, 2 = E, 4 = S, 8 = W) and the quarter turns that bring it there. */
const RIVER_SHAPES: ReadonlyArray<readonly [string, number]> = [
  ["lake", 0], ["spring", 0], ["spring", 1], ["bend", 0], ["spring", 2], ["straight", 0], ["bend", 1], ["fork", 0],
  ["spring", 3], ["bend", 3], ["straight", 1], ["fork", 3], ["bend", 2], ["fork", 2], ["fork", 1], ["cross", 0],
];

/** One of the drawings `<base>/0`, `<base>/1`, ... by a number that belongs to the place, or undefined without any. */
function variant(frames: ReadonlySet<string>, base: string, hash: number): string | undefined {
  let n = 0;
  while (frames.has(`${base}/${n}`)) n++;
  return n === 0 ? undefined : `${base}/${hash % n}`;
}

const piece = (key: string, dx = 0, dy = 0, turn = 0, stretch = 1): WayPiece => ({ key, dx, dy, turn, stretch });

/** The way bits per tile of a plane, times four like a tile state, so that `dirtyChunks` reads a change as new art. */
export function wayStates(width: number, height: number, ways: ReadonlyMap<number, number> | undefined): Float64Array {
  const out = new Float64Array(width * height);
  for (const [index, bits] of ways ?? []) if (index >= 0 && index < out.length) out[index] = (bits & WAY_MASK) * 4;
  return out;
}

function waysAt(ways: Float64Array, width: number, height: number, x: number, y: number): number {
  return y < 0 || y >= height ? 0 : ways[y * width + wrapX(x, width)]! / 4;
}

const isSea = (id: string | undefined): boolean => id === "ocean" || id === "shore";

/**
 * The river of tile (x, y): the piece that joins its four neighbours with a river. A river that ends beside the sea
 * also runs to the coast, with one mouth centred on the border: straight on from where it came, if it can. The tile's
 * place picks one of the variants of the shape, so a river does not repeat itself.
 */
export function riverPieces(
  frames: ReadonlySet<string>,
  ways: Float64Array,
  states: Float64Array,
  width: number,
  height: number,
  x: number,
  y: number,
): WayPiece[] {
  if ((waysAt(ways, width, height, x, y) & WAY_RIVER) === 0) return [];
  const hash = tileHash("solarius", wrapX(x, width), y);
  let conn = 0;
  const sea: number[] = [];
  for (let d = 0; d < 4; d++) {
    const [dx, dy] = DIRS[d * 2]!;
    if (y + dy < 0 || y + dy >= height) continue;
    if (waysAt(ways, width, height, x + dx, y + dy) & WAY_RIVER) conn |= 1 << d;
    else if (isSea(idAt(states, width, height, x + dx, y + dy))) sea.push(d);
  }
  const out: WayPiece[] = [];
  const ends = conn === 0 || (conn & (conn - 1)) === 0;
  if (ends && sea.length > 0) {
    const mouth = sea.find((d) => conn & (1 << ((d + 2) % 4))) ?? sea[0]!;
    conn |= 1 << mouth;
    const key = variant(frames, "feature/river/mouth", hash >>> 14);
    const [dx, dy] = DIRS[mouth * 2]!;
    if (key) out.push(piece(key, dx / 2, dy / 2, mouth * 2));
  }
  const [shape, quarter] = RIVER_SHAPES[conn]!;
  const key = variant(frames, `feature/river/${shape}`, hash >>> 6);
  // A straight stretch, a crossing and a lake may also lie the other way round.
  const half = shape === "straight" || shape === "cross" || shape === "lake" ? ((hash >>> 20) & 1) * 4 : 0;
  if (key) out.unshift(piece(key, 0, 0, quarter * 2 + half));
  return out;
}

/** A diagonal arm reaches the corner of its tile and a little over it, so that two of them meet without a seam. */
export const DIAGONAL_STRETCH = Math.SQRT2 * 1.03;

/** The two layers of a road, drawn one after the other for the whole chunk so that crossings have no seams. */
export const ROAD_LAYERS = ["edge", "top"] as const;

/**
 * One layer of the road of tile (x, y): an arm to each of the eight neighbours with a road or town, then the hub over
 * their ends. A diagonal arm is left out when a straight road or town already goes round that corner, so a wide road
 * stays clean. A diagonal arm is stretched to reach the corner. The arm takes the kind of its own tile.
 */
export function roadPieces(
  frames: ReadonlySet<string>,
  ways: Float64Array,
  width: number,
  height: number,
  x: number,
  y: number,
  layer: (typeof ROAD_LAYERS)[number],
): WayPiece[] {
  const own = waysAt(ways, width, height, x, y);
  if ((own & (WAY_ROAD | WAY_ENCHANTED_ROAD)) === 0) return [];
  const kind = own & WAY_ENCHANTED_ROAD ? "road-enchanted" : "road";
  // Both layers of an arm must take the same variant: the choice depends on the tile and the direction only.
  const hash = tileHash("solarius", wrapX(x, width), y);
  const arm = (d: number): string | undefined => variant(frames, `feature/${kind}/arm/${layer}`, (hash >>> (2 * d)) & 0xffff);
  const hub = variant(frames, `feature/${kind}/hub/${layer}`, hash >>> 18);
  if (!arm(0) || !hub) return [];
  const joined = DIRS.map(([dx, dy]) => (waysAt(ways, width, height, x + dx, y + dy) & (WAY_ROAD | WAY_ENCHANTED_ROAD | WAY_TOWN)) !== 0);
  const out: WayPiece[] = [];
  joined.forEach((is, d) => {
    if (!is) return;
    const diagonal = d % 2 === 1;
    if (diagonal && (joined[(d + 7) % 8] || joined[(d + 1) % 8])) return;
    out.push(piece(arm(d)!, 0, 0, d, diagonal ? DIAGONAL_STRETCH : 1));
  });
  out.push(piece(hub));
  return out;
}
