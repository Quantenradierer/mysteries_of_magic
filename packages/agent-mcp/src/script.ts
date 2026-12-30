// Play script format for headless agent QA: records CreateGame setup, seat specs, and every
// accepted input (Command or Ready) with its batch count and event kinds for deterministic replay.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { Command } from "client-sdk";
import { z } from "zod";

export const SCRIPT_FORMAT = "mysteries-agent-script";
export const SCRIPT_VERSION = 1;

export type ScriptInputKind = { k: "command"; command: Command } | { k: "ready" };

export interface ScriptEntry {
  seat: number;
  input: ScriptInputKind;
  batches: number;
  events: string[];
}

export interface AgentScript {
  format: typeof SCRIPT_FORMAT;
  version: typeof SCRIPT_VERSION;
  create: {
    setup: Record<string, unknown>;
    seats: { seat: number; kind: string }[];
    ruleset?: string;
    turn?: unknown;
    battle_policy?: string;
    strategic_combat_only?: boolean;
    node_power?: number;
  };
  inputs: ScriptEntry[];
}

const seatNo = z.number().int().min(0).max(13);
const cell = z.object({ x: z.number().int().min(0), y: z.number().int().min(0) });

/** All 10 `Act` variants exported by Rust (`packages/client-sdk/generated/Act.ts`). */
export const actSchema = z.discriminatedUnion("k", [
  z.object({ k: z.literal("Move"), unit: z.number().int().min(0), path: z.array(cell).min(1) }),
  z.object({ k: z.literal("Wait"), unit: z.number().int().min(0) }),
  z.object({ k: z.literal("Done"), unit: z.number().int().min(0) }),
  z.object({ k: z.literal("Melee"), unit: z.number().int().min(0), target: z.number().int().min(0) }),
  z.object({ k: z.literal("Breach"), unit: z.number().int().min(0), target: cell }),
  z.object({ k: z.literal("Ranged"), unit: z.number().int().min(0), target: z.number().int().min(0) }),
  z.object({ k: z.literal("Summon"), unit: z.number().int().min(0) }),
  z.object({ k: z.literal("Flee"), unit: z.number().int().min(0) }),
  z.object({ k: z.literal("Auto"), side: z.number().int().min(0).max(1) }),
  z.object({ k: z.literal("Quick"), side: z.number().int().min(0).max(1) }),
]);

const inputSchema = z.discriminatedUnion("k", [
  z.object({ k: z.literal("command"), command: z.object({ t: z.string() }).passthrough() }),
  z.object({ k: z.literal("ready") }),
]);

const scriptSchema = z.object({
  format: z.literal(SCRIPT_FORMAT),
  version: z.literal(SCRIPT_VERSION),
  create: z
    .object({
      setup: z.record(z.string(), z.unknown()),
      seats: z.array(z.object({ seat: seatNo, kind: z.string() }).passthrough()),
    })
    .passthrough(),
  inputs: z.array(
    z.object({
      seat: seatNo,
      input: inputSchema,
      batches: z.number().int().min(0),
      events: z.array(z.string()),
    }),
  ),
});

export function readScript(path: string): AgentScript {
  const raw = JSON.parse(readFileSync(path, "utf8")) as unknown;
  const parsed = scriptSchema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new Error(
      `not an agent play script (version ${SCRIPT_VERSION}): ${first.path.join(".") || "root"}: ${first.message}`,
    );
  }
  return parsed.data as AgentScript;
}

export function writeScript(path: string, script: AgentScript): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(script, null, 2)}\n`);
}
