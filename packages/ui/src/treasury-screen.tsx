// The Treasury (UX-20, UI-08, ECO-02, CTY-14): what stands behind the gold and mana totals. A click
// on a total opens it: where gold and mana come from and go, the tax rate, what each city makes, and
// alchemy. Every number is the core's (`TaxView`, `MagicView`); the only commands are the tax rate
// and the conversion.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { builders, type Command, type Explanation, type MagicView, type SessionReply, type TaxView } from "client-sdk";
import { useLocale } from "./use-locale";
import { english, formatNumber, getLocale } from "i18n";
import advisors from "./advisors-data.json";
import { cityLabel, rememberCityName } from "./city-names";
import { ExplainTable } from "./explain-table";
import magicData from "./magic-data.json";
import { mountPanel, type MountedPanel, type PanelContext } from "./panel";
import { Panel } from "./panel-frame";
import { rangeFill } from "./range-fill";
import screenKeys from "./screen-hotkeys.json";
import { SkinImage, resourceIconKeys } from "./skin-image";
import { StatText } from "./icon";

export interface TreasuryView {
  tax: TaxView;
  magic: MagicView;
  /** Opened for alchemy: its amount has the focus. */
  alchemy?: boolean;
}

export interface TreasuryHooks {
  onClose?(): void;
  /** The sources of a city's gold or food. */
  explain?(city: number, stat: number): Promise<Explanation>;
}

const TYPING_TOKENS: readonly string[] = ["INPUT", "SELECT", "TEXTAREA"];
const AMOUNT_SELECTOR = "#alchemy-amount";

/** Half gold as the rates show it: 0, 0.5, 1 ... */
export const halfGold = (half: number): string => formatNumber(half / 2, getLocale().id);

const sign = (n: number): string => `${n < 0 ? "" : "+"}${formatNumber(n, getLocale().id)}`;

/** The gold the seat gains per turn: cities' gold plus Noble heroes' gold, less upkeep. */
export function goldNet(tax: TaxView): number {
  return tax.gold + (tax.noble_gold ?? 0) - tax.upkeep;
}

/** The mana the seat gains per turn: the power put into mana, less what spells and creatures cost. */
export function manaNet(magic: MagicView): number {
  return (magic.shares[0] ?? 0) - (magic.upkeep_breakdown?.total ?? magic.mana_upkeep ?? 0);
}

/** The tax rate as cards, each with the gold and the rebels it would bring (the core's own preview). */
export function TaxRates({ tax, ctx }: { tax: TaxView; ctx: Pick<PanelContext, "run"> }) {
  return (
    <div id="tax-steps" className="tax-steps-grid" role="radiogroup" aria-label={english.t("ui/tax/rate", { gold: halfGold(tax.rate) })}>
      {tax.previews.map((p) => (
        <button
          key={p.rate}
          type="button"
          role="radio"
          className="tax-step-card"
          aria-checked={p.rate === tax.rate}
          data-step={p.rate}
          onClick={() => void ctx.run(builders.WizardSetTax({ wizard: tax.wizard, half_gold: BigInt(p.rate) }))}
        >
          <strong className="tax-step-rate">{english.t("ui/tax/step", { gold: halfGold(p.rate) })}</strong>
          <span className="tax-step-meta">{english.t("ui/tax/step-gold", { gold: sign(p.gold + (tax.noble_gold ?? 0) - tax.upkeep) })}</span>
          <span className="tax-step-meta">{p.rebels === 0 ? english.t("ui/tax/step-calm") : p.rebels === 1 ? english.t("ui/tax/step-rebel") : english.t("ui/tax/step-rebels", { rebels: p.rebels })}</span>
        </button>
      ))}
    </div>
  );
}

const ALCHEMY_DIR_TOKENS = ["gold", "mana"] as const;
/** The shares of the stock offered as one press. */
const PRESET_PCTS = [25, 50, 100] as const;
type AlchemyDir = (typeof ALCHEMY_DIR_TOKENS)[number];
const [DIR_GOLD, DIR_MANA] = ALCHEMY_DIR_TOKENS;

