// Vitest: the online seat's map (T-046e, design). Terrain comes from the frames; pieces and paths
// from a fake view core that records what it is asked.
import { describe, expect, it } from "vitest";
import { OnlineMap, type MapAnswers } from "./online-map";
import type { MapPieces } from "./generated/MapPieces";
import type { SeatBatch } from "./generated/SeatBatch";
import type { SeatSnapshot } from "./generated/SeatSnapshot";

const snapshot: SeatSnapshot = {
  seat: 1,
  seq: "3",
  hash: "0",
  entities: [],
  terrain: [
    [5, 1],
    [6, 2],
  ],
  width: 10,
  height: 4,
  wrap_x: true,
  wrap_y: false,
  planes: 1,
  visible: [5],
};

const batch = (ops: SeatBatch["patch"]["ops"]): SeatBatch => ({ seq: "3", events: [], patch: { ops } } as unknown as SeatBatch);

function fake(pieces: MapPieces) {
  const asked: string[] = [];
  const answers: MapAnswers = {
    mapPieces: async (seat) => {
      asked.push(`pieces:${seat}`);
      return pieces;
    },
    pathPreview: async (seat, unit, x, y) => {
      asked.push(`path:${seat}:${unit}:${x},${y}`);
      return x === 9 ? null : { path: [{ plane: 0, x: 5, y: 0 }, { plane: 0, x, y }], cost: 4 };
    },
  };
  return { answers, asked, pieces };
}

