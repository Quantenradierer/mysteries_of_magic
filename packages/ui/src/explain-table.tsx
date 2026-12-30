// The explain table (T-107, LP-05): one row per step of a stat's explanation with its source, its
// effect and the running value. Every number the screens show can open it. Pure markup; the core
// computes the steps, and nothing here is a rule.
import type { Explanation, ExplainStep } from "client-sdk";
import { english, formatNumber, getLocale, labelText } from "i18n";

/**
 * A value of a stat as a screen shows it: the raw fixed-point value at its scale, without trailing
 * zeros. The core's 64-bit values can reach the page as bigints (a clamp at the largest value), so
 * the arithmetic is exact.
 */
export function formatFixed(raw: number | bigint, scale: number): string {
  const value = BigInt(raw);
  const abs = value < 0n ? -value : value;
  const unit = 10n ** BigInt(scale);
  const whole = abs / unit;
  const fraction = scale > 0 ? (abs % unit).toString().padStart(scale, "0").replace(/0+$/, "") : "";
  // The decimal sign of the language: the middle of "0.5" or "0,5".
  const point = formatNumber(0.5, getLocale().id).charAt(1);
  return `${value < 0n ? "-" : ""}${whole}${fraction ? `${point}${fraction}` : ""}`;
}

/** The name of a step: its label from the catalogue. */
export function stepLabel(step: ExplainStep): string {
  return labelText(step.label, { id: step.args[0] ?? 0 });
}

/** Where a step came from: the stat itself, or a rule with its entity when it has one. */
export function stepSource(step: ExplainStep): string {
  if (step.source === "Stat") return english.t("ui/explain/source/stat");
  const { entity } = step.source.Modifier;
  return entity === null
    ? english.t("ui/explain/source/rule")
    : english.t("ui/explain/source/entity");
}

/** What a step did to the running value, in words. A percentage step shows its percentage. */
export function stepEffect(step: ExplainStep, scale: number): string {
  switch (step.op) {
    case "Add":
      return english.t("ui/explain/op/add", { amount: signedFixed(step.operand, scale) });
    case "Pct":
      return english.t("ui/explain/op/pct", { amount: step.operand });
    case "Mul":
      return english.t("ui/explain/op/mul", { amount: formatFixed(step.operand, scale) });
    case "Cap":
      return english.t("ui/explain/op/cap", { amount: formatFixed(step.operand, scale) });
    case "Floor":
      return english.t("ui/explain/op/floor", { amount: formatFixed(step.operand, scale) });
    case "Set":
      return english.t("ui/explain/op/set", { amount: formatFixed(step.operand, scale) });
  }
}

function signedFixed(raw: number | bigint, scale: number): string {
  const text = formatFixed(raw, scale);
  return raw < 0 ? text : `+${text}`;
}

/** The table of one explanation: step, source, effect and running value, then the total. */
export function ExplainTable({ explanation }: { explanation: Explanation }) {
  const { scale, steps } = explanation;
  return (
    <div className="explain-table">
      <table>
        <thead>
          <tr>
            <th>{english.t("ui/explain/col/step")}</th>
            <th>{english.t("ui/explain/col/source")}</th>
            <th>{english.t("ui/explain/col/effect")}</th>
            <th>{english.t("ui/explain/col/value")}</th>
          </tr>
        </thead>
        <tbody>
          {steps.map((step, i) => (
            <tr key={i}>
              <td>{stepLabel(step)}</td>
              <td>{stepSource(step)}</td>
              <td>{stepEffect(step, scale)}</td>
              <td>{formatFixed(step.result, scale)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>{english.t("ui/explain/total", { value: formatFixed(explanation.value, scale) })}</p>
    </div>
  );
}
