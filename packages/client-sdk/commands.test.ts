// Runs under Node's type stripping: `node commands.test.ts` (client-sdk `test`). No test framework.
import { builders } from "./commands.ts";

function expectEqual(actual: unknown, expected: unknown, label: string): void {
  const a = JSON.stringify(actual, (_, v) => (typeof v === "bigint" ? v.toString() : v));
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${label}: got ${a}, expected ${e}`);
}

expectEqual(builders.Spawn({ x: 3, y: 4 }), { t: "Spawn", x: 3, y: 4 }, "Spawn");
expectEqual(builders.Move({ unit: 7, dx: -1, dy: 1 }), { t: "Move", unit: 7, dx: -1, dy: 1 }, "Move");
expectEqual(builders.Roll({ sides: 6 }), { t: "Roll", sides: 6 }, "Roll");
expectEqual(builders.EndTurn(), { t: "EndTurn" }, "EndTurn");
expectEqual(
  builders.SysPhase({ phase: "upkeep", rule: "pay" }),
  { t: "SysPhase", phase: "upkeep", rule: "pay" },
  "SysPhase",
);
expectEqual(
  builders.SetSeat({ seat: 1, controller: { k: "AiProfile", profile: "normal" } }),
  { t: "SetSeat", seat: 1, controller: { k: "AiProfile", profile: "normal" } },
  "SetSeat",
);
expectEqual(builders.CreateWizard({ seat: 2 }), { t: "CreateWizard", seat: 2 }, "CreateWizard");
expectEqual(
  builders.Decide({ decision: 5, option: "yes" }),
  { t: "Decide", decision: 5, option: "yes" },
  "Decide",
);
expectEqual(
  builders.SetOption({ wizard: 9, option: "hints", value: { Bool: true } }),
  { t: "SetOption", wizard: 9, option: "hints", value: { Bool: true } },
  "SetOption",
);
expectEqual(
  builders.Debug({ op: { op: "GiveGold", wizard: 9, amount: "100" } }),
  { t: "Debug", op: { op: "GiveGold", wizard: 9, amount: "100" } },
  "Debug",
);

console.log(`client-sdk commands: ${Object.keys(builders).length} builders match`);
