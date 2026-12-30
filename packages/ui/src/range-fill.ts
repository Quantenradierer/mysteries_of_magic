// The gold part of a slider up to its thumb. Chromium and Safari have no pseudo-element for it, so the
// track draws it from `--fill` (0 to 1), which every range input carries (ui.css, "range").
import type { CSSProperties } from "react";

export function rangeFill(value: number, min: number, max: number): CSSProperties {
  const share = max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0;
  return { "--fill": share } as CSSProperties;
}
