import { groupOf, HIGH_LIMIT } from "../high/limits";

/** Most triangles of a very-high model: 8x the high-detail limit. */
export const VERY_HIGH_LIMIT = {
  troop: HIGH_LIMIT.troop * 8,
  four: HIGH_LIMIT.four * 8,
  pair: HIGH_LIMIT.pair * 8,
  single: HIGH_LIMIT.single * 8,
} as const;

export { groupOf };
