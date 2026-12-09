/**
 * tableNotes, on GENERATED tables, against an INDEPENDENT ORACLE.
 *
 * Each seed builds a table from column makers (empty, constant, few whole
 * numbers, fractions, long unique text, short categories, JSON text, joined
 * lists, respelled numbers, a copy of an earlier column), under names that
 * plant number families and last-part families among names that cannot form
 * one. The oracle answers every kind from scratch, the slow and obvious way:
 * its own cell key (`typeof` + JSON), its own missing rule, a whole-column
 * compare of every pair for identical cells, and the families the generator
 * planted. The library is right when the two agree on every note.
 */
import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../../fdr/rng.js';
import type { Row } from '../types.js';
import { tableNotes } from './tableNotes.js';
import { TABLE_NOTE_KINDS, type TableNote, type TableNoteKind } from './types.js';

const SEEDS = 300;

type Rand = () => number;
const int = (rand: Rand, lo: number, hi: number): number => lo + Math.floor(rand() * (hi - lo + 1));
const pick = <T,>(rand: Rand, list: readonly T[]): T => list[Math.floor(rand() * list.length)]!;
const letters = (rand: Rand, n: number): string => Array.from({ length: n }, () => pick(rand, [...'abcdefghijklmnopqrstuvwxyz'])).join('');

/** A cell maker per column kind; `i` is the row index, `missing` the chance of a null. */
type Maker = (rand: Rand, i: number) => unknown;
const MAKERS: Readonly<Record<string, (rand: Rand) => Maker>> = {
  empty: () => () => null,
  constant: (rand) => {
    const value = pick(rand, ['kg', 7, true, 'n/a']);
    return (r) => (r() < 0.2 ? null : value);
  },
  fewWhole: (rand) => {
    const k = int(rand, 2, 14);
    return (r) => (r() < 0.1 ? null : int(r, 0, k - 1));
  },
  fractions: () => (r) => int(r, 0, 1e6) + 0.5,
  longText: (rand) => {
    const repeat = rand() < 0.3;
    return (r, i) => (repeat && r() < 0.3 ? 'the same long sentence, repeated over and over again' : `a long sentence written for row ${String(i)} ${letters(r, 12)}`);
  },
  category: () => (r) => pick(r, ['north', 'south', 'east', 'west']),
  jsonText: () => (r) => (r() < 0.5 ? pick(r, ['[1,2]', '{"a":1}', ' [ ]', '[broken']) : letters(r, 4)),
  joined: () => (r) => (r() < 0.5 ? pick(r, ['a;b', 'a|b', 'a; b|c', 'a;', '|x', `${letters(r, 3)};${letters(r, 3)}`, `I said ${letters(r, 3)}; you said ${letters(r, 3)}`, 'red; light blue']) : letters(r, 4)),
  respelled: () => (r) => (r() < 0.1 ? null : pick(r, ['0', '0.0', '1', '1.50', '1.5', '2', '15e-1', '1234567890123456780', '1234567890123456781', '1e400', '2e400'])),
};
const MAKER_NAMES = Object.keys(MAKERS);

/** A generated table, with the families its names were planted with. */
interface Generated {
  readonly rows: readonly Row[];
  readonly names: readonly string[];
  readonly families: ReadonlyArray<{ readonly family: string; readonly columns: readonly string[] }>;
}

