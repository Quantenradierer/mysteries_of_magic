// The developer page of all 3D models (`/models.html` on the dev server; not part of the built game). It shows each model,
// finished or stand-in, turns it, plays its motions and counts its triangles against the limit of docs/art/models-3d.md.
// `window.mystModels` drives it from a script: `show(name)`, `view(yaw, pitch, distance)`, `pose(motion)`.
import { CircleGeometry, Color, DirectionalLight, DynamicDrawUsage, Group, HemisphereLight, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, PCFShadowMap, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import { AnimKind, AnimationScheduler } from "../src/battle-animation";
import { type Entry, catalogue } from "../src/map3d/catalogue";
import { isGhost, type ModelGeometry, triangles } from "../src/map3d/kit";
import { figureMaterials, modelMaterials } from "../src/map3d/materials";
import { type Motion, poseOf } from "../src/map3d/motion";
import { PoseTable } from "../src/map3d/rig";

const BANNERS: Record<string, number> = { blue: 0x3a6fd8, red: 0xc23b3b, green: 0x3f9a4a, purple: 0x8a4fc0, yellow: 0xe0b030 };
const MOTIONS = ["walk", "before", "strike", "shoot", "hit", "idle"] as const;
type MotionName = (typeof MOTIONS)[number];

const content = (import.meta as unknown as { glob(pattern: string, options: { eager: true; import: "default" }): Record<string, unknown> }).glob("../../../data/core-content/content/*.json", { eager: true, import: "default" });
const units: { id: string; figures: number }[] = [];
const search = (v: unknown): void => {
  if (Array.isArray(v)) v.forEach(search);
  else if (v && typeof v === "object") {
    const o = v as { id?: unknown; combat?: { figures?: number } };
    if (typeof o.id === "string" && /^core:unit\/[^/]+$/.test(o.id) && !units.some((u) => u.id === o.id)) units.push({ id: o.id, figures: o.combat?.figures ?? 1 });
    Object.values(o).forEach(search);
  }
};
Object.values(content).forEach(search);
const entries = catalogue(units);

document.body.innerHTML = `<style>
  body{margin:0;display:grid;grid-template-columns:270px 1fr;height:100vh;font:14px system-ui,sans-serif;background:#20252b;color:#e6e9ec}
  nav{overflow:auto;padding:8px;background:#171b20} nav h2{font-size:13px;margin:12px 4px 4px;color:#9fb0bf}
  nav button{display:flex;width:100%;justify-content:space-between;gap:8px;border:0;background:none;color:inherit;font:inherit;padding:3px 6px;cursor:pointer;text-align:left;border-radius:4px}
  nav button.on{background:#35506b} nav small{color:#8b98a5} nav .made{color:#8fd694} nav .over{color:#ff8a7a}
  main{position:relative;overflow:hidden} main canvas{display:block;width:100%;height:100%;cursor:grab}
  #bar{position:absolute;left:12px;top:12px;display:flex;gap:6px;flex-wrap:wrap;align-items:center} #bar button,#bar select{font:inherit;padding:5px 10px}
  #info{position:absolute;left:12px;bottom:12px;background:#0008;padding:6px 10px;border-radius:6px}
  body.plain nav,body.plain #bar,body.plain #info{display:none} body.plain{grid-template-columns:1fr}
</style><nav><input id="find" placeholder="Search" style="width:92%"><label><input type="checkbox" id="made"> finished only</label><div id="list"></div></nav>
<main><div id="bar"></div><div id="info"></div></main>`;
const [main, bar, info, list] = ["main", "#bar", "#info", "#list"].map((q) => document.querySelector<HTMLElement>(q)!) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement];

