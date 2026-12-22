/** Pixels one axis-title character occupies (`.vzf-axis-label`, the advance `AxisLabel` sizes its box by). */
export const AXIS_LABEL_CHAR_PX = 7;

/**
 * The characters a reader sees in `text`: its grapheme clusters where the
 * platform can segment text (`Intl.Segmenter` — an emoji with its modifiers,
 * a letter with its combining marks, one character each), its code points
 * otherwise. Never a lone half of a surrogate pair.
 */
export const charactersOf = (text: string): readonly string[] => Array.from(eachCharacter(text));

/** {@link charactersOf}, one at a time, so a cut of a long text reads only what it draws. */
function* eachCharacter(text: string): Generator<string> {
  if (typeof Intl.Segmenter !== 'function') return yield* text;
  for (const { segment } of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)) yield segment;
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
 *
 * Every character takes one `charPx`, unless `columnsFor` says how many it takes. `characters` may hand over
 * several as one that is never cut: wider than two, it is not drawn at all when it does not fit.
 */
export function clipToWidth(text: string, width: number, charPx: number, columnsFor: (character: string) => number = oneColumn, characters: Iterable<string> = eachCharacter(text)): { readonly text: string; readonly clipped: boolean } {
  const max = Math.max(1, Math.floor(width / charPx));
  // a text no longer in UTF-16 units than the room has no more characters than that either
  if (columnsFor === oneColumn && text.length <= max) return { text, clipped: false };
  const room = Math.max(1, max - 1);
  let head = '';
  let cut: string | undefined;
  let seen = 0;
  let open = 0;
  for (const c of characters) {
    if (isIsolateMark(c)) {
      if (c !== POP_ISOLATE) open += 1;
      else if (open > 0) open -= 1;
    } else {
      const columns = columnsFor(c);
      if ((seen > 0 || columns > 2) && seen + columns > room) cut ??= head + POP_ISOLATE.repeat(open);
      seen += columns;
    }
    if (seen > max) return { text: `${cut ?? head + c + POP_ISOLATE.repeat(open)}…`, clipped: true };
    head += c;
  }
  return { text, clipped: false };
}

const oneColumn = (): number => 1;

/**
 * The first letters of the characters a fixed-width font draws in one column: Latin, Greek, Cyrillic, Armenian,
 * Hebrew, Arabic, Thai, Lao, Georgian, and the punctuation and signs up to U+2BFF but the circled numbers.
 */
const ONE_COLUMN = /^[\0-\u06FF\u0E00-\u0EFF\u10A0-\u10FF\u1E00-\u245F\u2500-\u2BFF]/;
/** An emoji, also one made of a sign and the mark that asks for its picture. */
const EMOJI = /\p{Emoji_Presentation}|\uFE0F/u;

/**
 * How many columns of a fixed-width font one character takes. Any other script and every emoji take two: a
 * browser draws them from another font, up to one em wide, where a column is 0.6 em.
 */
export const columnsOfCharacter = (character: string): number => (ONE_COLUMN.test(character) && !EMOJI.test(character) ? 1 : 2);

/** How many columns a line takes. A direction isolate takes none. */
export function columnsOf(line: string): number {
  let columns = 0;
  for (const c of eachCharacter(line)) columns += isIsolateMark(c) ? 0 : columnsOfCharacter(c);
  return columns;
}

/** Where a line may break: any white space but the two spaces that hold words together. */
const BREAK = /[^\S\u00A0\u202F]+/;

/**
 * Write `text` on up to `most` lines of `width` pixels, broken between words. A word longer than a line starts a
 * line of its own and goes on in the next. What the last line cannot hold is cut by {@link clipToWidth}. Room is
 * counted by {@link columnsOfCharacter}, so nothing is measured. A blank text has no lines.
 *
 * What `whole` matches (a pattern with the flag `g`) is one unbreakable piece, its spaces included. A piece that
 * is wider than a line, or that the cut falls in, is left out from its start: the text ends there, in an ellipsis.
 */
export function linesToWidth(text: string, width: number, charPx: number, most: number, whole?: RegExp): { readonly lines: readonly string[]; readonly clipped: boolean } {
  const max = Math.max(3, Math.floor(width / charPx)); // room for the widest character and the ellipsis
  let spaced = text.split(BREAK).filter((word) => word !== '').join(' ');
  if (whole) spaced = spaced.replace(whole, (piece) => piece.replaceAll(' ', '\u00A0'));
  const words = spaced === '' ? [] : spaced.split(' ');
  const lines: string[] = [];
  let at = 0;
  while (at < words.length && lines.length < most - 1) {
    let { text: line, columns } = headOf(words[at]!, max, whole);
    if (columns === 0 && line !== words[at]) break; // a piece no line can hold
    if (line !== words[at]) words[at] = words[at]!.slice(line.length);
    else {
      for (at += 1; at < words.length; at += 1) {
        const next = headOf(words[at]!, max - columns - 1, whole);
        if (next.text !== words[at]) break;
        line += ` ${next.text}`;
        columns += 1 + next.columns;
      }
    }
    lines.push(line);
  }
  if (at === words.length) return { lines, clipped: false };
  const rest = words.slice(at).join(' ');
  const last = clipToWidth(rest, max, 1, columnsOf, eachPiece(rest, whole));
  return { lines: [...lines, last.text], clipped: last.clipped };
}

/** The characters of a text, but each match of `whole` as one. */
function* eachPiece(text: string, whole: RegExp | undefined): Generator<string> {
  let from = 0;
  for (const { 0: piece, index } of whole ? text.matchAll(whole) : []) {
    yield* eachCharacter(text.slice(from, index));
    yield piece;
    from = index + piece.length;
  }
  yield* eachCharacter(text.slice(from));
}

/** As much of a word as `max` columns hold, and the columns it takes. */
function headOf(word: string, max: number, whole: RegExp | undefined): { readonly text: string; readonly columns: number } {
  let text = '';
  let columns = 0;
  for (const piece of eachPiece(word, whole)) {
    const more = columnsOf(piece);
    if (columns + more > max) break;
    text += piece;
    columns += more;
  }
  return { text, columns };
}

/** POP DIRECTIONAL ISOLATE, U+2069: the end of an isolate. */
const POP_ISOLATE = String.fromCharCode(0x2069);

/** The direction isolates, U+2066 to U+2069 (three openers and their pop): marks that draw as nothing. */
function isIsolateMark(character: string): boolean {
  const code = character.length === 1 ? character.charCodeAt(0) : 0;
  return code >= 0x2066 && code <= 0x2069;
}
