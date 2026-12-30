// Mounts and creatures for the unit figures. All face right, feet on y = 42.
import { Doc, INK, glow, mix, n } from "./figure-kit.ts";
import { MET } from "./unit-parts.ts";

export interface Quad {
  nohead?: boolean;
  body: string;
  belly?: string;
  mane?: string;
  tail?: string;
  head: "horse" | "wolf" | "boar" | "bull" | "cat" | "eagle";
  hoof?: string;
  saddle?: string;
  barding?: string;
  eye?: string;
  stripe?: string;
  flame?: string;
  fur?: boolean;
}

const f = n;

export function wing(d: Doc, x: number, y: number, len: number, col: string, kind: "feather" | "bat", flip = 1, rot = 0): void {
  d.group(`translate(${f(x)} ${f(y)}) rotate(${rot}) scale(${flip} 1)`, () => {
    if (kind === "bat") {
      d.shape("path", `d="M0 0 Q${f(len * 0.2)} ${f(-len * 0.8)} ${f(len * 0.9)} ${f(-len * 0.95)} Q${f(len * 0.7)} ${f(-len * 0.55)} ${f(len * 0.85)} ${f(-len * 0.3)} Q${f(len * 0.55)} ${f(-len * 0.32)} ${f(len * 0.6)} ${f(-len * 0.05)} Q${f(len * 0.35)} ${f(-len * 0.14)} ${f(len * 0.3)} ${f(len * 0.12)} Q${f(len * 0.15)} ${f(len * 0.05)} 0 0 Z"`, col, { sw: 0.6 });
      d.add(`<path d="M0 0 L${f(len * 0.9)} ${f(-len * 0.95)} M0 0 L${f(len * 0.85)} ${f(-len * 0.3)} M0 0 L${f(len * 0.6)} ${f(-len * 0.05)}" stroke="${mix(col, INK, 0.5)}" stroke-width="0.5" fill="none"/>`);
    } else {
      for (let i = 0; i < 5; i++) {
        const a = -1.5 + i * 0.28;
        const ex = Math.cos(a) * len * (1 - i * 0.06);
        const ey = Math.sin(a) * len * (1 - i * 0.06);
        d.shape("path", `d="M0 0 Q${f(ex * 0.4 - 1.5)} ${f(ey * 0.5)} ${f(ex)} ${f(ey)} Q${f(ex * 0.6 + 1.6)} ${f(ey * 0.4)} 0 1.4 Z"`, i % 2 === 0 ? col : mix(col, "#ffffff", 0.2), { sw: 0.45 });
      }
    }
  });
}

/** The four legs of a walking beast: two far (dark) ones behind the body, two near ones in front of it. */
function legs(d: Doc, q: Quad, far: boolean): void {
  const c = far ? mix(q.body, INK, 0.34) : q.body;
  const hoof = far ? mix(q.hoof ?? "#3a2a22", INK, 0.3) : (q.hoof ?? "#3a2a22");
  const paw = q.head === "wolf" || q.head === "cat" || q.head === "eagle";
  const foot = (x: number, y: number): void => {
    if (paw) d.shape("path", `d="M${f(x - 1.5)} ${f(y - 1.6)} L${f(x + 1.2)} ${f(y - 1.6)} Q${f(x + 3.2)} ${f(y - 1)} ${f(x + 3)} ${f(y)} L${f(x - 1.6)} ${f(y)} Z"`, hoof, { sw: 0.45 });
    else d.shape("path", `d="M${f(x - 1.2)} ${f(y - 1.8)} L${f(x + 1.2)} ${f(y - 1.8)} L${f(x + 1.9)} ${f(y)} L${f(x - 1.6)} ${f(y)} Z"`, hoof, { sw: 0.45 });
  };
  if (far) {
    d.shape("path", `d="M15 30 L21 31 Q20.6 34 19 35.6 L20.6 38.4 L20.2 41 L17.8 41 L17.8 38.6 L15.8 35.4 Z"`, c, { sw: 0.5 });
    foot(19.2, 42);
    d.shape("path", `d="M30.6 29.6 L35 29 L38.4 33.4 L37.2 38 L35 37.6 L35.4 34.4 L31.2 33.6 Z"`, c, { sw: 0.5 });
    foot(36.2, 39.6);
  } else {
    d.shape("path", `d="M10.6 28 Q15 25.4 19.4 29.4 Q19.4 33.4 15.8 35.4 L16.6 38 L15.2 41 L12.7 41 L13.6 38 L11.8 35 Q10 31.4 10.6 28 Z"`, c, { sw: 0.5, dir: [0, 0, 1, 0.6] });
    foot(13.8, 42.4);
    d.shape("path", `d="M27.4 29 L33.8 29 Q33.8 32.6 32.4 35.4 L32.6 41 L30.2 41 L29.9 35.6 Q28 33 27.4 29 Z"`, c, { sw: 0.5, dir: [0, 0, 1, 0.6] });
    foot(31.4, 42.4);
  }
}

