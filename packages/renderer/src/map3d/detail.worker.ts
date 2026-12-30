// Builds high-detail models and land away from the page, so that the game never waits for them (docs/art/high-detail.md).
import type { BufferGeometry } from "three";
import { compact, type Packed, type WorkerAsk, type WorkerReply } from "./detail-messages";
import { FINE_CELLS, sampleFineGround, simplifyChunkGround, VERY_FINE_TRIS_PER_TILE } from "./ground-fine";
import { highModelOf } from "./high-set";

const port = self as unknown as { onmessage: ((e: MessageEvent<WorkerAsk>) => void) | null; postMessage(m: WorkerReply, transfer: Transferable[]): void };

port.onmessage = ({ data }) => {
  const transfer: Transferable[] = [];
  const pack = (g: BufferGeometry | undefined): Packed | undefined => {
    if (!g) return undefined;
    const packed = compact(g);
    transfer.push(packed.index.buffer, ...Object.values(packed.parts).map((p) => p.array.buffer));
    return packed;
  };
  try {
    if (data.is === "model") {
      const made = highModelOf(data.spec, data.veryHigh);
      port.postMessage({ is: "model", id: data.id, ...(made ? { model: { lit: pack(made.lit)!, glow: pack(made.glow) } } : {}) }, transfer);
      return;
    }
    const { map, x0, y0, w, h, veryHigh } = data;
    const ground = sampleFineGround(map, x0, y0, w, h);
    const mesh = simplifyChunkGround(ground, x0, y0, w, h, veryHigh ? VERY_FINE_TRIS_PER_TILE : undefined);
    const none = new Float32Array(0);
    transfer.push(ground.heights.buffer, ground.fog.buffer, mesh.position.buffer, mesh.normal.buffer, mesh.colour.buffer, mesh.fog.buffer, mesh.index.buffer);
    port.postMessage({ is: "ground", id: data.id, land: { ground: { ...ground, cells: FINE_CELLS, colours: none, normals: none }, mesh } }, transfer);
  } catch (err) {
    // The view keeps the ordinary model.
    port.postMessage({ is: data.is, id: data.id, error: String(err) }, []);
  }
};
