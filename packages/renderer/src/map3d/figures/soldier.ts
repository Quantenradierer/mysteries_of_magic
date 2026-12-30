// Ordinary troops (docs/art/models-3d.md, A and B): a race gives the body, an equipment set the pose, clothes and arms.
// The set never uses fixed places: everything hangs on the `Fit` that is worked out from the race's measures, so one set
// serves every race.
import { ConeGeometry, SphereGeometry } from "three";
import type { Gait } from "../rig";
import { elbow, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import type { Kit, Paint } from "../kit";

export const STEEL = 0xaab4bf;
export const DARK_STEEL = 0x6f7a86;
export const MAIL = 0x98a1ac;
export const GOLD = 0xe3ae3f;
export const LEATHER = 0x7f5432;
export const DARK_LEATHER = 0x5c3e2a;
export const WOOD = 0x8f6034;
export const CREAM = 0xf1e6cc;
/** Hair that shows under a set's headgear, and the blade of a sword; both only to be changed by a race's `gear`. */
const HAIR = 0x7d4e2b;
const BLADE = 0xc6cfd8;

/** A darker or lighter shade of a colour. */
export const shade = (c: number, f: number): number => {
  const part = (s: number): number => Math.min(255, Math.round(((c >> s) & 255) * f)) << s;
  return part(16) | part(8) | part(0);
};
export const both = (each: (side: 1 | -1) => void): void => {
  each(-1);
  each(1);
};

/** A point set on a body, a claw or a tooth: a cone without the floor that nobody sees. */
export const spike = (r: number, h: number, sides = 4): ConeGeometry => new ConeGeometry(r, h, sides, 1, true);

/** Half a ball, open below: a shoulder cap, a knee plate. */
export const cap = (r: number, h: number, sides = 7): ReturnType<typeof sweep> => sweep([{ at: [0, -h * 0.35, 0], w: r }, { at: [0, h * 0.25, 0], w: r * 0.9 }, { at: [0, h * 0.75, 0], w: r * 0.52 }], { sides, ends: ["open", h * 0.2] });

/** A shoulder plate of `k`'s current frame: a rolled rim in its own colour under a full round cap. */
export function pauldron(k: Kit, r: number, h: number, metal: number, rim: number, sides = 7): void {
  k.add(sweep([{ at: [0, -h * 0.46, 0], w: r * 1.05 }, { at: [0, -h * 0.16, 0], w: r * 1.07 }, { at: [0, h * 0.34, 0], w: r * 0.88 }, { at: [0, h * 0.78, 0], w: r * 0.5 }], { sides, ends: ["open", h * 0.18] }), (_x, y) => (y < -h * 0.16 ? rim : metal), { shine: 0.85, crisp: true });
}

/**
 * The owner's pennon on a shaft: forked, `high` at the shaft with its upper edge at `y`, streaming back and across the
 * figure so that it is seen from the front, the side and above.
 */
export function pennon(k: Kit, y: number, long: number, high: number, colour: number, folds = 2): void {
  const at = (t: number, v: number): V3 => {
    const wave = Math.sin(t * 5.2) * 0.016;
    return [long * t * 0.72 + wave * 0.7, y - high * v - long * t * 0.1, -0.008 - long * t * 0.68 + wave];
  };
  const row = (end: number, v0: number, v1: number): V3[] => Array.from({ length: folds + 2 }, (_, i) => { const t = i / (folds + 1); return at(t * end, v0 + (v1 - v0) * t); });
  k.add(sheet([row(1, 0, 0.13), row(0.7, 0.5, 0.5), row(1, 1, 0.87)], 0), shade(colour, 1.3));
}

/** Where a race's joints are, in tiles. The left side is +x. */
export interface Measures {
  /** Size against a human: gear is drawn this much larger. */
  unit: number;
  hip: { x: number; y: number };
  thigh: number;
  shin: number;
  shoulder: { x: number; y: number; z?: number };
  upper: number;
  fore: number;
  /** The middle of the head and half its width. */
  head: { y: number; z: number; r: number };
  chest: { y: number; w: number; h: number };
  waist: { y: number; w: number; h: number };
  /** How thick arms and legs are against a human's. */
  arm: number;
  leg: number;
  /** A bent back: how far the chest stands forward, and with it what a set puts there. Give `shoulder.z` the same. */
  lean?: number;
}

/** What headgear hides: nothing, the hair (a hood), or hair, neck and brows (a helmet). */
export type Covered = "none" | "hair" | "helmet";

/** The colours of the clothes. */
export interface Dress {
  tunic: number;
  sleeve: number;
  cuff: number;
  legs: number;
  boots: number;
  belt: number;
}

/** What a set needs to know of the body it is put on. */
export interface Fit {
  m: Measures;
  banner: number;
  handR: V3;
  handL: V3;
  dress: Dress;
  skin: number;
  /** From the left hand to its elbow, as the left hand's things are drawn: a shield is strapped along it. */
  foreL: V3;
  /** From the right hand to the left one, as the weapon is drawn: the line of a shaft in both hands. */
  shaft: V3;
  /** The trunk turns less than the shoulders: a group with this `ry` lies on the trunk instead. */
  trunk: number;
  /** Whether the left hand holds the weapon too. */
  twoHands: boolean;
}

/** What a race makes its kit of: colours in place of the common ones. Their lighter and darker shades follow. */
export interface Gear {
  steel?: number;
  darkSteel?: number;
  mail?: number;
  blade?: number;
  gold?: number;
  leather?: number;
  darkLeather?: number;
  wood?: number;
  cream?: number;
  /** Hair that shows under a cap. */
  hair?: number;
  /** How much its metal reflects against polished steel; 1 if left out. */
  shine?: number;
}

export interface Race {
  m: Measures;
  skin: number;
  /** Colours a set may leave to the race. */
  cloth: Pick<Dress, "legs" | "boots" | "belt">;
  /** The head without headgear. It leaves out what `covered` hides, for the triangles. */
  head(k: Kit, m: Measures, covered: Covered): void;
  /** The trunk, from the neck to the hem. */
  trunk(k: Kit, m: Measures, dress: Dress, mounted: boolean): void;
  hand(k: Kit, m: Measures, at: V3, from: V3): void;
  /** From the knee down; the ankle is `m.unit` × 0.04 over the ground. */
  foot(k: Kit, m: Measures, ankle: V3, knee: V3, dress: Dress, mounted: boolean): void;
  /** Tail, wings and more arms; they hang on the chest. `twist` is how far the set turns the shoulders. */
  extra?(k: Kit, m: Measures, dress: Dress, twist: number): void;
  gear?: Gear;
  /** A finer body (docs/art/models-3d.md): corners round its limbs, cross-sections along them, and the pattern of its sleeves. */
  fine?: { sides: number; rings: number; /** How far every second row of its mail stands out. */ relief?: number; sleeve(colour: number): Paint };
  /** The markings of its coat, where arms and thighs are bare. */
  coat?: Paint;
  /** What it wears whatever the set says: bare arms, for one. */
  wears?: Partial<Dress>;
  /** How it gets along when a set would march. */
  walk?: Gait["walk"];
  /** What its troops do before their blow, and where a breath comes from. */
  before?: Pick<Gait, "before" | "mouths">;
  /** Its own pieces in a set, by the set's name: headgear that leaves room for horns, a curved blade. */
  own?: Readonly<Record<string, Partial<EquipmentSet>>>;
}

export interface EquipmentSet {
  gait: Gait;
  /** Hands, from the shoulder in arm lengths; where the elbow points. `twist` turns the shoulders: less than 0 brings the left one forward. */
  stance: { twist?: number; handR: V3; handL: V3; /** The left hand on the shaft: from the right hand, in arm lengths. A body whose arm is too short for it uses `handL`. */ onShaft?: V3; elbowR: V3; elbowL: V3; /** How far each foot stands forward, in tiles. */ feet: { left: number; right: number } };
  dress(banner: number, skin: number): Partial<Dress>;
  covers: Covered;
  /** Wears shoulder pieces: the round ends of the arms under them are left out. */
  shoulders?: boolean;
  head?(k: Kit, f: Fit): void;
  /** Over the trunk; turns with it. */
  chest?(k: Kit, f: Fit): void;
  /** Clothes down to the feet: the thighs and the hem of the trunk under them are left out. */
  robe?: boolean;
  /** The robe reaches the ground: of the lower leg only what shows below it is drawn. */
  long?: boolean;
  /** Wide sleeves, open at the hand. */
  wide?: boolean;
  /** Round the hip, once for each leg; moves with it. */
  leg?(k: Kit, f: Fit, side: 1 | -1): void;
  /** In the right hand; a part of its own that turns about the grip. */
  weapon?(k: Kit, f: Fit): void;
  /** On the left hand: a shield, a bow. */
  left?(k: Kit, f: Fit): void;
}

/** The set `name` as `race` wears it. */
export function outfit(race: Race, name: string, set: EquipmentSet): EquipmentSet {
  const whole = { ...set, ...race.own?.[name] };
  if (race.before) whole.gait = { ...whole.gait, ...race.before };
  return race.walk && whole.gait.walk === "march" ? { ...whole, gait: { ...whole.gait, walk: race.walk } } : whole;
}

/** Changes the common materials, and shades of them, to what the race uses; all other colours stay. */
function materials(gear: Gear, banner: number): (c: number) => number {
  const all: readonly (readonly [number, number | undefined])[] = [[STEEL, gear.steel], [DARK_STEEL, gear.darkSteel], [MAIL, gear.mail], [BLADE, gear.blade], [GOLD, gear.gold], [LEATHER, gear.leather], [DARK_LEATHER, gear.darkLeather], [WOOD, gear.wood], [CREAM, gear.cream], [HAIR, gear.hair]];
  const pairs = all.filter((p): p is readonly [number, number] => p[1] !== undefined);
  const known = new Map<number, number>([[banner, banner], ...pairs]);
  const same = (a: number, b: number): boolean => [16, 8, 0].every((s) => Math.abs(((a >> s) & 255) - ((b >> s) & 255)) <= 1);
  return (c) => {
    let to = known.get(c);
    if (to === undefined) {
      const share = (of: number): number => ((c >> 8) & 255) / ((of >> 8) & 255);
      const pair = pairs.find(([from]) => share(from) > 0.4 && share(from) < 1.6 && !same(c, shade(banner, share(banner))) && same(c, shade(from, share(from))));
      to = pair ? shade(pair[1], share(pair[0])) : c;
      known.set(c, to);
    }
    return to;
  };
}

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** A limb from `a` to `b`: (place along it, half width) pairs. */
export function limb(k: Kit, a: V3, b: V3, widths: readonly (readonly [number, number])[], colour: Paint, shine = 0, sides = 7, round = false): void {
  const rings: Ring[] = widths.map(([t, w]) => ({ at: lerp(a, b, t), w }));
  // The end at the body is inside it; the other one shows when the joint bends.
  k.add(sweep(rings, { sides, ends: [round ? widths[0]![1] * 0.45 : "open", widths[widths.length - 1]![1] * 0.5] }), colour, { shine });
}

/** One arm with its hand and what it holds: one form from the shoulder to the wrist, soft at the elbow. */
function arm(k: Kit, race: Race, dress: Dress, metal: { sleeve: number; cuff: number }, side: 1 | -1, target: V3, hint: V3, sides: number, round: boolean, set: EquipmentSet, mounted: boolean, hold: (hand: V3) => void): void {
  const { m } = race;
  const shoulder: V3 = [side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0];
  const { mid, end } = elbow(shoulder, target, m.upper, m.fore, hint);
  const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * m.arm });
  const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * m.arm });
  // The way from the upper arm to the lower one, through the elbow.
  const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / m.upper + (end[i]! - mid[i]!) / m.fore);
  const size = Math.hypot(...way) || 1;
  const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * m.arm);
  /** How far down the lower arm a point is. */
  const past = (x: number, y: number, z: number): number => ((x - mid[0]) * (end[0] - mid[0]) + (y - mid[1]) * (end[1] - mid[1]) + (z - mid[2]) * (end[2] - mid[2])) / (m.fore * m.fore);
  k.part(side > 0 ? "armL" : "armR", shoulder, () => {
    k.part(side > 0 ? "foreL" : "foreR", mid, () => {
      const top = mounted ? [up(-0.12, 0.036), up(0.84, 0.031)] : [up(-0.16, 0.029), up(0.2, 0.0385), up(0.86, 0.03)];
      const bare = race.coat !== undefined && dress.sleeve === race.skin && dress.cuff === race.skin;
      const start = round ? 0.014 * m.arm : "open";
      k.soft(bent, () => {
        if (race.fine && !set.wide && metal.sleeve !== metal.cuff) {
          const { sides: n, rings, relief = 0, sleeve } = race.fine;
          k.add(sweep(smooth([...top, down(0.24, 0.03)], rings).map((g, i) => ({ ...g, w: g.w * (1 + (i % 2 ? relief : -relief)), h: g.h! * (1 + (i % 2 ? relief : -relief)) })), { sides: n, ends: [start, "open"] }), sleeve(dress.sleeve), { shine: metal.sleeve, crisp: true });
          // A forearm plate with rolled edges, and a cup over the elbow.
          k.add(sweep([[0.16, 0.0355], [0.2, 0.0375], [0.24, 0.0345], [0.5, 0.0325], [0.8, 0.026], [0.85, 0.0295], [0.89, 0.027]].map(([t, w]) => down(t!, w!)), { sides: n, ends: ["open", "open"] }), (x, y, z) => { const t = past(x, y, z); return t < 0.21 || t > 0.81 ? GOLD : dress.cuff; }, { shine: metal.cuff, crisp: true });
          k.add(new SphereGeometry(0.036 * m.arm, Math.round(n * 0.67), Math.round(n * 0.42)), dress.cuff, { x: mid[0], y: mid[1], z: mid[2], shine: metal.cuff });
        } else if (set.wide) k.add(sweep([...top, down(0.14, 0.033), down(0.88, 0.054)], { sides, ends: [start, -0.03 * m.arm] }), dress.cuff);
        else if (metal.sleeve === metal.cuff) k.add(sweep([...top, down(0.15, 0.0305), ...(mounted ? [] : [down(0.42, 0.0315)]), down(0.82, 0.024)], { sides, ends: [start, "open"] }), bare ? race.coat! : (x, y, z) => (past(x, y, z) > 0.145 ? dress.cuff : dress.sleeve), { shine: metal.sleeve, crisp: !bare });
        else {
          k.add(sweep([...top, down(0.24, 0.03)], { sides, ends: [start, "open"] }), dress.sleeve, { shine: metal.sleeve });
          k.add(sweep([down(0.1, 0.034), down(0.82, 0.026)], { sides, ends: ["open", "open"] }), dress.cuff, { shine: metal.cuff });
        }
      });
      race.hand(k, m, end, mid);
      hold(end);
    });
  });
}