export function quad(d: Doc, q: Quad): void {
  legs(d, q, true);
  const tailc = q.tail ?? q.mane ?? mix(q.body, INK, 0.3);
  if (q.head === "cat") d.line("M11.5 28 Q5.6 29 5.4 23.6 Q5.4 19.6 8.4 18.6", q.body, 1.9);
  else if (q.head === "wolf") d.shape("path", `d="M12.4 26 Q7.4 26.4 4.6 32 Q4 35.4 5.4 37 Q8.4 33.6 13 31.4 Z"`, tailc, { sw: 0.5 });
  else {
    d.shape("path", `d="M12.4 25 Q7 23.6 6 30 Q5.4 35.4 3.4 38 Q8 37.4 9.4 33 Q10 37 8.4 39.6 Q12.6 36.4 12.6 30 Z"`, tailc, { sw: 0.5 });
    d.add(`<path d="M11 26 Q8 27 7.8 32" stroke="${mix(tailc, "#fff2d2", 0.3)}" stroke-width="0.6" fill="none"/>`);
  }
  d.shape("path", `d="M10.6 28 Q11 23.4 16.4 23.2 Q22 25 28 23.6 Q33.8 22.6 35 27.4 Q35.6 32 31.6 33.8 Q26 33 21 34.6 Q15 35.8 12 33.6 Q10.2 31.4 10.6 28 Z"`, q.body, { dir: [0.2, 0, 0.45, 1] });
  // The light along the back, the soft belly.
  d.add(`<path d="M12.6 25.4 Q16 23.8 21 25 Q27 25.4 31 24" fill="none" stroke="${mix(q.body, "#fff2d2", 0.4)}" stroke-width="0.9" stroke-linecap="round" opacity="0.6"/>`);
  if (q.belly !== undefined) d.add(`<ellipse cx="22.4" cy="32.8" rx="7.4" ry="1.4" fill="${q.belly}" opacity="0.6"/>`);
  if (q.stripe !== undefined) for (let i = 0; i < 4; i++) d.add(`<path d="M${f(15.6 + i * 3.6)} 24.8 Q${f(16.8 + i * 3.6)} 28 ${f(15.2 + i * 3.6)} 32.4" stroke="${q.stripe}" stroke-width="0.9" fill="none" opacity="0.7"/>`);
  legs(d, q, false);
  if (q.barding !== undefined) {
    d.shape("path", `d="M10.4 27 Q12 23.2 17 23.2 Q22 25 28 23.6 Q33.6 22.8 35 27.4 L35.2 33.6 L32.4 32.8 L29.8 34.6 L27 33.2 L23.4 35 L20 33.8 L16.4 35.8 L13.4 34.2 L10.6 35.2 Z"`, q.barding, { sw: 0.6, dir: [0.1, 0, 0.5, 1] });
    d.add(`<path d="M10.8 32.8 L13.4 32 L16.4 33.6 L20 31.6 L23.4 32.8 L27 31 L29.8 32.4 L32.4 30.6 L35 31.4" fill="none" stroke="${MET.gold}" stroke-width="0.6" opacity="0.8"/>`);
  }
  if (q.saddle !== undefined) {
    d.shape("path", `d="M16.6 26.4 Q22 24 28 26.2 L27.6 29.4 Q22 28 17 29.6 Z"`, q.saddle, { sw: 0.5 });
    d.add(`<path d="M22 28.6 L22 34" stroke="${MET.leather}" stroke-width="0.8"/>`);
    d.shape("circle", `cx="22" cy="34.6" r="1"`, MET.gold, { sw: 0.3 });
  }
  if (q.nohead !== true) {
  d.shape("path", `d="M26 25.4 Q29.8 18.6 34.4 16.4 L38.8 20.8 Q35.6 24 35.2 30 Q30.6 31.4 26.6 29.4 Z"`, q.body, { dir: [0, 0, 1, 0.7] });
  if (q.mane !== undefined && (q.head === "horse")) {
    d.shape("path", `d="M24.6 26.4 Q26.4 22 28 21 Q28.6 17.6 31.4 16.8 Q33 14.4 35.8 14.8 L36 17 Q33.2 18.6 32.8 21.6 Q30.6 22.8 30.4 26 Q28 26 27 28.4 Q26 26.6 24.6 26.4 Z"`, q.mane, { sw: 0.5 });
  }
  if (q.head === "cat") {
    d.shape("circle", `cx="35.4" cy="21" r="5.2"`, q.mane ?? mix(q.body, INK, 0.25), { sw: 0.5 });
  }
  qhead(d, q);
  }
  if (q.flame !== undefined) {
    d.shape("path", `d="M28 24 Q27 18.6 30.4 15 Q30.4 18 32.6 17.4 Q32 13 35.4 10.4 Q35.2 14.4 37 15 Q40 14 38 19 Q35 21 32 24 Z"`, q.flame, { sw: 0.4, op: 0.92 });
    d.shape("path", `d="M10 29 Q5.6 26.6 6.4 20.6 Q8.4 24 9.8 22.4 Q10.8 26 14 27 Z"`, q.flame, { sw: 0.4, op: 0.9 });
  }
}

