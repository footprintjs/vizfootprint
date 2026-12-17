import type { DashboardDef } from '../../def/types.js';
import { canonicalText } from '../../name/canonical.js';
import { stableJson } from '../../source/stableJson.js';
import { keyedRowId } from '../rowIdentity.js';
import type { InteractionSession } from '../contract.js';
import { digest } from '../orderedHistory/journal.js';

export const MAX_ROWS = 256;
export const MAX_HISTORY = 256;
export const MAX_CHECKPOINT = 2 * 1024 * 1024;
type Scalar = string | number | boolean | null;
type Data = Scalar | Data[] | { [key: string]: Data };
type ObjectData = { [key: string]: Data };

export function requireProof(value: unknown): asserts value {
  if (!value) throw new Error('column history proof unavailable');
}

function isScalar(value: unknown): value is Scalar {
  return value === null || typeof value === 'boolean' || typeof value === 'string' ||
    (typeof value === 'number' && Number.isFinite(value) && !Object.is(value, -0));
}

function isKey(value: unknown): value is string | number {
  return typeof value === 'string' && value.length > 0 || typeof value === 'number' && Number.isSafeInteger(value);
}

function record(value: unknown): value is ObjectData {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Canonical plain data, detached without invoking accessors or toJSON. */
export function copyData(input: unknown): Data {
  let work = 0;
  function read(value: unknown, depth: number): Data {
    work += typeof value === 'string' ? value.length + 1 : 1;
    requireProof(work <= MAX_CHECKPOINT && depth <= 16);
    if (isScalar(value)) return value;
    requireProof(record(value) || Array.isArray(value));
    const names = Reflect.ownKeys(value);
    requireProof(names.length <= MAX_ROWS * 4);
    if (Array.isArray(value)) {
      requireProof(Object.getPrototypeOf(value) === Array.prototype && value.length <= MAX_ROWS &&
        names.length === value.length + 1);
      return Array.from({ length: value.length }, (_, i) => readSlot(value, String(i), depth));
    }
    requireProof(Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
    return Object.fromEntries(names.map(key => {
      requireProof(typeof key === 'string' && key !== '__proto__' && key !== 'constructor' && key !== 'toJSON');
      work += key.length;
      return [key, readSlot(value, key, depth)];
    }));
  }

  function readSlot(value: object, key: string, depth: number): Data {
    const slot = Object.getOwnPropertyDescriptor(value, key);
    requireProof(slot?.enumerable && Object.hasOwn(slot, 'value'));
    return read(slot.value, depth + 1);
  }

  return read(input, 0);
}

function only(value: unknown, keys: readonly string[]): value is ObjectData {
  return record(value) && Object.keys(value).every(key => keys.includes(key));
}

export function fixedInlineProfile(input: DashboardDef) {
  const def = copyData(input);
  requireProof(only(def, ['data', 'actors', 'encodings', 'defaultTable', 'linkDefault']) &&
    record(def.data) && record(def.actors) && Array.isArray(def.encodings));
  const tables = Object.keys(def.data), views = Object.keys(def.actors);
  requireProof(tables.length === 1 && views.length === 1 && def.encodings.length === 1);
  const table = tables[0]!, view = views[0]!;
  const source = def.data[table], actor = def.actors[view], encoding = def.encodings[0];
  requireProof(only(source, ['rows', 'key', 'columns', 'engine']) && only(actor, ['actor', 'label', 'does']) &&
    only(encoding, ['viewId', 'chartKind', 'channels', 'initial']) && encoding.viewId === view &&
    (def.defaultTable === undefined || def.defaultTable === table) &&
    (source.engine === undefined || source.engine === 'memory') &&
    typeof source.key === 'string' && record(source.columns) && Array.isArray(source.rows) &&
    source.rows.length > 0 && source.rows.length <= MAX_ROWS);
  const columns = Object.keys(source.columns), key = source.key;
  requireProof(columns.length > 0 && columns.length <= 32 && columns.includes(key) &&
    record(encoding.initial) && Object.values(encoding.initial).every(field =>
      typeof field === 'string' && columns.includes(field)));
  const ids = new Set<string>();
  for (const row of source.rows) {
    requireProof(record(row) && Object.keys(row).length === columns.length &&
      columns.every(column => Object.hasOwn(row, column) && isScalar(row[column])));
    const cell = row[key];
    requireProof(isKey(cell));
    const id = keyedRowId(cell);
    requireProof(!ids.has(id));
    ids.add(id);
  }
  return {
    def: def as unknown as DashboardDef, table, view, key, columns,
    rows: source.rows as Record<string, Scalar>[], rowIds: [...ids],
    shape: canonicalText(def), order: JSON.stringify(columns),
    identity: () => digest(canonicalText({ def, columns })),
  };
}

export type FixedProfile = ReturnType<typeof fixedInlineProfile>;

export interface AddedCell { readonly key: string | number; readonly value: Scalar }

export function verifyAddedColumn(original: FixedProfile, target: FixedProfile, column: string, cells: readonly AddedCell[]) {
  const detached = copyData(cells);
  requireProof(Array.isArray(detached) && detached.length === original.rows.length &&
    !original.columns.includes(column) && target.columns.includes(column) && target.table === original.table &&
    target.rows.length === original.rows.length &&
    JSON.stringify(target.columns.filter(c => c !== column)) === original.order);
  const values = new Map<string, Scalar>();
  for (const entry of detached) {
    requireProof(only(entry, ['key', 'value']) && isKey(entry.key) && isScalar(entry.value));
    const id = keyedRowId(entry.key);
    requireProof(!values.has(id));
    values.set(id, entry.value);
  }
  for (const row of target.rows) {
    const id = keyedRowId(row[target.key]);
    requireProof(values.has(id) && values.get(id) === row[column]);
  }
  const prior = structuredClone(target.def);
  const changed = prior.data[target.table]!;
  delete (changed.columns as Record<string, unknown>)[column];
  for (const row of changed.rows!) delete (row as Record<string, unknown>)[column];
  requireProof(canonicalText(prior) === original.shape);
}

export async function verifyInlineRows(profile: FixedProfile, session: InteractionSession) {
  const result = await session.viewQuery({
    table: profile.table, viewId: null, columns: profile.columns, limit: MAX_ROWS,
  });
  requireProof(result.ok && result.key === profile.key && result.count === profile.rows.length &&
    stableJson(result.rows) === canonicalText(profile.rows) &&
    stableJson(result.rowIds) === canonicalText(profile.rowIds));
  return digest(stableJson(result.rows));
}
