// The mod validator's Worker (T-122a): loads the `wasm-mods` module and answers one check at a time.
import init, { checkMods } from "./wasm-mods/mysteries_wasm.js";

const ready = init();

self.addEventListener("message", (event: MessageEvent<{ id: number; request: Uint8Array }>) => {
  const { id, request } = event.data;
  ready
    .then(() => self.postMessage({ id, json: checkMods(request) }))
    .catch((e: unknown) => self.postMessage({ id, error: String(e) }));
});
