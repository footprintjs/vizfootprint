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
