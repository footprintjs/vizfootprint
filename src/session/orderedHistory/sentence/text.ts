/**
 * TEXT FROM OUTSIDE, ONCE — the one place this folder turns a piece of text it
 * did not write (a value, a column name, a label, a formula, a receipt's names
 * and values, a view id) into words.
 *
 * Every piece passes the caller's {@link Text} strategy exactly once: the
 * chip's (as given, for React to escape), the sentence's (escaped and cut for a
 * reader or a model, `unquoted`), or a host's own (HTML-escaped, say).
 *
 * Text the words said before labels and added columns existed (a value, a
 * column name, a layout order, an id) is said through the strategy alone, so a
 * chip reads it whole, as it always did: a cut that hid the end of an id or of
 * a layout order would be a loss. Text this folder only began to say with them
 * — a view's label, an added column's name and formula, a receipt's names and
 * values — is cut first by the one bound (`../../../prose/quoted.ts` ·
 * `clipped`: the first 60 units, then how long it was), on every door. The cut
 * note is the library's own words and is never escaped.
 */
import { clipped } from '../../../prose/quoted.js';
import { quote } from '../../../name/quote.js';
import { MEANING_MAX_CHARACTERS } from '../../../meaning/bounds.js';
import type { Text } from './commitWords.js';

export interface Words {
  /** Outside text the words said before, through the strategy alone. */
  readonly say: Text;
  /** New outside text (an added column's words), cut, then through the strategy. */
  readonly bounded: Text;
  /** A view's label: cut, through the strategy, and quoted — `"Price by region"`. */
  readonly name: Text;
}

/**
 * The app's declared meaning of an act (`./declared.ts`): cut at the meaning
 * table's own bound (`MEANING_MAX_CHARACTERS` characters, counted as the table
 * counts them, in code points), then escaped once and quoted by the library's
 * one `quote`, which also says how long a cut text was. A host lookup that
 * hands back a longer text still makes a bounded sentence.
 */
export function appWords(text: string): string {
  // the first MEANING_MAX_CHARACTERS code points span at most twice as many UTF-16 units
  const units = [...text.slice(0, 2 * MEANING_MAX_CHARACTERS)].slice(0, MEANING_MAX_CHARACTERS).join('').length;
  return quote(text, units);
}

/** The words of outside text under one strategy. */
export function wordsFor(strategy: Text): Words {
  return {
    say: strategy,
    bounded: (text) => {
      const { shown, note } = clipped(text);
      return `${strategy(shown)}${note}`;
    },
    name: (text) => {
      const { shown, note } = clipped(text);
      return `"${strategy(shown)}"${note}`;
    },
  };
}