function generate(seed: number): Generated {
  const rand = mulberry32(seed);
  const names: string[] = [];
  const families: Array<{ family: string; columns: string[] }> = [];
  const used = new Set<string>();
  const fresh = (make: () => string): string => {
    for (;;) {
      const name = make();
      if (!used.has(name)) {
        used.add(name);
        return name;
      }
    }
  };
  // plain names: letters only, no digit, no separator — they can join no family
  for (let k = int(rand, 1, 6); k > 0; k--) names.push(fresh(() => letters(rand, int(rand, 5, 9))));
  if (rand() < 0.5) {
    // a number family: `<word><n><suffix>`, one digit run each
    const word = fresh(() => `n${letters(rand, 4)}`);
    const suffix = rand() < 0.5 ? '' : `_${letters(rand, 6)}`;
    const columns = [...new Set(Array.from({ length: int(rand, 3, 6) }, () => int(rand, 0, 99)))].map((n) => `${word}${String(n)}${suffix}`);
    if (columns.length >= 3) {
      families.push({ family: `${word}…${suffix}`, columns });
      names.push(...columns);
    }
  }
  if (rand() < 0.5) {
    // a last-part family: `<stem>_<part of 1 to 4 letters>`
    const stem = fresh(() => `l${letters(rand, 4)}`);
    const columns = [...new Set(Array.from({ length: int(rand, 3, 5) }, () => letters(rand, int(rand, 1, 4))))].map((part) => `${stem}_${part}`);
    if (columns.length >= 3) {
      families.push({ family: `${stem}_…`, columns });
      names.push(...columns);
    }
  }
  // shuffle, so families interleave with the rest
  for (let i = names.length - 1; i > 0; i--) {
    const j = int(rand, 0, i);
    [names[i], names[j]] = [names[j]!, names[i]!];
  }
  const rowCount = int(rand, 0, 40);
  const makers = names.map((name, c) => (c > 0 && rand() < 0.15 ? c - 1 - int(rand, 0, c - 1) : MAKERS[pick(rand, MAKER_NAMES)]!(rand)));
  const rows: Row[] = [];
  for (let i = 0; i < rowCount; i++) {
    const row: Row = {};
    names.forEach((name, c) => {
      const maker = makers[c]!;
      row[name] = (typeof maker === 'number' ? row[names[maker]!] : maker(rand, i)) as Row[string];
    });
    rows.push(row);
  }
  for (const family of families) family.columns.sort((a, b) => names.indexOf(a) - names.indexOf(b));
  return { rows, names, families: families.sort((a, b) => names.indexOf(a.columns[0]!) - names.indexOf(b.columns[0]!)) };
}

// ── the oracle ──────────────────────────────────────────────────────────────

const holds = (v: unknown): boolean => v !== null && v !== undefined && !(typeof v === 'number' && Number.isNaN(v));
const key = (v: unknown): string => (holds(v) ? `${typeof v}:${JSON.stringify(v)}` : 'missing');
const isJsonContainer = (v: unknown): boolean => {
  if (typeof v === 'object' && v !== null) return true;
  if (typeof v !== 'string') return false;
  try {
    const parsed: unknown = JSON.parse(v);
    return typeof parsed === 'object' && parsed !== null;
  } catch {
    return false;
  }
};
const PLAIN_NUMBER = /^[-+]?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?$/;

/** A plain decimal literal as an exact fraction: an integer of digits and a power of ten (BigInt — never a double). */
const exactOf = (text: string): { readonly digits: bigint; readonly power: bigint } => {
  const [mantissa, exponent = '0'] = text.split(/[eE]/);
  const [int = '', frac = ''] = mantissa!.replace(/^[+-]/, '').split('.');
  const sign = mantissa!.startsWith('-') ? -1n : 1n;
  return { digits: sign * BigInt(`${int}${frac}` || '0'), power: BigInt(exponent) - BigInt(frac.length) };
};
/** Two literals are one value when their fractions are equal once raised to one power of ten. */
const sameValue = (a: string, b: string): boolean => {
  const x = exactOf(a);
  const y = exactOf(b);
  const low = x.power < y.power ? x.power : y.power;
  return x.digits * 10n ** (x.power - low) === y.digits * 10n ** (y.power - low);
};

