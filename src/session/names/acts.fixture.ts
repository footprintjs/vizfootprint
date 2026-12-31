/** One table of three rides, and the acts of the names tests on it: a column or a table under an id, by somebody. */
import { expect } from 'vitest';
import type { Actor, Cause } from '../../cause/index.js';
import { allCalculations, formulaAnalysis, type DataRow } from '../../calculations/index.js';
import { buildDashboard, type AnalysisSlot, type DashboardDef } from '../../def/index.js';
import type { CommitRecord } from '../../log/index.js';
import type { AnalysisAct } from '../namespaces.js';
import type { InteractionSession } from '../index.js';

export type Has = Readonly<Record<string, AnalysisSlot>>;
export type Act = (s: InteractionSession) => unknown;

export const RIDES = [1, 2, 3].map((m) => ({ id: `r${m}`, m })) as unknown as DataRow[];
export const by = (requestedBy: Actor): Cause => ({ requestedBy, computedBy: requestedBy });

/** `m` times `n`, as a record and as code. */
export const record = (n: number, name = 'z', table = 'rides', of = 'm') => ({ builtin: 'formula', expression: `${of} * ${n}`, name, table }) as const;
export const code = (n: number, name = 'z', table = 'rides', of = 'm') => formulaAnalysis({ expression: `${of} * ${n}`, name, table });
/** The table `per_ride`, one row a ride, with the sum of `m` as the column `as`. */
export const cut = (as: string, groupBy = 'id') => ({ builtin: 'aggregate', table: 'rides', name: 'per_ride', ops: 1, groupBy: [groupBy], measures: [{ as, expr: { op: 'sum', args: [{ col: 'm' }] } }] }) as const;

/** A session of a dashboard whose definition has these analyses. */
export function session(has: Has = {}): InteractionSession {
  const def: DashboardDef = { data: { rides: { rows: RIDES, key: 'id' } }, actors: { sheet: { actor: 'user' } }, defaultTable: 'rides', ...(Object.keys(has).length === 0 ? {} : { analyses: has }) };
  return buildDashboard(def, { analyses: allCalculations }).createSession();
}

/** …that opened this log. */
export async function opened(log: readonly CommitRecord[], has: Has = {}): Promise<InteractionSession> {
  const s = session(has);
  expect(await s.replay(JSON.stringify(log))).toMatchObject({ ok: true, landed: log.length });
  return s;
}

/** The log of the path where the session stands, without the others. */
export const pathOf = (s: InteractionSession): readonly CommitRecord[] => s.commits('path');

export const declares = (who: Actor, slot: AnalysisSlot, id = 'K', table?: string): Act => (s) => s.declareAnalysis(id, { def: slot, cause: by(who), ...(table === undefined ? {} : { table }) });
export const runs = (who: Actor, id = 'K'): Act => (s) => s.declareAnalysis(id, { cause: by(who) });
export const notes: Act = (s) => s.dispatch({ verb: 'annotate', target: '', note: 'a note', cause: by('user') });
export const last = (s: InteractionSession): CommitRecord => s.log.records.at(-1)!;
export const actOf = (s: InteractionSession, id = last(s).id): AnalysisAct => s.log.records.find((one) => one.id === id)!.value as AnalysisAct;

/** The values of a column, or that it is not there. */
export async function column(s: InteractionSession, name = 'z', table = 'rides'): Promise<unknown> {
  const rows = await s.viewQuery({ table, columns: [name], limit: 9 });
  return rows.ok ? rows.rows.map((row) => row[name]) : 'nothing';
}
export const times = (n: number) => [n, 2 * n, 3 * n];

/** Does an agent get this column under that id? */
export async function agentTakes(s: InteractionSession, id: string, name = 'z', table = 'rides', of = 'm'): Promise<boolean> {
  const { commit, gap } = await s.declareAnalysis(id, { def: record(9, name, table, of), cause: by('agent'), table });
  expect(commit === undefined).toBe(gap?.code === 'guard-failed');
  return commit !== undefined;
}