/** How far cloth over the hips goes with the leg on its side: not at all between the legs and at the belt, fully from `over` hip widths outwards. */
export const withLeg = (m: Measures, over = 0.7) => (x: number, y: number): number => Math.min(1, Math.abs(x) / (m.hip.x * over)) * Math.min(1, Math.max(0, (m.waist.y - 0.01 * m.unit - y) / (m.waist.y - m.hip.y + 0.01))) * 0.92;

/** How much of the lower leg there is under a long robe: the rest would come through the cloth in a step. */
const ROBED = 0.3;

function leg(k: Kit, race: Race, dress: Dress, side: 1 | -1, forward: number, set: EquipmentSet, fit: Fit, kit: (build: () => void) => void): void {
  const { m } = race;
  const hip: V3 = [side * m.hip.x, m.hip.y, 0];
  const { mid, end } = elbow(hip, [side * m.hip.x * 1.35, m.hip.y - (m.thigh + m.shin) * 0.985, forward], m.thigh, m.shin, [side * 0.15, 0, 1]);
  k.part(side > 0 ? "legL" : "legR", hip, () => {
    k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
    if (!set.robe) limb(k, hip, mid, race.fine ? [[0.1, 0.036 * m.leg], [0.4, 0.038 * m.leg], [0.75, 0.034 * m.leg], [1.05, 0.031 * m.leg]] : [[0.1, 0.036 * m.leg], [1.05, 0.031 * m.leg]], dress.legs === race.skin ? race.coat ?? race.skin : dress.legs, 0, race.fine?.sides ?? 6);
    kit(() => set.leg?.(k, fit, side));
    k.part(side > 0 ? "shinL" : "shinR", mid, () => race.foot(k, set.long ? { ...m, leg: m.leg * 0.85 } : m, end, set.long ? lerp(end, mid, ROBED) : mid, dress, false));
  });
}

