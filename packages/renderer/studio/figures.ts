// Pictures of the game's own models: every unit for the panels, summoned creatures for their spells, a warrior of each race.
import { Box3, Group, type Mesh, PerspectiveCamera, Vector2, Vector3 } from "three";
import { BARE, type Entry } from "../src/map3d/catalogue";
import { highModelOf, highRace } from "../src/map3d/high-set";
import { Kit, type ModelGeometry, shape } from "../src/map3d/kit";
import { lookOf } from "../src/map3d/looks";
import { RACE_BODIES } from "../src/map3d/figures";
import { onHead } from "../src/map3d/figures/sets";
import { type EquipmentSet, soldier } from "../src/map3d/figures/soldier";
import { lathe } from "../src/map3d/shapes";
import { build, BUILDINGS } from "./buildings";
import { ITEMS } from "./items";
import { DRAWINGS, frame, GRADE, raise } from "./relief";
import { all, css, glowAt, model, put, type Shot } from "./stage";

const BLUE = 0x3a6fd8;

/** Uses the high-detail model when one exists, falling back to the ordinary entry. */
export function buildUnit(entry: Entry, banner: number): ModelGeometry {
  const look = lookOf(`core:unit/${entry.name}`);
  return (look && highModelOf({ is: "unit", look, banner, base: false })) ?? entry.build(banner);
}

/** The size of a model without its weapon. */
function body({ lit, rig }: ModelGeometry): Box3 {
  const box = new Box3();
  const parts = lit.getAttribute("aRig");
  if (!parts || !rig) return box;
  const held = new Set(rig.joints.flatMap((j, i) => (["weapon", "string", "arrow", "spark"].includes(j.name) ? [i] : [])));
  const [position, p] = [lit.getAttribute("position"), new Vector3()];
  for (let i = 0; i < position.count; i++) if (!held.has(Math.round(parts.getX(i)))) box.expandByPoint(p.fromBufferAttribute(position, i));
  return box;
}

/** These carry a long shaft, and its tip may leave the picture: the bearer stays large. */
const LANCES = /-(spearmen|halberdiers|pikemen|cavalry)$|^(starwardens|paladins|death-knights|dire-riders)$/;

/** A long weapon, a wing or a tail out of the picture, or a creature lost in it: then the camera moves until all of it fills the frame. */
function fitted(shot: Shot): Shot {
  const eye = new Vector3(...shot.from).normalize();
  const camera = new PerspectiveCamera(shot.lens, 1, 0.05, 400);
  let [far, to] = [new Vector3(...shot.from).length(), new Vector3()];
  const p = new Vector3();
  shot.subject.updateMatrixWorld(true);
  for (let turn = 0; turn < 6; turn++) {
    camera.position.copy(to).addScaledVector(eye, far);
    camera.lookAt(to);
    camera.updateMatrixWorld(true);
    const [low, high] = [new Vector2(9, 9), new Vector2(-9, -9)];
    shot.subject.traverse((o) => {
      const at = (o as Mesh).geometry?.getAttribute("position");
      if (!at) return;
      for (let i = 0; i < at.count; i++) {
        p.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld).project(camera);
        low.min(p as unknown as Vector2);
        high.max(p as unknown as Vector2);
      }
    });
    const size = Math.max(high.x - low.x, high.y - low.y) / 2;
    if (turn === 0 && Math.min(low.x, low.y) > -1.015 && Math.max(high.x, high.y) < 1.015 && size > 0.8) return shot;
    const half = far * Math.tan(((shot.lens ?? 24) * Math.PI) / 360);
    const [right, up] = [new Vector3().setFromMatrixColumn(camera.matrixWorld, 0), new Vector3().setFromMatrixColumn(camera.matrixWorld, 1)];
    to = to.clone().addScaledVector(right, ((low.x + high.x) / 2) * half).addScaledVector(up, ((low.y + high.y) / 2) * half);
    far *= size / 0.965;
  }
  return { ...shot, to: to.toArray(), from: to.clone().addScaledVector(eye, far).toArray(), reach: Math.max(shot.reach ?? 0, far * Math.tan(((shot.lens ?? 24) * Math.PI) / 360) * 1.4) };
}

