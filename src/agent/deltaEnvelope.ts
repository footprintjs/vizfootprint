/**
 * THE ENVELOPE, READ ONCE — the fields the ordinary delta door decides from.
 *
 * A host can hand the door a live object, not only parsed JSON. So the door
 * reads `ok`, `overviewCoverage`, `since`, `omitted` and `basis` once, here,
 * off their own data descriptors, into a plain copy, and decides from that
 * copy. A getter is never run: an accessor is not data, and {@link NotData}
 * is thrown for it. A Proxy that throws while it is read throws through here
 * too. `applySurfaceDelta` catches both and answers in a sentence.
 *
 * (`src/browser/ownData.ts` reads the same way for the browser tools. This
 * folder cannot import it: `browser` already imports `agent`.)
 */
import { isPlainObject } from './plainObject.js';

type Json = Record<string, unknown>;

/** Thrown when a field the door reads is an accessor. Its `message` is the field's path. */
export class NotData extends TypeError {}

/** A plain copy of the named own data properties of one object. */
function fields(holder: object, keys: readonly string[], path: string): Json {
  const copy: Json = {};
  for (const key of keys) {
    const property = Object.getOwnPropertyDescriptor(holder, key);
    if (property === undefined) continue;
    if (!('value' in property)) throw new NotData(path + key);
    copy[key] = property.value;
  }
  return copy;
}

/** One row of `omitted`, as a port serves it. */
export type OmittedRow = { readonly part: string; readonly reason: string };
export const isOmittedRow = (row: unknown): row is OmittedRow =>
  isPlainObject(row) && typeof row['part'] === 'string' && typeof row['reason'] === 'string';

/**
 * The rows of `omitted`, each a plain copy, read by index (no iterator of the
 * caller's runs). The first entry that is not a row ends the read: the door
 * refuses such a list whole, so the rest is never needed, and a list with a
 * hole in it costs one step, whatever its length says.
 */
function rowsOf(list: readonly unknown[]): unknown[] {
  const rows: unknown[] = [];
  for (let at = 0; at < list.length; at += 1) {
    const entry = fields(list, [String(at)], 'omitted.')[String(at)];
    const row = isPlainObject(entry) ? fields(entry, ['part', 'reason'], `omitted.${at}.`) : entry;
    rows.push(row);
    if (!isOmittedRow(row)) break;
  }
  return rows;
}

const INNER: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['since', ['served', 'requested']],
  ['basis', ['session', 'revision', 'readPosition', 'asOf']],
];

/** A plain copy of what the door reads off a reply or a held answer; `undefined` when the value is not an object. */
export function envelopeOf(value: unknown): Json | undefined {
  if (!isPlainObject(value)) return undefined;
  const envelope = fields(value, ['ok', 'overviewCoverage', 'since', 'omitted', 'basis'], '');
  for (const [key, keys] of INNER) {
    const inner = envelope[key];
    if (isPlainObject(inner)) envelope[key] = fields(inner, keys, `${key}.`);
  }
  const omitted = envelope['omitted'];
  if (Array.isArray(omitted)) envelope['omitted'] = rowsOf(omitted);
  return envelope;
}
