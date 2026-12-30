// Icons in relief: a flat drawing (`packages/skins/placeholder/drawings/spells/*.svg` and the like) becomes a raised frame with a
// sunken panel, and every shape of its motif a bevelled piece that lies on the ones below it.
import { ExtrudeGeometry, Group, MeshPhysicalMaterial, type Object3D, Path, Shape, type ShapePath, SphereGeometry, type Vector2 } from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import type { V3 } from "../src/map3d/shapes";
import { cord, tinted } from "./bust";
import { blend } from "./sculpt";
import { put, type Shot, solid } from "./stage";

const drawings = (import.meta as unknown as { glob(pattern: string[], options: object): Record<string, () => Promise<string>> }).glob(["../../skins/placeholder/drawings/*/*.svg"], { query: "?raw", import: "default" });
/** `spells/bless` to its drawing. */
export const DRAWINGS = new Map(Object.entries(drawings).map(([path, load]) => [path.replace(/^.*drawings\/(.*)\.svg$/, "$1"), load]));

const paints = new Map<string, MeshPhysicalMaterial>();
function enamel(opacity: number, shine: number): MeshPhysicalMaterial {
  const key = `${opacity}/${shine}`;
  if (!paints.has(key)) paints.set(key, new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.62 - shine * 0.35, metalness: shine * 0.55, clearcoat: 0.35, clearcoatRoughness: 0.25, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 }));
  return paints.get(key)!;
}

interface Piece { path: ShapePath; fill?: number; line?: number; width: number; opacity: number; d: string; dash?: [on: number, off: number] }

const attribute = (n: Element | null, name: string): string | null => { for (let e = n; e; e = e.parentElement) { const v = e.getAttribute?.(name); if (v !== null && v !== undefined) return v; } return null; };

function pieces(svg: string): Piece[] {
  const { paths, xml } = new SVGLoader().parse(svg) as unknown as { paths: ShapePath[]; xml: Element };
  const colour = (v: string | null): number | undefined => {
    if (!v || v === "none") return undefined;
    const ref = /url\(#(.+?)\)/.exec(v)?.[1];
    if (!ref) return Number.parseInt((v.length === 4 ? `#${[...v.slice(1)].map((c) => c + c).join("")}` : v).slice(1), 16);
    const g = xml.querySelector(`[id="${ref}"]`);
    const stops = g ? Array.from(g.querySelectorAll("stop") as ArrayLike<Element>) : [];
    if (stops.length === 0 || stops.some((s) => Number(s.getAttribute("stop-opacity") ?? 1) < 0.5)) return undefined;
    const c = stops.map((s) => Number.parseInt(s.getAttribute("stop-color")!.slice(1), 16));
    return c.length >= 3 ? c[1] : blend(c[0]!, c[c.length - 1]!, 0.4);
  };
  return paths.map((path) => {
    const node = (path as unknown as { userData: { node: Element } }).userData.node;
    let [opacity, scale] = [1, 1];
    for (let e: Element | null = node; e; e = e.parentElement) {
      opacity *= Number(e.getAttribute("opacity") ?? 1);
      const s = /scale\(([-\d.]+)(?:[ ,]+([-\d.]+))?\)/.exec(e.getAttribute("transform") ?? "");
      if (s) scale *= Math.sqrt(Math.abs(Number(s[1]) * Number(s[2] ?? s[1])));
    }
    const faint = Number(attribute(node, "fill-opacity") ?? 1) < 0.34;
    const dash = attribute(node, "stroke-dasharray")?.split(/[ ,]+/).map((v) => Number(v) * scale);
    return { path, dash: dash && dash.length > 1 ? [dash[0]!, dash[1]!] : undefined, fill: faint ? undefined : colour(attribute(node, "fill") ?? "#000000"), line: colour(attribute(node, "stroke")), width: Number(attribute(node, "stroke-width") ?? 1) * scale, opacity, d: node.getAttribute("d") ?? "" };
  });
}

const box = (points: readonly { x: number; y: number }[]): { w: number; h: number } => {
  const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)];
  return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
};

