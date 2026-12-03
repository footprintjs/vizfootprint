/**
 * A `viz.whats_here` delta in which ONLY a check changed: the words, the
 * cursor and every other part stayed, and the record's answer to a claim
 * moved under them. Both forms of `applySurfaceDelta` rebuild the right
 * answer from it, never a stale `ok: true`.
 *
 * | what moved under the words                         | port                          | the delta                       | rebuilt answer                                  |
 * |----------------------------------------------------|-------------------------------|---------------------------------|-------------------------------------------------|
 * | a bookmark cited beside a claim (no claim on it: a claim is made about a commit) forgotten by another session | plain (`asOf`) | carries `notes` | `not-held`, equal to a whole answer read now |
 * | the same                                           | budgeted, with a read grant   | carries `notes`                 | the same, by `{ budgetedOverview: true }`       |
 * | the file source refreshed (rows replaced)          | plain and budgeted            | carries `notes`                 | `not-checked`, `data-replaced`                  |
 * | two reads at one position either side of the move, then an act; `since` either read | plain | the whole answer (`served: 'full'`): the position named two answers | the answer read now, `not-held` |
 * | the same                                           | budgeted, with a read grant   | a delta from each read's own position (`madeFrom` names that read) | the answer read now, never a stale `cites` |
 */
import { describe, expect, it } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildDashboard, buildDashboardAsync } from '../def/index.js';
import type { DashboardDef } from '../def/index.js';
import { fileSource } from '../source/file.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import type { InteractionSession } from '../session/index.js';
import { vizAsTools } from './vizAsTools.js';
import { applySurfaceDelta } from './narrow.js';
import type { VizToolsPort } from './index.js';

type Answer = Record<string, unknown>;
const cause = { requestedBy: 'user', computedBy: 'user' } as const;
const here = async (port: VizToolsPort, args?: Record<string, unknown>) => (await port.call('viz.whats_here', args)) as Answer;
const positionOf = (answer: Answer): string => {
  const basis = answer['basis'] as Record<string, string>;
  return basis['readPosition'] ?? basis['asOf']!;
};
const checkIn = (answer: Answer, ref = 0): unknown => (answer['notes'] as { prose: { refs: { check?: unknown }[] }[] }[])[0]!.prose[0]!.refs[ref]!.check;
const grantFor = (session: InteractionSession) => Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true });

/** A note claiming 8 at the Formal pick and citing, beside it, a bookmark on that pick (a bookmark carries no claim: a claim is made about a commit). */
async function noteOnBookmark(s: InteractionSession) {
  const picked = await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause });
  if (!picked.ok) throw new Error('pick');
  const b = s.bookmark('formal');
  if (!b.ok) throw new Error('bookmark');
  const wrote = await s.dispatch({ verb: 'describe', viewId: 'note:n1', slot: 'caption', cause, record: { text: '8 at the mark', author: { kind: 'human' }, refs: [{ span: [0, 1], commit: picked.commit!.id, claim: { measure: 'rows', value: 8 } }, { span: [5, 13], bookmark: b.bookmark.id }] } });
  if (!wrote.ok) throw new Error('describe');
  return { pick: picked.commit!.id };
}

/** Read A, let `move` change only the check, ask since A, and rebuild — through the plain port or the budgeted one. */
async function onlyTheCheckMoved(s: InteractionSession, move: () => Promise<void>, budgeted: boolean) {
  const grant = grantFor(s);
  const port = budgeted ? vizAsTools(s, { overviewMaxBytes: 200_000, readPosition: () => grant }) : vizAsTools(s);
  const first = await here(port);
  const words = JSON.stringify((first['notes'] as { prose: { text: string }[] }[])[0]!.prose[0]!.text);
  await move();
  const delta = await here(port, { since: positionOf(first) });
  const rebuilt = budgeted ? applySurfaceDelta(first, delta, { budgetedOverview: true }) : applySurfaceDelta(first, delta);
  const now = await here(port);
  return { first, delta, rebuilt, now, words };
}

