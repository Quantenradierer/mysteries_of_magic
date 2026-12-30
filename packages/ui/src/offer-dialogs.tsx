// The offers of heroes, mercenaries and merchants (UI-12, UX-13): who or what is on offer with its
// picture, all its numbers and abilities, what it costs now and every turn, and what is left after
// paying. The core sends all of it (`DecisionRow.offer`). One main button; the other turns it down.
import type { ReactNode } from "react";
import { builders, type DecisionRow, type OfferView } from "client-sdk";
import { english } from "i18n";
import { nameOf } from "./content-names";
import { numberOf, partOf, turnsLeft } from "./decision-rows";
import data from "./decisions-data.json";
import { ItemFacts, ItemPicture } from "./item-view";
import type { PanelContext } from "./panel";
import { Panel } from "./panel-frame";
import screenKeys from "./screen-hotkeys.json";
import { UnitAbilities, UnitNumbers, rankLine, upkeepText, UnitPicture } from "./unit-numbers";

const OFFER_TOKENS = ["dialog", "decision offer-dialog", "primary", "short"] as const;

export interface OfferProps {
  row: DecisionRow;
  ctx: PanelContext;
  /** The treasury, when the page knows it better than the row. */
  gold?: number;
  /** The seat's gold income each turn, to warn before it turns negative. */
  goldPerTurn?: number;
}

/** What is on offer and what it costs; a row without the core's `offer` still has its price. */
function termsOf({ row, gold }: OfferProps): { offer?: OfferView; price: number; upkeep: number; gold?: number } {
  const offer = row.offer;
  return {
    offer,
    price: offer?.price ?? numberOf(row, data.offer.price),
    upkeep: offer?.upkeep?.gold ?? numberOf(row, data.offer.upkeep),
    // The offer carries the gold of this moment; the page's number may be a turn old.
    gold: offer?.treasury ?? gold,
  };
}

/** The price, the upkeep and what is left, as one block of facts. */
function Costs({ offer, price, upkeep, gold, goldPerTurn }: ReturnType<typeof termsOf> & { goldPerTurn?: number }) {
  const short = gold !== undefined && price > gold;
  const net = goldPerTurn === undefined ? undefined : goldPerTurn - upkeep;
  const hired = offer ? offer.item === null : upkeep > 0;
  return (
    <>
      <dl className="offer-costs">
        <div data-cost="price" data-tone={short ? OFFER_TOKENS[3] : undefined}>
          <dt>{english.t("ui/offer/cost")}</dt>
          <dd>{english.t("ui/offer/gold-amount", { amount: price })}</dd>
        </div>
        {hired ? (
          <div data-cost="upkeep">
            <dt>{english.t("ui/offer/upkeep-each")}</dt>
            <dd>
              {offer?.upkeep ? upkeepText(offer.upkeep) : english.t("ui/offer/gold-amount", { amount: upkeep })} <small>{english.t("ui/numbers/each-turn")}</small>
            </dd>
          </div>
        ) : null}
        {gold !== undefined ? (
          <div data-cost="treasury">
            <dt>{english.t("ui/offer/your-gold")}</dt>
            <dd>
              {english.t("ui/offer/gold-amount", { amount: gold })} {short ? null : <small>{english.t("ui/offer/left", { gold: gold - price })}</small>}
            </dd>
          </div>
        ) : null}
      </dl>
      {short ? <p className="offer-shortage option-effect">{english.t("ui/offer/not-enough-gold", { gold: gold ?? 0, price })}</p> : null}
      {upkeep > 0 && net !== undefined && net < 0 ? <p className="offer-upkeep-warning option-effect">{english.t("ui/offer/upkeep-warning", { net })}</p> : null}
    </>
  );
}

