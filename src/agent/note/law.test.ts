/**
 * THE LAW: A NOTE BINDS NOTHING.
 *
 * After a note, the counts, the selections and what the agent reads of the charts are those of a session that
 * never noted. The notes themselves are listed, so an agent can read them back.
 *
 * Generated: twin sessions run the same seeded script of acts (selections, filters, clears, a bookmark); one of
 * them also writes notes between the acts (new notes and edits of its own, with refs to commits, to the bookmark,
 * in typed links and as spans). After every step both are read the way an agent reads them: every part of
 * `whats_here` but the four that name the record's position (`asOf`, `time`, `paths` and the envelope's `basis`:
 * a note is a commit, so the cursor moves) and `notes` itself; the rows of each view (`viz.rows`); and the rows
 * selected (`session.selectedRows`). A note's commit shifts the ids of the commits after it, so the noting twin's
 * commit ids are read as the twin's ids for the same acts (one map, built from the acts themselves).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDashboard, vizAsTools } from '../index.js';
import type { VizToolResult } from '../index.js';
import { makeDashboardDef } from '../../session/dashboard.fixture.js';
import type { InteractionSession } from '../../session/index.js';

/** The parts that name where the record stands, and the notes: the only ones a note may move. */
const MAY_MOVE = new Set(['asOf', 'time', 'paths', 'basis', 'notes']);
const VIEWS = ['bar', 'scatter', 'cluster', 'display'];

/** mulberry32: a small seeded generator (a failing seed is run again by its number). */
function seeded(seed: number): (n: number) => number {
  let a = seed >>> 0;
  return (n) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
}

const twin = (): { session: InteractionSession; port: ReturnType<typeof vizAsTools> } => {
  const session = buildDashboard(makeDashboardDef()).createSession();
  return { session, port: vizAsTools(session, { notes: { model: 'model-a' }, gestures: ['rows'] }) };
};

/** A value with every id the map knows read as its twin's (an id, or the position stamp `o-<id>`). */
function renamed(value: unknown, ids: ReadonlyMap<string, string>): unknown {
  if (typeof value === 'string') {
    if (ids.has(value)) return ids.get(value);
    if (value.startsWith('o-') && ids.has(value.slice(2))) return `o-${ids.get(value.slice(2))!}`;
    return value;
  }
  if (Array.isArray(value)) return value.map((v) => renamed(v, ids));
  if (value !== null && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, renamed(v, ids)]));
  return value;
}

/** Everything an agent reads of the charts, the counts and the selections. */
async function reads(t: ReturnType<typeof twin>): Promise<Record<string, unknown>> {
  const here = await t.port.call('viz.whats_here');
  const parts = Object.fromEntries(Object.entries(here).filter(([part]) => !MAY_MOVE.has(part)));
  const rows: Record<string, VizToolResult> = {};
  for (const viewId of VIEWS) rows[viewId] = await t.port.call('viz.rows', { viewId, limit: 50 });
  return { parts, rows, selected: await t.session.selectedRows() };
}

const CATEGORIES = ['Casual', 'Formal', 'Party', 'Work', 'Summer'];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-01-02T03:04:05Z'));
});
afterEach(() => vi.useRealTimers());

describe('THE LAW: a note binds nothing', () => {
  it.each(Array.from({ length: 40 }, (_, seed) => seed))('seed %i: the noting twin reads as the twin that never noted', async (seed) => {
    const pick = seeded(seed);
    const [plain, noting] = [twin(), twin()];
    const ids = new Map<string, string>();
    const actCommits: string[] = [];
    const written: { id: string; text: string }[] = [];
    let bookmark: string | undefined;
    for (let step = 0; step < 8; step++) {
      // an act, on both twins
      const kind = pick(5);
      let act: Record<string, unknown> | undefined;
      if (kind === 0) act = { verb: 'select', viewId: 'bar', field: 'category', value: CATEGORIES[pick(CATEGORIES.length)] };
      if (kind === 1) act = { verb: 'filter', viewId: 'scatter', field: 'price', range: [50 + pick(20), 80 + pick(30)] };
      if (kind === 2) act = { verb: 'select', viewId: 'bar', field: 'category', value: null };
      if (act !== undefined) {
        const [a, b] = [await plain.port.call('viz.dispatch', act), await noting.port.call('viz.dispatch', act)];
        expect(b['ok']).toBe(a['ok']);
        const [idA, idB] = [(a['commit'] as { id?: string } | undefined)?.id, (b['commit'] as { id?: string } | undefined)?.id];
        if (idA !== undefined && idB !== undefined) {
          ids.set(idB, idA);
          actCommits.push(idB);
        }
      }
      // a bookmark on the last act (where the cursor stands is the record's position, which a note moves)
      if (kind === 3 && bookmark === undefined && actCommits.length > 0) {
        const last = actCommits.at(-1)!;
        const [a, b] = [plain.session.bookmark('here', ids.get(last), 'agent'), noting.session.bookmark('here', last, 'agent')];
        if (!a.ok || !b.ok) throw new Error('fixture bookmark did not land');
        bookmark = b.bookmark.id;
        expect(a.bookmark.id).toBe(bookmark);
      }
      // a note, on one twin only: a new one or an edit of its own, citing what the record holds
      if (pick(2) === 0) {
        const cites = actCommits.length > 0 ? actCommits[pick(actCommits.length)]! : undefined;
        const words = `Finding ${String(step)}`;
        const typed = pick(2) === 0;
        const text = cites === undefined ? words : typed ? `[${words}](#${cites}) holds.` : `${words} holds.`;
        const refs = cites !== undefined && !typed ? [{ span: [0, words.length], commit: cites }, ...(bookmark !== undefined ? [{ span: [0, 7], bookmark }] : [])] : undefined;
        const edit = written.length > 0 && pick(3) === 0 ? written[pick(written.length)]!.id : undefined;
        const answer = await noting.port.call('viz.note', { text, ...(refs !== undefined ? { refs } : {}), ...(edit !== undefined ? { id: edit } : {}) });
        expect(answer, JSON.stringify(answer)).toMatchObject({ ok: true, verb: 'describe' });
        const id = answer['note'] as string;
        const stored = ((answer['described'] as { text: string }).text);
        const at = written.findIndex((w) => w.id === id);
        if (at >= 0) written[at] = { id, text: stored };
        else written.push({ id, text: stored });
      }
      // read both: what the charts, the counts and the selections say is the same
      expect(renamed(await reads(noting), ids)).toEqual(await reads(plain));
      // and the notes are listed, so an agent reads them back
      const listed = (await noting.port.call('viz.whats_here', { of: ['notes'] }))['notes'] as { id: string; prose: { slot: string; text: string }[] }[];
      expect(listed.map((n) => ({ id: n.id, text: n.prose.find((p) => p.slot === 'caption')!.text }))).toEqual(written);
      expect((await plain.port.call('viz.whats_here', { of: ['notes'] }))['notes']).toEqual([]);
    }
  });

  it('a note lands in the prose plane only: one commit, under the note\'s own lane, and no selection, filter or binding moves', async () => {
    const t = twin();
    await t.port.call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' });
    const before = await reads(t);
    const commits = t.session.log.records.length;
    const answer = await t.port.call('viz.note', { text: '[Formal](#s1) sells.' });
    expect(t.session.log.records).toHaveLength(commits + 1);
    expect(t.session.log.records.at(-1)).toMatchObject({ viewId: 'prose:note:n1', field: 'caption' });
    expect(answer).toMatchObject({ ok: true, note: 'n1' });
    expect(await reads(t)).toEqual(before);
  });
});
