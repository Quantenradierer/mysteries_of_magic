// Fetches the models of the start screen from two workers. Where there are none, or one fails, the page builds them itself.
import { unpack } from "../map3d/detail-messages";
import type { ModelGeometry } from "../map3d/kit";
import type { Gait } from "../map3d/rig";
import type { TitleModel } from "./title-models";
import type { TitleAsk, TitleReply } from "./title.worker";

/** The slowest first: they are shared out in turn. */
const ORDER: readonly TitleModel[] = [
  "solariusTower", "lunariusTower", "castle", "red", "blue", "wizard", "village", "peaks", "darkPeaks", "towerRock", "darkTowerRock", "castleRock", "darkLeftRock",
  "villageRock", "ledge", "darkRightRock", "outerRing", "middleRing", "innerRing", "pine", "broadleaf", "blueCrystals", "violetCrystals",
];
const GAIT: Gait = { walk: "march", strike: "slash" };

export class ModelLoader {
  private readonly workers: Worker[] = [];
  private readonly told = new Map<TitleModel, (m: ModelGeometry | undefined) => void>();
  private readonly coming = new Map<TitleModel, Promise<ModelGeometry | undefined>>();
  private readonly here: ModelGeometry[] = [];
  private gone = false;

  constructor(private readonly fine: boolean) {
    for (const name of ORDER) this.coming.set(name, new Promise((r) => this.told.set(name, r)));
    try {
      const shared = ORDER.map((name): TitleAsk => ({ name, fine }));
      for (let i = 0; i < 2; i++) {
        const worker = new Worker(new URL("./title.worker.ts", import.meta.url), { type: "module" });
        this.workers.push(worker);
        worker.onmessage = ({ data }: MessageEvent<TitleReply>) => {
          if ("error" in data) {
            console.warn("start screen:", data.name, data.error);
            return this.tell(data.name, undefined);
          }
          const { lit, glow, rig } = data;
          const made: ModelGeometry = { lit: unpack(lit), glow: glow && unpack(glow), ...(rig ? { rig: { ...rig, gait: GAIT } } : {}) };
          this.here.push(made);
          this.tell(data.name, made);
        };
        worker.onerror = (e) => this.fail(e.message);
        shared.forEach((ask, n) => { if (n % 2 === i) worker.postMessage(ask); });
      }
    } catch (err) {
      this.fail(err);
    }
  }

  private tell(name: TitleModel, model: ModelGeometry | undefined): void {
    this.told.get(name)?.(model);
    this.told.delete(name);
    if (this.told.size === 0) this.stop();
  }

  private fail(why: unknown): void {
    console.warn("start screen: no worker:", why);
    for (const name of [...this.told.keys()]) this.tell(name, undefined);
  }

  private stop(): void {
    for (const w of this.workers.splice(0)) w.terminate();
  }

  /** The model of that name; undefined once the loader is closed. */
  async get(name: TitleModel): Promise<ModelGeometry | undefined> {
    const made = await this.coming.get(name);
    if (made || this.gone) return this.gone ? undefined : made;
    const own = (await import("./title-models")).TITLE_MODELS[name](this.fine);
    this.here.push(own);
    return own;
  }

  /** Stops the workers and frees every model, whether the scene has taken it or not. */
  close(): void {
    this.gone = true;
    for (const name of [...this.told.keys()]) this.tell(name, undefined);
    this.stop();
    for (const { lit, glow } of this.here) {
      lit.dispose();
      glow?.dispose();
    }
  }
}