const gl = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
gl.setPixelRatio(Math.min(2, devicePixelRatio));
gl.shadowMap.enabled = true;
gl.shadowMap.type = PCFShadowMap;
main.prepend(gl.domElement);
const scene = new Scene();
scene.background = new Color(0x8fa3ae);
const camera = new PerspectiveCamera(26, 1, 0.05, 60);
// The light of the battlefield.
const sun = new DirectionalLight(0xffecd0, 2.5);
sun.position.set(-3, 5, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.01;
Object.assign(sun.shadow.camera, { left: -1.4, right: 1.4, top: 1.4, bottom: -1.4, near: 1, far: 12 });
const floor = new Mesh(new CircleGeometry(40, 48).rotateX(-Math.PI / 2), new MeshLambertMaterial({ color: 0x6b9a4a }));
floor.receiveShadow = true;
const holder = new Group();
scene.add(new HemisphereLight(0xdbe8ff, 0x6a5a44, 1.5), sun, floor, holder);

const poses = new PoseTable(8);
const posed = figureMaterials(poses.uniform);
const ghosts = figureMaterials(poses.uniform, true);
const plain = modelMaterials();
/** For finished models without joints: the scenery of the battlefield. */
const still = figureMaterials();
let entry: Entry = entries.find((e) => e.name === "human-swordsmen") ?? entries[0]!;
let model: ModelGeometry | undefined;
let row = -1;
let banner = BANNERS.blue!;
let [yaw, pitch, distance, spin, loop] = [0.6, 0.35, 3, false, false];
let middle = 0.35;
let frame = 0;
let last = 0;
let running = false;

const scheduler = new AnimationScheduler({ start: () => { running = true; last = performance.now(); ask(); }, stop: () => { running = false; } });

function ask(): void {
  if (frame === 0) frame = requestAnimationFrame(tick);
}
function tick(now: number): void {
  frame = 0;
  const dt = now - last;
  last = now;
  if (running) scheduler.tick(dt);
  if (spin) yaw += dt * 0.0009;
  paint();
  if (running || spin) ask();
}
function paint(): void {
  const { clientWidth: w, clientHeight: h } = main;
  if (gl.domElement.clientWidth !== w || gl.domElement.width !== Math.round(w * gl.getPixelRatio()) || gl.domElement.height !== Math.round(h * gl.getPixelRatio())) gl.setSize(w, h, false);
  const look = (d: number): void => {
    camera.position.set(Math.sin(yaw) * Math.cos(pitch) * d, middle + Math.sin(pitch) * d, Math.cos(yaw) * Math.cos(pitch) * d);
    camera.lookAt(0, middle, 0);
  };
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  look(distance);
  gl.setScissorTest(false);
  gl.setViewport(0, 0, w, h);
  gl.render(scene, camera);
  if (document.body.classList.contains("plain")) return;
  // In the corner: the size it has in the game, a tile being about 80 pixels.
  camera.aspect = 1;
  camera.updateProjectionMatrix();
  look(120 / 80 / (2 * Math.tan((camera.fov * Math.PI) / 360)));
  gl.setScissorTest(true);
  gl.setViewport(w - 130, 10, 120, 120);
  gl.setScissor(w - 130, 10, 120, 120);
  gl.render(scene, camera);
}

function show(name: string): boolean {
  const next = entries.find((e) => e.name === name);
  if (!next) return false;
  scheduler.finish();
  entry = next;
  holder.clear();
  model?.lit.dispose();
  model?.glow?.dispose();
  if (row >= 0) poses.give(row);
  row = -1;
  model = entry.build(banner);
  model.lit.computeBoundingBox();
  middle = (model.lit.boundingBox!.max.y + Math.min(0, model.lit.boundingBox!.min.y)) / 2;
  if (model.rig) row = poses.take(model.rig);
  const moving = isGhost(model) ? ghosts : posed;
  for (const [geometry, material] of [[model.lit, model.rig ? moving.lit : model.lit.getAttribute("aRig") ? still.lit : plain.lit], [model.glow, model.rig ? moving.glow : plain.glow]] as const) {
    if (!geometry) continue;
    const mesh = new InstancedMesh(geometry, material, 1);
    mesh.setMatrixAt(0, new Matrix4());
    if (model.rig) {
      mesh.instanceColor = new InstancedBufferAttribute(new Float32Array([row, 1, 0]), 3).setUsage(DynamicDrawUsage);
      mesh.customDepthMaterial = moving.depth;
    }
    mesh.castShadow = mesh.receiveShadow = geometry === model.lit;
    mesh.frustumCulled = false;
    holder.add(mesh);
  }
  const count = triangles(model);
  info.innerHTML = `<b>${entry.name}</b> · ${entry.finished ? "finished" : "stand-in"} · ${count} triangles${entry.limit ? ` of ${entry.limit}` : " (no limit in the list)"}${entry.limit && count > entry.limit ? " · TOO MANY" : ""}<br>Parts: ${model.rig ? model.rig.joints.map((j) => j.name).join(", ") : "none"}`;
  document.querySelectorAll<HTMLElement>("nav button").forEach((b) => b.classList.toggle("on", b.dataset.name === entry.name));
  document.querySelectorAll<HTMLButtonElement>("#bar [data-motion]").forEach((b) => (b.disabled = !model!.rig || ((b.dataset.motion === "shoot" || b.dataset.motion === "before") && !model!.rig.gait[b.dataset.motion])));
  history.replaceState(null, "", `#${encodeURIComponent(entry.name)}`);
  ask();
  return true;
}

function pose(motion: Motion): void {
  if (model?.rig) poses.write(row, model.rig, poseOf(model.rig.gait, motion));
  ask();
}

const LONG: Record<MotionName, number> = { walk: 4, before: 2, strike: 2, shoot: 2.2, hit: 2, idle: 4 };
function play(name: MotionName): void {
  if (!model?.rig) return;
  scheduler.finish();
  const kind = name === "walk" || name === "idle" ? AnimKind.Walk : name === "shoot" ? AnimKind.Ranged : AnimKind.Melee;
  const shown = model;
  scheduler.play(kind, (p) => pose(p >= 1 ? {} : name === "walk" ? { walk: { at: p * 4, cells: 4 } } : { [name]: p }), () => { if (loop && model === shown) setTimeout(() => play(name), 250); }, LONG[name]);
}

function button(text: string, act: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.textContent = text;
  b.onclick = act;
  bar.append(b);
  return b;
}
for (const name of MOTIONS) button(name, () => play(name)).dataset.motion = name;
const toggle = (text: string, act: (on: boolean) => void): void => {
  const b = button(text, () => { const on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", String(on)); b.style.outline = on ? "2px solid #ffd166" : ""; act(on); });
};
toggle("repeat", (on) => (loop = on));
toggle("turn", (on) => { spin = on; last = performance.now(); ask(); });
for (const [text, at] of [["front", 0], ["side", Math.PI / 2], ["back", Math.PI]] as const) button(text, () => { yaw = at; pitch = 0.12; ask(); });
button("game view", () => { yaw = 0.6; pitch = 0.78; ask(); });
const choice = document.createElement("select");
choice.innerHTML = Object.keys(BANNERS).map((b) => `<option>${b}</option>`).join("");
choice.onchange = () => { banner = BANNERS[choice.value]!; show(entry.name); };
bar.append(choice);

const counted = new Map<string, number>();
function fill(): void {
  if (!list.isConnected) return;
  const word = document.querySelector<HTMLInputElement>("#find")!.value.toLowerCase();
  const only = document.querySelector<HTMLInputElement>("#made")!.checked;
  list.replaceChildren();
  let group = "";
  for (const e of entries) {
    if ((only && !e.finished) || !e.name.includes(word)) continue;
    if (e.group !== group) {
      const h = document.createElement("h2");
      h.textContent = group = e.group;
      list.append(h);
    }
    const b = document.createElement("button");
    const n = counted.get(e.name);
    b.dataset.name = e.name;
    b.classList.toggle("on", e.name === entry.name);
    b.innerHTML = `<span class="${e.finished ? "made" : ""}">${e.name}</span><small class="${n && e.limit && n > e.limit ? "over" : ""}">${n ?? "…"}${e.limit ? ` / ${e.limit}` : ""}</small>`;
    b.onclick = () => show(e.name);
    list.append(b);
  }
}
document.querySelector<HTMLInputElement>("#find")!.oninput = fill;
document.querySelector<HTMLInputElement>("#made")!.onchange = fill;
// Counting builds every model once; it runs a little at a time beside the page.
const waiting = [...entries];
const count = (): void => {
  const until = performance.now() + 12;
  while (waiting.length > 0 && performance.now() < until) {
    const e = waiting.shift()!;
    const m = e.build(banner);
    counted.set(e.name, triangles(m));
    m.lit.dispose();
    m.glow?.dispose();
  }
  if (waiting.length > 0) setTimeout(count, 8);
  else fill();
};

let held: { x: number; y: number } | undefined;
gl.domElement.onpointerdown = (e) => { held = { x: e.clientX, y: e.clientY }; gl.domElement.setPointerCapture(e.pointerId); };
gl.domElement.onpointerup = () => { held = undefined; };
gl.domElement.onpointermove = (e) => {
  if (!held) return;
  yaw -= (e.clientX - held.x) * 0.01;
  pitch = Math.min(1.5, Math.max(-0.2, pitch + (e.clientY - held.y) * 0.008));
  held = { x: e.clientX, y: e.clientY };
  ask();
};
gl.domElement.onwheel = (e) => { e.preventDefault(); distance = Math.min(12, Math.max(0.6, distance * (e.deltaY < 0 ? 0.88 : 1.14))); ask(); };
new ResizeObserver(ask).observe(main);

fill();
if (!show(decodeURIComponent(location.hash.slice(1)))) show(entry.name);
count();
Object.assign(window, { mystModels: { entries, counted, show, pose, play, view: (y: number, p: number, d: number, m = middle) => { [yaw, pitch, distance, middle] = [y, p, d, m]; paint(); }, floor: (c: number) => { floor.material.color.set(c); paint(); }, plain: () => { document.body.classList.add("plain"); ask(); } } });
