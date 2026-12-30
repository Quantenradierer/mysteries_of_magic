// The Heroes & items tab of Armies (UX-19): the heroes with their slots, the vault, the Anvil and the
// way to the item designer, together, so an item is given where it is seen. Three ways to equip: press
// a slot and choose, press an item and choose the hero, or drag an item onto a hero.
import { useState } from "react";
import { builders, type ArmiesView, type ArmyUnit, type Command, type DesignerView, type HeroRow, type ItemRow } from "client-sdk";
import { english } from "i18n";
import { ConfirmDialog } from "./confirm-dialog";
import { nameOf } from "./content-names";
import { ItemFacts, ItemPicture } from "./item-view";
import type { PanelContext } from "./panel";
import screenKeys from "./screen-hotkeys.json";
import { SubDialog, SubLayer } from "./sub-dialog";
import { HealthBar, UnitAbilities, UnitChips, rankLine, UnitPicture } from "./unit-numbers";

const GEAR_TOKENS = ["anvil", "slot", "item", "danger", "primary"] as const;
const DRAG_TYPE_TOKENS = ["text", "move"] as const;
const DROP_TOKENS = { over: "over", ready: "ready" } as const;

/** An item's own name, else its type's; what it does stands beside it. */
export const itemName = (item: Pick<ItemRow, "record" | "name">): string => item.name ?? nameOf(item.record);
const heroName = (hero: HeroRow): string => (hero.record ? nameOf(hero.record) : english.t("ui/unit/unknown-hero"));

/** The slot of a hero an item goes to: a free one of its kind, else the first of its kind (the items swap). */
export function slotFor(hero: HeroRow, item: Pick<ItemRow, "kind">): HeroRow["slots"][number] | undefined {
  const fits = hero.slots.filter((s) => s.kind === item.kind);
  return fits.find((s) => s.item === null) ?? fits[0];
}

/** The order that puts a vault item in a slot: equip into a free one, swap with what is there. */
export function giveOrder(item: Pick<ItemRow, "id">, hero: Pick<HeroRow, "id">, held: number | null): Command {
  return held === null ? builders.ItemEquip({ item: item.id, hero: hero.id }) : builders.ItemSwap({ item: item.id, other: held });
}

type Open = { kind: "slot"; hero: number; slot: number } | { kind: "item"; item: number };

export interface HeroesItemsProps {
  view: ArmiesView;
  designer: DesignerView | null;
  ctx: PanelContext;
  onDesign(): void;
  onOpenUnit?(unit: number): void;
  /** Tells the window that a small window is open, so it gives up its own Escape. */
  onBusy(busy: boolean): void;
  /** The window's letter keys are free. */
  keysActive: boolean;
}

