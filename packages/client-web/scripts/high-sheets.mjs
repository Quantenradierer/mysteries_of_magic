// Compares ordinary and high-detail unit models (docs/art/high-detail.md):
//   OUT=<dir> node scripts/high-sheets.mjs [name ...]      without names all that are built
// Writes <name>.png: the ordinary model above, the high one below; front, left, back, the game's view, a step and a blow. A last
// row shows eight of each as at the closest battle zoom. Prints the triangles, and how many of them the game camera never sees.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const src = fileURLToPath(new URL("../../renderer/src/", import.meta.url));
const out = process.env.OUT ?? join(tmpdir(), "mysteries-high-sheets");
mkdirSync(out, { recursive: true });
const server = await createServer({ root, logLevel: "error", server: { port: 0, host: "127.0.0.1", hmr: false, watch: null } });
await server.listen();
// Drawn by the processor unless GPU=1: a graphics card whose memory is full refuses shaders.
const gpu = ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist"];
const browser = await chromium.launch({ args: process.env.GPU ? gpu : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
let bad = 0;
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => { bad++; console.error("page:", e.message); });
  page.on("console", (m) => { if (/Shader Error|INVALID/.test(m.text())) { bad++; console.error("page:", m.text().slice(0, 1500)); } });
  await page.goto(`${server.resolvedUrls.local[0]}models.html`);
  await page.waitForFunction(() => window.mystModels, null, { timeout: 60_000 });
  const names = await page.evaluate(async ([src, only, things]) => {
    const load = (f) => import(`/@fs${src}${f}`);
    const T = await import(performance.getEntriesByType("resource").map((e) => e.name).find((n) => /\/three\.js/.test(n)));
    const [K, G, M, MO, F, L] = await Promise.all(["map3d/kit.ts", "map3d/rig.ts", "map3d/materials.ts", "map3d/motion.ts", "map3d/figures/index.ts", "map3d/figures/high/limits.ts"].map(load));
  const EL=[.2,.38,.6,.85,1.15,1.5], AZ=16, RES=768;
  const ids=(n)=>{const a=new Float32Array(n*9);for(let t=0;t<n;t++){const v=t+1;for(let q=0;q<3;q++)a.set([(v&255)/255,((v>>8)&255)/255,((v>>16)&255)/255],t*9+q*3);}return new T.BufferAttribute(a,3);};
  const seen=(m,poses,side,wide=1)=>{const src=m.lit,n=src.attributes.position.count/3,vis=new Uint8Array(n);const g=new T.BufferGeometry();g.setAttribute("position",src.attributes.position.clone());g.setAttribute("aId",ids(n));
   const mat=new T.ShaderMaterial({side,vertexShader:"attribute vec3 aId;flat varying vec3 v;void main(){v=aId;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",fragmentShader:"flat varying vec3 v;void main(){gl_FragColor=vec4(v,1.);}"});
   const s=new T.Scene();s.background=new T.Color(0);const mesh=new T.Mesh(g,mat);mesh.frustumCulled=false;s.add(mesh);const cam=new T.OrthographicCamera(-.48*wide,.48*wide,.48*wide,-.48*wide,.1,12);
   const P0=src.attributes.position,rg=src.attributes.aRig,P1=g.attributes.position,v=new T.Vector3(),w=new T.Vector3();
   for(const pose of poses){if(pose){const mx=G.poseMatrices(m.rig,pose);for(let i=0;i<P0.count;i++){v.fromBufferAttribute(P0,i);w.copy(v).applyMatrix4(mx[rg.getX(i)]);const z=rg.getZ(i);if(z<1)w.lerp(v.applyMatrix4(mx[rg.getY(i)]),1-z);P1.setXYZ(i,w.x,w.y,w.z);}P1.needsUpdate=true;}
    for(const e of EL)for(let a=0;a<AZ;a++){const az=(a+(EL.indexOf(e)%2)/2)/AZ*Math.PI*2;cam.position.set(Math.cos(e)*Math.sin(az)*4,.28+Math.sin(e)*4,Math.cos(e)*Math.cos(az)*4);cam.lookAt(0,.28,0);g2.render(s,cam);c2.readPixels(0,0,RES,RES,c2.RGBA,c2.UNSIGNED_BYTE,buf);let last=0;for(let q=0;q<u32.length;q++){const x=u32[q]&0xffffff;if(x!==last){last=x;if(x&&x<=n)vis[x-1]=1;}}}}
   g.dispose();return vis;};
  const posesOf=(m)=>[{},...[0,1,2,3,4,5,6,7].map(i=>({walk:{at:1+i/8*1.15,cells:4}})),...[.1,.2,.3,.4,.5,.6,.75,.9].map(q=>({strike:q})),{hit:.3},{hit:.6},{idle:.3},{idle:.7}].map(q=>m.rig&&MO.poseOf(m.rig.gait,q)).slice(0,m.rig?undefined:1);
    const gl = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = T.PCFShadowMap;
    const table = new G.PoseTable(256);
    const mats = { solid: M.figureMaterials(table.uniform), ghost: M.figureMaterials(table.uniform, true), still: M.modelMaterials(), stillGhost: M.figureMaterials(undefined, true) };
    const put = (scene, m, places, scale, motion) => {
      const looks = m.rig ? (K.isGhost(m) ? mats.ghost : mats.solid) : K.isGhost(m) ? mats.stillGhost : mats.still;
      for (const [geometry, material] of [[m.lit, looks.lit], [m.glow, looks.glow]]) {
        if (!geometry) continue;
        const mesh = new T.InstancedMesh(geometry, material, places.length);
        const rows = new Float32Array(places.length * 3);
        places.forEach(([x, z, turn], i) => {
          if (m.rig) {
            const row = table.take(m.rig);
            table.write(row, m.rig, MO.poseOf(m.rig.gait, motion ?? {}));
            rows.set([row, 1, 0], i * 3);
          } else rows.set([1, 1, 1], i * 3);
          mesh.setMatrixAt(i, new T.Matrix4().compose(new T.Vector3(x, 0, z), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), turn), new T.Vector3(scale, scale, scale)));
        });
        mesh.instanceColor = new T.InstancedBufferAttribute(rows, 3);
        if (m.rig) mesh.customDepthMaterial = looks.depth;
        mesh.castShadow = mesh.receiveShadow = geometry === m.lit;
        mesh.frustumCulled = false;
        scene.add(mesh);
      }
    };
    const world = () => {
      const s = new T.Scene();
      s.background = new T.Color(0x9db2bf);
      const sun = new T.DirectionalLight(0xffe9c6, 2.5);
      sun.position.set(-8, 14, 9);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.01;
      Object.assign(sun.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5, near: 1, far: 40 });
      const floor = new T.Mesh(new T.PlaneGeometry(80, 80), new T.MeshLambertMaterial({ color: 0x7da252 }));
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      s.add(sun, new T.HemisphereLight(0xdbe8ff, 0x6a5a44, 1.5), floor);
      return s;
    };
    const camel = (n) => n.replace(/-(.)/g, (_, c) => c.toUpperCase());
    // Only the unit's own file: another one that is being worked on may be broken.
    const HIGH = {};
    const THINGS = {};
    for (const n of things) THINGS[n] = await load(`map3d/high/${n}.ts`);
    if (only.length > 0) for (const n of only) if (!THINGS[n]) HIGH[n] = n === "human-swordsmen" ? (await load("map3d/figures/high/index.ts")).HIGH[n] : (await load(`map3d/figures/high/${n}.ts`))[camel(n)];
    else Object.assign(HIGH, (await load("map3d/figures/high/index.ts")).HIGH);
    const build = (made) => { const k = new K.Kit(made.gait, made.ghost); made.build(k, 0x3a6fd8); return k.build(); };
    const joints = (m) => JSON.stringify(m.rig?.joints.map((j) => [j.name, j.parent, j.pivot.map((v) => Math.round(v * 1000))]));
    // After the lit canvas: the driver refuses this one's shader when it comes first.
  const g2=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});g2.setPixelRatio(1);g2.setSize(RES,RES);const c2=g2.getContext();const buf=new Uint8Array(RES*RES*4),u32=new Uint32Array(buf.buffer);
    g2.debug.onShaderError = (c, p, v, f) => console.error("Shader Error", c.isContextLost(), c.getProgramInfoLog(p), c.getShaderInfoLog(v), c.getShaderInfoLog(f));
    window.mystHigh = (name) => {
      const thing = THINGS[name];
      const [low, high] = thing ? [thing.low(0x3a6fd8), thing.high(0x3a6fd8)] : [build(F.finished(name)), build(HIGH[name])];
      const [w, h, near] = [420, 520, 460];
      low.lit.computeBoundingBox();
      const { min, max } = low.lit.boundingBox;
      // A dragon stands further away than a soldier; both fill their pictures.
      const fit = Math.max(thing && !low.rig ? 0.25 : 1, (max.y + 0.05) / 0.72, (Math.max(-min.x, max.x, -min.z, max.z) * 2) / 0.8);
      const mid = thing && !low.rig ? (min.y + max.y) / 2 : Math.max(0.33, (min.y + max.y) / 2);
      const cv = document.createElement("canvas");
      [cv.width, cv.height] = [w * 6, h * 2 + near];
      const pen = cv.getContext("2d");
      const shot = (scene, X, Y, W, HH, fov, pos, look, text) => {
        gl.setPixelRatio(1);
        gl.setSize(W, HH);
        const cam = new T.PerspectiveCamera(fov, W / HH, 0.05, 200);
        cam.position.set(...pos);
        cam.lookAt(...look);
        gl.render(scene, cam);
        pen.drawImage(gl.domElement, X, Y);
        pen.font = "bold 20px sans-serif";
        pen.lineWidth = 4;
        pen.strokeText(text, X + 10, Y + 26);
        pen.fillStyle = "#fff";
        pen.fillText(text, X + 10, Y + 26);
      };
      [low, high].forEach((m, r) => [["front", 0.35, 0.18], ["left", 1.7, 0.18], ["back", 3.5, 0.18], ["game", 0.45, 0.75], ["step", 0.6, 0.3, { walk: { at: 1.3, cells: 3 } }], ["blow", 0.6, 0.3, { strike: 0.5 }]].forEach(([text, turn, pitch, motion], c) => {
        const s = world();
        put(s, m, [[0, 0, turn]], 1, motion);
        shot(s, c * w, r * h, w, h, 17, [0, mid + Math.sin(pitch) * 3.1 * fit, Math.cos(pitch) * 3.1 * fit], [0, mid, 0], `${r ? "high" : "low"} ${K.triangles(m)}, ${text}`);
      }));
      const spots = { troop: [[-1, 1], [0, 1], [1, 1], [-1, 0], [0, 0], [1, 0], [-0.5, -1], [0.5, -1]], four: [[-0.7, 0.7], [0.7, 0.7], [-0.7, -0.7], [0.7, -0.7]], pair: [[-0.9, 0], [0.9, 0]], single: [[0, 0]] }[thing ? (/^(race|set)/.test(name) ? "troop" : /^tree/.test(name) ? "troop" : "single") : L.groupOf(name)].map(([x, z]) => [x * 0.3, z * 0.3, 0.45]);
      [low, high].forEach((m, r) => {
        const s = world();
        put(s, m, spots, 0.68 * 1.1);
        shot(s, r * w * 3, h * 2, w * 3, near, (2 * Math.atan((Math.tan((16 * Math.PI) / 180) * near) / 1080) * 180) / Math.PI, [0, Math.sin(0.75) * 6, Math.cos(0.75) * 6], [0, 0.15, 0], `${r ? "high" : "low"}, closest battle zoom`);
      });
      const vis = seen(high, posesOf(high), T.DoubleSide, fit * 1.15);
      return { low: K.triangles(low), high: K.triangles(high), unseen: vis.length - vis.reduce((a, b) => a + b, 0), same: joints(low) === joints(high), png: cv.toDataURL("image/png") };
    };
    return only.length > 0 ? only : Object.keys(HIGH).filter((n) => HIGH[n] !== F.finished(n));
  }, [src, process.argv.slice(2), process.argv.slice(2).filter((n) => existsSync(`${src}map3d/high/${n}.ts`))]);
  for (const name of names) {
    const r = await page.evaluate((n) => window.mystHigh(n), name);
    const file = join(out, `${name}.png`);
    writeFileSync(file, Buffer.from(r.png.slice(r.png.indexOf(",") + 1), "base64"));
    console.log(`${name}: low ${r.low}, high ${r.high} (${r.unseen} never seen), joints ${r.same ? "same" : "DIFFERENT"}, ${file}`);
  }
} finally {
  await browser.close();
  await server.close();
}
if (bad > 0) process.exit(1);
