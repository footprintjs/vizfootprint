/**
 * READING A COUNT CHANGES NOTHING ELSE, AND NOT ASKING COSTS NOTHING. This
 * scenario was run against main `9b3280b`, before `views[].rowCount` existed;
 * the SHA-256 below is of its JSON there (clock readings masked: ISO times and
 * commit `ts`, never a shape). The test runs it now and hashes it again:
 *
 *   - `overview()` is read WITHOUT the option, so it must be main's bytes as
 *     they are, with no key taken off (an overview that does not ask is the
 *     overview it was);
 *   - the whole `viz.whats_here` answer, which always asks, is compared with
 *     `rowCount` taken off every `views` row, and nothing else.
 *
 * The scenario reads at every kind of position the count can be asked at: a
 * brush, a pick, a seek behind the head and back, a clear under each
 * `onClear`, and a link edit. At each it records the cursor and the log's
 * length before and after, so a count that moved the cursor, landed a commit
 * or changed any other part fails here. To see the bytes the hash stands for,
 * run this scenario on `9b3280b` and print `masked(served)`.
 *
 * Since 4.0.0 the definition's revision is `r-sha256:` and 64 hex; the answer
 * carries it on `basis`. The comparison puts back the revision main wrote for
 * the same def (`../def/revision.coverage.helpers.ts`), and nothing else.
 */
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { buildDashboard } from '../def/index.js';
import { vizAsTools } from '../agent/vizAsTools.js';
import { linkedDef, person } from './rowCount.fixture.js';
import { withRevision3x } from '../def/revision.coverage.helpers.js';
import type { InteractionSession } from './index.js';

/** Main `9b3280b`'s bytes for this scenario (hashed there, before the count existed). */
const MAIN_SHA256 = '23a801c2cf66f1a822b4b94cd476a194726ab516cc50b3265117095f80f764a2';
const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/;
const masked = (value: unknown): string =>
  JSON.stringify(value, (key, v: unknown) => (key === 'ts' && typeof v === 'number' ? 0 : typeof v === 'string' && ISO.test(v) ? '<time>' : v), 1);
/** `rowCount` taken off every `views` row, and nothing else. */
const withoutRowCount = (value: unknown): unknown =>
  JSON.parse(JSON.stringify(value, (key, v: unknown) =>
    key === 'views' && Array.isArray(v)
      ? v.map((row: unknown) => (row !== null && typeof row === 'object' ? Object.fromEntries(Object.entries(row).filter(([k]) => k !== 'rowCount')) : row))
      : v));

async function reading(s: InteractionSession): Promise<Record<string, unknown>> {
  const before = { cursor: s.cursor(), commits: s.log.records.length };
  const overview = await s.overview();
  const whatsHere = await vizAsTools(s).call('viz.whats_here');
  return { before, overview, whatsHere, after: { cursor: s.cursor(), commits: s.log.records.length } };
}

async function act(s: InteractionSession, action: Parameters<InteractionSession['dispatch']>[0]): Promise<string> {
  const r = await s.dispatch(action);
  if (!r.ok || r.commit === undefined) throw new Error(`act refused: ${JSON.stringify(r)}`);
  return r.commit.id;
}

async function scenario(): Promise<Record<string, unknown>> {
  const s = buildDashboard(linkedDef()).createSession();
  const out: Record<string, unknown> = {};
  out.start = await reading(s);
  const brush = await act(s, { verb: 'filter', viewId: 'A', field: 'units', range: [10, 40], cause: person('mid sizes') });
  out.brush = await reading(s);
  await act(s, { verb: 'select', viewId: 'B', field: 'region', value: 'North', cause: person('the north') });
  out.pick = await reading(s);
  out.again = await reading(s); // the same position read twice
  const head = s.cursor()!;
  s.seek(brush);
  out.behind = await reading(s);
  s.seek(head);
  out.back = await reading(s);
  await act(s, { verb: 'select', viewId: 'B', field: 'region', value: null, cause: person('clear') });
  out.cleared = await reading(s);
  await act(s, { verb: 'link', source: 'A', kind: 'interval', target: 'C', response: 'filter', cause: person('filter C') });
  out.linked = await reading(s);
  await act(s, { verb: 'filter', viewId: 'A', field: 'units', range: [100, 200], cause: person('none kept') });
  out.empty = await reading(s);
  return out;
}

describe('a count read changes no other part of the overview, and moves nothing', () => {
  it('the overview not asked carries no count; with `rowCount` taken off the agent\'s `views` rows, every reading hashes to what main served; the cursor and the log are the same before and after each read', async () => {
    const served = await scenario();
    for (const r of Object.values(served) as { overview: unknown }[]) expect(JSON.stringify(r.overview)).not.toContain('"rowCount"');
    // 4.0.0 names the definition with `r-sha256:` and 64 hex where main wrote `r-<8 hex>`: with this head's revision put back
    // as the one main wrote for the same def, and nothing else, the bytes are main's
    expect(createHash('sha256').update(masked(withoutRowCount(withRevision3x(served, linkedDef())))).digest('hex')).toBe(MAIN_SHA256);
    expect(masked(served)).not.toBe(masked(withoutRowCount(served))); // the agent's answers ARE counted, so the comparison is not idle
    for (const r of Object.values(served) as { before: unknown; after: unknown }[]) expect(r.after).toEqual(r.before);
  });
});
