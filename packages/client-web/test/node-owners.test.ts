// T-863: the sites the seat sees reach the renderer as map features, and the node owner banners follow
// the `show_node_owners` toggle.
import { describe, expect, it } from "vitest";
import type { SitePiece } from "client-sdk";
import { featuresOf } from "../src/map";

const site = (over: Partial<SitePiece>): SitePiece => ({ id: 1, x: 3, y: 4, plane: 0, kind: "node-sorcery", mine: false, ...over });

describe("map features from the seat view (T-863)", () => {
  it("keeps the sites of the plane on show, with their kind and tile", () => {
    const f = featuresOf([site({}), site({ id: 2, plane: 1, kind: "tower" }), site({ id: 3, kind: "lair", x: 9 })], 0);
    expect(f.map((x) => [x.kind, x.x, x.y])).toEqual([["node-sorcery", 3, 4], ["lair", 9, 4]]);
  });

  it("gives an owned node its owner's banner and an unowned one none", () => {
    const [own, free, rival] = featuresOf([site({ owner: 0, mine: true }), site({ id: 2, x: 5 }), site({ id: 3, x: 6, owner: 1 })], 0);
    expect(own?.banner).toBeTruthy();
    expect(free?.banner).toBeUndefined();
    expect(rival?.banner).toBeTruthy();
    expect(rival?.banner).not.toBe(own?.banner);
  });
});

import { visibleFeatures } from "renderer";

describe("node owner banners follow show_node_owners (T-863)", () => {
  const features = featuresOf([site({ owner: 0, mine: true }), site({ id: 2, x: 7, kind: "tower", owner: 0, mine: true })], 0);

  it("draws the banner on a node when the toggle is on", () => {
    expect(visibleFeatures(features, true)[0]?.banner).toBeTruthy();
  });

  it("strips the node's banner when the toggle is off and leaves other sites alone", () => {
    const shown = visibleFeatures(features, false);
    expect(shown[0]?.banner).toBeUndefined();
    expect(shown[0]?.crest).toBeUndefined();
    expect(shown.find((f) => f.kind === "tower")).toBeDefined();
  });
});
