import { isClearedSelection } from '../../branches/fold.js';
import { isPairKind } from '../../data/types/clauses.js';
import type { CommitRecord } from '../../log/index.js';
import { leftOut } from '../leftOut.js';
import type { Used } from './used.js';

/** WHAT A PICK STANDS ON: the table and the columns it is about, where a step made them. Nothing says why somebody made it. A clear stands on nothing. */
export function readPick(used: Used, commit: CommitRecord): void {
  const { viewId, kind, field, fields } = commit;
  const why = leftOut(commit, used.dashboard);
  if (why !== undefined) return used.open(why);
  if (isClearedSelection(commit)) return;
  const table = used.dashboard.tableAt(viewId);
  used.table(table);
  for (const name of isPairKind(kind) ? fields! : [field]) used.required(table, name);
  // a walk is worked out when it is made, on the ties that the picks of other charts leave
  if (kind === 'neighbourhood') used.picksOn(table, viewId);
}
