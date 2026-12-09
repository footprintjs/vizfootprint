// @vitest-environment jsdom
/**
 * ONE TEST OVER BOTH DOORS: the commit log a person reads and the history
 * reader an agent or a host reads print the same words for every commit.
 *
 * One real session, a commit of every kind a person makes from the cockpit
 * (a point, an interval, a match, a cell, each cleared, an analysis, a
 * re-encoding). The log's chips come from the cockpit's own view; the acts come
 * from the ordered-history reader (the native-match receiver, so a match's
 * value rides too). For each commit the chip's badge is the sentence's "who"
 * and the chip's body is the sentence's "what" — exactly, or, where the reader
 * could not carry a value, the same words followed by the named omission.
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

/** Every act a native-match reader delivers, with a host inbox that records each page before it is accepted. */
function deliveredActs(history: ReturnType<typeof openOrderedHistory>): Record<string, unknown>[] {
  const rows = new Map<string, unknown>(), receipts = new Map<string, unknown>(), inbox = new Map<string, string>();
  const store = { transaction: <T,>(key: string, run: (tx: never) => T): T => run({
    read: () => rows.get(key), write: (state: unknown) => rows.set(key, state),
    accepted: (id: string) => receipts.get(key + id), rememberAcceptance: (id: string, receipt: unknown) => receipts.set(key + id, receipt),
  } as never) };
  const receiver = {};
  const grant = { session: history.session, reader: 'reader', revision: 'policy', allows: () => true };
  const reader = openHistoryReader(history, store as never, () => grant, undefined, {
    format: 'native-match', version: 1, openPartition: () => true, receiver, currentReceiver: () => receiver,
    hasApplied: (id: string, body: string) => inbox.get(id) === body,
  });
  const acts: Record<string, unknown>[] = [];
  while (acts.length < history.length) {
    expect(reader.qualify()).toBe('ready');
    const id = reader.issue()!;
    const body = reader.page(id);
    inbox.set(id, body);
    acts.push(...(JSON.parse(body) as { acts: Record<string, unknown>[] }).acts);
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
    for (const act of acts) {
      const chip = container.querySelector(`[data-commit="${String(act.id)}"]`)!;
      const body = chip.querySelector('.vzf-chip-body')!.textContent!.trim();
      expect(chip.querySelector('.vzf-badge')!.textContent).toBe(whoWords({ by: act.by }));
      if (act.omitted === undefined) expect(actWords(act as never)).toBe(body);
      else expect(actWords(act as never)).toBe(`${body} (its value is not shown: a kind of value this reader does not carry)`);
    }
    expect(acts.map((act) => actSentence(act as never))).toEqual([
      'user: category = Formal',
      'agent: price = 60 – 120',
      'user: category not in {Formal, Work}',
      'user: price 100 – 150 and category = Formal',
      'agent (computed by system): analysis groupby (its value is not shown: a kind of value this reader does not carry)',
      'user: x = rating',
      'user: price (cleared)',
      'user: category (cleared)',
      'user: (cleared)',
    ]);
  });
});
