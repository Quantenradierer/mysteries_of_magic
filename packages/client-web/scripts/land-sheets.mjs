// Renders high-detail terrain comparison sheets to /tmp/claude-1000/s/014934628197/scratchpad/high/land-*.png
//   node packages/client-web/scripts/land-sheets.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const rendererSrc = fileURLToPath(new URL("../../renderer/src/", import.meta.url));
const outDir = "/tmp/claude-1000/s/014934628197/scratchpad/high";
mkdirSync(outDir, { recursive: true });

const server = await createServer({
  root,
  logLevel: "error",
  server: { port: 0, host: "127.0.0.1", hmr: false, watch: null, fs: { strict: false } },
});
await server.listen();

const browser = await chromium.launch({
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});

try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error("ERR", e.message));
  page.on("console", (m) => {
    if (/Error|INVALID|ERROR/.test(m.text())) console.error("CON", m.text().slice(0, 800));
  });
  await page.goto(`${server.resolvedUrls.local[0]}models.html`);
  await page.waitForFunction(() => window.mystModels, null, { timeout: 60_000 });

  const out = await page.evaluate(async (R) => {
    const log = [];
    const img = {};
    const T = await import(performance.getEntriesByType("resource").map((e) => e.name).find((n) => /\/three\.js/.test(n)));
    const load = (f) => import(`/@fs${R}${f}`);
    const [M, RE, GF, PL, TA, TS, WA, W3, P] = await Promise.all([
      load("map3d/materials.ts"),
      load("map3d/relief.ts"),
      load("map3d/ground-fine.ts"),
      load("map3d/plane-look.ts"),
      load("terrain-art.ts"),
      load("tile-state.ts"),
      load("way-art.ts"),
      load("map3d/ways3d.ts"),
      load("map3d/places/index.ts"),
    ]);

    const ROWS = [
      "ooooooosssssoooo",
      "oosssoosgggssooo",
      "osggssssgffgssoo",
      "osgffggghfffgsoo",
      "osgfffhhhmhffgso",
      "osggfhmmmmmhfgso",
      "ossghmmmmmmmhgso",
      "osgghhmmMmmhhgso",
      "osgdghhmmmhhggso",
      "osddddghhhggttso",
      "osdddddggggttTso",
      "osddddddgwwgttso",
      "osdddddggwwwgtso",
      "oosddddggffwwgso",
      "ooosssdggffggsso",
      "oooooosssssssooo",
    ];
    const K = {
      o: "ocean",
      s: "shore",
      g: "grassland",
      f: "forest",
      h: "hills",
      m: "mountains",
      M: "volcano",
      d: "desert",
      t: "tundra",
      T: "tundra",
      w: "swamp",
    };

    const WD = 32;
    const HT = 20;
    const makeIslandMap = (plane, extra = {}) => {
      const terr = new Map();
      for (let y = 0; y < HT; y++) {
        for (let x = 0; x < WD; x++) {
          const ch = (ROWS[y] || "o".repeat(16))[x] ?? "o";
          terr.set(y * WD + x, TA.TERRAIN_IDS.indexOf(K[ch]));
        }
      }
      return {
        width: WD,
        height: HT,
        states: TS.tileStates(WD, HT, terr, [...terr.keys()]),
        plane,
        flat: new Set(),
        ...extra,
      };
    };

    // Add a river + road + city pad for biomechanical inspection on a second test map, plus clean island map.
    const map = makeIslandMap("solarius");

    // Warm up JIT
    GF.buildFineChunk(map, 0, 0, 16, 16);

    let t0 = performance.now();
    const g8 = RE.chunkGround(new RE.Relief(map), 0, 0, 16, 16);
    const t8 = performance.now() - t0;

    t0 = performance.now();
    const g32 = GF.sampleFineGround(map, 0, 0, 16, 16);
    const tSample = performance.now() - t0;

    t0 = performance.now();
    const m512 = GF.simplifyChunkGround(g32, 0, 0, 16, 16, 512);
    const tSimp = performance.now() - t0;

    const smooth32 = RE.chunkGround(new RE.Relief(map), 0, 0, 16, 16, 32);

    log.push(`sampling a chunk: today ${t8.toFixed(1)}ms, fine sample ${tSample.toFixed(1)}ms, RTIN simplify ${tSimp.toFixed(1)}ms, total ${(tSample + tSimp).toFixed(1)}ms`);

    const fullIndices = (cols, rows) => {
      const o = new Uint32Array((cols - 1) * (rows - 1) * 6);
      let p = 0;
      for (let j = 0; j < rows - 1; j++) {
        for (let i = 0; i < cols - 1; i++) {
          const a = j * cols + i;
          o[p++] = a;
          o[p++] = a + cols;
          o[p++] = a + 1;
          o[p++] = a + 1;
          o[p++] = a + cols;
          o[p++] = a + cols + 1;
        }
      }
      return o;
    };

    const gridToMesh = (g, cells, x0 = 0, y0 = 0) => {
      const n = g.cols * g.rows;
      const position = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) {
        position[k * 3] = x0 + (k % g.cols) / cells;
        position[k * 3 + 1] = g.heights[k];
        position[k * 3 + 2] = y0 + Math.floor(k / g.cols) / cells;
      }
      const index = fullIndices(g.cols, g.rows);
      return {
        position,
        normal: g.normals,
        colour: g.colours,
        fog: g.fog,
        index,
        triangleCount: index.length / 3,
        vertexCount: n,
      };
    };

    const buildThreeChunk = (mesh, groundMat, waterMat, at = [0, 0]) => {
      const G = new T.Group();
      const pos = mesh.position;
      const n = mesh.vertexCount;
      const dep = new Float32Array(n);
      const lev = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) {
        lev[k * 3] = pos[k * 3];
        lev[k * 3 + 1] = 0;
        lev[k * 3 + 2] = pos[k * 3 + 2];
        dep[k] = -pos[k * 3 + 1];
      }
      const A = (a, s) => new T.BufferAttribute(a, s);
      const l = new T.BufferGeometry();
      l.setAttribute("position", A(pos, 3));
      l.setAttribute("normal", A(mesh.normal, 3));
      l.setAttribute("aTint", A(mesh.colour, 3));
      l.setAttribute("aFog", A(mesh.fog, 1));
      l.setIndex(A(mesh.index, 1));
      const m = new T.Mesh(l, groundMat);
      m.castShadow = m.receiveShadow = true;
      G.add(m);

      const wet = [];
      const idx = mesh.index;
      for (let i = 0; i < idx.length; i += 3) {
        if (Math.max(dep[idx[i]], dep[idx[i + 1]], dep[idx[i + 2]]) > -0.03) {
          wet.push(idx[i], idx[i + 1], idx[i + 2]);
        }
      }
      if (wet.length > 0) {
        const w = new T.BufferGeometry();
        w.setAttribute("position", A(lev, 3));
        w.setAttribute("aDepth", A(dep, 1));
        w.setAttribute("aFog", A(mesh.fog, 1));
        w.setIndex(wet);
        const wm = new T.Mesh(w, waterMat);
        wm.renderOrder = 1;
        G.add(wm);
      }

      G.position.set(at[0], 0, at[1]);
      G.userData = { tris: mesh.triangleCount, bytes: n * 40 + idx.length * 4, geo: l };
      return G;
    };

    const addWaysAndPads = (group, mapObj, x0, y0, w, h, groundData, cells, planeUniforms, riverMat, roadMat) => {
      if (mapObj.ways?.size) {
        const isSea = (x, y) => {
          const st = mapObj.states[y * mapObj.width + ((x % mapObj.width) + mapObj.width) % mapObj.width];
          const nm = TA.terrainId(TS.terrainOf(st));
          return nm === "ocean" || nm === "shore";
        };
        const lines = [];
        for (let y = y0; y < y0 + h; y++) {
          for (let x = x0; x < x0 + w; x++) {
            lines.push(...W3.wayLines(mapObj.ways, mapObj.width, mapObj.height, x, y, isSea));
          }
        }
        const riverLines = lines.filter((l) => l.kind === "river");
        if (riverLines.length > 0) {
          const at = [], tints = [], fog = [], flow = [], bank = [], cap = [], index = [];
        // Tiny deterministic offset per arm prevents z-fighting where multi-way river forks meet.
        const sides = [-1, -0.68, 0, 0.68, 1];
        const steps = W3.riverSteps(mapObj.ways, mapObj.width, mapObj.height, isSea);
        const look = { edge: 0x3f7f96, top: 0x58add0, ...PL.PLANE_LOOKS[mapObj.plane].river };
        const ce = new T.Color(look.edge);
        const ct = new T.Color(look.top);
        riverLines.forEach((line, armIdx) => {
          const pts = W3.downstream(line.points, steps, mapObj.width);
          const rev = pts !== line.points;
          const sCap = rev ? line.endCap : line.startCap;
          const eCap = rev ? line.startCap : line.endCap;
          const arc = [0];
          for (let i = 1; i < pts.length; i++) arc.push(arc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
          const totalLen = arc[arc.length - 1];
          const bias = (armIdx % 4) * 0.0002;
          pts.forEach(([x, y], i) => {
            const [ax, ay] = pts[Math.max(0, i - 1)];
            const [bx, by] = pts[Math.min(pts.length - 1, i + 1)];
            const len = Math.hypot(bx - ax, by - ay) || 1;
            const [nx, nz] = [-(by - ay) / len, (bx - ax) / len];
            const prof = W3.riverCapProfile(sCap, eCap, arc[i], totalLen);
            const bed = GF.fineGroundHeight(groundData, x - x0, y - y0, cells);
            const yWater = RE.riverWater(bed) - prof.tipSink + bias;
            const edgeTuck = 0.014 * Math.min(1, Math.max(0, (yWater - 0.008) / 0.025)) * prof.widthScale;
            const base = at.length / 3;
            for (const s of sides) {
              const px = x + nx * s * 0.145 * prof.widthScale;
              const pz = y + nz * s * 0.145 * prof.widthScale;
              const absS = Math.abs(s);
              at.push(px, yWater - (absS === 1 ? edgeTuck : 0), pz);
              const mix = 1 - absS;
              tints.push(ce.r + (ct.r - ce.r) * mix, ce.g + (ct.g - ce.g) * mix, ce.b + (ct.b - ce.b) * mix);
              fog.push(1);
              flow.push((bx - ax) / len, (by - ay) / len);
              bank.push(absS);
              cap.push(prof.capAlpha);
            }
            if (i > 0) {
              for (let k = 0; k < sides.length - 1; k++) {
                const p = base - sides.length + k;
                const c = base + k;
                index.push(p, p + 1, c, p + 1, c + 1, c);
              }
            }
          });
        });
          const rg = new T.BufferGeometry();
          rg.setAttribute("position", new T.Float32BufferAttribute(at, 3));
          rg.setAttribute("aTint", new T.Float32BufferAttribute(tints, 3));
          rg.setAttribute("aFog", new T.Float32BufferAttribute(fog, 1));
          rg.setAttribute("aFlow", new T.Float32BufferAttribute(flow, 2));
          rg.setAttribute("aBank", new T.Float32BufferAttribute(bank, 1));
          rg.setAttribute("aCap", new T.Float32BufferAttribute(cap, 1));
          rg.setIndex(index);
          rg.computeVertexNormals();
          const rm = new T.Mesh(rg, riverMat);
          rm.renderOrder = 2;
          group.add(rm);
        }
        const roadLines = lines.filter((l) => l.kind !== "river");
        if (roadLines.length > 0) {
          const nearRiver = (px, pz) => {
            for (const r of riverLines) {
              for (let i = 0; i < r.points.length - 1; i++) {
                const [ax, ay] = r.points[i];
                const [bx, by] = r.points[i + 1];
                const vx = bx - ax, vy = by - ay;
                const lenSq = vx * vx + vy * vy;
                const t = lenSq > 0 ? Math.min(1, Math.max(0, ((px - ax) * vx + (pz - ay) * vy) / lenSq)) : 0;
                if (Math.hypot(px - (ax + vx * t), pz - (ay + vy * t)) < 0.22) return true;
              }
            }
            return false;
          };
          const at = [], tints = [], fog = [], index = [];
          const rc = new T.Color(0x9a825c);
          for (const line of roadLines) {
            const pts = line.points;
            pts.forEach(([x, y], i) => {
              const [ax, ay] = pts[Math.max(0, i - 1)];
              const [bx, by] = pts[Math.min(pts.length - 1, i + 1)];
              const len = Math.hypot(bx - ax, by - ay) || 1;
              const [nx, nz] = [-(by - ay) / len, (bx - ax) / len];
              const base = at.length / 3;
              for (const s of [-1, 1]) {
                const px = x + nx * s * 0.08;
                const pz = y + nz * s * 0.08;
                const gy = Math.max(0.01, GF.fineGroundHeight(groundData, px - x0, pz - y0, cells));
                const py = nearRiver(px, pz) ? Math.max(gy + 0.026, RE.riverWater(gy) + 0.014) : gy + 0.026;
                at.push(px, py, pz);
                tints.push(rc.r, rc.g, rc.b);
                fog.push(1);
              }
              if (i > 0) index.push(base - 2, base - 1, base, base - 1, base + 1, base);
            });
          }
          const rdg = new T.BufferGeometry();
          rdg.setAttribute("position", new T.Float32BufferAttribute(at, 3));
          rdg.setAttribute("aTint", new T.Float32BufferAttribute(tints, 3));
          rdg.setAttribute("aFog", new T.Float32BufferAttribute(fog, 1));
          rdg.setIndex(index);
          rdg.computeVertexNormals();
          group.add(new T.Mesh(rdg, roadMat));
        }
      }
      if (mapObj.pads?.size) {
        for (const [idx] of mapObj.pads) {
          const tx = idx % mapObj.width;
          const ty = Math.floor(idx / mapObj.width);
          if (tx < x0 || tx >= x0 + w || ty < y0 || ty >= y0 + h) continue;
          const city = P.cityModel("city", 0x3a6fd8);
          const y = GF.fineGroundHeight(groundData, tx + 0.5 - x0, ty + 0.5 - y0, cells);
          const cm = new T.Mesh(city.lit, M.modelMaterials().lit);
          cm.position.set(tx + 0.5, y, ty + 0.5);
          cm.castShadow = cm.receiveShadow = true;
          group.add(cm);
        }
      }
    };

    const plane = M.planeUniforms();
    M.setPlane(plane, "solarius");
    const plain = M.groundMaterial(false, plane);
    const wayMat = M.groundMaterial(true, plane);
    const sea = M.waterMaterial({ value: 3 }, plane);
    const rivMat = M.riverMaterial({ value: 3 }, plane);
    const TM = M.modelMaterials();

    const m256 = GF.simplifyChunkGround(g32, 0, 0, 16, 16, 256);
    const m1024 = GF.simplifyChunkGround(g32, 0, 0, 16, 16, 1024);

    const set = [
      ["Today", buildThreeChunk(gridToMesh(g8, 8), plain, sea)],
      ["x2 (256)", buildThreeChunk(m256, plain, sea)],
      ["x4 (512)", buildThreeChunk(m512, plain, sea)],
      ["x8 (1024)", buildThreeChunk(m1024, plain, sea)],
      ["x16 (2048)", buildThreeChunk(gridToMesh(g32, 32), plain, sea)],
      ["Today shape x16", buildThreeChunk(gridToMesh(smooth32, 32), plain, sea)],
    ];

    for (const [name, g] of set) {
      log.push(`${name}: ${(g.userData.tris / 256).toFixed(0)} tris/tile, ${(g.userData.bytes / 1e6).toFixed(2)} MB`);
    }

    const gl = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = T.PCFShadowMap;
    const c = gl.getContext();

    const trees = RE.chunkTrees(map, 0, 0, 16, 16);
    const addTrees = (s, g, cells, mapObj = map, treeList = trees) => {
      for (const k of P.TREES) {
        const L = treeList.filter((t) => t.kind === k);
        if (!L.length) continue;
        const geo = P.treeModel(k, 2).lit;
        const inst = new T.InstancedMesh(geo, TM.lit, L.length);
        L.forEach((t, j) => {
          const y = cells === 8 ? RE.groundHeight(g, t.x, t.y) : GF.fineGroundHeight(g, t.x, t.y, cells);
          inst.setMatrixAt(
            j,
            new T.Matrix4().compose(
              new T.Vector3(t.x, y - 0.01, t.y),
              new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), j * 2.4),
              new T.Vector3(1, 1, 1).multiplyScalar(y < 0.04 ? 0 : t.size),
            ),
          );
          inst.setColorAt(j, new T.Color(1, 1, 1).multiplyScalar(0.9 + ((j * 7) % 11) * 0.02));
        });
        inst.castShadow = inst.receiveShadow = true;
        s.add(inst);
      }
    };

    const scene = (g, look, planeName = "solarius", reach = 9, withTrees = true, treeGround = g8, treeCells = 8) => {
      const s = new T.Scene();
      const pl = PL.PLANE_LOOKS[planeName];
      s.background = new T.Color(pl.far);
      const sun = new T.DirectionalLight(pl.sun, pl.sunPower);
      sun.position.set(look[0] - 22, 26, look[1] + 9);
      sun.target.position.set(look[0], 0, look[1]);
      s.add(sun.target);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.bias = -0.0008;
      sun.shadow.normalBias = 0.02;
      Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 60 });
      s.add(sun, new T.HemisphereLight(pl.sky, pl.bounce, pl.ambient), g);
      if (withTrees) addTrees(s, treeGround, treeCells);
      return s;
    };

    const FOV = 35;
    const camera = (zoom, pitch, h, w, look) => {
      const d = 1080 / (2 * Math.tan((FOV * Math.PI) / 360) * 48 * zoom);
      const cam = new T.PerspectiveCamera((2 * Math.atan((Math.tan((FOV * Math.PI) / 360) * h) / 1080) * 180) / Math.PI, w / h, 0.1, 200);
      cam.position.set(look[0], Math.sin(pitch) * d, look[1] + Math.cos(pitch) * d);
      cam.lookAt(look[0], 0, look[1]);
      return cam;
    };

    const panels = (name, cols, w, h, list, zoom, pitch, look, wire = false, planeName = "solarius") => {
      M.setPlane(plane, planeName);
      const cv = document.createElement("canvas");
      cv.width = w * cols;
      cv.height = h * Math.ceil(list.length / cols);
      const x = cv.getContext("2d");
      list.forEach((item, n) => {
        const [title, g, opts = {}] = item;
        const s = scene(g, opts.look ?? look, planeName, opts.reach ?? 9, opts.trees !== false, opts.treeGround ?? g32, opts.treeCells ?? 32);
        if (wire || opts.wire) {
          const targets = Array.isArray(opts.wireGeos) ? opts.wireGeos : [g.userData.geo];
          for (const geo of targets) {
            if (!geo) continue;
            const m = new T.LineSegments(new T.WireframeGeometry(geo), new T.LineBasicMaterial({ color: 0, transparent: true, opacity: 0.35 }));
            m.position.y = 0.004;
            s.add(m);
          }
        }
        gl.setPixelRatio(1);
        gl.setSize(w, h);
        gl.render(s, camera(opts.zoom ?? zoom, opts.pitch ?? pitch, h, w, opts.look ?? look));
        const e = c.getError();
        if (e) log.push("GLERR " + e);
        const X = (n % cols) * w;
        const Y = Math.floor(n / cols) * h;
        x.drawImage(gl.domElement, X, Y);
        const trisLabel = g.userData?.tris ? `: ${Math.round(g.userData.tris / 256).toLocaleString("en")} per tile` : "";
        const txt = `${title}${trisLabel}`;
        x.lineJoin = "round";
        x.textAlign = "center";
        x.font = "bold 24px sans-serif";
        x.lineWidth = 5;
        x.strokeStyle = "#000";
        x.strokeText(txt, X + w / 2, Y + 32);
        x.fillStyle = "#fff";
        x.fillText(txt, X + w / 2, Y + 32);
        if (n % cols) x.fillRect(X - 1, Y, 2, h);
        if (Y) x.fillRect(X, Y - 1, w, 2);
      });
      img[name] = cv.toDataURL("image/png");
    };

    panels("land-mountains", 3, 760, 640, set, 2, 0.74, [8.6, 7.2]);
    panels("land-mountain-close", 2, 1000, 720, [set[0], set[2], set[3], set[4]], 4, 0.62, [10.2, 7.2]);
    panels("land-desert", 3, 760, 560, [set[0], set[1], set[2], set[3], set[4], set[5]], 2, 0.74, [4.6, 11.2]);
    panels("land-default", 3, 760, 700, [set[0], set[1], set[2], set[3], set[4], set[5]], 0.75, 0.95, [8, 8]);
    panels("land-wire", 3, 760, 640, [set[0], set[1], set[2]], 2, 0.74, [8.6, 7.2], true);

    // Biomes close-up sheet: rocky coast, hills with runnels, swamp, tundra, river+road+city pad, blight.
    {
      // Custom showcase map for biomes: rocky headlands vs sandy bay, clear hills with runnels, river+road+city+blight.
      const bioRows = [
        "oooooooooooooooo",
        "ooossssooossssoo",
        "ooshmhhssshhhsoo",
        "oosmmhggsshhggso",
        "ooshhgggggghggso",
        "oosgggggggggggso",
        "oosgggghhhhgggso",
        "oosggggghhhgggso",
        "oosgggggggggggso",
        "oosdggghmmmgggso",
        "oosddgghmmMgggso",
        "oosdddggwwwttgso",
        "oosddddgwwwttgso",
        "ooossssggggttsso",
        "oooooossssssssoo",
        "oooooooooooooooo",
      ];
      const bioTerr = new Map();
      for (let y = 0; y < HT; y++) {
        for (let x = 0; x < WD; x++) {
          const ch = (bioRows[y] || "o".repeat(16))[x] ?? "o";
          bioTerr.set(y * WD + x, TA.TERRAIN_IDS.indexOf(K[ch]));
        }
      }
      const ways = new Map([
        [5 * WD + 6, WA.WAY_RIVER],
        [5 * WD + 7, WA.WAY_RIVER],
        [5 * WD + 8, WA.WAY_RIVER],
        [6 * WD + 8, WA.WAY_RIVER],
        [7 * WD + 8, WA.WAY_RIVER | WA.WAY_ROAD],
        [7 * WD + 7, WA.WAY_ROAD],
        [7 * WD + 6, WA.WAY_ROAD],
        [7 * WD + 5, WA.WAY_ROAD],
      ]);
      const pads = new Map([[7 * WD + 5, RE.SITE_PAD]]);
      const flat = new Set([7 * WD + 5, 5 * WD + 6, 5 * WD + 7, 5 * WD + 8, 6 * WD + 8, 7 * WD + 8]);
      const blight = new Set([5 * WD + 10, 6 * WD + 10]);
      const bioMap = {
        width: WD,
        height: HT,
        states: TS.tileStates(WD, HT, bioTerr, [...bioTerr.keys()]),
        plane: "solarius",
        flat,
        ways,
        pads,
        blight,
      };
      const gBio = GF.sampleFineGround(bioMap, 0, 0, 16, 16);
      const mBio = GF.simplifyChunkGround(gBio, 0, 0, 16, 16, 512);
      const bioTrees = RE.chunkTrees(bioMap, 0, 0, 16, 16);

      const makeBioScene = () => {
        const grp = buildThreeChunk(mBio, plain, sea);
        addWaysAndPads(grp, bioMap, 0, 0, 16, 16, gBio, 32, plane, rivMat, wayMat);
        addTrees(grp, gBio, 32, bioMap, bioTrees);
        return grp;
      };

      panels("land-biomes", 3, 760, 600, [
        ["Rocky coast vs sandy bay", makeBioScene(), { look: [4.5, 2.8], zoom: 2.8, pitch: 0.65, trees: false }],
        ["Hills & runnels", makeBioScene(), { look: [9.0, 6.4], zoom: 3.0, pitch: 0.68, trees: false }],
        ["Swamp", buildThreeChunk(m512, plain, sea), { look: [10.8, 12.2], zoom: 3.2, pitch: 0.68 }],
        ["Tundra", buildThreeChunk(m512, plain, sea), { look: [13.2, 10.4], zoom: 3.2, pitch: 0.68 }],
        ["River, road, city pad & blight", makeBioScene(), { look: [7.5, 6.5], zoom: 2.6, pitch: 0.72, trees: false }],
        ["Volcano & ridges", buildThreeChunk(m512, plain, sea), { look: [9.5, 7.3], zoom: 3.2, pitch: 0.62 }],
      ], 2.5, 0.7, [8, 8]);
    }

    // Lunarius sheet
    {
      const myrMap = makeIslandMap("lunarius");
      const gM0 = RE.chunkGround(new RE.Relief(myrMap), 0, 0, 16, 16);
      const gM32 = GF.sampleFineGround(myrMap, 0, 0, 16, 16);
      const mM512 = GF.simplifyChunkGround(gM32, 0, 0, 16, 16, 512);
      const mMFull = gridToMesh(gM32, 32);
      panels("land-lunarius", 3, 760, 640, [
        ["Lunarius Today", buildThreeChunk(gridToMesh(gM0, 8), plain, sea), { look: [8.6, 7.2], zoom: 2, pitch: 0.74, treeGround: gM0, treeCells: 8 }],
        ["Lunarius x4 (512)", buildThreeChunk(mM512, plain, sea), { look: [8.6, 7.2], zoom: 2, pitch: 0.74, treeGround: gM32 }],
        ["Lunarius x16 (2048)", buildThreeChunk(mMFull, plain, sea), { look: [8.6, 7.2], zoom: 2, pitch: 0.74, treeGround: gM32 }],
        ["Lunarius Desert & Coast", buildThreeChunk(mM512, plain, sea), { look: [4.6, 11.2], zoom: 2, pitch: 0.74, treeGround: gM32 }],
        ["Lunarius Swamp & Tundra", buildThreeChunk(mM512, plain, sea), { look: [12.0, 11.5], zoom: 2.6, pitch: 0.7, treeGround: gM32 }],
        ["Lunarius Island", buildThreeChunk(mM512, plain, sea), { look: [8, 8], zoom: 0.75, pitch: 0.95, treeGround: gM32 }],
      ], 2, 0.74, [8.6, 7.2], false, "lunarius");
    }

    // Seam sheet: two chunks meeting at x=16 and over the east-west seam x=32 -> x=0
    {
      const seamTerr = new Map();
      for (let y = 0; y < HT; y++) {
        for (let x = 0; x < WD; x++) {
          let t = "grassland";
          if (y < 2 || y > 17) t = "ocean";
          else if (x >= 14 && x <= 17 && y >= 5 && y <= 10) t = "mountains";
          else if ((x <= 2 || x >= 29) && y >= 5 && y <= 10) t = "mountains";
          else if ((x <= 3 || x >= 28) && y >= 11 && y <= 15) t = "desert";
          else if (x >= 13 && x <= 18 && y >= 11 && y <= 14) t = "hills";
          seamTerr.set(y * WD + x, TA.TERRAIN_IDS.indexOf(t));
        }
      }
      const seamMap = { width: WD, height: HT, states: TS.tileStates(WD, HT, seamTerr, [...seamTerr.keys()]), plane: "solarius", flat: new Set() };
      const cA = GF.buildFineChunk(seamMap, 0, 0, 16, 16, 512);
      const cB = GF.buildFineChunk(seamMap, 16, 0, 16, 16, 512);
      const gA = buildThreeChunk(cA, plain, sea, [0, 0]);
      const gB = buildThreeChunk(cB, plain, sea, [0, 0]);
      const gAWrap = buildThreeChunk(cA, plain, sea, [32, 0]);

      const pair1 = new T.Group();
      pair1.add(gA, gB);
      const pair2 = new T.Group();
      pair2.add(gB.clone(), gAWrap);

      panels("land-seam", 2, 900, 650, [
        ["Border x=16 (solid)", pair1, { look: [16, 8], zoom: 2.5, pitch: 0.65, trees: false }],
        ["Border x=16 (wire)", pair1, { look: [16, 8], zoom: 2.5, pitch: 0.65, trees: false, wire: true, wireGeos: [gA.userData.geo, gB.userData.geo] }],
        ["E-W Seam x=32/0 (solid)", pair2, { look: [32, 9], zoom: 2.5, pitch: 0.65, trees: false }],
        ["E-W Seam x=32/0 (wire)", pair2, { look: [32, 9], zoom: 2.5, pitch: 0.65, trees: false, wire: true, wireGeos: [gB.userData.geo, gAWrap.userData.geo] }],
      ], 2.5, 0.65, [16, 8]);
    }

    return { log, img };
  }, rendererSrc);

  console.log(out.log.join("\n"));
  for (const [name, data] of Object.entries(out.img)) {
    writeFileSync(`${outDir}/${name}.png`, Buffer.from(data.split(",")[1], "base64"));
  }
} finally {
  await browser.close();
  await server.close();
}
