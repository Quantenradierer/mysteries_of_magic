import { test, expect } from "./fixtures";

// T-890: At both 1280x800 and 390x844, opening a battle hides the overland sidebar / Next turn,
// removes Move/Melee/Ranged mode buttons, avoids horizontal overflow, and gives #battle-field
// at least 60% of the viewport area.
const VIEWPORTS = [
  { name: "1280x800", width: 1280, height: 800 },
  { name: "390x844", width: 390, height: 844 },
] as const;

for (const vp of VIEWPORTS) {
  test(`battlefield fills at least 60% of ${vp.name} viewport with overland UI hidden`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto("/?dev=replays");
    await page.waitForFunction(
      () =>
        (window as unknown as { mystMap?: { ready: boolean } }).mystMap?.ready === true &&
        (window as unknown as { mystBattle?: { ready: boolean } }).mystBattle?.ready === true,
      null,
      { timeout: 60_000 },
    );

    // Start the demo battle: pick own unit on (3, 0), preview & attack enemy on (3, 1).
    await page.evaluate(async () => {
      const m = (window as unknown as { mystMap: { pick(x: number, y: number): Promise<void> } }).mystMap;
      await m.pick(3, 0);
      await m.pick(3, 1);
      await m.pick(3, 1);
    });

    await expect(page.locator("#battle-field canvas")).toBeVisible({ timeout: 20_000 });
    await expect(page.locator("#screen")).toBeHidden();
    await expect(page.locator("#screen").getByRole("button", { name: "Next turn" })).toBeHidden();

    // Wait for initial BattleInfo render to finish so banner and meters are populated.
    await expect(page.locator("#battle-panel .battle-commands")).toBeVisible();

    const layout = await page.evaluate(() => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const field = document.getElementById("battle-field")!;
      const canvas = field.querySelector("canvas")!;
      const fRect = field.getBoundingClientRect();
      const cRect = canvas.getBoundingClientRect();
      const viewportArea = w * h;
      const fieldPct = ((fRect.width * fRect.height) / viewportArea) * 100;
      const canvasPct = ((cRect.width * cRect.height) / viewportArea) * 100;

      const bar = document.querySelector<HTMLElement>("#battle-panel .battle-bottom")!;
      const buttons = Array.from(bar.querySelectorAll<HTMLButtonElement>(".battle-commands button, .battle-end-turn, .battle-whole button"));
      const clipped = buttons
        .map((btn) => ({ text: btn.textContent?.trim() ?? "", rect: btn.getBoundingClientRect() }))
        .filter((b) => b.rect.left < -1 || b.rect.right > w + 1 || b.rect.top < -1 || b.rect.bottom > h + 1);

      const modeButtons = buttons
        .map((b) => b.textContent?.trim() ?? "")
        .filter((t) => t === "Move" || t === "Melee" || t === "Ranged");

      return {
        fieldPct,
        canvasPct,
        scrollWidth: document.documentElement.scrollWidth,
        viewportWidth: w,
        buttonCount: buttons.length,
        clipped,
        modeButtons,
      };
    });

    expect(layout.scrollWidth).toBeLessThanOrEqual(layout.viewportWidth + 1);
    expect(layout.buttonCount).toBe(7); // Spell, Wait, Unit done, Next unit; End turn; Computer plays, Flee (UX-23 moved Info out of the commands)
    expect(layout.modeButtons).toEqual([]);
    expect(layout.clipped).toEqual([]);
    expect(layout.fieldPct).toBeGreaterThanOrEqual(60);
    expect(layout.canvasPct).toBeGreaterThanOrEqual(60);

    // T-920: Attacker/Defender banner labels have accessible light-on-dark contrast, and Flee opens an opaque ConfirmDialog.
    const bannerColors = await page.evaluate(() => {
      const att = getComputedStyle(document.querySelector(".battle-banner-attacker")!).color;
      const def = getComputedStyle(document.querySelector(".battle-banner-defender")!).color;
      return { att, def };
    });
    expect(bannerColors.att).not.toBe("rgb(0, 0, 0)");
    expect(bannerColors.def).not.toBe("rgb(0, 0, 0)");

    await page.locator("#battle-panel").getByRole("button", { name: "Flee", exact: true }).click();
    const confirm = page.locator('#battle-panel [data-confirm="flee"]');
    await expect(confirm).toBeVisible();
    const confirmBg = await confirm.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { bgImage: cs.backgroundImage, color: cs.color, border: cs.borderTopWidth };
    });
    expect(confirmBg.bgImage).not.toBe("none");
    expect(confirmBg.border).not.toBe("0px");
  });
}
