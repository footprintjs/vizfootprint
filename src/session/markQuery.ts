/**
 * HOW `countMark` AND `countRows` READ THEIR QUERY — as plain own data, each field once. A
 * getter is not run and a Proxy that throws is a refusal: the session's
 * public doors read what crosses a wire, and a hover is called from a pointer
 * that moves many times a second, so a caller's object must never make it
 * throw. The value is held to what a mark can be: a text, a finite number or a
 * boolean (`null` is the clear of a selection, not a mark).
 */
import type { MarkCountRefusal } from './types.js';

/** A query read, or why it could not be. */
export type ReadMarkQuery =
  | { readonly viewId: string; readonly field: string; readonly value: string | number | boolean }
  | { readonly reason: Extract<MarkCountRefusal, 'bad-query' | 'not-a-value'>; readonly rejected: string };

const BAD_QUERY = 'countMark takes { viewId, field, value }: viewId and field are texts, and each is plain data (no getter)';

/** One own data field, read once: a getter, a missing field or a throw answers `undefined` with `held: false`. */
function own(object: object, key: string): { readonly held: boolean; readonly value?: unknown } {
  const property = Object.getOwnPropertyDescriptor(object, key);
  return property !== undefined && 'value' in property ? { held: true, value: property.value } : { held: false };
}

/** The query as plain data, or why not. Never throws. */
export function markQueryOf(query: unknown): ReadMarkQuery {
  try {
    if (query === null || typeof query !== 'object' || Array.isArray(query)) return { reason: 'bad-query', rejected: BAD_QUERY };
    const viewId = own(query, 'viewId');
    const field = own(query, 'field');
    const value = own(query, 'value');
    if (typeof viewId.value !== 'string' || typeof field.value !== 'string' || !value.held) return { reason: 'bad-query', rejected: BAD_QUERY };
    const v = value.value;
    if (!(typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)))) {
      return { reason: 'not-a-value', rejected: `a mark is one value — a text, a finite number or true/false; ${describe(v)} is none` };
    }
    return { viewId: viewId.value, field: field.value, value: v };
  } catch {
    // only reading the caller's object can throw here: a Proxy trap, or a revoked Proxy
    return { reason: 'bad-query', rejected: BAD_QUERY };
  }
}

const BAD_ROWS_QUERY = 'countRows takes { viewId, field? }: viewId is a text, field a text when given, and each is plain data (no getter)';

/** What `countRows` reads, or why it could not: the same plain own data, with no value. */
export type ReadRowsQuery =
  | { readonly viewId: string; readonly field?: string }
  | { readonly reason: 'bad-query'; readonly rejected: string };

/** A `countRows` query as plain data, or why not. Never throws. */
export function rowsQueryOf(query: unknown): ReadRowsQuery {
  try {
    if (query === null || typeof query !== 'object' || Array.isArray(query)) return { reason: 'bad-query', rejected: BAD_ROWS_QUERY };
    const viewId = own(query, 'viewId');
    const field = own(query, 'field');
    // a field that is there and not a text, or not plain data, is refused: absent (or undefined) is the whole view
    const fieldOk = field.held ? field.value === undefined || typeof field.value === 'string' : Object.getOwnPropertyDescriptor(query, 'field') === undefined;
    if (typeof viewId.value !== 'string' || !fieldOk) return { reason: 'bad-query', rejected: BAD_ROWS_QUERY };
    return typeof field.value === 'string' ? { viewId: viewId.value, field: field.value } : { viewId: viewId.value };
  } catch {
    return { reason: 'bad-query', rejected: BAD_ROWS_QUERY };
  }
}

/** What a value is, in the library's words (never the value itself). */
function describe(value: unknown): string {
  if (value === null || value === undefined) return String(value);
  if (Array.isArray(value)) return 'a list';
  if (typeof value === 'number') return String(value);
  return typeof value === 'object' ? 'a record' : `a ${typeof value}`;
}
