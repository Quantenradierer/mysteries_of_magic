import { test, expect } from "./fixtures";

// T-903: no intro card (UX-31), Main Menu hierarchy & warm-gold link,
// clean Main Menu backdrop without clipped archway ring, and Hall of Fame structure.
const VIEWPORTS = [
  { name: "desktop 1280x800", width: 1280, height: 800, phone: false },
  { name: "phone 390x844", width: 390, height: 844, phone: true },
] as const;

for (const vp of VIEWPORTS) {
  test(`menu hierarchy holds and Hall loads cleanly at ${vp.name} (T-903)`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto("/?dev=replays");

    // 1. Main Menu visual hierarchy, hotkey hints, and clean backdrop (no starting intro dialog).
    await expect(page.locator('[data-presentation="sequence"][data-sequence="intro"]')).toHaveCount(0);
    const menu = page.getByRole("region", { name: "Mysteries of Magic", exact: true });
    await expect(menu.locator("li.menu-item-primary")).toHaveCount(2);
    await expect(menu.locator("li.menu-item-secondary")).toHaveCount(2);
    await expect(menu.locator("li.menu-item-divider")).toHaveCount(1);
    await expect(menu.locator("button.menu-btn-lead")).toHaveCount(1);

    const hotkey = menu.locator(".menu-hotkey").first();
    if (vp.phone) await expect(hotkey).toBeHidden();
    else await expect(hotkey).toBeVisible();

    const styles = await page.evaluate(() => {
      const screen = document.querySelector(".screen-menu")!;
      const bg = getComputedStyle(screen).backgroundImage;
      return { bg };
    });
    expect(styles.bg).not.toContain("62%");
    expect(styles.bg).not.toContain("63%");

    // 3. Hall of Fame clean empty state and Back button.
    await menu.getByRole("button", { name: "Hall of Fame", exact: true }).click();
    const hall = page.locator("#hall");
    await expect(hall).toBeVisible();
    await expect(hall.locator("#hall-empty")).toBeVisible();
    await expect(hall.locator("#hall-table")).toBeHidden();
    await expect(hall.locator("#hall-table thead th")).toHaveCount(7);
    await hall.locator("#hall-back").click();
    await expect(menu).toBeVisible();
  });
}
