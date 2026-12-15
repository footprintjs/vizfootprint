import { isActor } from '../../cause/index.js';
import { recordById } from '../../log/recordIndex.js';
import { validCommitId } from '../committedWindow.js';
import type { HistoryPageSource, HistoryRow } from './types.js';

/** Use the existing writer's index. Reading log.records would copy the entire
 * log after each append. Never expose a raw log entry to the view or policy. */
export function lookup(source: HistoryPageSource, id: string, signal?: AbortSignal) {
  if ('lookup' in source) return source.lookup(id, signal);
  const row = recordById(source.log, id);
  if (row) return { id: row.id, parent: row.parent, actor: row.cause.requestedBy, viewId: row.viewId, field: row.field };
}

/** Copy just the approved shape before calling any other host code. */
export function project(row: HistoryRow | undefined, expected: string) {
  if (!row) return;
  const { id, parent, actor, viewId, field } = row;
  if (id !== expected || !isActor(actor) || !validCommitId(viewId) || !validCommitId(field) ||
      (parent !== null && !validCommitId(parent))) return;
  return { parent, step: Object.freeze({ id, actor, viewId, field }) };
}
