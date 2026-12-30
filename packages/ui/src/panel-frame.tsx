// The shared panel frame (T-873): a header with the title and close, a scrolling body and a sticky
// footer for the primary actions. On desktop the panel is a centred card whose width follows its
// size (s 480 px, m 720 px, l 1040 px); below 600 px it is a full-screen sheet. Only the body
// scrolls, so the header and the footer stay on screen however long the content is.
import type { ReactNode } from "react";
import { english } from "i18n";
import { Icon, PANEL_ICONS } from "./icon";
import keys from "./screen-hotkeys.json";

/** The card's maximum width: s 480 px, m 720 px, l 1040 px (see `packages/client-web/src/ui.css`). */
export type PanelSize = "s" | "m" | "l";

/** The frame's layout tokens: the class list, the default card size and the default ARIA role. */
const PANEL_LAYOUT_TOKENS = ["panel", "m", "dialog"] as const;
const [PANEL_CLASS, DEFAULT_SIZE, DEFAULT_ROLE] = PANEL_LAYOUT_TOKENS;
const PANEL_SKIN_PREFIX = "panel-skin-";

export interface PanelProps {
  /** The id of the panel's section (keeps the screens' existing hooks, e.g. `#spells-screen`). */
  id?: string;
  /** Extra classes for the section (keeps the screens' skin hooks, e.g. `tome`, `magic-room`). */
  className?: string;
  /** The heading: the object's name where there is one ("Yellowby", not "Selected city"). */
  title: string;
  /** Optional custom JSX rendered in place of the default `<h2>{title}</h2>` heading. */
  titleContent?: ReactNode;
  /** Optional accessible name override when the region/dialog name differs from `title`. */
  ariaLabel?: string;
  /** Sets `aria-modal` when rendering a modal dialog panel. */
  ariaModal?: boolean;
  /** Optional `data-notice` attribute for announcement/decision panels. */
  dataNotice?: string;
  /** Optional `data-decision` attribute for decision panels. */
  dataDecision?: number;
  /** Optional `data-kind` attribute for decision panels. */
  dataKind?: string;
  /** Optional `data-event` attribute for event notice panels. */
  dataEvent?: string;
  /** Optional `data-battle` attribute for online defender dialogs. */
  dataBattle?: number;
  /** Optional `aria-live` setting for live status panels. */
  ariaLive?: "off" | "polite" | "assertive";
  /** An optional second header line. */
  subtitle?: string;
  /** Optional custom JSX rendered in place of the default `<p>{subtitle}</p>` subline. */
  subtitleContent?: ReactNode;
  /** The card's maximum width; default m. */
  size?: PanelSize;
  /** The section's ARIA role; the top-bar panels keep their current `region` role. */
  role?: string;
  /** Renders the header close X when given. */
  onClose?(): void;
  /** Whether the header close X binds Escape (false while an inner sub-modal owns Escape). */
  closeKey?: boolean;
  /** Optional header prev/next; the pager renders only when both are given. */
  onPrev?(): void;
  onNext?(): void;
  prevLabel?: string;
  nextLabel?: string;
  prevKey?: string;
  nextKey?: string;
  /** The sticky footer: the primary actions (OK, Close) and the reply message. */
  footer?: ReactNode;
  /** The scrolling body. */
  children: ReactNode;
}

/** The shared panel: header (title, subtitle, close X, optional prev/next), scrolling body, sticky footer. */
export function Panel({
  id,
  className,
  title,
  titleContent,
  ariaLabel,
  ariaModal,
  dataNotice,
  dataDecision,
  dataKind,
  dataEvent,
  dataBattle,
  ariaLive,
  subtitle,
  subtitleContent,
  size = DEFAULT_SIZE,
  role = DEFAULT_ROLE,
  onClose,
  closeKey = true,
  onPrev,
  onNext,
  prevLabel,
  nextLabel,
  prevKey,
  nextKey,
  footer,
  children,
}: PanelProps) {
  const sizeClass = `${PANEL_CLASS}-${size}`;
  const skinClass = className ? [`${PANEL_SKIN_PREFIX}${className.split(/\s+/)[0]}`, className].join(" ") : "";
  const emblem = className ? PANEL_ICONS[className.split(/\s+/)[0]!] : undefined;
  return (
    <section
      role={role}
      aria-modal={ariaModal}
      aria-live={ariaLive}
      aria-label={ariaLabel ?? title}
      id={id}
      className={skinClass ? `${PANEL_CLASS} ${sizeClass} ${skinClass}` : `${PANEL_CLASS} ${sizeClass}`}
      data-panel=""
      data-panel-size={size}
      data-panel-skin={className}
      data-modal={ariaModal ? "" : undefined}
      data-notice={dataNotice}
      data-decision={dataDecision}
      data-kind={dataKind}
      data-event={dataEvent}
      data-battle={dataBattle}
    >
      <header className="panel-header">
        {emblem ? (
          <span className="panel-emblem" aria-hidden="true">
            <Icon name={emblem} />
          </span>
        ) : null}
        <div className="panel-heading">
          {titleContent ?? <h2 className="panel-title">{title}</h2>}
          {subtitleContent ?? (subtitle ? <p className="panel-subtitle">{subtitle}</p> : null)}
        </div>
        {onPrev && onNext ? (
          <nav className="panel-pager">
            <button type="button" className="panel-prev" aria-label={prevLabel} title={prevLabel} aria-keyshortcuts={prevKey} onClick={onPrev}>
              {"\u2039"}
            </button>
            <button type="button" className="panel-next" aria-label={nextLabel} title={nextLabel} aria-keyshortcuts={nextKey} onClick={onNext}>
              {"\u203a"}
            </button>
          </nav>
        ) : null}
        {onClose ? (
          <button
            type="button"
            className="panel-close"
            aria-label={english.t("ui/button/close")}
            title={closeKey ? `${english.t("ui/button/close")} (${keys.esc})` : english.t("ui/button/close")}
            aria-keyshortcuts={closeKey ? keys.esc : undefined}
            onClick={onClose}
          >
            {"\u00d7"}
          </button>
        ) : null}
      </header>
      <div className="panel-body">{children}</div>
      {footer ? <footer className="panel-footer">{footer}</footer> : null}
    </section>
  );
}