/** A line cut into dashes. */
function dashes(points: readonly Vector2[], [on, off]: readonly [number, number]): Vector2[][] {
  const out: Vector2[][] = [];
  let at = 0;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!];
    const steps = Math.max(1, Math.ceil(a.distanceTo(b) / 0.15));
    for (let j = 0; j < steps; j++) {
      const was = at % (on + off) < on;
      at += a.distanceTo(b) / steps;
      const drawn = at % (on + off) < on;
      if (drawn && (!was || out.length === 0)) out.push([]);
      if (drawn) out[out.length - 1]!.push(a.clone().lerp(b, (j + 1) / steps));
    }
  }
  return out.map((d) => d.filter((_, i) => i % 3 === 0 || i === d.length - 1));
}

/** A flat shape with a rounded edge, its back at z = 0. */
function slab(shape: Shape, thick: number, round: number, colour: number, opacity = 1, shine = 0.25): Object3D {
  const g = new ExtrudeGeometry(shape, { depth: Math.max(0.05, thick - round * 2), bevelEnabled: round > 0, bevelThickness: round, bevelSize: round, bevelOffset: -round, bevelSegments: 5, curveSegments: 20 });
  return put(solid(tinted(g, colour), enamel(opacity, shine)), { at: [0, 0, round] });
}

/** The frame of an icon: a round medal or a tile with rounded corners. */
export function frame(rim: number, panel: number, round: boolean): Group {
  const outline = (r: number, corner: number): Shape => {
    const s = new Shape();
    if (round) { s.absarc(24, 24, r, 0, Math.PI * 2, false); return s; }
    const [a, b] = [24 - r, 24 + r];
    s.moveTo(a + corner, a).lineTo(b - corner, a).absarc(b - corner, a + corner, corner, -Math.PI / 2, 0, false).lineTo(b, b - corner).absarc(b - corner, b - corner, corner, 0, Math.PI / 2, false).lineTo(a + corner, b).absarc(a + corner, b - corner, corner, Math.PI / 2, Math.PI, false).lineTo(a, a + corner).absarc(a + corner, a + corner, corner, Math.PI, Math.PI * 1.5, false);
    return s;
  };
  const ring = outline(23, 9.5);
  ring.holes.push(new Path(outline(19.4, 6.6).getPoints(24).reverse()));
  return new Group().add(put(slab(outline(20.6, 7), 1.6, 0, panel, 1, 0.05), { at: [0, 0, -1.2] }), put(slab(ring, 5, 1.5, rim, 1, 0.75), { at: [0, 0, -1.2] }));
}

export interface Drawing { group: Group; rim: number; panel: number; round: boolean }