function qhead(d: Doc, q: Quad): void {
  const eye = q.eye ?? INK;
  const hc = q.body;
  if (q.head === "horse") {
    d.shape("path", `d="M34 17.6 Q37.4 15 40.4 17.4 L45 23 Q45.6 25 43.6 25.2 L39.6 23.4 Q35.8 23.6 34 20.6 Z"`, hc, { dir: [0, 0, 1, 1] });
    d.shape("path", `d="M35.2 16.6 L35.4 13 L37.2 16.2 Z"`, mix(hc, INK, 0.15), { sw: 0.4 });
    d.add(`<circle cx="38" cy="19.4" r="0.8" fill="${eye}"/><circle cx="37.7" cy="19.1" r="0.28" fill="#fff"/><circle cx="43.9" cy="23.6" r="0.4" fill="${INK}"/>`);
    d.add(`<path d="M36.4 21.2 L40.6 21.6" stroke="${MET.leather}" stroke-width="0.5"/>`);
  } else if (q.head === "wolf") {
    d.shape("path", `d="M33.6 18.4 Q36.6 15.6 40 18 L45.4 21.6 Q46 23 44.4 23.6 L41 23.4 Q36 24.4 34 21 Z"`, hc);
    d.shape("path", `d="M35 17 L35.6 12.6 L38 16.4 Z"`, mix(hc, INK, 0.2), { sw: 0.45 });
    d.add(`<path d="M41 23.2 L44.4 23.6 L43.2 25 L41.6 24.2 Z" fill="#f4eed8" stroke="${INK}" stroke-width="0.3"/><circle cx="38.4" cy="19.4" r="0.8" fill="${q.eye ?? "#e8c040"}"/><circle cx="45.2" cy="21.8" r="0.5" fill="${INK}"/>`);
  } else if (q.head === "boar") {
    d.shape("path", `d="M33.6 19 Q36.6 16 40.4 19 L45 22.6 Q45.6 25 43.4 25.4 L39.6 24.6 Q35.4 25 34 22 Z"`, hc);
    d.shape("path", `d="M41 24 Q43.6 22 44.4 19.6 Q42.4 21.6 40.6 22.6 Z"`, MET.bone, { sw: 0.4 });
    d.shape("path", `d="M35.4 17.6 L35.8 14.4 L38.4 17.6 Z"`, mix(hc, INK, 0.2), { sw: 0.4 });
    d.add(`<circle cx="38.4" cy="20.4" r="0.7" fill="${q.eye ?? "#c02a1c"}"/><circle cx="44.4" cy="23.6" r="0.45" fill="${INK}"/>`);
  } else if (q.head === "bull") {
    d.shape("path", `d="M33.4 18.6 Q36.6 15.6 40.2 18.4 L44.4 22.4 Q45 25 42.8 25 L39.4 24 Q35.2 24.4 33.8 21.6 Z"`, hc);
    d.shape("path", `d="M35.2 17.4 Q32 14 33.6 10.4 Q34 13.4 36.6 15.6 Z M39 17 Q40.6 13.4 44 12.6 Q41.4 14.6 40.6 17.6 Z"`, MET.bone, { sw: 0.45 });
    d.add(`<circle cx="38" cy="19.8" r="0.7" fill="${eye}"/><circle cx="43.6" cy="23.4" r="0.45" fill="${INK}"/>`);
  } else if (q.head === "eagle") {
    d.shape("path", `d="M33.4 20.6 Q33 15.6 38 15.2 Q41.4 15.4 42.2 18.4 L45.4 21 L41.4 22.6 Q38 24.6 34.6 23.4 Z"`, "#f4f0e4");
    d.shape("path", `d="M41.4 17 L46 21.2 L41.6 22.6 Z"`, "#e8b830", { sw: 0.5 });
    d.add(`<circle cx="39" cy="18.2" r="0.85" fill="#c88a10"/><circle cx="39.1" cy="18.2" r="0.4" fill="${INK}"/>`);
  } else {
    d.shape("path", `d="M33.4 20 Q35.6 15.6 40.4 17.6 L43.4 21.6 Q43 24.6 40 24.6 Q35.6 25.4 33.6 22.4 Z"`, hc);
    d.shape("path", `d="M35 16.4 L36 13.4 L38 16.4 Z"`, mix(hc, INK, 0.2), { sw: 0.4 });
    d.add(`<circle cx="38.8" cy="19.8" r="0.7" fill="${eye}"/><path d="M41.6 22.6 L43 22.4" stroke="${INK}" stroke-width="0.5"/>`);
  }
}

// ---- standalone creatures ----

export function eyeGlow(d: Doc, x: number, y: number, c: string): void {
  d.add(`<circle cx="${f(x)}" cy="${f(y)}" r="1.1" fill="${c}" opacity="0.55"/><circle cx="${f(x)}" cy="${f(y)}" r="0.55" fill="${c}"/>`);
}

