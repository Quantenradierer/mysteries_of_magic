// The demo with the Magic, Spells and Armies screens' hosts, for their tests (T-109 to T-110a).
import { getAllByRole, getByRole, waitFor } from "@testing-library/dom";
import { builders, debugOp, type CoreClient, type CoreSetup } from "client-sdk";
import session from "../../../fixtures/save-replay.json" with { type: "json" };
import { mountDemo, type Demo, type DemoHooks } from "../src/demo";
import type { MapDebug } from "../src/map";
import { nodeCore, nodeSurfaces } from "./node-core";

export const mystMap = (): MapDebug => (window as unknown as { mystMap: MapDebug }).mystMap;

export function byId(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`no element #${id}`);
  return el;
}

export interface Harness {
  demo: Demo;
  core: CoreClient;
  me: number;
  rival: number;
  /** Sends a debug operation as the seat. */
  debug(op: ReturnType<(typeof debugOp)[keyof typeof debugOp]>): Promise<void>;
  /** Presses a top bar button and waits for the region it opens. */
  open(button: string, region: string): Promise<HTMLElement>;
}

export async function startHarness(hooks: DemoHooks = {}): Promise<Harness> {
  document.body.innerHTML = `<p id="map-hint"></p><div id="map"></div><div id="battle-field"></div>
    <div id="battle-panel"></div><div id="screen"></div><div id="city"></div><div id="help"></div><div id="unit-window"></div>
    <div id="magic" hidden></div><div id="spells" hidden></div><div id="armies" hidden></div><div id="cities" hidden></div>
    <div id="dialogs"></div><div id="wizards" hidden></div><div id="atlas" hidden></div><div id="surveyor" hidden></div><div id="treasury" hidden></div><div id="diplomacy"></div><div id="presentation"></div>`;
  const setup = {
    seed: session.seed,
    width: session.width,
    height: session.height,
    debug: session.debug,
    controllers: session.controllers as CoreSetup["controllers"],
  };
  const hosts = {
    map: byId("map"),
    battleField: byId("battle-field"),
    battlePanel: byId("battle-panel"),
    screen: byId("screen"),
    city: byId("city"),
    help: byId("help"),
    unitWindow: byId("unit-window"),
    magic: byId("magic"),
    spells: byId("spells"),
    armies: byId("armies"),
    cities: byId("cities"),
    dialogs: byId("dialogs"),
    wizards: byId("wizards"),
    atlas: byId("atlas"),
    surveyor: byId("surveyor"),
    treasury: byId("treasury"),
    diplomacy: byId("diplomacy"),
    presentation: byId("presentation"),
  };
  const core = nodeCore();
  const demo = mountDemo(core, setup, hosts, byId("map-hint"), nodeSurfaces, hooks);
  await demo.start();
  const me = mystMap().wizard()!;
  const rival = (await mystMap().rival())!;
  const command = demo.handle()!.command;
  return {
    demo,
    core,
    me,
    rival,
    debug: async (op) => {
      const reply = await command(builders.Debug({ op }));
      if (reply.t !== "Ok") throw new Error(JSON.stringify(reply));
    },
    open: async (button, region) => {
      const top = getByRole(byId("screen"), "navigation");
      const target = Array.from(top.querySelectorAll("button")).find((b) => b.textContent === button);
      if (!target) throw new Error(`no top button ${button}`);
      target.click();
      return waitFor(() => getAllByRole(byId(region), "region")[0]!);
    },
  };
}
