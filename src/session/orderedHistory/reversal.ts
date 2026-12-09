import type { CauseSelectionSession, CommitRecord } from '../../log/index.js';
import { sameRange } from '../../data/index.js';
import { recordById } from '../../log/recordIndex.js';
import type { OrderedHistory } from './journal.js';
import { nativeEntries } from './nativeEntries.js';
import type { Entry } from './types.js';

type Act = NonNullable<ReturnType<OrderedHistory['at']>>;
type DeliveredAct = Act & { nettedOut?: true };

function ordinary(record: CommitRecord): boolean {
  const { revertOf, replayedFrom, replacedBy } = record.cause;
  return revertOf === undefined && replayedFrom === undefined && replacedBy === undefined;
}

function matches(record: CommitRecord, act: Extract<Act, { computedBy: unknown }>): boolean {
  return record.viewId === act.viewId && record.field === act.field &&
    record.cause.requestedBy === act.by && record.cause.computedBy === act.computedBy;
}

function provesPair(log: CauseSelectionSession, rows: readonly Entry[], position: number,
  brush: DeliveredAct, clear: DeliveredAct): boolean {
  if (brush.kind !== 'filter' || clear.kind !== 'clear') return false;
  const earlier = rows[position], later = rows[position + 1];
  if (earlier?.kind !== 'commit' || later?.kind !== 'commit' ||
      earlier.id !== brush.id || later.id !== clear.id || earlier.routed === undefined || later.routed !== 'advance') return false;
  const start = recordById(log, earlier.id);
  const end = recordById(log, later.id);
  if (!start || !end || start.kind !== 'interval' || end.kind !== 'interval' ||
      end.parent !== start.id || end.value !== null || clear.value !== null ||
      start.viewId !== end.viewId || start.field !== end.field || !ordinary(start) || !ordinary(end) ||
      !matches(start, brush) || !matches(end, clear)) return false;
  // structural: a delivered range is a fresh copy of the recorded one, the marker included
  return sameRange(start.value, brush.value);
}

/** Called only for an authorized, unfiltered page, after ordinary admission. */
export function annotateReversals(history: OrderedHistory, from: number, body: string, canonicalLog?: CauseSelectionSession): string | undefined {
  const rows = nativeEntries.get(history);
  if (!rows) return undefined;
  const log = canonicalLog ?? history.session.log;
  const page = JSON.parse(body) as { acts: DeliveredAct[] };
  let marked = false;
  for (let i = 0; i + 1 < page.acts.length; i++) {
    const brush = page.acts[i]!;
    if (provesPair(log, rows, from + i, brush, page.acts[i + 1]!)) {
      brush.nettedOut = true;
      marked = true;
    }
  }
  return marked ? JSON.stringify(page, null, 1) : undefined;
}