/** The oracle's notes, as `kind|columns|count|of|extra` lines, in the documented order. */
function oracle({ rows, names, families }: Generated): string[] {
  // rows name their columns by the first row's keys, so a table of no rows has no columns to note
  if (rows.length === 0) return [];
  const lines: Array<{ kind: TableNoteKind; first: number; line: string }> = [];
  const add = (kind: TableNoteKind, columns: readonly string[], count: number, of: number | undefined, extra = ''): void =>
    void lines.push({ kind, first: names.indexOf(columns[0]!), line: `${kind}|${columns.join('+')}|${String(count)}|${String(of)}|${extra}` });
  const cellsOf = (name: string): unknown[] => rows.map((row) => row[name]);
  for (const name of names) {
    const cells = cellsOf(name);
    const held = cells.filter(holds);
    const distinct = new Set(held.map(key)).size;
    if (held.length === 0) {
      add('no-values', [name], 0, rows.length);
      continue;
    }
    if (distinct === 1 && held.length >= 2) add('one-value', [name], held.length, rows.length, '1');
    const nonNull = cells.filter((v) => v !== null && v !== undefined);
    const type = nonNull.every((v) => typeof v === 'number') ? 'number' : nonNull.every((v) => typeof v === 'boolean') ? 'boolean' : 'string';
    if (type === 'number' && held.every((v) => Number.isInteger(v)) && distinct >= 2 && distinct <= 12) add('few-whole-numbers', [name], distinct, held.length, String(distinct));
    const texts = held.filter((v): v is string => typeof v === 'string' && !isJsonContainer(v));
    const longest = Math.max(0, ...texts.map((t) => t.length));
    if (type === 'string' && held.length >= 10 && distinct * 10 >= 9 * held.length && longest >= 40) {
      add('nearly-all-different-text', [name], distinct, held.length, `${String(distinct)}/${String(longest)}`);
    }
    const nested = held.filter(isJsonContainer).length;
    if (nested > 0) add('nested-cells', [name], nested, held.length);
    for (const separator of [';', '|']) {
      const joined = texts.filter((t) => t.split(separator).length > 1 && t.split(separator).every((part) => part.trim() !== '')).map((t) => t.split(separator).map((part) => part.trim()));
      const lists = joined.map((parts) => [...new Set(parts)]);
      // a piece recurs when cells that differ AS WHOLES hold it: the same cell twice is one value repeated
      const wholesHolding = (piece: string): number => new Set(joined.filter((parts) => parts.includes(piece)).map((parts) => parts.join(separator))).size;
      const recurring = lists.some((pieces) => pieces.some((piece) => wholesHolding(piece) >= 2));
      const tokens = lists.every((pieces) => pieces.every((piece) => !/\s/.test(piece)));
      if (lists.length >= 2 && (recurring || tokens)) add('joined-cells', [name], lists.length, held.length, separator);
    }
    const firsts: string[] = [];
    const respelled: string[] = [];
    for (const t of texts.filter((t) => PLAIN_NUMBER.test(t))) {
      const was = firsts.find((f) => sameValue(f, t));
      if (was === undefined) firsts.push(t);
      else if (was !== t) respelled.push(`${was}>${t}`);
    }
    if (respelled.length > 0) add('two-spellings', [name], respelled.length, undefined, respelled[0]!);
  }
  // identical cells: every pair, the whole column at once
  const whole = new Map<string, string[]>();
  for (const name of names) {
    if (!cellsOf(name).some(holds)) continue;
    const text = JSON.stringify(cellsOf(name).map(key));
    whole.set(text, [...(whole.get(text) ?? []), name]);
  }
  for (const columns of whole.values()) if (columns.length >= 2) add('same-cells', columns, columns.length, rows.length);
  for (const family of families) add('column-family', family.columns, family.columns.length, undefined, family.family);
  return lines
    .sort((a, b) => TABLE_NOTE_KINDS.indexOf(a.kind) - TABLE_NOTE_KINDS.indexOf(b.kind) || a.first - b.first)
    .map((entry) => entry.line);
}

/** The library's notes in the oracle's line shape. */
function lineOf(note: TableNote): string {
  const extra =
    note.kind === 'one-value' || note.kind === 'few-whole-numbers'
      ? String(note.distinct)
      : note.kind === 'nearly-all-different-text'
        ? `${String(note.distinct)}/${String(note.longest)}`
        : note.kind === 'joined-cells'
          ? note.separator!
          : note.kind === 'two-spellings'
            ? note.spellings!.join('>')
            : note.kind === 'column-family'
              ? note.family!
              : '';
  return `${note.kind}|${note.columns.join('+')}|${String(note.count)}|${String(note.of)}|${extra}`;
}

describe('generated tables agree with the oracle', () => {
  const tables = Array.from({ length: SEEDS }, (_, seed) => generate(seed + 1));

  it(`on every note of every kind, over ${String(SEEDS)} seeds`, () => {
    for (const table of tables) {
      const got = tableNotes(table.rows, { notesPerKind: Number.POSITIVE_INFINITY });
      expect(got.notes.map(lineOf), JSON.stringify(table.names)).toEqual(oracle(table));
      expect(got.omitted).toEqual([]);
    }
  });

  it('every kind is reached, often enough that agreement means something', () => {
    const hits = new Map<TableNoteKind, number>(TABLE_NOTE_KINDS.map((kind) => [kind, 0]));
    for (const table of tables) for (const note of tableNotes(table.rows, { notesPerKind: Number.POSITIVE_INFINITY }).notes) hits.set(note.kind, hits.get(note.kind)! + 1);
    // the budget's own note never arises at the default budget on tables this small: its property is below
    for (const [kind, count] of hits) if (kind !== 'same-cells-not-looked-for') expect(count, kind).toBeGreaterThanOrEqual(20);
  });

  it('every sentence states its count', () => {
    for (const table of tables) {
      for (const note of tableNotes(table.rows).notes) expect(note.sentence.includes(String(note.count)), note.sentence).toBe(true);
    }
  });

  it('a cap keeps the first notes of each kind and counts the rest', () => {
    for (const table of tables.slice(0, 100)) {
      const all = tableNotes(table.rows, { notesPerKind: Number.POSITIVE_INFINITY }).notes;
      const capped = tableNotes(table.rows, { notesPerKind: 1 });
      for (const kind of TABLE_NOTE_KINDS) {
        const ofKind = all.filter((note) => note.kind === kind);
        expect(capped.notes.filter((note) => note.kind === kind)).toEqual(ofKind.slice(0, 1));
        expect(capped.omitted.find((o) => o.kind === kind)?.count ?? 0).toBe(Math.max(0, ofKind.length - 1));
      }
    }
  });

  it('the same table in the same order gives the same notes', () => {
    for (const table of tables.slice(0, 50)) expect(tableNotes(table.rows)).toEqual(tableNotes(table.rows.map((row) => ({ ...row }))));
  });
});

