import { describe, expect, it } from "vitest";
import { TERRAIN_IDS, type PlaneName } from "../terrain-art";
import { tileStates } from "../tile-state";
import { WAY_RIVER, WAY_ROAD } from "../way-art";
import { buildFineChunk, FINE_CELLS, FINE_TRIS_PER_TILE, fineGroundHeight, sampleFineGround, simplifyChunkGround, VERY_FINE_TRIS_PER_TILE, type FineChunkMesh } from "./ground-fine";
import { chunkGround, LODE_PAD, Relief, SITE_PAD, type ReliefMap } from "./relief";

const id = (name: (typeof TERRAIN_IDS)[number]): number => TERRAIN_IDS.indexOf(name);

function makeMap(
  width: number,
  height: number,
  at: (x: number, y: number) => (typeof TERRAIN_IDS)[number] | undefined,
  extra: Partial<ReliefMap> = {},
): ReliefMap {
  const terrain = new Map<number, number>();
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const name = at(x, y);
      if (name !== undefined) terrain.set(y * width + x, id(name));
    }
  }
  return {
    width,
    height,
    states: tileStates(width, height, terrain, [...terrain.keys()]),
    plane: "solarius",
    flat: new Set(),
    ...extra,
  };
}

interface EdgePoint {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  r: number;
  g: number;
  b: number;
  fog: number;
}

/** Extracts ordered vertices along a chunk boundary edge (`axis`: "x" at `coord` sorted by z, or "z" at `coord` sorted by x). */
function boundaryPoints(mesh: FineChunkMesh, axis: "x" | "z", coord: number, shiftX = 0): EdgePoint[] {
  const out: EdgePoint[] = [];
  const eps = 1e-6;
  for (let k = 0; k < mesh.vertexCount; k++) {
    const k3 = k * 3;
    const x = mesh.position[k3]!;
    const z = mesh.position[k3 + 2]!;
    const match = axis === "x" ? Math.abs(x - coord) < eps : Math.abs(z - coord) < eps;
    if (!match) continue;
    out.push({
      x: x + shiftX,
      y: mesh.position[k3 + 1]!,
      z,
      nx: mesh.normal[k3]!,
      ny: mesh.normal[k3 + 1]!,
      nz: mesh.normal[k3 + 2]!,
      r: mesh.colour[k3]!,
      g: mesh.colour[k3 + 1]!,
      b: mesh.colour[k3 + 2]!,
      fog: mesh.fog[k]!,
    });
  }
  out.sort((a, b) => (axis === "x" ? a.z - b.z : a.x - b.x));
  return out;
}

function expectEdgesIdentical(a: EdgePoint[], b: EdgePoint[]): void {
  expect(a.length).toBeGreaterThanOrEqual(2);
  expect(a.length).toBe(b.length);
  for (let i = 0; i < a.length; i++) {
    const pa = a[i]!;
    const pb = b[i]!;
    expect(pa.x).toBeCloseTo(pb.x, 6);
    expect(pa.y).toBeCloseTo(pb.y, 6);
    expect(pa.z).toBeCloseTo(pb.z, 6);
    expect(pa.nx).toBeCloseTo(pb.nx, 5);
    expect(pa.ny).toBeCloseTo(pb.ny, 5);
    expect(pa.nz).toBeCloseTo(pb.nz, 5);
    expect(pa.r).toBeCloseTo(pb.r, 6);
    expect(pa.g).toBeCloseTo(pb.g, 6);
    expect(pa.b).toBeCloseTo(pb.b, 6);
    expect(pa.fog).toBeCloseTo(pb.fog, 6);
  }
}

