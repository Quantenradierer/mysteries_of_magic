// the online Auto loop waits for the server's Batch/Rejected before scheduling the
// next step, stops Auto on a refusal, and does not spin on a `null` Auto step. The link's
// `settled` correlates each send with the server's answer, in order.
import { afterEach, describe, expect, it } from "vitest";
import type { BattleInfoView, BattleView, Command, ServerMsg, SessionReply } from "client-sdk";
import { Speed } from "ui";
import { startBattle, type BattleLink, type BattleSurface } from "../src/battle";
import { onlineBattleLink } from "../src/join";

/** Lets queued microtasks and the Auto delay run. */
const tick = async (ms = 5): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, ms));
};

const field = {
  width: 4,
  height: 3,
  terrain: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  walls: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  gates: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
};

const battleView = (): BattleView =>
  ({
    battle: 1,
    x: 0,
    y: 0,
    field,
    sides: [
      { seat: 0, units: [1] },
      { seat: 1, units: [2] },
    ],
    active: 0,
    turn: 1,
    combatants: [
      { unit: 1, side: 0, at: { x: 0, y: 0 }, moves: 2, waiting: false, done: false, figures: 10, wounds: 0, hits: 0, melee: 5, defence: 3, struck: false, ammo: 0 },
      { unit: 2, side: 1, at: { x: 3, y: 2 }, moves: 2, waiting: false, done: false, figures: 10, wounds: 0, hits: 0, melee: 5, defence: 3, struck: false, ammo: 0 },
    ],
  }) as unknown as BattleView;

const battleInfo = (): BattleInfoView =>
  ({
    battle: 1,
    is_city: false,
    city_block: null,
    city_buildings: [],
    auto: [true, false],
    wizard_cast_used: [false, false],
    wizard_mana: [10, 10],
    wizard_skill: [1, 1],
    wizards: [null, null],
    combatants: [],
    spells: [],
    enchantments: [],
    wall_cells: 0,
    field_size: [4, 3],
    node_type: null,
    node_realm: null,
    terrain: 0,
  }) as unknown as BattleInfoView;

const waitCmd = (): Command => ({ t: "BattleAct", battle: 1, act: { k: "Wait" } }) as unknown as Command;

interface Harness {
  control: Awaited<ReturnType<typeof startBattle>>;
  sends: { seat: number; cmd: Command }[];
  pending: { resolve: (reply: SessionReply | undefined) => void }[];
  steps: () => number;
}

async function setup(
  step: () => Command | null = () => waitCmd(),
  surfaceOpts: { busy?: () => boolean; updates?: Array<{ view: BattleView | undefined; sel: unknown }> } = {},
): Promise<Harness> {
  const view = battleView();
  const sends: { seat: number; cmd: Command }[] = [];
  const pending: { resolve: (reply: SessionReply | undefined) => void }[] = [];
  let steps = 0;
  const link: BattleLink = {
    seat: 0,
    // Like the online link, a send resolves only when the server answers ().
    send: (seat, cmd) => {
      sends.push({ seat, cmd });
      return new Promise<SessionReply | undefined>((resolve) => pending.push({ resolve }));
    },
    battleView: () => Promise.resolve(view),
    battleInfo: () => Promise.resolve(battleInfo()),
    battleAutoStep: () => {
      steps++;
      return Promise.resolve(step());
    },
  };
  const control = await startBattle(
    link,
    { field: document.createElement("div"), panel: document.createElement("div") },
    () => undefined,
    () =>
      Promise.resolve({
        update: (v: BattleView | undefined, sel: unknown) => surfaceOpts.updates?.push({ view: v, sel }),
        onPick: () => undefined,
        busy: surfaceOpts.busy,
      } as unknown as BattleSurface),
  );
  return { control, sends, pending, steps: () => steps };
}

