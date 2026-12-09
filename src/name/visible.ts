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
 * not the blank braille pattern U+2800, which draws as an empty cell.
 */
const VISIBLE = /[^\s\p{Z}\p{Cc}\p{Cf}\p{Cs}\p{M}\p{Default_Ignorable_Code_Point}⠀]/u;

/** Words for a reader: a string with at least one visible character. Words of only invisible characters are no words. */
export const visible = (v: unknown): v is string => typeof v === 'string' && VISIBLE.test(v);

/** The longest name a reader is asked to tell apart, in characters (code points). */
export const NAME_MAX_CHARACTERS = 128;

/** What a NAME may not hold: a control (`Cc`), a format character (`Cf`), half a surrogate pair (`Cs`), a line or paragraph separator (`Zl`, `Zp`). */
const NOT_IN_A_NAME = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u;

/**
 * A NAME a reader will see on a chart, a column header or a legend: 1 to
 * {@link NAME_MAX_CHARACTERS} characters, none of them one that draws as
 * nothing or breaks a line. Answers what is wrong with it, in words, or
 * `undefined` for a name that may stand. Counted in characters, so a name in
 * any script has the same room.
 */
export function nameProblem(name: string): string | undefined {
  const characters = [...name].length;
  if (characters === 0) return 'is empty';
  if (characters > NAME_MAX_CHARACTERS) return `is ${String(characters)} characters long — a name is at most ${String(NAME_MAX_CHARACTERS)}`;
  const bad = NOT_IN_A_NAME.exec(name);
  if (bad !== null) return `holds the character U+${bad[0].codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}, which a reader cannot see or which breaks a line — a name holds none`;
  return undefined;
}

/** Characters a renderer may draw as nothing, and format characters: gone before two names are compared. */
const IGNORABLE = /[\p{Default_Ignorable_Code_Point}\p{Cf}]/gu;

/**
 * How a name READS: compatibility-normalised (NFKC, so a full-width `Ｈ` is `H`
 * and a ligature is its letters), case-folded (upper then lower, so `ß` reads
 * as `ss` and a final sigma as a sigma), with every character a renderer may
 * draw as nothing removed. Two names that read alike look alike to a person
 * reading a chart, whatever bytes they are.
 */
export function readsAs(name: string): string {
  const once = name.normalize('NFKC').replace(IGNORABLE, '');
  return once.toUpperCase().toLowerCase().normalize('NFKC').replace(IGNORABLE, '');
}