/** A unit from the front right, filling the picture; see-through behind. */
export function unitShot(entry: Entry, size = 176): Shot {
  const built = buildUnit(entry, BLUE);
  const m = model(built);
  const whole = new Box3().setFromObject(m);
  // A long spear must not make its bearer small: the body fills the picture, and the shaft may leave it.
  const box = body(built);
  if (box.isEmpty() || entry.name === "magic-spirit") box.copy(whole);
  // A pike is three times as long as its man.
  const spare = whole.getSize(new Vector3()).multiplyScalar(entry.name.endsWith("-pikemen") ? 0.5 : 0.76);
  const now = box.getSize(new Vector3());
  if (now.y < spare.y) box.max.y = box.min.y + spare.y;
  const [middle, extent] = [box.getCenter(new Vector3()), box.getSize(new Vector3())];
  const turn = -0.55;
  // As seen from the camera: how wide it is after the turn.
  const wide = extent.x * Math.cos(turn) + extent.z * Math.abs(Math.sin(turn));
  const span = Math.max(wide * 0.94, extent.y + extent.z * 0.2) * 1.08;
  const lens = 20;
  const far = span / 2 / Math.tan((lens * Math.PI) / 360) + extent.z * 0.4;
  put(m, { at: [-middle.x, -middle.y, -middle.z] });
  const stage = put(new Group().add(m), { turn: [0, turn + 0.0, 0] });
  const shot: Shot = { subject: all(stage), size: [size, size], from: [0, far * 0.2, far * 0.98], to: [0, 0, 0], lens, reach: span * 0.75, key: { power: 3.1, at: [-0.9, 1.3, 1.4] }, rims: [0xcfe2ff, 0xffe2b8], rim: 2.2, fill: 0.2, room: 0.45, exposure: 0.98, grade: "saturate(1.18) contrast(1.06)" };
  return LANCES.test(entry.name) ? shot : fitted(shot);
}

/** The head and shoulders of a model before a panel in a frame. */
function inFrame(m: Group, rim: number, panel: number, round: boolean, { part = 0.62, size = 128, turn = -0.42, whole = false, side = 0, zoom = 1 } = {}): Shot {
  const box = new Box3().setFromObject(m);
  const extent = box.getSize(new Vector3());
  const middle = box.getCenter(new Vector3());
  let span = Math.max(extent.y * part, Math.min(extent.x, extent.y * 1.4) * 0.62);
  if (whole) span = Math.max(extent.y, extent.x * 0.98) * 1.04;
  const scale = (38 / span) * zoom;
  const holder = put(new Group().add(put(m, { at: [-middle.x, whole ? -middle.y : -(box.max.y - span * 0.52), -middle.z] })), { at: [side, whole ? 0 : -1, 4], turn: [whole ? 0.24 : 0.12, turn, 0], size: scale });
  // The lower end is hidden by the frame: the picture is cut to it.
  const edge = put(frame(rim, panel, round), { at: [-24, -24, 0] });
  return {
    subject: all(holder), size: [size, size], from: [0, 0, 196], to: [0, 0, 0], lens: 14, reach: 34,
    key: { power: 3.1, at: [-1, 1.35, 1.35] }, rims: [0xffffff, 0xffffff], rim: 1.3, fill: 0.12, room: 0.35, exposure: 0.95, grade: GRADE,
    under: { subject: all(edge), clip: round ? "round" : "tile" },
  };
}

