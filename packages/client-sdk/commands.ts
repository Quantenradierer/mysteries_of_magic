// Typed command builders (architecture §11): the UI makes commands with these, never by hand.
// Every type comes from the generated `Command`, so a Rust change that adds, removes or renames a
// variant or field fails `tsc` here until a builder is updated (T-028b).
import type { Act } from "./generated/Act";
import type { Cell } from "./generated/Cell";
import type { Command } from "./generated/Command";
import type { DebugOp } from "./generated/DebugOp";
import type { SeatController } from "./generated/SeatController";

type Variant<T extends Command["t"]> = Extract<Command, { t: T }>;
type Fields<T extends Command["t"]> = Omit<Variant<T>, "t">;

/** One builder per `Command` variant. A variant with no fields takes no argument. */
export type CommandBuilders = {
  [T in Command["t"]]: (...args: Fields<T> extends Record<string, never> ? [] : [Fields<T>]) => Variant<T>;
};

export const builders: CommandBuilders = {
  Spawn: ({ x, y }) => ({ t: "Spawn", x, y }),
  Move: ({ unit, dx, dy }) => ({ t: "Move", unit, dx, dy }),
  UnitMove: ({ units, path }) => ({ t: "UnitMove", units, path }),
  UnitOrder: ({ units, order }) => ({ t: "UnitOrder", units, order }),
  UnitDisband: ({ units }) => ({ t: "UnitDisband", units }),
  Meld: ({ unit }) => ({ t: "Meld", unit }),
  UnitFoundCity: ({ unit }) => ({ t: "UnitFoundCity", unit }),
  CityRename: ({ city, name }) => ({ t: "CityRename", city, name }),
  BattleAct: ({ battle, act }) => ({ t: "BattleAct", battle, act }),
  BattleCast: ({ battle, unit, spell, target, extra_mana }) => ({ t: "BattleCast", battle, unit, spell, target, extra_mana }),
  Roll: ({ sides }) => ({ t: "Roll", sides }),
  EndTurn: () => ({ t: "EndTurn" }),
  Resign: () => ({ t: "Resign" }),
  SysPhase: ({ phase, rule }) => ({ t: "SysPhase", phase, rule }),
  SetSeat: ({ seat, controller }) => ({ t: "SetSeat", seat, controller }),
  CreateWizard: ({ seat }) => ({ t: "CreateWizard", seat }),
  SetCityOwner: ({ city, wizard }) => ({ t: "SetCityOwner", city, wizard }),
  CitySetBuild: ({ city, item }) => ({ t: "CitySetBuild", city, item }),
  CitySetFarmers: ({ city, farmers }) => ({ t: "CitySetFarmers", city, farmers }),
  CityBuy: ({ city }) => ({ t: "CityBuy", city }),
  CitySetQueue: ({ city, items }) => ({ t: "CitySetQueue", city, items }),
  CityCancelBuild: ({ city }) => ({ t: "CityCancelBuild", city }),
  CitySwapBuild: ({ city }) => ({ t: "CitySwapBuild", city }),
  CitySell: ({ city, building }) => ({ t: "CitySell", city, building }),
  ItemCreate: ({ design }) => ({ t: "ItemCreate", design }),
  ItemEquip: ({ item, hero }) => ({ t: "ItemEquip", item, hero }),
  ItemUnequip: ({ item }) => ({ t: "ItemUnequip", item }),
  ItemSwap: ({ item, other }) => ({ t: "ItemSwap", item, other }),
  ItemBreak: ({ item }) => ({ t: "ItemBreak", item }),
  Decide: ({ decision, option }) => ({ t: "Decide", decision, option }),
  SetOption: ({ wizard, option, value }) => ({ t: "SetOption", wizard, option, value }),
  Debug: ({ op }) => ({ t: "Debug", op }),
  SetStartingGold: ({ wizard, gold }) => ({ t: "SetStartingGold", wizard, gold }),
  SetStartingWizard: ({ wizard, realm_books, skill_points, alchemy }) => ({ t: "SetStartingWizard", wizard, realm_books, skill_points, alchemy }),
  SetStartingSpells: ({ wizard, picks }) => ({ t: "SetStartingSpells", wizard, picks }),
  GrantStartingSpells: ({ wizard, spells }) => ({ t: "GrantStartingSpells", wizard, spells }),
  SetStartingTraits: ({ wizard, wizardTraits, banner }) => ({ t: "SetStartingTraits", wizard, wizardTraits, banner }),
  SetStartingGrade: ({ city, key, grade }) => ({ t: "SetStartingGrade", city, key, grade }),
  SetAiProfile: ({ wizard, personality, objective }) => ({ t: "SetAiProfile", wizard, personality, objective }),
  WizardSetAutoProduction: ({ wizard, on }) => ({ t: "WizardSetAutoProduction", wizard, on }),
  Mod: ({ module, name, args }) => ({ t: "Mod", module, name, args }),
  SpellCast: ({ wizard, spell, extra_mana }) => ({ t: "SpellCast", wizard, spell, extra_mana: extra_mana ?? 0 }),
  SpellCancel: ({ wizard }) => ({ t: "SpellCancel", wizard }),
  EnchCancel: ({ enchantment }) => ({ t: "EnchCancel", enchantment }),
  Dispel: ({ enchantment, strength, factor, mana }) => ({ t: "Dispel", enchantment, strength, factor, mana }),
  WizardSetTax: ({ wizard, half_gold }) => ({ t: "WizardSetTax", wizard, half_gold }),
  MagicSetSplit: ({ wizard, slider, share }) => ({ t: "MagicSetSplit", wizard, slider, share }),
  MagicSetLock: ({ wizard, slider, locked }) => ({ t: "MagicSetLock", wizard, slider, locked }),
  AlchemyConvert: ({ wizard, from, amount }) => ({ t: "AlchemyConvert", wizard, from, amount }),
  ResearchPick: ({ wizard, spell }) => ({ t: "ResearchPick", wizard, spell }),
  Parley: ({ wizard }) => ({ t: "Parley", wizard }),
  DiploPropose: ({ to, offer }) => ({ t: "DiploPropose", to, offer }),
  DiploProposeTerms: ({ to, offer, terms }) => ({ t: "DiploProposeTerms", to, offer, terms }),
};

