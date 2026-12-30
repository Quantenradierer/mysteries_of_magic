// The hotseat handover screen (T-048a): between local seats the map stays hidden and the screen
// names only the next seat.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { english } from "i18n";
import { HandoverView } from "./handover-screen";

describe("the hotseat handover", () => {
  it("hides the map and names only the next seat", () => {
    const html = renderToStaticMarkup(<HandoverView seat={2} />);
    expect(html).toContain('data-map-hidden="true"');
    expect(html).toContain(english.t("ui/handover/heading", { seat: 2 }));
    expect(html).toContain(english.t("ui/handover/continue", { seat: 2 }));
    expect(html).not.toContain(english.t("ui/handover/heading", { seat: 1 }));
  });

  it("is a button that a human presses to confirm", () => {
    const html = renderToStaticMarkup(<HandoverView seat={1} />);
    expect(html).toContain('id="handover-continue"');
    expect(html).toContain('type="button"');
  });

  it("renders the incoming wizard name and banner crest when provided (T-828a)", () => {
    const html = renderToStaticMarkup(<HandoverView seat={2} wizardName="Aldric" bannerColour="#3a6fd8" />);
    expect(html).toContain('class="handover-crest"');
    expect(html).toContain("#3a6fd8");
    expect(html).toContain(english.t("ui/handover/pass-to", { name: "Aldric" }));
  });
});
