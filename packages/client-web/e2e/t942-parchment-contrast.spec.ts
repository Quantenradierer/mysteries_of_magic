import { test, expect, type Page } from "./fixtures";

async function startRealGame(page: Page): Promise<void> {
  await page.goto("/?dev=replays");
  await page.getByRole("button", { name: "New Game", exact: true }).click();
  await page.getByRole("region", { name: "New game", exact: true }).getByRole("button", { name: "Next", exact: true }).click();
  const wizard = page.getByRole("region", { name: "Choose your wizard", exact: true });
  await wizard.getByRole("radio").first().check();
  await wizard.getByRole("button", { name: "Next", exact: true }).click();
  const setup = page.getByRole("region", { name: "Choose your spells, race and banner", exact: true });
  const ok = setup.getByRole("button", { name: "Next", exact: true });
  const cards = setup.getByRole("group", { name: "Starting spells" }).locator("label.option-card");
  for (let i = 0; i < 200 && (await ok.isDisabled()); i++) {
    const total = await cards.count();
    let taken = false;
    for (let n = 0; n < total; n++) {
      const card = cards.nth(n);
      const box = card.locator("input[type=checkbox]");
      if ((await box.isEnabled()) && !(await box.isChecked())) {
        await card.click();
        taken = true;
        break;
      }
    }
    if (!taken) break;
  }
  await setup.getByRole("radiogroup", { name: "Race" }).getByRole("radio").first().click();
  await setup.getByRole("radiogroup", { name: "Banner" }).getByRole("radio").nth(1).click();
  await ok.click();
  await page.getByRole("region", { name: "Summary", exact: true }).getByRole("button", { name: "Start game", exact: true }).click();
  await page.waitForSelector('#app[data-route="playing"]', { timeout: 60_000 });
  await page.waitForFunction(() => (window as unknown as { mystMap?: { ready: boolean } }).mystMap?.ready === true, null, { timeout: 60_000 });
}

async function openNav(page: Page, name: string, isPhone: boolean): Promise<void> {
  if (isPhone) {
    const direct = page.locator("#screen").getByRole("button", { name, exact: true }).first();
    if (await direct.isVisible().catch(() => false)) {
      await direct.click();
      return;
    }
    await page.locator(".phone-overflow-btn").click();
    await page.locator(".phone-overflow-menu").getByRole("menuitem", { name, exact: true }).click();
  } else {
    await page.locator("#screen .topbar").getByRole("button", { name, exact: true }).click();
  }
}

async function closeActivePanel(page: Page): Promise<void> {
  const closeBtn = page.locator(".overlay-host .panel .panel-close").last();
  if (await closeBtn.isVisible().catch(() => false)) {
    await closeBtn.click();
  }
}

async function measureContrast(page: Page, selector: string): Promise<Array<{ text: string; ratio: number; color: string; bg: string }>> {
  return page.locator(selector).evaluateAll((els) => {
    function parseRgba(str: string): [number, number, number, number] | null {
      const m = str.match(/rgba?\(([^)]+)\)/i);
      if (!m) return null;
      const parts = m[1].split(",").map((s) => Number.parseFloat(s.trim()));
      if (parts.length < 3 || parts.some((n) => Number.isNaN(n))) return null;
      return [parts[0], parts[1], parts[2], parts[3] === undefined || Number.isNaN(parts[3]) ? 1 : parts[3]];
    }
    function extractGradientColors(bgImage: string): Array<[number, number, number, number]> {
      const out: Array<[number, number, number, number]> = [];
      const re = /rgba?\([^)]+\)/gi;
      let m: RegExpExecArray | null;
      while ((m = re.exec(bgImage)) !== null) {
        const parsed = parseRgba(m[0]);
        if (parsed) out.push(parsed);
      }
      return out;
    }
    function composite(fg: [number, number, number, number], bg: [number, number, number]): [number, number, number] {
      const a = fg[3];
      return [
        fg[0] * a + bg[0] * (1 - a),
        fg[1] * a + bg[1] * (1 - a),
        fg[2] * a + bg[2] * (1 - a),
      ];
    }
    function relLum(rgb: [number, number, number]): number {
      const c = rgb.map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    }
    function ratio(a: [number, number, number], b: [number, number, number]): number {
      const l1 = relLum(a);
      const l2 = relLum(b);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }
    function minBgCandidates(el: Element): Array<[number, number, number]> {
      const layers: Array<Array<[number, number, number, number]>> = [];
      let cur: Element | null = el;
      let opacity = 1;
      while (cur) {
        const st = getComputedStyle(cur);
        opacity *= Number.parseFloat(st.opacity || "1");
        const layerCols: Array<[number, number, number, number]> = [];
        const bgCol = parseRgba(st.backgroundColor);
        if (bgCol && bgCol[3] > 0) layerCols.push(bgCol);
        const gradCols = extractGradientColors(st.backgroundImage);
        for (const gc of gradCols) layerCols.push(gc);
        if (layerCols.length > 0) layers.push(layerCols);
        if (bgCol && bgCol[3] >= 0.999) break;
        if (gradCols.some((c) => c[3] >= 0.999)) break;
        cur = cur.parentElement;
      }
      // Composite top-down onto fallback base (#14100d).
      let bases: Array<[number, number, number]> = [[20, 16, 13]];
      for (let i = layers.length - 1; i >= 0; i--) {
        const next: Array<[number, number, number]> = [];
        for (const base of bases) {
          for (const overlay of layers[i]) {
            next.push(composite(overlay, base));
          }
        }
        bases = next;
      }
      void opacity;
      return bases;
    }

    const results: Array<{ text: string; ratio: number; color: string; bg: string }> = [];
    for (const el of els) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const st = getComputedStyle(el);
      if (st.visibility === "hidden" || st.display === "none") continue;
      const fg = parseRgba(st.color);
      if (!fg) continue;
      const op = Number.parseFloat(st.opacity || "1");
      const fgWithOp: [number, number, number, number] = [fg[0], fg[1], fg[2], fg[3] * op];
      const bgs = minBgCandidates(el);
      let worst = Infinity;
      let worstBg = "";
      for (const bg of bgs) {
        const effFg = composite(fgWithOp, bg);
        const r = ratio(effFg, bg);
        if (r < worst) {
          worst = r;
          worstBg = `rgb(${bg.map((n) => Math.round(n)).join(",")})`;
        }
      }
      results.push({
        text: (el.textContent ?? "").trim().slice(0, 48),
        ratio: Number(worst.toFixed(2)),
        color: st.color,
        bg: worstBg,
      });
    }
    return results;
  });
}