export function dragon(d: Doc, body: string, belly: string, wingc: string, fire: boolean): void {
  const dark = mix(body, INK, 0.3);
  const ribs = (path: string): void => d.add(`<path d="${path}" fill="none" stroke="${mix(wingc, INK, 0.45)}" stroke-width="0.6" stroke-linecap="round"/>`);
  // Far wing, tail, near wing.
  d.shape("path", `d="M27 24 Q23.4 11 26.4 1.6 Q33 3.4 37 9 Q32.6 9 32.4 13.4 Q29.8 14 31 21 Z"`, mix(wingc, INK, 0.3), { sw: 0.6 });
  ribs("M28 23 Q26 11 26.6 2 M28 22 Q29 14 32.4 13.4");
  d.shape("path", `d="M17 37 Q8 40 5 34.6 Q3.6 31.4 5.6 28.4 L2 29.4 L4 23.4 L9.4 27 L7.6 28 Q7.2 31.6 9 32.8 Q11.4 33.6 16 29.4 Z"`, body, { sw: 0.6 });
  d.shape("path", `d="M25 26 Q20 12 13.6 3 Q6 5.6 0.8 13 Q5 12.6 5.4 17.4 Q9.6 16 10.6 20.8 Q14.2 18.8 15.8 23.6 Q19 22 21.4 28 Z"`, wingc, { sw: 0.6, dir: [0, 0, 1, 1] });
  ribs("M24 26 Q19 13 13.6 3.4 M13.6 3.4 Q8 9 5.4 17.4 M13.8 4 Q12 12 10.6 20.6 M14.2 5 Q15.6 14 15.8 23.4");
  // Body with haunch, chest and forelegs.
  const claw = (x: number): void => d.add(`<path d="M${x} 42.4 l1.4 -1.2 M${x + 1.6} 42.6 l1.4 -1.2 M${x + 3.2} 42.6 l1.2 -1" stroke="${MET.bone}" stroke-width="0.7" stroke-linecap="round"/>`);
  d.shape("path", `d="M29.4 31 L34 29.4 Q36 33.6 34.4 37 L36 40.8 L38 42.2 L32.6 42.2 L31.8 37.4 Z"`, dark, { sw: 0.5 });
  d.shape("path", `d="M13 33 Q12 26.4 19 24.4 Q27 22 32.4 25.4 Q35.4 30 32.4 35 Q26 38.6 19 38.2 Q14 37.4 13 33 Z"`, body, { dir: [0.1, 0, 0.5, 1] });
  d.shape("path", `d="M25 26.4 Q31 22.6 31.4 17 Q31.4 11 36 10 L39.6 14.6 Q36.8 16 36.8 20 Q37 28.4 31.4 34 Z"`, body, { sw: 0.6, dir: [0, 0, 1, 0.4] });
  d.shape("path", `d="M39.4 14.8 Q36.8 16 36.8 20 Q37 28.8 30.6 35.4 L27.4 34.8 Q34 27.4 34.4 19.6 Q34.6 15.6 37.8 13.2 Z"`, belly, { sw: 0.4 });
  d.add(`<path d="M35 17 l2.2 0.8 M34.6 20 l2.2 0.6 M34 23 l2.6 0.8 M33 26 l2.8 1.2 M31.4 29 l2.8 1.6 M29.4 32 l2.6 1.8" stroke="${mix(belly, INK, 0.45)}" stroke-width="0.4"/>`);
  d.shape("path", `d="M14 32 Q18.6 27.4 23.4 32 Q24 36.6 19.8 38.2 L21 40.8 L23.6 42.4 L15.6 42.4 L16.4 38.8 Q13 36 14 32 Z"`, body, { sw: 0.6, dir: [0, 0, 1, 1] });
  claw(19.4);
  d.shape("path", `d="M26.6 31 Q29.6 28.6 31.6 31.4 Q32 35 30 37.4 L31.2 41 L33.4 42.6 L27 42.6 L27.6 37.4 Z"`, body, { sw: 0.5, dir: [0, 0, 1, 1] });
  claw(29);
  // Spines down the neck and back.
  for (const [x, y] of [[31, 13.4], [30, 17], [28.8, 20.6], [26, 23.4], [21.6, 23.6], [17.4, 24.6]] as const) d.shape("path", `d="M${x - 0.6} ${y + 1.4} L${x - 2.2} ${y - 1.4} L${x + 1.4} ${y} Z"`, dark, { sw: 0.35 });
  // Head: long jaws, swept horns.
  d.shape("path", `d="M36.4 9 Q32.4 6 28.6 6.8 Q32.4 8.2 34.6 11.4 Z M38.4 8.4 Q35.6 4.4 32.2 4 Q35.2 6.4 36 9.6 Z"`, MET.bone, { sw: 0.4 });
  d.shape("path", `d="M36 14.4 L44.6 15.6 Q43.4 17.6 40.4 17.2 Q37 17 35.4 15 Z"`, dark, { sw: 0.4 });
  d.shape("path", `d="M34 11 Q36 7.4 39.6 8.6 L45.8 11.4 Q47.6 13.2 45.8 14.4 L40 14.8 Q36 15.6 34.4 14 Z"`, body, { dir: [0, 0, 0.6, 1] });
  d.add(`<path d="M41 14.6 l0.5 1.2 l0.6 -1.2 M43 14.5 l0.5 1.1 l0.6 -1.1 M44.8 14.4 l0.4 1 l0.5 -1.2" fill="#f4eed8"/><circle cx="45.2" cy="12.4" r="0.4" fill="${INK}"/><path d="M37.6 9.8 L40.6 10.6" stroke="${dark}" stroke-width="0.8"/>`);
  eyeGlow(d, 39.2, 11.2, "#ffc040");
  if (fire) {
    d.shape("path", `d="M44.6 15 Q47 13.8 48 11.6 Q48.4 15 47.8 18.6 Q46.4 17.6 44.6 17.2 Z"`, "#ff8a1c", { sw: 0, op: 0.9, flat: true });
    glow(d, 45.6, 15.6, 0.9, "#ffd070");
  }
}

