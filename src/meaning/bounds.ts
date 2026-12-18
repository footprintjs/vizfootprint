/**
 * The bounds of the meaning table and the shared rule for its words. Every
 * number here is stated in `./README.md`.
 */
import { visible } from '../name/visible.js';

/** The longest `means`, in characters (code points) after trimming. */
export const MEANING_MAX_CHARACTERS = 300;
/** The most phrases one row holds. */
export const PHRASES_MAX = 8;
/** The longest phrase, in characters (code points) after trimming. */
export const PHRASE_MAX_CHARACTERS = 80;
/**
 * The most rows a table holds. A longer table is refused before any row is
 * read, so reading a table costs at most this many rows.
 */
export const MEANINGS_MAX_ROWS = 1000;

/**
 * A character a meaning or a phrase never holds: the classes a NAME refuses
 * (`../name/visible.ts · nameProblem`): a control (`Cc`, so every line break
 * and tab), a format character (`Cf`), half a surrogate pair (`Cs`), a
 * character a renderer may draw as nothing, the blank braille pattern U+2800,
 * and the line and paragraph separators (`Zl`, `Zp`). `./bounds.test.ts`
 * pins that this class and `nameProblem` refuse the same characters.
 */
const NOT_IN_WORDS = /[\p{Cc}\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}⠀\p{Zl}\p{Zp}]/u;

const codePoint = (character: string): string =>
  `U+${character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`;

/**
 * What is wrong with a meaning's or a phrase's words, or `undefined` when they
 * stand. One paragraph: no character of {@link NOT_IN_WORDS}, at least one
 * character a reader can see, and 1 to `max` characters after trimming.
 */
export function wordsProblem(text: string, max: number): string | undefined {
  const unseen = NOT_IN_WORDS.exec(text);
  if (unseen !== null) {
    return `holds the character ${codePoint(unseen[0])}, which breaks a line or which a reader cannot see — it is one paragraph of plain words`;
  }
  if (!visible(text)) return 'is blank';
  const characters = [...text.trim()].length;
  if (characters > max) return `is ${String(characters)} characters long — at most ${String(max)}`;
  return undefined;
}
