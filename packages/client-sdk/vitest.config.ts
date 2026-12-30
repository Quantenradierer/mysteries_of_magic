import { defineConfig } from "vitest/config";

// Only the Vitest suites: commands.test.ts is a plain Node script run by `test`.
export default defineConfig({
  test: {
    include: ["seat-store.test.ts", "seat-sync.test.ts", "view-replay.test.ts", "wire.test.ts", "online.test.ts", "online-core.test.ts", "online-map.test.ts", "lobby.test.ts", "settings.test.ts", "bundles.test.ts"],
  },
});
