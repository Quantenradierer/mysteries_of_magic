// Forms from JSON Schema (T-123a, architecture §6 "Editor"). The schemas are the ones the build
// publishes from the Rust content types (`data/schemas/<version>/<kind>.json`); this file only
// turns a schema into inputs and the inputs into a JSON value. It checks nothing itself: the
// validator (`mysteries-editor`) does, and `showProblems` puts its messages beside the fields.

export interface Schema {
  type?: string | string[];
  properties?: Record<string, Schema>;
  items?: Schema;
  enum?: unknown[];
  oneOf?: Schema[];
  anyOf?: Schema[];
  const?: unknown;
  description?: string;
  $ref?: string;
  $defs?: Record<string, Schema>;
  title?: string;
}

type Json = unknown;
type Dict = Record<string, Json>;

/** The path of a field as a string: `/combat/melee`. */
export function fieldPath(parts: string[]): string {
  return parts.map((p) => `/${p}`).join("");
}

/** A built form: the live value, and a way to show the validator's messages. */
export interface FormHandle {
  readonly element: HTMLElement;
  value(): Dict;
  /** Shows each message under the field its path names (or the nearest field above it). */
  showProblems(problems: { path: string; message: string }[]): void;
}

/** Top-level fields that name the record; the page edits a record, it does not rename it. */
const READONLY: readonly string[] = ["id", "kind"];

function resolve(schema: Schema, root: Schema): Schema {
  let s = schema;
  for (let guard = 0; guard < 16; guard++) {
    if (s.$ref?.startsWith("#/$defs/")) {
      const target = root.$defs?.[s.$ref.slice("#/$defs/".length)];
      if (!target) return s;
      s = { ...target, description: s.description ?? target.description };
      continue;
    }
    const options = s.anyOf ?? (s.oneOf?.every((o) => o.const === undefined) ? s.oneOf : undefined);
    if (options) {
      const real = options.filter((o) => o.type !== "null");
      if (real.length === 1 && real[0]) {
        s = { ...real[0], description: s.description ?? real[0].description };
        continue;
      }
    }
    return s;
  }
  return s;
}

function kindOf(s: Schema): string | undefined {
  const t = Array.isArray(s.type) ? s.type.find((x) => x !== "null") : s.type;
  return t;
}

function choices(s: Schema): string[] | undefined {
  if (s.enum && s.enum.every((v) => typeof v === "string")) return s.enum as string[];
  if (s.oneOf && s.oneOf.length > 0 && s.oneOf.every((o) => typeof o.const === "string")) {
    return s.oneOf.map((o) => o.const as string);
  }
  return undefined;
}

