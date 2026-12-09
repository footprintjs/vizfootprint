/**
 * WORDS A READER CAN SEE — one owner of the rule, asked wherever a definition
 * carries words that must be read: a picture's `alt` and `source`
 * (`../def/pictures.ts`), a note's text (`../def/notes.ts`).
 *
 * A character a reader can SEE: not white space or a separator (`\s`, `Z*`),
 * not a control (`Cc`, NUL included), not a format character (`Cf`, such as a
 * zero-width space or a direction mark), not half of a surrogate pair (`Cs`),
 * not a mark (`M`, which only changes the character before it), not a
 * character Unicode says a renderer may draw as nothing
 * (`Default_Ignorable_Code_Point`: variation selectors, Hangul fillers), and
 * not the blank braille pattern U+2800, which draws as an empty cell. The
 * same classes decide what a NAME may hold ({@link nameProblem}).
 */
/** White space and separators (`\s`, `Z*`). */
const WHITE = String.raw`\s\p{Z}`;
/** What a reader cannot see and that is not white space: `Cc`, `Cf`, `Cs`, `Default_Ignorable_Code_Point`, U+2800. */
const UNSEEN = String.raw`\p{Cc}\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}⠀`;
const VISIBLE = new RegExp(`[^${WHITE}${UNSEEN}\\p{M}]`, 'u');

/** Words for a reader: a string with at least one visible character. Words of only invisible characters are no words. */
export const visible = (v: unknown): v is string => typeof v === 'string' && VISIBLE.test(v);

/** The longest name a reader is asked to tell apart, in characters (code points). */
export const NAME_MAX_CHARACTERS = 128;

/** A character no name holds: one a reader cannot see ({@link UNSEEN}), or a line or paragraph separator (`Zl`, `Zp`). */
const NOT_IN_A_NAME = new RegExp(`[${UNSEEN}\\p{Zl}\\p{Zp}]`, 'u');
/** White space other than U+0020, the one space a name holds. */
const OTHER_WHITE = new RegExp(`(?! )[${WHITE}]`, 'u');
const EDGE_WHITE = new RegExp(`^[${WHITE}]|[${WHITE}]$`, 'u');

const codePoint = (character: string): string => `U+${character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`;

/**
 * A NAME a reader will see on a chart, a column header or a legend: 1 to
 * {@link NAME_MAX_CHARACTERS} characters (code points, so a name in any
 * script has the same room) with at least one a reader can see ({@link visible});
 * no character a reader cannot see (a control, a format character, half a
 * surrogate pair, one a renderer may draw as nothing, the blank braille
 * pattern U+2800) and no line or paragraph separator; no white space but
 * U+0020, never two in a row, and none at the start or the end. Combining
 * marks stand: many scripts need them, and an accent is part of a name's
 * spelling. Answers what is wrong with it, in words, or `undefined` for a
 * name that may stand. Letters of another script that look the same (a
 * Cyrillic `о` for a Latin `o`) are not caught here.
 */
export function nameProblem(name: string): string | undefined {
  const characters = [...name].length;
  if (characters === 0) return 'is empty';
  if (characters > NAME_MAX_CHARACTERS) return `is ${String(characters)} characters long — a name is at most ${String(NAME_MAX_CHARACTERS)}`;
  const unseen = NOT_IN_A_NAME.exec(name);
  if (unseen !== null) return `holds the character ${codePoint(unseen[0])}, which a reader cannot see or which breaks a line — a name holds none`;
  const white = OTHER_WHITE.exec(name);
  if (white !== null) return `holds the white space ${codePoint(white[0])} — the one space a name holds is U+0020`;
  if (EDGE_WHITE.test(name)) return 'begins or ends with a space — a reader cannot see where it begins or ends';
  if (name.includes('  ')) return 'holds two spaces in a row — a reader cannot count them';
  if (!visible(name)) return 'has no character a reader can see';
  return undefined;
}

/** Characters a renderer may draw as nothing (the blank braille pattern too), format characters and white space: gone before two names are compared. */
const IGNORABLE = new RegExp(`[\\p{Default_Ignorable_Code_Point}\\p{Cf}⠀${WHITE}]`, 'gu');

/**
 * How a name READS: compatibility-normalised (NFKC, so a full-width `Ｈ` is `H`
 * and a ligature is its letters), case-folded (upper then lower, so `ß` reads
 * as `ss` and a final sigma as a sigma), with every character a renderer may
 * draw as nothing and all white space removed (so `host Score` reads as
 * `hostScore`). Two names that read alike look alike to a person reading a
 * chart, whatever bytes they are. An accent is part of the spelling
 * (`hostScoré` reads differently from `hostScore`), and letters of another
 * script that look the same are not folded together: a known limit.
 */
export function readsAs(name: string): string {
  const once = name.normalize('NFKC').replace(IGNORABLE, '');
  return once.toUpperCase().toLowerCase().normalize('NFKC').replace(IGNORABLE, '');
}
