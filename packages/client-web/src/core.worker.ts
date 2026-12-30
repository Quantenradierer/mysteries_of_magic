// Core Worker: the session-host WASM build (`pnpm wasm:session`), served to the main thread through
// client-sdk's CoreClient protocol. Game rules run only here (architecture §1).
import { serveCore } from "client-sdk";
import init, { GameHandle, HotseatHandle } from "./wasm-session/mysteries_wasm.js";

serveCore(async () => {
  await init();
  return { GameHandle, HotseatHandle };
});