/** A boulder in facets, lit from the top left like the mountains of the map. */
export function boulder(d: Doc, cx: number, cy: number, rx: number, ry: number, base: string, seed: number): void {
  const N = 8;
  const w = (i: number): number => 0.86 + 0.16 * Math.abs(Math.sin(seed * 12.9 + i * 78.2));
  const pts = Array.from({ length: N }, (_, i) => {
    const a = ((i + 0.3 * Math.sin(seed + i)) / N) * 2 * Math.PI;
    return [cx + Math.cos(a) * rx * w(i), cy + Math.sin(a) * ry * w(i + 3)] as const;
  });
  const ax = cx - rx * 0.18, ay = cy - ry * 0.22;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % N]!;
    const mx = (p[0] + q[0]) / 2 - cx, my = (p[1] + q[1]) / 2 - cy;
    const l = (-mx * 0.7 - my * 0.72) / Math.hypot(mx, my);
    const c = l > 0 ? mix(base, "#fff2d2", l * 0.32) : mix(base, "#1a2024", -l * 0.5);
    d.add(`<path d="M${f(ax)} ${f(ay)} L${f(p[0])} ${f(p[1])} L${f(q[0])} ${f(q[1])} Z" fill="${c}" stroke="${c}" stroke-width="0.3" stroke-linejoin="round"/>`);
  });
}

/** A giant of piled boulders: heavy arms, a small head sunk between the shoulders. */
export function rockman(d: Doc, base: string, eye: string, o: { moss?: string; core?: string } = {}): void {
  const far = mix(base, INK, 0.22);
  boulder(d, 19, 40, 4.8, 3, far, 1); boulder(d, 19.4, 35.4, 3.8, 4.4, far, 2);
  boulder(d, 30, 40, 5.2, 3, base, 3); boulder(d, 29.4, 35, 4.2, 4.6, base, 4);
  boulder(d, 10.4, 21, 4.8, 5.6, far, 5); boulder(d, 8, 28, 4, 5, far, 6); boulder(d, 7.6, 34, 4.4, 3.8, far, 7);
  boulder(d, 24.4, 28.4, 8.6, 5.6, mix(base, INK, 0.1), 8);
  boulder(d, 23.8, 19.6, 12, 8.8, base, 9);
  boulder(d, 26.6, 9.6, 4.8, 4.4, mix(base, "#fff2d2", 0.08), 10);
  boulder(d, 12.6, 14.6, 5.6, 4.8, base, 11);
  boulder(d, 36.6, 15.4, 6.2, 5.2, base, 12); boulder(d, 39.6, 23.4, 4.6, 5.8, base, 13); boulder(d, 41, 31.4, 5, 4.8, base, 14);
  eyeGlow(d, 26.6, 9.4, eye); eyeGlow(d, 29.6, 9.6, eye);
  if (o.moss !== undefined) {
    for (const [x, y, w] of [[12, 10.6, 4.4], [36, 11, 4.8], [25.6, 5.8, 3], [20, 12.6, 4], [8, 24, 2.4], [40, 27.4, 2.8]] as const)
      d.shape("path", `d="M${f(x - w)} ${f(y + 1)} Q${f(x - w * 0.4)} ${f(y - 1.4)} ${f(x + w * 0.3)} ${f(y - 0.9)} Q${f(x + w)} ${f(y - 0.4)} ${f(x + w)} ${f(y + 1.2)} Q${f(x + w * 0.5)} ${f(y + 0.8)} ${f(x + w * 0.3)} ${f(y + 2.4)} Q${f(x)} ${f(y + 0.9)} ${f(x - w * 0.3)} ${f(y + 1.9)} Z"`, o.moss, { sw: 0 });
  }
  if (o.core !== undefined) {
    d.add(`<path d="M20 16 L23.4 20 L21.6 24 M28.4 16.4 L25 20.4 L27 25" fill="none" stroke="${o.core}" stroke-width="0.7" opacity="0.8"/>`);
    glow(d, 24.2, 20.2, 1.4, o.core);
  }
}

