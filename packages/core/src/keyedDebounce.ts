/* keyedDebounce.ts - RUKUS Robotic Extensions
 * Runs work once per key after a quiet period: typing in one document redraws that document only, once.
 * Created 2026-12-11 | Modified 2026-12-11
 * Updates: 2026-12-11 Samuel Martinez - first version, for the TP decorations and the flowchart (D18)
 * Known issues: none
 */

/** One timer per key; a new schedule for a key restarts its timer, other keys are untouched. */
export class KeyedDebounce<K> {
  private readonly timers = new Map<K, ReturnType<typeof setTimeout>>();

  constructor(private readonly ms: number, private readonly run: (key: K) => void) {}

  schedule(key: K): void {
    const t = this.timers.get(key);
    if (t) clearTimeout(t);
    this.timers.set(key, setTimeout(() => { this.timers.delete(key); this.run(key); }, this.ms));
  }

  /** how many keys are waiting */
  get pending(): number { return this.timers.size; }

  dispose(): void {
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
  }
}
