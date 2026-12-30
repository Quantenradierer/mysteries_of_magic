// View Worker: the seat's view-mode core (T-046c, design), served to the join page through
// client-sdk's OnlineCoreClient. It holds the seat's view from the server's frames and runs no rules.
import { serveView } from "client-sdk";
import init, { ViewHandle } from "./wasm-view/mysteries_wasm.js";

serveView(async () => {
  await init();
  return { ViewHandle };
});
