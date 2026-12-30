// The marks charts and map legends tell wizards apart by, so they read without colour (LP-08, T-830c).
import data from "./advisors-data.json";

/** Line dashes per series. */
export const SERIES_DASHES: readonly string[] = ["", "6 3", "2 3", "8 3 2 3", "4 2", "10 4", "1 3", "6 2 1 2"];
const MARKERS: readonly string[] = data.markers;
export const markerOf = (i: number): string => MARKERS[i % MARKERS.length]!;

export function Marker({ kind, x, y, colour, r = 4 }: { kind: string; x: number; y: number; colour: string; r?: number }) {
  if (kind === "square") return <rect data-marker={kind} x={x - r} y={y - r} width={2 * r} height={2 * r} fill={colour} />;
  if (kind === "triangle") return <polygon data-marker={kind} points={`${x},${y - r} ${x + r},${y + r} ${x - r},${y + r}`} fill={colour} />;
  if (kind === "diamond") return <polygon data-marker={kind} points={`${x},${y - r} ${x + r},${y} ${x},${y + r} ${x - r},${y}`} fill={colour} />;
  return <circle data-marker={kind} cx={x} cy={y} r={r} fill={colour} />;
}
