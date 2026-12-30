// Renders seamless looping animated 3D wizard portrait WebPs (`wizards/<id>.webp`)
// and static grid thumbnails (`wizards/<id>-static.webp`) into packages/skins/placeholder/wizards/:
//   node scripts/render-wizard-loops.mjs [part of a file name ...]
// Requires ffmpeg (libwebp_anim) and Playwright Chromium.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = process.env.OUT ?? join(root, "../skins/placeholder");
const only = process.argv.slice(2);
const FRAMES = Number(process.env.FRAMES ?? 48);
const FPS = Number(process.env.FPS ?? 16);
const QUALITY = Number(process.env.QUALITY ?? 75);
const CONCURRENCY = Math.max(1, Number(process.env.CONCURRENCY ?? 1));

const server = await createServer({ root, logLevel: "error", server: { port: 0, host: "127.0.0.1", hmr: false, watch: null } });
await server.listen();
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let bad = 0;
try {
  let names;
  {
    const probe = await browser.newPage();
    await probe.goto(`${server.resolvedUrls.local[0]}studio.html`);
    await probe.waitForFunction(() => window.mystStudio?.wizardNames, null, { timeout: 60_000 });
    names = (await probe.evaluate(() => window.mystStudio.wizardNames())).filter((n) => only.length === 0 || only.some((o) => n.includes(o)));
    await probe.close();
  }

  let cursor = 0;
  const worker = async () => {
    while (cursor < names.length) {
      const name = names[cursor++];
      const start = Date.now();
      const tmp = mkdtempSync(join(tmpdir(), "mysteries-wizard-loop-"));
      const page = await browser.newPage();
      page.on("pageerror", (e) => console.error("page:", e.message));
      page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") console.error(m.type(), m.text().slice(0, 900)); });
      try {
        await page.goto(`${server.resolvedUrls.local[0]}studio.html`, { timeout: 120_000 });
        await page.waitForFunction(() => window.mystStudio?.wizardNames, null, { timeout: 60_000 });
        await page.evaluate((n) => window.mystStudio.beginLoop(n), name);
        for (let i = 0; i < FRAMES; i++) {
          const t = i / FRAMES;
          const data = await page.evaluate((phase) => window.mystStudio.shootFrame(phase), t);
          const bytes = Buffer.from(data.slice(data.indexOf(",") + 1), "base64");
          writeFileSync(join(tmp, `frame_${String(i).padStart(3, "0")}.png`), bytes);
        }
        await page.evaluate(() => window.mystStudio.endLoop());

        const dest = join(out, name);
        const staticDest = join(out, name.replace(/\.webp$/, "-static.webp"));
        mkdirSync(dirname(dest), { recursive: true });
        execFileSync(
          "ffmpeg",
          [
            "-y",
            "-loglevel", "error",
            "-i", join(tmp, "frame_000.png"),
            "-c:v", "libwebp",
            "-lossless", "0",
            "-q:v", "86",
            staticDest,
          ],
          { stdio: "inherit" },
        );
        execFileSync(
          "ffmpeg",
          [
            "-y",
            "-loglevel", "error",
            "-framerate", String(FPS),
            "-i", join(tmp, "frame_%03d.png"),
            "-c:v", "libwebp_anim",
            "-lossless", "0",
            "-compression_level", "4",
            "-q:v", String(QUALITY),
            "-loop", "0",
            "-an",
            dest,
          ],
          { stdio: "inherit" },
        );
        const sizeKb = (statSync(dest).size / 1024).toFixed(1);
        const staticKb = (statSync(staticDest).size / 1024).toFixed(1);
        console.log(name, `${sizeKb} KB (static ${staticKb} KB)`, `${FRAMES}f@${FPS}fps`, `${Date.now() - start} ms`);
      } catch (e) {
        bad++;
        console.error("FAILED", name, String(e).slice(0, 600));
        await page.evaluate(() => window.mystStudio.endLoop()).catch(() => {});
      } finally {
        await page.close().catch(() => {});
        rmSync(tmp, { recursive: true, force: true });
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, names.length) }, () => worker()));
} finally {
  await browser.close();
  await server.close();
}
process.exit(bad ? 1 : 0);
