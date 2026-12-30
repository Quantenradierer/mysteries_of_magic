import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AccessListView } from "./access-list";

describe("AccessListView (T-933)", () => {
  it("resolves unit record names instead of raw numeric IDs and avoids empty () on cities without a race", () => {
    const html = renderToStaticMarkup(
      <AccessListView
        cities={[
          { id: 1, x: 41, y: 26, plane: 0, mine: true, name: "Quillfeld" },
          { id: 2, x: 12, y: 8, plane: 0, mine: true, name: "Whitcombe", race: "core:race/clansfolk" },
        ]}
        units={[
          { id: 285, x: 41, y: 26, plane: 0, mine: true, record: "core:unit/human-spearmen" },
        ]}
        onFocus={() => {}}
      />,
    );
    expect(html).toContain("Quillfeld at (41, 26), plane 0, yours");
    expect(html).not.toContain("Quillfeld ()");
    expect(html).toContain("Whitcombe (Clansfolk) at (12, 8), plane 0, yours");
    expect(html).toContain("Human Spearmen at (41, 26), plane 0, yours");
    expect(html).not.toContain("285 at (41, 26)");
  });
});
