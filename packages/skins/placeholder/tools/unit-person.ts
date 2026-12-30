// The humanoid builder: legs, torso, arms, head and a role kit.
import { Doc, INK, mix, n, shadow } from "./figure-kit.ts";
import { hat, type HatKind } from "./unit-gear.ts";
import { MET, head, hair, type Race } from "./unit-parts.ts";

export type Torso = "tunic" | "mail" | "plate" | "robe" | "bare" | "apron";
export interface Kit {
  torso: Torso;
  hat: HatKind;
  cloth?: string; // overrides race.cloth
  cloth2?: string;
  cloak?: string;
  back?: (d: Doc) => void; // behind the body
  shield?: (d: Doc) => void; // held in front of the body, on the back arm
  front?: (d: Doc) => void; // after arms (weapons)
  hb: [number, number]; // back hand
  hf: [number, number]; // front hand
  mounted?: boolean;
  noHair?: boolean;
  noLegs?: boolean; // a centaur: the torso grows out of a beast
  metal?: string;
}

type P = [number, number];
const at = (p: P): string => `${n(p[0])} ${n(p[1])}`;

/** An arm in two parts with a bent elbow; a cuff or bracer at the wrist, a wide sleeve on a robe. */
function arm(d: Doc, from: P, to: P, sleeve: string, r: Race, k: Kit): void {
  const out = to[0] >= from[0] ? 0.6 : -1.6;
  const elbow: P = [from[0] * 0.5 + to[0] * 0.5 + out, from[1] * 0.42 + to[1] * 0.58 + 2.2];
  const bare = k.torso === "bare";
  const armour = k.torso === "plate" || k.torso === "mail";
  d.line(`M${at(from)} L${at(elbow)}`, bare ? r.skin : sleeve, 3.5);
  if (k.torso === "robe") {
    d.shape("path", `d="M${n(elbow[0] - 1.6)} ${n(elbow[1] - 1.4)} L${n(to[0] - 0.4)} ${n(to[1] - 2)} L${n(to[0] + 0.6)} ${n(to[1] + 3.4)} Q${n(elbow[0] + 1)} ${n(elbow[1] + 3)} ${n(elbow[0] - 1.4)} ${n(elbow[1] + 1.6)} Z"`, sleeve, { sw: 0.6 });
  } else {
    d.line(`M${at(elbow)} L${at(to)}`, bare ? r.skin : sleeve, 2.9);
    const mid: P = [elbow[0] * 0.35 + to[0] * 0.65, elbow[1] * 0.35 + to[1] * 0.65];
    d.line(`M${at(mid)} L${n(mid[0] * 0.4 + to[0] * 0.6)} ${n(mid[1] * 0.4 + to[1] * 0.6)}`, armour ? mix(k.metal ?? MET.steel, INK, 0.2) : MET.leather, 3.1, { cap: "butt" });
  }
  d.shape("circle", `cx="${n(to[0])}" cy="${n(to[1])}" r="1.45"`, armour ? mix(MET.leather, INK, 0.2) : r.skin, { sw: 0.5 });
}

/** One leg from hip to boot; `dir` -1 is the rear leg, 1 the leg put forward. */
function leg(d: Doc, dir: 1 | -1, cloth: string, boot: string, k: Kit, r: Race): void {
  const hx = dir < 0 ? 21.8 : 26.6, kx = dir < 0 ? 20.6 : 28.4, fx = dir < 0 ? 19 : 29.4;
  const claw = r.head === "lizard" || r.head === "draco";
  const col = dir < 0 ? mix(cloth, INK, 0.22) : cloth;
  d.shape("path", `d="M${n(hx - 2.5)} 29 L${n(hx + 2.5)} 29 Q${n(kx + 2.3)} 33 ${n(kx + 1.8)} 35.6 L${n(fx + 1.7)} 41 L${n(fx - 1.5)} 41 L${n(kx - 1.7)} 35.6 Q${n(kx - 2)} 32 ${n(hx - 2.5)} 29 Z"`, col, { sw: 0.6, dir: [0, 0, 1, 0.3] });
  const b = claw ? r.skin : k.torso === "plate" ? mix(k.metal ?? MET.steel, INK, dir < 0 ? 0.3 : 0.12) : dir < 0 ? mix(boot, INK, 0.2) : boot;
  // A tall boot or greave with a turned-down cuff, the foot pointing the way the figure walks.
  d.shape("path", `d="M${n(kx * 0.7 + fx * 0.3 - 1.9)} 36.6 L${n(kx * 0.7 + fx * 0.3 + 1.9)} 36.6 L${n(fx + 1.8)} 40.4 Q${n(fx + 4)} 41 ${n(fx + 4)} 42.4 L${n(fx - 1.9)} 42.4 Z"`, b, { sw: 0.6, dir: [0, 0, 1, 0.4] });
  if (!claw) d.line(`M${n(kx * 0.7 + fx * 0.3 - 1.9)} 36.8 L${n(kx * 0.7 + fx * 0.3 + 1.9)} 36.8`, mix(b, "#fff2d2", 0.18), 0.9, { cap: "butt", outline: false });
  else d.add(`<path d="M${n(fx + 3)} 42.2 l1.2 0.5 M${n(fx + 1)} 42.5 l0.6 0.6" stroke="${MET.bone}" stroke-width="0.6"/>`);
}

