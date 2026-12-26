import { isClearedSelection } from '../../branches/fold.js';
import { isPairKind } from '../../data/types/clauses.js';
import type { CommitRecord } from '../../log/index.js';
import { RESERVED_PROBE_FIELDS } from '../../session/namespaces.js';
import { chartNotHere, columnNotHere, nameKept } from '../unknown.js';
import type { Used } from './used.js';

/** WHAT A PICK STANDS ON: the table and the columns it is about, where a step made them. Nothing says why somebody made it. A clear stands on nothing. */
export function readPick(used: Used, commit: CommitRecord): void {
  const { viewId, kind, field, fields } = commit;
  if (!used.dashboard.holds(viewId)) return used.open(chartNotHere(viewId));
  if (RESERVED_PROBE_FIELDS.has(field)) return used.open(nameKept(field));
  if (isClearedSelection(commit)) return;
  const table = used.dashboard.tableAt(viewId);
  used.table(table);
  for (const name of isPairKind(kind) ? fields! : [field]) {
    used.column(table, name);
    if (used.standing.column(table, name) === 'absent') used.open(columnNotHere(table, name), 'silent');
  }
  // a walk is worked out when it is made, on the ties that the picks of other charts leave
  if (kind === 'neighbourhood') used.picksOn(table, viewId);
}
