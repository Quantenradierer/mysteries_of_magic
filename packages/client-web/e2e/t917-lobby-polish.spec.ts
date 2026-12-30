import { test, expect } from "./fixtures";

for (const vp of [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
]) {
  test(`Lobby renders single Server bar, header Back, collapsed Advanced join, hidden idle online HUD, and fits ${vp.width}x${vp.height} (T-917)`, async ({ page }) => {
    await page.setViewportSize(vp);
    await page.goto("/?dev=replays");
    await page.getByRole("button", { name: "Multiplayer", exact: true }).click();
    await expect(page.locator("#lobby-screen")).toBeVisible();

    // No manual server/IP input (#lobby-url or #lobby-server), header Back inside #lobby-screen, live status pill.
    expect(await page.locator("#lobby-url").count()).toBe(0);
    expect(await page.locator("#lobby-server").count()).toBe(0);
    await expect(page.locator("#lobby-screen #lobby-back")).toBeVisible();
    await expect(page.locator("#lobby-server-field .lobby-server-pill")).toBeVisible();

    // Honest seat rows (no dead seat name or colour inputs) + wizard stepper.
    expect(await page.locator('[id^="lobby_seat_name_"]').count()).toBe(0);
    expect(await page.locator("[data-colour]").count()).toBe(0);
    await expect(page.locator("#lobby-wizards-dec")).toBeAttached();
    await expect(page.locator("#lobby-wizards-inc")).toBeAttached();

    // Manual join drawer is collapsed and idle online game HUD/log/path are hidden.
    expect(await page.locator("#join-advanced").getAttribute("open")).toBeNull();
    await expect(page.locator("#join-hud")).toBeHidden();
    await expect(page.locator("#join-log")).toBeHidden();
    await expect(page.locator("#join-path")).toBeHidden();

    // Password & Display name inputs fit inside the viewport with zero horizontal overflow.
    const boxCheck = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const sw = document.documentElement.scrollWidth;
      const nameBox = document.getElementById("lobby-name")?.getBoundingClientRect();
      const passBox = document.getElementById("lobby-password")?.getBoundingClientRect();
      return {
        vw,
        sw,
        nameRight: nameBox?.right ?? 0,
        passRight: passBox?.right ?? 0,
        docHeight: document.documentElement.scrollHeight,
      };
    });
    expect(boxCheck.sw).toBeLessThanOrEqual(boxCheck.vw);
    expect(boxCheck.nameRight).toBeLessThanOrEqual(vp.width);
    expect(boxCheck.passRight).toBeLessThanOrEqual(vp.width);
  });
}
