// The editor's `EditorApi` over a Worker holding the `wasm-editor` module (T-123a): requests are
// MessagePack as `mysteries-editor` reads them, replies are JSON text (or the zip's bytes).
import { encode } from "@msgpack/msgpack";
import tokens from "./tokens.json";
import type { EditorApi, Files, Source } from "editor";

interface Reply {
  id: number;
  json?: string;
  bytes?: Uint8Array;
  error?: string;
}

type Op = string;

const sourcesOf = (sources: Source[]): { label: string; files: Record<string, Uint8Array> }[] =>
  sources.map((s) => ({ label: s.label, files: Object.fromEntries(s.files) }));

/** An `EditorApi` over a Worker running `editor.worker.ts`. */
export function workerApi(worker: Pick<Worker, "postMessage" | "addEventListener">): EditorApi {
  let next = 0;
  const waiting = new Map<number, { resolve: (reply: Reply) => void; reject: (e: Error) => void }>();
  worker.addEventListener("message", (event) => {
    const reply = (event as MessageEvent<Reply>).data;
    const pending = waiting.get(reply.id);
    if (!pending) return;
    waiting.delete(reply.id);
    if (reply.error !== undefined) pending.reject(new Error(reply.error));
    else pending.resolve(reply);
  });
  const call = (op: Op, body: unknown): Promise<Reply> =>
    new Promise((resolve, reject) => {
      const id = next++;
      waiting.set(id, { resolve, reject });
      worker.postMessage({ id, op, request: encode(body) });
    });
  return {
    validate: async (sources) => JSON.parse((await call(tokens.ops.validate, { sources: sourcesOf(sources) })).json ?? "") as never,
    preview: async (sources, unit) => JSON.parse((await call(tokens.ops.preview, { sources: sourcesOf(sources), unit })).json ?? "") as never,
    exportZip: async (files: Files) => (await call(tokens.ops.export, { files: Object.fromEntries(files) })).bytes ?? new Uint8Array(),
  };
}
