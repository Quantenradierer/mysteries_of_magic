// The data editor's Worker (T-123a): loads the `wasm-editor` module (T-123) and answers one
// operation at a time. The main thread never calls the module directly.
import init, { editorExportZip, editorPreviewUnit, editorValidate } from "./wasm-editor/mysteries_wasm.js";

const ready = init();

interface Request {
  id: number;
  op: "validate" | "preview" | "export";
  request: Uint8Array;
}

self.addEventListener("message", (event: MessageEvent<Request>) => {
  const { id, op, request } = event.data;
  ready
    .then(() => {
      if (op === "export") self.postMessage({ id, bytes: editorExportZip(request) });
      else self.postMessage({ id, json: op === "validate" ? editorValidate(request) : editorPreviewUnit(request) });
    })
    .catch((e: unknown) => self.postMessage({ id, error: String(e) }));
});
