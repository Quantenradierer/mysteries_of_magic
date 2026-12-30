import { test, expect, type Page } from "./fixtures";

// T-900: Global design system checks — InfoIcon circular badge + "i" glyph, slate, vellum and gold
// search/password/checkbox/range controls, unified active tabs, content-hugging short panels, warm links,
// and readable high-contrast toasts at 1280x800 and 390x844.

interface Piece {
  id: number;
  x: number;
  y: number;
  mine: boolean;
  plane: number;
}
interface Debug {
  pieces(): { units: Piece[]; cities: Piece[] };
  pick(x: number, y: number): Promise<void>;
}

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
  await expect(page.locator("#map canvas")).toBeVisible();
  await page.waitForFunction(() => (window as unknown as { mystMap?: { ready: boolean } }).mystMap?.ready === true, null, { timeout: 60_000 });
}

const CONTRAST_HELPER = `
  function parseRgb(str) {
    const m = str && str.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/);
    if (!m) return null;
    return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) };
  }
  function luminance(c) {
    const lin = [c.r, c.g, c.b].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  }
  function contrast(fg, bg) {
    const l1 = luminance(fg);
    const l2 = luminance(bg);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }
  function effectiveBg(el) {
    for (let cur = el; cur; cur = cur.parentElement) {
      const cs = getComputedStyle(cur);
      const bgImg = cs.backgroundImage;
      if (bgImg && bgImg !== "none") {
        const stop = bgImg.match(/rgb\\(\\d+,\\s*\\d+,\\s*\\d+\\)/);
        if (stop) {
          const parsed = parseRgb(stop[0]);
          if (parsed) return parsed;
        }
      }
      const bg = parseRgb(cs.backgroundColor);
      if (bg && bg.a > 0.8) return bg;
    }
    return { r: 20, g: 16, b: 13, a: 1 };
  }
`;

async function verifyInfoIcons(page: Page, selector: string, minCount: number): Promise<void> {
  const result = await page.evaluate(
    ({ sel, helper }) => {
      // eslint-disable-next-line no-new-func
      const fn = new Function(
        "sel",
        `${helper}
        const icons = Array.from(document.querySelectorAll(sel));
        return icons.map((btn) => {
          const r = btn.getBoundingClientRect();
          const cs = getComputedStyle(btn);
          const fg = parseRgb(cs.color);
          const bg = effectiveBg(btn);
          return {
            width: r.width,
            height: r.height,
            borderRadius: cs.borderRadius,
            textContent: (btn.textContent ?? "").trim(),
            beforeContent: getComputedStyle(btn, "::before").content,
            contrast: fg ? contrast(fg, bg) : 0,
          };
        });`,
      );
      return fn(sel) as {
        width: number;
        height: number;
        borderRadius: string;
        textContent: string;
        beforeContent: string;
        contrast: number;
      }[];
    },
    { sel: selector, helper: CONTRAST_HELPER },
  );
  expect(result.length).toBeGreaterThanOrEqual(minCount);
  for (const item of result) {
    expect(item.beforeContent).toBe('"i"');
    expect(item.textContent).toBe("");
    expect(item.width).toBeGreaterThanOrEqual(20);
    expect(item.width).toBeLessThanOrEqual(30);
    expect(Math.abs(item.width - item.height)).toBeLessThanOrEqual(1);
    expect(item.borderRadius).toBe("50%");
    expect(item.contrast).toBeGreaterThanOrEqual(4.5);
  }
}

async function verifyTabPair(page: Page, tablistSelector: string): Promise<void> {
  const res = await page.evaluate(
    ({ sel, helper }) => {
      // eslint-disable-next-line no-new-func
      const fn = new Function(
        "sel",
        `${helper}
        const root = document.querySelector(sel);
        if (!root) return null;
        const active = root.querySelector('[role="tab"][aria-selected="true"]');
        const inactive = root.querySelector('[role="tab"][aria-selected="false"]');
        if (!active || !inactive) return null;
        const acs = getComputedStyle(active);
        const ics = getComputedStyle(inactive);
        const afg = parseRgb(acs.color);
        const abg = effectiveBg(active);
        return {
          activeBg: acs.backgroundImage !== "none" ? acs.backgroundImage : acs.backgroundColor,
          inactiveBg: ics.backgroundImage !== "none" ? ics.backgroundImage : ics.backgroundColor,
          activeColor: acs.color,
          inactiveColor: ics.color,
          activeWeight: Number(acs.fontWeight),
          activeContrast: afg ? contrast(afg, abg) : 0,
        };`,
      );
      return fn(sel) as {
        activeBg: string;
        inactiveBg: string;
        activeColor: string;
        inactiveColor: string;
        activeWeight: number;
        activeContrast: number;
      } | null;
    },
    { sel: tablistSelector, helper: CONTRAST_HELPER },
  );
  expect(res).not.toBeNull();
  expect(res!.activeBg).not.toBe(res!.inactiveBg);
  expect(res!.activeColor).not.toBe(res!.inactiveColor);
  expect(res!.activeWeight).toBeGreaterThanOrEqual(700);
  expect(res!.activeContrast).toBeGreaterThanOrEqual(4.5);
}

