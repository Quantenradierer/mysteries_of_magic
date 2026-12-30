// Which battlefield prop (a tree, a rock, a bone pile) stands on a cell, and which ground tile it
// gets. Both are pure functions of the cell and the terrain, so a battle always looks the same and
// the props never touch a rule: they are scenery only, on cells the page has not claimed.

const PROPS: Readonly<Record<string, readonly string[]>> = {
  desert: ["cactus", "bones", "rock"],
  forest: ["tree", "pine", "bush", "tree"],
  grassland: ["tree", "bush", "flowers", "flowers"],
  hills: ["rock", "bush", "tree"],
  mountains: ["boulder", "rock", "pine"],
  ocean: [],
  river: ["reeds", "reeds", "rock"],
  shore: ["reeds", "rock", "bones"],
  swamp: ["reeds", "dead-tree", "pool", "reeds"],
  tundra: ["ice", "pine", "dead-tree", "boulder"],
  volcano: ["lava", "rock", "boulder", "dead-tree"],
};

/** How many cells in a hundred carry a prop. */
export const PROP_DENSITY = 14;

function cellHash(x: number, y: number): number {
  let h = (Math.imul(x + 1, 0x9e3779b1) ^ Math.imul(y + 1, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  return (h ^ (h >>> 12)) >>> 0;
}

/** The skin key of the prop on cell (x, y) of `terrain`, or undefined for bare ground. */
export function propKeyFor(terrain: string | undefined, x: number, y: number): string | undefined {
  const list = terrain === undefined ? undefined : PROPS[terrain];
  if (!list || list.length === 0) return undefined;
  const h = cellHash(x, y);
  if (h % 100 >= PROP_DENSITY) return undefined;
  return `battle/prop/${list[(h >>> 8) % list.length]}`;
}

/** The skin key of the ground tile of cell (x, y): the plain tile or its variant. */
export function groundKeyFor(terrain: string | undefined, x: number, y: number): string | undefined {
  if (terrain === undefined) return undefined;
  return `battle/${terrain}/${cellHash(y, x) % 3 === 0 ? "alt" : "tile"}`;
}
