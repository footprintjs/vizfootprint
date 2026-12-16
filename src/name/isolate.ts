/**
 * WORDS SET AMONG OTHER WORDS KEEP THEIR OWN DIRECTION — one owner, asked
 * where a person's words are joined to other text (a column's label and its
 * unit, `../encoding/columnTitle.ts`; a number and its unit,
 * `../encoding/amount.ts`).
 *
 * A right-to-left word or a hidden direction control (U+202E, U+2067 …) in a
 * label can turn the text after it round: `Mass`, then a RIGHT-TO-LEFT OVERRIDE, then
 * ` (kg)` can print the unit reversed.
 * Unicode's bidirectional algorithm (UAX #9) recommends wrapping
 * text of unknown direction that is inserted into other text in an ISOLATE:
 * FIRST STRONG ISOLATE (U+2068) before it and POP DIRECTIONAL ISOLATE (U+2069)
 * after it — what HTML's `<bdi>` does. The closing PDI also ends every
 * embedding or override the words opened (UAX #9, rule X6a), so nothing they
 * hold reaches past them.
 *
 * Two steps keep the isolate whole. A PDI in the words that closes nothing of
 * theirs is dropped (it would close the isolate early and let what follows
 * leak out), and an isolate the words open and never close is closed before
 * the wrapper's own PDI (else the wrapper's PDI would close it instead). Both
 * are invisible characters, so what a reader sees is unchanged.
 *
 * Words with no right-to-left letter and no direction control are returned AS
 * THEY ARE, byte for byte: there is nothing to isolate, and a plain title, an
 * accessible name built from it and every test that pins it stay the same.
 * The isolate characters are default-ignorable format characters: they draw
 * as nothing, and a screen reader does not speak them.
 */

const FSI = '\u2068';
const PDI = '\u2069';
/** The three isolate initiators: LEFT-TO-RIGHT, RIGHT-TO-LEFT and FIRST STRONG ISOLATE. */
const OPENS = new Set(['\u2066', '\u2067', FSI]);

/**
 * What can turn text round: a direction control (`Bidi_Control`: the marks
 * U+200E, U+200F, U+061C, the embeddings and overrides U+202A–U+202E and the
 * isolates U+2066–U+2069), or a character of a block Unicode keeps for
 * right-to-left scripts (the default right-to-left ranges of
 * DerivedBidiClass.txt: Hebrew to Arabic Extended, the Hebrew and Arabic
 * presentation forms, and the two supplementary right-to-left areas). The
 * Arabic presentation forms end at U+FEFC: U+FEFF, the byte order mark a CSV
 * header may begin with, turns nothing and is not isolated. A block
 * also holds a few marks and unassigned points: they are isolated too, which
 * costs two invisible characters and never a wrong order.
 */
const TURNS = /[\p{Bidi_Control}\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC\u{10800}-\u{10FFF}\u{1E800}-\u{1EFFF}]/u;

/** The words between FSI and PDI: a PDI that closes nothing of theirs dropped, an isolate they leave open closed. */
function balanced(words: string): string {
  let open = 0;
  let out = '';
  for (const character of words) {
    if (OPENS.has(character)) open += 1;
    else if (character === PDI) {
      if (open === 0) continue;
      open -= 1;
    }
    out += character;
  }
  return out + PDI.repeat(open);
}

/** `words` wrapped in a first-strong isolate when they could turn the text around them; otherwise `words` unchanged. */
export function isolate(words: string): string {
  return TURNS.test(words) ? `${FSI}${balanced(words)}${PDI}` : words;
}
