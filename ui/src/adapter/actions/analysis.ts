import { type OpName, OPS_VERSION } from 'vizfootprint/def';
import type { AggregatePick } from '../model/tables.js';
import type { SessionView } from '../session/contract.js';
import type { ActionContext } from './context.js';

/** The proposals on the table, as the wire serves them; anything malformed is dropped. */
/** The aggregate act's plain words — what it measures and what it groups by, as the cause a reader meets on the rail. */
export function aggregateIntent(name: string, pick: AggregatePick): string {
  const measures = pick.measures.map((m) => `${m.as} = ${m.op} of ${m.of}`).join(', ');
  // `[]` is the whole table as one row, and the words say so rather than leaving the group off
  const by = pick.groupBy.length === 0 ? 'over the whole table' : `by ${pick.groupBy.join(', ')}`;
  return `cut ${name}: ${measures} ${by}`;
}

type AnalysisActions = Pick<SessionView, 'analyze' | 'addColumn' | 'addAggregate'>;

export function analysisActions(context: ActionContext): AnalysisActions {
  const { cause, dispatch } = context;

  return {
    async analyze(analysisId, intent) {
      return dispatch({ verb: 'analyze', analysisId, cause: cause(intent ?? `analyze ${analysisId}`) }, { verb: 'analyze', analysisId, intent: intent ?? `analyze ${analysisId}` });
    },

    async addColumn(name, expression, opts) {
      const column = name.trim();
      const formula = expression.trim();
      const intent = `add column ${column} = ${formula}`;
      const table = opts?.table;
      const def = { builtin: 'formula' as const, expression: formula, name: column, ...(table !== undefined ? { table } : {}) };
      const body = { verb: 'analyze' as const, analysisId: column, def, ...(table !== undefined ? { table } : {}) };
      return dispatch({ ...body, cause: cause(intent) }, { ...body, intent });
    },

    async addAggregate(name, pick, opts) {
      const cut = name.trim();
      const table = opts?.table;
      const picked: AggregatePick = { groupBy: pick.groupBy.map((column) => column.trim()), measures: pick.measures.map((m) => ({ as: m.as.trim(), op: m.op, of: m.of.trim() })) };
      // The measures as the GRAMMAR states them: `{ as, expr }`, each expr a
      // reducer over one column. THE one place that shape is written down — the
      // picker offers `REDUCER_OPS` and hands back what was picked, so no screen
      // has to know what a tree looks like.
      // WHY the cast: a picked op is TEXT, and whether the grammar has it is the
      // session's to answer — this says which door judges, never that it passed.
      const measures = picked.measures.map((m) => ({ as: m.as, expr: { op: m.op as OpName, args: [{ col: m.of }] } }));
      const intent = aggregateIntent(cut, picked);
      const def = { builtin: 'aggregate' as const, name: cut, ops: OPS_VERSION, groupBy: picked.groupBy, measures, ...(table !== undefined ? { table } : {}) };
      const body = { verb: 'analyze' as const, analysisId: cut, def, ...(table !== undefined ? { table } : {}) };
      return dispatch({ ...body, cause: cause(intent) }, { ...body, intent });
    },
  };
}