/** Turning gold into mana and back (ECO-12), with what the conversion brings before it is made. */
export function Alchemy({ view, ctx, focus }: { view: MagicView; ctx: Pick<PanelContext, "run">; focus?: boolean }) {
  const [direction, setDirection] = useState<AlchemyDir>(DIR_GOLD);
  const [amount, setAmount] = useState(10);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (focus) input.current?.focus();
  }, [focus]);
  if (view.alchemy === null) return null;
  const ratio = Math.max(1, view.alchemy);
  const fromGold = direction === DIR_GOLD;
  const available = fromGold ? view.gold : view.mana;
  const least = ratio;
  const wanted = Math.max(0, Math.min(available, Number.isFinite(amount) ? Math.floor(amount) : 0));
  // Both directions divide by the ratio; what makes no whole unit is not charged (`alchemy_plan` in the core).
  const made = Math.floor(wanted / ratio);
  const spent = made * ratio;
  const can = available >= least && made > 0 && spent > 0;
  const from = english.t(fromGold ? "ui/magic/alchemy-unit-gold" : "ui/magic/alchemy-unit-mana");
  const to = english.t(fromGold ? "ui/magic/alchemy-unit-mana" : "ui/magic/alchemy-unit-gold");
  return (
    <section id="alchemy" className="alchemy-strip">
      <div className="alchemy-head">
        <h3 className="alchemy-title">{english.t("ui/magic/alchemy-heading")}</h3>
        <span className="alchemy-ratio">{english.t("ui/magic/alchemy-ratio", { ratio })}</span>
        <div className="alchemy-direction segmented-control" role="group" aria-label={english.t("ui/magic/alchemy-dir-label")}>
          <button type="button" data-alchemy-dir={DIR_GOLD} aria-pressed={fromGold} onClick={() => setDirection(DIR_GOLD)}>
            {english.t("ui/magic/alchemy-dir-gold")}
          </button>
          <button type="button" data-alchemy-dir={DIR_MANA} aria-pressed={!fromGold} onClick={() => setDirection(DIR_MANA)}>
            {english.t("ui/magic/alchemy-dir-mana")}
          </button>
        </div>
      </div>
      <div className="alchemy-controls">
        <div className="alchemy-presets">
          {PRESET_PCTS.map((pct) => {
            const preset = Math.floor((available * pct) / 100 / least) * least;
            return (
              <button key={pct} type="button" className="alchemy-preset-btn" disabled={preset < least} onClick={() => setAmount(preset)}>
                {english.t("ui/magic/alchemy-preset", { pct })}
              </button>
            );
          })}
        </div>
        <input
          type="range"
          className="alchemy-range"
          min={0}
          max={Math.max(least, available)}
          step={least}
          disabled={available < least}
          value={wanted}
          style={rangeFill(wanted, 0, Math.max(least, available))}
          aria-label={english.t("ui/magic/alchemy-amount")}
          onChange={(e) => setAmount(Number(e.target.value))}
        />
        <input
          id="alchemy-amount"
          ref={input}
          type="number"
          className="alchemy-number"
          min={0}
          max={available}
          step={least}
          value={amount}
          aria-label={english.t("ui/magic/alchemy-amount")}
          onChange={(e) => setAmount(Number(e.target.value))}
        />
        <output id="alchemy-preview" className="alchemy-preview" data-valid={can}>
          {can ? english.t("ui/magic/alchemy-preview", { spent, from, made, to }) : english.t(fromGold ? "ui/magic/alchemy-need-gold" : "ui/magic/alchemy-need-mana", { need: least, have: available })}
        </output>
        <button
          type="button"
          id="alchemy-convert"
          className="primary"
          disabled={!can}
          onClick={() => void ctx.run(builders.AlchemyConvert({ wizard: view.wizard, from: fromGold ? magicData.gold : magicData.sliders[0]!.id, amount: BigInt(spent) }))}
        >
          {english.t("ui/magic/alchemy-convert")}
        </button>
      </div>
    </section>
  );
}

