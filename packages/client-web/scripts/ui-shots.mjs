// Pictures of every UI screen at four sizes, to judge the look by eye (docs/ui-visual-guide.md):
//   OUT=<dir> node scripts/ui-shots.mjs [--size=1280,390] [--part=start,game] [--gpu] [--lang=de] [name ...]
// A name with * at its end matches all that begin so. Files are `<screen>@<width>.png`; `audit.json` holds what a script can
// measure: sideways overflow, controls outside the window or cut off, covered controls, tap targets under 40 px, tiny text.
// Each part plays one real game per size. States that a short game does not reach are shown by giving the page made-up
// core views (`stage`), so their numbers are examples. It starts its own dev server, builds nothing and writes only to OUT.
// Not reached: the dialog that names a new city (no settlers in a short game).
// Without --gpu the browser draws in software; the online part needs target/debug/mysteries-server.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer as createSocket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { installStage } from "./ui-shots-stage.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = process.env.OUT ?? join(tmpdir(), "mysteries-ui-shots");
const flags = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith("--")).map((a) => a.slice(2).split("=")));
const only = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const SIZES = [
  { width: 1280, height: 800 },
  { width: 1024, height: 768 },
  { width: 390, height: 844, touch: true },
  { width: 844, height: 390, touch: true },
].filter((s) => !flags.size || flags.size.split(",").includes(String(s.width)));
const PARTS = (flags.part ?? "start,game,stage,battle,end,hotseat,online").split(",");
const wanted = (n) => only.length === 0 || only.some((o) => (o.endsWith("*") ? n.startsWith(o.slice(0, -1)) : n === o));
mkdirSync(out, { recursive: true });

const auditFile = join(out, "audit.json");
const audit = existsSync(auditFile) ? JSON.parse(readFileSync(auditFile, "utf8")) : {};
let bad = 0;

/** Runs in the page: the faults a script can see. */
function measure(touch) {
  const W = innerWidth, H = innerHeight, found = [];
  const name = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${typeof el.className === "string" && el.className ? `.${el.className.trim().split(/\s+/).join(".")}` : ""} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40)}"`;
  const say = (kind, el, more = "") => found.push(`${kind}: ${name(el)} ${more}`.trim());
  if (document.documentElement.scrollWidth > W) found.push(`page wider than the window: ${document.documentElement.scrollWidth} > ${W}`);
  const seen = (el) => {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && Number(s.opacity) > 0.05 && el.checkVisibility();
  };
  // The nearest ancestor that scrolls in a direction: what lies outside it can be reached.
  const scroller = (el, axis) => {
    for (let a = el.parentElement; a; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (/(auto|scroll)/.test(axis === "x" ? s.overflowX : s.overflowY)) return a;
      if (s.position === "fixed") return null;
    }
    return null;
  };
  // With a window open only the window counts: what lies under its scrim is not meant to be used.
  const modal = Array.from(document.querySelectorAll('[role=dialog],[aria-modal=true],[data-panel]')).filter(seen).pop();
  const scope = modal ?? document.body;
  for (const el of scope.querySelectorAll("*")) {
    if (!seen(el) || el.closest(".visually-hidden, .access-list, svg *")) continue;
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    if (/(auto|scroll)/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) say("scrolls sideways", el, `${el.scrollWidth} > ${el.clientWidth}`);
    const own = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
    if (own) {
      const text = el.textContent.trim();
      if (Number.parseFloat(s.fontSize) < (touch ? 12 : 11)) say("small text", el, s.fontSize);
      if (s.overflowX !== "visible" && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) say("text cut off", el, `${el.scrollWidth} > ${el.clientWidth}`);
      if (/\b(undefined|NaN|null)\b|\[object|core:|core:|^[a-z-]+(\/[a-z-]+){1,}$|\{[a-z]+\}/.test(text)) say("raw text", el);
      if ((r.left < -1 || r.right > W + 1) && !scroller(el, "x")) say("text outside the window", el, `${Math.round(r.left)}..${Math.round(r.right)}`);
    }
    if (!el.matches("button,a[href],input,select,summary,[role=tab],[role=radio],[role=menuitem]")) continue;
    const label = el.matches("input[type=checkbox],input[type=radio]") ? el.closest("label") : null;
    const box = (label ?? el).getBoundingClientRect();
    if (touch && !el.disabled && (box.width < 39.5 || box.height < 39.5)) say("small target", el, `${Math.round(box.width)}x${Math.round(box.height)}`);
    if ((box.right > W + 1 || box.left < -1) && !scroller(el, "x")) say("control outside the window", el, `x ${Math.round(box.left)}..${Math.round(box.right)}`);
    if ((box.bottom > H + 1 || box.top < -1) && !scroller(el, "y") && document.documentElement.scrollHeight <= H) say("control outside the window", el, `y ${Math.round(box.top)}..${Math.round(box.bottom)}`);
    const x = box.left + box.width / 2, y = box.top + box.height / 2;
    if (x > 0 && y > 0 && x < W && y < H) {
      const clip = scroller(el, "y")?.getBoundingClientRect();
      if (!clip || (y > clip.top && y < clip.bottom)) {
        const hit = document.elementFromPoint(x, y);
        if (hit && s.pointerEvents !== "none" && !el.disabled && !(label ?? el).contains(hit) && !hit.contains(el)) say("covered", el, `by ${name(hit)}`);
      }
    }
  }
  return [...new Set(found)];
}

