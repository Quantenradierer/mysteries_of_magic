// The models a 3D view draws, in both sets (docs/art/high-detail.md). Every model is there at once in its ordinary form; with high
// detail a worker builds the other one, which takes its place in everything that is on the screen, also in the middle of a motion.
import { type BufferGeometry, InstancedBufferAttribute, InstancedMesh, type Material, Mesh, type Object3D } from "three";
import { type ActiveDetail, detailLevel, onModelDetail } from "./detail-choice";
import { type FineLand, type GroundAsk, unpack, type WorkerAsk, type WorkerReply } from "./detail-messages";
import type { HighSpec } from "./high-set";
import type { ModelGeometry } from "./kit";

type Told = (reply: WorkerReply | undefined) => void;

/** A worker of its own for models and one for land: the land changes with every step and must not wait behind forty models. */
class Bench {
  private worker: Worker | undefined;
  private readonly waiting = new Map<number, Told>();
  private next = 1;

  ask(what: { is: "model"; spec: HighSpec; veryHigh?: boolean } | ({ is: "ground"; veryHigh?: boolean } & GroundAsk), told: Told): void {
    const id = this.next++;
    this.waiting.set(id, told);
    try {
      this.worker ??= this.start();
      this.worker.postMessage({ ...what, id } as WorkerAsk);
    } catch (err) {
      this.fail(err);
    }
  }

  private start(): Worker {
    const worker = new Worker(new URL("./detail.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
      if (data.error) console.warn(data.error);
      const told = this.waiting.get(data.id);
      this.waiting.delete(data.id);
      told?.(data);
    };
    worker.onerror = (e) => this.fail(e.message);
    return worker;
  }

  /** Without a worker everything stays in its ordinary form. */
  private fail(why: unknown): void {
    console.warn("high-detail models:", why);
    this.worker?.terminate();
    this.worker = undefined;
    const all = [...this.waiting.values()];
    this.waiting.clear();
    for (const told of all) told(undefined);
  }
}
// One for all views: the map and the battle are often there together.
const models = new Bench();
const lands = new Bench();

export class ModelStore {
  private readonly made = new Map<string, { low: ModelGeometry | undefined; spec: HighSpec | undefined }>();
  private readonly highs = new Map<ModelGeometry, ModelGeometry>();
  private readonly asked = new Set<ModelGeometry>();
  private tier: ActiveDetail;
  private gone = false;
  private waiting = 0;
  private readonly stop: () => void;

  /** `glowOf` names the glowing material that belongs to a lit one; `changed` hears of every swap, and of `land` when the choice changed. */
  constructor(private readonly gl: WebGL2RenderingContext | WebGLRenderingContext, private readonly root: Object3D, private readonly glowOf: (lit: Material) => Material | undefined, private readonly changed: (land: boolean) => void) {
    this.tier = detailLevel(gl);
    this.stop = onModelDetail(() => this.choose());
  }

  /** Whether the view shows the high (or very-high) set. */
  get fine(): boolean {
    return this.tier !== "low";
  }

  /** How many models are shown in high detail and how many are still on their way, for scripts. */
  progress(): { high: number; waiting: number } {
    return { high: this.highs.size, waiting: this.waiting };
  }

  /** The ordinary model: it stands for both, and motions, mouths and outlines are taken from it. */
  get<M extends ModelGeometry | undefined>(key: string, make: () => M, spec?: HighSpec): M {
    let entry = this.made.get(key);
    if (!entry) this.made.set(key, (entry = { low: make(), spec }));
    if (this.tier !== "low") this.ask(entry.low, entry.spec);
    return entry.low as M;
  }

  /** What to draw for a model from `get`. */
  shown(low: ModelGeometry): ModelGeometry {
    return this.highs.get(low) ?? low;
  }

  /** Builds a piece of land in the worker; `done` hears nothing after the view is gone. */
  land(ask: GroundAsk, done: (land: FineLand | undefined) => void): void {
    lands.ask({ is: "ground", ...ask, veryHigh: this.tier === "very-high" }, (reply) => {
      if (!this.gone) done(reply?.is === "ground" ? reply.land : undefined);
    });
  }

  private ask(low: ModelGeometry | undefined, spec: HighSpec | undefined): void {
    if (!low || !spec || this.asked.has(low)) return;
    this.asked.add(low);
    this.waiting++;
    const requestedTier = this.tier;
    models.ask({ is: "model", spec, veryHigh: requestedTier === "very-high" }, (reply) => {
      this.waiting--;
      if (this.gone || this.tier !== requestedTier || this.highs.has(low) || reply?.is !== "model" || !reply.model) return;
      const { lit, glow } = reply.model;
      // The rig is the ordinary one's: what moves now goes on moving.
      const high: ModelGeometry = { lit: unpack(lit), glow: glow && unpack(glow), ...(low.rig ? { rig: low.rig } : {}) };
      this.highs.set(low, high);
      this.swap(low, high);
      this.changed(false);
    });
  }

  private choose(): void {
    const tier = detailLevel(this.gl);
    if (tier === this.tier) return;
    this.tier = tier;
    for (const [low, fine] of this.highs) {
      this.swap(fine, low);
      fine.lit.dispose();
      fine.glow?.dispose();
    }
    this.highs.clear();
    this.asked.clear();
    if (tier !== "low") for (const { low, spec } of this.made.values()) this.ask(low, spec);
    this.changed(true);
  }

  /** Puts the geometry of `to` in place of that of `from` everywhere under the root. */
  private swap(from: ModelGeometry, to: ModelGeometry): void {
    const drop: Mesh[] = [];
    const add: [Object3D, Mesh][] = [];
    this.root.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const mesh = o as Mesh<BufferGeometry, Material>;
      if (from.glow && mesh.geometry === from.glow) {
        if (to.glow) mesh.geometry = to.glow;
        else drop.push(mesh);
      } else if (mesh.geometry === from.lit) {
        mesh.geometry = to.lit;
        const look = to.glow && !from.glow && this.glowOf(mesh.material);
        if (look && mesh.parent) add.push([mesh.parent, glowing(mesh, to.glow!, look)]);
      }
      if (mesh instanceof InstancedMesh) mesh.boundingBox = mesh.boundingSphere = null;
    });
    for (const [parent, mesh] of add) parent.add(mesh);
    for (const mesh of drop) {
      mesh.removeFromParent();
      if (mesh instanceof InstancedMesh) mesh.dispose();
    }
  }

  dispose(): void {
    this.gone = true;
    this.stop();
    for (const m of [...[...this.made.values()].map((e) => e.low), ...this.highs.values()]) {
      m?.lit.dispose();
      m?.glow?.dispose();
    }
  }
}

/** The glowing part of a model whose ordinary form has none, placed like its lit part. */
function glowing(lit: Mesh, glow: BufferGeometry, look: Material): Mesh {
  let mesh: Mesh;
  if (lit instanceof InstancedMesh) {
    const many = new InstancedMesh(glow, look, lit.count);
    many.instanceMatrix.copy(lit.instanceMatrix);
    if (lit.instanceColor) many.instanceColor = new InstancedBufferAttribute(lit.instanceColor.array.slice(), 3);
    mesh = many;
  } else mesh = new Mesh(glow, look);
  mesh.position.copy(lit.position);
  mesh.quaternion.copy(lit.quaternion);
  mesh.scale.copy(lit.scale);
  mesh.frustumCulled = lit.frustumCulled;
  mesh.visible = lit.visible;
  return mesh;
}
