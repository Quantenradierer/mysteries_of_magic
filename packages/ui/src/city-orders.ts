// The city panel's command (T-044a): the build picker sends `CitySetBuild` through the client-sdk
// builder. The core checks the owner and the catalogue; the panel only sends it.
import { builders, type Command } from "client-sdk";

/** Sets what a city builds next. `item` is a build ID from the city's catalogue. */
export function cityBuild(city: number, item: string): Command {
  return builders.CitySetBuild({ city, item });
}

/** Replaces what a city builds after its build (UX-08); the core checks that each item can follow. */
export function cityQueue(city: number, items: string[]): Command {
  return builders.CitySetQueue({ city, items });
}

/** Cancels the city's current build; if a queue waits, its next buildable item starts (). */
export function cityCancelBuild(city: number): Command {
  return builders.CityCancelBuild({ city });
}

/** Swaps the city's current build with the first item in its queue (). */
export function citySwapBuild(city: number): Command {
  return builders.CitySwapBuild({ city });
}

/** Sets a city's farmers; the core keeps the minimum and refuses fewer (CTY-06). */
export function cityFarmers(city: number, farmers: number): Command {
  return builders.CitySetFarmers({ city, farmers });
}

/** Sells one building of a city (CTY-15). */
export function citySell(city: number, building: string): Command {
  return builders.CitySell({ city, building });
}

/** Buys a city's current build (CTY-13). */
export function cityBuy(city: number): Command {
  return builders.CityBuy({ city });
}

/** Ends an enchantment its caster cast (MAG-14). */
export function enchantmentCancel(enchantment: number): Command {
  return builders.EnchCancel({ enchantment });
}
