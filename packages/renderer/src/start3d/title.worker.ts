// Builds the models of the start screen away from the page, so that the menu answers all the while.
import { compact, type Packed } from "../map3d/detail-messages";
import type { Rig } from "../map3d/rig";
import { TITLE_MODELS, type TitleModel } from "./title-models";

export interface TitleAsk { name: TitleModel; fine: boolean }
/** The gait stays behind: it may hold functions, which cannot travel. */
export type TitleReply = { name: TitleModel } & ({ lit: Packed; glow: Packed | undefined; rig: Omit<Rig, "gait"> | undefined } | { error: string });

const port = self as unknown as { onmessage: ((e: MessageEvent<TitleAsk>) => void) | null; postMessage(m: TitleReply, transfer: Transferable[]): void };

port.onmessage = ({ data: { name, fine } }) => {
  try {
    const { lit, glow, rig } = TITLE_MODELS[name](fine);
    const packed = [lit, glow].map((g) => g && compact(g));
    const transfer = packed.flatMap((p) => (p ? [p.index.buffer, ...Object.values(p.parts).map((a) => a.array.buffer)] : [])) as Transferable[];
    port.postMessage({ name, lit: packed[0]!, glow: packed[1], rig: rig && { joints: rig.joints, ...(rig.grip ? { grip: rig.grip } : {}) } }, transfer);
  } catch (err) {
    port.postMessage({ name, error: String(err) }, []);
  }
};