describe("high-detail ground mesh (ground-fine)", () => {
  it("stays within 512 triangles per tile and emits valid buffers", () => {
    const map = makeMap(32, 20, (x, y) => TERRAIN_IDS[(x * 7 + y * 5) % TERRAIN_IDS.length]!);
    const mesh = buildFineChunk(map, 0, 0, 16, 16);
    expect(mesh.triangleCount).toBeLessThanOrEqual(FINE_TRIS_PER_TILE * 256);
    expect(mesh.triangleCount).toBeGreaterThan(256 * 128);
    expect(mesh.index.length).toBe(mesh.triangleCount * 3);
    expect(mesh.position.length).toBe(mesh.vertexCount * 3);
    expect(mesh.normal.length).toBe(mesh.vertexCount * 3);
    expect(mesh.colour.length).toBe(mesh.vertexCount * 3);
    expect(mesh.fog.length).toBe(mesh.vertexCount);

    let badIndex = 0;
    for (let i = 0; i < mesh.index.length; i++) {
      if (mesh.index[i]! >= mesh.vertexCount) badIndex++;
    }
    expect(badIndex).toBe(0);

    let badVert = 0;
    for (let v = 0; v < mesh.vertexCount; v++) {
      const o = v * 3;
      const len = Math.hypot(mesh.normal[o]!, mesh.normal[o + 1]!, mesh.normal[o + 2]!);
      if (Math.abs(len - 1) > 1e-4) badVert++;
      if (mesh.colour[o]! < 0 || mesh.colour[o]! > 1) badVert++;
    }
    expect(badVert).toBe(0);
  });

  it("allocates far more triangles to mountains/dunes than to flat ocean", () => {
    const oceanMap = makeMap(16, 16, () => "ocean");
    const mountainMap = makeMap(16, 16, () => "mountains");
    const ocean = buildFineChunk(oceanMap, 0, 0, 16, 16);
    const mountains = buildFineChunk(mountainMap, 0, 0, 16, 16);
    expect(ocean.triangleCount).toBeLessThan(5000);
    expect(mountains.triangleCount).toBeGreaterThan(115_000);
    expect(mountains.triangleCount).toBeLessThanOrEqual(FINE_TRIS_PER_TILE * 256);
    const veryFineMountains = buildFineChunk(mountainMap, 0, 0, 16, 16, VERY_FINE_TRIS_PER_TILE);
    expect(veryFineMountains.triangleCount).toBeGreaterThan(mountains.triangleCount * 2);
    expect(veryFineMountains.triangleCount).toBeLessThanOrEqual(VERY_FINE_TRIS_PER_TILE * 256);
  });

  it("produces a watertight manifold mesh with zero T-junctions", () => {
    const ways = new Map<number, number>([
      [5 * 32 + 5, WAY_RIVER],
      [5 * 32 + 6, WAY_RIVER],
      [6 * 32 + 6, WAY_RIVER],
    ]);
    const map = makeMap(
      32,
      20,
      (x, y) => {
        if (x < 3 || y < 3) return "ocean";
        if (x > 9 && y > 9) return "mountains";
        if (x < 8 && y > 9) return "desert";
        return "hills";
      },
      { ways, pads: new Map([[8 * 32 + 8, SITE_PAD]]) },
    );
    const mesh = buildFineChunk(map, 0, 0, 16, 16);
    const directed = new Map<number, number>();
    const undirected = new Map<number, number>();
    const eps = 1e-6;
    const nVerts = mesh.vertexCount;
    const isBoundary = new Uint8Array(nVerts);
    for (let v = 0; v < nVerts; v++) {
      const x = mesh.position[v * 3]!;
      const z = mesh.position[v * 3 + 2]!;
      if (Math.abs(x) < eps || Math.abs(x - 16) < eps || Math.abs(z) < eps || Math.abs(z - 16) < eps) {
        isBoundary[v] = 1;
      }
    }
    for (let t = 0; t < mesh.triangleCount; t++) {
      const a = mesh.index[t * 3]!;
      const b = mesh.index[t * 3 + 1]!;
      const c = mesh.index[t * 3 + 2]!;
      const pairs = [
        [a, b],
        [b, c],
        [c, a],
      ] as const;
      for (const [u, v] of pairs) {
        const dk = u * nVerts + v;
        directed.set(dk, (directed.get(dk) ?? 0) + 1);
        const lo = u < v ? u : v;
        const hi = u < v ? v : u;
        const uk = lo * nVerts + hi;
        undirected.set(uk, (undirected.get(uk) ?? 0) + 1);
      }
    }
    let dupDirected = 0;
    for (const count of directed.values()) {
      if (count !== 1) dupDirected++;
    }
    expect(dupDirected).toBe(0);

    let badEdge = 0;
    for (const [uk, count] of undirected) {
      const u = Math.floor(uk / nVerts);
      const v = uk - u * nVerts;
      if (isBoundary[u] && isBoundary[v]) {
        const x0 = mesh.position[u * 3]!;
        const x1 = mesh.position[v * 3]!;
        const z0 = mesh.position[u * 3 + 2]!;
        const z1 = mesh.position[v * 3 + 2]!;
        const sameEdge =
          (Math.abs(x0) < eps && Math.abs(x1) < eps) ||
          (Math.abs(x0 - 16) < eps && Math.abs(x1 - 16) < eps) ||
          (Math.abs(z0) < eps && Math.abs(z1) < eps) ||
          (Math.abs(z0 - 16) < eps && Math.abs(z1 - 16) < eps);
        if (count !== (sameEdge ? 1 : 2)) badEdge++;
      } else if (count !== 2) {
        badEdge++;
      }
    }
    expect(badEdge).toBe(0);
  });

  it("matches neighbouring chunk borders identically, including over the east-west seam and partial edge chunks", () => {
    // Non-power-of-2 width (48) and height (20) so we test both full 16x16 and partial 16x4 edge chunks,
    // with mountains, desert dunes, swamp, tundra, volcano, rivers, pads, and blight crossing borders and the seam.
    const W = 48;
    const H = 20;
    const ways = new Map<number, number>([
      [8 * W + 0, WAY_RIVER],
      [8 * W + W - 1, WAY_RIVER],
      [8 * W + 15, WAY_RIVER],
      [8 * W + 16, WAY_RIVER],
      [15 * W + 8, WAY_RIVER | WAY_ROAD],
      [16 * W + 8, WAY_RIVER | WAY_ROAD],
    ]);
    const pads = new Map([
      [8 * W + 15, SITE_PAD],
      [8 * W + 0, LODE_PAD],
    ]);
    const blight = new Set([7 * W + 16, 8 * W + W - 1]);
    const map = makeMap(W, H, (x, y) => TERRAIN_IDS[(x * 7 + y * 3) % TERRAIN_IDS.length]!, { ways, pads, blight });

    const c00 = buildFineChunk(map, 0, 0, 16, 16);
    const c10 = buildFineChunk(map, 16, 0, 16, 16);
    const c20 = buildFineChunk(map, 32, 0, 16, 16);
    const c01 = buildFineChunk(map, 0, 16, 16, 4);

    // Interior east-west chunk border at x = 16
    expectEdgesIdentical(boundaryPoints(c00, "x", 16), boundaryPoints(c10, "x", 16));
    // East-west wrap seam: x = 48 on c20 vs x = 0 on c00
    expectEdgesIdentical(boundaryPoints(c20, "x", 48, -48), boundaryPoints(c00, "x", 0));
    // North-south border between full 16x16 chunk and partial 16x4 edge chunk at y = 16
    expectEdgesIdentical(boundaryPoints(c00, "z", 16), boundaryPoints(c01, "z", 16));
    expect(c01.triangleCount).toBeLessThanOrEqual(FINE_TRIS_PER_TILE * 16 * 4);
  }, 15_000);

  it("handles rivers, level pads, corruption, volcano ash/lava, and both planes", () => {
    for (const plane of ["solarius", "lunarius"] as PlaneName[]) {
      const ways = new Map([[8 * 32 + 4, WAY_RIVER], [8 * 32 + 5, WAY_RIVER]]);
      const pads = new Map([[6 * 32 + 6, SITE_PAD]]);
      const blight = new Set([10 * 32 + 10]);
      const flatMap = makeMap(
        32,
        20,
        (x, y) => {
          if (x < 3) return "ocean";
          if (x === 12 && y === 8) return "volcano";
          if (x === 6 && y === 6) return "mountains";
          if (x === 10 && y === 10) return "grassland";
          if (x >= 3 && x <= 7 && y >= 7 && y <= 10) return "grassland";
          if (x === 14 && y === 12) return "swamp";
          return "desert";
        },
        { plane, pads, blight },
      );
      const map: ReliefMap = { ...flatMap, ways };

      const gFlat = sampleFineGround(flatMap, 0, 0, 16, 16);
      const g = sampleFineGround(map, 0, 0, 16, 16);
      const mesh = simplifyChunkGround(g, 0, 0, 16, 16);
      expect(mesh.triangleCount).toBeLessThanOrEqual(FINE_TRIS_PER_TILE * 256);

      // City/site pad keeps mountains level under (6.5, 6.5)
      const padHeights: number[] = [];
      for (let a = 0; a < 12; a++) {
        padHeights.push(fineGroundHeight(g, 6.5 + Math.cos(a) * 0.4, 6.5 + Math.sin(a) * 0.4));
      }
      expect(Math.max(...padHeights) - Math.min(...padHeights)).toBeLessThan(0.03);

      // River carves riverbed at (4.9, 8.5) lower than uncarved ground and lower than bank at (4.9, 8.85)
      expect(fineGroundHeight(g, 4.9, 8.5)).toBeLessThan(fineGroundHeight(gFlat, 4.9, 8.5) - 0.05);
      expect(fineGroundHeight(g, 4.9, 8.5)).toBeLessThan(fineGroundHeight(g, 4.9, 8.8) - 0.025);

      // Swamp stays above beach band (0.105+) inland
      expect(fineGroundHeight(g, 14.5, 12.5)).toBeGreaterThan(0.1);

      // Volcano crater has lava colour (red >> blue)
      const vk = Math.round(8.5 * FINE_CELLS) * g.cols + Math.round(12.5 * FINE_CELLS);
      expect(g.colours[vk * 3]!).toBeGreaterThan(0.9);
      expect(g.colours[vk * 3 + 2]!).toBeLessThan(0.5);
    }
  });

  it("leaves today's ordinary Relief untouched", () => {
    const map = makeMap(32, 20, (x) => (x < 10 ? "ocean" : x < 20 ? "grassland" : "mountains"));
    const ordinary = chunkGround(new Relief(map), 0, 0, 16, 16);
    expect(ordinary.cols).toBe(16 * 8 + 1);
  });

  it("builds a full 16x16 high-detail chunk much faster than Relief(map, true)", () => {
    const map = makeMap(32, 20, (x, y) => {
      if (x < 4 || y < 3) return "ocean";
      if (x > 10 && y > 8) return "mountains";
      if (x < 8 && y > 10) return "desert";
      return "grassland";
    });
    // Warm up JIT once
    buildFineChunk(map, 0, 0, 16, 16);
    chunkGround(new Relief(map, true), 0, 0, 16, 16, 32);

    const t0 = performance.now();
    const mesh = buildFineChunk(map, 0, 0, 16, 16);
    const fineTime = performance.now() - t0;

    const t1 = performance.now();
    chunkGround(new Relief(map, true), 0, 0, 16, 16, 32);
    const trialTime = performance.now() - t1;

    expect(mesh.triangleCount).toBeLessThanOrEqual(FINE_TRIS_PER_TILE * 256);
    expect(fineTime).toBeLessThan(trialTime * 0.65);
  }, 15_000);

  it("emits upward-winding triangles covering the full chunk on partial edge chunks (12x16, 16x8, 12x8) and 16x16", () => {
    const map = makeMap(60, 40, (x, y) => (x < 38 && y < 8 ? "mountains" : undefined));
    for (const [x0, y0, w, h] of [
      [32, 0, 16, 16],
      [48, 0, 12, 16],
      [0, 32, 16, 8],
      [48, 32, 12, 8],
    ] as const) {
      const mesh = buildFineChunk(map, x0, y0, w, h);
      let area = 0;
      for (let t = 0; t < mesh.triangleCount; t++) {
        const a = mesh.index[t * 3]!;
        const b = mesh.index[t * 3 + 1]!;
        const c = mesh.index[t * 3 + 2]!;
        const ax = mesh.position[a * 3]!;
        const az = mesh.position[a * 3 + 2]!;
        const bx = mesh.position[b * 3]!;
        const bz = mesh.position[b * 3 + 2]!;
        const cx = mesh.position[c * 3]!;
        const cz = mesh.position[c * 3 + 2]!;
        const cross = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
        expect(cross).toBeLessThan(0);
        area += -cross * 0.5;
      }
      expect(area).toBeCloseTo(w * h, 3);
    }
  });
});
