// The centre lines of roads and rivers on the 3D map (WLD-07, WLD-23). Pure. A tile with two arms is one smooth bend; any
// other tile is an arm from its centre to each side it joins.
import { wrapX } from "../geometry";
import { WAY_ENCHANTED_ROAD, WAY_RIVER, WAY_ROAD, WAY_TOWN } from "../way-art";

export type WayCap = "source" | "mouth";

export interface WayLine {
  kind: "river" | "road" | "road-enchanted";
  /** Tile units; the points lie in and at the border of the tile. */
  points: [number, number][];
  startCap?: WayCap;
  endCap?: WayCap;
}

const DIRS: ReadonlyArray<readonly [number, number]> = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
const STEPS = 8;

/** For each river tile how many tiles it is from the sea, along the river. A river whose mouth is not known runs to its first tile. */
export function riverSteps(ways: ReadonlyMap<number, number>, width: number, height: number, isSea: (x: number, y: number) => boolean): Map<number, number> {
  const steps = new Map<number, number>();
  const around = (tile: number): [number, number][] => [0, 2, 4, 6].map((d): [number, number] => [wrapX((tile % width) + DIRS[d]![0], width), Math.floor(tile / width) + DIRS[d]![1]]).filter(([, y]) => y >= 0 && y < height);
  const next = (tile: number): number[] => around(tile).map(([x, y]) => y * width + x).filter((n) => ((ways.get(n) ?? 0) & WAY_RIVER) !== 0);
  const spread = (from: number[]): void => {
    for (const t of from) steps.set(t, 0);
    for (const t of from) for (const n of next(t)) if (!steps.has(n)) { steps.set(n, steps.get(t)! + 1); from.push(n); }
  };
  const tiles = [...ways].flatMap(([tile, bits]) => (bits & WAY_RIVER ? [tile] : [])).sort((a, b) => a - b);
  spread(tiles.filter((t) => next(t).length <= 1 && around(t).some(([x, y]) => isSea(x, y))));
  for (const t of tiles) if (!steps.has(t)) spread([t]);
  return steps;
}

/** The points of a river line in the order the water flows. */
export function downstream(points: WayLine["points"], steps: ReadonlyMap<number, number>, width: number): WayLine["points"] {
  const middle = points[points.length >> 1]!;
  // A line of two arms has its middle inside its tile; a single arm starts at the middle of the tile.
  const inside = points.length > STEPS + 1 ? middle : points[0]!;
  const c = [Math.floor(inside[0]) + 0.5, Math.floor(inside[1]) + 0.5] as const;
  const stepsAt = ([x, y]: readonly [number, number]): number => steps.get(Math.floor(y + (y - c[1]) * 0.1) * width + wrapX(Math.floor(x + (x - c[0]) * 0.1), width)) ?? -1;
  return stepsAt(points[0]!) < stepsAt(points[points.length - 1]!) ? [...points].reverse() : points;
}

export interface RiverCapProfile {
  widthScale: number;
  capAlpha: number;
  tipSink: number;
}

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Tapered width, alpha fade, and bed-tuck offset at a distance `s` along a river line of length `totalLen`. */
export function riverCapProfile(startCap: WayCap | undefined, endCap: WayCap | undefined, s: number, totalLen: number): RiverCapProfile {
  const bothEnds = Boolean(startCap && endCap);
  const sourceSpan = bothEnds ? Math.min(0.28, totalLen * 0.45) : 0.28;
  const mouthSpan = bothEnds ? Math.min(0.35, totalLen * 0.5) : 0.35;
  let widthScale = 1;
  let capAlpha = 1;
  let tipSink = 0;
  const applySource = (d: number): void => {
    const u = Math.min(1, Math.max(0, d / sourceSpan));
    widthScale = Math.min(widthScale, Math.sqrt(u * (2 - u)));
    capAlpha = Math.min(capAlpha, smooth(Math.min(1, u / 0.55)));
    tipSink = Math.max(tipSink, (1 - smooth(u)) * 0.055);
  };
  const applyMouth = (d: number): void => {
    const m = Math.min(1, Math.max(0, d / mouthSpan));
    widthScale = Math.min(widthScale, Math.sqrt(m * (2 - m)));
    capAlpha = Math.min(capAlpha, smooth(m));
  };
  if (startCap === "source") applySource(s);
  else if (startCap === "mouth") applyMouth(s);
  if (endCap === "source") applySource(totalLen - s);
  else if (endCap === "mouth") applyMouth(totalLen - s);
  return { widthScale, capAlpha, tipSink };
}