/** Folds: a few soft darker strokes down a piece of cloth. */
function folds(d: Doc, colour: string, lines: string[]): void {
  d.add(`<path d="${lines.join(" ")}" fill="none" stroke="${mix(colour, INK, 0.5)}" stroke-width="0.6" stroke-linecap="round" opacity="0.55"/>`);
}

export function person(d: Doc, r: Race, k: Kit): void {
  const cloth = k.cloth ?? r.cloth;
  const cloth2 = k.cloth2 ?? r.cloth2;
  const metal = k.metal ?? MET.steel;
  const claw = r.head === "lizard" || r.head === "draco";
  const sleeve = k.torso === "mail" || k.torso === "plate" ? metal : cloth;
  const robe = k.torso === "robe";
  const chest = k.torso === "bare" ? r.skin : k.torso === "mail" || k.torso === "plate" ? metal : cloth;

  // Tail and wings behind everything.
  if (r.tail) {
    d.shape("path", `d="M21 31 Q14 37 9.6 36 Q5.4 34.6 6 29.4 Q8 33.4 11.4 32.6 Q15.6 31.4 19 27 Z"`, r.skin, { sw: 0.6 });
    folds(d, r.skin, ["M9 34.6 l0.8 -1.6 M12 34.6 l0.4 -1.8 M15 33 l0 -1.8"]);
  }
  if (r.id === "drakes") {
    d.shape("path", `d="M21 21 Q14 12 7 8.4 Q8.4 12.4 7.4 15.4 Q10.4 15.4 10.4 18.8 Q13.6 18.6 14 22 Q17 21.4 20 25 Z"`, mix(r.skin, "#a43a3a", 0.4), { sw: 0.6 });
    folds(d, r.skin, ["M20 21.6 L8.4 10 M20 22 L10 18"]);
  }
  if (k.cloak !== undefined) {
    d.shape("path", `d="M20 19.4 Q14.6 25 12.6 32 Q11 37.4 8.6 41 Q12 40 14 41.6 Q16.6 40 19 41.8 Q22 40.4 26 41.6 L28.6 21 Z"`, k.cloak, { dir: [0, 0, 1, 0.6] });
    folds(d, k.cloak, ["M18.4 24 Q15.4 32 13.6 40.6", "M21 26 Q18.6 34 18.8 41"]);
  }
  k.back?.(d);

  // Legs. A rider shows the near leg, bent along the flank of the mount.
  const hose = claw || r.id === "clansfolk" || r.id === "trolls" ? r.skin : k.torso === "plate" ? mix(metal, INK, 0.3) : mix(cloth, "#4a4032", 0.55);
  if (k.noLegs) {
    // The beast below has the legs.
  } else if (k.mounted) {
    d.shape("path", `d="M22 28.6 L27.6 28.4 Q31.6 31.4 31 35 L29.6 41 L26.6 41 L27.2 35.6 Q24 34.4 21.6 32.6 Z"`, hose, { sw: 0.6 });
    d.shape("path", `d="M27 37 L30.8 37 L29.9 41 Q32.6 41.6 32.4 43 L26.4 42.8 Z"`, k.torso === "plate" ? metal : r.boot, { sw: 0.6 });
  } else if (!robe) {
    leg(d, -1, hose, r.boot, k, r);
    leg(d, 1, hose, r.boot, k, r);
  }

  const shL: P = [18.9, 21.4];
  const shR: P = [29.3, 21.4];
  arm(d, shL, k.hb, mix(sleeve, INK, 0.12), k.torso === "bare" ? { ...r, skin: mix(r.skin, INK, 0.12) } : r, k);

  // Torso.
  const trunk = `M18 21.6 Q18.4 19 21.6 18.8 L26.8 18.8 Q30 19 30.4 21.6 Q30.2 25 28.6 28 L20 28 Q18.2 25 18 21.6 Z`;
  if (robe) {
    d.shape("path", `d="M18.2 21.6 Q18.6 19 21.6 18.8 L26.8 18.8 Q30 19 30.2 21.6 Q29.6 26 30.4 30 Q31.4 36 33.4 41.4 Q29 43 24.4 42.6 Q19.6 43 15.4 41.4 Q17.8 35 18.8 30 Q19.2 25 18.2 21.6 Z"`, cloth, { dir: [0, 0, 1, 0.5] });
    folds(d, cloth, ["M20.4 30 Q19.4 36 18 41.4", "M23 31 Q22.6 37 21.6 42", "M28.4 30.4 Q29.2 36 30.4 41.6"]);
    d.shape("path", `d="M24 19 L26.4 19 L27.4 42.6 L24.4 42.7 Z"`, mix(cloth, cloth2, 0.55), { sw: 0.4 });
    d.add(`<path d="M15.6 40.6 Q20 42.2 24.4 41.8 Q29 42.2 33.2 40.6" fill="none" stroke="${cloth2}" stroke-width="0.9" opacity="0.85"/>`);
    d.line("M19 28.4 Q24.4 30.2 29.8 28.4", mix(cloth2, INK, 0.1), 1.3);
  } else {
    // Skirt of the tunic, mail or kilt first, so the belt sits on it.
    const skirt = k.torso === "bare" ? cloth : k.torso === "apron" ? cloth : k.torso === "plate" ? cloth : cloth;
    if (!k.mounted) {
      d.shape("path", `d="M19.8 27 L28.8 27 Q30.6 30.6 31.2 34 L28.6 33.4 L26.6 34.8 L24 33.6 L21.4 34.8 L19.2 33.4 L17.2 34 Q18 30.4 19.8 27 Z"`, skirt, { dir: [0, 0, 1, 0.5], sw: 0.6 });
      folds(d, skirt, ["M21.6 28.6 Q20.8 31 20.4 33.4", "M24.2 28.8 L24 33", "M27 28.6 Q27.8 31 28 33"]);
    }
    d.shape("path", `d="${trunk}"`, chest, { dir: [0, 0, 1, 0.7] });
    if (k.torso === "mail") {
      for (let row = 0; row < 5; row++) for (let c = 0; c < 5; c++) d.add(`<path d="M${n(19.4 + c * 2 + (row % 2))} ${n(20.8 + row * 1.5)} q0.6 0.7 1.2 0" fill="none" stroke="${mix(metal, INK, 0.5)}" stroke-width="0.35" opacity="0.7"/>`);
      d.shape("path", `d="M21.2 20 L27.6 20 L27.4 28 L28.2 33 L20.8 33 L21.4 28 Z"`, cloth, { sw: 0.5, dir: [0, 0, 1, 0.5] });
      d.add(`<path d="M24.4 21.6 l1.5 1.9 l-1.5 1.9 l-1.5 -1.9 Z" fill="${cloth2}" opacity="0.9"/>`);
    } else if (k.torso === "plate") {
      d.shape("path", `d="M19.8 20.6 Q24.4 22 29 20.6 Q29.4 24.6 27.6 27.2 Q24.4 28.6 20.8 27.2 Q19.4 24.6 19.8 20.6 Z"`, mix(metal, "#ffffff", 0.12), { sw: 0.5, dir: [0, 0, 1, 0.6] });
      d.add(`<path d="M24.8 21.4 L24.6 28" stroke="${mix(metal, INK, 0.5)}" stroke-width="0.5"/><path d="M21.4 21.8 Q20.8 24 21.4 26" stroke="#ffffff" stroke-width="0.8" fill="none" opacity="0.5" stroke-linecap="round"/>`);
      for (const dx of [-2.6, 2.6]) d.shape("path", `d="M${n(24.4 + dx - 2.4)} 28.2 L${n(24.4 + dx + 2.4)} 28.2 L${n(24.4 + dx * 1.35 + 2)} 32.4 L${n(24.4 + dx * 1.35 - 1.8)} 32.4 Z"`, metal, { sw: 0.5 });
    } else if (k.torso === "tunic") {
      folds(d, cloth, ["M21 22.6 Q21.4 25 22 27", "M27.6 22.6 Q27.4 25 26.8 27"]);
      d.shape("path", `d="M22 18.8 L24.8 23 L27 18.8 Z"`, mix(cloth, "#fff2d2", 0.4), { sw: 0.4 });
      // A strap across the chest.
      d.add(`<path d="M19.2 20.6 L28.4 27.4" stroke="${mix(MET.leather, INK, 0.1)}" stroke-width="1.1"/>`);
    } else if (k.torso === "bare") {
      if (r.head === "klack") for (let i = 0; i < 4; i++) d.add(`<path d="M${n(18.8 + i * 0.4)} ${n(21 + i * 1.8)} Q24.4 ${n(22.8 + i * 1.8)} ${n(29.8 - i * 0.4)} ${n(21 + i * 1.8)}" fill="none" stroke="${mix(r.skin, INK, 0.5)}" stroke-width="0.6"/>`);
      else if (claw) {
        d.shape("path", `d="M21.8 19.2 L27.4 19.2 L27 28 L22.2 28 Z"`, mix(r.skin, "#e8dca0", 0.45), { sw: 0.4 });
        for (let i = 0; i < 4; i++) d.add(`<path d="M22.2 ${n(21 + i * 1.8)} L27.2 ${n(21 + i * 1.8)}" stroke="${mix(r.skin, INK, 0.35)}" stroke-width="0.4"/>`);
      } else {
        d.add(`<path d="M20.4 23.4 Q22.4 24.6 24.4 23.2 Q26.6 24.6 28.6 23.4 M24.4 20.6 L24.4 27.4 M22.4 26 h1.2 M25.2 26 h1.2" fill="none" stroke="${mix(r.skin, INK, 0.45)}" stroke-width="0.5" stroke-linecap="round" opacity="0.7"/>`);
        d.add(`<path d="M19 20.4 L28.6 27.6" stroke="${MET.leather}" stroke-width="1.2"/>`);
      }
    } else if (k.torso === "apron") {
      d.shape("path", `d="M21.4 21.4 L27.6 21.4 L29 34 L20 34 Z"`, MET.leather, { sw: 0.5, dir: [0, 0, 1, 0.5] });
      d.add(`<path d="M21.4 21.4 L22 19 M27.6 21.4 L27 19" stroke="${MET.leather}" stroke-width="0.9"/>`);
      d.shape("rect", `x="22.8" y="29.4" width="3.6" height="2.6" rx="0.4"`, mix(MET.leather, "#fff2d2", 0.18), { sw: 0.4 });
    }
    // Belt with a small buckle and a pouch.
    d.line("M19.9 27.8 Q24.4 28.9 28.8 27.8", mix(MET.leather, INK, 0.2), 1.3, { cap: "butt" });
    d.add(`<rect x="23.6" y="27.6" width="1.7" height="1.5" rx="0.3" fill="${mix(MET.gold, INK, 0.1)}"/>`);
    if (k.torso === "tunic" || k.torso === "apron") d.shape("rect", `x="20.4" y="28.6" width="2.3" height="2.4" rx="0.6"`, mix(MET.leather, "#fff2d2", 0.1), { sw: 0.4 });
  }
  if (k.cloak !== undefined) {
    d.shape("path", `d="M18.4 21.6 Q19.4 18.2 24.4 18.4 Q29.6 18.2 30.2 21.4 Q27 20.4 24.6 21.8 Q21.6 20.6 18.4 21.6 Z"`, mix(k.cloak, "#fff2d2", 0.08), { sw: 0.5 });
    d.add(`<circle cx="24.7" cy="20.8" r="0.8" fill="${MET.gold}"/>`);
  }
  // Shoulders.
  if (k.torso === "plate" || k.torso === "mail") {
    const s = k.torso === "plate" ? 1 : 0.8;
    d.shape("ellipse", `cx="18.8" cy="21.2" rx="${n(2.7 * s)}" ry="${n(2.2 * s)}"`, mix(metal, INK, 0.08), { sw: 0.5 });
  }
  k.shield?.(d);

  // Head: a little smaller than a toy's, on a short neck.
  d.shape("path", `d="M22.8 16 L26.8 16 L27 19.6 Q24.8 20.6 22.6 19.6 Z"`, mix(r.skin, INK, 0.2), { sw: 0.4 });
  const hx = 24.8, hy = 14.4;
  d.group(`translate(${hx} 18.6) scale(0.8) translate(-${hx} -18.6)`, () => {
    head(d, r, hx, hy);
    const open = k.hat === "none" || k.hat === "cap" || k.hat === "hood" || k.hat === "straw" || k.hat === "feathers" || k.hat === "turban" || k.hat === "wizard";
    if (!k.noHair && open) hair(d, r, hx, hy);
    const bareHead = (r.head === "klack" || claw) && (k.hat === "cap" || k.hat === "hood");
    hat(d, { ...r, cloth }, bareHead ? "none" : k.hat, hx, hy, cloth2);
  });

  // The front arm and what it holds.
  arm(d, shR, k.hf, sleeve, r, k);
  if (k.torso === "plate" || k.torso === "mail") {
    const s = k.torso === "plate" ? 1.05 : 0.8;
    d.shape("ellipse", `cx="29.4" cy="21.2" rx="${n(2.8 * s)}" ry="${n(2.3 * s)}"`, metal, { sw: 0.5 });
    if (k.torso === "plate") d.add(`<path d="M27.4 22.6 Q29.4 23.8 31.6 22.4" fill="none" stroke="${mix(metal, INK, 0.45)}" stroke-width="0.5"/>`);
  } else if (r.id === "trolls" || r.id === "orcs") d.shape("ellipse", `cx="29.3" cy="21" rx="2.6" ry="1.9"`, mix(MET.leather, INK, 0.1), { sw: 0.5 });
  k.front?.(d);
}

export { shadow };
