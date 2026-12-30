import { test, expect } from "./fixtures";

// T-913: Clean two-line setting rows across Audio/Messages/Combat/Display/Accessibility with zero
// label/description collisions at 1280x800 and 390x844, plus live key rebinding and Reset keys in Controls.

for (const vp of [
  { name: "1280x800", width: 1280, height: 800 },
  { name: "390x844", width: 390, height: 844 },
] as const) {
  test(`settings rows never collide and Controls rebinds keys live at ${vp.name}`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto("/?dev=replays");
    await page.getByRole("button", { name: "Settings", exact: true }).click();

    const panel = page.getByRole("region", { name: "Settings", exact: true });
    await expect(panel).toBeVisible();

    for (const tabName of ["Audio", "Messages", "Combat", "Display", "Accessibility"] as const) {
      await panel.getByRole("tab", { name: tabName, exact: true }).click();
      const layoutIssues = await panel.evaluate((el) => {
        const issues: string[] = [];
        if (el.scrollWidth > el.clientWidth + 1) {
          issues.push(`panel horizontal overflow: ${el.scrollWidth} > ${el.clientWidth}`);
        }
        const rows = Array.from(el.querySelectorAll<HTMLElement>(".setting-row"));
        for (const row of rows) {
          const label = row.querySelector<HTMLElement>(".setting-label");
          const desc = row.querySelector<HTMLElement>(".setting-desc");
          if (!label || !desc) continue;
          const lr = label.getBoundingClientRect();
          const dr = desc.getBoundingClientRect();
          if (dr.top < lr.bottom - 1) {
            issues.push(`${row.dataset.setting ?? "row"} desc overlaps/collides with label: desc.top=${dr.top.toFixed(1)} < label.bottom=${lr.bottom.toFixed(1)}`);
          }
        }
        return issues;
      });
      expect(layoutIssues, `Issues on ${tabName} at ${vp.name}`).toEqual([]);
    }

    // Controls tab: aligned 3-column table, human keycaps, live Rebind + Reset keys
    await panel.getByRole("tab", { name: "Controls", exact: true }).click();
    await expect(panel).not.toContainText("Rebinding is not available here yet");
    await expect(panel.locator("table.controls-table").first()).toBeVisible();
    await expect(panel.locator('[data-action="scrollLeft"] kbd.keycap')).toHaveText("←");
    await expect(panel.locator('[data-action="scrollPageUp"] kbd.keycap')).toHaveText("PgUp");
    await expect(panel.locator('[data-action="nextUnit"] kbd.keycap')).toHaveText("Tab");

    const nextTurnRow = panel.locator('[data-action="nextTurn"]');
    await expect(nextTurnRow.locator("kbd.keycap")).toHaveText("Enter");
    await nextTurnRow.getByRole("button", { name: "Rebind", exact: true }).click();
    await expect(nextTurnRow.getByRole("button")).toHaveText("Press a key…");
    await page.keyboard.press("k");
    await expect(nextTurnRow.locator("kbd.keycap")).toHaveText("K");

    await panel.getByRole("button", { name: "Reset keys", exact: true }).click();
    await expect(nextTurnRow.locator("kbd.keycap")).toHaveText("Enter");
    expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  });
}
