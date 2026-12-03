/**
 * READING A COUNT CHANGES NOTHING ELSE. The fixture beside this file was
 * written by THIS scenario run against main `9b3280b`, before `views[].rowCount`
 * existed; the test replays it now, takes `rowCount` off every `views` row
 * (and nothing else), and compares the JSON character for character. Only
 * clock readings are masked (ISO times and commit `ts`), never a shape.
 *
 * The scenario reads at every kind of position the count can be asked at: a
 * brush, a pick, a seek behind the head and back, a clear under each
 * `onClear`, and a link edit. At each it records the cursor, the log's length,
 * `overview()` and the whole `viz.whats_here` answer, so a count that moved
 * the cursor, landed a commit or changed any other part fails here.
 *
 * THE FIXTURE IS PINNED by its sha256, so it cannot be rewritten silently.
 * Re-generate only against `9b3280b`:
 * VZF_WRITE_BYTES=1 npx vitest run src/session/rowCount.bytes.test.ts
 */
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { buildDashboard } from '../def/index.js';
import { vizAsTools } from '../agent/vizAsTools.js';
import { linkedDef, person } from './rowCount.fixture.js';
import type { InteractionSession } from './index.js';

const FIXTURE = new URL('./rowCount.bytes.test.json', import.meta.url);
/** Main `9b3280b`'s bytes for this scenario (written there, before the count existed). */
const FIXTURE_SHA256 = '23a801c2cf66f1a822b4b94cd476a194726ab516cc50b3265117095f80f764a2';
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
  it('the fixture is still main `9b3280b`\'s bytes: its sha256 is the pinned one', () => {
    expect(createHash('sha256').update(readFileSync(FIXTURE)).digest('hex')).toBe(FIXTURE_SHA256);
  });

  it('with `rowCount` taken off the `views` rows, every reading equals what main served; the cursor and the log are the same before and after each read', async () => {
    const served = await scenario();
    if (process.env.VZF_WRITE_BYTES === '1') writeFileSync(FIXTURE, masked(served));
    expect(masked(withoutRowCount(served))).toBe(readFileSync(FIXTURE, 'utf8'));
    expect(masked(served)).not.toBe(masked(withoutRowCount(served))); // this scenario's charts ARE counted, so the comparison is not idle
    for (const r of Object.values(served) as { before: unknown; after: unknown }[]) expect(r.after).toEqual(r.before);
  });
});
