import { declaration, invalid, record, textId } from '../profile/validate.js';
import type { MeasureQuery, MeasureReading, MeasureResult } from './types.js';

export const engines = ['memory', 'wasm', 'server'] as const;
const queryKeys = ['source', 'selectionRef', 'field', 'unit', 'grain', 'statistic', 'window'];
const readingKeys = ['query', 'rows', 'known', 'value'];

export function validateMeasureQuery(input: MeasureQuery): MeasureQuery {
  const query = declaration(input);
  record(query, queryKeys, 'measure query');
  const source = record(query.source, ['id', 'version'], 'measure source');
  textId(source.id, 'source.id');
  textId(source.version, 'source.version');
  for (const name of ['selectionRef', 'field', 'unit', 'grain'] as const) textId(query[name], name);
  if (!['mean', 'min', 'max', 'sum', 'value'].includes(query.statistic)) invalid('Unknown measure statistic');
  if (query.window !== undefined) {
    record(query.window, ['startMs', 'endMs'], 'measure window');
    const { startMs, endMs } = query.window;
    if (!Number.isSafeInteger(startMs) || !Number.isSafeInteger(endMs) || startMs >= endMs || !Number.isSafeInteger(endMs - startMs)) {
      invalid('Expected increasing integer milliseconds in a safe time interval');
    }
  }
  return query;
}

export function sameMeasureQuery(a: MeasureQuery, b: MeasureQuery): boolean {
  return a.source.id === b.source.id && a.source.version === b.source.version && a.selectionRef === b.selectionRef &&
    a.field === b.field && a.unit === b.unit && a.grain === b.grain && a.statistic === b.statistic &&
    a.window?.startMs === b.window?.startMs && a.window?.endMs === b.window?.endMs;
}

function checkReading(input: MeasureReading): void {
  const { query, rows, known, value } = input;
  validateMeasureQuery(query);
  if (!Number.isSafeInteger(rows) || rows < 0 || !Number.isSafeInteger(known) || known < 0 || known > rows) {
    invalid('Expected exact row and known counts');
  }
  if (known === 0 ? value !== null : !Number.isFinite(value)) invalid('A measured value must be finite and a missing one must be null');
  if (query.statistic === 'value' && rows > 1) invalid('A single value requires at most one row');
}

export function validateReading(input: MeasureReading, requested: MeasureQuery): MeasureReading {
  const result = declaration(input);
  record(result, readingKeys, 'measure reading');
  checkReading(result);
  if (!sameMeasureQuery(result.query, requested)) invalid('Measure reading belongs to a different snapshot or scope');
  return result;
}

export function validateMeasureResult(input: MeasureResult): MeasureResult {
  const result = declaration(input);
  record(result, [...readingKeys, 'engine'], 'measure result');
  checkReading(result);
  if (!engines.includes(result.engine)) invalid('Unknown measure engine');
  return result;
}
