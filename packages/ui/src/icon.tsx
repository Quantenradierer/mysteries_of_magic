// The interface's own line icons (docs/ui-visual-guide.md §1): original 24-unit strokes drawn in the
// text colour, so an icon always follows its button's state. They repeat a visible label and are
// hidden from assistive tech.
import icons from "./icons.json";

export type IconName = keyof typeof icons.paths;

/** The icon of each opener, in `TopScreen` order. */
export const TOP_ICONS = icons.top as readonly IconName[];
/** An icon named in a data file. */
export const iconNamed = (name: string): IconName => name as IconName;
export const TURN_ICON = icons.turn as IconName;
/** The icon of a unit order or context action, by its protocol tag. */
export const ORDER_ICONS = icons.orders as Record<string, IconName | undefined>;
/** The emblem of a window, by its skin class (the first class a screen gives its `Panel`). */
export const PANEL_ICONS = icons.panels as Record<string, IconName | undefined>;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className={icons.class} viewBox={icons.viewBox} aria-hidden="true" focusable="false">
      {icons.paths[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

const TEXT_CLASS_TOKENS = ["stat-num", "stat-note", "key-hint"] as const;
const STAT_PARTS = /(\([^)]*\)|[-+]?\d+(?:\/\d+)?%?)/;
const KEY_PART = /^(.*\S)(\s*\[[^\]]+\])$/;

/** A catalogue sentence with its numbers set strong and its bracketed note set apart; the text itself is unchanged. */
export function StatText({ text }: { text: string }) {
  return (
    <span>
      {text.split(STAT_PARTS).map((part, i) =>
        i % 2 === 0 ? part : (
          <span key={i} className={part.startsWith("(") ? TEXT_CLASS_TOKENS[1] : TEXT_CLASS_TOKENS[0]}>
            {part}
          </span>
        ),
      )}
    </span>
  );
}

/** A button label whose trailing `[K]` key hint is set as a small cap beside it. */
export function KeyedLabel({ text }: { text: string }) {
  const m = KEY_PART.exec(text);
  if (!m) return <span>{text}</span>;
  return (
    <>
      <span>{m[1]}</span>
      <span className={TEXT_CLASS_TOKENS[2]}>{m[2]}</span>
    </>
  );
}
