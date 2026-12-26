// @example Bring the calculations of the library along by name, as version 12 will ask for, and see that nothing changes.
import assert from 'node:assert/strict';
import { correlation, formula } from 'vizfootprint/calculations';
import { buildDashboard } from 'vizfootprint/def';
import { serializeLog } from 'vizfootprint/log';

const def = {
  data: { sales: { key: 'id', rows: [{ id: 'a', price: 2, units: 9 }, { id: 'b', price: 4, units: 5 }, { id: 'c', price: 5, units: 4 }, { id: 'd', price: 8, units: 1 }] } },
  defaultTable: 'sales',
  actors: { bars: { actor: 'user', label: 'Sales' } },
  analyses: {
    earned: { builtin: 'formula', table: 'sales', name: 'earned', expression: 'price * units' },
    together: { builtin: 'correlation', x: 'price', y: 'units' },
  },
};
const cause = { requestedBy: 'user', computedBy: 'user', intent: 'does a higher price sell less?' };

/** The two calculations on one page: what they answer, the column that landed, and the session as it is saved. */
async function asked(dashboard) {
  const session = dashboard.createSession();
  await session.declareAnalysis('earned', { cause });
  const { result } = await session.declareAnalysis('together', { cause });
  return { together: result, earned: await earnedOf(session), saved: serializeLog(session.log.records) };
}
const earnedOf = async (session) => (await session.viewQuery({ columns: ['earned'] })).rows.map((row) => row.earned);

// Version 11 has them all. Version 12 will have the ones that the page brings, so this line is all that a page adds.
const today = buildDashboard(def);
const withLine = buildDashboard(def, { analyses: [correlation, formula] });

const [before, after] = [await asked(today), await asked(withLine)];
assert.deepEqual(after.earned, [18, 20, 20, 8]);
assert.deepEqual(after, before);

// A session that was saved before the line was there opens with it.
const opened = withLine.createSession();
assert.equal((await opened.replay(before.saved)).ok, true);
assert.deepEqual([await earnedOf(opened), opened.gaps()], [before.earned, []]);
