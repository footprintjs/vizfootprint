// @vitest-environment jsdom
/**
 * AN AGENT'S CONDITION, SHOWN ON THE CONDITION PANEL — `onScreen` with `conditionPanels`, over a real agent port and
 * a real `<ColumnFilter>` on the page. The page is read by its selectors (a `Where` that asks the document, as
 * `whereOnPage` does, with a fixed box: jsdom lays nothing out).
 *
 * | the call | `conditionPanels` | drawn | lands | `shown` |
 * |---|---|---|---|---|
 * | a range open at one end, on a view that draws no chart | the view's panel | the panel highlighted, with the condition's words | yes | `shown` |
 * | the same on a scatter that shows the field | the view's panel | the panel highlighted | yes | `shown` |
 * | the same, no lookup | — | nothing | yes | `no-place`, `open-range`, as before |
 * | not equal to a value; one of several | the view's panel | the panel highlighted | yes | `shown` |
 * | a condition on a column the panel does not offer | the view's panel | nothing: no element matches | yes | `no-place` |
 * | a collapsed panel the host's `reveal` opens | the view's panel | the panel highlighted, after the reveal | yes | `shown` |
 * | a person's yes (`ask`) | the view's panel | the wait at the panel, then the highlight | yes, with the approval | `shown` |
 */
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { buildDashboard, vizAsTools, type DashboardDef } from 'vizfootprint/agent';
import { locatePort } from '../contract/locate.js';
import { ColumnFilter } from '../panels/ColumnFilter.js';
import { recordingStage } from './fakes.coverage.helpers.js';
import { said } from './words.js';
import { createPointer, onScreen, placementOf, type OnScreenOptions, type Placement, type Spot, type ViewOnScreen } from './index.js';

afterEach(cleanup);

const ROWS = Array.from({ length: 12 }, (_, i) => ({ id: `r${i}`, kind: ['Formal', 'Work', 'Party'][i % 3]!, score: i % 5, price: 10 + i }));
const DEF: DashboardDef = {
  meta: { title: 'scores' },
  data: { d: { rows: ROWS, key: 'id', columns: { id: { type: 'string', role: 'identifier' }, kind: { type: 'string' }, score: { type: 'number' }, price: { type: 'number' } } } },
  defaultTable: 'd',
  // `conditions` draws no chart: a person sets its conditions on the panel
  actors: { scatter: { actor: 'user', label: 'Score × price' }, conditions: { actor: 'user', label: 'Conditions' } },
  encodings: [{ viewId: 'scatter', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'score', y: 'price' } }],
};

const VIEWS: Readonly<Record<string, ViewOnScreen>> = { scatter: { locate: locatePort(), element: '#scatter', shows: { x: 'score', y: 'price' } } };
const PANELS: Readonly<Record<string, string>> = { conditions: '#panel', scatter: '#scatter-panel' };
const BOX = { left: 10, top: 10, width: 40, height: 20 };

/** The page's answer, read by the selector as `whereOnPage` reads it; a chart is found at a fixed spot. */
function wherePage(log: string[]) {
  return (placement: Placement, ask: 'first' | 'again'): Spot => {
    log.push(`where ${ask}`);
    const { target } = placement;
    if (target.on === 'chart') return { found: true, box: BOX, from: { x: 10, y: 20 }, to: { x: 50, y: 20 } };
    return document.querySelector(target.selector) === null ? { found: false, status: 'no-place', says: said.noElement(target) } : { found: true, box: BOX, from: { x: 30, y: 20 }, to: { x: 30, y: 20 } };
  };
}

function rig(options: Partial<Omit<OnScreenOptions, 'pointer' | 'views'>> = {}) {
  const log: string[] = [];
  const session = buildDashboard(DEF).createSession();
  const pointer = createPointer({ stage: recordingStage(log), where: wherePage(log), frames: null, reducedMotion: () => false });
  const port = onScreen(vizAsTools(session, { as: 'agent' }), { pointer, views: (id) => VIEWS[id], conditionPanels: (id) => PANELS[id], ...options });
  return { log, session, port };
}

const columns = [
  { field: 'kind', type: 'string' },
  { field: 'score', type: 'number' },
  { field: 'price', type: 'number' },
];
const mountPanels = (): void => {
  render(
    <>
      <div id="panel"><ColumnFilter columns={columns} onEmit={() => undefined} /></div>
      <div id="scatter-panel"><ColumnFilter columns={columns} onEmit={() => undefined} /></div>
    </>,
  );
};

const BELOW_THREE = { verb: 'filter', viewId: 'conditions', field: 'score', range: [null, { exclusive: 3 }] };
const WORDS = 'a condition on "score": less than 3, no lower end';
/** The pointer's sentence for a panel highlighted with no gesture. */
const SHOWN = (field: string): string => `the condition panel for "${field}" was highlighted at its place on screen, with no gesture.`;

