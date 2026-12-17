/** Pixels one axis-title character occupies (`.vzf-axis-label`, the advance `AxisLabel` sizes its box by). */
export const AXIS_LABEL_CHAR_PX = 7;

/**
 * The characters a reader sees in `text`: its grapheme clusters where the
 * platform can segment text (`Intl.Segmenter` — an emoji with its modifiers,
 * a letter with its combining marks, one character each), its code points
 * otherwise. Never a lone half of a surrogate pair.
 */
export function charactersOf(text: string): readonly string[] {
  if (typeof Intl.Segmenter === 'function') return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text), (part) => part.segment);
  return Array.from(text);
}

/**
 * Cut `text` to what `width` pixels hold at `charPx` a character: whole when it
 * fits, otherwise its head and an ellipsis, never fewer than one character. The
 * one cut every label of a chart takes — a slanted tick's (`../charts/tickFit.ts` · `fitTick`) and an
 * axis title's (`AxisLabel`'s `room`) — with the whole text kept by the caller
 * in a `<title>`. It counts and cuts {@link charactersOf} the text, so a cut
 * never falls inside a character.
 *
 * DIRECTION ISOLATES (U+2066 to U+2069, which a column title wraps a
 * right-to-left part in, `vizfootprint/def` · `columnTitle`) take no room:
 * they draw as nothing, so they are not counted. A cut keeps every isolate the
 * head opened CLOSED: it adds the missing POP DIRECTIONAL ISOLATE before the
 * ellipsis, so an isolate cut open cannot swallow the ellipsis or anything
 * drawn after the words.
 */
export function clipToWidth(text: string, width: number, charPx: number): { readonly text: string; readonly clipped: boolean } {
  const max = Math.max(1, Math.floor(width / charPx));
  // a text no longer in UTF-16 units than the room has no more characters than that either
  if (text.length <= max) return { text, clipped: false };
  const characters = charactersOf(text);
  if (characters.filter((c) => !isIsolateMark(c)).length <= max) return { text, clipped: false };
  const room = Math.max(1, max - 1);
  let head = '';
  let seen = 0;
  let open = 0;
  for (const c of characters) {
    if (isIsolateMark(c)) {
      if (c !== POP_ISOLATE) open += 1;
      else if (open > 0) open -= 1;
    } else if (seen === room) break;
    else seen += 1;
    head += c;
  }
  return { text: `${head}${POP_ISOLATE.repeat(open)}…`, clipped: true };
}

/** POP DIRECTIONAL ISOLATE, U+2069: the end of an isolate. */
const POP_ISOLATE = String.fromCharCode(0x2069);

/** The direction isolates, U+2066 to U+2069 (three openers and their pop): marks that draw as nothing. */
function isIsolateMark(character: string): boolean {
  const code = character.length === 1 ? character.charCodeAt(0) : 0;
  return code >= 0x2066 && code <= 0x2069;
}
