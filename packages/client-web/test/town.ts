import { builders, type CoreClient } from "client-sdk";
import { fireEvent, waitFor } from "@testing-library/dom";
import { expect } from "vitest";
import type { Demo } from "../src/demo";
import type { MapDebug } from "../src/map";

/** In the open window of an idle town: opens the building list (if not open already) and starts its first item. */
export async function startFirstBuild(): Promise<void> {
  await waitFor(() => expect(document.querySelector("#city-work .town-go, #town-book .town-add")).not.toBeNull());
  const go = document.querySelector("#city-work .town-go");
  if (go) {
    fireEvent.click(go);
    await waitFor(() => expect(document.querySelector("#town-book .town-add")).not.toBeNull());
  }
  fireEvent.click(document.querySelector("#town-book .town-add")!);
}

/** Gives the seat's town its first possible item without the window, so that Next turn is not blocked by an idle town (). */
export async function orderFirstBuild(core: Pick<CoreClient, "cityBuilds">, demo: Demo): Promise<void> {
  const city = (window as unknown as { mystMap: MapDebug }).mystMap.pieces().cities.find((c) => c.mine)!.id;
  const item = (await core.cityBuilds(0, city))!.find((i) => i.now)!.id;
  expect((await demo.handle()!.command(builders.CitySetBuild({ city, item }))).t).toBe("Ok");
  await waitFor(() => expect(document.querySelector('.waiting-row[data-waiting="city"]')).toBeNull());
}
