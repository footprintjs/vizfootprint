import { readsAs } from '../../name/visible.js';
import { check, read, record, text } from '../input.js';
import type { AnnualPoint, AnnualSeries, StoryInput } from './types.js';

function list<T>(v: unknown, max: number, map: (item: unknown, index: number) => T): T[] {
  check(Array.isArray(v) && v.length <= max, 'Unexpected number of items.');
  return Array.from({ length: v.length }, (_, i) => map(read(v, i), i));
}

function name(v: unknown): string {
  const id = text(v);
  check(/^[A-Za-z][a-zA-Z0-9_-]{0,63}$/.test(id), 'Invalid measure identifier.');
  return id;
}

function year(v: unknown): number {
  check(typeof v === 'number' && Number.isInteger(v) && v >= 1000 && v <= 9999, 'Invalid year.');
  return v;
}

export function reference(v: unknown): string {
  const ref = text(v);
  check(/^[a-zA-Z0-9#][a-zA-Z0-9./_:-]*$/.test(ref), 'Invalid result reference.');
  return ref;
}

/** Read a bounded copy. Hosts bind source editions and row addresses before handing data over. */
export function admit(value: unknown): StoryInput {
  record(value);
  const ref = reference(read(value, 'ref'));
  const scope = text(read(value, 'scope'));
  const from = year(read(value, 'from')), to = year(read(value, 'to'));
  const mode = read(value, 'mode'), order = read(value, 'order');
  check(from <= to && to - from < 30, 'Invalid annual window.');
  check(mode === 'totals' || mode === 'rates', 'Invalid basis.');
  check(order === 'highest' || order === 'lowest', 'Invalid ordering.');
  const used = new Map<string, number>();
  function point(v: unknown, expected: number): AnnualPoint {
    record(v);
    const at = year(read(v, 'year'));
    const amount = read(v, 'value');
    check(at === expected, 'Point falls outside its annual position.');
    check(amount === null || (typeof amount === 'number' && Number.isFinite(amount) && amount >= 0),
      'Expected nonnegative annual observations or an explicit gap.');
    const ids = list(read(v, 'ids'), 64, text);
    check((amount === null) === (ids.length === 0) && new Set(ids).size === ids.length, 'Missing or duplicate support.');
    for (const id of ids) {
      check(!used.has(id) || used.get(id) === at, 'An observation cannot belong to two years.');
      used.set(id, at);
    }
    return { year: at, value: amount, ids };
  }
  const series = list(read(value, 'series'), 8, (item): AnnualSeries => {
    record(item);
    const id = name(read(item, 'id'));
    const title = text(read(item, 'title')), unit = text(read(item, 'unit'));
    const source = read(item, 'source');
    record(source);
    const url = read(source, 'url');
    check(typeof url === 'string' && url.length <= 1024 && /^https:\/\/[^\s]+$/.test(url), 'Expected a public source link.');
    const link = new URL(url);
    check(!link.username && !link.password, 'Do not include credentials.');
    const rows = list(read(item, 'rows'), 30, (row, i) => point(row, from + i));
    check(rows.length === to - from + 1, 'Include every year, including unknowns.');
    const copy: AnnualSeries = { id, title, unit, source: { title: text(read(source, 'title')), url }, rows };
    const prior = read(item, 'prior'), rate = read(item, 'rate');
    if (prior !== undefined) copy.prior = point(prior, from - 1);
    if (rate !== undefined) {
      record(rate);
      const scale = read(rate, 'scale');
      check(typeof scale === 'number' && Number.isFinite(scale) && scale > 0, 'Invalid rate conversion.');
      copy.rate = { base: name(read(rate, 'base')), unit: text(read(rate, 'unit')), scale };
    }
    return copy;
  });
  check(series.length > 0 && new Set(series.map(s => s.id)).size === series.length &&
    new Set(series.map(s => readsAs(s.title))).size === series.length, 'Choose distinct measures.');
  const bases = new Set(series.flatMap(s => s.rate ? [s.rate.base] : []));
  check(bases.size === 0 || bases.size === 1 && series.some(s => bases.has(s.id) && !s.rate),
    'A single observed denominator is required.');
  if (mode === 'rates') check(bases.size === 1 && series.every(s => s.rate || bases.has(s.id)),
    'No rate definition for a measure.');
  return { ref, scope, from, to, mode, order, series };
}
