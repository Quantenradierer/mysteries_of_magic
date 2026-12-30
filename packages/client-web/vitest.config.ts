import { defineConfig } from "vitest/config";

// The Node tests: the page's wiring on a happy-dom DOM over the WASM game module. They
// need `pnpm wasm:session` first; `test:node` runs them after the Node scripts.
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    environment: "happy-dom",
    testTimeout: 30_000,
  },
});