/** The controller of a seat played on this machine (a protocol tag, not user-facing text). */
export const localHuman: SeatController = { k: "LocalHuman" };

/** Battle acts (T-045, T-113, T-113a, design): the `Act` values a `BattleAct` command carries. */
export const acts = {
  move: (unit: number, from: Cell, to: Cell): Act => ({ k: "Move", unit, path: [cell(from), cell(to)] }),
  melee: (unit: number, target: number): Act => ({ k: "Melee", unit, target }),
  breach: (unit: number, target: Cell): Act => ({ k: "Breach", unit, target: cell(target) }),
  ranged: (unit: number, target: number): Act => ({ k: "Ranged", unit, target }),
  summon: (unit: number): Act => ({ k: "Summon", unit }),
  wait: (unit: number): Act => ({ k: "Wait", unit }),
  done: (unit: number): Act => ({ k: "Done", unit }),
  flee: (unit: number): Act => ({ k: "Flee", unit }),
  auto: (side: number): Act => ({ k: "Auto", side }),
  quick: (side: number): Act => ({ k: "Quick", side }),
};

/** Debug operations the demo and the browser test set up (debug games only, T-045). */
export const debugOp = {
  setUnitOwner: (unit: number, wizard: number): DebugOp => ({ op: "SetUnitOwner", unit, wizard }),
  giveGold: (wizard: number, amount: number): DebugOp => ({ op: "GiveGold", wizard, amount: String(amount) }),
  setSkill: (wizard: number, points: number): DebugOp => ({ op: "SetWizardSkill", wizard, points: String(points) }),
  setUnitType: (unit: number, record: string): DebugOp => ({ op: "SetUnitType", unit, record }),
  setUnitComponent: (unit: number, key: string, value: number): DebugOp => ({ op: "SetUnitComponent", unit, key, value: String(value) }),
  setCityInt: (city: number, key: string, value: number): DebugOp => ({ op: "SetCityInt", city, key, value: String(value) }),
  addUnitEnchantment: (unit: number, caster: number, record: string, upkeep: number): DebugOp => ({ op: "AddUnitEnchantment", unit, caster, record, upkeep }),
  addCityEnchantment: (city: number, caster: number, record: string, upkeep: number): DebugOp => ({ op: "AddCityEnchantment", city, caster, record, upkeep }),
  setWizardStat: (wizard: number, stat: string, value: number): DebugOp => ({ op: "SetWizardStat", wizard, stat, value: String(value) }),
  setWizardOption: (wizard: number, option: string, on: boolean): DebugOp => ({ op: "SetWizardOption", wizard, option, on }),
  finishForge: (wizard: number): DebugOp => ({ op: "FinishForge", wizard }),
  learnSpell: (wizard: number, spell: string): DebugOp => ({ op: "LearnSpell", wizard, spell }),
  offerSpell: (wizard: number, spell: string): DebugOp => ({ op: "OfferSpell", wizard, spell }),
  setRelation: (wizard: number, other: number, pact: number, dp: number, contact: boolean): DebugOp => ({ op: "SetRelation", wizard, other, pact, dp: String(dp), contact }),
  addWorldEnchantment: (caster: number, record: string, upkeep: number): DebugOp => ({ op: "AddWorldEnchantment", caster, record, upkeep }),
  openDecision: (seat: number, kind: string, options: string[], defaultOption: string, parts: { texts?: [string, string][]; numbers?: [string, number][]; lists?: [string, string[]][] } = {}): DebugOp => ({
    op: "OpenDecision",
    seat,
    kind,
    options,
    default: defaultOption,
    parts: { texts: parts.texts ?? [], numbers: parts.numbers ?? [], lists: parts.lists ?? [] },
  }),
  setUnitMelee: (unit: number, points: number): DebugOp => ({ op: "SetUnitComponent", unit, key: "combat.melee", value: String(points) }),
};

function cell(at: Cell): Cell {
  return { x: at.x, y: at.y };
}