describe("online Auto waits for the server before the next step", () => {
  it("does not spam commands while the server's Batch is outstanding", async () => {
    const h = await setup();
    h.control.sync(battleView());
    await tick(340); // refreshExtras lands, the Normal Auto delay fires, the first command goes out.
    expect(h.sends.length).toBe(1);
    // The send is still outstanding: no further step or command may go out, however long we wait.
    await tick(400);
    expect(h.sends.length).toBe(1);
    // The server answers with the Batch; the loop then schedules exactly one more step.
    h.pending[0]!.resolve(undefined);
    h.control.advance(battleView(), []);
    await tick(340);
    expect(h.sends.length).toBe(2);
  });

  it("stops Auto when the server rejects the command", async () => {
    const h = await setup();
    h.control.sync(battleView());
    await tick(340);
    expect(h.sends.length).toBe(1);
    h.pending[0]!.resolve({ t: "Rejected", error: {} } as unknown as SessionReply);
    await tick();
    expect(h.control.debug.autoActive()).toBe(false);
    expect(h.control.debug.message()).not.toBeNull();
    // The Auto-off toggle is the only further send; the loop never asks for another step.
    const afterReject = h.sends.length;
    expect(afterReject).toBe(2);
    await tick(400);
    expect(h.sends.length).toBe(afterReject);
  });

  it("stops Auto when the page reports a refusal mid-step", async () => {
    const h = await setup();
    h.control.sync(battleView());
    await tick(340);
    // A step is outstanding; a refusal reported on the page must stop Auto at once.
    expect(h.sends.length).toBe(1);
    h.control.refused("refused");
    expect(h.control.debug.autoActive()).toBe(false);
    expect(h.control.debug.message()).not.toBeNull();
    const after = h.sends.length;
    expect(after).toBe(2); // the Auto-off toggle
    await tick(400);
    expect(h.sends.length).toBe(after);
    // Resolving the stale send afterwards must not restart the loop either.
    h.pending[0]!.resolve(undefined);
    await tick(400);
    expect(h.sends.length).toBe(after);
  });

  it("does not reschedule when the Auto step comes back null", async () => {
    const h = await setup(() => null);
    h.control.sync(battleView());
    await tick(360);
    expect(h.steps()).toBe(1);
    expect(h.sends.length).toBe(0);
    await tick(400);
    expect(h.steps()).toBe(1);
    expect(h.sends.length).toBe(0);
  });

  it("waits for battlefield animations to finish before sending the next Auto step", async () => {
    let animating = true;
    const h = await setup(() => waitCmd(), { busy: () => animating });
    h.control.sync(battleView());
    await tick(400);
    // Still animating, so no Auto step has been sent yet.
    expect(h.sends.length).toBe(0);
    animating = false;
    await tick(380);
    expect(h.sends.length).toBe(1);
  });
});

