/**
 * The problems of one call: every one counted, the first
 * {@link MEANINGS_MAX_PROBLEMS} kept as sentences, and one last sentence that
 * counts the rest, so a refusal stays readable however bad the table is.
 */

/** The most problem sentences a refusal lists before it counts the rest. */
export const MEANINGS_MAX_PROBLEMS = 50;

export class Problems {
  #count = 0;
  readonly #kept: string[] = [];

  /** How many problems were found, listed or not. */
  get count(): number {
    return this.#count;
  }

  add(sentence: string): void {
    this.#count++;
    if (this.#kept.length < MEANINGS_MAX_PROBLEMS) this.#kept.push(sentence);
  }

  /** The sentences, frozen: the first {@link MEANINGS_MAX_PROBLEMS}, then one that counts the rest. */
  sentences(): readonly string[] {
    const rest = this.#count - this.#kept.length;
    return Object.freeze(rest === 0 ? [...this.#kept] : [...this.#kept, `and ${String(rest)} more problems, not listed (${String(this.#count)} in all)`]);
  }
}
