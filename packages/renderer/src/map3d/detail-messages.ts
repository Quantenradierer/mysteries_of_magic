// What the 3D views and the worker for high detail tell each other, and the form in which models travel.
import { BufferAttribute, BufferGeometry } from "three";
import type { FineChunkMesh } from "./ground-fine";
import type { HighSpec } from "./high-set";
import type { ChunkGround, ReliefMap } from "./relief";

export interface Packed {
  index: Uint32Array;
  parts: Record<string, { array: Float32Array; size: number }>;
}
export interface FineLand {
  ground: ChunkGround;
  mesh: FineChunkMesh;
}
export interface GroundAsk { map: ReliefMap; x0: number; y0: number; w: number; h: number }
export type WorkerAsk = { is: "model"; id: number; spec: HighSpec; veryHigh?: boolean } | ({ is: "ground"; id: number; veryHigh?: boolean } & GroundAsk);
export type WorkerReply =
  | { is: "model"; id: number; model?: { lit: Packed; glow: Packed | undefined }; error?: string }
  | { is: "ground"; id: number; land?: FineLand; error?: string };

/** The geometry with equal corners stored once: the kit's triangles share none, which would cost two or three times the memory. */
export function compact(g: BufferGeometry): Packed {
  const names = Object.keys(g.attributes);
  const from = names.map((n) => g.getAttribute(n) as BufferAttribute);
  const bits = from.map((a) => { const f = a.array as Float32Array; return new Uint32Array(f.buffer, f.byteOffset, f.length); });
  const count = from[0]!.count;
  let room = 1;
  while (room < count * 2) room *= 2;
  const table = new Int32Array(room).fill(-1);
  const index = new Uint32Array(count);
  const kept: number[] = [];
  const same = (a: number, b: number): boolean => bits.every((v, p) => { const n = from[p]!.itemSize; for (let i = 0; i < n; i++) if (v[a * n + i] !== v[b * n + i]) return false; return true; });
  for (let c = 0; c < count; c++) {
    let hash = 17;
    for (let p = 0; p < bits.length; p++) { const n = from[p]!.itemSize; for (let i = 0; i < n; i++) hash = Math.imul(hash ^ bits[p]![c * n + i]!, 0x01000193) ^ (hash >>> 15); }
    let slot = (hash >>> 0) & (room - 1);
    while (table[slot]! >= 0 && !same(kept[table[slot]!]!, c)) slot = (slot + 1) & (room - 1);
    if (table[slot]! < 0) { table[slot] = kept.length; kept.push(c); }
    index[c] = table[slot]!;
  }
  const parts: Packed["parts"] = {};
  names.forEach((name, p) => {
    const size = from[p]!.itemSize;
    const array = new Float32Array(kept.length * size);
    kept.forEach((c, i) => { for (let j = 0; j < size; j++) array[i * size + j] = from[p]!.array[c * size + j]!; });
    parts[name] = { array, size };
  });
  return { index, parts };
}

export function unpack(p: Packed): BufferGeometry {
  const g = new BufferGeometry();
  for (const [name, { array, size }] of Object.entries(p.parts)) g.setAttribute(name, new BufferAttribute(array, size));
  g.setIndex(new BufferAttribute(p.index, 1));
  return g;
}