function Ledger({ id, icon, title, stock, rows, net, children }: { id: string; icon: string; title: string; stock: number; rows: [label: string, amount: number][]; net: number; children?: ReactNode }) {
  return (
    <section id={id} className="treasury-ledger" aria-label={title}>
      <h3>
        <SkinImage size={24} keys={resourceIconKeys(icon)} />
        <span>{title}</span>
        <strong className="stat-num">{formatNumber(stock, getLocale().id)}</strong>
      </h3>
      <dl>
        {rows.map(([label, amount]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd data-negative={amount < 0}>{sign(amount)}</dd>
          </div>
        ))}
        <div className="treasury-net">
          <dt>{english.t("ui/treasury/net")}</dt>
          <dd data-negative={net < 0}>{sign(net)}</dd>
        </div>
      </dl>
      {children}
    </section>
  );
}

const CITY_SORT_TOKENS = ["name", "gold", "food", "production"] as const;
type CitySort = (typeof CITY_SORT_TOKENS)[number];
const CITY_SORT_LABELS: Record<CitySort, string> = { name: "ui/tax/col-city", gold: "ui/tax/col-gold", food: "ui/tax/col-food", production: "ui/tax/col-production" };
const SORT_TOKENS = { none: "none", asc: "ascending", desc: "descending" } as const;
const SORT_ARROW_TOKENS = { asc: " \u25b2", desc: " \u25bc" } as const;

