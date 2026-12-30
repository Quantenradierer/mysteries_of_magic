// Stdio entrypoint for agent-mcp (T-899):
//   node --import tsx packages/agent-mcp/src/main.ts
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "./server";
import { cleanupSync } from "./session";

process.on("exit", cleanupSync);
for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => process.exit(0));
process.stdin.on("close", () => process.exit(0));

const server = createServer();
await server.connect(new StdioServerTransport());
console.error("agent-mcp: listening on stdio");
