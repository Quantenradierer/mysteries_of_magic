// Renders the pictures of the panels from their 3D models (docs/art/pictures-3d.md) into packages/skins/placeholder:
//   node scripts/render-pictures.mjs [part of a file name ...]      with OUT=<dir> somewhere else
// It starts its own dev server. It needs a GPU to be quick.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = process.env.OUT ?? join(root, "../skins/placeholder");
const only = process.argv.slice(2);
const server = await createServer({ root, logLevel: "error", server: { port: 0, host: "127.0.0.1", hmr: false, watch: null } });
await server.listen();
let browser;
let page;
// Without memory for the picture the GPU drops the context, and what is drawn from then on is empty: never save that.
let lost = false;
let bad = 0;
const open = async () => {
  await browser?.close();
  browser = await chromium.launch({ args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist"] });
  page = await browser.newPage();
  page.on("pageerror", (e) => console.error("page:", e.message));
  page.on("console", (m) => {
    if (m.text().includes("CONTEXT_LOST")) lost = true;
    if (m.type() === "error" || m.type() === "warning") console.error(m.type(), m.text().slice(0, 900));
  });
  await page.goto(`${server.resolvedUrls.local[0]}studio.html`);
  await page.waitForFunction(() => window.mystStudio, null, { timeout: 60_000 });
  lost = false;
};
try {
  await open();
  const names = (await page.evaluate(() => window.mystStudio.names())).filter((n) => only.length === 0 || only.some((o) => n.includes(o)));
  // Every picture leaves something on the GPU; a fresh browser now and then gives it back.
  const shoot = async (name) => {
    const data = await page.evaluate((n) => window.mystStudio.shoot(n), name);
    await page.evaluate(() => new Promise((done) => setTimeout(done)));
    if (lost) throw new Error("the WebGL context was lost (GPU memory full?)");
    return data;
  };
  for (const [i, name] of names.entries()) {
    const start = Date.now();
    try {
      if (i > 0 && i % 25 === 0) await open();
      const data = await shoot(name).catch(async () => {
        await open();
        return shoot(name);
      });
      const bytes = Buffer.from(data.slice(data.indexOf(",") + 1), "base64");
      mkdirSync(dirname(join(out, name)), { recursive: true });
      writeFileSync(join(out, name), bytes);
      console.log(name, `${(bytes.length / 1024).toFixed(1)} KB`, `${Date.now() - start} ms`);
    } catch (e) {
      bad++;
      console.error("FAILED", name, String(e).slice(0, 600));
    }
  }
} finally {
  await browser?.close();
  await server.close();
}
process.exit(bad ? 1 : 0);