export function HeroesItems({ view, designer, ctx, onDesign, onOpenUnit, onBusy, keysActive }: HeroesItemsProps) {
  const [open, setOpenState] = useState<Open | undefined>(undefined);
  const [breaking, setBreaking] = useState<ItemRow | undefined>(undefined);
  const [dragged, setDragged] = useState<number | undefined>(undefined);
  const [over, setOver] = useState<number | undefined>(undefined);
  const setOpen = (next: Open | undefined): void => {
    setOpenState(next);
    onBusy(next !== undefined);
  };
  const vault = view.items.filter((i) => i.holder === null);
  const cards = new Map<number, ArmyUnit>(view.units.map((u) => [u.id, u]));
  const run = (cmd: Command): void => {
    setOpen(undefined);
    void ctx.run(cmd);
  };
  const dragItem = vault.find((i) => i.id === dragged);
  const drop = (hero: HeroRow): void => {
    const slot = dragItem && slotFor(hero, dragItem);
    setDragged(undefined);
    setOver(undefined);
    if (dragItem && slot) run(giveOrder(dragItem, hero, slot.item));
  };

  const slotDialog = (): React.ReactNode => {
    if (open?.kind !== "slot") return null;
    const hero = view.heroes.find((h) => h.id === open.hero);
    const slot = hero?.slots[open.slot];
    if (!hero || !slot) return null;
    const held = view.items.find((i) => i.id === slot.item);
    const fitting = vault.filter((i) => i.kind === slot.kind);
    return (
      <SubDialog kind={GEAR_TOKENS[1]} title={english.t("ui/armies/slot-title", { kind: nameOf(slot.kind), hero: heroName(hero) })} onClose={() => setOpen(undefined)}>
        {held ? (
          <>
            <ItemLine item={held} />
            <button type="button" data-take-off={held.id} onClick={() => run(builders.ItemUnequip({ item: held.id }))}>
              {english.t("ui/armies/slot-take-off", { item: itemName(held) })}
            </button>
          </>
        ) : null}
        {fitting.length === 0 ? <p className="empty-state">{english.t("ui/armies/slot-nothing")}</p> : null}
        {fitting.length > 0 ? (
          <ul className="item-choices">
            {fitting.map((item) => (
              <li key={item.id}>
                <button type="button" className="item-choice" data-give={item.id} onClick={() => run(giveOrder(item, hero, slot.item))}>
                  <ItemPicture item={item} size={40} />
                  <span className="item-line-text">
                    <strong>{english.t(held ? "ui/armies/slot-swap" : "ui/armies/slot-give", { item: itemName(item) })}</strong>
                    <ItemFacts item={item} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </SubDialog>
    );
  };

  const itemDialog = (): React.ReactNode => {
    if (open?.kind !== "item") return null;
    const item = vault.find((i) => i.id === open.item);
    if (!item) return null;
    const takers = view.heroes.map((hero) => ({ hero, slot: slotFor(hero, item) })).filter((t) => t.slot !== undefined);
    return (
      <SubDialog
        kind={GEAR_TOKENS[2]}
        title={itemName(item)}
        picture={<ItemPicture item={item} size={56} />}
        onClose={() => setOpen(undefined)}
        actions={
          <button
            type="button"
            className={GEAR_TOKENS[3]}
            data-break={item.id}
            onClick={() => {
              setBreaking(item);
              setOpenState(undefined);
              onBusy(true);
            }}
          >
            {english.t("ui/armies/item-break", { mana: item.anvil })}
          </button>
        }
      >
        <ItemFacts item={item} />
        <p className="sub-dialog-note">{english.t("ui/armies/item-value-line", { value: item.value })}</p>
        {takers.length === 0 ? (
          <p className="empty-state">{english.t("ui/armies/item-no-hero")}</p>
        ) : (
          <ul className="item-choices">
            {takers.map(({ hero, slot }) => {
              const held = view.items.find((i) => i.id === slot!.item);
              return (
                <li key={hero.id}>
                  <button type="button" className="item-choice" data-give-to={hero.id} onClick={() => run(giveOrder(item, hero, slot!.item))}>
                    <UnitPicture size={40} record={hero.record} />
                    <span className="item-line-text">
                      <strong>{english.t("ui/armies/item-give-to", { hero: heroName(hero) })}</strong>
                      {held ? <small>{english.t("ui/armies/slot-swap", { item: itemName(held) })}</small> : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </SubDialog>
    );
  };

  return (
    <section id="armies-gear" className="armies-gear">
      {view.heroes.length > 0 ? <p className="armies-tab-hint">{english.t("ui/armies/gear-hint")}</p> : null}
      <div className="gear-columns">
        <section className="gear-heroes">
          <h3>
            {english.t("ui/armies/gear-heroes")} <small>{english.t("ui/armies/gear-count", { count: view.heroes.length, max: view.hero_limit })}</small>
          </h3>
          {view.heroes.length === 0 ? <p id="armies-heroes-empty" className="empty-state">{english.t("ui/armies/heroes-empty")}</p> : null}
          <ul id="armies-heroes" className="hero-cards">
            {view.heroes.map((hero) => {
              const card = cards.get(hero.id)?.card;
              const name = heroName(hero);
              const fits = dragItem ? slotFor(hero, dragItem) !== undefined : false;
              return (
                <li
                  key={hero.id}
                  className="hero-card"
                  data-hero={hero.id}
                  data-drop={fits ? (over === hero.id ? DROP_TOKENS.over : DROP_TOKENS.ready) : undefined}
                  onDragOver={(e) => {
                    if (!fits) return;
                    e.preventDefault();
                    setOver(hero.id);
                  }}
                  onDragLeave={() => setOver(undefined)}
                  onDrop={(e) => {
                    e.preventDefault();
                    drop(hero);
                  }}
                >
                  <button type="button" className="hero-card-head" disabled={!onOpenUnit} onClick={() => onOpenUnit?.(hero.id)}>
                    <UnitPicture className="hero-card-portrait" size={64} record={hero.record} />
                    <span className="hero-card-title">
                      <strong>{name}</strong>
                      {card ? <small className="unit-rank">{rankLine(card)}</small> : null}
                      {card ? <HealthBar hp={card.hp} max={card.max_hp} /> : null}
                    </span>
                  </button>
                  {card ? <UnitChips card={card} /> : null}
                  {card ? <UnitAbilities card={card} /> : null}
                  <ul className="hero-slots">
                    {hero.slots.map((slot, i) => {
                      const item = view.items.find((it) => it.id === slot.item);
                      const kind = nameOf(slot.kind);
                      const text = item ? itemName(item) : english.t("ui/armies/slot-empty");
                      return (
                        <li key={i} data-slot={i}>
                          <button
                            type="button"
                            className="item-slot"
                            data-slot-kind={slot.kind}
                            data-card-slot={i}
                            data-filled={item ? "" : undefined}
                            aria-label={english.t("ui/armies/slot-label", { hero: name, kind, item: text })}
                            onClick={() => setOpen({ kind: "slot", hero: hero.id, slot: i })}
                          >
                            {item ? <ItemPicture item={item} size={36} /> : null}
                            <span>{item ? text : english.t("ui/armies/slot-kind-empty", { kind })}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="gear-vault">
          <div className="vault-section-head">
            <h3>
              {english.t("ui/armies/gear-vault")} <small>{english.t("ui/armies/gear-count", { count: vault.length, max: view.vault_cap })}</small>
            </h3>
          </div>
          <ul id="armies-vault" className="vault-tray">
            {Array.from({ length: Math.max(view.vault_cap, vault.length) }, (_, i) => {
              const item = vault[i];
              if (!item) {
                return (
                  <li key={i} className="vault-empty" data-vault-slot={i}>
                    {english.t("ui/armies/slot-empty")}
                  </li>
                );
              }
              return (
                <li key={i} data-vault-slot={i}>
                  <button
                    type="button"
                    className="vault-item"
                    data-item={item.id}
                    draggable={true}
                    title={english.t("ui/armies/item-open", { item: itemName(item) })}
                    onDragStart={(e) => {
                      e.dataTransfer?.setData(DRAG_TYPE_TOKENS[0], itemName(item));
                      if (e.dataTransfer) e.dataTransfer.effectAllowed = DRAG_TYPE_TOKENS[1];
                      setDragged(item.id);
                    }}
                    onDragEnd={() => {
                      setDragged(undefined);
                      setOver(undefined);
                    }}
                    onClick={() => setOpen({ kind: "item", item: item.id })}
                  >
                    <ItemPicture item={item} size={48} />
                    <span className="item-line-text">
                      <strong>{itemName(item)}</strong>
                      <ItemFacts item={item} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {view.items.length === 0 ? <p className="armies-tab-hint">{english.t("ui/armies/gear-none")}</p> : null}
          <div className="gear-forge">
            {designer?.open ? (
              <button type="button" id="armies-design" className={GEAR_TOKENS[4]} onClick={onDesign}>
                {english.t("ui/armies/designer-open")}
              </button>
            ) : (
              <p className="armies-tab-hint">{english.t("ui/armies/designer-learn")}</p>
            )}
          </div>
        </section>
      </div>
      {slotDialog()}
      {itemDialog()}
      {breaking ? (
        <SubLayer>
          <ConfirmDialog
            kind={GEAR_TOKENS[0]}
            prompt={english.t("ui/armies/anvil-confirm", { item: itemName(breaking), mana: breaking.anvil })}
            onConfirm={() => {
              const item = breaking.id;
              setBreaking(undefined);
              run(builders.ItemBreak({ item }));
            }}
            onCancel={() => {
              setBreaking(undefined);
              onBusy(false);
            }}
          />
        </SubLayer>
      ) : null}
    </section>
  );
}

/** An item with its picture and what it does. */
export function ItemLine({ item }: { item: Pick<ItemRow, "record" | "name" | "icon" | "powers"> & Partial<Pick<ItemRow, "bonuses" | "spell" | "charges">> }) {
  return (
    <div className="item-line">
      <ItemPicture item={item} size={48} />
      <span className="item-line-text">
        <strong>{itemName(item)}</strong>
        <ItemFacts item={item} />
      </span>
    </div>
  );
}
