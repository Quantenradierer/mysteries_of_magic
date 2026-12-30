import { test, expect } from "./fixtures";

for (const vp of [
  { name: "1280x800", width: 1280, height: 800 },
  { name: "390x844", width: 390, height: 844 },
] as const) {
  test(`tactical demo battle renders with zero errors and battle canvas active at ${vp.name} (T-941)`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto("/?dev=replays");
    await page.waitForFunction(
      () =>
        (window as unknown as { mystMap?: { ready: boolean } }).mystMap?.ready === true &&
        (window as unknown as { mystBattle?: { ready: boolean } }).mystBattle?.ready === true,
      null,
      { timeout: 60_000 },
    );

    await page.evaluate(async () => {
      const m = (window as unknown as { mystMap: { pick(x: number, y: number): Promise<void> } }).mystMap;
      await m.pick(3, 0);
      await m.pick(3, 1);
      await m.pick(3, 1);
    });

    const canvas = page.locator("#battle-field canvas");
    await expect(canvas).toBeVisible({ timeout: 20_000 });
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThan(200);
    expect(box!.height).toBeGreaterThan(150);
    expect(errors).toEqual([]);
  });
}