function isDict(v: Json): v is Dict {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

interface Ctx {
  root: Schema;
  /** Called after any change. */
  changed: () => void;
}

/** Builds the form for `value` (a record of the schema's kind). Edits mutate a copy of it. */
export function buildForm(schema: Schema, value: Dict, onChange: (value: Dict) => void): FormHandle {
  const current: Dict = structuredClone(value);
  const ctx: Ctx = { root: schema, changed: () => onChange(structuredClone(current)) };
  const form = document.createElement("div");
  form.className = "editor-form";
  form.append(...objectFields(resolve(schema, schema), current, [], ctx));
  return {
    element: form,
    value: () => structuredClone(current),
    showProblems(problems) {
      Array.from(form.querySelectorAll(".field-error")).forEach((old) => old.remove());
      const fields = Array.from(form.querySelectorAll<HTMLElement>("[data-field]"));
      for (const problem of problems) {
        const want = problem.path;
        let best: HTMLElement | undefined;
        for (const f of fields) {
          const p = f.dataset.field ?? "";
          if (p === want || want.startsWith(`${p}/`)) {
            if (!best || p.length >= (best.dataset.field ?? "").length) best = f;
          }
        }
        if (!best) continue;
        const note = document.createElement("span");
        note.className = "field-error";
        note.setAttribute("role", "alert");
        note.textContent = problem.message;
        best.append(note);
      }
    },
  };
}

function objectFields(schema: Schema, target: Dict, path: string[], ctx: Ctx): HTMLElement[] {
  const out: HTMLElement[] = [];
  for (const [name, raw] of Object.entries(schema.properties ?? {})) {
    out.push(field(name, resolve(raw, ctx.root), target, [...path, name], ctx, raw.description));
  }
  return out;
}

function option(value: string, text = value): HTMLOptionElement {
  const o = document.createElement("option");
  o.value = value;
  o.textContent = text;
  return o;
}

/** Sets `key` on `parent`, or removes it when the field is empty. */
function store(parent: Dict, key: string, v: Json | undefined): void {
  if (v === undefined) delete parent[key];
  else parent[key] = v;
}

export function formatFieldLabel(name: string): string {
  const spaced = name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[-_]+/g, " ")
    .trim();
  if (!spaced) return name;
  return spaced
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function field(name: string, schema: Schema, parent: Dict, path: string[], ctx: Ctx, description?: string): HTMLElement {
  const row = document.createElement("div");
  row.className = "editor-field";
  row.dataset.field = fieldPath(path);
  const labelText = formatFieldLabel(name);
  const label = document.createElement("label");
  const text = document.createElement("span");
  text.className = "field-name";
  text.textContent = labelText;
  if (description) row.title = description;
  label.append(text, " ");
  const kind = kindOf(schema);
  const options = choices(schema);
  const readonly = path.length === 1 && READONLY.includes(name);
  const key = path[path.length - 1] ?? name;
  const input = (el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement): void => {
    el.name = fieldPath(path);
    el.dataset.path = fieldPath(path);
    label.append(el);
    row.prepend(label);
  };
  if (options) {
    const select = document.createElement("select");
    select.append(option(""));
    for (const o of options) select.append(option(o));
    select.value = typeof parent[key] === "string" ? (parent[key] as string) : "";
    select.addEventListener("change", () => {
      store(parent, key, select.value === "" ? undefined : select.value);
      ctx.changed();
    });
    input(select);
  } else if (kind === "integer" || kind === "number") {
    const num = document.createElement("input");
    num.type = "number";
    num.step = kind === "integer" ? "1" : "any";
    num.value = typeof parent[key] === "number" ? String(parent[key]) : "";
    num.addEventListener("input", () => {
      const n = num.value === "" ? undefined : Number(num.value);
      store(parent, key, n !== undefined && Number.isFinite(n) ? n : undefined);
      ctx.changed();
    });
    input(num);
  } else if (kind === "boolean") {
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = parent[key] === true;
    box.addEventListener("change", () => {
      store(parent, key, box.checked ? true : undefined);
      ctx.changed();
    });
    input(box);
  } else if (kind === "string") {
    const txt = document.createElement("input");
    txt.type = "text";
    txt.value = typeof parent[key] === "string" ? (parent[key] as string) : "";
    txt.readOnly = readonly;
    txt.addEventListener("input", () => {
      store(parent, key, txt.value === "" ? undefined : txt.value);
      ctx.changed();
    });
    input(txt);
  } else if (kind === "array" && kindOf(resolve(schema.items ?? {}, ctx.root)) === "string" && !choices(resolve(schema.items ?? {}, ctx.root))) {
    const area = document.createElement("textarea");
    area.rows = 2;
    const list = parent[key];
    area.value = Array.isArray(list) ? list.join("\n") : "";
    area.addEventListener("input", () => {
      const lines = area.value.split("\n").map((l) => l.trim()).filter((l) => l !== "");
      store(parent, key, lines.length === 0 ? undefined : lines);
      ctx.changed();
    });
    input(area);
  } else if (kind === "object" && schema.properties) {
    const set = document.createElement("fieldset");
    const legend = document.createElement("legend");
    legend.textContent = labelText;
    const inner: Dict = isDict(parent[key]) ? (parent[key] as Dict) : {};
    const sub: Ctx = {
      root: ctx.root,
      changed: () => {
        store(parent, key, Object.keys(inner).length === 0 ? undefined : inner);
        ctx.changed();
      },
    };
    set.append(legend, ...objectFields(schema, inner, path, sub));
    row.append(set);
  } else {
    // Maps, lists of objects and anything else: the value as JSON text.
    const area = document.createElement("textarea");
    area.rows = 3;
    area.value = parent[key] === undefined ? "" : JSON.stringify(parent[key]);
    area.addEventListener("input", () => {
      if (area.value.trim() === "") {
        area.removeAttribute("aria-invalid");
        store(parent, key, undefined);
        ctx.changed();
        return;
      }
      try {
        store(parent, key, JSON.parse(area.value) as Json);
        area.removeAttribute("aria-invalid");
        ctx.changed();
      } catch {
        area.setAttribute("aria-invalid", "true");
      }
    });
    input(area);
  }
  return row;
}
