/**
 * A CORRELATION WITH NO P IS NOT A TEST.
 *
 * Over two rows a correlation is ±1 by construction and t has no degree of
 * freedom, so the default judge (the exact t test) has no p to give. The
 * false-discovery procedure must neither count that pair as a test nor reject
 * it: no ledger row, no budget spent, no commit. The default judge used to
 * answer p = 0 there: a discovery from two points.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../def/index.js';
import { SAMPLE_ROWS, makeDashboardDef } from './dashboard.fixture.js';

const analyze = { verb: 'analyze', analysisId: 'correlation', cause: { requestedBy: 'agent', computedBy: 'system' } } as const;
const sessionOver = (rows: typeof SAMPLE_ROWS) => buildDashboard(makeDashboardDef({ rows })).createSession({ as: 'agent' });

describe('the false-discovery procedure with a "no p" pair', () => {
  it('two rows: not tested — not rejected, not counted, no budget spent, nothing lands', async () => {
    const s = sessionOver(SAMPLE_ROWS.slice(0, 2));
    const before = (await s.overview()).fdr;
    await s.dispatch(analyze);
    const after = (await s.overview()).fdr;
    expect(s.ledger()).toEqual([]);
    expect(after.tests).toBe(0);
    expect(after.discoveries).toBe(0);
    expect(after.wealth).toBe(before.wealth);
    expect(s.log.records).toEqual([]);
  });

  it('three rows: a test, counted once, with the exact t p', async () => {
    const s = sessionOver([SAMPLE_ROWS[0]!, SAMPLE_ROWS[1]!, SAMPLE_ROWS[5]!]);
    await s.dispatch(analyze);
    expect((await s.overview()).fdr.tests).toBe(1);
    expect(s.ledger()).toHaveLength(1);
    // r over these three rows is about 0.98, and one degree of freedom is weak evidence
    expect(s.ledger()[0]!.pValue).toBeGreaterThan(0.05);
    expect(s.ledger()[0]!.reject).toBe(false);
  });
});
