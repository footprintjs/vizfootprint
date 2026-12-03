/**
 * BYTE-IDENTITY: a record with no claim keeps its bytes, and so does every
 * reply about it. The fixture beside this file was written by THIS scenario
 * run against release 3.1.0 (`43f6d6c`), before claims existed; the test
 * replays it now and compares the JSON character for character. Only clock
 * readings are masked (ISO times and commit `ts`), never a shape.
 *
 * Re-generate (only against 3.1.0): VZF_WRITE_BYTES=1 npx vitest run src/session/claims/noClaim.bytes.test.ts
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { buildDashboard } from '../../def/index.js';
import { vizAsTools } from '../../agent/vizAsTools.js';
import { makeDashboardDef } from '../dashboard.fixture.js';
import type { Cause } from '../../cause/index.js';

const FIXTURE = new URL('./noClaim.bytes.test.json', import.meta.url);
const person = (intent: string): Cause => ({ requestedBy: 'user', computedBy: 'user', intent });
const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/;
const masked = (value: unknown): string =>
  JSON.stringify(value, (key, v: unknown) => (key === 'ts' && typeof v === 'number' ? 0 : typeof v === 'string' && ISO.test(v) ? '<time>' : v), 1);

async function scenario(): Promise<Record<string, unknown>> {
  const s = buildDashboard(makeDashboardDef()).createSession();
  const out: Record<string, unknown> = {};
  const pick = await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause: person('formal') });
  const drag = await s.dispatch({ verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 120], cause: person('mid prices') });
  const bookmark = s.bookmark('Formal mid prices');
  const saved = s.saveSelection('formal', { viewId: 'bar' });
  const pickId = pick.ok ? pick.commit!.id : 'never';
  const bookmarkId = bookmark.ok ? bookmark.bookmark.id : 'never';
  const savedId = saved.ok ? saved.saved.id : 'never';
  out.note = await s.dispatch({
    verb: 'describe', viewId: 'note:n1', slot: 'caption', cause: person('write it down'),
    record: { text: 'Formal wear, mid prices: 12 dresses. See the pick, the mark and the picture.', author: { kind: 'human', by: 'an analyst' }, refs: [{ span: [41, 49], commit: pickId, label: 'the pick' }, { span: [51, 59], bookmark: bookmarkId }, { span: [68, 75], saved: savedId, label: 'formal' }] },
  });
  out.view = await s.dispatch({ verb: 'describe', viewId: 'bar', slot: 'caption', cause: person('caption'), record: { text: 'Counts by category.', author: { kind: 'human' }, refs: [{ span: [0, 6], commit: drag.ok ? drag.commit!.id : 'never' }] } });
  out.refused = await s.dispatch({ verb: 'describe', viewId: 'note:n2', slot: 'caption', cause: person('bad'), record: { text: 'x', author: { kind: 'human' }, refs: [{ span: [0, 9], commit: pickId }] } });
  const agent = vizAsTools(s, { as: 'agent' });
  out.agentDescribe = await agent.call('viz.dispatch', { verb: 'describe', viewId: 'dashboard', slot: 'caption', intent: 'sum up', record: { text: 'Mid-priced formal wear.', author: { kind: 'agent', model: 'm' }, levels: ['statistic'], basis: { filters: {} }, refs: [{ span: [0, 11], commit: pickId }] } });
  out.agentPropose = await agent.call('viz.dispatch', { verb: 'describe', viewId: 'note:n3', slot: 'caption', intent: 'propose', proposal: true, record: { text: 'Formal rises with price.', author: { kind: 'agent', model: 'm' }, levels: ['trend'], basis: {}, refs: [{ span: [0, 6], bookmark: bookmarkId }] } });
  out.overview = await s.overview();
  out.whatsHere = await agent.call('viz.whats_here');
  s.forgetBookmark('Formal mid prices');
  out.afterForget = (await s.overview()).notes;
  return out;
}

describe('a record with no claim keeps its bytes, and so does every reply about it', () => {
  it('describe replies, a refusal, the overview and whats_here equal what 3.1.0 served', async () => {
    const now = masked(await scenario());
    if (process.env.VZF_WRITE_BYTES === '1') writeFileSync(FIXTURE, now);
    expect(now).toBe(readFileSync(FIXTURE, 'utf8'));
  });
});
