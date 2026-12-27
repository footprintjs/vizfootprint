// @vitest-environment jsdom
/**
 * A minimum that could not be checked is not a run the screen offers. Where
 * the session says an analysis's `minPoints` guard was not judged
 * (`guardNotJudged`: the data replaced since, a record that does not say
 * which data it saw, or a count the engine refused), the panel says so in
 * words and draws no run button — carried from a real session through the
 * adapter, and from the wire (`mapPollState`), where an unknown reason is
 * still said in general words (`unstated`), never as an empty `blocked:`.
 */
import { describe, expect, it, afterEach } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { buildDashboardAsync, type DashboardDef, type SourceAdapter } from 'vizfootprint/def';
import { createSessionView, mapPollState, sessionSource } from '../adapter/sessionView.js';
import { ReadinessPanel } from './ReadinessPanel.js';
import { allCalculations } from 'vizfootprint/calculations';

afterEach(cleanup);

const SALES = Array.from({ length: 12 }, (_, i) => ({ id: `r${i}`, region: ['North', 'South', 'East', 'West'][i % 4]!, units: 5 * (i + 1), price: 10 + (i % 3) }));
const cause = (intent: string) => ({ requestedBy: 'user', computedBy: 'user', intent }) as const;

describe('the readiness panel at a position whose minimum could not be checked', () => {
  it('a real session: a past position after the data was replaced says why, and offers no run', async () => {
    let current = { rows: SALES as readonly Record<string, unknown>[], version: 'v1' };
    const carrier: SourceAdapter = {
      via: 'http',
      open: async () => ({ capabilities: { live: false, pushdown: false as const }, snapshot: async () => ({ rows: current.rows.map((r) => ({ ...r })), version: current.version, retrievedAt: 'now' }), close: async () => {} }),
    };
    const def = {
      meta: { title: 'readiness' },
      data: { sales: { source: { format: 'rows', via: 'http', at: 'https://example.test/sales' }, key: 'id' } },
      defaultTable: 'sales',
      actors: { bar: { actor: 'user' } },
      encodings: [{ viewId: 'bar', chartKind: 'bar', channels: ['category'], initial: { category: 'region' } }],
      analyses: { reg: { builtin: 'regression', x: 'units', y: 'price', minPoints: 2 } },
    } as unknown as DashboardDef;
    const dash = await buildDashboardAsync(def, { analyses: allCalculations, sources: [carrier] });
    const session = dash.createSession();
    const view = createSessionView(sessionSource(session));
    const first = await session.dispatch({ verb: 'select', viewId: 'bar', field: 'region', value: 'North', cause: cause('north') });
    await session.dispatch({ verb: 'select', viewId: 'bar', field: 'region', value: 'South', cause: cause('south') });
    await view.refresh();
    const ran: string[] = [];
    const atHead = render(<ReadinessPanel analyses={view.getState().readiness} onAnalyze={(id) => ran.push(id)} />);
    expect(atHead.container.querySelector('[data-analysis="reg"] button')?.textContent).toBe('run'); // 3 South rows, a floor of 2
    atHead.unmount();
    current = { rows: SALES.slice(0, 2), version: 'v2' };
    await dash.refresh(['sales']);
    session.seek(first.ok ? first.commit!.id : '');
    await view.refresh();
    expect(view.getState().readiness).toMatchObject([{ id: 'reg', ready: false, guardNotJudged: 'data-replaced' }]);
    const { container } = render(<ReadinessPanel analyses={view.getState().readiness} onAnalyze={(id) => ran.push(id)} />);
    expect(container.querySelector('[data-analysis="reg"] button')).toBeNull();
    expect(container.querySelector('[data-analysis="reg"] .vzf-blocked')?.textContent).toBe('not judged here: the data was replaced since this point, so its minimum of 2 rows cannot be checked');
  });

  it('the words for each reason; a polled reason this build does not know still says the guard was not judged, never a bare "blocked:"', () => {
    const base = { records: [], cursor: null, head: null };
    const row = (guardNotJudged?: unknown) => mapPollState({ ...base, analyses: [{ id: 'reg', kind: 'transform', produces: 'evidence', ready: false, minPoints: 4, ...(guardNotJudged === undefined ? {} : { guardNotJudged }) }] } as never).readiness[0]!;
    expect(row('nonsense').guardNotJudged).toBe('unstated');
    expect(row(42).guardNotJudged).toBe('unstated');
    expect(row()).not.toHaveProperty('guardNotJudged');
    for (const [reason, words] of [
      ['version-unknown', 'this point does not record which data it saw'],
      ['count-refused', 'the rows could not be counted'],
      ['nonsense', 'reason not stated'],
      ['version-incomparable', 'a version was named with the 3.x check and cannot be compared'],
    ] as const) {
      const sibling = { id: 'peer', kind: 'transform', produces: 'evidence', ready: true };
      const analyses = mapPollState({ ...base, analyses: [{ ...sibling, id: 'reg', ready: false, minPoints: 4, guardNotJudged: reason }, sibling] }).readiness;
      const { container } = render(<ReadinessPanel analyses={analyses} onAnalyze={() => {}} />);
      expect(container.querySelector('[data-analysis="peer"] button')?.textContent).toBe('run');
      expect(container.querySelector('.vzf-blocked')?.textContent).toBe(`not judged here: ${words}, so its minimum of 4 rows cannot be checked`);
      cleanup();
    }
  });

  it('the minimum is written as a count, and is left out when the wire sent none', () => {
    const said = (minPoints?: number): string | null | undefined => {
      const row = { id: 'reg', kind: 'transform', produces: 'evidence', ready: false, guardNotJudged: 'count-refused', ...(minPoints === undefined ? {} : { minPoints }) };
      const { container } = render(<ReadinessPanel analyses={mapPollState({ records: [], cursor: null, head: null, analyses: [row] } as never).readiness} onAnalyze={() => {}} />);
      const words = container.querySelector('.vzf-blocked')?.textContent;
      cleanup();
      return words;
    };
    expect(said(1200)).toBe('not judged here: the rows could not be counted, so its minimum of 1,200 rows cannot be checked');
    expect(said()).toBe('not judged here: the rows could not be counted, so its minimum cannot be checked');
  });
});
