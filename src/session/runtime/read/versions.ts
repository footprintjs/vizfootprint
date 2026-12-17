import type { LiveSession } from '../state.js';
import { derivedTablesAt, filledTablesAt } from './derived.js';

/**
 * What data an act over `table` was true of, for the commit's own stamp — or
 * nothing when the session's hook already answers for this table.
 *
 * The hook (`log.stampData`) stamps every sourced table's version. An act
 * over a table the hook does not name (a derived or act-filled one) adds that
 * table's version, the parent's its rows came from; an empty stamp is the
 * honest answer when nothing is versioned (inline rows never move).
 */
export function dataStampFor(session: LiveSession, table: string): Readonly<Record<string, string>> | undefined {
  if (table === session.defaultTable) return undefined; // the hook says exactly this, byte-identically
  const all = session.log.stampData?.() ?? {};
  const version = dataVersionOf(session, table);
  return version === undefined || all[table] === version ? all : { ...all, [table]: version };
}

/**
 * The data version a table's rows were true of: what its source vouched for,
 * or — for a derived table — the version of the parent its act was cut from.
 * Absent for a table nothing versions (inline rows never move).
 */
export function dataVersionOf(session: LiveSession, table: string): string | undefined {
  // …and for an act-FILLED table, the version of the parent the act read: an act over THIS
  // table stamps the version its rows came from, exactly as one over an aggregate does.
  return session.sourceVersion(table) ?? derivedTablesAt(session).get(table)?.dataVersion ?? filledTablesAt(session).get(table)?.dataVersion;
}
