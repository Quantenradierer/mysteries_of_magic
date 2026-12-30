// A segmented control (T-876): a row of buttons that behaves like a radio group. The options are
// labelled buttons in a `role="radiogroup"`; the selected one has `aria-checked` and roving focus,
// and the arrow keys move the selection left/right (Home/End jump to the ends).
// The selected state is exposed as `aria-checked` (not `aria-pressed`); ui.css styles the selected
// button via `.segmented-control button[aria-checked="true"]` — keep the two in sync.
import { useRef } from "react";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
}

interface Props<T extends string> {
  name: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange(value: T): void;
}

export function Segmented<T extends string>({ name, options, value, onChange }: Props<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  // The focused button is the one that received the key event; fall back to the current
  // selection when it is not in the tab order (e.g. the group was just rendered).
  const baseIndex = (source: EventTarget | null): number => {
    const enabled = options.map((o, i) => ({ o, i })).filter(({ o }) => !o.disabled);
    if (enabled.length === 0) return -1;
    for (let k = 0; k < enabled.length; k++) {
      const el = refs.current[enabled[k].i];
      if (el !== null && source instanceof Node && (el === source || el.contains(source))) return k;
    }
    // Fall back to the current selection when the source is not one of our buttons.
    const selected = enabled.findIndex(({ o }) => o.value === value);
    if (selected >= 0) return selected;
    return 0;
  };
  const move = (delta: number, source: EventTarget | null): void => {
    const enabled = options.map((o, i) => ({ o, i })).filter(({ o }) => !o.disabled);
    if (enabled.length === 0) return;
    const base = baseIndex(source);
    const next = enabled[(base + delta + enabled.length) % enabled.length];
    onChange(next.o.value);
    refs.current[next.i]?.focus();
  };
  const jump = (toEnd: boolean): void => {
    const enabled = options.map((o, i) => ({ o, i })).filter(({ o }) => !o.disabled);
    if (enabled.length === 0) return;
    const target = toEnd ? enabled[enabled.length - 1] : enabled[0];
    onChange(target.o.value);
    refs.current[target.i]?.focus();
  };
  return (
    <div className="segmented-control" role="radiogroup" aria-label={name}>
      {options.map((option, i) => (
        <button
          key={option.value}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          disabled={option.disabled}
          tabIndex={value === option.value ? 0 : -1}
          onClick={() => onChange(option.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight" || e.key === "ArrowDown") {
              e.preventDefault();
              move(1, e.target);
            } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
              e.preventDefault();
              move(-1, e.target);
            } else if (e.key === "Home") {
              e.preventDefault();
              jump(false);
            } else if (e.key === "End") {
              e.preventDefault();
              jump(true);
            }
          }}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