export function mammoth(d: Doc): void {
  const fur = "#7a5a40";
  for (const x of [13, 30]) {
    d.shape("path", `d="M${f(x - 3)} 31 L${f(x + 3.2)} 31 L${f(x + 3)} 41 L${f(x - 2.6)} 41 Z"`, mix(fur, INK, 0.25), { sw: 0.6 });
  }
  d.shape("path", `d="M4 24 Q4 14.6 16 13.6 Q30 13 34 22 L35 34 Q22 38 6.6 34 Z"`, fur, { dir: [0.1, 0, 0.5, 1] });
  for (let i = 0; i < 6; i++) d.add(`<path d="M${f(7 + i * 4.4)} ${f(24 + (i % 2) * 2)} q0.8 5 -0.4 9" stroke="${mix(fur, INK, 0.45)}" stroke-width="0.5" fill="none"/>`);
  for (const x of [17, 33]) d.shape("path", `d="M${f(x - 3.4)} 30 L${f(x + 3.4)} 30 L${f(x + 3.2)} 41.4 L${f(x - 3)} 41.4 Z"`, fur, { sw: 0.6 });
  for (const x of [17, 33]) d.shape("path", `d="M${f(x - 3.2)} 40 L${f(x + 3.2)} 40 L${f(x + 3.4)} 42.4 L${f(x - 3.4)} 42.4 Z"`, "#c8b890", { sw: 0.4 });
  d.shape("path", `d="M32 18 Q41 14 44 22 Q45.4 30 43.2 38.4 L40 38.6 Q40.6 30 39 25.4 Q36 27 34 30 Z"`, fur, { sw: 0.7 });
  d.shape("path", `d="M33 20 Q37 15 41.6 17.4 L43 22 Q38 24 34.4 24 Z"`, mix(fur, "#ffffff", 0.08), { sw: 0.5 });
  d.shape("path", `d="M35.4 25 Q40.4 30 46 29 Q47 28 45.4 28.4 Q41 28 38 23.6 Z"`, "#f0e4c4", { sw: 0.55 });
  d.add(`<circle cx="38.6" cy="20.2" r="0.8" fill="${INK}"/><path d="M33.6 19 Q32 22 33.6 25" stroke="${mix(fur, INK, 0.4)}" stroke-width="0.6" fill="none"/>`);
  d.shape("path", `d="M36 15.6 Q34.6 12.4 37.6 12.2 Q37.4 14.2 40.4 15 Z"`, mix(fur, INK, 0.3), { sw: 0.4 });
  // howdah
  d.shape("path", `d="M8 15 L30 14 L31 18.4 L9 19.6 Z"`, "#b04a3a", { sw: 0.6 });
  d.shape("path", `d="M10 14.6 L10.6 10 L28.6 9.4 L29 14 Z"`, MET.wood, { sw: 0.6 });
  d.add(`<path d="M14 14.4 L14.2 9.8 M19 14.2 L19.2 9.6 M24 14 L24.2 9.4" stroke="${mix(MET.wood, INK, 0.4)}" stroke-width="0.5"/>`);
  d.shape("path", `d="M9.6 10 L19.6 6 L29.6 9.4 Z"`, "#d0c090", { sw: 0.5 });
  d.add(`<path d="M19.6 6 L19.6 3.4" stroke="${INK}" stroke-width="0.5"/>`);
  d.shape("path", `d="M19.6 3.4 L24.4 4.6 L19.6 6 Z"`, "#c0382e", { sw: 0.3 });
  d.add(`<path d="M5 20 Q2 30 4.6 38" stroke="${fur}" stroke-width="1.6" fill="none"/>`);
}

export function turtle(d: Doc): void {
  const sh = "#3f8f55";
  d.shape("path", `d="M6 36 Q2 38 3.6 41.4 Q8 40.4 11 38 Z"`, "#6aa04a", { sw: 0.5 });
  d.shape("path", `d="M9 41 L14 41.4 L14.6 37 L9.4 36.6 Z M31 41.4 L38 41 L37.2 36.6 L31 37 Z"`, "#6aa04a", { sw: 0.5 });
  d.shape("path", `d="M6.4 37 Q6 20 22 17.6 Q38.4 18 40.4 37 Q24 40 6.4 37 Z"`, sh, { dir: [0.1, 0, 0.6, 1] });
  d.shape("path", `d="M10 36 Q10 24 22 21.4 Q35 22.4 37 35.6 Q24 38 10 36 Z"`, mix(sh, "#ffffff", 0.1), { sw: 0.5 });
  const plates = ["M14 24 L22 21.4 L26 26 L19 30 Z", "M26 26 L22 21.4 L32 23 L33.6 28.4 Z", "M19 30 L26 26 L33.6 28.4 L31 34.4 L20 34.6 Z", "M12.6 29 L19 30 L20 34.6 L11.6 34 Z"];
  for (const p of plates) d.add(`<path d="${p}" fill="none" stroke="${mix(sh, INK, 0.55)}" stroke-width="0.7"/>`);
  for (const x of [20, 28]) d.shape("path", `d="M${f(x - 1.8)} 21.4 L${f(x)} 17.6 L${f(x + 1.8)} 21.6 Z"`, MET.bone, { sw: 0.4 });
  d.shape("path", `d="M34.6 28 Q38 22 41 22.6 Q44 20.4 46.6 22.4 Q47.4 24.4 45.4 25.4 Q42 26.4 40.4 28.6 Q38.4 33.6 35.4 33 Z"`, "#7cb250", { sw: 0.6 });
  d.shape("path", `d="M41 22.4 L40.6 19.4 L42.6 21.8 Z"`, MET.bone, { sw: 0.35 });
  eyeGlow(d, 42.8, 23.2, "#ffd040");
  // steam
  d.add(`<ellipse cx="46.6" cy="25.6" rx="1.2" ry="0.9" fill="#fff" opacity="0.6"/><ellipse cx="47.4" cy="23.4" rx="0.8" ry="0.6" fill="#fff" opacity="0.4"/>`);
  d.shape("path", `d="M14 38 L12 40.4 L16 40.2 Z"`, "#6aa04a", { sw: 0.4 });
}