// The page speaks the language of --lang (en, or de with its longer words); the steps name buttons in English, and this
// finds the same button in either catalogue.
const lang = flags.lang ?? "en";
const read = (id) => { const c = JSON.parse(readFileSync(new URL(`../../i18n/${id}.json`, import.meta.url), "utf8")); return c.messages ?? c; };
const [english, spoken] = [read("en"), read(lang)];
const L = (text, start = false) => {
  const all = [text].flat().flatMap((one) => [one, ...Object.keys(english).filter((k) => english[k] === one).map((k) => spoken[k])]).filter(Boolean);
  const safe = [...new Set(all)].map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`^(${safe.join("|")})${start ? "" : "$"}`);
};

const port = () => new Promise((resolve) => { const s = createSocket().listen(0, "127.0.0.1", () => { const { port: p } = s.address(); s.close(() => resolve(p)); }); });
const server = await createServer({ root, logLevel: "error", server: { port: 0, host: "127.0.0.1", hmr: false, watch: null } });
await server.listen();
const base = server.resolvedUrls.local[0];
const gpu = "gpu" in flags;
const browser = await chromium.launch({ args: gpu ? ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist"] : ["--disable-gpu", "--disable-gpu-compositing"] });
let games;

/** One size's page with the steps' helpers. */
async function open(size, { tips = false } = {}) {
  const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, hasTouch: Boolean(size.touch), isMobile: Boolean(size.touch), reducedMotion: "reduce", locale: lang === "en" ? "en-US" : lang });
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  page.on("pageerror", (e) => { bad++; console.error(`page@${size.width}:`, e.message); });
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") console.error(`console@${size.width}:`, m.text().slice(0, 300)); });
  if (!tips) await page.addInitScript(() => localStorage.setItem("mysteries.coach-marks.seen", JSON.stringify(["select-unit", "production", "research", "end-turn"])));
  const t = {
    /** The start screen; the page would otherwise come back to the screen it was on. */
    home: async () => { await page.evaluate(() => sessionStorage.clear()).catch(() => {}); await page.goto(base); await page.waitForSelector("#main-menu button"); },
    page, size, phone: Boolean(size.touch), context,
    wait: (ms) => page.waitForTimeout(ms),
    click: (sel) => page.locator(sel).filter({ visible: true }).first().click(),
    button: (label, inside) => (inside ? page.locator(inside) : page).getByRole("button", { name: typeof label === "string" ? L(label) : label }).filter({ visible: true }).first().click(),
    /** Takes the picture and measures the page; `scroll` names an area that is shown at its end as well. */
    shot: async (name, scroll) => {
      if (!wanted(name)) return;
      await page.waitForTimeout(350);
      const take = async (file) => {
        await page.screenshot({ path: join(out, `${file}@${size.width}.png`), animations: "disabled" });
        audit[`${file}@${size.width}`] = await page.evaluate(measure, Boolean(size.touch));
        console.log(`${file}@${size.width}`, audit[`${file}@${size.width}`].length || "");
      };
      await take(name);
      if (!scroll) return;
      const area = page.locator(scroll).filter({ visible: true }).first();
      const step = await area.evaluate((el) => (el.scrollHeight > el.clientHeight + 4 ? el.clientHeight * 0.9 : 0)).catch(() => 0);
      for (let i = 2; step && i < 8; i++) {
        const moved = await area.evaluate((el, by) => { const was = el.scrollTop; el.scrollTop += by; return el.scrollTop > was + 2; }, step);
        if (!moved) break;
        await page.waitForTimeout(150);
        await take(`${name}~${i}`);
      }
      await area.evaluate((el) => { el.scrollTop = 0; }).catch(() => {});
    },
    /** A step that fails is named, and the run goes on. */
    step: async (name, run) => {
      try { await run(); } catch (e) { bad++; await page.screenshot({ path: join(out, `fault-${name}@${size.width}.png`) }).catch(() => {}); console.error(`!! ${name}@${size.width}: ${String(e.message).split("\n").slice(0, 3).join(" ")}`); }
    },
  };
  return t;
}

