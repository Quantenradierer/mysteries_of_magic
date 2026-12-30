// Ports for the e2e dev servers (T-143, T-150, design), for packages/client-web's Playwright
// config. packages/playtest-mcp no longer picks ports: its servers bind port 0 (T-174, design).
import { createHash } from "node:crypto";

/**
 * The e2e ports for a worktree, from a hash of its config directory (trailing slash included): the
 * same directory always gets the same ports. Preview ports are 20000-29999, server ports 30000-39999.
 * MYSTERIES_E2E_PORT and MYSTERIES_E2E_SERVER_PORT override them.
 */
export function hashPorts(configDir) {
  const hash = createHash("sha256").update(configDir).digest().readUInt32BE(0);
  return {
    previewPort: Number(process.env.MYSTERIES_E2E_PORT ?? 20000 + (hash % 10000)),
    serverPort: Number(process.env.MYSTERIES_E2E_SERVER_PORT ?? 30000 + (hash % 10000)),
  };
}