describe('the comparison budget, over generated tables', () => {
  it('never claims a group that is not identical, and names every candidate it did not finish', () => {
    for (const table of Array.from({ length: 150 }, (_, seed) => generate(seed + 1))) {
      if (table.rows.length === 0) continue;
      const cells = (name: string): string => JSON.stringify(table.rows.map((row) => key(row[name])));
      for (const budget of [0, 3, 25, 400]) {
        const notes = tableNotes(table.rows, { notesPerKind: Number.POSITIVE_INFINITY, compareBudget: budget }).notes;
        const groups = notes.filter((note) => note.kind === 'same-cells').map((note) => note.columns);
        const left = new Set(notes.filter((note) => note.kind === 'same-cells-not-looked-for').flatMap((note) => note.columns));
        for (const group of groups) expect(new Set(group.map(cells)).size, JSON.stringify(group)).toBe(1);
        // every identical pair the oracle sees is grouped together, or one of the two was not looked for
        const holding = table.names.filter((name) => table.rows.some((row) => holds(row[name])));
        for (const a of holding) {
          for (const b of holding) {
            if (a >= b || cells(a) !== cells(b)) continue;
            const together = groups.some((group) => group.includes(a) && group.includes(b));
            expect(together || left.has(a) || left.has(b), `${a} ${b} at ${String(budget)}`).toBe(true);
          }
        }
      }
    }
  });
});

describe('long numbers that differ in one digit are never two spellings', () => {
  it('over 500 seeded pairs of 16 to 40 digits', () => {
    const rand = mulberry32(4242);
    for (let k = 0; k < 500; k++) {
      const length = int(rand, 16, 40);
      const digits = Array.from({ length }, (_, i) => String(i === 0 ? int(rand, 1, 9) : int(rand, 0, 9)));
      const at = int(rand, 0, length - 1);
      const other = [...digits];
      other[at] = String((Number(digits[at]) + int(rand, 1, at === 0 ? 8 : 9)) % 10 || (at === 0 ? 1 : 0));
      if (other.join('') === digits.join('')) continue;
      const rows = [digits.join(''), other.join(''), digits.join('')].map((id) => ({ id }));
      expect(tableNotes(rows).notes.filter((note) => note.kind === 'two-spellings'), `${digits.join('')} ${other.join('')}`).toEqual([]);
    }
  });
});

describe('a generated clean table gives no notes', () => {
  it(`over ${String(SEEDS)} seeds`, () => {
    let checked = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const rand = mulberry32(seed * 7919);
      const columns = Array.from({ length: int(rand, 1, 6) }, (_, c) => `${letters(rand, 6)}${'abcdef'[c]!}`);
      const rows = Array.from({ length: int(rand, 2, 40) }, () =>
        Object.fromEntries(columns.map((name, c) => [name, c % 2 === 0 ? int(rand, 0, 1e6) + 0.25 : pick(rand, ['north', 'south', 'east', 'west'])])),
      );
      // a column that drew one value every time, or two that drew the same cells, is a true note, not a clean table: skip it
      const cells = columns.map((name) => JSON.stringify(rows.map((row) => row[name])));
      const clean = columns.every((name) => new Set(rows.map((row) => row[name])).size > 1) && new Set(cells).size === cells.length;
      if (!clean) continue;
      expect(tableNotes(rows).notes, JSON.stringify(rows)).toEqual([]);
      checked += 1;
    }
    expect(checked).toBeGreaterThan(SEEDS / 2);
  });
});
