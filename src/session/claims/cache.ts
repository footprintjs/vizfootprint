/**
 * Counts read at a position, kept by everything that decides them: the
 * measure, the table, the commit, the extent and the table's data version now.
 * Bounded: past {@link CACHED_COUNTS} entries the one read longest ago goes.
 */
export const CACHED_COUNTS = 256;

export class CountCache {
  readonly #entries = new Map<string, number>();

  static key(measure: string, table: string, commitId: string, extent: number | undefined, version: string | undefined): string {
    return [measure, table, commitId, extent ?? '', version ?? ''].join('\u0000');
  }

  get(key: string): number | undefined {
    const value = this.#entries.get(key);
    if (value !== undefined) {
      this.#entries.delete(key); // read again: now the newest
      this.#entries.set(key, value);
    }
    return value;
  }

  set(key: string, value: number): void {
    this.#entries.set(key, value);
    if (this.#entries.size > CACHED_COUNTS) this.#entries.delete(this.#entries.keys().next().value!);
  }

  get size(): number {
    return this.#entries.size;
  }
}