/** What each city makes, with the sources behind its gold and food. */
function CityIncome({ tax, explain }: { tax: TaxView; explain?: TreasuryHooks["explain"] }) {
  const [open, setOpen] = useState<{ city: number; stat: number }>();
  const [sources, setSources] = useState<Explanation>();
  const [sort, setSort] = useState<{ col: CitySort; desc: boolean }>();
  for (const c of tax.cities) rememberCityName(c.id, c.name);
  const cities = sort
    ? [...tax.cities].sort((a, b) => {
        const by = sort.col === CITY_SORT_TOKENS[0] ? cityLabel(a.id).localeCompare(cityLabel(b.id)) : a[sort.col] - b[sort.col];
        return (sort.desc ? -by : by) || a.id - b.id;
      })
    : tax.cities;
  useEffect(() => {
    let live = true;
    setSources(undefined);
    if (open && explain)
      explain(open.city, open.stat).then(
        (next) => {
          if (live) setSources(next);
        },
        () => undefined,
      );
    return () => {
      live = false;
    };
  }, [open?.city, open?.stat, tax]);
  const cell = (city: number, name: string, stat: number, amount: number, label: string): ReactNode =>
    explain ? (
      <button type="button" className="treasury-why" aria-expanded={open?.city === city && open.stat === stat} aria-label={english.t("ui/treasury/why", { what: label, city: name, amount })} onClick={() => setOpen(open?.city === city && open.stat === stat ? undefined : { city, stat })}>
        {sign(amount)}
      </button>
    ) : (
      sign(amount)
    );
  return (
    <details className="treasury-cities">
      <summary>{english.t("ui/treasury/cities")}</summary>
      <table id="tax-cities" className="tax-cities-table">
        <thead>
          <tr>
            {CITY_SORT_TOKENS.map((col) => {
              const active = sort?.col === col;
              return (
                <th key={col} aria-sort={!active ? SORT_TOKENS.none : sort.desc ? SORT_TOKENS.desc : SORT_TOKENS.asc}>
                  {/* Amounts start with the highest, names with A. */}
                  <button type="button" className="tax-sort-btn" data-sort={col} onClick={() => setSort({ col, desc: active ? !sort.desc : col !== CITY_SORT_TOKENS[0] })}>
                    {english.t(CITY_SORT_LABELS[col])}
                    {active ? <span aria-hidden="true">{sort.desc ? SORT_ARROW_TOKENS.desc : SORT_ARROW_TOKENS.asc}</span> : null}
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {cities.map((c) => {
            const name = cityLabel(c.id);
            return (
              <tr key={c.id} data-city={c.id}>
                <td>{name}</td>
                <td className="num">{cell(c.id, name, advisors.stats.gold, c.gold, english.t("ui/tax/col-gold"))}</td>
                <td className="num">{cell(c.id, name, advisors.stats.food, c.food, english.t("ui/tax/col-food"))}</td>
                <td className="num">{c.production}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {open && sources ? (
        <section id="tax-explain" aria-label={english.t("ui/explain/title")}>
          <h4>{cityLabel(open.city)}</h4>
          <ExplainTable explanation={sources} />
        </section>
      ) : null}
    </details>
  );
}

export function TreasuryScreenView({ view, ctx, hooks = {} }: { view: TreasuryView; ctx: PanelContext; hooks?: TreasuryHooks }) {
  useLocale();
  const { tax, magic } = view;
  const upkeep = magic.upkeep_breakdown ?? { unit: 0, city: 0, global: magic.mana_upkeep ?? 0, summons: 0 };
  const spells = upkeep.unit + upkeep.city + upkeep.global;
  return (
    <Panel
      role="region"
      id="treasury-screen"
      className="treasury-panel"
      size="m"
      title={english.t("ui/treasury/title")}
      onClose={hooks.onClose}
      footer={ctx.message ? <p id="treasury-message">{ctx.message}</p> : undefined}
    >
      <div className="treasury-ledgers">
        <Ledger
          id="treasury-gold"
          icon={DIR_GOLD}
          title={english.t("ui/magic/summary-gold")}
          stock={magic.gold}
          net={goldNet(tax)}
          rows={[
            [english.t("ui/treasury/cities-gold"), tax.gold],
            ...(tax.noble_gold > 0 ? [[english.t("ui/treasury/noble"), tax.noble_gold] as [string, number]] : []),
            [english.t("ui/treasury/units"), -tax.unit_upkeep],
            [english.t("ui/treasury/buildings"), -tax.building_upkeep],
          ]}
        />
        <Ledger
          id="treasury-mana"
          icon={DIR_MANA}
          title={english.t("ui/magic/summary-mana")}
          stock={magic.mana}
          net={manaNet(magic)}
          rows={[
            [english.t("ui/treasury/power", { power: magic.power }), magic.shares[0] ?? 0],
            [english.t("ui/treasury/enchantments"), -spells],
            [english.t("ui/treasury/creatures"), -upkeep.summons],
          ]}
        />
      </div>
      <section className="treasury-tax" aria-label={english.t("ui/treasury/tax")}>
        <h3>{english.t("ui/treasury/tax")}</h3>
        <TaxRates tax={tax} ctx={ctx} />
      </section>
      <Alchemy view={magic} ctx={ctx} focus={view.alchemy} />
      <CityIncome tax={tax} explain={hooks.explain} />
      <p id="treasury-food" data-negative={tax.food < 0}>
        <SkinImage size={18} keys={resourceIconKeys(advisors.food)} /> <StatText text={english.t("ui/treasury/food", { change: sign(tax.food) })} />
      </p>
    </Panel>
  );
}

export type MountedTreasury = MountedPanel<TreasuryView>;

export function mountTreasury(host: HTMLElement, send: (cmd: Command) => Promise<SessionReply>, hooks: TreasuryHooks): MountedTreasury {
  const mounted = mountPanel<TreasuryView>(host, send, (view, ctx) => <TreasuryScreenView view={view} ctx={ctx} hooks={hooks} />);
  // [A] goes to the alchemy amount while the Treasury is open (the Magic screen's old key).
  const onKey = (event: KeyboardEvent): void => {
    const tag = (event.target as { tagName?: string } | null)?.tagName ?? "";
    if (!mounted.current() || event.ctrlKey || event.metaKey || event.altKey || TYPING_TOKENS.includes(tag)) return;
    if (event.key.toLowerCase() !== screenKeys.magic.alchemy) return;
    event.preventDefault();
    host.querySelector<HTMLInputElement>(AMOUNT_SELECTOR)?.focus();
  };
  window.addEventListener("keydown", onKey);
  return {
    ...mounted,
    dispose: () => {
      window.removeEventListener("keydown", onKey);
      mounted.dispose();
    },
  };
}