/** Long beasts carry the head low and far ahead of the body: these show the whole front, turned to the eye. */
const LONG: Record<string, { whole?: boolean; turn?: number; part?: number; side?: number; zoom?: number }> = {
  "battle-bears": { whole: true, turn: -0.6 }, behemoth: { whole: true, turn: -0.5 }, gorgons: { whole: true, turn: -0.55 }, "hell-hounds": { whole: true, turn: -0.55 },
  "death-knights": { whole: true, turn: -0.45, zoom: 1.5 }, angel: { whole: true, turn: -0.3, zoom: 1.2 }, "seraph": { whole: true, turn: -0.3, zoom: 1.2 }, nagas: { whole: true, turn: -0.4, zoom: 1.2 }, "giant-spiders": { whole: true, turn: -0.45 }, "phantom-beast": { whole: true, turn: -0.55 }, "air-elemental": { whole: true, turn: -0.35 },
};
/** Blue and see-through before a blue panel: a darker one behind these. */
const DEEP: Record<string, number> = { "phantom-beast": 0x122a5c, "phantom-warriors": 0x122a5c, "air-elemental": 0x122a5c };
export async function summonShot(spell: string, entry: Entry): Promise<Shot> {
  const { rim, panel } = raise(await DRAWINGS.get(`spells/${spell}`)!());
  return inFrame(model(buildUnit(entry, BLUE)), rim, DEEP[spell] ?? panel, false, LONG[spell]);
}

const FIELDS: Record<string, number> = { clansfolk: 0x8a4a2a, beastborn: 0x7a6238, "dark-elves": 0x4a3878, drakes: 0x8a2a2a, dwarves: 0x6a5a50, gnashers: 0x7a6420, halflings: 0x4a7a34, "high-elves": 0x2f6a7a, "human": 0x34509a, mantids: 0x6a3a30, reptilians: 0x2a6a4a, steppefolk: 0xa8743a, orcs: 0x3f5a2a, trolls: 0x4a5a50 };
/** Heads that need more room than the others: a long snout, a wide mop of hair. */
const HEADS: Record<string, { part: number; turn: number; side?: number }> = { reptilians: { part: 0.52, turn: -0.2, side: 4 }, halflings: { part: 0.55, turn: -0.35 }, dwarves: { part: 0.52, turn: -0.35 } };
export const RACES = Object.keys(RACE_BODIES);
export function raceShot(race: string, entry: Entry): Shot {
  const body = highRace(race);
  let built: ModelGeometry;
  if (body) {
    const k = new Kit(BARE.gait);
    soldier(k, body, BARE, 0x8a2f2f);
    built = k.build();
  } else {
    built = entry.build(0x8a2f2f);
  }
  return inFrame(model(built), 0xd8b45a, FIELDS[race] ?? 0x505a68, true, HEADS[race] ?? { part: 0.46, turn: -0.35 });
}

/** The shadow on the ground runs out before the right edge: cut off there, it is a hard line on the land behind the city. */
function fadeShadow(c: CanvasRenderingContext2D, w: number, h: number): void {
  const picture = c.getImageData(0, 0, w, h);
  const wide = Math.round(w * 0.3);
  for (let y = 0; y < h; y++) for (let x = w - wide; x < w; x++) {
    const i = (y * w + x) * 4 + 3;
    // What is thinner than this is shadow, not building.
    if (picture.data[i]! < 90) picture.data[i]! *= ((w - 1 - x) / wide) ** 1.5;
  }
  c.putImageData(picture, 0, 0);
}

/** A building on clear ground, for the building book. */
export function spriteShot(make: (k: Kit) => void, across = 1.42): Shot {
  const [ground, rise] = [0.1, 0.17];
  const m = put(model(build(make)), { turn: [0, -0.42, 0] });
  const lens = 9;
  const far = across / 2 / Math.tan((lens * Math.PI) / 360);
  return { subject: all(m), size: [224, 224], from: [0, across * (0.5 - ground) + far * rise, far], to: [0, across * (0.5 - ground), 0], lens, reach: 1.1, key: { power: 3, at: [-1.1, 1.3, 1.2] }, rims: [0xcfe2ff, 0xffe2b8], rim: 1.1, fill: 0.2, room: 0.42, grade: "saturate(1.2) contrast(1.07)", floor: 0.3, before: fadeShadow };
}
const PANELS: readonly [RegExp, number][] = [[/shrine|temple|parthenon|cathedral|oracle/, 0x3a6a9a], [/wizard|alchem|sage|library|university|fantastic/, 0x5a3a8a], [/animist|forest|farm|granary|sawmill/, 0x4a7a34], [/ship|maritime/, 0x2a6a8a], [/bank|merch|market|trade/, 0x9a6a24], [/housing/, 0x4a7a9a]];
export function buildingIcon(id: string, make: (k: Kit) => void): Shot {
  const panel = PANELS.find(([r]) => r.test(id))?.[1] ?? 0x7a4a34;
  return inFrame(model(build(make)), 0xc8a860, panel, false, { whole: true, turn: -0.45 });
}