async function verifySlateTextInput(page: Page, selector: string): Promise<void> {
  const info = await page.evaluate(
    ({ sel, helper }) => {
      // eslint-disable-next-line no-new-func
      const fn = new Function(
        "sel",
        `${helper}
        const el = document.querySelector(sel);
        if (!el) return null;
        const cs = getComputedStyle(el);
        const fg = parseRgb(cs.color);
        const bg = parseRgb(cs.backgroundColor);
        return {
          colorScheme: cs.colorScheme,
          bg: cs.backgroundColor,
          color: cs.color,
          contrast: fg && bg ? contrast(fg, bg) : 0,
        };`,
      );
      return fn(sel) as { colorScheme: string; bg: string; color: string; contrast: number } | null;
    },
    { sel: selector, helper: CONTRAST_HELPER },
  );
  expect(info).not.toBeNull();
  expect(info!.bg).toBe("rgb(21, 18, 26)");
  expect(info!.color).toBe("rgb(242, 230, 207)");
  expect(info!.contrast).toBeGreaterThanOrEqual(4.5);
}

test("desktop 1280x800: InfoIcon, inputs, sliders, tabs, panel sizing and toasts", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/?dev=replays");

  // 2. Password input in Lobby uses the slate field palette with AA contrast.
  await page.getByRole("button", { name: "Multiplayer", exact: true }).click();
  await expect(page.locator("#lobby-password")).toBeVisible();
  await verifySlateTextInput(page, "#lobby-password");
  await page.locator("#lobby-back").click();

  // 3. Settings panel from Main Menu: active tabs, sliders, checkboxes, content-hugging panel height.
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const settingsPanel = page.locator("#settings [data-panel]");
  await expect(settingsPanel).toBeVisible();
  await verifyTabPair(page, "#settings [role='tablist']");
  const sliderCheck = await page.evaluate(() => {
    const slider = document.querySelector<HTMLInputElement>('#settings input[type="range"]');
    if (!slider) return null;
    const cs = getComputedStyle(slider);
    return { appearance: cs.appearance, accentColor: cs.accentColor };
  });
  expect(sliderCheck).not.toBeNull();
  expect(sliderCheck!.appearance).toBe("none");
  const settingsHeight = await settingsPanel.evaluate((el) => el.getBoundingClientRect().height);
  expect(settingsHeight).toBeLessThanOrEqual(768); // 800 px minus the 16 px gutters

  await settingsPanel.getByRole("tab", { name: "Messages" }).click();
  await verifyTabPair(page, "#settings [role='tablist']");
  const firstBox = settingsPanel.locator('input[type="checkbox"]').first();
  await expect(firstBox).toBeVisible();
  const initialChecked = await firstBox.isChecked();
  if (!initialChecked) await firstBox.click();
  const checkedStyle = await firstBox.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { appearance: cs.appearance, backgroundImage: cs.backgroundImage };
  });
  expect(checkedStyle.appearance).toBe("none");
  expect(checkedStyle.backgroundImage).toContain("linear-gradient");
  await firstBox.click();
  const uncheckedStyle = await firstBox.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { appearance: cs.appearance, backgroundColor: cs.backgroundColor };
  });
  expect(uncheckedStyle.appearance).toBe("none");
  expect(uncheckedStyle.backgroundColor).toBe("rgb(21, 18, 26)");
  if (initialChecked) await firstBox.click();
  await settingsPanel.getByRole("button", { name: "OK", exact: true }).click();
  await expect(settingsPanel).toBeHidden();

  // 4. In-game checks: HUD InfoIcons, Cities panel hugging content, City chips, Magic, Spellbook, Armies, Toasts.
  await startRealGame(page);


  // Cities panel hugs content for 1 starting city.
  const topBar = page.getByRole("navigation", { name: "Game menu bar" });
  await topBar.getByRole("button", { name: "Cities", exact: true }).click();
  const citiesPanel = page.locator("#cities-screen");
  await expect(citiesPanel).toBeVisible();
  const citiesHeight = await citiesPanel.evaluate((el) => el.getBoundingClientRect().height);
  expect(citiesHeight).toBeLessThan(700);
  await citiesPanel.locator(".panel-footer button").first().click();
  await expect(citiesPanel).toBeHidden();

  // Each number tile of the city screen is itself the button that explains it.
  await page.evaluate(async () => {
    const dbg = (window as unknown as { mystMap: Debug }).mystMap;
    const cap = dbg.pieces().cities.find((c) => c.mine)!;
    await dbg.pick(cap.x, cap.y);
  });
  await expect(page.locator("#city-modal")).toBeVisible();
  expect(await page.locator("#city-modal button[data-stat]").count()).toBe(8);
  await page.locator("#map").click({ position: { x: 200, y: 200 } });
  await expect(page.locator("#city-modal")).toBeHidden();

  // Magic screen: InfoIcons + range sliders + checkboxes.
  await topBar.getByRole("button", { name: "Magic", exact: true }).click();
  const magicPanel = page.locator("#magic-screen");
  await expect(magicPanel).toBeVisible();
  await verifyInfoIcons(page, "#magic-screen .info-icon", 3);
  const magicControls = await page.evaluate(() => {
    const slider = document.querySelector<HTMLInputElement>('#magic-screen input[type="range"]');
    const box = document.querySelector<HTMLInputElement>('#magic-screen input[type="checkbox"]');
    return {
      sliderAppearance: slider ? getComputedStyle(slider).appearance : null,
      checkboxAppearance: box ? getComputedStyle(box).appearance : null,
    };
  });
  expect(magicControls.sliderAppearance).toBe("none");
  expect(magicControls.checkboxAppearance).toBe("none");
  await magicPanel.locator(".panel-footer button").first().click();
  await expect(magicPanel).toBeHidden();

  // Spellbook: search input slate style + active tabs.
  await topBar.getByRole("button", { name: "Spells", exact: true }).click();
  const spellsPanel = page.locator("#spells-screen");
  await expect(spellsPanel).toBeVisible();
  await verifyTabPair(page, "#spells-screen [role='tablist']");
  await verifySlateTextInput(page, '#spells-screen input[type="search"]');
  await spellsPanel.locator(".panel-footer button").first().click();
  await expect(spellsPanel).toBeHidden();

  // Armies: active tabs.
  await topBar.getByRole("button", { name: "Armies", exact: true }).click();
  const armiesPanel = page.locator("#armies-screen");
  await expect(armiesPanel).toBeVisible();
  await verifyTabPair(page, "#armies-screen [role='tablist']");
  await armiesPanel.locator(".panel-footer button").first().click();
  await expect(armiesPanel).toBeHidden();

  // Toast notification contrast and bounds when no unit has moves left.
  await page.keyboard.press("Tab"); // Next unit: the stack in the capital
  await page.waitForTimeout(150);
  for (let i = 0; i < 6 && (await page.locator("#toasts .toast").count()) === 0; i++) {
    const done = page.getByRole("button", { name: /Done/ });
    if ((await done.count()) > 0) await done.click();
    await page.keyboard.press("Tab");
    await page.waitForTimeout(150);
  }
  const toast = page.locator("#toasts .toast").first();
  await expect(toast).toBeVisible();
  const toastCheck = await toast.evaluate((el, helper) => {
    const fn = new Function(
      "node",
      `${helper}
      const r = node.getBoundingClientRect();
      const cs = getComputedStyle(node);
      const fg = parseRgb(cs.color);
      const bg = effectiveBg(node);
      return {
        inBounds: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight,
        contrast: fg ? contrast(fg, bg) : 0,
        text: node.textContent ?? "",
      };`,
    );
    return fn(el) as { inBounds: boolean; contrast: number; text: string };
  }, CONTRAST_HELPER);
  expect(toastCheck.inBounds).toBe(true);
  expect(toastCheck.contrast).toBeGreaterThanOrEqual(4.5);
  expect(toastCheck.text.trim().length).toBeGreaterThan(0);
});

