// The spoils of a won battle are told in the battle's own results window (UX-24). A tile whose
// treasure that window shows is marked here, so the page does not raise the separate treasure
// dialog for it a second time.

const covered = new Set<number>();

const keyOf = (x: number, y: number): number => x * 4096 + y;

/** The results window of the battle on this tile shows its treasure. */
export function coverSpoils(x: number, y: number): void {
  covered.add(keyOf(x, y));
}

/** Whether the battle window told the treasure of this tile; asking it takes the mark away. */
export function takeCoveredSpoils(x: number, y: number): boolean {
  return covered.delete(keyOf(x, y));
}
