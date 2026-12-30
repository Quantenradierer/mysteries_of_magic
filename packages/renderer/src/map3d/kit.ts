// A small builder for models made of simple shapes: every part is baked into one geometry with vertex colours,
// so a model is one draw call for its lit parts and at most one more for its glowing parts.
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  IcosahedronGeometry,
  Matrix4,
  OctahedronGeometry,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bakeShade } from "./bake";
import type { Gait, Joint, Leg, PartName, Rig } from "./rig";

export interface Placed {
  x?: number;
  y?: number;
  z?: number;
  /** Turns about the axes, in radians. */
  rx?: number;
  ry?: number;
  rz?: number;
  /** Scale: one number, or one per axis. */
  s?: number | readonly [number, number, number];
  /** Faceted instead of smooth. */
  facet?: boolean;
  /** Shines in its own colour. */
  glow?: boolean;
  /** How much it reflects, 0 (cloth) to 1 (polished steel). Finished models only. */
  shine?: number;
  /** How much sunlight comes through a thin surface to its shaded side, 0 to 1: feathers, fine cloth. It does not shine then. */
  thin?: number;
  /** One paint for each triangle instead of each corner: bands get a sharp edge. */
  crisp?: boolean;
  /** How solid this shape of a ghost is, in place of what the ghost says; other models are always solid. */
  solid?: number;
}

/** How solid a ghost is, 0 (not there) to 1, everywhere or at each point of the standing model. */
export type Solid = number | ((x: number, y: number, z: number) => number);

/** A colour, or one for each point of a shape (in the shape's own coordinates, before it is placed). */
export type Paint = number | ((x: number, y: number, z: number, normal: Vector3) => number);

export interface ModelGeometry {
  lit: BufferGeometry;
  glow: BufferGeometry | undefined;
  /** The joints of a finished model; a stand-in has none. */
  rig?: Rig;
}

export const shape = {
  box: (x: number, y: number, z: number): BufferGeometry => new BoxGeometry(x, y, z),
  cylinder: (top: number, bottom: number, height: number, sides = 10): BufferGeometry => new CylinderGeometry(top, bottom, height, sides),
  cone: (radius: number, height: number, sides = 10): BufferGeometry => new ConeGeometry(radius, height, sides),
  ball: (radius: number, detail = 10): BufferGeometry => new SphereGeometry(radius, detail, Math.max(5, Math.round(detail * 0.7))),
  rock: (radius: number, detail = 0): BufferGeometry => new IcosahedronGeometry(radius, detail),
  /** The cheapest ball, 8 triangles: an eye, a bead. */
  gem: (radius: number): BufferGeometry => new OctahedronGeometry(radius),
  ring: (radius: number, tube: number, arc = Math.PI * 2): BufferGeometry => new TorusGeometry(radius, tube, 5, 20, arc),
};

/** How strongly a point follows its part: 0 stays with the part it hangs on, 1 moves fully. Soft joints fade between. */
export type Bend = (x: number, y: number, z: number) => number;

interface OpenPart {
  index: number;
  parent: number;
  bend?: { weight: Bend; inverse: Matrix4 };
}

export class Kit {
  private readonly lit: BufferGeometry[] = [];
  private readonly glow: BufferGeometry[] = [];
  private readonly frames: Matrix4[] = [new Matrix4()];
  private readonly joints: Joint[] = [];
  private readonly parts: OpenPart[] = [{ index: 0, parent: 0 }];
  private second: readonly [number, number, number] | undefined;
  private readonly legs: Leg[] = [];
  private dye: { colour: (c: number) => number; shine: number } | undefined;

  /** With a `gait` the kit builds a finished model: named parts, reflections and baked shade. Without one, a stand-in. `ghost` makes it see-through. */
  constructor(private readonly gait?: Gait, private readonly ghost?: Solid) {
    if (gait) this.joints.push({ name: "body", parent: 0, pivot: [0, 0, 0] });
  }

  private static matrix(at: Placed): Matrix4 {
    const s = at.s ?? 1;
    const scale = typeof s === "number" ? new Vector3(s, s, s) : new Vector3(...s);
    return new Matrix4().compose(new Vector3(at.x ?? 0, at.y ?? 0, at.z ?? 0), new Quaternion().setFromEuler(new Euler(at.rx ?? 0, at.ry ?? 0, at.rz ?? 0)), scale);
  }

  private get frame(): Matrix4 {
    return this.frames[this.frames.length - 1]!;
  }