describe("OnlineMap", () => {
  it("draws nothing before the snapshot, then the frames' terrain with the view core's pieces", async () => {
    const view = fake({ units: [{ id: 7, x: 5, y: 0, mine: true }], cities: [{ id: 3, x: 6, y: 0, mine: false }], visible: [5, 6] });
    const map = new OnlineMap(view.answers);
    expect(await map.refresh()).toBeUndefined();
    expect(view.asked).toEqual([]);

    map.snapshot(snapshot);
    map.batch(batch([{ Tile: { index: 7, value: 3 } }, { Tile: { index: 6, value: null } }]));
    const model = (await map.refresh())!;
    expect(view.asked).toEqual(["pieces:1"]);
    expect(model.width).toBe(10);
    expect(model.height).toBe(4);
    expect([...model.terrain]).toEqual([
      [5, 1],
      [7, 3],
    ]);
    expect(model.visible).toEqual([5, 6]);
    expect(model.units).toEqual(view.pieces.units);
    expect(model.cities).toEqual(view.pieces.cities);
  });

  it("selects the seat's unit, previews a path, moves on the second click and clears on the unit", async () => {
    const view = fake({ units: [{ id: 7, x: 5, y: 0, mine: true }, { id: 8, x: 2, y: 0, mine: false }], cities: [], visible: [] });
    const map = new OnlineMap(view.answers);
    map.snapshot(snapshot);
    await map.refresh();

    expect(await map.pick(2, 0)).toEqual({ t: "none" });
    expect(await map.pick(5, 0)).toEqual({ t: "select", unit: view.pieces.units[0] });
    const shown = await map.pick(6, 1);
    expect(shown).toMatchObject({ t: "preview", to: { x: 6, y: 1 }, preview: { cost: 4 } });
    expect(map.preview()?.cost).toBe(4);
    expect(view.asked.at(-1)).toBe("path:1:7:6,1");

    // No path: the preview is null, and a second click asks again instead of moving.
    expect(await map.pick(9, 0)).toMatchObject({ t: "preview", preview: null });
    expect(await map.pick(9, 0)).toMatchObject({ t: "preview", preview: null });

    await map.pick(6, 1);
    const moved = await map.pick(6, 1);
    expect(moved).toEqual({
      t: "move",
      unit: 7,
      command: { t: "UnitMove", units: [7], path: [{ plane: 0, x: 5, y: 0 }, { plane: 0, x: 6, y: 1 }] },
    });
    expect(map.selection()).toBeUndefined();

    await map.pick(5, 0);
    expect(await map.pick(5, 0)).toEqual({ t: "clear" });
    expect(map.preview()).toBeNull();
  });

  it("drops the selection when the unit leaves the view, and the preview when it moves", async () => {
    const pieces: MapPieces = { units: [{ id: 7, x: 5, y: 0, mine: true }], cities: [], visible: [] };
    const view = fake(pieces);
    const map = new OnlineMap(view.answers);
    map.snapshot(snapshot);
    await map.refresh();
    await map.pick(5, 0);
    await map.pick(6, 1);
    pieces.units = [{ id: 7, x: 6, y: 1, mine: true }];
    await map.refresh();
    expect(map.selection()).toEqual({ id: 7, x: 6, y: 1, mine: true });
    expect(map.preview()).toBeNull();
    pieces.units = [];
    await map.refresh();
    expect(map.selection()).toBeUndefined();
  });

  it("shows either plane of a two-plane world, re-indexing its tiles and pieces (T-849)", async () => {
    const two: SeatSnapshot = { ...snapshot, planes: 2, terrain: [[5, 1], [45, 9]], visible: [5, 45] };
    const view = fake({
      units: [{ id: 7, x: 5, y: 0, mine: true, plane: 0 }, { id: 8, x: 2, y: 1, mine: true, plane: 1 }],
      cities: [],
      visible: [5, 45],
    } as MapPieces);
    const map = new OnlineMap(view.answers);
    map.snapshot(two);
    expect(map.planes()).toBe(2);
    let model = await map.refresh();
    expect(model?.plane).toBe(0);
    expect([...model!.terrain]).toEqual([[5, 1]]);
    expect(model!.units.map((u) => u.id)).toEqual([7]);

    map.togglePlane();
    model = await map.refresh();
    expect(model?.plane).toBe(1);
    expect([...model!.terrain]).toEqual([[5, 9]]);
    expect([...model!.visible]).toEqual([5]);
    expect(model!.units.map((u) => u.id)).toEqual([8]);
    expect(await map.pick(2, 1)).toEqual({
      t: "select",
      unit: { id: 8, x: 2, y: 1, mine: true, plane: 1 },
    });
    expect(await map.pick(3, 1)).toMatchObject({ t: "preview", to: { x: 3, y: 1 }, preview: { cost: 4 } });

    map.togglePlane();
    expect(map.plane()).toBe(0);
    expect(map.selection()).toBeUndefined();
  });

  it("keeps a one-plane world on its plane", () => {
    const map = new OnlineMap(fake({ units: [], cities: [], visible: [] }).answers);
    map.snapshot(snapshot);
    map.togglePlane();
    expect(map.plane()).toBe(0);
  });

  describe("moves over several turns", () => {
    const path = [5, 6, 7, 8].map((x) => ({ plane: 0, x, y: 0 }));
    const at = (x: number, moves_left: number, standing_order?: unknown) => ({ id: 7, plane: 0, x, y: 0, moves_left, standing_order });
    async function started(row: ReturnType<typeof at>, extra: Partial<MapPieces> = {}) {
      const state = { row, turn: 1, extra };
      const map = new OnlineMap({
        mapPieces: async () => ({ units: [{ id: 7, x: state.row.x, y: 0, mine: true, plane: 0 }], cities: [], visible: [], sites: [], marks: [], ...state.extra }) as unknown as MapPieces,
        pathPreview: async () => ({ path, cost: 6 }),
        seatSummary: async () => ({ turn: state.turn, units: [state.row] }) as never,
      });
      map.snapshot(snapshot);
      await map.refresh();
      return { map, state };
    }
    const commit = async (map: OnlineMap) => {
      await map.pick(5, 0);
      await map.pick(8, 0);
      return map.pick(8, 0);
    };

    it("sends a Go To for a target picked with no moves left", async () => {
      const { map } = await started(at(5, 0));
      expect(await commit(map)).toMatchObject({ t: "move", command: { t: "UnitOrder", units: [7], order: { t: "GoTo", path } } });
      await map.refresh();
      expect(map.followUp()).toBeUndefined();
    });

    it("keeps a stack together: a unit without moves is chosen too, and everyone again after the turn change", async () => {
      const row = (id: number, moves_left: number) => ({ id, plane: 0, x: 5, y: 0, moves_left });
      const state = { turn: 1, units: [row(7, 2), row(8, 0)], foes: [] as { id: number; x: number; y: number; mine: boolean; plane: number }[] };
      const map = new OnlineMap({
        mapPieces: async () => ({ units: [...state.units.map(({ id }) => ({ id, x: 5, y: 0, mine: true, plane: 0 })), ...state.foes], cities: [], visible: [], sites: [], marks: [] }) as unknown as MapPieces,
        pathPreview: async () => ({ path: path.slice(0, 2), cost: 2 }),
        seatSummary: async () => ({ turn: state.turn, units: state.units }) as never,
      });
      map.snapshot(snapshot);
      await map.refresh();
      await map.pick(5, 0);
      expect(map.active()).toEqual([7, 8]);
      // An attack waits for the tired unit.
      state.foes = [{ id: 9, x: 6, y: 0, mine: false, plane: 0 }];
      await map.refresh();
      await map.pick(6, 0);
      expect(await map.pick(6, 0)).toEqual({ t: "held", tired: 1 });
      map.toggle(8);
      expect(map.active()).toEqual([7]);
      state.turn = 2;
      state.units = [row(7, 2), row(8, 2)];
      await map.refresh();
      expect(map.active()).toEqual([7, 8]);
    });

    it("sends the rest of the path once, when the stack stopped on the way", async () => {
      const { map, state } = await started(at(5, 2));
      expect(await commit(map)).toMatchObject({ command: { t: "UnitMove" } });
      await map.refresh();
      expect(map.followUp()).toBeUndefined();
      state.row = at(6, 0);
      await map.refresh();
      expect(map.followUp()).toEqual({ t: "UnitOrder", units: [7], order: { t: "GoTo", path: path.slice(1) } });
      expect(map.followUp()).toBeUndefined();
    });

    it("sends nothing after a refused move, or when someone holds the target", async () => {
      const refused = await started(at(5, 2));
      await commit(refused.map);
      refused.state.turn = 2;
      refused.state.row = at(6, 0);
      await refused.map.refresh();
      expect(refused.map.followUp()).toBeUndefined();

      const met = await started(at(5, 2));
      await commit(met.map);
      met.state.row = at(7, 0);
      met.state.extra = { sites: [{ x: 8, y: 0, plane: 0 }] as never };
      await met.map.refresh();
      expect(met.map.followUp()).toBeUndefined();
    });

    it("draws the route of a standing Go To", async () => {
      const { map } = await started(at(5, 0, { t: "GoTo", path }));
      await map.pick(5, 0);
      expect(map.route()).toEqual(path);
    });
  });
});
