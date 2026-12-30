// Drawing precedence (spec docs/art/terrain.md section 4.1): a higher terrain draws its edge over a lower one.
export const DEFAULT_PRECEDENCE: Record<string, number> = {
  ocean: 0,
  shore: 1,
  swamp: 2,
  desert: 3,
  tundra: 4,
  grassland: 5,
  forest: 6,
  hills: 7,
  mountains: 8,
  volcano: 9,
};

export const isWater = (id: string): boolean => id === "ocean" || id === "shore";

export function precedence(id: string): number {
  return DEFAULT_PRECEDENCE[id] ?? 5;
}
