// Runs under Node's type stripping: `node commands.test.ts` (client-sdk `test`). No test framework.
import { builders } from "./commands.ts";

function expectEqual(actual: unknown, expected: unknown, label: string): void {
  const text = (v: unknown) => JSON.stringify(v, (_, x) => (typeof x === "bigint" ? x.toString() : x));
  const a = text(actual);
  const e = text(expected);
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
expectEqual(builders.SetCityOwner({ city: 4, wizard: 1 }), { t: "SetCityOwner", city: 4, wizard: 1 }, "SetCityOwner");
expectEqual(
  builders.SetStartingGold({ wizard: 1, gold: BigInt(125) }),
  { t: "SetStartingGold", wizard: 1, gold: BigInt(125) },
  "SetStartingGold",
);
expectEqual(
  builders.WizardSetTax({ wizard: 1, half_gold: BigInt(3) }),
  { t: "WizardSetTax", wizard: 1, half_gold: BigInt(3) },
  "WizardSetTax",
);
expectEqual(
  builders.MagicSetSplit({ wizard: 1, slider: "mana", share: BigInt(500) }),
  { t: "MagicSetSplit", wizard: 1, slider: "mana", share: BigInt(500) },
  "MagicSetSplit",
);
expectEqual(
  builders.MagicSetLock({ wizard: 1, slider: "research", locked: true }),
  { t: "MagicSetLock", wizard: 1, slider: "research", locked: true },
  "MagicSetLock",
);
expectEqual(
  builders.AlchemyConvert({ wizard: 1, from: "gold", amount: BigInt(100) }),
  { t: "AlchemyConvert", wizard: 1, from: "gold", amount: BigInt(100) },
  "AlchemyConvert",
);
expectEqual(builders.CitySetBuild({ city: 4, item: "test:building/sawmill" }), { t: "CitySetBuild", city: 4, item: "test:building/sawmill" }, "CitySetBuild");
expectEqual(builders.CitySetFarmers({ city: 4, farmers: 2 }), { t: "CitySetFarmers", city: 4, farmers: 2 }, "CitySetFarmers");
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
