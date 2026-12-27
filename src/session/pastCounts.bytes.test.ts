/**
 * AT THE HEAD NOTHING CHANGES, AND BEHIND IT OVER THE SAME DATA NOTHING
 * CHANGES. This scenario was run against main `89eb629`, before a past
 * position's counts were judged; the SHA-256 below is of its JSON there
 * (clock readings masked: ISO times and commit `ts`, never a shape). It reads
 * over a versioned source, at every position a count is served at today:
 *
 *   - before any refresh: at the head, behind it, on another branch, and back;
 *   - after a refresh that brings the same version (not a replacement);
 *   - after a replacement, at the head only (the present reads today's rows).
 *
 * Each reading is the whole `overview({ rowCounts: true })`, the whole
 * `viz.whats_here` answer and two windows (`viewQuery` for a chart and for
 * the whole dashboard). To see the bytes the hash stands for, run this
 * scenario on `89eb629` and print `masked(served)`.
 *
 * Historical comparisons put back the 3.x revision for the same definition
 * and the 3.x offer stamp for the same cursor. The original fixture is retained.
 */
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { buildDashboardAsync } from '../def/index.js';
import type { DashboardDef, SourceAdapter } from '../def/index.js';
import type { Row } from '../data/index.js';
import { vizAsTools } from '../agent/vizAsTools.js';
import { linkedDef, person, SALES } from './rowCount.fixture.js';
import { withNames3x } from '../def/revision.coverage.helpers.js';
import { withoutOverviewAdditions } from './overviewAdditions.coverage.helpers.js';
import type { DispatchAction, InteractionSession } from './index.js';
import { allCalculations } from '../calculations/index.js';

/** Main `89eb629`'s bytes for this scenario. */
const MAIN_SHA256 = '7f152162a9e1373bf25412f85d8940b88bd7f4c84db0a1942452c674313d1e30';
const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/;
const masked = (value: unknown): string =>
  JSON.stringify(value, (key, v: unknown) => (key === 'ts' && typeof v === 'number' ? 0 : typeof v === 'string' && ISO.test(v) ? '<time>' : v), 1);

async function reading(s: InteractionSession): Promise<Record<string, unknown>> {
  return {
    overview: await s.overview({ rowCounts: true }),
    whatsHere: await vizAsTools(s).call('viz.whats_here'),
    windowC: await s.viewQuery({ viewId: 'C' }),
    whole: await s.viewQuery(),
  };
}
async function act(s: InteractionSession, action: DispatchAction): Promise<string> {
  const r = await s.dispatch(action);
  if (!r.ok || r.commit === undefined) throw new Error(`act refused: ${JSON.stringify(r)}`);
  return r.commit.id;
}

async function scenario(): Promise<{ served: Record<string, unknown>; def: DashboardDef }> {
  let current = { rows: SALES as readonly Row[], version: 'v1' };
  const carrier: SourceAdapter = {
    via: 'http',
    open: async () => ({ capabilities: { live: false, pushdown: false as const }, snapshot: async () => ({ rows: current.rows.map((r) => ({ ...r })), version: current.version, retrievedAt: 'now' }), close: async () => {} }),
  };
  const def = { ...linkedDef(), data: { sales: { source: { format: 'rows', via: 'http', at: 'https://example.test/sales' }, key: 'id' } }, analyses: { revenue: { builtin: 'formula', expression: 'units * price', name: 'revenue', table: 'sales' } } } as unknown as DashboardDef;
  const dash = await buildDashboardAsync(def, { analyses: allCalculations, sources: [carrier] });
  const s = dash.createSession();
  const out: Record<string, unknown> = {};
  const pick = await act(s, { verb: 'select', viewId: 'B', field: 'region', value: 'North', cause: person('the north') });
  out.pick = await reading(s);
  const brush = await act(s, { verb: 'filter', viewId: 'A', field: 'units', range: [10, 40], cause: person('mid sizes') });
  out.brush = await reading(s);
  s.seek(pick);
  out.behind = await reading(s);
  await act(s, { verb: 'select', viewId: 'B', field: 'region', value: 'South', cause: person('a branch') });
  out.branch = await reading(s);
  s.seek(brush);
  out.otherBranch = await reading(s);
  await dash.refresh(['sales']); // the same rows, the same version: not a replacement
  out.sameVersion = await reading(s);
  s.seek(s.head!);
  out.head = await reading(s);
  current = { rows: SALES.slice(0, 6), version: 'v2' };
  await dash.refresh(['sales']);
  out.replacedAtHead = await reading(s);
  return { served: out, def };
}

describe('the head, and a past position over the same data, are served as main served them', () => {
  it('every reading hashes to main\'s bytes', async () => {
    const { served, def } = await scenario();
    const asMain = masked(withoutOverviewAdditions(withNames3x(served, def))); // the keys added since taken off (`./overviewAdditions.coverage.helpers.ts`)
    if (process.env['PRINT_PAST_COUNTS'] !== undefined) process.stdout.write(`${createHash('sha256').update(asMain).digest('hex')}\n`);
    expect(createHash('sha256').update(asMain).digest('hex')).toBe(MAIN_SHA256);
    expect(asMain).not.toBe(masked(served)); // the readings DO carry the revision, so the mapping is not idle
    expect(JSON.stringify(served)).not.toContain('notJudged');
  });
});
