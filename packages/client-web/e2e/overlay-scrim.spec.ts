import { expect, test } from "./fixtures";
import { startRealGame } from "./start-real-game";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("mysteries.coach-marks.seen", JSON.stringify(["select-unit", "production", "research", "end-turn"])),
  );
});

test("top-bar overlay scrim covers the full viewport while panels stay below the top bar", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await startRealGame(page);

  const bar = page.getByRole("navigation", { name: "Game menu bar" });
  const barBox = (await bar.boundingBox())!;
  expect(barBox).not.toBeNull();

  const cases = [
    { button: "Cities", host: "#cities", panel: "#cities-screen" },
    { button: "Armies", host: "#armies", panel: "#armies-screen" },
    { button: "Spells", host: "#spells", panel: "#spells-screen" },
    { button: "Magic", host: "#magic", panel: "#magic-screen" },
    { button: "Wizards", host: "#wizards", panel: "#wizards-screen" },
    { button: "Game", host: ".game-menu", panel: ".game-menu-panel" },
  ];

  for (const { button, host, panel } of cases) {
    await bar.getByRole("button", { name: button, exact: true }).click();
    await expect(page.locator(panel)).toBeVisible();

    const hostBox = (await page.locator(host).boundingBox())!;
    expect(hostBox, `${button} scrim boundingBox`).toEqual({ x: 0, y: 0, width: 1280, height: 800 });

    const panelBox = (await page.locator(panel).boundingBox())!;
    expect(panelBox.y, `${button} panel below topbar`).toBeGreaterThanOrEqual(barBox.y + barBox.height);
  }
});