/** The lines of tile (x, y). `ways` holds the way bits per tile, `isSea` tells where a river may end. */
export function wayLines(ways: ReadonlyMap<number, number>, width: number, height: number, x: number, y: number, isSea: (x: number, y: number) => boolean): WayLine[] {
  const bits = (cx: number, cy: number): number => (cy < 0 || cy >= height ? 0 : (ways.get(cy * width + wrapX(cx, width)) ?? 0));
  const own = bits(x, y);
  const out: WayLine[] = [];
  const add = (kind: WayLine["kind"], arms: number[], mouth?: number): void => {
    const c: [number, number] = [x + 0.5, y + 0.5];
    const end = (d: number): [number, number] => [c[0] + DIRS[d]![0] / 2, c[1] + DIRS[d]![1] / 2];
    const capFor = (d: number): WayCap | undefined => (kind === "river" && d === mouth ? "mouth" : undefined);
    if (arms.length === 2) {
      const [a, b] = [end(arms[0]!), end(arms[1]!)];
      const points: [number, number][] = [];
      for (let i = 0; i <= STEPS * 2; i++) {
        const t = i / (STEPS * 2);
        const s = 1 - t;
        points.push([s * s * a[0] + 2 * s * t * c[0] + t * t * b[0], s * s * a[1] + 2 * s * t * c[1] + t * t * b[1]]);
      }
      out.push({ kind, points, startCap: capFor(arms[0]!), endCap: capFor(arms[1]!) });
      return;
    }
    const sourceCap: WayCap | undefined = kind === "river" && arms.length === 1 ? "source" : undefined;
    for (const d of arms) {
      const e = end(d);
      out.push({
        kind,
        points: Array.from({ length: STEPS + 1 }, (_, i) => [c[0] + ((e[0] - c[0]) * i) / STEPS, c[1] + ((e[1] - c[1]) * i) / STEPS]),
        startCap: sourceCap,
        endCap: capFor(d),
      });
    }
    // A road or river on one tile alone still shows as a short piece.
    if (arms.length === 0) {
      const cap: WayCap | undefined = kind === "river" ? "source" : undefined;
      out.push({
        kind,
        points: Array.from({ length: STEPS + 1 }, (_, i) => [c[0] - 0.18 + (0.36 * i) / STEPS, c[1]]),
        startCap: cap,
        endCap: cap,
      });
    }
  };
  if (own & WAY_RIVER) {
    const arms: number[] = [];
    let mouth: number | undefined;
    for (const d of [0, 2, 4, 6]) {
      const [dx, dy] = DIRS[d]!;
      if (bits(x + dx, y + dy) & WAY_RIVER) arms.push(d);
      else if (y + dy >= 0 && y + dy < height && isSea(x + dx, y + dy)) mouth ??= d;
    }
    if (arms.length <= 1 && mouth !== undefined) arms.push(mouth);
    add("river", arms, mouth);
  }
  const road = WAY_ROAD | WAY_ENCHANTED_ROAD;
  if (own & road) {
    const joined = DIRS.map(([dx, dy]) => (bits(x + dx, y + dy) & (road | WAY_TOWN)) !== 0);
    // No diagonal arm where a straight road already goes round that corner.
    const arms = joined.flatMap((is, d) => (is && !(d % 2 === 1 && (joined[(d + 7) % 8] || joined[(d + 1) % 8])) ? [d] : []));
    add(own & WAY_ENCHANTED_ROAD ? "road-enchanted" : "road", arms);
  } else if (own & WAY_TOWN) {
    const joined = DIRS.map(([dx, dy]) => (bits(x + dx, y + dy) & road) !== 0);
    const arms = joined.flatMap((is, d) => (is && !(d % 2 === 1 && (joined[(d + 7) % 8] || joined[(d + 1) % 8])) ? [d] : []));
    const c: [number, number] = [x + 0.5, y + 0.5];
    for (const d of arms) {
      const [dx, dy] = DIRS[d]!;
      const kind = (bits(x + dx, y + dy) & WAY_ENCHANTED_ROAD) !== 0 ? "road-enchanted" : "road";
      const e: [number, number] = [c[0] + dx / 2, c[1] + dy / 2];
      out.push({
        kind,
        points: Array.from({ length: STEPS + 1 }, (_, i) => [c[0] + ((e[0] - c[0]) * i) / STEPS, c[1] + ((e[1] - c[1]) * i) / STEPS]),
      });
    }
  }
  return out;
}
