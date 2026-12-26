/** LOGS WRITTEN BY HAND, for steps that a session of this version would not write: an older one, or one of another dashboard. */
import type { BuiltinAnalysisDecl, DashboardDef } from '../def/index.js';
import type { CommitRecord } from '../log/index.js';
import type { AnalysisAct } from '../session/namespaces.js';
import { sessionRecord } from './index.js';

export type HandStep = Pick<CommitRecord, 'viewId' | 'field' | 'value'> & Partial<CommitRecord>;

/** The commits `s1`, `s2`, … in the order in which they landed, each on the one before it unless it names another parent. */
export function logOf(...steps: readonly HandStep[]): readonly CommitRecord[] {
  return steps.map((step, at) => ({
    id: `s${at + 1}`, parent: at === 0 ? null : `s${at}`, actorMeta: { actor: 'user' }, kind: Array.isArray(step.value) ? 'interval' : 'point',
    clientViewIds: [step.viewId], predicateSQL: '', cause: { requestedBy: 'user', computedBy: 'user' }, ts: at, ...step,
  }));
}

/** A pick on a chart, or the clear of one (`null`). */
export const picked = (viewId: string, field: string, value: unknown, more: Partial<CommitRecord> = {}): HandStep => ({ viewId, field, value, ...more });

/** A calculation, as its commit says it. */
export const ran = (id: string, act: Partial<AnalysisAct> = {}, more: Partial<CommitRecord> = {}): HandStep => ({ viewId: `analysis:${id}`, field: '__analysis__', value: { id, table: 'sales', ...act }, ...more });

/** Words on a chart, on the dashboard or on a note. */
export const said = (subject: string, value: unknown, more: Partial<CommitRecord> = {}): HandStep => ({ viewId: `prose:${subject}`, field: 'title', value, ...more });

/** What the last of these steps used, as the record of them says it: the keys, the sentences about what nobody can say, and the marks. */
export function lastOf(def: DashboardDef, ...steps: readonly HandStep[]): { readonly keys: readonly string[]; readonly says: readonly string[]; readonly marks: readonly string[] } {
  const { record, reads, unknown } = sessionRecord({ def, log: logOf(...steps) });
  const { runtimeStageId, untrackedSources = [] } = record.commitLog.at(-1)!;
  return { keys: reads.get(runtimeStageId)!, says: unknown.get(runtimeStageId) ?? [], marks: [...untrackedSources] };
}

/** …and one that used just these keys, with nothing left open. */
export const uses = (...keys: readonly string[]) => ({ keys, says: [], marks: [] });

/**
 * A small dashboard: `sales` with all its rows, `shops` with a declared column, `busy` that a step fills, and charts with and
 * without layers, one of them on the table that {@link CUT} makes. `sales.shop` names a shop.
 */
export const SHOPS: DashboardDef = {
  data: {
    sales: { rows: [{ id: 'a', day: 'Mon', heat: 12, cups: 2, shop: 'n' }], key: 'id' },
    shops: { columns: { id: {}, city: {} }, key: 'id' },
    busy: { columns: { id: {}, cups: {} }, filledBy: 'busiest' },
  },
  relations: [{ from: { table: 'sales', column: 'shop' }, to: { table: 'shops', column: 'id' } }],
  actors: Object.fromEntries(['bars', 'dots', 'map'].map((viewId) => [viewId, { actor: 'user', label: viewId }])),
  encodings: [
    { viewId: 'bars', chartKind: 'bar', channels: ['x', 'y'], initial: { x: 'day', y: 'cups' } },
    { viewId: 'map', chartKind: 'point', channels: ['x'], layers: Object.entries({ sales: 'sales', shops: 'shops', busy: 'busy', cut: 'by_day' }).map(([layerId, table]) => ({ layerId, table, chartKind: 'bar', channels: ['x'] })) },
  ],
};
export const formula = (name: string, expression: string, table = 'sales'): BuiltinAnalysisDecl => ({ builtin: 'formula', table, name, expression });
export const correlation = (x: string, y: string): BuiltinAnalysisDecl => ({ builtin: 'correlation', x, y });
/** A step that makes the column `twice` of `sales`. */
export const DOUBLE = ran('double', { def: formula('twice', 'cups * 2') });
/** …and one that cuts the table `by_day` from it. */
export const CUT = ran('cut', { def: { builtin: 'aggregate', table: 'sales', name: 'by_day', ops: 1, groupBy: ['day'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'cups' }] } }] } });
/** A step that nobody here can read: a kind of a later version. */
export const LATER_KIND = ran('next', { def: { builtin: 'forecast', table: 'sales' } as never });
