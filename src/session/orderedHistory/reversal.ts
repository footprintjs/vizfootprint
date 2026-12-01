import type { CommitRecord } from '../../log/index.js';
import { recordById } from '../../log/recordIndex.js';
import type { OrderedHistory } from './journal.js';
import type { Entry } from './types.js';

type Act = NonNullable<ReturnType<OrderedHistory['at']>>;
type DeliveredAct = Act & { nettedOut?: true };

// Keep the native positions private. Public at() returns only the ordinary act.
const journals = new WeakMap<OrderedHistory, readonly Entry[]>();

export function bindReversalJournal(history: OrderedHistory, rows: readonly Entry[]): void {
  journals.set(history, rows);
}

function ordinary(record: CommitRecord): boolean {
  const { revertOf, replayedFrom, replacedBy } = record.cause;
  return revertOf === undefined && replayedFrom === undefined && replacedBy === undefined;
}

function matches(record: CommitRecord, act: Extract<Act, { computedBy: unknown }>): boolean {
  return record.viewId === act.viewId && record.field === act.field &&
    record.cause.requestedBy === act.by && record.cause.computedBy === act.computedBy;
}

function provesPair(history: OrderedHistory, rows: readonly Entry[], position: number,
  brush: DeliveredAct, clear: DeliveredAct): boolean {
  if (brush.kind !== 'filter' || clear.kind !== 'clear') return false;
  const earlier = rows[position], later = rows[position + 1];
  if (earlier?.kind !== 'commit' || later?.kind !== 'commit' ||
      earlier.id !== brush.id || later.id !== clear.id || earlier.routed === undefined || later.routed !== 'advance') return false;
  const start = recordById(history.session.log, earlier.id);
  const end = recordById(history.session.log, later.id);
  if (!start || !end || start.kind !== 'interval' || end.kind !== 'interval' ||
      end.parent !== start.id || end.value !== null || clear.value !== null ||
      start.viewId !== end.viewId || start.field !== end.field || !ordinary(start) || !ordinary(end) ||
      !matches(start, brush) || !matches(end, clear)) return false;
  return Array.isArray(start.value) && Array.isArray(brush.value) &&
    start.value[0] === brush.value[0] && start.value[1] === brush.value[1];
}

/** Called only for an authorized, unfiltered page, after ordinary admission. */
export function annotateReversals(history: OrderedHistory, from: number, body: string): string | undefined {
  const rows = journals.get(history);
  if (!rows) return undefined;
  const page = JSON.parse(body) as { acts: DeliveredAct[] };
  let marked = false;
  for (let i = 0; i + 1 < page.acts.length; i++) {
    const brush = page.acts[i]!;
    if (provesPair(history, rows, from + i, brush, page.acts[i + 1]!)) {
      brush.nettedOut = true;
      marked = true;
    }
  }
  return marked ? JSON.stringify(page, null, 1) : undefined;
}