const PAGE = "html";
/** From the start screen into a new real game; `shots` takes the pictures of each step on the way. */
async function newGame(t, shots = false) {
  const { page } = t;
  const shot = shots ? t.shot : async () => {};
  await t.home();
  await page.getByRole("button", { name: L("New Game") }).click();
  const options = page.getByRole("region", { name: L("New game") });
  await shot("setup-options", PAGE);
  if (shots) {
    await options.locator("details.advanced > summary").click();
    await shot("setup-options-advanced", PAGE);
    await options.getByRole("radio", { name: L("Hotseat", true) }).click();
    await shot("setup-options-hotseat", PAGE);
    await options.getByRole("radio").first().click();
  }
  await options.getByRole("button", { name: L("Next") }).click();
  const wizard = page.getByRole("region", { name: L("Choose your wizard") });
  await shot("setup-wizard-empty");
  if (shots) {
    await wizard.getByRole("button", { name: L("Custom wizard") }).click();
    await shot("setup-custom", PAGE);
    await wizard.locator(".custom-name-field input").fill("Seraphine");
    for (const realm of [0, 1]) for (let i = 0; i < 4; i++) await wizard.locator(".shelf-row").nth(realm).locator(".shelf-stepper button").last().click();
    await wizard.locator(".wizard-trait-card input:enabled").first().click({ force: true }).catch(() => {});
    await page.locator("details.rarity-reach-disclosure > summary").click().catch(() => {});
    await shot("setup-custom-filled", PAGE);
    await wizard.getByRole("button", { name: L("Back") }).click();
  }
  await wizard.getByRole("radio").first().check({ force: true });
  await shot("setup-wizard", PAGE);
  await wizard.getByRole("button", { name: L("Next") }).click();
  const setup = page.getByRole("region", { name: L("Choose your spells, race and banner") });
  await shot("setup-choices-empty", PAGE);
  const ok = setup.getByRole("button", { name: L("Next") });
  const cards = setup.getByRole("group", { name: L("Starting spells") }).locator("label.option-card");
  for (let i = 0; i < 60 && (await ok.isDisabled()); i++) {
    const free = await cards.evaluateAll((all) => all.findIndex((c) => { const b = c.querySelector("input"); return !b.disabled && !b.checked; }));
    if (free < 0) break;
    await cards.nth(free).click();
  }
  await setup.getByRole("radiogroup", { name: L("Race") }).getByRole("radio").first().click();
  await setup.getByRole("radiogroup", { name: L("Banner") }).getByRole("radio").nth(1).click();
  await shot("setup-choices", PAGE);
  await ok.click();
  const summary = page.getByRole("region", { name: L("Summary") });
  await shot("setup-summary", PAGE);
  await summary.getByRole("button", { name: L("Start game") }).click();
  await playing(t);
}

async function playing(t) {
  await t.page.waitForSelector('#app[data-route="playing"]', { timeout: 90_000 });
  await t.page.waitForFunction(() => window.mystMap?.ready === true && document.querySelector("#map canvas"), null, { timeout: 90_000 });
  await t.wait(1500);
}

/** Opens a screen as the player does: the top bar, or on a phone the action bar and the More menu. */
async function screen(t, name) {
  const { page } = t;
  if (!t.phone) return page.locator("#screen .topbar").getByRole("button", { name: L(name, true) }).first().click();
  const bar = page.locator(".phone-action-bar").getByRole("button", { name: L(name) });
  if ((await bar.count()) > 0) return bar.click();
  await page.locator(".phone-overflow-btn").click();
  await page.locator(".phone-overflow-menu").getByRole("menuitem", { name: L(name, true) }).click();
}

/** Closes whatever is open, until the map is free. */
async function clear(t) {
  for (let i = 0; i < 14; i++) {
    const over = await t.page.evaluate(() => {
      window.mystStage?.off();
      return Boolean(Array.from(document.querySelectorAll("#overlays [role=dialog], #overlays [data-panel], #game-menu [data-panel], .phone-overflow-menu, .news-panel, #survey-card")).some((e) => e.checkVisibility()));
    });
    if (!over) return;
    await t.page.keyboard.press("Escape");
    await t.wait(200);
    const later = t.page.locator("#dialogs").getByRole("button", { name: L(["Later", "Reject", "No", "OK", "Close"], true) }).filter({ visible: true }).first();
    if ((await later.count()) > 0) await later.click({ timeout: 1500 }).catch(() => {});
  }
}

const capital = (page) => page.evaluate(async (twice) => {
  const c = window.mystMap.pieces().cities.find((x) => x.mine);
  for (let i = 0; i < twice; i++) await window.mystMap.pick(c.x, c.y);
}, 2);

