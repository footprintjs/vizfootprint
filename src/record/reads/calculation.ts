import { columnsRead, columnsReadBeside, tablesReadBeside } from '../../def/builtin/columns.js';
import { columnsOfRows } from '../../session/namespaces.js';
import type { Calculation } from '../calculation.js';
import { code, handedIn, noTable, olderCode, unreadable } from '../unknown.js';
import type { Used } from './used.js';

/**
 * WHAT A CALCULATION USED, by the rules of its rows (`../../session/runtime/analysis/rows.ts`): one that makes columns reads its own
 * table whole, every other one reads it under the picks in force, and a table beside its own is read under the picks on that one.
 */
export function readCalculation(used: Used, { act, record, open, rowsRead }: Calculation): void {
  if (act === undefined) return used.open(noTable, 'silent');
  const { table, landsOn, rows } = act;
  if (open === 'unreadable') used.open(unreadable, 'silent');
  if (open === 'older code') used.open(olderCode, 'silent');
  if (rows === 'given') used.open(handedIn, 'args');
  used.table(table);
  if (landsOn !== undefined) used.table(landsOn);
  // where nobody can tell, the picks stay in the list
  const anyPick = rows !== 'given' && rowsRead !== 'all' && used.picksOn(table);
  const handed = columnsOfRows(act);
  const seen = (name: string): boolean => rows !== 'given' && (handed === undefined || handed.includes(name));
  if (record === undefined) {
    if (open === undefined) used.open(code(table, used.standing.madeOn(table).filter(seen), anyPick && rowsRead === 'untold'), 'silent');
    return;
  }
  const context = used.dashboard.contextOver(table);
  for (const name of columnsRead(record, context).filter(seen)) used.column(table, name);
  for (const beside of tablesReadBeside(record)) {
    used.table(beside);
    used.picksOn(beside);
    for (const name of columnsReadBeside(record, context)) used.column(beside, name);
  }
}
