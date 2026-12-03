import type { RefEvent } from '../../branches/index.js';
import type { PathEventPrefix } from '../../session/pathEventOverview.js';
import { utf8, type Reply } from '../overviewBudget/wire.js';

export const rowLimit = 20;
export const pageByteLimit = 8192;
export const reservedToken = '00000000-0000-4000-8000-000000000000';

export interface PathReference {
  readonly cut: string;
  readonly eventsTotal: number;
  readonly tailFrom: number;
  readonly after: string | null;
}

/**
 * The reference at its widest: both counts at the largest a reply can state
 * exactly, and `after` a full continuation. An overview is planned with it, so
 * neither whether a reply is served nor which parts it carries depends on the
 * number of path events.
 */
export const widestReference = (cut: string): PathReference => ({
  cut, eventsTotal: Number.MAX_SAFE_INTEGER, tailFrom: Number.MAX_SAFE_INTEGER, after: reservedToken,
});

type Fits = (next: number, rowBytes: number) => boolean;

/** The owner supplies flat, immutable native rows. Fit a contiguous range in either direction. */
export function collectPathRows(prefix: PathEventPrefix, start: number, stop: number, step: 1 | -1,
  limit: number, fits: Fits) {
  const events: RefEvent[] = [];
  let rowBytes = 0;
  let index = start;
  while (index !== stop && events.length < limit) {
    const row = prefix.at(index);
    let raw = 0;
    for (const value of Object.values(row)) if (typeof value === 'string') raw += value.length;
    if (raw > pageByteLimit) break;
    const charged = rowBytes + utf8(JSON.stringify(row)) + Number(events.length > 0);
    if (!fits(index + step, charged)) break;
    events.push(row);
    rowBytes = charged;
    index += step;
  }
  return { events, next: index };
}

export function inlineTail(base: Reply, prefix: PathEventPrefix, ref: PathReference, maxBytes: number) {
  if (!base.paths) return { reply: base, reference: ref };
  const shellBytes = utf8(JSON.stringify(base));
  const referenceAt = (tailFrom: number): PathReference => ({
    ...ref, tailFrom, after: tailFrom === 0 ? null : reservedToken,
  });
  const referenceBytes = utf8(JSON.stringify(ref));
  const { events, next } = collectPathRows(prefix, prefix.end - 1, -1, -1, rowLimit, (index, rows) =>
    shellBytes - referenceBytes + utf8(JSON.stringify(referenceAt(index + 1))) + rows <= maxBytes);
  const reference = referenceAt(next + 1);
  return {
    reference,
    reply: { ...base, paths: { ...base.paths as object, events: events.reverse() }, pathEventsPage: reference },
  };
}
