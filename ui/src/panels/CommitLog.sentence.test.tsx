// @vitest-environment jsdom
/**
 * ONE TEST OVER BOTH DOORS: the commit log a person reads and the history
 * reader an agent or a host reads print the same words for every commit.
 *
 * One real session, a commit of every kind a person makes from the cockpit
 * (a point, an interval, a match, a cell, each cleared, an analysis, a
 * re-encoding). The log's chips come from the cockpit's own view; the acts come
 * from the ordinary history reader, and a value it names as omitted (a match's,
 * an analysis's) is read from `history.at()`, which carries every value. For
 * each commit the chip's badge is the sentence's "who" and the chip's body is
 * the sentence's "what" — the same words, with outside text escaped and cut in
 * the sentence (the chip prints it as given).
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { buildDashboard } from 'vizfootprint/def';
import { actSentence, actWords, openHistoryReader, openOrderedHistory, whoWords } from 'vizfootprint/session';
import { makeDashboardDef } from '../../../src/session/dashboard.fixture.js';
import { createSessionView, sessionSource } from '../adapter/sessionView.js';
import { CommitLog } from './CommitLog.js';

afterEach(cleanup);

function heatmapSession() {
  const base = makeDashboardDef();
  return buildDashboard({
    ...base,
    actors: { ...base.actors, heatmap: { actor: 'user', label: 'Price × category' } },
    capabilities: [...(base.capabilities ?? []), { viewId: 'heatmap', canProbe: true, encodings: ['cell'] }],
  }).createSession();
}

/** Every act the ordinary reader delivers, page after page. */
function deliveredActs(history: ReturnType<typeof openOrderedHistory>): Record<string, unknown>[] {
  const rows = new Map<string, unknown>(), receipts = new Map<string, unknown>();
  const store = { transaction: <T,>(key: string, run: (tx: never) => T): T => run({
    read: () => rows.get(key), write: (state: unknown) => rows.set(key, state),
    accepted: (id: string) => receipts.get(key + id), rememberAcceptance: (id: string, receipt: unknown) => receipts.set(key + id, receipt),
  } as never) };
  const grant = { session: history.session, reader: 'reader', revision: 'policy', allows: () => true };
  const reader = openHistoryReader(history, store as never, () => grant);
  const acts: Record<string, unknown>[] = [];
  while (acts.length < history.length) {
    expect(reader.qualify()).toBe('ready');
    const id = reader.issue()!;
    acts.push(...(JSON.parse(reader.page(id)) as { acts: Record<string, unknown>[] }).acts);
    expect(reader.accept(id)).toBe('accepted');
  }
  return acts;
}

describe('the commit log and the history reader say every commit the same way', () => {
  it('badge = who, body = what, for a commit of every kind the cockpit lands', async () => {
    const history = openOrderedHistory(heatmapSession(), { stream: 'both-doors', generation: 'one', dataRevision: 'rows' });
    const { session } = history;
    const land = async (action: Record<string, unknown>, actor: 'user' | 'agent' = 'user') => {
      const reply = await session.dispatch({ ...action, cause: { requestedBy: actor, computedBy: actor } } as never, { as: actor });
      expect(reply.ok).toBe(true);
    };
    await land({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' });
    await land({ verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 120] }, 'agent');
    await land({ verb: 'select', viewId: 'bar', field: 'category', values: ['Formal', 'Work'], exclude: true });
    await land({ verb: 'select', viewId: 'heatmap', fields: ['price', 'category'], values: [[100, 150], 'Formal'] });
    await land({ verb: 'analyze', analysisId: 'groupby' }, 'agent');
    await land({ verb: 'reencode', viewId: 'scatter', channel: 'x', field: 'rating' });
    await land({ verb: 'filter', viewId: 'scatter', field: 'price', range: null });
    await land({ verb: 'select', viewId: 'bar', field: 'category', value: null });
    await land({ verb: 'select', viewId: 'heatmap', fields: ['price', 'category'], values: null });

    const view = createSessionView(sessionSource(session), { as: 'user' });
    await view.refresh();
    const { container } = render(<CommitLog commits={view.getState().commits} families={false} />);
    const acts = deliveredActs(history);
    expect(acts).toHaveLength(9);
    acts.forEach((act, position) => {
      const chip = container.querySelector(`[data-commit="${String(act.id)}"]`)!;
      const body = chip.querySelector('.vzf-chip-body')!.textContent!.trim();
      expect(chip.querySelector('.vzf-badge')!.textContent).toBe(whoWords({ by: act.by }));
      const notShown = ' (its value is not shown: a kind of value this reader does not carry)';
      if (act.omitted === undefined) expect(actWords(act as never)).toBe(body);
      // an analysis's lane words need no value; a match's value is what the ordinary reader left out
      else if (act.kind === 'analyze') expect(actWords(act as never)).toBe(body + notShown);
      else expect(actWords(act as never)).toBe(`category${notShown}`);
      // the act as the history holds it, with every value: the same words as the chip, a match's included
      if (act.kind !== 'analyze') expect(actWords(history.at(position) as never)).toBe(body);
    });
    expect(actSentence(history.at(2) as never)).toBe('user: category not in {Formal, Work}');
    expect(acts.map((act) => actSentence(act as never))).toEqual([
      'user: category = Formal',
      'agent: price = 60 – 120',
      'user: category (its value is not shown: a kind of value this reader does not carry)',
      'user: price 100 – 150 and category = Formal',
      'agent (computed by system): analysis groupby (its value is not shown: a kind of value this reader does not carry)',
      'user: x = rating',
      'user: price (cleared)',
      'user: category (cleared)',
      'user: (cleared)',
    ]);
  });

  it('the same words, with outside text escaped and cut in the sentence and printed as given on the chip', async () => {
    const long = 'f'.repeat(100);
    const odd = 'a"b\nc\u202Ed';
    const session = buildDashboard({
      data: { data: { rows: [{ [long]: 'v', category: odd }, { [long]: 'w', category: 'Work' }] } },
      actors: { wide: { actor: 'user' }, bar: { actor: 'user' } },
      encodings: [
        { viewId: 'wide', chartKind: 'bar', channels: ['x'], initial: { x: long } },
        { viewId: 'bar', chartKind: 'bar', channels: ['x'], initial: { x: 'category' } },
      ],
      defaultTable: 'data',
    }).createSession();
    const history = openOrderedHistory(session, { stream: 'outside-text', generation: 'one', dataRevision: 'rows' });
    const cause = { requestedBy: 'user', computedBy: 'user' } as const;
    expect((await session.dispatch({ verb: 'select', viewId: 'wide', field: long, value: 'v', cause }, { as: 'user' })).ok).toBe(true);
    expect((await session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: odd, cause }, { as: 'user' })).ok).toBe(true);

    const view = createSessionView(sessionSource(session), { as: 'user' });
    await view.refresh();
    const { container } = render(<CommitLog commits={view.getState().commits} families={false} />);
    const chips = [...container.querySelectorAll('.vzf-chip-body')].map((chip) => chip.textContent!.trim());
    const acts = deliveredActs(history);
    // the chip: as given, all 100 characters, and the quote, line break and direction mark themselves; a value
    // holding a direction control is set apart in an isolate, so its override ends with the value
    expect(chips).toEqual([`${long} = v`, `category = ⁨${odd}⁩`]);
    // the sentence: cut at 60 characters with the count said, and every outside character escaped
    expect(acts.map((act) => actSentence(act as never))).toEqual([
      `user: ${'f'.repeat(60)} (the first 60 of 100 characters) = v`,
      'user: category = a\\"b\\nc\\u202ed',
    ]);
  });
});
