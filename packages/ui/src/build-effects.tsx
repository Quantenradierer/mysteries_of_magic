// What an item of a town's build list does, as in the top bar: a figure and a picture. The words are in the tooltip and for
// screen readers.
import type { ReactNode } from "react";
import type { BuildEffect, CityBuildInfo } from "client-sdk";
import { english } from "i18n";
import data from "./build-effects-data.json";
import { effectText, isUnitBuild, rankName } from "./build-reasons";
import { nameOf } from "./content-names";
import { Icon, iconNamed } from "./icon";
import { SkinImage, resourceIconKeys } from "./skin-image";
import { UnitPicture, upkeepText } from "./unit-numbers";

type Look = { resource?: string; icon?: string; percent?: boolean };
const LOOKS: Record<string, Look | undefined> = data.effects;
const KIND_TOKENS = { limit: "max_pop", growth: "growth", level: "start_level", weapons: "weapons", trade: "trade_goods", waterFood: "water_food" } as const;
const RESOURCE_TOKENS = { gold: "gold", upkeep: "upkeep", food: "food", mana: "mana" } as const;
const UPKEEPS = [RESOURCE_TOKENS.food, RESOURCE_TOKENS.mana] as const;
const MARKS = { minus: "\u2212", plus: "+", percent: "%", to: "\u2192", slash: "/" } as const;
const PICTURE = 17;

const signed = (n: number): string => `${n < 0 ? MARKS.minus : MARKS.plus}${Math.abs(n)}`;

/** A figure and its picture, named for a pointer and a screen reader. */
export function Fact({ text, children }: { text: string; children: ReactNode }) {
  return (
    <span className="town-fact" role="img" aria-label={text} title={text}>
      {children}
    </span>
  );
}

function Effect({ effect: { kind, amount } }: { effect: BuildEffect }) {
  const look = LOOKS[kind];
  const text = effectText(kind, amount);
  if (!look || !text) return null;
  const trade = kind === KIND_TOKENS.trade;
  return (
    <Fact text={text}>
      {kind === KIND_TOKENS.level ? null : <b>{kind === KIND_TOKENS.weapons ? MARKS.plus : kind === KIND_TOKENS.waterFood ? signed(amount / 10) : `${trade ? amount : signed(amount)}${look.percent ? MARKS.percent : ""}`}</b>}
      {look.resource ? <SkinImage size={PICTURE} keys={resourceIconKeys(look.resource)} /> : <Icon name={iconNamed(look.icon!)} />}
      {kind === KIND_TOKENS.limit ? <b>{english.t("ui/town/pop-max")}</b> : kind === KIND_TOKENS.growth ? <b>{english.t("ui/town/pop-growth")}</b> : kind === KIND_TOKENS.level ? <b>{rankName(amount)}</b> : null}
      {kind === KIND_TOKENS.waterFood ? (
        <>
          {MARKS.slash}
          <Icon name={iconNamed("water")} />
        </>
      ) : null}
      {trade ? (
        <>
          {MARKS.to}
          <SkinImage size={PICTURE} keys={resourceIconKeys(RESOURCE_TOKENS.gold)} />
        </>
      ) : null}
    </Fact>
  );
}

const CARD = [
  { key: "melee", label: "ui/numbers/melee" },
  { key: "defence", label: "ui/numbers/defence" },
  { key: "max_hp", label: "ui/numbers/health" },
] as const;

const shown = (info: CityBuildInfo): BuildEffect[] => info.effects.filter((e) => LOOKS[e.kind]);

/** The most important of what an item does; `rest` for what the row leaves out. A building without an effect shows the units it leads to. */
export function BuildEffects({ info, rest = false }: { info: CityBuildInfo; rest?: boolean }) {
  if (rest) return info.unit ? null : shown(info).slice(ROW_EFFECTS).map((e) => <Effect key={e.kind} effect={e} />);
  if (info.citizens > 0) {
    const text = info.citizens === 1 ? english.t("ui/build/citizens-one") : english.t("ui/build/citizens", { amount: info.citizens });
    return (
      <Fact text={text}>
        <b>{signed(-info.citizens)}</b>
        <Icon name="figures" />
      </Fact>
    );
  }
  const { unit } = info;
  if (unit) {
    return CARD.map(({ key, label }) => (
      <Fact key={key} text={english.t("ui/numbers/chip", { label: english.t(label), value: String(unit[key]) })}>
        <b>{unit[key]}</b>
        <Icon name={iconNamed(data.card[key])} />
      </Fact>
    ));
  }
  const effects = shown(info);
  if (effects.length > 0) return effects.slice(0, ROW_EFFECTS).map((e) => <Effect key={e.kind} effect={e} />);
  return [...info.unlocks, ...info.leads_to].filter(isUnitBuild).slice(0, ROW_EFFECTS).map((id) => (
    <Fact key={id} text={english.t("ui/town/trains", { names: nameOf(id) })}>
      <UnitPicture record={id} size={34} />
    </Fact>
  ));
}
const ROW_EFFECTS = 2;

/** What an item costs each turn once it stands. */
export function BuildUpkeep({ info }: { info: CityBuildInfo }) {
  const upkeep = info.unit ? (info.unit.upkeep ?? { gold: 0, food: 0, mana: 0 }) : { gold: info.upkeep, food: 0, mana: 0 };
  if (upkeep.gold + upkeep.food + upkeep.mana === 0) return null;
  return (
    <Fact text={english.t("ui/numbers/upkeep-line", { costs: upkeepText(upkeep) })}>
      {upkeep.gold > 0 ? (
        <>
          <b>{signed(-upkeep.gold)}</b>
          <SkinImage size={PICTURE} keys={resourceIconKeys(RESOURCE_TOKENS.upkeep)} />
        </>
      ) : null}
      {UPKEEPS.filter((kind) => upkeep[kind] > 0).map((kind) => (
        <span key={kind} className="town-fact">
          <b>{signed(-upkeep[kind])}</b>
          <SkinImage size={PICTURE} keys={resourceIconKeys(kind)} />
        </span>
      ))}
    </Fact>
  );
}