export function itemShot(id: string): Shot {
  const item = ITEMS[id]!;
  const g = put(item.build(), { turn: item.turn ?? [0, 0.3, 0] });
  return {
    subject: all(g), size: [144, 144], from: [0, 0.6, 8.4], to: [0, -0.02, 0], lens: 15.5, reach: 1.6, key: { power: 3, at: [-1, 1.2, 1.5] }, rims: [0xffffff, item.glow], rim: 2.6, fill: 0.2, room: 0.65, grade: "saturate(1.15) contrast(1.06)",
    behind: (c, w, h) => glowAt(c, w / 2, h / 2, w * 0.5, css(item.glow), 0.42),
  };
}

const tool = (head: (k: Kit) => void): EquipmentSet["weapon"] => (k) => { k.add(shape.cylinder(0.011, 0.011, 0.5, 7), 0x8a5a30, { y: 0.06 }); head(k); };
const PEOPLE: Record<string, [string, number, Partial<EquipmentSet>]> = {
  farmer: ["human", 0x4f8a3a, { covers: "hair", head: (k, f) => onHead(k, f, () => { k.add(lathe([[0.15, 0.03], [0.08, 0.055], [0.066, 0.1], [0.03, 0.12]], 18), 0xe0b858).add(lathe([[0.083, 0.052], [0.08, 0.07]], 18, { ends: ["open", "open"] }), 0xb03a2a); k.add(shape.ball(0.072), 0x7d4e2b, { y: 0.0, z: -0.018 }); }), weapon: tool((k) => { for (const x of [-0.035, 0, 0.035]) k.add(shape.cylinder(0.005, 0.005, 0.12, 5), 0xa8b0ba, { x, y: 0.38, shine: 0.7 }); k.add(shape.box(0.08, 0.01, 0.01), 0xa8b0ba, { y: 0.32, shine: 0.7 }); }) }],
  worker: ["dwarves", 0xa8683a, { weapon: tool((k) => k.add(shape.box(0.07, 0.07, 0.13), 0x8a94a0, { y: 0.3, shine: 0.7 })) }],
  rebel: ["clansfolk", 0xb0302a, { weapon: tool((k) => { k.add(lathe([[0.02, 0.28], [0.036, 0.36]], 10), 0x4a3020); for (const [x, h, c] of [[0, 0.2, 0xff8a1a], [0.02, 0.13, 0xffd84a], [-0.02, 0.14, 0xff5a14]] as const) k.add(lathe([[0.02, 0.34], [0.045, 0.34 + h * 0.3], [0.002, 0.34 + h]], 9), c, { x, z: 0.015, glow: true }); }) }],
};
export function citizen(kind: string): Group {
  const [race, colour, extra] = PEOPLE[kind]!;
  const k = new Kit({ walk: "march", strike: "slash" });
  soldier(k, highRace(race) ?? RACE_BODIES[race]!, { gait: { walk: "march", strike: "slash" }, stance: { handR: [-0.45, -0.62, 0.5], handL: [0.35, -0.85, 0.25], elbowR: [-0.8, -0.2, -0.8], elbowL: [0.8, 0, -0.8], feet: { left: 0.02, right: -0.02 } }, dress: () => ({}), covers: "none", ...extra }, colour);
  return model(k.build());
}
export { BUILDINGS, ITEMS };
