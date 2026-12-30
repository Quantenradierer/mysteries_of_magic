// The city panel's build command is the client-sdk builder's `CitySetBuild` (T-044a).
import { describe, expect, it } from "vitest";
import { cityBuild, cityCancelBuild, citySwapBuild } from "./city-orders";

describe("cityBuild", () => {
  it("makes the CitySetBuild command for the city and the item", () => {
    expect(cityBuild(4, "test:unit/spearman")).toEqual({ t: "CitySetBuild", city: 4, item: "test:unit/spearman" });
  });

  it("makes CityCancelBuild and CitySwapBuild commands for the city ()", () => {
    expect(cityCancelBuild(4)).toEqual({ t: "CityCancelBuild", city: 4 });
    expect(citySwapBuild(4)).toEqual({ t: "CitySwapBuild", city: 4 });
  });
});
