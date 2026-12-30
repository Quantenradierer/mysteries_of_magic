import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";
// A Node module at the repo root, shared with packages/playtest-mcp.
import { hashPorts } from "../../scripts/ports.mjs";

if (process.env.MYSTERIES_ALLOW_STALE_WASM !== "1") {
  const staleScript = fileURLToPath(new URL("../../scripts/wasm-stale.sh", import.meta.url));
  try {
    execFileSync("bash", [staleScript], { stdio: "pipe" });
  } catch (err) {
    const stdout = (err as { stdout?: Buffer }).stdout?.toString("utf8").trim() ?? "";
    const staleList = stdout.split("\n").filter(Boolean).join(", ") || "unknown";
    throw new Error(
      `Stale or missing WASM packages (${staleList}). Run \`pnpm wasm:all\` before running E2E tests (or set MYSTERIES_ALLOW_STALE_WASM=1).`,
    );
  }
}

// WebKit needs Ubuntu system libraries; it always runs in CI and locally only with PW_WEBKIT=1.
const withWebkit = Boolean(process.env.CI || process.env.PW_WEBKIT);

// Parallel builders each run e2e in their own worktree, so the ports come from a hash of this
// config's directory (the worktree path): the same worktree always gets the same ports, and two
// worktrees get different ones. Preview ports are in 20000-29999, server ports in 30000-39999.
// Override with MYSTERIES_E2E_PORT (preview) and MYSTERIES_E2E_SERVER_PORT (server).
const configDir = fileURLToPath(new URL(".", import.meta.url));
const { previewPort, serverPort } = hashPorts(configDir);

// The specs read the server port from the environment; the config sets it for them.
process.env.MYSTERIES_E2E_PORT = String(previewPort);
process.env.MYSTERIES_E2E_SERVER_PORT = String(serverPort);
const corePort = serverPort === 39999 ? serverPort - 1 : serverPort + 1;
process.env.MYSTERIES_E2E_CORE_PORT = String(corePort);

// The browser benchmark (bench.spec.ts, T-116a) times a Worker round trip of about 0.3 ms, so it
// must not share the machine with the heavy two-browser specs. It runs in its own project, alone,
// after every other browser project has finished (Playwright project dependencies). The fast
// Chromium-only run (`test:e2e:fast`, PW_CHROMIUM_ONLY=1) drops Firefox and WebKit, so the bench
// then waits only for Chromium. A bare `--project=chromium` run skips the bench.
const chromiumOnly = process.env.PW_CHROMIUM_ONLY === "1" || (!process.env.CI && process.env.PW_ALL_BROWSERS !== "1");
const BENCH_SPEC = /bench\.spec\.ts$/;
const chromiumNoGpuLaunch = { args: ["--disable-gpu", "--disable-gpu-compositing"] };
const browserProjects = [
  { name: "chromium", use: { ...devices["Desktop Chrome"], launchOptions: chromiumNoGpuLaunch }, testIgnore: BENCH_SPEC },
  ...(chromiumOnly ? [] : [{ name: "firefox", use: { ...devices["Desktop Firefox"] }, testIgnore: BENCH_SPEC }]),
  ...(withWebkit && !chromiumOnly
    ? [{ name: "webkit", use: { ...devices["Desktop Safari"] }, testIgnore: BENCH_SPEC }]
    : []),
];
const benchProject = {
  name: "chromium-bench",
  use: { ...devices["Desktop Chrome"], launchOptions: chromiumNoGpuLaunch },
  testMatch: BENCH_SPEC,
  fullyParallel: false,
  workers: 1,
  dependencies: browserProjects.map((p) => p.name),
};

const prebuiltDist =
  process.env.MYSTERIES_PREBUILT_WEB_DIST === "1" && existsSync(new URL("./dist/index.html", import.meta.url));
const serverBin = fileURLToPath(new URL("../../target/debug/mysteries-server", import.meta.url));
const serverCmd = existsSync(serverBin) ? serverBin : "cargo run -q -p mysteries-server";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  // CI (T-834): one retry so a flaky browser run can recover, and a trace recorded on that retry;
  // the workflow uploads test-results/ as an artifact when the run fails.
  retries: process.env.CI ? 1 : 0,
  // The specs wait on real WASM game starts and turn messages that take tens of seconds under a
  // loaded run (60s selector waits, 40s retry budgets), so the default 30s per-test timeout would
  // kill them mid-wait. Give every test a budget larger than the longest internal wait.
  timeout: 120_000,
  use: { baseURL: `http://localhost:${previewPort}`, trace: process.env.CI ? "on-first-retry" : undefined },
  // The static preview, and `mysteries-server` for the online tests (T-046). Servers are never reused:
  // a server left from another run would be stale, and a builder must not test another's build.
  // When MYSTERIES_PREBUILT_WEB_DIST=1 (set by `pnpm check` / `check-scoped.sh` right after `pnpm build`)
  // and `dist/index.html` exists, skip the duplicate `vite build`.
  webServer: [
    {
      command: prebuiltDist
        ? `pnpm exec vite preview --port ${previewPort} --strictPort`
        : `pnpm exec vite build && pnpm exec vite preview --port ${previewPort} --strictPort`,
      port: previewPort,
      reuseExistingServer: false,
    },
    {
      command: serverCmd,
      port: serverPort,
      env: {
        MYSTERIES_SERVER_ADDR: `127.0.0.1:${serverPort}`,
        // The cwd is this package, so the default Core path finds nothing: its games stay on the engine's rules.
        MYSTERIES_SERVER_CORE: "/nonexistent",
      },
      reuseExistingServer: false,
    },
    {
      // A second server that holds the Core content, for the lobby and the Core online games (T-849).
      command: serverCmd,
      port: corePort,
      env: {
        MYSTERIES_SERVER_ADDR: `127.0.0.1:${corePort}`,
        MYSTERIES_SERVER_CORE: fileURLToPath(new URL("../../data/core-content", import.meta.url)),
      },
      reuseExistingServer: false,
    },
  ],
  projects: [...browserProjects, benchProject],
});
