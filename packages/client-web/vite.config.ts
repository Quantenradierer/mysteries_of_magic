import { execFile, execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

// T-846: dev-only endpoint `/__wasm-stale` that lists the WASM packages older than the Rust or
// Core content sources (scripts/wasm-stale.sh). The page shows a banner when the list is not empty.
const script = fileURLToPath(new URL("../../scripts/wasm-stale.sh", import.meta.url));

function wasmStale(): Plugin {
  return {
    name: "mysteries-wasm-stale",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__wasm-stale", (_req, res) => {
        execFile("bash", [script], (_err, stdout) => {
          res.setHeader("content-type", "application/json");
          res.setHeader("cache-control", "no-store");
          res.end(JSON.stringify(stdout.split("\n").filter((l) => l.length > 0)));
        });
      });
    },
  };
}

const bugReportsDir = fileURLToPath(new URL("../../bug-reports", import.meta.url));

/** Dev-only `/bug-reports` endpoint so local Vite sessions can submit bug reports without `mysteries-server`. */
function bugReportsDev(): Plugin {
  return {
    name: "mysteries-bug-reports-dev",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/bug-reports", (req, res, next) => {
        if (req.method !== "POST") return next();
        const chunks: Buffer[] = [];
        req.on("data", (chunk: Buffer) => chunks.push(chunk));
        req.on("end", () => {
          void (async () => {
            try {
              const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
                description?: unknown;
                state_base64?: unknown;
                game_id?: unknown;
                metadata?: unknown;
              };
              const description = typeof body.description === "string" ? body.description.trim() : "";
              if (!description) {
                res.statusCode = 400;
                res.end("bug report description must not be empty");
                return;
              }
              const stateBytes =
                typeof body.state_base64 === "string" && body.state_base64.trim().length > 0
                  ? Buffer.from(body.state_base64, "base64")
                  : undefined;
              const nowSecs = Math.floor(Date.now() / 1000);
              const id = `bug-${nowSecs}-${randomBytes(4).toString("hex")}`;
              const hasState = Boolean(stateBytes && stateBytes.length > 0);
              const record = {
                id,
                created_at_unix_secs: nowSecs,
                description,
                game_id: typeof body.game_id === "number" ? body.game_id : null,
                has_state: hasState,
                state_bytes: stateBytes?.length ?? 0,
                metadata: body.metadata ?? null,
              };
              await mkdir(bugReportsDir, { recursive: true });
              await writeFile(join(bugReportsDir, `${id}.json`), JSON.stringify(record, null, 2));
              if (stateBytes && stateBytes.length > 0) {
                await writeFile(join(bugReportsDir, `${id}.myst`), stateBytes);
              }
              res.statusCode = 201;
              res.setHeader("content-type", "application/json");
              res.end(JSON.stringify({ id, has_state: hasState }));
            } catch (err) {
              res.statusCode = 400;
              res.end(err instanceof Error ? err.message : "invalid bug report");
            }
          })();
        });
      });
    },
  };
}

function resolveClientVersion(): string {
  const fromEnv = process.env.MYSTERIES_GIT_SHA?.trim();
  if (fromEnv) return fromEnv;
  try {
    const sha = execFileSync("git", ["rev-parse", "--short=12", "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return sha || "unknown";
  } catch {
    return "unknown";
  }
}

// B-24: credits.html is a second page of the build, so the main menu's Credits link works in production.
export default defineConfig(({ command }) => ({
  define: {
    __CLIENT_VERSION__: JSON.stringify(command === "build" || command === "serve" ? resolveClientVersion() : "dev"),
  },
  plugins: [wasmStale(), bugReportsDev()],
  resolve: {
    dedupe: ["i18n"],
  },
  optimizeDeps: {
    exclude: ["i18n", "ui", "client-sdk"],
  },
  build: {
    rollupOptions: {
      input: {
        index: fileURLToPath(new URL("index.html", import.meta.url)),
        credits: fileURLToPath(new URL("credits.html", import.meta.url)),
      },
    },
  },
}));
