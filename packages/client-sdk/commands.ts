// Typed command builders (architecture §11): the UI makes commands with these, never by hand.
// Every type comes from the generated `Command`, so a Rust change that adds, removes or renames a
// variant or field fails `tsc` here until a builder is updated (T-028b).
import type { Command } from "./generated/Command";

type Variant<T extends Command["t"]> = Extract<Command, { t: T }>;
type Fields<T extends Command["t"]> = Omit<Variant<T>, "t">;

/** One builder per `Command` variant. A variant with no fields takes no argument. */
export type CommandBuilders = {
  [T in Command["t"]]: (...args: Fields<T> extends Record<string, never> ? [] : [Fields<T>]) => Variant<T>;
};

export const builders: CommandBuilders = {
  Spawn: ({ x, y }) => ({ t: "Spawn", x, y }),
  Move: ({ unit, dx, dy }) => ({ t: "Move", unit, dx, dy }),
  Roll: ({ sides }) => ({ t: "Roll", sides }),
  EndTurn: () => ({ t: "EndTurn" }),
  SysPhase: ({ phase, rule }) => ({ t: "SysPhase", phase, rule }),
  SetSeat: ({ seat, controller }) => ({ t: "SetSeat", seat, controller }),
  CreateWizard: ({ seat }) => ({ t: "CreateWizard", seat }),
  Decide: ({ decision, option }) => ({ t: "Decide", decision, option }),
  SetOption: ({ wizard, option, value }) => ({ t: "SetOption", wizard, option, value }),
  Debug: ({ op }) => ({ t: "Debug", op }),
};
