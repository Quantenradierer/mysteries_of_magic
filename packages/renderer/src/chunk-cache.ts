// Which chunk textures a view needs and which to drop (T-117a; architecture §9, §14). A large map
// (2 × 240 × 160 is 150 chunks a plane) never gets a texture per chunk: only the chunks in (and one
// chunk around) the view are drawn, a changed chunk outside the view waits until it comes into view,
// and a budget caps the textures kept, dropping the ones used longest ago. Pure, so the tests need no
// canvas.

/**
 * Chunk textures kept at most. A chunk is 16 × 16 tiles, so one texture is 2.4 MB at 48 px tiles and
 * 9.4 MB at 96 px (high-DPI). A 4K view at 48 px shows about 6 × 4 chunks, 8 × 6 with the margin
 * ring, so 64 keeps the view plus the other plane's recent chunks. Worst case: 64 × 2.4 = 151 MB
 * at 48 px, 64 × 9.4 = 604 MB at 96 px (the old 96 would have been 906 MB).
 */
export const TEXTURE_BUDGET = 64;

export interface CachePlan {
  /** Chunks to (re)draw, in the order wanted. */
  draw: string[];
  /** Chunks whose texture to destroy. */
  evict: string[];
}

export class ChunkCache {
  /** The tick of each kept chunk's last use. */
  private readonly used = new Map<string, number>();
  /** Chunks whose tiles changed since their texture was drawn. */
  private readonly stale = new Set<string>();
  private tick = 0;

  constructor(readonly budget: number = TEXTURE_BUDGET) {}

  /** Marks chunks whose tiles changed: each is redrawn the next time it is wanted. */
  markDirty(keys: readonly string[]): void {
    for (const key of keys) this.stale.add(key);
  }

  /**
   * What drawing `wanted` (the chunks in view, in drawing order) takes: the chunks with no texture or
   * a stale one, and the least recently used textures to drop so that at most `budget` are kept. The
   * chunks wanted are never dropped, even when they alone exceed the budget. Apply the plan with
   * `commit`.
   */
  plan(wanted: readonly string[]): CachePlan {
    this.tick += 1;
    const want = new Set(wanted);
    const draw = wanted.filter((key, i) => wanted.indexOf(key) === i && (!this.used.has(key) || this.stale.has(key)));
    const kept = new Set(this.used.keys());
    for (const key of draw) kept.add(key);
    const evict: string[] = [];
    if (kept.size > this.budget) {
      const idle = [...kept].filter((key) => !want.has(key)).sort((a, b) => (this.used.get(a) ?? 0) - (this.used.get(b) ?? 0) || a.localeCompare(b));
      for (const key of idle) {
        if (kept.size - evict.length <= this.budget) break;
        evict.push(key);
      }
    }
    return { draw, evict };
  }

  /** Records that `plan`'s chunks were drawn and dropped, and that every wanted chunk was used now. */
  commit(plan: CachePlan, wanted: readonly string[]): void {
    for (const key of plan.evict) {
      this.used.delete(key);
      this.stale.delete(key);
    }
    for (const key of plan.draw) this.stale.delete(key);
    for (const key of wanted) if (this.used.has(key) || plan.draw.includes(key)) this.used.set(key, this.tick);
  }

  /** The chunks that have a texture. */
  kept(): number {
    return this.used.size;
  }

  has(key: string): boolean {
    return this.used.has(key);
  }
}
