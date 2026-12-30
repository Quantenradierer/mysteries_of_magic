// Shared bits for the creature figures: realm tints, soft auras and tiny helpers.
import { INK, mix, n, type Doc } from "./figure-kit.ts";

export const REALM = {
  life: "#ffe9a0",
  death: "#a070d8",
  chaos: "#ff7a30",
  nature: "#7ad060",
  sorcery: "#6ab8ff",
  arcane: "#e0a0ff",
} as const;
export type Realm = keyof typeof REALM;

/** A soft realm-coloured halo behind a figure; drawn first. */
export function aura(d: Doc, realm: Realm, cx = 24, cy = 26, r = 19, a = 0.42): void {
  const c = REALM[realm];
  d.add(`<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="${d.rad([[0, c, a * 0.5], [0.6, c, a * 0.2], [1, c, 0]])}"/>`);
}

/** A translucent group (ghosts, phantoms). */
export function ghostly(d: Doc, op: number, inner: () => void): void {
  d.add(`<g opacity="${op}">`);
  inner();
  d.add("</g>");
}

/** Scale about the feet (24, 42). */
export function big(d: Doc, s: number, inner: () => void, rot = 0, ox = 24): void {
  d.group(`translate(${ox} 42) rotate(${rot}) scale(${s}) translate(-${ox} -42)`, inner);
}

export function eyes(d: Doc, pts: Array<[number, number]>, c: string, r = 0.75): void {
  for (const [x, y] of pts) d.add(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r * 2)}" fill="${c}" opacity="0.45"/><circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${mix(c, "#ffffff", 0.35)}"/>`);
}

export function claws(d: Doc, x: number, y: number, dir: 1 | -1, c = "#e8e0c8"): void {
  d.add(`<path d="M${n(x)} ${n(y - 1)} l${n(1.8 * dir)} ${n(-0.3)} l${n(-1.6 * dir)} ${n(1)} M${n(x)} ${n(y + 0.2)} l${n(2 * dir)} ${n(0.4)} l${n(-1.7 * dir)} ${n(0.5)}" fill="${c}" stroke="${INK}" stroke-width="0.25"/>`);
}
