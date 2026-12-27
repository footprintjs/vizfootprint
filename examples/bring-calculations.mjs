// @example Bring the calculations that a page uses along by name, and see what a page without them says of a saved session.
import assert from 'node:assert/strict';
import { correlation, formula } from 'vizfootprint/calculations';
import { buildDashboard, openSession } from 'vizfootprint/def';
import { serializeLog } from 'vizfootprint/log';

const sales = {
  data: { sales: { key: 'id', rows: [{ id: 'a', price: 2, units: 9 }, { id: 'b', price: 4, units: 5 }, { id: 'c', price: 5, units: 4 }, { id: 'd', price: 8, units: 1 }] } },
  defaultTable: 'sales',
  actors: { bars: { actor: 'user', label: 'Sales' } },
};
const def = {
  ...sales,
  analyses: {
    earned: { builtin: 'formula', table: 'sales', name: 'earned', expression: 'price * units' },
    together: { builtin: 'correlation', x: 'price', y: 'units' },
  },
};
const cause = { requestedBy: 'user', computedBy: 'user', intent: 'does a higher price sell less?' };
const earnedOf = async (session) => (await session.viewQuery({ columns: ['earned'] })).rows.map((row) => row.earned);

// The page names the two that it uses, and a bundler leaves the other ten out.
const session = buildDashboard(def, { analyses: [correlation, formula] }).createSession();
await session.declareAnalysis('earned', { cause });
await session.declareAnalysis('together', { cause });
assert.deepEqual(await earnedOf(session), [18, 20, 20, 8]);

// A page that does not bring them does not open that definition, and says what to write.
const refused = openSession(def);
assert.equal(refused.ok, false);
assert.match(refused.refusals[0], /the page did not bring the "formula" calculation — import \{ formula \} from "vizfootprint\/calculations"/);

// A session that was saved with them opens on a page that has only one: every step is there, and one column is missing, with the reason.
const saved = serializeLog(session.log.records);
const opened = buildDashboard(sales, { analyses: [correlation] }).createSession();
await opened.replay(saved);
assert.equal(opened.log.records.length, session.log.records.length);
assert.match(opened.gaps()[0].detail, /the page did not bring the "formula" calculation, only correlation/);
