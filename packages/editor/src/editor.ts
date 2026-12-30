// The data editor's page (T-123a, architecture §6 "Editor", LP-02). A modder imports a mod zip,
// picks a record, edits it in a form built from its JSON Schema, sees the validator's messages beside
// the fields and, for a unit, its final melee and defence with the explain trace; Export writes the
// zip. The checks, the preview and the zip are `mysteries-editor`'s (T-123), reached through `EditorApi`.
import { english } from "i18n";
import { buildForm, type FormHandle, type Schema } from "./form";
import { addRecord, deleteRecord, fileForKind, isSupportedKind, kindForFile, recordAt, recordsOf, removeFile, replaceRecord, splitPath, SUPPORTED_KINDS, type RecordRef } from "./records";

const EDITOR_CLASS_TOKENS = [
  "editor-panel",
  "editor-header",
  "editor-section",
  "form-group",
  "editor-file-trigger",
  "sr-only",
  "editor-controls-grid",
  "editor-field-group",
  "editor-actions-row",
  "editor-file-list",
  "option-effect",
] as const;

const encoder = new TextEncoder();

export type Files = Map<string, Uint8Array>;

/** One mod of a request: where it came from and its files. */
export interface Source {
  label: string;
  files: Files;
}

export interface Problem {
  mod: string;
  file: string;
  path: string;
  message: string;
}

export interface Validation {
  ok: boolean;
  problems: Problem[];
}

export interface ExplainStep {
  label: string;
  op: unknown;
  operand: number;
  result: number;
}

export interface StatPreview {
  stat: string;
  points: number;
  explanation: { value: number; scale: number; steps: ExplainStep[] };
}

export interface UnitPreview {
  unit: string;
  combat: boolean;
  figures: number;
  hits: number;
  stats: StatPreview[];
}

/** The `mysteries-editor` operations (the `wasm-editor` module behind a Worker). */
export interface EditorApi {
  validate(sources: Source[]): Promise<Validation>;
  preview(sources: Source[], unit: string): Promise<UnitPreview>;
  exportZip(files: Files): Promise<Uint8Array>;
}

export interface Manifest {
  id: string;
  version: string;
  tier?: string;
  engine?: string;
  schemaVersion?: number;
  content?: string[];
  dependsOn?: Record<string, string>;
}

export interface EditorDeps {
  api: EditorApi;
  /** Reads a zip's files; throws when it is not a mod zip. */
  readZip(bytes: Uint8Array): Promise<Files>;
  /** The sources the mod's `dependsOn` names (Core and so on), before the mod itself. */
  base(manifest: Manifest): Promise<Source[]>;
  /** The JSON Schema of a record kind at a schema version, if the build publishes one. */
  schema(version: number, kind: string): Promise<Schema | undefined>;
  /** Hands the exported zip to the user. */
  save(name: string, bytes: Uint8Array): void;
  /** The element the Back button's handler is told about. */
  onClose(): void;
}

export interface EditorHandle {
  open(): void;
  /** Loads a mod zip as if it was picked (the page and the tests use it). */
  load(bytes: Uint8Array): Promise<void>;
  /** Starts a new empty mod (a `mod.json` and no content) without importing a zip first. */
  newMod(id: string, version: string): void;
}

const FILE_ID = "editor-file";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, id?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (id !== undefined) node.id = id;
  return node;
}

function decodeManifest(files: Files): Manifest | undefined {
  const bytes = files.get("mod.json");
  if (!bytes) return undefined;
  try {
    const m = JSON.parse(new TextDecoder().decode(bytes)) as Manifest;
    return typeof m.id === "string" && typeof m.version === "string" ? m : undefined;
  } catch {
    return undefined;
  }
}

function labelOf(label: string): string {
  const key = label.replace(/[:.]/g, "/");
  return english.has(key) ? english.t(key) : label;
}

function labeledField(labelText: string, input: HTMLElement): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = EDITOR_CLASS_TOKENS[7];
  const label = document.createElement("label");
  label.textContent = labelText;
  if (input.id) label.htmlFor = input.id;
  wrap.append(label, input);
  return wrap;
}