describe('a delta in which only a check changed', () => {
  it.each([[false], [true]])('the cited bookmark forgotten elsewhere (budgeted: %s): the delta carries notes, and the rebuilt answer says not-held', async (budgeted) => {
    const dash = buildDashboard(makeDashboardDef());
    const s = dash.createSession();
    const { pick } = await noteOnBookmark(s);
    const { first, delta, rebuilt, now, words } = await onlyTheCheckMoved(s, async () => {
      expect(dash.createSession().forgetBookmark('formal').ok).toBe(true);
    }, budgeted);
    expect([checkIn(first), checkIn(first, 1)]).toEqual([{ status: 'holds', recorded: 8, at: pick }, { status: 'cites', at: pick }]);
    expect((delta['since'] as Record<string, unknown>)['served']).toBe('delta');
    expect(Object.hasOwn(delta, 'notes')).toBe(true); // the part whose check moved is sent, though its words did not
    expect(JSON.stringify((delta['notes'] as { prose: { text: string }[] }[])[0]!.prose[0]!.text)).toBe(words);
    expect(rebuilt.ok).toBe(true);
    if (!rebuilt.ok) return;
    expect([checkIn(rebuilt.answer), checkIn(rebuilt.answer, 1)]).toEqual([{ status: 'holds', recorded: 8, at: pick }, { status: 'not-held' }]);
    expect(JSON.stringify(rebuilt.answer)).toBe(JSON.stringify(now));
  });

  it.each([[false], [true]])('the file source refreshed (budgeted: %s): the rebuilt answer says data-replaced, never holds', async (budgeted) => {
    const dir = await mkdtemp(join(tmpdir(), 'vf-claim-delta-'));
    try {
      const file = join(dir, 'data.csv');
      await writeFile(file, 'id,price,rating,category\n1,40,3,Formal\n2,160,5,Formal\n3,220,2,Party\n');
      const def: DashboardDef = { ...makeDashboardDef(), data: { data: { source: { format: 'csv', via: 'file', at: file }, key: 'id' } } };
      const dash = await buildDashboardAsync(def, { sources: [fileSource] });
      const s = dash.createSession();
      const picked = await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause });
      const pick = picked.ok ? picked.commit!.id : 'never';
      expect((await s.dispatch({ verb: 'describe', viewId: 'note:n1', slot: 'caption', cause, record: { text: '2 formal', author: { kind: 'human' }, refs: [{ span: [0, 1], commit: pick, claim: { measure: 'rows', value: 2 } }] } })).ok).toBe(true);
      const { first, delta, rebuilt, now } = await onlyTheCheckMoved(s, async () => {
        await writeFile(file, 'id,price,rating,category\n1,40,3,Formal\n2,160,5,Formal\n4,90,4,Formal\n');
        expect((await dash.refresh()).tables['data']).toMatchObject({ changed: true });
      }, budgeted);
      expect(checkIn(first)).toEqual({ status: 'holds', recorded: 2, at: pick });
      expect(Object.hasOwn(delta, 'notes')).toBe(true);
      expect(rebuilt.ok).toBe(true);
      if (!rebuilt.ok) return;
      expect(checkIn(rebuilt.answer)).toEqual({ status: 'not-checked', at: pick, reason: 'data-replaced' });
      expect(JSON.stringify(rebuilt.answer)).toBe(JSON.stringify(now));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it.each([[false], [true]])('the check is content the answer is named from (budgeted: %s): two reads either side of the move, then an act — from either held answer the rebuilt answer is the one read now', async (budgeted) => {
    const dash = buildDashboard(makeDashboardDef());
    const s = dash.createSession();
    await noteOnBookmark(s);
    const grant = grantFor(s);
    const port = budgeted ? vizAsTools(s, { overviewMaxBytes: 200_000, readPosition: () => grant }) : vizAsTools(s);
    const apply = (held: Answer, reply: Answer) => (budgeted ? applySurfaceDelta(held, reply, { budgetedOverview: true }) : applySurfaceDelta(held, reply));
    const before = await here(port);
    expect(dash.createSession().forgetBookmark('formal').ok).toBe(true);
    const after = await here(port);
    expect(checkIn(after, 1)).toEqual({ status: 'not-held' });
    await s.dispatch({ verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 130], cause });
    const now = await here(port);
    for (const held of [before, after]) {
      const reply = await here(port, { since: positionOf(held) });
      const rebuilt = apply(held, reply);
      expect(rebuilt.ok).toBe(true);
      if (rebuilt.ok) expect(JSON.stringify(rebuilt.answer)).toBe(JSON.stringify(now)); // the answer read now: `not-held`, never a stale `cites`
    }
    if (!budgeted) {
      // without a read grant the two answers share the cursor's position, so the port cannot prove a delta from it
      // and sends the whole answer, saying why; over either held answer that whole answer is the answer
      expect(positionOf(after)).toBe(positionOf(before));
      const reply = await here(port, { since: positionOf(before) });
      expect(reply['since']).toMatchObject({ served: 'full', reason: 'not-held' });
      const rebuilt = apply(before, reply);
      expect(rebuilt.ok && checkIn(rebuilt.answer, 1)).toEqual({ status: 'not-held' });
    }
  });
});
