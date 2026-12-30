// Draws the still pictures behind the main menu (src/start-screen/backdrop-*.webp) from the live scene: its first moment,
// without title and menu. Run it after a change to packages/renderer/src/start3d, with the dev server running:
//   node scripts/start-backdrops.mjs http://localhost:5173
import { writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const url = process.argv[2] ?? "http://localhost:5173";
const browser = await chromium.launch({ args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist"] });
for (const [name, width, height, deviceScaleFactor] of [["wide", 1920, 1080, 1], ["tall", 390, 844, 2]]) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor });
  await page.goto(url);
  await page.getByRole("button", { name: "Skip", exact: true }).click({ timeout: 5000 }).catch(() => {});
  await page.waitForFunction(() => document.querySelector(".screen-menu").dataset.scene === "live", null, { timeout: 60_000 });
  // The canvas is drawn and read in one go: it keeps no picture between frames.
  const data = await page.evaluate(() => {
    window.mystStart.scene().hold(undefined, false);
    return document.querySelector("#start-stage canvas").toDataURL("image/webp", 0.68);
  });
  const bytes = Buffer.from(data.slice(data.indexOf(",") + 1), "base64");
  writeFileSync(new URL(`../src/start-screen/backdrop-${name}.webp`, import.meta.url), bytes);
  console.log(name, width, height, bytes.length);
  await page.close();
}
await browser.close();