describe('a condition shown on its panel', () => {
  it('a range open at one end, on a view that draws no chart: the panel is highlighted with the words, and the act lands', async () => {
    mountPanels();
    const r = rig();
    const result = await r.port.call('viz.dispatch', BELOW_THREE);
    const placement = (placementOf(BELOW_THREE as never, (id) => VIEWS[id], (id) => PANELS[id]) as { placement: Placement }).placement;
    expect(placement.words).toBe(WORDS);
    expect(result).toMatchObject({ ok: true, shown: { status: 'shown', says: SHOWN('score') } });
    expect(r.log).toEqual(['clear', 'where first', `highlight 10,10,40,20: ${WORDS}`]);
    expect(r.session.commits('anywhere').at(-1)).toMatchObject({ viewId: 'conditions', field: 'score', value: [null, { exclusive: 3 }] });
  });

  it('the same range on a scatter that shows the field: the chart has no second edge, so the panel beside it is highlighted', async () => {
    mountPanels();
    const r = rig();
    const result = await r.port.call('viz.dispatch', { ...BELOW_THREE, viewId: 'scatter' });
    expect(result).toMatchObject({ ok: true, shown: { status: 'shown', says: SHOWN('score') } });
    expect(r.session.commits('anywhere').at(-1)).toMatchObject({ viewId: 'scatter', value: [null, { exclusive: 3 }] });
  });

  it('with no `conditionPanels`, nothing is drawn and the answer is the one it always was', async () => {
    mountPanels();
    const r = rig({ conditionPanels: undefined });
    const result = await r.port.call('viz.dispatch', { ...BELOW_THREE, viewId: 'scatter' });
    expect(result).toMatchObject({ ok: true, shown: { status: 'no-place', reason: 'open-range', says: 'No placement: the range on "score" is open at one end, so it has no second edge to drag to.' } });
    expect(r.log).toEqual([]);
  });

  it('not equal to a value, and one of several: the panel, each in its words', async () => {
    mountPanels();
    const r = rig();
    const words = (body: Record<string, unknown>) => (placementOf(body as never, (id) => VIEWS[id], (id) => PANELS[id]) as { placement: Placement }).placement.words;
    expect(words({ verb: 'select', viewId: 'conditions', field: 'kind', values: ['Formal'], exclude: true })).toBe('a condition on "kind": not equal to "Formal"');
    expect(words({ verb: 'select', viewId: 'conditions', field: 'score', values: [1, 2] })).toBe('a condition on "score": one of 1, 2');
    expect(await r.port.call('viz.dispatch', { verb: 'select', viewId: 'conditions', field: 'kind', values: ['Formal'], exclude: true })).toMatchObject({ ok: true, shown: { status: 'shown', says: SHOWN('kind') } });
    expect(await r.port.call('viz.dispatch', { verb: 'select', viewId: 'conditions', field: 'score', values: [1, 2] })).toMatchObject({ ok: true, shown: { status: 'shown', says: SHOWN('score') } });
  });

  it('a condition on a column the panel does not offer: no element matches, nothing is drawn there, and the play says so', async () => {
    render(<div id="panel"><ColumnFilter columns={[{ field: 'kind', type: 'string' }]} onEmit={() => undefined} /></div>);
    const r = rig();
    const result = await r.port.call('viz.dispatch', BELOW_THREE);
    expect(result).toMatchObject({ ok: true, shown: { status: 'no-place' } });
    expect((result['shown'] as { says: string }).says).toBe('the condition panel for "score" has no place on screen: no element matches it.');
  });

  it('a collapsed panel: the host\'s `reveal` opens it, and the panel is then highlighted', async () => {
    const opened: string[] = [];
    const r = rig({
      reveal: async (viewId) => {
        opened.push(viewId);
        await act(async () => mountPanels());
      },
    });
    const result = await r.port.call('viz.dispatch', BELOW_THREE);
    expect(opened).toEqual(['conditions']);
    expect(result).toMatchObject({ ok: true, shown: { status: 'shown', says: SHOWN('score') } });
  });

  it('a person\'s yes: the pointer waits at the panel, then highlights it, and the act lands with the approval', async () => {
    mountPanels();
    const asked: string[] = [];
    const r = rig({
      ask: async ({ words }) => {
        asked.push(words);
        return { approval: { by: 'user', approver: 'a person' } };
      },
    });
    const result = await r.port.call('viz.dispatch', BELOW_THREE);
    expect(asked).toHaveLength(1);
    expect(asked).toEqual(['Waiting for a yes or a no before the act on the condition panel for "score".']);
    expect(result).toMatchObject({ ok: true, shown: { status: 'shown' } });
    expect(r.session.commits('anywhere').at(-1)).toMatchObject({ viewId: 'conditions', value: [null, { exclusive: 3 }] });
  });
});