/** The frame colours of a drawing, and its motif as solid pieces. */
export function raise(svg: string): Drawing {
  const list = pieces(svg).filter((p) => p.opacity > 0.34 && (p.fill !== undefined || p.line !== undefined));
  const [outer, inner] = list.splice(0, 2) as [Piece, Piece];
  // The gloss of the flat drawing goes: here the light makes it.
  if (list[0]?.fill === 0xffffff && list[0].opacity < 0.7) list.shift();
  const group = new Group();
  // How high the motif is at each place, so that a piece comes to lie on top of all it covers.
  const N = 96;
  const height = new Float32Array(N * N).fill(0.4);
  const lay = (points: readonly { x: number; y: number }[], line: number, thick: number): number => {
    const cells: number[] = [];
    if (line > 0) {
      for (const q of points) for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const [i, j] = [Math.floor((q.x + u * line * 0.6) * 2), Math.floor((q.y + v * line * 0.6) * 2)]; if (i >= 0 && j >= 0 && i < N && j < N) cells.push(j * N + i); }
    } else {
      const [xs, ys] = [points.map((q) => q.x), points.map((q) => q.y)];
      const edge = (v: number): number => Math.min(N - 1, Math.max(0, Math.floor(v * 2)));
      for (let j = edge(Math.min(...ys)); j <= edge(Math.max(...ys)); j++) for (let i = edge(Math.min(...xs)); i <= edge(Math.max(...xs)); i++) {
        const [x, y] = [(i + 0.5) / 2, (j + 0.5) / 2];
        let inside = false;
        for (let a = 0, b = points.length - 1; a < points.length; b = a++) { const [p, q] = [points[a]!, points[b]!]; if (p.y > y !== q.y > y && x < ((q.x - p.x) * (y - p.y)) / (q.y - p.y) + p.x) inside = !inside; }
        if (inside) cells.push(j * N + i);
      }
      if (cells.length === 0) for (const q of points) cells.push(edge(q.y) * N + edge(q.x));
    }
    const under = Math.max(0.4, ...cells.map((c) => height[c]!));
    const top = Math.max(under + (line > 0 ? line * 0.9 : Math.min(0.75, thick)), thick);
    for (const c of cells) height[c] = Math.max(height[c]!, top);
    return top;
  };
  list.forEach((p, i) => {
    const colour = p.fill;
    if (colour !== undefined) for (const s of p.path.toShapes()) {
      const { w, h } = box(s.getPoints(12));
      const small = Math.min(w, h);
      if (!(small > 0.25)) continue;
      const round = Math.min(0.75, small * 0.2);
      const thick = Math.min(3.4, 0.9 + small * 0.14);
      const top = lay(s.getPoints(8), 0, thick);
      // Wide shapes that lie on others are as thick as they stand high: no gap shows under them.
      group.add(put(slab(s, Math.min(top, thick + 1.5), round, colour, p.opacity, bright(colour)), { at: [0, 0, top - Math.min(top, thick + 1.5)] }));
    } else if (p.line !== undefined) {
      // A line drawn twice is an outline and its filling: only the filling counts.
      const next = list[i + 1];
      if (next && next.d === p.d && next.fill === undefined && next.width < p.width) return;
      const r = Math.max(0.28, p.width / 2);
      for (const sub of p.path.subPaths) {
        const whole = sub.getPoints(10).filter((q, j, a) => j === 0 || q.distanceTo(a[j - 1]!) > 0.02);
        for (const pts of p.dash ? dashes(whole, p.dash) : [whole]) {
        if (pts.length < 2) continue;
        const far = pts.reduce((l, q, j) => (j ? l + q.distanceTo(pts[j - 1]!) : 0), 0);
        const z = lay(pts, r, 0) - r;
        const g = cord(pts.map((q) => [q.x, q.y, 0] as V3), r, p.line, { rings: Math.min(90, Math.max(4, Math.ceil(far * 1.6))), sides: 10, side: [0, 0, 1] });
        group.add(put(solid(g, enamel(p.opacity, bright(p.line))), { at: [0, 0, z] }));
        for (const q of [pts[0]!, pts[pts.length - 1]!]) group.add(put(solid(tinted(new SphereGeometry(r, 12, 9), p.line), enamel(p.opacity, bright(p.line))), { at: [q.x, q.y, z] }));
        }
      }
    }
  });
  return { group, rim: outer.fill ?? 0xc8a050, panel: inner.fill ?? 0x604020, round: outer.d.includes("A23 23") };
}

/** Gold and steel shine, cloth and skin do not. */
function bright(c: number): number {
  const [r, g, b] = [(c >> 16) & 255, (c >> 8) & 255, c & 255];
  if (r > 200 && g > 140 && b < 120 && g < 225) return 0.7;
  return Math.abs(r - g) < 22 && b >= r && r > 110 && r < 225 ? 0.65 : 0.2;
}

export const GRADE = "saturate(1.28) contrast(1.1)";

/** The camera before an icon of 48 by 48. */
export function iconShot(rim: number, panel: number, round: boolean, motif: Object3D, size = 128): Shot {
  const flip = new Group().add(frame(rim, panel, round), motif);
  // Drawings count y downwards.
  put(flip, { at: [-24, 24, 0], size: [1, -1, 1] });
  return { subject: new Group().add(flip), size: [size, size], from: [0, 0, 196], to: [0, 0, 0], lens: 14, reach: 27, key: { power: 3, at: [-1, 1.35, 1.35] }, rim: 0.5, fill: 0.1, room: 0.26, exposure: 0.92, grade: GRADE };
}

export async function reliefShot(name: string): Promise<Shot> {
  const { group, rim, panel, round } = raise(await DRAWINGS.get(name)!());
  // The motif leans a little: its sides show, and it stands off the panel.
  const lean = new Group().add(put(group, { at: [-24, -24, 0] }));
  put(lean, { at: [24, 24, 3.6], turn: [0.1, 0.13, 0], size: 0.94 });
  return iconShot(rim, panel, round, lean);
}