// A second click on a chosen town opens its window; a town that is chosen already needs only one.
const openCity = async (page) => {
  const modal = page.locator("#city-modal").filter({ visible: true });
  for (let i = 0; i < 4 && (await modal.count()) === 0; i++) {
    await page.evaluate(() => { const c = window.mystMap.pieces().cities.find((x) => x.mine); return window.mystMap.pick(c.x, c.y); });
    await page.waitForTimeout(600);
  }
  await modal.waitFor();
};

const parts = {
  // The start screen and everything reached from it, up to the start of a game.
  async start(size) {
    const t = await open(size, { tips: true });
    const { page } = t;
    const menu = async (label) => { await t.home(); await page.getByRole("button", { name: L(label) }).click(); };
    await t.step("main-menu", async () => { await t.home(); await t.wait(1200); await t.shot("main-menu"); });
    await t.step("hall-empty", async () => { await menu("Hall of Fame"); await t.shot("hall-empty"); });
    await t.step("settings", async () => {
      await menu("Settings");
      for (const tab of await page.locator(".settings-tabs [role=tab]").evaluateAll((all) => all.map((e) => e.textContent.trim()))) {
        await page.getByRole("tab", { name: tab, exact: true }).click();
        await t.shot(`settings-${tab.toLowerCase().replace(/\W+/g, "-")}`, "#settings .panel-body");
      }
    });
    await t.step("lobby", async () => { await menu("Multiplayer"); await t.shot("lobby-signin", PAGE); });
    await t.step("credits", async () => { await page.goto(`${base}credits.html`); await t.shot("credits"); });
    await t.step("setup", () => newGame(t, true));
    await t.step("coach", async () => {
      const tip = page.locator(".coach-mark");
      for (let i = 1; i <= 4; i++) { await tip.waitFor({ timeout: 8000 }); await t.shot(`coach-${i}`); await tip.getByRole("button", { name: L("Skip") }).click(); await t.wait(500); }
    });
    await t.step("saved", async () => {
      await screen(t, "Game");
      await t.shot("game-menu");
      await t.button("Save Game", "#game-menu");
      await t.shot("game-save", "#game-menu .panel-body");
      await t.click('#game-menu [data-slot="2"] [data-slot-action="save"]');
      await t.wait(800);
      await t.shot("game-saved");
      await clear(t);
      await screen(t, "Game");
      await t.button("Load Game", "#game-menu");
      await t.shot("game-load", "#game-menu .panel-body");
      await t.home();
      await page.getByRole("button", { name: L("Load Game") }).click();
      await t.shot("menu-load");
    });
    await t.step("hall", async () => {
await page.evaluate(async () => {
        const names = ["Aldric", "Seraphine of the Long Night", "Corvus", "Pyreus", "Lumina", "Shen Wei", "Thornwall", "Ra-Khen", "Shakti", "Brynhild"];
        const hallOfFame = names.map((name, i) => ({ name, race: ["Human", "Dark Elves", "Mantids"][i % 3], score: 7400 - i * 650, percent: 92 - i * 8, turns: 180 + i * 23, difficulty: i % 5, date: `2026-12-${10 + i}T10:00:00Z` }));
        const done = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
        const db = await done(indexedDB.open("mysteries-settings"));
        const kv = () => db.transaction("kv", "readwrite").objectStore("kv");
        const settings = await done(kv().get("MAGIC.SET"));
        await done(kv().put({ ...settings, hallOfFame }, "MAGIC.SET"));
        db.close();
      });
      await menu("Hall of Fame");
      await t.shot("hall");
    });
    await t.context.close();
  },

  // A real game as it is on its first turns.
  async game(size) {
    const t = await open(size);
    const { page } = t;
    await newGame(t);
    await t.step("map", async () => {
      await clear(t);
      await page.evaluate(() => window.mystMap.pick(1, 1)).catch(() => {});
      await t.shot("map");
      if (t.phone) {
        await t.click(".phone-minimap-toggle"); await t.shot("map-minimap"); await t.click(".phone-minimap-toggle");
        await t.click(".phone-overflow-btn"); await t.shot("map-more"); await page.keyboard.press("Escape");
      }
    });
    await t.step("stack", async () => {
      await page.keyboard.press("Tab");
      await t.wait(500);
      await t.shot("map-stack");
      if (t.phone) { await t.click(".phone-sheet-handle"); await t.shot("map-stack-open", ".phone-sheet-details"); await t.click(".phone-sheet-handle"); }
      const go = await page.evaluate(async () => {
        const u = window.mystMap.unit();
        for (const [dx, dy] of [[2, 0], [0, 2], [-2, 0], [0, -2], [2, 2], [1, 0], [0, 1], [-1, 0]]) { await window.mystMap.pick(u.x + dx, u.y + dy); if (window.mystMap.preview()) return true; }
        return false;
      });
      if (go) await t.shot("map-path");
      await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
    });
    await t.step("unit-window", async () => {
      await page.evaluate(() => { const u = window.mystMap.unit(); return window.mystMap.help(u.x, u.y); });
      await page.locator("#unit-window [data-panel]").waitFor();
      await t.shot("unit-window", "#unit-window .panel-body");
      const more = page.locator("#unit-window").getByRole("button", { name: L(["More"], true) });
      if ((await more.count()) > 0) { await more.click(); await t.shot("unit-window-more"); }
      const fact = page.locator("#unit-window .number-tile, #unit-window [data-number] button, #unit-window button[data-number]").first();
      if ((await fact.count()) > 0) { await fact.click(); await t.shot("unit-window-number", "#unit-window .panel-body"); }
      await clear(t);
    });
    await t.step("city", async () => {
      await capital(page);
      await page.locator("#city-modal").waitFor();
      await t.shot("city");
      await page.locator("#city-modal button[data-stat]").first().click();
      await t.shot("city-number", "#city [role=dialog] .panel-body");
      await page.keyboard.press("Escape");
      if ((await page.locator("#city-modal").count()) === 0) await capital(page);
      await page.keyboard.press("c");
      await page.locator("#town-book").waitFor();
      for (const name of await page.locator("#town-book [data-page]").evaluateAll((all) => all.map((e) => e.dataset.page))) {
        await page.locator(`#town-book [data-page="${name}"]`).click();
        await t.shot(`city-book-${name}`, "#city-builds");
      }
      await page.keyboard.press("Escape");
      if ((await page.locator("#city-modal").count()) === 0) await capital(page);
      const rename = page.locator("#city-modal").getByRole("button", { name: L("Rename city", true) }).first();
      if ((await rename.count()) > 0) { await rename.click(); await t.shot("city-rename"); await page.keyboard.press("Escape"); }
      if ((await page.locator("#city-modal").count()) === 0) await capital(page);
      const buy = page.locator("#city-modal").getByRole("button", { name: L(["Buy"], true) }).first();
      if ((await buy.count()) > 0 && (await buy.isEnabled())) { await buy.click(); await t.shot("city-buy"); await page.keyboard.press("Escape"); }
      await clear(t);
    });
    for (const [name, file] of [["Cities", "cities"], ["Armies", "armies"], ["Magic", "magic"], ["Wizards", "wizards"], ["Spells", "spells"]]) {
      await t.step(file, async () => {
        await screen(t, name);
        await page.locator(`#${file} [data-panel]`).first().waitFor();
        await t.shot(file, `#${file} .panel-body`);
        for (const tab of await page.locator(`#${file} [role=tab]`).evaluateAll((all) => all.map((e) => e.dataset.tab).filter(Boolean))) {
          const button = page.locator(`#${file} [role=tab][data-tab="${tab}"]`);
          if ((await button.getAttribute("aria-selected")) === "true") continue;
          await button.click();
          await t.shot(`${file}-${tab}`, `#${file} .panel-body`);
        }
        await clear(t);
      });
    }
    for (const [key, file] of [["F1", "surveyor"], ["F2", "atlas"], ["F4", "power-graph"], ["F6", "news"], ["F7", "treasury"], ["F8", "vizier"]]) {
      await t.step(file, async () => {
        await page.keyboard.press(key);
        await t.wait(400);
        if (key === "F1") await page.locator("#map canvas").hover({ position: { x: size.width / 4, y: size.height / 2.5 } });
        await t.shot(file, ["F1", "F6"].includes(key) ? undefined : `#${{ F2: "atlas", F4: "wizards", F7: "treasury", F8: "cities" }[key]} .panel-body`);
        await clear(t);
      });
    }
    await t.step("help", async () => {
      await screen(t, "Spells");
      const spell = page.locator('#spells [data-help^="spell:"]').first();
      await spell.dispatchEvent("contextmenu");
      if ((await page.locator("#help [data-panel]").count()) === 0) await page.locator("#spells .help-info-btn, #spells [data-info]").first().click().catch(() => {});
      await t.shot("help-spell");
      await clear(t);
      if (!t.phone) { await page.locator("#screen .topbar").getByRole("button", { name: L("Cities") }).hover(); await t.wait(900); await t.shot("tooltip"); }
      const box = await page.locator("#map canvas").boundingBox();
      if (!t.phone) { await page.keyboard.press("c"); await page.mouse.move(box.x + 30, box.y + 40); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 5 }); await t.wait(900); await t.shot("hover-card"); }
    });
    await t.step("turns", async () => {
      await clear(t);
      // The key ends the turn whatever step the turn button shows (Research, Next unit, Next turn). A focused button would take the key.
      const { nextTurn } = JSON.parse(readFileSync(new URL("../../ui/src/keymap.json", import.meta.url), "utf8")).defaults;
      const next = { click: async () => { await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press(nextTurn); } };
      await next.click(); await t.wait(1800);
      await t.shot("turn-2");
      await clear(t);
      for (let i = 0; i < 12; i++) { await clear(t); await next.click({ timeout: 5000 }).catch(() => {}); await t.wait(500); }
      await t.shot("turn-14");
      await clear(t);
      await page.keyboard.press("F6"); await t.wait(400);
      await t.shot("news-late");
    });
    await t.context.close();
  },

  // States a short game does not reach, over the same real game with made-up views.
  async stage(size) {
    const t = await open(size);
    const { page } = t;
    await newGame(t);
    await page.evaluate(installStage);
    const stage = (name, arg) => page.evaluate(([n, a]) => window.mystStage.on(n, a), [name, arg]);
    const top = async (scene, name, file, body = `#${file.split("-")[0]} .panel-body`) => t.step(file, async () => { await clear(t); await stage(scene); await screen(t, name); await t.wait(500); await t.shot(file, body); });
    await top("late", "Armies", "armies-late");
    await t.step("heroes", async () => {
      await t.click('#armies [data-tab="gear"]'); await t.shot("armies-late-gear", "#armies .panel-body");
      const slot = page.locator("#armies .hero-slot, #armies [data-slot]").filter({ visible: true }).first();
      await slot.click(); await t.shot("armies-slot"); await page.keyboard.press("Escape");
      if ((await page.locator("#armies [data-panel]").count()) === 0) { await screen(t, "Armies"); await t.click('#armies [data-tab="gear"]'); }
      const item = page.locator("#armies .vault-item button, #armies .vault button, #armies [data-item]").filter({ visible: true }).first();
      await item.click(); await t.shot("armies-item"); await page.keyboard.press("Escape");
    });
    await t.step("forge", async () => {
      await clear(t); await stage("late"); await screen(t, "Armies"); await t.click('#armies [data-tab="gear"]');
      await page.locator("#armies").getByRole("button", { name: /design|forge|create|entwerf|entwurf|schmied/i }).filter({ visible: true }).first().click();
      await t.shot("forge", "#armies .item-designer .panel-body, #armies .panel-body");
    });
    await top("late", "Magic", "magic-late");
    await top("late", "Wizards", "wizards-late");
    await t.step("diplomacy", async () => {
      await page.locator("#wizards").getByRole("button", { name: L(["Talk"], true) }).first().click();
      await t.shot("diplomacy", "#diplomacy .panel-body");
      for (const label of ["Offer Tribute", "Exchange Spells", "Threaten", "Declare war"]) {
        const b = page.locator("#diplomacy").getByRole("button", { name: L(label, true) }).filter({ visible: true }).first();
        if ((await b.count()) === 0 || !(await b.isEnabled())) continue;
        await b.click(); await t.shot(`diplomacy-${label.split(" ")[0].toLowerCase()}`, "#diplomacy .panel-body");
        const back = page.locator("#diplomacy").getByRole("button", { name: L(["Back", "Cancel", "No"], true) }).filter({ visible: true }).first();
        if ((await back.count()) > 0) await back.click();
      }
    });
    await top("late", "Spells", "spells-late");
    await t.step("spells-research", async () => { await t.click('#spells [data-tab="research"]'); await t.shot("spells-late-research", "#spells .panel-body"); });
    await top("late", "Cities", "cities-late");
    await t.step("treasury", async () => { await clear(t); await stage("late"); await page.keyboard.press("F7"); await t.wait(500); await t.shot("treasury-late", "#treasury .panel-body"); });
    await t.step("history", async () => { await clear(t); await stage("late"); await page.keyboard.press("F4"); await t.wait(500); await t.shot("power-graph-late"); });
    await t.step("nine", async () => { await clear(t); await stage("late"); await page.keyboard.press("Tab"); await t.wait(400); });
    for (const kind of ["hero", "mercenary", "merchant", "short", "encounter", "conquest", "treaty", "vault", "research", "treasure"]) {
      await t.step(kind, async () => { await clear(t); await stage(kind); await t.wait(500); await t.shot(`dialog-${kind}`, "#dialogs .panel-body"); });
    }
    await t.step("aim", async () => { await clear(t); await stage("aim"); await screen(t, "Magic"); await page.keyboard.press("Escape"); await t.wait(400); await t.shot("aim"); await clear(t); await screen(t, "Magic"); await clear(t); });
    await t.step("news", async () => { await clear(t); await t.wait(300); await clear(t); await stage("news"); await page.keyboard.press("F6"); await t.wait(500); await t.shot("news-full"); });
    for (const kind of ["city", "outpost", "enemy-city"]) {
      await t.step(kind, async () => {
        await clear(t); await stage(kind); await openCity(page);
        await t.shot(`${kind}-late`);
        if (kind !== "city") return;
        await page.locator("#city-modal").getByRole("button", { name: L(["Buy"], true) }).first().click(); await t.shot("city-late-buy"); await page.keyboard.press("Escape");
      });
    }
    await t.step("unit-late", async () => { await clear(t); await stage("unit"); await page.evaluate(() => { const u = window.mystMap.unit(); return window.mystMap.help(u.x, u.y); }); await t.shot("unit-window-hero", "#unit-window .panel-body"); });
    await t.step("toast", async () => { await clear(t); await page.keyboard.press("F10"); await t.wait(300); await t.shot("toast"); });
    await t.context.close();
  },

  // A battle of real units, played by the page's own battle screen.
  async battle(size) {
    const t = await open(size);
    const { page } = t;
    await newGame(t);
    await page.evaluate(installStage);
    const panel = page.locator("#battle-panel");
    const start = async (kind) => {
      await page.evaluate((k) => window.mystStage.on(k), kind);
      for (let i = 0; i < 3 && !(await page.locator("#battle-field canvas").isVisible()); i++) { await page.evaluate(() => { const u = window.mystMap.unit(); return window.mystMap.pick(u.x, u.y); }); await t.wait(300); }
      if (await page.locator("#city-modal").isVisible()) await page.keyboard.press("Escape");
      await page.locator("#battle-field canvas").waitFor();
      await panel.locator(".battle-commands").waitFor();
      await t.wait(gpu ? 2500 : 4000);
    };
    await t.step("battle", async () => {
      await start("battle"); await t.shot("battle-none");
      await page.evaluate(() => { const u = window.mystBattle.view().combatants[2]; window.mystBattle.pick(u.at.x, u.at.y); }); await t.wait(500); await t.shot("battle");
      if (await page.locator(".battle-unit-toggle").isVisible()) { await t.click(".battle-unit-toggle"); await t.shot("battle-unit-open"); await t.click(".battle-unit-toggle"); }
      await page.evaluate(() => { const u = window.mystBattle.view().combatants[7]; window.mystBattle.hover(u.at.x, u.at.y); }); await t.wait(500); await t.shot("battle-hover"); await page.evaluate(() => window.mystBattle.leave());
    });
    await t.step("battle-spells", async () => { await panel.getByRole("button", { name: L(["Spell"], true) }).first().click(); await t.shot("battle-spells", "#battle-panel [role=dialog] .panel-body"); await page.keyboard.press("Escape"); });
    await t.step("battle-field-info", async () => { await panel.locator(".battle-combat-info-btn").click(); await t.shot("battle-effects"); await page.keyboard.press("Escape"); });
    await t.step("battle-flee", async () => { await panel.getByRole("button", { name: L("Flee") }).click(); await t.shot("battle-flee"); await page.keyboard.press("Escape"); });
    for (const kind of ["won", "lost"]) {
      await t.step(`battle-${kind}`, async () => {
        if (kind === "lost") await start("battle");
        await page.evaluate((k) => window.mystStage.finish(k), kind);
        await page.locator("#battle-panel .battle-results, #battle-panel [role=dialog]").first().waitFor();
        await t.wait(600);
        await t.shot(`battle-${kind}`, "#battle-panel [role=dialog] .panel-body");
        await panel.getByRole("button", { name: L(["Close", "OK", "Continue", "Occupy"], true) }).filter({ visible: true }).first().click();
        await t.wait(500);
      });
    }
    await t.context.close();
  },

  // Announcements, story pages and the two endings.
  async end(size) {
    const t = await open(size);
    const { page } = t;
    await newGame(t);
    await page.evaluate(installStage);
    for (const kind of ["global", "ultimate", "summon", "return", "conquest", "win", "loss", "mastery-win", "mastery-loss"]) {
      await t.step(kind, async () => {
        await page.evaluate((k) => window.mystStage.tell(k), kind);
        for (let i = 1; i < 4; i++) {
          const at = await page.locator("#presentation [data-sequence], #presentation [data-presentation]").first().waitFor({ timeout: i === 1 ? 6000 : 900 }).then(() => true, () => false);
          if (!at) break;
          await t.wait(500);
          await t.shot(`tell-${kind}${i > 1 ? `-${i}` : ""}`, "#presentation .panel-body, #presentation .score-page");
          await page.locator("#presentation").getByRole("button", { name: L(["Continue", "Skip", "OK", "Close", "Look at the map"], true) }).filter({ visible: true }).first().click();
          await t.wait(300);
        }
      });
    }
    await t.context.close();
  },

  // Two people at one screen: the seats' setup steps and the handover.
  async hotseat(size) {
    const t = await open(size);
    const { page } = t;
    await t.step("hotseat", async () => {
      await page.goto(base);
      await page.getByRole("button", { name: L("New Game") }).click();
      const options = page.getByRole("region", { name: L("New game") });
      await options.getByRole("radio", { name: L("Hotseat", true) }).click();
      await options.getByRole("button", { name: L("Next") }).click();
      for (let seat = 0; seat < 6; seat++) {
        const wizard = page.getByRole("region", { name: L("Choose your wizard") });
        await Promise.race([wizard.waitFor(), page.waitForSelector('#app[data-route="playing"]', { timeout: 60_000 })]).catch(() => {});
        if (!(await wizard.isVisible())) break;
        await wizard.getByRole("radio").nth(seat + 1).check({ force: true });
        if (seat === 1) await t.shot("hotseat-wizard");
        await wizard.getByRole("button", { name: L("Next") }).click();
        const setup = page.getByRole("region", { name: L("Choose your spells, race and banner") });
        const ok = setup.getByRole("button", { name: L("Next") });
        await setup.getByRole("radiogroup", { name: L("Race") }).getByRole("radio").nth(seat).click();
        await setup.getByRole("radiogroup", { name: L("Banner") }).getByRole("radio").nth(seat + 1).click();
        const cards = setup.locator("label.option-card");
        for (let i = 0; i < 60 && (await ok.isDisabled()); i++) {
          const free = await cards.evaluateAll((all) => all.findIndex((c) => { const b = c.querySelector("input"); return !b.disabled && !b.checked; }));
          if (free < 0) break;
          await cards.nth(free).click();
        }
        await ok.click();
        const go = page.getByRole("region", { name: L("Summary") });
        if (await go.waitFor({ timeout: 2500 }).then(() => true, () => false)) await go.getByRole("button", { name: L(["Start game", "Next"], true) }).click();
        await t.wait(500);
      }
      await playing(t);
      await t.shot("hotseat-map");
      await page.evaluate(() => void window.mystHotseat.endTurn());
      await page.locator("#handover *").first().waitFor();
      await t.shot("handover");
    });
    await t.context.close();
  },

  // The lobby on a real server, and an online game of two seats.
  async online(size) {
    const bin = fileURLToPath(new URL("../../../target/debug/mysteries-server", import.meta.url));
    if (!existsSync(bin)) return console.log("no mysteries-server: the online part is skipped");
    games ??= await (async () => {
      const p = await port();
      const child = spawn(bin, { env: { ...process.env, MYSTERIES_SERVER_ADDR: `127.0.0.1:${p}`, MYSTERIES_SERVER_CORE: fileURLToPath(new URL("../../../data/core-content", import.meta.url)) }, stdio: "ignore", cwd: out });
      return { child, url: `http://127.0.0.1:${p}` };
    })();
    const t = await open(size);
    const { page } = t;
    const signIn = async (p, name) => {
      await p.goto(`${base}?server=${encodeURIComponent(games.url)}`);
      await p.getByRole("button", { name: L("Multiplayer") }).click();
      await p.locator('#lobby-server-dot[data-status="reachable"]').waitFor({ timeout: 15_000 });
      await p.fill("#lobby-name", name);
      await p.fill("#lobby-password", "test-password-123");
      await p.click("#lobby-save-name");
      await p.waitForFunction((n) => document.querySelector("#lobby-account")?.textContent.includes(n), name, { timeout: 15_000 });
    };
    const host = `Ann ${size.width}`;
    await t.step("lobby-games", async () => {
      await signIn(page, host);
      await t.shot("lobby-signed-in", PAGE);
      await page.click("#lobby-tab-games"); await t.shot("lobby-games", PAGE);
      await page.click("#lobby-tab-create"); await t.shot("lobby-create", PAGE);
      await page.click("#lobby-create-submit"); await page.waitForSelector("#lobby-waiting"); await t.wait(600);
      await t.shot("lobby-waiting", PAGE);
    });
    await t.step("online-game", async () => {
      const other = await open(size);
      await signIn(other.page, `Bob ${size.width}`);
      await other.page.click("#lobby-tab-games");
      const row = other.page.locator("li[data-game]", { hasText: host });
      await row.waitFor();
      await other.shot("lobby-game-row", PAGE);
      await row.locator("[data-claim='1']").click();
      await page.waitForFunction(() => document.querySelector("#join-hud") && !document.querySelector("#join-hud").hidden, null, { timeout: 60_000 });
      await t.wait(3000);
      await t.shot("online-map");
      await other.context.close();
      await t.wait(1500);
      await t.shot("online-other-gone");
    });
    await t.context.close();
  },
};

try {
  for (const size of SIZES) {
    for (const part of PARTS) {
      try { await parts[part](size); } catch (e) { bad++; console.error(`!! part ${part}@${size.width}: ${String(e.message).split("\n")[0]}`); }
      writeFileSync(auditFile, JSON.stringify(audit, null, 1));
    }
  }
} finally {
  await browser.close();
  await server.close();
  games?.child.kill();
}
process.exit(bad ? 1 : 0);