export function airship(d: Doc): void {
  const env = d.rad([[0, "#f2d890"], [0.6, "#d6a64c"], [1, "#a8702a"]], 0.35, 0.3, 0.8);
  d.add(`<ellipse cx="24" cy="15" rx="18.4" ry="9.4" fill="${env}" stroke="#5a3a18" stroke-width="0.7"/>`);
  for (let i = -3; i <= 3; i++) d.add(`<path d="M${f(24 + i * 4.6)} 6 Q${f(24 + i * 7)} 15 ${f(24 + i * 4.6)} 24" stroke="#8a5a20" stroke-width="0.6" fill="none"/>`);
  d.add(`<path d="M7 13 Q24 18.6 41 13" stroke="#b8382c" stroke-width="1.6" fill="none"/>`);
  d.shape("path", `d="M40 13.4 L46.4 9.4 L46.8 19.4 L40.4 16.6 Z"`, "#b8382c", { sw: 0.6 });
  d.shape("path", `d="M7.6 12.4 L2.4 8.6 L2.4 18.4 L7.6 16.4 Z"`, "#b8382c", { sw: 0.6 });
  d.add(`<path d="M13 22.4 L16.6 29.6 M24 24 L24 29.6 M35 22.4 L31.6 29.6" stroke="#4a3018" stroke-width="0.7"/>`);
  d.shape("path", `d="M10 29.6 L38 29.6 Q39.4 35.8 33 38.6 L15 38.6 Q8.6 35.8 10 29.6 Z"`, "#8a5a30", { dir: [0, 0, 0.4, 1] });
  d.add(`<path d="M11 33 L37 33 M12.4 36 L35.6 36" stroke="#5a3818" stroke-width="0.5"/>`);
  for (let i = 0; i < 4; i++) d.shape("circle", `cx="${f(15.6 + i * 5.6)}" cy="31.4" r="1.2"`, "#8ed0e8", { sw: 0.45 });
  d.add(`<path d="M10 29.6 L38 29.6" stroke="#e0b040" stroke-width="1"/>`);
  d.shape("path", `d="M38 33 L43 33 L43 36 L38 36 Z"`, "#6e4a2a", { sw: 0.5 });
  d.add(`<circle cx="45" cy="34.4" r="0.7" fill="#4a3018"/><path d="M44.8 31 L45.2 37.8 M42 34.4 L48 34.4" stroke="#d8d0c0" stroke-width="0.7"/>`);
  d.add(`<ellipse cx="24" cy="40.6" rx="9" ry="1.2" fill="#7a7a8a" opacity="0.3"/>`);
}

export function cannon(d: Doc): void {
  const br = "#b08038";
  for (const x of [14, 30]) {
    d.shape("circle", `cx="${x}" cy="35" r="6.6"`, MET.wood, { sw: 0.8 });
    d.add(`<circle cx="${x}" cy="35" r="5" fill="none" stroke="${MET.dark}" stroke-width="0.8"/><circle cx="${x}" cy="35" r="1.2" fill="${MET.dark}"/>`);
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; d.add(`<path d="M${x} 35 L${f(x + Math.cos(a) * 5.6)} ${f(35 + Math.sin(a) * 5.6)}" stroke="${mix(MET.wood, INK, 0.4)}" stroke-width="0.5"/>`); }
  }
  d.shape("path", `d="M8 30 L40 28 L40 33 L8 34 Z"`, MET.wood, { sw: 0.6 });
  d.shape("path", `d="M10 24.6 Q9 20.4 14 19.4 L38 22.4 Q45 22.8 45.4 26.6 Q45 29.6 38 29 L14 29.6 Q9.4 29.4 10 24.6 Z"`, br, { dir: [0, 0, 0.3, 1] });
  d.add(`<path d="M18 19.8 L18 29.2 M26 20.6 L26 29.4 M34 21.6 L34 29" stroke="${mix(br, INK, 0.5)}" stroke-width="1.2"/>`);
  d.shape("ellipse", `cx="45.4" cy="26" rx="1.5" ry="3.6"`, "#3a2a20", { sw: 0.5 });
  d.shape("rect", `x="9" y="14" width="7" height="8" rx="1.4"`, "#8a5a30", { sw: 0.6 });
  d.shape("rect", `x="10.4" y="10.4" width="4.2" height="4.4" rx="0.8"`, MET.dark, { sw: 0.6 });
  d.add(`<ellipse cx="12.8" cy="7.6" rx="2.4" ry="1.7" fill="#fff" opacity="0.65"/><ellipse cx="15.4" cy="5.2" rx="1.8" ry="1.3" fill="#fff" opacity="0.4"/>`);
  d.add(`<path d="M12.6 22 L12.6 25 M7 25 L5 25" stroke="${MET.dark}" stroke-width="0.8"/>`);
  d.shape("circle", `cx="5" cy="25" r="1"`, MET.red, { sw: 0.3 });
}

