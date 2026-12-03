// The only TypeScript that describes the core boundary. Every type here is generated from Rust
// by `pnpm types`; do not hand-write boundary types.
export type { Command } from "./generated/Command";
export type { Event } from "./generated/Event";
export type { Reject } from "./generated/Reject";
export type { Outcome } from "./generated/Outcome";
export type { Reply } from "./generated/Reply";
export type { Explanation } from "./generated/Explanation";
export type { ExplainStep } from "./generated/ExplainStep";
export type { SourceRef } from "./generated/SourceRef";
export type { I18nKey } from "./generated/I18nKey";
export type { ControllerKind } from "./generated/ControllerKind";
export type { Input } from "./generated/Input";
export type { LogEntry } from "./generated/LogEntry";
export type { HostMsg } from "./generated/HostMsg";
export type { SessionError } from "./generated/SessionError";
export type { SessionReply } from "./generated/SessionReply";
export type { SeatViewWire } from "./generated/SeatView";
export { builders } from "./commands";
export type { CommandBuilders } from "./commands";
export { CoreClient } from "./core-client";
export type { CoreSetup } from "./core-client";
export { serveCore } from "./core-worker";
export type { CoreGame, CoreModule } from "./core-worker";