/** Mounts the editor in `host` (hidden until `open`). */
export function mountEditor(host: HTMLElement, deps: EditorDeps): EditorHandle {
  const panel = el("div");
  panel.className = EDITOR_CLASS_TOKENS[0];

  const header = el("header");
  header.className = EDITOR_CLASS_TOKENS[1];
  const title = el("h2", english.t("ui/editor/title"));
  const back = el("button", english.t("ui/editor/back"), "editor-back");
  back.type = "button";
  header.append(title, back);

  // Section 0 (UX-31): the editor starts with two choices, a new mod or an existing one. The rest
  // appears once a mod is open.
  const startSection = el("section");
  startSection.className = `${EDITOR_CLASS_TOKENS[2]} ${EDITOR_CLASS_TOKENS[3]}`;
  startSection.dataset.editorSection = "start";
  const startHeading = el("h3", english.t("ui/editor/start"));
  const pick = el("label", english.t("ui/editor/import-button"));
  pick.className = `${EDITOR_CLASS_TOKENS[4]} button primary`;
  pick.htmlFor = FILE_ID;
  const file = el("input", undefined, FILE_ID);
  file.type = "file";
  file.accept = ".zip";
  file.className = EDITOR_CLASS_TOKENS[5];
  pick.append(file);
  const chooseNew = el("button", english.t("ui/editor/new-mod"), "editor-choose-new");
  chooseNew.type = "button";
  chooseNew.className = "button primary";
  const choices = el("div");
  choices.className = EDITOR_CLASS_TOKENS[8];
  choices.append(chooseNew, pick);

  const newId = el("input", undefined, "editor-new-id");
  newId.type = "text";
  newId.placeholder = english.t("ui/editor/new-id");
  const newVersion = el("input", undefined, "editor-new-version");
  newVersion.type = "text";
  newVersion.placeholder = english.t("ui/editor/new-version");
  newVersion.value = "1.0.0";
  const newButton = el("button", english.t("ui/editor/create"), "editor-new-mod");
  newButton.type = "button";
  const newForm = el("div");
  newForm.hidden = true;
  newForm.dataset.editorNewForm = "";
  const modGrid = el("div");
  modGrid.className = EDITOR_CLASS_TOKENS[6];
  modGrid.append(
    labeledField(english.t("ui/editor/new-id"), newId),
    labeledField(english.t("ui/editor/new-version"), newVersion),
  );
  newForm.append(modGrid, newButton);
  startSection.append(startHeading, choices, newForm);

  // Section 1: the open mod's actions and the status line.
  const modSection = el("section");
  modSection.className = `${EDITOR_CLASS_TOKENS[2]} ${EDITOR_CLASS_TOKENS[3]}`;
  modSection.dataset.editorSection = "mod";
  const modHeading = el("h3", english.t("ui/editor/section/mod"));
  const exportButton = el("button", english.t("ui/editor/export"), "editor-export");
  exportButton.type = "button";
  exportButton.disabled = true;
  const closeButton = el("button", english.t("ui/editor/close-mod"), "editor-close-mod");
  closeButton.type = "button";
  const exportHint = el("p", english.t("ui/editor/export-disabled"), "editor-export-hint");
  exportHint.className = EDITOR_CLASS_TOKENS[10];
  const status = el("p", english.t("ui/editor/files-empty"), "editor-status");
  status.setAttribute("role", "status");
  const modActions = el("div");
  modActions.className = EDITOR_CLASS_TOKENS[8];
  modActions.append(exportButton, closeButton);
  modSection.append(modHeading, modActions, exportHint, status);

  // Section 2: Records
  const recordsSection = el("section");
  recordsSection.className = `${EDITOR_CLASS_TOKENS[2]} ${EDITOR_CLASS_TOKENS[3]}`;
  recordsSection.dataset.editorSection = "records";
  const recordsHeading = el("h3", english.t("ui/editor/section/records"));
  const kindInput = el("input", undefined, "editor-kind");
  kindInput.type = "text";
  kindInput.placeholder = english.t("ui/editor/kind");
  kindInput.setAttribute("list", "editor-kind-list");
  const kindList = el("datalist", undefined, "editor-kind-list");
  for (const kind of SUPPORTED_KINDS) {
    const opt = document.createElement("option");
    opt.value = kind;
    kindList.append(opt);
  }
  const addRecordButton = el("button", english.t("ui/editor/add-record"), "editor-add-record");
  addRecordButton.type = "button";
  const deleteRecordButton = el("button", english.t("ui/editor/delete-record"), "editor-delete-record");
  deleteRecordButton.type = "button";
  const records = el("select", undefined, "editor-records");
  const body = el("div", undefined, "editor-form");
  const problems = el("ul", undefined, "editor-problems");
  const previewBox = el("div", undefined, "editor-preview");

  const recordControls = el("div");
  recordControls.className = EDITOR_CLASS_TOKENS[6];
  recordControls.append(
    labeledField(english.t("ui/editor/kind"), kindInput),
    labeledField(english.t("ui/editor/record"), records),
  );
  const recordActions = el("div");
  recordActions.className = EDITOR_CLASS_TOKENS[8];
  recordActions.append(addRecordButton, deleteRecordButton);
  recordsSection.append(recordsHeading, kindList, recordControls, recordActions, body, problems, previewBox);

  // Section 3: Files
  const filesSection = el("section");
  filesSection.className = `${EDITOR_CLASS_TOKENS[2]} ${EDITOR_CLASS_TOKENS[3]}`;
  filesSection.dataset.editorSection = "files";
  const filesHeading = el("h3", english.t("ui/editor/section/files"));
  const fileNameInput = el("input", undefined, "editor-file-name");
  fileNameInput.type = "text";
  fileNameInput.placeholder = english.t("ui/editor/file");
  const addFileButton = el("button", english.t("ui/editor/add-file"), "editor-add-file");
  addFileButton.type = "button";
  const removeFileButton = el("button", english.t("ui/editor/remove-file"), "editor-remove-file");
  removeFileButton.type = "button";
  const filesList = el("ul", undefined, "editor-files");
  filesList.className = EDITOR_CLASS_TOKENS[9];
  filesList.append(el("li", english.t("ui/editor/files-empty")));

  const fileActions = el("div");
  fileActions.className = EDITOR_CLASS_TOKENS[8];
  fileActions.append(addFileButton, removeFileButton);
  filesSection.append(filesHeading, labeledField(english.t("ui/editor/file-path"), fileNameInput), fileActions, filesList);

  panel.append(header, startSection, modSection, recordsSection, filesSection);
  host.replaceChildren(panel);
  host.hidden = true;

  let files: Files = new Map();
  let manifest: Manifest | undefined;
  let refs: RecordRef[] = [];
  let current: RecordRef | undefined;
  let form: FormHandle | undefined;
  let round = 0;

  const sources = async (): Promise<Source[]> => [...(manifest ? await deps.base(manifest) : []), { label: manifest?.id ?? "", files }];

  /** Validates the project, shows each message, and previews the record when it is a unit. */
  const refresh = async (): Promise<void> => {
    const mine = ++round;
    let all: Source[];
    let report: Validation;
    try {
      all = await sources();
      report = await deps.api.validate(all);
    } catch (e) {
      status.textContent = english.t("ui/editor/failed", { message: String(e) });
      return;
    }
    if (mine !== round) return;
    problems.replaceChildren(...report.problems.map((p) => el("li", english.t("ui/editor/problem", { file: p.file, path: p.path, message: p.message }))));
    status.textContent = report.ok ? english.t("ui/editor/valid") : english.t("ui/editor/invalid");
    status.dataset.ok = String(report.ok);
    exportButton.disabled = false;
    exportHint.hidden = true;
    const here = current;
    form?.showProblems(
      report.problems
        .filter((p) => here && p.file === here.file && splitPath(p.path).index === here.index)
        .map((p) => ({ path: splitPath(p.path).field, message: p.message })),
    );
    previewBox.replaceChildren();
    if (!report.ok || !here || here.kind !== "unit") return;
    try {
      const preview = await deps.api.preview(all, here.id);
      if (mine !== round) return;
      previewBox.replaceChildren(...previewNodes(preview));
    } catch (e) {
      previewBox.replaceChildren(el("p", english.t("ui/editor/preview-failed", { message: String(e) })));
    }
  };

  const previewNodes = (preview: UnitPreview): HTMLElement[] => {
    const heading = el("h3", english.t("ui/editor/preview", { unit: preview.unit }));
    if (!preview.combat) return [heading, el("p", english.t("ui/editor/no-combat"))];
    const out: HTMLElement[] = [heading];
    for (const stat of preview.stats) {
      const box = el("section");
      box.dataset.stat = stat.stat;
      const name = english.has(`ui/editor/stat/${stat.stat}`) ? english.t(`ui/editor/stat/${stat.stat}`) : stat.stat;
      const value = el("strong", String(stat.points));
      value.className = "points";
      const line = el("p");
      line.append(`${name}: `, value);
      const steps = el("ol");
      steps.className = "explain";
      for (const step of stat.explanation.steps) {
        steps.append(el("li", english.t("ui/editor/step", { label: labelOf(step.label), result: step.result / stat.explanation.scale })));
      }
      box.append(line, steps);
      out.push(box);
    }
    return out;
  };

  const show = (ref: RecordRef): void => {
    current = ref;
    form = undefined;
    body.replaceChildren();
    setExportable();
    const record = recordAt(files, ref);
    if (!record) return;
    const version = manifest?.schemaVersion ?? 1;
    void deps.schema(version, ref.kind).then((schema) => {
      if (current !== ref) return;
      if (!schema) {
        body.replaceChildren(el("p", english.t("ui/editor/no-schema", { kind: ref.kind })));
        void refresh();
        return;
      }
      form = buildForm(schema, record, (next) => {
        files = replaceRecord(files, ref, next);
        void refresh();
      });
      body.replaceChildren(form.element);
      void refresh();
    });
  };

  /** Mutation controls stay disabled until a mod is opened or created. */
  const setExportable = (): void => {
    const loaded = Boolean(manifest);
    const hasFiles = files.size > 0;
    startSection.hidden = loaded;
    modHeading.hidden = !loaded;
    modActions.hidden = !loaded;
    recordsSection.hidden = !loaded;
    filesSection.hidden = !loaded;
    exportButton.disabled = !hasFiles;
    exportHint.hidden = hasFiles || !loaded;
    kindInput.disabled = !loaded;
    records.disabled = !loaded || refs.length === 0;
    addRecordButton.disabled = !loaded;
    deleteRecordButton.disabled = !loaded || !current;
    fileNameInput.disabled = !loaded;
    addFileButton.disabled = !loaded;
    removeFileButton.disabled = !loaded || !current;
  };
  setExportable();

  /** Shows the record list, file list and the first record (or an empty form) of `files`. */
  const showAll = async (): Promise<void> => {
    const fileNames = [...files.keys()].sort();
    filesList.replaceChildren(
      ...(fileNames.length === 0
        ? [el("li", english.t("ui/editor/files-empty"))]
        : fileNames.map((name) => el("li", name))),
    );
    refs = recordsOf(files);
    records.replaceChildren(...refs.map((r, i) => {
        const o = document.createElement("option");
        o.value = String(i);
        o.textContent = english.t("ui/editor/record-line", { kind: r.kind, id: r.id });
        return o;
      }));
    status.textContent = english.t("ui/editor/imported", { id: manifest?.id ?? "", version: manifest?.version ?? "" });
    const first = refs[0];
    if (first) {
      records.value = "0";
      show(first);
      setExportable();
    } else {
      current = undefined;
      form = undefined;
      body.replaceChildren();
      setExportable();
      await refresh();
    }
  };

  /** Starts a new empty mod: a `mod.json` and no content (T-834b, T-922). */
  const newMod = (id: string, version: string): void => {
    const initial: Manifest = {
      id,
      version,
      tier: "data",
      engine: "^1.0.0",
      schemaVersion: 1,
      content: ["content/*.json"],
    };
    files = new Map([["mod.json", encoder.encode(`${JSON.stringify(initial, null, 2)}\n`)]]);
    manifest = initial;
    status.textContent = english.t("ui/editor/new-created", { id, version });
    setExportable();
    void showAll();
  };

  const load = async (bytes: Uint8Array): Promise<void> => {
    try {
      const read = await deps.readZip(bytes);
      const m = decodeManifest(read);
      if (!m) throw new Error();
      files = read;
      manifest = m;
    } catch {
      status.textContent = english.t("ui/editor/import-failed");
      return;
    }
    setExportable();
    void showAll();
  };

  chooseNew.addEventListener("click", () => {
    newForm.hidden = false;
    newId.focus();
  });
  closeButton.addEventListener("click", () => {
    files = new Map();
    manifest = undefined;
    refs = [];
    current = undefined;
    form = undefined;
    body.replaceChildren();
    newForm.hidden = true;
    status.textContent = english.t("ui/editor/files-empty");
    delete status.dataset.ok;
    setExportable();
    chooseNew.focus();
  });
  newButton.addEventListener("click", () => {
    const id = newId.value.trim();
    if (id === "") return;
    newMod(id, newVersion.value.trim() === "" ? "1.0.0" : newVersion.value.trim());
  });
  addRecordButton.addEventListener("click", () => {
    const kind = kindInput.value.trim();
    if (!manifest || kind === "") return;
    if (!isSupportedKind(kind)) {
      status.textContent = english.t("ui/editor/unsupported-kind", { kind });
      return;
    }
    files = addRecord(files, fileForKind(kind), { kind, id: `${manifest.id}:${kind}/new` });
    setExportable();
    void showAll();
  });
  deleteRecordButton.addEventListener("click", () => {
    if (!current) return;
    files = deleteRecord(files, current);
    current = undefined;
    form = undefined;
    body.replaceChildren();
    setExportable();
    void showAll();
  });
  addFileButton.addEventListener("click", () => {
    const name = fileNameInput.value.trim();
    if (name === "" || files.has(name)) return;
    const kind = kindForFile(name);
    if (!kind) {
      status.textContent = english.t("ui/editor/unsupported-file", { file: name });
      return;
    }
    files = new Map(files);
    files.set(name, encoder.encode("[]\n"));
    setExportable();
    void showAll();
  });
  removeFileButton.addEventListener("click", () => {
    if (!current) return;
    files = removeFile(files, current.file);
    current = undefined;
    form = undefined;
    body.replaceChildren();
    setExportable();
    void showAll();
  });

  file.addEventListener("change", () => {
    const picked = file.files?.[0];
    if (!picked) return;
    void picked.arrayBuffer().then((b) => load(new Uint8Array(b)));
    file.value = "";
  });
  records.addEventListener("change", () => {
    const ref = refs[Number(records.value)];
    if (ref) show(ref);
  });
  exportButton.addEventListener("click", () => {
    void (async () => {
      const bytes = await deps.api.exportZip(files);
      deps.save(`${manifest?.id ?? ""}-${manifest?.version ?? ""}.zip`, bytes);
      // The exported zip is read back and checked, so the status says what the author will get.
      const again = await deps.readZip(bytes);
      const report = await deps.api.validate([...(manifest ? await deps.base(manifest) : []), { label: manifest?.id ?? "", files: again }]);
      status.textContent = english.t(report.ok ? "ui/editor/exported-valid" : "ui/editor/exported-invalid", { id: manifest?.id ?? "", version: manifest?.version ?? "" });
      status.dataset.exported = String(report.ok);
    })();
  });
  back.addEventListener("click", () => {
    host.hidden = true;
    deps.onClose();
  });
  return {
    open: () => {
      host.hidden = false;
    },
    load,
    newMod,
  };
}
