/** What makes a word longer, in any language. */
const LETTER = '[\\p{L}\\p{N}_]';

/** THE COLUMNS THAT A PAGE KEEPS FROM ASSISTANTS, by name. In whatever case, as a database reads `PAY` and `pay` as one. */
export class HiddenNames {
  readonly #names: ReadonlySet<string>;
  readonly #inText: readonly RegExp[];

  constructor(names: readonly string[]) {
    if (!Array.isArray(names) || !names.every((name) => typeof name === 'string' && name !== '')) throw new TypeError('`hidden` takes the names of columns, such as ["salary"].');
    this.#names = new Set(names.map((name) => name.toLowerCase()));
    this.#inText = names.map((name) => new RegExp(`(?<!${LETTER})${name.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&')}(?!${LETTER})`, 'iu'));
  }

  /** Whether this is one of the names, or a list with one in it. */
  has(value: unknown): boolean {
    return Array.isArray(value) ? value.some((each) => this.has(each)) : typeof value === 'string' && this.#names.has(value.toLowerCase());
  }

  /** Whether one of them stands as a word in a text, such as a formula. */
  isIn(text: string): boolean {
    return this.#inText.some((name) => name.test(text));
  }
}
