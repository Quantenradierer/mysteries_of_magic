// Contact sheets of the 3D models, to judge them by eye (docs/art/models-3d.md, rule 8):
//   OUT=<dir> node scripts/model-sheets.mjs [name ...]      a name with * at its end matches all that begin so
// Each row is one model: front, side, back, the game's view, and the middle of its walk and strike; `<n>.png` holds eight.
// It starts its own dev server, builds nothing and writes only to OUT.
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = process.env.OUT ?? join(tmpdir(), "mysteries-model-sheets");
const only = process.argv.slice(2);
const PAGES = 3;
const ROWS = 8;
const CELL = 250;
mkdirSync(out, { recursive: true });
const server = await createServer({ root, logLevel: "error", server: { port: 0, host: "127.0.0.1", hmr: false, watch: null } });
await server.listen();
const browser = await chromium.launch({ args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist"] });
let bad = 0;
try {
  const open = async () => {
    const page = await browser.newPage({ viewport: { width: CELL, height: CELL }, deviceScaleFactor: 1 });
    page.on("pageerror", (e) => { bad++; console.error("page:", e.message); });
    await page.goto(`${server.resolvedUrls.local[0]}models.html`);
    await page.waitForFunction(() => window.mystModels, null, { timeout: 60_000 });
    await page.evaluate(() => window.mystModels.plain());
    return page;
  };
  const first = await open();
  const wanted = (n) => only.length === 0 || only.some((o) => (o.endsWith("*") ? n.startsWith(o.slice(0, -1)) : n === o));
  const names = (await first.evaluate(() => window.mystModels.entries.map((e) => e.name))).filter(wanted);
  const sheets = Array.from({ length: Math.ceil(names.length / ROWS) }, (_, i) => names.slice(i * ROWS, i * ROWS + ROWS));
  const pages = [first, ...(await Promise.all(Array.from({ length: Math.min(PAGES, sheets.length) - 1 }, open)))];
  let next = 0;
  await Promise.all(pages.map(async (page) => {
    while (next < sheets.length) {
      const at = next++;
      const data = await page.evaluate(async ({ names, cell }) => {
        const m = window.mystModels;
        const gl = document.querySelector("main canvas");
        const sheet = Object.assign(document.createElement("canvas"), { width: cell * 6, height: cell * names.length });
        const pen = sheet.getContext("2d");
        pen.font = "bold 15px sans-serif";
        names.forEach((name, row) => {
          m.show(name);
          const built = m.entries.find((e) => e.name === name).build(0x3a6fd8);
          built.lit.computeBoundingBox();
          const box = built.lit.boundingBox;
          if (built.glow) { built.glow.computeBoundingBox(); box.union(built.glow.boundingBox); }
          const [w, h, d] = ["x", "y", "z"].map((a) => box.max[a] - box.min[a]);
          const far = Math.max(0.12, h, Math.hypot(w, d) * 0.85) * 2.5;
          const count = (built.lit.getAttribute("position").count + (built.glow?.getAttribute("position").count ?? 0)) / 3;
          const limit = m.entries.find((e) => e.name === name).limit;
          [[0, 0.12], [Math.PI / 2, 0.12], [Math.PI, 0.12], [0.6, 0.78], [0.6, 0.3, { walk: { at: 1.3, cells: 3 } }], [0.6, 0.3, { strike: 0.5 }]].forEach(([yaw, pitch, motion], col) => {
            m.pose(motion ?? {});
            m.view(yaw, pitch, far, (box.max.y + Math.min(0, box.min.y)) / 2);
            pen.drawImage(gl, col * cell, row * cell, cell, cell);
          });
          pen.fillStyle = limit && count > limit ? "#c00" : "#000";
          pen.fillText(`${name}  ${count}/${limit ?? "-"}`, 6, row * cell + 17);
        });
        return sheet.toDataURL("image/png");
      }, { names: sheets[at], cell: CELL });
      const file = join(out, `${String(at + 1).padStart(2, "0")}.png`);
      writeFileSync(file, Buffer.from(data.slice(data.indexOf(",") + 1), "base64"));
      console.log(file, sheets[at].join(" "));
    }
  }));
} finally {
  await browser.close();
  await server.close();
}
process.exit(bad ? 1 : 0);