describe("BattleEnded casualties", () => {
  it("does not kill surviving duplicate units when an earlier unit of the same type died", async () => {
    const turn1: BattleView = {
      battle: 1,
      x: 0,
      y: 0,
      field,
      sides: [
        { seat: 0, units: [1, 2, 3] },
        { seat: 1, units: [4] },
      ],
      active: 0,
      turn: 1,
      combatants: [
        { unit: 1, side: 0, at: { x: 0, y: 0 }, moves: 2, waiting: false, done: false, figures: 4, wounds: 0, hits: 0, melee: 5, defence: 3, struck: false, ammo: 0 },
        { unit: 2, side: 0, at: { x: 0, y: 1 }, moves: 2, waiting: false, done: false, figures: 4, wounds: 0, hits: 0, melee: 5, defence: 3, struck: false, ammo: 0 },
        { unit: 3, side: 0, at: { x: 0, y: 2 }, moves: 2, waiting: false, done: false, figures: 4, wounds: 0, hits: 0, melee: 3, defence: 2, struck: false, ammo: 6 },
        { unit: 4, side: 1, at: { x: 3, y: 2 }, moves: 2, waiting: false, done: false, figures: 1, wounds: 0, hits: 0, melee: 5, defence: 3, struck: false, ammo: 0 },
      ],
    } as unknown as BattleView;

    const info: BattleInfoView = {
      ...battleInfo(),
      auto: [false, false],
      combatants: [
        { unit: 1, record: "core:unit/spearman", ammo: 0, ranged: 0, item_charges: [] },
        { unit: 2, record: "core:unit/spearman", ammo: 0, ranged: 0, item_charges: [] },
        { unit: 3, record: "core:unit/bowmen", ammo: 6, ranged: 3, item_charges: [] },
        { unit: 4, record: "core:unit/troll", ammo: 0, ranged: 0, item_charges: [] },
      ],
    } as unknown as BattleInfoView;

    let current: BattleView | null = turn1;
    const link: BattleLink = {
      seat: 0,
      send: () => Promise.resolve(undefined),
      battleView: () => Promise.resolve(current),
      battleInfo: () => Promise.resolve(info),
    };
    const control = await startBattle(
      link,
      { field: document.createElement("div"), panel: document.createElement("div") },
      () => undefined,
      () => Promise.resolve({ update: () => undefined, onPick: () => undefined } as unknown as BattleSurface),
    );
    control.sync(turn1);
    await tick(20);

    // Turn 1: Spearman #1 dies, Spearman #2 and Bowmen #3 survive.
    const turn2: BattleView = {
      ...turn1,
      turn: 2,
      combatants: turn1.combatants.filter((c) => c.unit !== 1),
    };
    current = turn2;
    control.advance(turn2, []);
    await tick(20);

    // Turn 2: Bowmen #3 shoots the last enemy (Troll #4). BattleEnded lists the earlier Spearman casualty.
    current = null;
    control.advance(null, [
      {
        seq: 1,
        kind: {
          t: "BattleEnded",
          battle: 1,
          winner: 0,
          losses: [1, 1],
          casualties: [["core:unit/spearman"], ["core:unit/troll"]],
          experience: [],
          fame: 0,
          gold: 0,
          mana: 0,
          items: 0,
        },
      } as never,
    ]);

    const after = control.debug.view();
    expect(after?.combatants.map((c) => c.unit)).toEqual([2, 3]);
    expect(control.debug.lines()).not.toContain("core:unit/spearman fell.");
    expect(control.debug.lines().some((l) => l.includes("Spearmen") || l.includes("spearman"))).toBe(false);
    // Speed import used for type check
    expect(Speed.Normal).toBe(1);
  });
});

describe("the online battle link correlates sends with server answers", () => {
  const core = { battleView: () => Promise.resolve(null) };
  const socket = () => {
    const sent: Command[] = [];
    return { sent, command: (_seat: number, cmd: Command) => void sent.push(cmd), query: () => Promise.resolve([]), ready: () => undefined };
  };

  it("resolves each pending send with the server's Batch or Rejected, in order", async () => {
    const s = socket();
    const link = onlineBattleLink(() => 0, () => s as never, core);
    const first = link.send(0, waitCmd());
    const second = link.send(0, waitCmd());
    expect(s.sent.length).toBe(2);
    // A Rejected resolves its send with the refusal so Auto can stop.
    link.settled({ t: "Rejected", error: { reason: "no" } } as unknown as ServerMsg);
    await expect(first).resolves.toMatchObject({ t: "Rejected" });
    // A Batch resolves its send with undefined; the view still flows through the page's message path.
    link.settled({ t: "Batch" } as unknown as ServerMsg);
    await expect(second).resolves.toBeUndefined();
    // A second Batch with nothing pending is a no-op.
    link.settled({ t: "Batch" } as unknown as ServerMsg);
  });

  it("rejects a send when the socket is gone", async () => {
    const link = onlineBattleLink(() => 0, () => undefined, core);
    await expect(link.send(0, waitCmd())).rejects.toThrow();
  });

  it("takes the seat's legal acts from the server, not from the view core", async () => {
    const answer = { seat: 0, battle: 1, acts: [], movable: [] };
    const asked: unknown[] = [];
    const open = { query: (q: unknown) => (asked.push(q), Promise.resolve(answer)) };
    const link = onlineBattleLink(() => 0, () => open as never, core);
    await expect(link.legalActs()).resolves.toBe(answer);
    expect(asked).toEqual([{ q: "LegalActs" }]);
  });
});