for (const vp of [
  { width: 1280, height: 800, phone: false },
  { width: 390, height: 844, phone: true },
]) {
  test(`parchment muted ink, disabled parchment buttons, and Tax Collector cards achieve >= 4.5:1 contrast at ${vp.width}x${vp.height} (T-942)`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await startRealGame(page);

    if (!vp.phone) {
      // Select first available unit so sidebar unit-stack muted text renders
      await page.keyboard.press("Tab");
      // Desktop dark-stone sidebar muted text retains light --ink-muted (#b8a98d) and >= 4.5:1 contrast
      const sidebarMuted = await measureContrast(page, ".sidebar .totals-name");
      expect(sidebarMuted.length).toBeGreaterThan(0);
      for (const item of sidebarMuted) {
        expect(item.color).toBe("rgb(184, 169, 141)");
        expect(item.ratio).toBeGreaterThanOrEqual(4.5);
      }
    }

    // Magic screen: labels, none indicator, invalid alchemy preview
    await openNav(page, "Magic", vp.phone);
    await expect(page.locator("#magic-screen")).toBeVisible();
    const magicMuted = await measureContrast(
      page,
      "#magic-screen .magic-stat-label, #magic-screen .magic-books-none, #magic-screen .alchemy-preview[data-valid='false'], #magic-screen .rival-casting, #magic-screen button:disabled",
    );
    expect(magicMuted.length).toBeGreaterThan(0);
    for (const item of magicMuted) {
      expect(item.ratio, `Magic item '${item.text}' (${item.color} on ${item.bg})`).toBeGreaterThanOrEqual(4.5);
    }
    await closeActivePanel(page);

    // Spells screen: .spell-card-desc & disabled tome buttons
    await openNav(page, "Spells", vp.phone);
    await expect(page.locator("#spells-screen")).toBeVisible();
    const spellsMuted = await measureContrast(
      page,
      "#spells-screen .spell-card-desc, #spells-screen button:disabled",
    );
    expect(spellsMuted.length).toBeGreaterThan(0);
    for (const item of spellsMuted) {
      expect(item.ratio, `Spells item '${item.text}' (${item.color} on ${item.bg})`).toBeGreaterThanOrEqual(4.5);
    }
    await closeActivePanel(page);

    // Armies screen: .armies-tab-hint & disabled vault/item buttons
    await openNav(page, "Armies", vp.phone);
    await expect(page.locator("#armies-screen")).toBeVisible();
    const armiesVaultTab = page.locator("#armies-screen").getByRole("tab", { name: /Items|Vault/i });
    if (await armiesVaultTab.isVisible().catch(() => false)) {
      await armiesVaultTab.click();
    }
    const armiesMuted = await measureContrast(
      page,
      "#armies-screen .armies-tab-hint, #armies-screen .hero-card-abilities, #armies-screen button:disabled",
    );
    for (const item of armiesMuted) {
      expect(item.ratio, `Armies item '${item.text}' (${item.color} on ${item.bg})`).toBeGreaterThanOrEqual(4.5);
    }
    await closeActivePanel(page);

    // The Treasury: the tax cards and an alchemy it cannot do
    await page.locator("#totals-gold button").click();
    const treasury = page.locator("#treasury-screen");
    await expect(treasury.locator("#tax-steps")).toBeVisible();
    const treasuryMuted = await measureContrast(page, "#treasury-screen .alchemy-preview[data-valid='false'], #treasury-screen button:disabled, #treasury-screen dt");
    expect(treasuryMuted.length).toBeGreaterThan(0);
    for (const item of treasuryMuted) expect(item.ratio, `Treasury '${item.text}' (${item.color} on ${item.bg})`).toBeGreaterThanOrEqual(4.5);
    const pressedCount = await treasury.locator("#tax-steps .tax-step-card[aria-checked='true']").count();
    const unpressedCount = await treasury.locator("#tax-steps .tax-step-card[aria-checked='false']").count();
    expect(pressedCount).toBeGreaterThan(0);
    expect(unpressedCount).toBeGreaterThan(0);

    const taxSelected = await measureContrast(
      page,
      "#tax-steps .tax-step-card[aria-checked='true'] .tax-step-rate, #tax-steps .tax-step-card[aria-checked='true'] .tax-step-meta",
    );
    const taxUnselected = await measureContrast(
      page,
      "#tax-steps .tax-step-card[aria-checked='false'] .tax-step-rate, #tax-steps .tax-step-card[aria-checked='false'] .tax-step-meta",
    );
    for (const item of [...taxSelected, ...taxUnselected]) {
      expect(item.ratio, `Tax card '${item.text}' (${item.color} on ${item.bg})`).toBeGreaterThanOrEqual(4.5);
    }
  });
}
