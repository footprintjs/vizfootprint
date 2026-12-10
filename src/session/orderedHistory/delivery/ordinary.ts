/**
 * THE ORDINARY PROJECTION: what the ordinary reader (no receiver format)
 * delivers for one act.
 *
 * A field the reader cannot carry — too large, or a kind of value it does not
 * decode — is left out and NAMED in `omitted` (`{ value: 'too-large' }`), so
 * the act is still delivered and the reader goes on. A cell and a walk ride as
 * what they are, with their pair of columns in `fields`, and so does a range
 * with an end that leaves its value out; a commit made as one
 * step of a larger request keeps the record's `correlationId`, and a clear of
 * several selections what it cleared (`clears`). A match body is
 * not decoded here: it is named as omitted, and a host that wants it opens a
 * `native-match` receiver or reads the act from `history.at()`.
 */
import type { OrderedHistory } from '../journal.js';
import { holdsExclusiveEnd } from '../../../data/index.js';
import { cellValue, clearsValue, flat, intervalValue, neighbourhoodValue, recordAt, type Act, type Carried, type Issue } from './carry.js';
import { encoder, tooLarge, unsupported } from './bodies.js';

/** A recorded value, carried as what it is or named as an issue. */
function carryValue(history: OrderedHistory, position: number, act: Act, value: unknown): Carried {
  if (value === null || typeof value !== 'object') return flat(value);
  // The record is looked up only for a value whose shape it decides: a two-column kind's.
  if ('fields' in act) {
    const record = recordAt(history, position, act);
    if (record?.value !== value) return Array.isArray(value) ? flat(value) : { issue: 'unsupported-value' };
    if (record.kind === 'cell') return cellValue(value);
    return record.kind === 'neighbourhood' && !Array.isArray(value) ? neighbourhoodValue(value) : flat(value);
  }
  // a range with an end that leaves its value out rides as what it is; a range without one is flat, as it always was
  if (Array.isArray(value)) return holdsExclusiveEnd(value) ? intervalValue(value) : flat(value);
  return { issue: 'unsupported-value' };
}

/** The fields every delivered act keeps however large it is: where it was, what kind, and who. */
const IDENTITY = new Set(['id', 'at', 'kind', 'by', 'computedBy']);
// (`JSON.stringify` of `undefined` is `undefined`, which encodes as no bytes)
const bytesOf = (value: unknown): number => encoder.encode(JSON.stringify(value)).length;

/** Project an act for the ordinary reader: the act, with what it cannot carry named in `omitted`; a refusal body
 * only when the act's identity itself cannot ride. */
export function projectOrdinary(history: OrderedHistory, position: number, act: Act): Act | string {
  const projected: Record<string, unknown> = {};
  const omitted: Record<string, Issue> = {};
  for (const [key, value] of Object.entries(act)) {
    const carried = key === 'value' ? carryValue(history, position, act, value) : key === 'clears' ? clearsValue(value) : flat(value);
    // An act that cannot say where it was, what kind or who is not one to deliver: refused as before.
    if ('issue' in carried && IDENTITY.has(key)) return carried.issue === 'too-large' ? tooLarge : unsupported;
    if ('issue' in carried) omitted[key] = carried.issue;
    else projected[key] = carried.value;
  }
  return (Object.keys(omitted).length ? { ...projected, omitted } : projected) as Act;
}

/**
 * An act that cannot fit a page on its own, made to fit: its largest parts are
 * left out one by one, each named in `omitted` as too large, until it fits. Its
 * identity is never left out; when that alone does not fit, there is no act to
 * deliver (`undefined`).
 */
export function fitAlone(act: Record<string, unknown>, fits: (act: object) => boolean): Record<string, unknown> | undefined {
  const omitted: Record<string, Issue> = { ...(act.omitted as Record<string, Issue> | undefined) };
  const kept: Record<string, unknown> = { ...act };
  delete kept.omitted;
  const parts = Object.keys(kept).filter((key) => !IDENTITY.has(key)).sort((a, b) => bytesOf(kept[b]) - bytesOf(kept[a]));
  for (const key of parts) {
    delete kept[key];
    omitted[key] ??= 'too-large';
    const next = { ...kept, omitted: { ...omitted } };
    if (fits(next)) return next;
  }
  return undefined;
}