/** A whole soldier. `seat` puts it on a mount: at that height, legs round the saddle. */
export function soldier(k: Kit, race: Race, set: EquipmentSet, banner: number, seat?: { y: number; z: number; spread: number }): void {
  const { m } = race;
  // Under a robe the bare arms do not show.
  const dress: Dress = { tunic: banner, sleeve: banner, cuff: LEATHER, ...race.cloth, ...set.dress(banner, race.skin), ...(set.robe ? {} : race.wears) };
  const gear = race.gear ?? {};
  const dye = materials(gear, banner);
  const kit = (build: () => void): void => void k.dyed(dye, gear.shine ?? 1, build);
  /** The colours as they are; what the race always wears needs no change. */
  const own: Partial<Dress> = { ...race.cloth, ...race.wears };
  const worn = Object.fromEntries(Object.entries(dress).map(([part, c]) => [part, own[part as keyof Dress] === c ? c : dye(c)])) as unknown as Dress;
  const shineOf = (c: number): number => (c === MAIL ? 0.4 : c === STEEL ? 0.85 : 0) * (gear.shine ?? 1);
  const metal = { sleeve: shineOf(dress.sleeve), cuff: shineOf(dress.cuff) };
  const reach = m.upper + m.fore;
  const twist = set.stance.twist ?? 0;
  const sides = seat ? 6 : 7;
  /** Turns a point about the y axis. */
  const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];
  // The upper body is built untwisted in a turned frame, so the hands' places are turned back into it.
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, set.stance.handR), L: target(1, set.stance.handL) };
  const hintL = turned(set.stance.elbowL, -twist);
  const bend = (hand: V3): ReturnType<typeof elbow> => elbow([m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0], hand, m.upper, m.fore, hintL);
  /** From one point to another as something held is drawn: turned with the figure, on a human's scale. */
  const seen = (from: V3, to: V3): V3 => turned([(to[0] - from[0]) / m.unit, (to[1] - from[1]) / m.unit, (to[2] - from[2]) / m.unit], twist);
  let twoHands = false;
  if (set.stance.onShaft) {
    const [sx, sy, sz] = set.stance.onShaft;
    /** The left hand's place on the shaft, `near` of the way; `tip` leans the shaft forward. */
    const shaft = (right: V3, near: number, tip = 0): V3 => {
      const [dx, dy, dz] = turned([sx, sy, sz + tip], -twist);
      return [right[0] + dx * reach * near, right[1] + dy * reach * near, right[2] + dz * reach * near];
    };
    const within = (at: V3): boolean => Math.hypot(at[0] - m.shoulder.x, at[1] - m.shoulder.y, at[2] - (m.shoulder.z ?? 0)) < reach * 0.99;
    /** Whether a shaft from `a` through `b` stays clear of trunk and head. */
    const clear = (a: V3, b: V3): boolean => {
      const past = (y: number, w: number, h: number, middle: number, turn: number): boolean => {
        const t = (y - a[1]) / (b[1] - a[1]);
        const [x, , z] = turned([a[0] + (b[0] - a[0]) * t, 0, a[2] + (b[2] - a[2]) * t], turn);
        return Math.hypot(x / w, (z - middle) / h) > 1;
      };
      const lean = m.lean ?? 0;
      const room = 0.022 * m.unit;
      return past(m.chest.y, m.chest.w * 1.14 + room, m.chest.h * 1.2 + room, lean, twist * 0.3) && past(m.waist.y, m.waist.w * 1.17 + room, m.waist.h * 1.2 + room, lean * 0.5, twist * 0.3) && past(m.head.y, m.head.r * 1.15 + room, m.head.r * 1.3 + room, m.head.z, twist);
    };
    twoHands = within(shaft(hands.R, 1));
    if (twoHands) hands.L = shaft(hands.R, 1);
    else {
      // Too far for a short arm on a broad body: the hands move as little as they must, the right one inward and forward, the left one down the shaft, which may lean forward.
      const [x, y, z] = set.stance.handR;
      const long = Math.max(0.95, x * x + y * y + z * z);
      let least = Infinity;
      for (let inward = 0; inward < 0.95; inward += 0.05) {
        for (let forward = 0; forward < 0.36; forward += 0.05) {
          const [ax, az] = [x + inward, z + forward];
          const down = long - ax * ax - az * az;
          if (down < 0.01) continue;
          const right = target(-1, [ax, -Math.sqrt(down), az]);
          for (let tip = 0; tip < 0.26; tip += 0.05) {
            for (let near = 1; near > 0.45; near -= 0.05) {
              const at = shaft(right, near, tip);
              const cost = inward + forward + (1 - near) + tip;
              if (cost >= least || !within(at) || !clear(right, at)) continue;
              [least, twoHands, hands.R, hands.L] = [cost, true, right, at];
            }
          }
        }
      }
      // No hold for two hands: the right one carries the shaft upright beside the body.
      for (let out = 0; out < 0.6 && !twoHands; out += 0.05) {
        const right = target(-1, [x - out, -Math.sqrt(Math.max(0.01, long - (x - out) ** 2 - z * z)), z]);
        const over = 0.35 * reach;
        // It swings a little to and fro in a walk.
        if (![-over, 0, over].every((swing) => clear(right, [right[0], right[1] + reach, right[2] + swing]))) continue;
        hands.R = right;
        break;
      }
    }
  }
  const left = bend(hands.L);
  const fit: Fit = { m, banner, handR: hands.R, handL: hands.L, dress, skin: race.skin, foreL: seen(left.end, left.mid), shaft: seen(hands.R, hands.L), trunk: -twist * 0.3, twoHands };
  const held = (hand: V3): { x: number; y: number; z: number; ry: number; s: number } => ({ x: hand[0], y: hand[1], z: hand[2], ry: -twist, s: m.unit });
  const top = (): void => {
    const headParts = (): void => {
      race.head(k, m, set.covers);
      kit(() => set.head?.(k, fit));
    };
    const lean = m.lean ?? 0;
    // Moved forward as a whole, so the places it reads are those of an upright chest.
    kit(() => k.group({ z: lean }, () => set.chest?.(k, lean === 0 ? fit : { ...fit, m: { ...m, shoulder: { ...m.shoulder, z: 0 } } })));
    // The head looks ahead, whatever the shoulders do.
    k.group({ ry: -twist }, () => {
      if (seat) headParts();
      else k.part("head", [0, m.head.y - m.head.r * 1.1, m.head.z * 0.5], headParts);
    });
    arm(k, race, worn, metal, -1, hands.R, turned(set.stance.elbowR, -twist), sides, !set.shoulders, set, seat !== undefined, (hand) => {
      if (set.weapon) k.part("weapon", hand, () => kit(() => k.group(held(hand), () => set.weapon!(k, fit))));
    });
    arm(k, race, worn, metal, 1, hands.L, hintL, sides, !set.shoulders, set, seat !== undefined, (hand) => {
      if (twoHands) k.grip(hand);
      if (set.left) kit(() => k.group(held(hand), () => set.left!(k, fit)));
    });
  };
  const all = (): void => {
    k.part("chest", [0, m.waist.y, 0], () => {
      // The trunk is a soft joint: the hem stays on the hips, the shoulders turn.
      k.soft((_x, y) => (y - m.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => race.trunk(k, m, worn, seat !== undefined || set.robe === true)));
      k.group({ ry: twist }, top);
    });
    race.extra?.(k, m, worn, twist);
  };
  if (seat) {
    k.group({ y: seat.y - m.hip.y, z: seat.z }, () => {
      k.part("rider", [0, m.hip.y, 0], () => {
        both((side) => {
          const hip: V3 = [side * m.hip.x, m.hip.y + 0.01, 0];
          const { mid, end } = elbow(hip, [side * seat.spread, m.hip.y - (m.thigh + m.shin) * 0.72, 0.03], m.thigh, m.shin, [side * 0.5, 0.2, 1]);
          limb(k, hip, mid, [[-0.1, 0.042 * m.leg], [1.05, 0.033 * m.leg]], worn.legs, 0, 6);
          race.foot(k, m, end, mid, worn, true);
        });
        all();
      });
    });
  } else {
    both((side) => leg(k, race, worn, side, side > 0 ? set.stance.feet.left : set.stance.feet.right, set, fit, kit));
    all();
  }
}

/** A plain hand closed round something. */
export function fist(k: Kit, colour: number, size: number, at: V3, sides = 6): void {
  k.add(sweep([{ at: [0, -0.62, 0], w: 0.72 }, { at: [0, 0.05, 0], w: 1 }, { at: [0, 0.66, 0], w: 0.68 }], { sides, ends: [0.32, 0.3] }), colour, { x: at[0], y: at[1], z: at[2], s: size });
}
