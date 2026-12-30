import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildForm, type Schema } from "../src/form";
import { recordsOf, replaceRecord, splitPath } from "../src/records";

const unitSchema = JSON.parse(readFileSync(join(import.meta.dirname, "../../../data/schemas/1/unit.json"), "utf8")) as Schema;
const spearman = { kind: "unit", id: "test:unit/spearman", cost: 20, moves: 1, combat: { figures: 1, hits: 1, melee: 1, defence: 0 }, abilities: ["a"] };

function input(root: HTMLElement, path: string): HTMLInputElement {
  return root.querySelector<HTMLInputElement>(`[data-path="${path}"]`)!;
}

describe("forms from a JSON Schema (T-123a)", () => {
  it("shows the record's values, edits a nested number and drops an emptied field", () => {
    const seen: unknown[] = [];
    const form = buildForm(unitSchema, spearman, (v) => seen.push(v));
    document.body.append(form.element);
    expect(input(form.element, "/combat/melee").value).toBe("1");
    expect(input(form.element, "/cost").value).toBe("20");
    expect(input(form.element, "/id").readOnly).toBe(true);
    expect(form.element.querySelector('[data-field="/costsPopulation"] .field-name')?.textContent).toBe("Costs Population");
    expect(form.element.querySelector('[data-field="/combat"] legend')?.textContent).toBe("Combat");

    const melee = input(form.element, "/combat/melee");
    melee.value = "4";
    melee.dispatchEvent(new Event("input"));
    expect((form.value().combat as { melee: number }).melee).toBe(4);
    expect(seen).toHaveLength(1);

    const cost = input(form.element, "/cost");
    cost.value = "";
    cost.dispatchEvent(new Event("input"));
    expect("cost" in form.value()).toBe(false);
  });

  it("edits a string list one per line, and an enum through a select", () => {
    const form = buildForm(unitSchema, spearman, () => undefined);
    const list = form.element.querySelector<HTMLTextAreaElement>('[data-path="/abilities"]')!;
    expect(list.value).toBe("a");
    list.value = "a\nb";
    list.dispatchEvent(new Event("input"));
    expect(form.value().abilities).toEqual(["a", "b"]);
    const klass = form.element.querySelector<HTMLSelectElement>('[data-path="/class"]')!;
    expect([...klass.options].map((o) => o.value)).toEqual(["", "normal", "hero", "summon", "ship"]);
    klass.value = "hero";
    klass.dispatchEvent(new Event("change"));
    expect(form.value().class).toBe("hero");
  });

  it("puts a validator message under the field its path names", () => {
    const form = buildForm(unitSchema, spearman, () => undefined);
    form.showProblems([{ path: "/combat/melee", message: "too big" }]);
    const note = form.element.querySelector('[data-field="/combat/melee"] .field-error');
    expect(note?.textContent).toBe("too big");
    form.showProblems([]);
    expect(form.element.querySelector(".field-error")).toBeNull();
  });
});

describe("records of a mod", () => {
  const files = new Map([["content/units.json", new TextEncoder().encode(JSON.stringify([spearman, { kind: "race", id: "r" }]))]]);
  it("lists, replaces and parses loader paths", () => {
    const refs = recordsOf(files);
    expect(refs.map((r) => r.id)).toEqual(["test:unit/spearman", "r"]);
    const next = replaceRecord(files, refs[0]!, { ...spearman, cost: 5 });
    expect(new TextDecoder().decode(next.get("content/units.json")!)).toContain('"cost": 5');
    expect(files).not.toBe(next);
    expect(splitPath("[0].combat.melee")).toEqual({ index: 0, field: "/combat/melee" });
    expect(splitPath("[3]")).toEqual({ index: 3, field: "" });
  });
});
