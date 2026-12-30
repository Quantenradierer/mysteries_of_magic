// The shell the magic, spells and armies screens share (T-109 to T-110a): a React root in a host,
// the view the page last gave it, and a `run` that sends one command and shows the core's reply.
// The page refreshes the view after each command, so a screen never keeps a copy of the state.
import type { ReactElement } from "react";
import { freshRoot } from "./fresh-root";
import type { Command, SessionReply } from "client-sdk";
import { bindHotkeys } from "./hotkeys";
import { replyText } from "./reasons";

/** What a screen's render function gets besides its view. */
export interface PanelContext {
  /** Why the core refused the last command. An accepted one shows itself and says nothing (B-12). */
  message?: string;
  /** Sends a command for the seat and shows the reply (the reason when the core refused). */
  run(cmd: Command | undefined): Promise<void>;
  say(message: string): void;
}

export interface MountedPanel<V> {
  /** Shows a view, or hides the screen with `null`. */
  show(view: V | null): void;
  /** The view on show, if any. */
  current(): V | undefined;
  say(message: string): void;
  /** Stops listening for the screen's hotkeys. */
  dispose(): void;
}

/** Mounts a screen in `host`: `render` turns a view into markup, `send` submits a command for the seat. */
export function mountPanel<V>(
  host: HTMLElement,
  send: (cmd: Command) => Promise<SessionReply>,
  render: (view: V, ctx: PanelContext) => ReactElement,
  /** What the view is about (the decision on show): a message goes with it. Default: the panel itself. */
  subject: (view: V) => unknown = () => undefined,
): MountedPanel<V> {
  const root = freshRoot(host);
  const unbind = bindHotkeys(host);
  let view: V | undefined;
  let message: string | undefined;
  const draw = (): void => root.render(view ? render(view, { message, run, say }) : <></>);
  function say(text: string | undefined): void {
    message = text;
    draw();
  }
  async function run(cmd: Command | undefined): Promise<void> {
    if (!cmd) return;
    try {
      const about = view && subject(view);
      const reply = await send(cmd);
      if (reply.t === "Ok") say(undefined);
      else if (view && subject(view) === about) say(replyText(reply));
    } catch (err) {
      say(String(err));
    }
  }
  draw();
  return {
    show(next) {
      // A message belongs to what was on show when it came: it goes when the panel closes or turns to another subject.
      if (!next || (view && subject(view) !== subject(next))) message = undefined;
      view = next ?? undefined;
      draw();
    },
    current: () => view,
    say,
    dispose: unbind,
  };
}
