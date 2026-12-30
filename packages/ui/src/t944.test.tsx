// @vitest-environment happy-dom
// T-944: UnitWindow Disband / capitalized Owner / omitted missing-help copy.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { UnitView } from "client-sdk";
import { UnitWindowView } from "./unit-window";
import { rememberWizardName } from "./wizard-names";

describe("T-944: UnitWindow copy", () => {
  it("renders Disband button with caution class, capitalized Owner, and omits missing help copy", () => {
    rememberWizardName(5, "Lumina");
    const unit = {
      id: 7,
      x: 1,
      y: 2,
      mine: false,
      owner: 5,
      record: "test:unit/unknown-slug",
      figures: 1,
      hits: 3,
      xp: 0,
      level: 0,
      level_label: null,
      stats: [],
      enchantments: [],
      abilities: [],
    } as unknown as UnitView;
    const html = renderToStaticMarkup(
      <UnitWindowView view={unit} onExplain={() => {}} onCancel={() => {}} onDisband={() => {}} onClose={() => {}} />,
    );
    const own = renderToStaticMarkup(
      <UnitWindowView view={{ ...unit, mine: true }} onExplain={() => {}} onCancel={() => {}} onDisband={() => {}} onClose={() => {}} />,
    );
    expect(own).toContain('class="unit-disband-btn"');
    expect(own).toContain(">Disband<");
    // Your own unit needs no line that says whose it is.
    expect(own).not.toContain("Owner:");
    expect(html).not.toContain(">Dismiss<");
    expect(html).toContain("Owner: Wizard Lumina.");
    expect(html).not.toContain("No help text for this yet.");
  });
});
