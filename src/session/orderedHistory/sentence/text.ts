/**
 * TEXT FROM OUTSIDE, ONCE — the one place this folder turns a piece of text it
 * did not write (a value, a column name, a label, a formula, a receipt's names
 * and values, a view id) into words.
 *
 * Every piece is cut by the one bound (`../../../prose/quoted.ts` · `clipped`:
 * the first 60 UTF-16 units, then how long it was) and passed through the
 * caller's {@link Text} strategy exactly once — the chip's (as given, for React
 * to escape), the sentence's (escaped for a reader or a model), or a host's own
 * (HTML-escaped, say). The cut note is the library's own words and is never
 * escaped. A name (a view's label) is the same text between quotation marks.
 */
import { clipped } from '../../../prose/quoted.js';
import type { Text } from './commitWords.js';

export interface Words {
  /** Outside text, cut and escaped. */
  readonly say: Text;
  /** Outside text that is a name, cut, escaped and quoted: `"Price by region"`. */
  readonly name: Text;
}

/** The words of outside text under one strategy. */
export function wordsFor(strategy: Text): Words {
  return {
    say: (text) => {
      const { shown, note } = clipped(text);
      return `${strategy(shown)}${note}`;
    },
    name: (text) => {
      const { shown, note } = clipped(text);
      return `"${strategy(shown)}"${note}`;
    },
  };
}