test("phone 390x844: password, search, and toast contrast with zero overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?dev=replays");

  await page.getByRole("button", { name: "Multiplayer", exact: true }).click();
  await expect(page.locator("#lobby-password")).toBeVisible();
  await verifySlateTextInput(page, "#lobby-password");
  await page.locator("#lobby-back").click();

  await startRealGame(page);
  const bar = page.getByRole("navigation", { name: "Quick actions" });
  await bar.getByRole("button", { name: "Spells", exact: true }).click();
  await expect(page.locator('#spells-screen input[type="search"]')).toBeVisible();
  await verifySlateTextInput(page, '#spells-screen input[type="search"]');
  await page.locator("#spells-screen .panel-footer button").first().click();

  await page.keyboard.press("Tab"); // Next unit: the stack in the capital
  await page.waitForTimeout(150);
  for (let i = 0; i < 6 && (await page.locator("#toasts .toast").count()) === 0; i++) {
    const done = page.locator(".phone-stack-sheet").getByRole("button", { name: "Done", exact: true });
    if ((await done.count()) > 0) await done.click();
    await page.keyboard.press("Tab");
    await page.waitForTimeout(150);
  }
  const toast = page.locator("#toasts .toast").first();
  await expect(toast).toBeVisible();
  const phoneToast = await toast.evaluate((el, helper) => {
    const fn = new Function(
      "node",
      `${helper}
      const r = node.getBoundingClientRect();
      const bar = document.querySelector(".phone-action-bar")?.getBoundingClientRect();
      const fg = parseRgb(getComputedStyle(node).color);
      return {
        inBounds: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && (!bar || r.bottom <= bar.top + 1),
        contrast: fg ? contrast(fg, effectiveBg(node)) : 0,
        docOverflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
      };`,
    );
    return fn(el) as { inBounds: boolean; contrast: number; docOverflowX: boolean };
  }, CONTRAST_HELPER);
  expect(phoneToast.inBounds).toBe(true);
  expect(phoneToast.contrast).toBeGreaterThanOrEqual(4.5);
  expect(phoneToast.docOverflowX).toBe(false);
});