  /** Adds a shape. The geometry is taken over and must not be used again. */
  add(geometry: BufferGeometry, colour: Paint, at: Placed = {}): this {
    let g = geometry;
    if (g.index) {
      const flat = g.toNonIndexed();
      g.dispose();
      g = flat;
    }
    const count = g.getAttribute("position").count;
    const colours = new Float32Array(count * 3);
    const dyed = this.dye?.colour ?? ((v: number): number => v);
    const c = new Color(typeof colour === "number" ? dyed(colour) : 0);
    const [p, n] = [new Vector3(), new Vector3()];
    for (let i = 0; i < count; i++) {
      if (typeof colour === "function") {
        const position = g.getAttribute("position");
        p.fromBufferAttribute(position, i);
        if (at.crisp) p.set(0, 0, 0);
        for (let j = i - (i % 3); at.crisp && j < i - (i % 3) + 3; j++) p.add(n.fromBufferAttribute(position, j).divideScalar(3));
        c.set(dyed(colour(p.x, p.y, p.z, n.fromBufferAttribute(g.getAttribute("normal"), i))));
      }
      colours.set([c.r, c.g, c.b], i * 3);
    }
    g.applyMatrix4(Kit.matrix(at).premultiply(this.frame));
    if (at.facet) g.computeVertexNormals();
    g.deleteAttribute("uv");
    g.setAttribute("color", this.ghost === undefined || at.glow ? new BufferAttribute(colours, 3) : this.veiled(g, colours, at.solid ?? this.ghost));
    if (this.gait) {
      const gloss = at.thin ? -Math.min(1, at.thin) : Math.min(1, (at.shine ?? 0) * (this.dye?.shine ?? 1));
      // Per vertex: its part, the part that one hangs on, how far it follows its part, and its shine (less than 0: how
      // much light it lets through).
      const { index, parent, bend } = this.parts[this.parts.length - 1]!;
      const rig = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) {
        if (bend) p.fromBufferAttribute(g.getAttribute("position"), i).applyMatrix4(bend.inverse);
        rig.set([index, parent, bend ? Math.min(1, Math.max(0, bend.weight(p.x, p.y, p.z))) : 1, gloss], i * 4);
      }
      g.setAttribute("aRig", new BufferAttribute(rig, 4));
    }
    (at.glow ? this.glow : this.lit).push(g);
    return this;
  }

  /** Colours with a fourth value: how solid each corner of a ghost is. */
  private veiled(g: BufferGeometry, colours: Float32Array, solid: Solid): BufferAttribute {
    const position = g.getAttribute("position");
    const out = new Float32Array(position.count * 4);
    for (let i = 0; i < position.count; i++) {
      const s = typeof solid === "number" ? solid : solid(position.getX(i), position.getY(i), position.getZ(i));
      out.set([colours[i * 3]!, colours[i * 3 + 1]!, colours[i * 3 + 2]!, Math.min(1, Math.max(0, s))], i * 4);
    }
    return new BufferAttribute(out, 4);
  }

  /** Runs `build` with everything it adds placed at `at`. */
  group(at: Placed, build: () => void): this {
    this.frames.push(Kit.matrix(at).premultiply(this.frame));
    build();
    this.frames.pop();
    return this;
  }

  /**
   * Runs `build` with everything it adds belonging to the moving part `name`, which turns about `pivot`. A part opened
   * inside another hangs on it. A stand-in (no gait) ignores parts.
   */
  part(name: PartName, pivot: readonly [number, number, number], build: () => void): this {
    if (!this.gait) {
      build();
      return this;
    }
    if (this.joints.some((j) => j.name === name)) throw new Error(`part ${name} is built twice`);
    const parent = this.parts[this.parts.length - 1]!.index;
    const at = new Vector3(...pivot).applyMatrix4(this.frame);
    this.joints.push({ name, parent, pivot: [at.x, at.y, at.z] });
    this.parts.push({ index: this.joints.length - 1, parent });
    build();
    this.parts.pop();
    return this;
  }

  /** The left hand holds the weapon at this point as well: `poseMatrices` keeps it there, whatever the right arm does. */
  grip(point: readonly [number, number, number]): this {
    const at = new Vector3(...point).applyMatrix4(this.frame);
    this.second = [at.x, at.y, at.z];
    return this;
  }

  /** Notes where a leg of a walking figure stands, for `Gait.legs`. */
  stand(name: Leg["name"], ...points: readonly (readonly [number, number, number])[]): this {
    const [hip, knee, ankle] = points.map((p) => new Vector3(...p).applyMatrix4(this.frame)).map(({ y, z }) => [y, z] as const);
    this.legs.push({ name, hip: hip!, knee: knee!, ankle: ankle! });
    return this;
  }

  /** Runs `build` with every colour it uses changed by `colour`, and what it reflects multiplied by `shine`. */
  dyed(colour: (c: number) => number, shine: number, build: () => void): this {
    const was = this.dye;
    this.dye = { colour, shine };
    build();
    this.dye = was;
    return this;
  }

  /** A soft joint: what `build` adds follows the open part only as far as `bend` says (in the coordinates of this frame). */
  soft(bend: Bend, build: () => void): this {
    this.parts.push({ ...this.parts[this.parts.length - 1]!, bend: { weight: bend, inverse: this.frame.clone().invert() } });
    build();
    this.parts.pop();
    return this;
  }

  /** Like `soft`, for the part `name` that is built already: cloth that hangs on the body and goes with a leg. Without that part, a plain `build`. */
  follow(name: PartName, bend: Bend, build: () => void): this {
    const index = this.joints.findIndex((j) => j.name === name);
    if (index < 0) return build(), this;
    this.parts.push({ index, parent: this.joints[index]!.parent, bend: { weight: bend, inverse: this.frame.clone().invert() } });
    build();
    this.parts.pop();
    return this;
  }

  build(): ModelGeometry {
    const merge = (parts: BufferGeometry[]): BufferGeometry | undefined => {
      if (parts.length === 0) return undefined;
      const whole = mergeGeometries(parts);
      for (const p of parts) p.dispose();
      return whole;
    };
    const glow = merge(this.glow);
    const lit = merge(this.lit);
    if (!lit) throw new Error("a model needs at least one lit part");
    if (!this.gait) return { lit, glow };
    bakeShade(lit);
    return { lit, glow, rig: { joints: this.joints, gait: { ...this.gait, ...(this.legs.length > 0 ? { legs: this.legs } : {}), ...(this.second ? { twoHands: true } : {}) }, ...(this.second ? { grip: this.second } : {}) } };
  }
}

/** Whether a model is a ghost, which needs the ghosts' materials. */
export const isGhost = (m: ModelGeometry): boolean => m.lit.getAttribute("color").itemSize === 4;

/** The number of triangles of a model, lit and glowing. */
export const triangles = (m: ModelGeometry): number => (m.lit.getAttribute("position").count + (m.glow?.getAttribute("position").count ?? 0)) / 3;