export function golem(d: Doc): void {
  rockman(d, "#8c92a0", "#ffa030", { core: "#ffb040" });
}

export function beetle(d: Doc): void {
  const sh = "#6e2e1a";
  for (let i = 0; i < 3; i++) {
    const x = 14 + i * 7;
    d.line(`M${f(x)} 33 Q${f(x - 4)} 37 ${f(x - 5.4)} 41.6`, "#3a1a10", 1.5);
    d.line(`M${f(x + 3)} 33 Q${f(x + 6)} 37 ${f(x + 6.6)} 41.6`, "#4a2214", 1.5);
  }
  d.shape("path", `d="M8 31 Q8 18.6 22 18 Q34 18.4 35 31 Q22 36.4 8 31 Z"`, sh, { dir: [0.1, 0, 0.5, 1] });
  d.add(`<path d="M21.6 18.4 L21.6 34" stroke="#2a0e08" stroke-width="0.8"/>`);
  d.add(`<path d="M13 20.4 Q10 26 12 32" stroke="#e8a060" stroke-width="0.9" fill="none" opacity="0.6"/>`);
  d.shape("path", `d="M32 24 Q36 21 39 24 L40 30 Q36 32 32.6 30 Z"`, "#4a2214", { sw: 0.7 });
  d.shape("path", `d="M36.6 21.4 Q37.4 18.6 40 18.4 Q42.4 19.4 42.4 22.6 L40 28 L37 27 Z"`, "#5a2a18", { sw: 0.7 });
  d.shape("circle", `cx="40" cy="22" r="1.5"`, "#f0c040", { sw: 0.4 });
  d.add(`<circle cx="40.2" cy="22" r="0.6" fill="${INK}"/>`);
  d.shape("path", `d="M38 17.6 Q36 10.6 41 6.6 Q41 11 42.4 15 Z"`, "#3a1a10", { sw: 0.6 });
  d.shape("path", `d="M41.6 25 Q46 25 47 20.4 Q44.6 22.6 42 22.4 Z M41 27 Q45.6 30 47.6 26 Q45 28 41.6 26.4 Z"`, "#3a1a10", { sw: 0.5 });
  d.line("M40 18.6 Q42 14 45.4 14", "#3a1a10", 0.6);
}

// ---- composite creatures (built from quad / wing / person) ----

export function pegasus(d: Doc, body: string, wingc: string): void {
  wing(d, 21, 25, 15, wingc, "feather", -1, 10);
  quad(d, { head: "horse", body, mane: "#c8d4f0", tail: "#c8d4f0" });
  wing(d, 24, 24, 17, mix(wingc, "#ffffff", 0.15), "feather", 1, -14);
}

export function griffin(d: Doc, body: string, wingc: string): void {
  wing(d, 20, 25, 15, mix(wingc, INK, 0.2), "feather", -1, 8);
  quad(d, { head: "eagle", body, tail: mix(body, INK, 0.2), hoof: "#e8b830" });
  wing(d, 23, 24, 18, wingc, "feather", 1, -16);
}

export function manticore(d: Doc): void {
  wing(d, 20, 26, 16, "#7a2a3a", "bat", 1, -12);
  quad(d, { head: "cat", body: "#c0742a", mane: "#8a3a1c", stripe: "#6a2a14", hoof: "#6a3a1c" });
  d.shape("path", `d="M12 29 Q5 30 4 21 Q3 15 8 13"`, "#c0742a", { sw: 0.5, flat: true });
  d.shape("path", `d="M6 14 L8 9 L10.4 13.6 Z"`, "#d8d0c0", { sw: 0.5 });
}

export function nightmare(d: Doc): void {
  quad(d, { head: "horse", body: "#241c34", mane: "#7a2ad8", tail: "#7a2ad8", flame: "#a050ff", eye: "#ff5a3a", hoof: "#401a60" });
  d.add(`<circle cx="38" cy="19.4" r="1.4" fill="#ff7040" opacity="0.5"/>`);
}
