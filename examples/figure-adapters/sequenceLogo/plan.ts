/**
 * WHAT A SEQUENCE LOGO DRAWS, as data: one column per position, its letters
 * stacked by information content, and a sentence for every position it does
 * not draw. The adapter's drawing, its words and its warnings all read this one
 * plan, so they can never disagree.
 *
 * The convention is WebLogo's and logomaker's: a position's height is its
 * information content in bits, log2(N) - H, where N is the size of the
 * alphabet and H = -sum(p log2 p) is the entropy of its letter frequencies;
 * each letter's share of that height is its frequency; the letters are stacked
 * with the most frequent on top. No small-sample correction is made: the rows
 * carry frequencies, not counts. Frequencies that sum to 1 within
 * {@link SUM_TOLERANCE} are first divided by their sum, so a rounded row is
 * drawn as the distribution it rounds and no stack rises above log2(N).
 */

/** A spec the adapter's `check` accepted: the letters, the row fields it reads, and each letter's colour. */
export interface LogoSpec {
  readonly alphabet: readonly string[];
  readonly frequenciesField: string;
  readonly idField: string;
  readonly colors: Readonly<Record<string, string>>;
}

/** One letter in a column: its frequency and its height in bits. */
export interface LogoLetter {
  readonly letter: string;
  readonly frequency: number;
  readonly bits: number;
}

/** One position: its letters bottom to top and its height in bits, or why it is not drawn. */
export type LogoColumn =
  | { readonly position: number; readonly id?: string; readonly letters: readonly LogoLetter[]; readonly bits: number }
  | { readonly position: number; readonly gap: string }
  | { readonly position: number; readonly refused: string };

export interface LogoPlan {
  /** Every position from the first to the last, in order, gaps included. */
  readonly columns: readonly LogoColumn[];
  /** The sentences for the frame's warning list: a gap, a position not drawn, a row with no position. */
  readonly warnings: readonly string[];
  /** The tallest a column can be: log2 of the alphabet's size. */
  readonly maxBits: number;
}

/** How far a position's frequencies may sum from 1 and still be drawn. */
export const SUM_TOLERANCE = 0.01;

const isObject = (value: unknown): value is Readonly<Record<string, unknown>> => typeof value === 'object' && value !== null && !Array.isArray(value);
const listed = (letters: readonly string[]): string => letters.join(', ');

/** One row's column: its letters, or the sentence that refuses it. */
function columnOf(position: number, row: Readonly<Record<string, unknown>>, spec: LogoSpec): LogoColumn {
  const frequencies = row[spec.frequenciesField];
  if (frequencies === undefined || frequencies === null) return { position, gap: `position ${String(position)} has no frequencies: a gap, drawn empty.` };
  if (!isObject(frequencies)) return { position, refused: `position ${String(position)} is not drawn: its "${spec.frequenciesField}" is not an object of letter frequencies.` };
  const outside = Object.keys(frequencies).filter((letter) => !spec.alphabet.includes(letter));
  if (outside.length > 0) return { position, refused: `position ${String(position)} is not drawn: it holds ${listed(outside.map((letter) => `"${letter}"`))}, outside the alphabet ${listed(spec.alphabet)}.` };
  const values = spec.alphabet.map((letter) => frequencies[letter] ?? 0);
  if (!values.every((value) => typeof value === 'number' && Number.isFinite(value) && value >= 0)) return { position, refused: `position ${String(position)} is not drawn: a frequency is not a number from 0 up.` };
  const sum = (values as number[]).reduce((total, value) => total + value, 0);
  if (Math.abs(sum - 1) > SUM_TOLERANCE) return { position, refused: `position ${String(position)} is not drawn: its frequencies sum to ${String(Math.round(sum * 1000) / 1000)}, not 1.` };
  // a row within the tolerance is the distribution it rounds: its shares sum to 1, so its entropy is at least 0 and no stack passes log2(N)
  const shares = (values as number[]).map((value) => value / sum);
  const entropy = shares.reduce((h, p) => (p > 0 ? h - p * Math.log2(p) : h), 0);
  const bits = Math.max(0, Math.log2(spec.alphabet.length) - entropy);
  const letters = spec.alphabet
    .map((letter, i) => ({ letter, frequency: shares[i]!, bits: shares[i]! * bits }))
    .filter((one) => one.frequency > 0)
    // the most frequent on top: smallest first, from the bottom; a tie keeps the alphabet's order
    .sort((a, b) => a.frequency - b.frequency);
  const id = row[spec.idField];
  return { position, ...(typeof id === 'string' ? { id } : {}), letters, bits };
}

/**
 * THE PLAN for these rows. A row's position is a whole number in the column
 * bound on `x`; a row without one is said and not drawn. A position with no
 * row between the first and the last, or with no frequencies, is a gap: drawn
 * empty and said. A position whose frequencies do not sum to 1 (within
 * {@link SUM_TOLERANCE}) or hold a letter outside the alphabet is refused in
 * words and not drawn. A second row for a position is said; the first draws.
 */
export function logoPlan(rows: readonly Readonly<Record<string, unknown>>[], encodings: Readonly<Record<string, string>>, spec: LogoSpec): LogoPlan {
  const field = encodings['x'];
  const warnings: string[] = [];
  const byPosition = new Map<number, LogoColumn>();
  rows.forEach((row, i) => {
    const position = field === undefined ? undefined : row[field];
    if (typeof position !== 'number' || !Number.isInteger(position)) {
      warnings.push(field === undefined ? 'the logo binds no x: bind its position column on x.' : `row ${String(i + 1)} is not drawn: its "${field}" is not a whole-number position.`);
      return;
    }
    if (byPosition.has(position)) warnings.push(`position ${String(position)} has a second row, which is not drawn.`);
    else byPosition.set(position, columnOf(position, row, spec));
  });
  const positions = [...byPosition.keys()].sort((a, b) => a - b);
  const columns: LogoColumn[] = [];
  for (let position = positions[0] ?? 1; position <= (positions[positions.length - 1] ?? 0); position += 1) {
    const column = byPosition.get(position) ?? { position, gap: `position ${String(position)} has no row: a gap, drawn empty.` };
    if ('gap' in column) warnings.push(column.gap);
    if ('refused' in column) warnings.push(column.refused);
    columns.push(column);
  }
  return { columns, warnings, maxBits: Math.log2(spec.alphabet.length) };
}

/** A height in bits, as words read it: two decimals. */
export const bitsWords = (bits: number): string => `${bits.toFixed(2)} bits`;

/** The plan in words, position by position: the letter on top (or the letters tied there) and how high, a gap, or not drawn. */
export function logoWords(plan: LogoPlan, spec: LogoSpec): string {
  const head = `a sequence logo over ${listed(spec.alphabet)} (at most ${bitsWords(plan.maxBits)})`;
  if (plan.columns.length === 0) return `${head}, with no position to draw`;
  const each = plan.columns.map((column) => {
    if ('gap' in column) return `position ${String(column.position)} a gap`;
    if ('refused' in column) return `position ${String(column.position)} not drawn`;
    // frequencies that sum to 1 leave at least one letter above zero; letters tied at the top are named together
    const most = column.letters[column.letters.length - 1]!.frequency;
    const tied = column.letters.filter((one) => one.frequency === most).map((one) => one.letter);
    const top = tied.length === 1 ? `${tied[0]!} on top` : `${tied.slice(0, -1).join(', ')} and ${tied[tied.length - 1]!} tied`;
    return `position ${String(column.position)} ${top}, ${bitsWords(column.bits)}`;
  });
  return `${head}: ${each.join('; ')}`;
}