function OfferShell({ title, accept, acceptKey, children, ...props }: OfferProps & { title: string; accept: string; acceptKey?: string; children: ReactNode }) {
  const { row, ctx, goldPerTurn } = props;
  const terms = termsOf(props);
  const short = terms.gold !== undefined && terms.price > terms.gold;
  const left = turnsLeft(row);
  const answer = (option: string): void => void ctx.run(builders.Decide({ decision: row.id, option }));
  return (
    <Panel
      role={OFFER_TOKENS[0]}
      ariaModal={true}
      ariaLabel={title}
      title={title}
      className={OFFER_TOKENS[1]}
      size="m"
      dataDecision={row.id}
      dataKind={row.kind}
      footer={
        <>
          <p className="answers">
            <button type="button" data-answer={data.answers.decline} onClick={() => answer(data.answers.decline)}>
              {english.t("ui/offer/reject")}
            </button>
            <button
              type="button"
              className={OFFER_TOKENS[2]}
              data-answer={data.answers.accept}
              disabled={short}
              aria-keyshortcuts={acceptKey}
              onClick={() => answer(data.answers.accept)}
            >
              {accept}
            </button>
          </p>
          {ctx.message ? <p className="decision-message">{ctx.message}</p> : null}
        </>
      }
    >
      {children}
      <Costs {...terms} goldPerTurn={goldPerTurn} />
      {left === undefined ? null : <p className="offer-lapse">{left <= 1 ? english.t("ui/offer/lapses") : english.t("ui/offer/lapses-in", { left })}</p>}
    </Panel>
  );
}

/** A unit or hero on offer: picture, name, rank, numbers and abilities. */
function OfferedUnit({ row }: { row: DecisionRow }) {
  const card = row.offer?.unit;
  const record = card?.record ?? partOf(row, data.offer.record)[0] ?? "";
  const count = row.offer?.count ?? Math.max(1, numberOf(row, data.offer.count));
  const random = row.offer?.random_abilities ?? 0;
  return (
    <>
      <div className="offer-head">
        <UnitPicture className="offer-picture" size={112} record={record} />
        <div className="offer-title">
          <strong className="offer-card">{count > 1 ? english.t("ui/offer/group", { count, unit: nameOf(record) }) : nameOf(record)}</strong>
          {card ? <p className="unit-rank">{rankLine(card)}</p> : null}
          {card ? <UnitAbilities card={card} /> : null}
          {random > 0 ? <p className="offer-random">{random === 1 ? english.t("ui/offer/random-one") : english.t("ui/offer/random", { count: random })}</p> : null}
        </div>
      </div>
      {card ? <UnitNumbers card={card} /> : null}
    </>
  );
}

/** HER-01: a hero for hire: Hire [H] or Reject. */
export function HeroDecision(props: OfferProps) {
  return (
    <OfferShell {...props} title={english.t("ui/offer/hero")} accept={english.t("ui/offer/hire")} acceptKey={screenKeys.decision.hire}>
      <OfferedUnit row={props.row} />
    </OfferShell>
  );
}

/** UNT-12: mercenaries offered at a price: Hire [H] or Reject. */
export function MercenaryDecision(props: OfferProps) {
  return (
    <OfferShell {...props} title={english.t("ui/offer/mercenary")} accept={english.t("ui/offer/hire")} acceptKey={screenKeys.decision.hire}>
      <OfferedUnit row={props.row} />
    </OfferShell>
  );
}

/** ITM-07: a merchant offers an item at a price: Accept [A] or Reject. */
export function MerchantDecision(props: OfferProps) {
  const { row } = props;
  const item = row.offer?.item ?? {
    record: partOf(row, data.offer.record)[0] ?? "",
    name: null,
    kind: null,
    powers: partOf(row, data.offer.powers),
    bonuses: {},
    spell: null,
    charges: 0,
  };
  return (
    <OfferShell {...props} title={english.t("ui/offer/merchant")} accept={english.t("ui/offer/accept")} acceptKey={screenKeys.decision.accept}>
      <div className="offer-head">
        <span className="offer-picture">
          <ItemPicture item={item} size={96} />
        </span>
        <div className="offer-title">
          <strong className="offer-card">{item.name ?? nameOf(item.record)}</strong>
          {item.kind ? <p className="unit-rank">{english.t("ui/offer/slot", { kind: nameOf(item.kind) })}</p> : null}
          <ItemFacts item={item} />
        </div>
      </div>
    </OfferShell>
  );
}
