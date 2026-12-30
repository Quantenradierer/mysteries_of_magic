// Vitest: boundary types survive a MessagePack round trip with 64-bit integers as bigint (T-042).
import { decode, encode } from "@msgpack/msgpack";
import { describe, expect, it } from "vitest";
import type { HostMsg } from "./generated/HostMsg";
import type { SeatViewWire } from "./generated/SeatView";

const roundTrip = <T>(v: T): T => decode(encode(v), { useBigInt64: true }) as T;

describe("MessagePack boundary round trip", () => {
  it("keeps a seat view unchanged", () => {
    const view: SeatViewWire = { entities: [["Units", [1, 2], [0, 255]]], terrain: [[7, 3]] };
    expect(roundTrip(view)).toEqual(view);
  });

  it("keeps a host batch, including its seq and hash strings", () => {
    const msg: HostMsg = {
      seq: "18446744073709551615",
      events: [],
      patch: { ops: [{ Tile: { layer: "Terrain", index: 1, value: 2, prev: 0 } }] },
      hash: "00ff",
    };
    expect(roundTrip(msg)).toEqual(msg);
  });
});
