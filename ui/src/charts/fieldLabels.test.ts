// @vitest-environment node
/**
 * `renderFieldLabelsOn` — WHAT A HOST PUTS ON `RenderState.fieldLabels`.
 *
 * | case | answer |
 * |---|---|
 * | a drawn field with a declared label and/or unit | one entry, `{ field, label?, unit? }`, each key only when declared |
 * | a drawn field with neither, or not listed on the table | no entry |
 * | a field drawn on two channels | one entry |
 * | a column listed but not drawn | no entry (least data) |
 * | nothing declared for any drawn field, an unknown table, no table | `{}`: no key at all |
 * | a table or a field named like an inherited member (`constructor`, `__proto__`, `toString`) | found only where one is listed |
 *
 * The rule has many cases, so beside the named ones a generated table of 600
 * draws is checked against an independent oracle (own-key lookup, filter in
 * place of find).
 */
import { describe, expect, it } from 'vitest';
import { renderFieldLabelsOn } from './fieldLabels.js';
import type { ColumnView } from '../adapter/types.js';

/** A record keyed by names that owns every key it is given, `__proto__` included — how a wire's JSON arrives. */
function owned<T>(entries: readonly (readonly [string, T])[]): Record<string, T> {
  const record: Record<string, T> = {};
  for (const [name, value] of entries) Object.defineProperty(record, name, { value, enumerable: true, writable: true, configurable: true });
  return record;
}

describe('renderFieldLabelsOn', () => {
  const COLUMNS = owned<readonly ColumnView[]>([['t', [
    { field: 'mass', type: 'number', label: 'Mass', unit: 'kg' },
    { field: 'kind', type: 'string', label: 'Kind' },
    { field: 'len', type: 'number', unit: 'cm' },
    { field: 'plain', type: 'number' },
    { field: 'unused', type: 'number', label: 'Unused' },
  ]]]);

  it('carries only the drawn fields, once each, with only the declared keys', () => {
    expect(renderFieldLabelsOn(COLUMNS, 't', { x: 'mass', y: 'kind', size: 'len', color: 'plain', tooltip: 'mass' })).toStrictEqual({
      fieldLabels: [{ field: 'mass', label: 'Mass', unit: 'kg' }, { field: 'kind', label: 'Kind' }, { field: 'len', unit: 'cm' }],
    });
  });

  it('answers {} — no key — when nothing is declared for any drawn field, the table is unknown, or no table is named', () => {
    for (const answer of [
      renderFieldLabelsOn(COLUMNS, 't', { x: 'plain', y: 'gone' }),
      renderFieldLabelsOn(COLUMNS, 't', {}),
      renderFieldLabelsOn(COLUMNS, 'other', { x: 'mass' }),
      renderFieldLabelsOn(COLUMNS, undefined, { x: 'mass' }),
      renderFieldLabelsOn(COLUMNS, 'constructor', { x: 'mass' }),
      renderFieldLabelsOn(COLUMNS, 'toString', { x: 'mass' }),
      renderFieldLabelsOn(COLUMNS, '__proto__', { x: 'mass' }),
    ]) expect(Object.keys(answer)).toEqual([]);
  });

  it('a table and a field named like an inherited member are found only where one is listed', () => {
    const columns = owned<readonly ColumnView[]>([['constructor', [{ field: 'constructor', type: 'number', label: 'Built by' }, { field: 'toString', type: 'number' }]], ['__proto__', [{ field: '__proto__', type: 'number', unit: 'kg' }]]]);
    expect(renderFieldLabelsOn(columns, 'constructor', { x: 'constructor', y: 'toString', size: 'hasOwnProperty' })).toStrictEqual({ fieldLabels: [{ field: 'constructor', label: 'Built by' }] });
    expect(renderFieldLabelsOn(columns, '__proto__', { x: '__proto__' })).toStrictEqual({ fieldLabels: [{ field: '__proto__', unit: 'kg' }] });
  });

  it('echoes the declared words verbatim: blank and invisible words are a declaration, left to the title rule', () => {
    const columns = owned<readonly ColumnView[]>([['t', [{ field: 'a', type: 'number', label: '' }, { field: 'b', type: 'number', label: '​', unit: ' ' }]]]);
    expect(renderFieldLabelsOn(columns, 't', { x: 'a', y: 'b' })).toStrictEqual({ fieldLabels: [{ field: 'a', label: '' }, { field: 'b', label: '​', unit: ' ' }] });
  });
});

describe('renderFieldLabelsOn, generated against an independent oracle', () => {
  const NAMES = ['x', 'mass', 'constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf'] as const;
  const TABLES = ['t', 'constructor', '__proto__', 'toString'] as const;
  const LABELS = [undefined, 'L', '', '​'] as const;
  const UNITS = [undefined, 'kg'] as const;
  const CHANNELS = ['x', 'y', 'color', 'size'] as const;

  /** A small seeded generator (mulberry32), so a failure names a case that replays. */
  function random(seed: number): () => number {
    let a = seed;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pick = <T,>(next: () => number, from: readonly T[]): T => from[Math.floor(next() * from.length)]!;

  /** The oracle: the listed table only when OWNED, each distinct drawn field in channel order, its FIRST listing, kept when it declares anything. */
  function oracle(columns: Record<string, readonly ColumnView[]>, table: string, encodings: Record<string, string>): unknown {
    if (!Object.prototype.hasOwnProperty.call(columns, table)) return {};
    const list = columns[table]!;
    const out: object[] = [];
    const fields = Object.keys(encodings).map((channel) => encodings[channel]!).filter((field, i, all) => all.indexOf(field) === i);
    for (const field of fields) {
      const listed = list.filter((c) => c.field === field)[0];
      if (listed === undefined) continue;
      const entry: Record<string, string> = { field };
      if (listed.label !== undefined) entry['label'] = listed.label;
      if (listed.unit !== undefined) entry['unit'] = listed.unit;
      if (Object.keys(entry).length > 1) out.push(entry);
    }
    return out.length === 0 ? {} : { fieldLabels: out };
  }

  const cases = Array.from({ length: 600 }, (_, seed) => {
    const next = random(seed + 1);
    const tables = TABLES.filter(() => next() < 0.6);
    const columns = owned<readonly ColumnView[]>(tables.map((table) => [table, NAMES.filter(() => next() < 0.7).map((field) => ({ field, type: 'number', ...(() => { const label = pick(next, LABELS); return label === undefined ? {} : { label }; })(), ...(() => { const unit = pick(next, UNITS); return unit === undefined ? {} : { unit }; })() }))] as const));
    const encodings = Object.fromEntries(CHANNELS.filter(() => next() < 0.7).map((channel) => [channel, pick(next, NAMES)]));
    return { seed, columns, table: pick(next, TABLES), encodings };
  });

  it.each(cases)('draw $seed', ({ columns, table, encodings }) => {
    expect(renderFieldLabelsOn(columns, table, encodings)).toStrictEqual(oracle(columns, table, encodings));
  });
});
