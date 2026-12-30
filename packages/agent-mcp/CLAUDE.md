# agent-mcp

A headless MCP server (stdio) for AI agents playing Mysteries of Magic directly against `mysteries-server` over HTTP and WebSocket (`T-899`, superseding the removed Playwright-based `playtest-mcp`).

- **No browser / no Playwright:** connects directly to `mysteries-server` (`LobbyClient` HTTP routes + `OnlineSocket` WebSocket + Node `ViewHandle` WASM from `packages/client-web/src/wasm-view`).
- **No rule logic here:** legal acts, path previews, UI views, and refusals come from `mysteries-server` and the core WASM `ViewHandle`.
- **Stdout is reserved for MCP JSON-RPC:** log only to stderr.
- **Running:**
  - With working directory `packages/agent-mcp`: `node --import tsx src/main.ts`
  - From the repo root: `node --import ./packages/agent-mcp/node_modules/tsx/dist/loader.mjs packages/agent-mcp/src/main.ts`
  - Do not run through `pnpm` in an MCP client's stdio config (pnpm prints to stdout).
  Optionally set `MYSTERIES_SERVER_URL=http://127.0.0.1:8080` to attach automatically on demand, or call the `start` tool (which either attaches to a URL or spawns `mysteries-server` on port `0` with `data/core-content` in its own process group and cleans it up on `stop`/exit/stdin close).
- **WASM requirement:** needs `pnpm wasm:view` (built by `pnpm build` / `pnpm wasm:all`).
