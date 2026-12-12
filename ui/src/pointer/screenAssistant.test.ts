import { describe, expect, it } from 'vitest';
import { createVizDashboardAssistant, type Investigation } from './index.js';

const chart = { viewId: 'q', field: 'team', title: 'Wait by team', unit: 'ms' };
function create(investigation?: Investigation) {
  let grant: string | null = 'private';
  let snapshot = { revision: 1, charts: [{ viewId: 'q' }], omittedCharts: 0 };
  let mismatch = false;
  const dashboard = {
    read: () => snapshot,
    forTurn: (base?: typeof snapshot) => ({
      revision: snapshot.revision + Number(mismatch),
      kind: base ? 'delta' : 'full',
    }),
  };
  const app = createVizDashboardAssistant(dashboard, { investigation, charts: [chart], revision: () => grant });
  return {
    ...app, revoke() { grant = null; }, change() { snapshot = { ...snapshot, revision: 2 }; },
    hide() { snapshot.omittedCharts = 1; }, extra() { snapshot.charts.push({ viewId: 'other' }); },
    mismatch() { mismatch = true; },
  };
}

describe('the host owns the next turn and retained history', () => {
  it.each([['compare', 'Name ties'], ['trend', 'time axis'], ['distribution', 'bin boundaries']] as const)(
    'uses the %s investigation without adding write tools', (intent, words) => {
      const turn = create(intent).prepare();
      expect(turn.system).toContain(words);
      expect(turn.tools.map(tool => tool.name)).toEqual(['chart_context', 'point_at_mark']);
    },
  );

  it('requires a current acknowledgement, only for the next retained turn', async () => {
    const app = create();
    const first = app.prepare(true);
    expect(first.packet.kind).toBe('full');
    first.acknowledge();
    app.change();
    expect(await first.call('chart_context')).toMatchObject({ reason: 'refresh_context' });
    expect(app.prepare(true).packet.kind).toBe('delta');
    first.acknowledge();
    const pending = app.prepare(true);
    expect(pending.packet.kind).toBe('full');
    expect(await pending.call('chart_context')).toMatchObject({ reason: 'unavailable' });
    const late = pending.call('chart_context');
    app.reset();
    expect(await late).toMatchObject({ reason: 'refresh_context' });
    pending.acknowledge();
    expect(app.prepare(true).packet.kind).toBe('full');
    app.dispose();
    expect(() => app.prepare()).toThrow('unavailable');
  });

  it.each(['extra', 'hide', 'mismatch', 'revoke'] as const)('refuses a stale or broader packet (%s)', change => {
    const app = create();
    app[change]();
    expect(() => app.prepare()).toThrow('unavailable');
  });
});

describe('frame summaries use a separate grant from interactive layers', () => {
  const frame = { kind: 'frame', viewId: 'stack' };
  function turn(kind: string, frames?: string[]) {
    const data = { revision: 7, omittedCharts: 0, charts: [chart, { ...frame, kind }] };
    const app = createVizDashboardAssistant({ read: () => data, forTurn: () => data },
      { charts: [chart], ...(frames && { frames }), revision: () => 'same' });
    return app.prepare();
  }
  it('allows a named frame without registering a second pointer for it', () => {
    expect(turn('frame', ['stack']).packet.charts).toEqual([chart, frame]);
    expect(() => turn('frame')).toThrow('unavailable');
    expect(() => turn('frame', ['other'])).toThrow('unavailable');
    expect(() => turn('line', ['stack'])).toThrow('unavailable');
  });
});

it('allows a named grid summary without giving a plain scatter plot the same permission', () => {
  function turn(facets?: unknown, permitted?: string[]) {
    const grid = { viewId: 'grid', kind: 'scatter', facets };
    const data = { revision: 3, omittedCharts: 0, charts: [chart, grid] };
    return createVizDashboardAssistant({ read: () => data, forTurn: () => data },
      { charts: [chart], facets: permitted, revision: () => 'same' }).prepare();
  }
  const panels = { panels: [{ id: 'p1' }] };
  expect(turn(panels, ['grid']).packet.charts[1]).toHaveProperty('facets', panels);
  expect(() => turn(panels)).toThrow('unavailable');
  expect(() => turn(undefined, ['grid'])).toThrow('unavailable');
});

it('a failed scope read denies access and a reentrant revoke cannot drop a newer acknowledgement', () => {
  let check = () => 'allowed' as string | null;
  const data = { revision: 1, charts: [chart], omittedCharts: 0 };
  const app = createVizDashboardAssistant({
    read: () => data, forTurn: base => ({ revision: 1, kind: base ? 'delta' : 'full' }),
  }, { charts: [chart], scope: () => check(), revision: () => 'same' });
  const before = app.prepare();
  before.acknowledge();
  check = () => { throw Error('scope unavailable'); };
  expect(before.current()).toBe(false);
  check = () => 'allowed';
  const replacement = app.prepare(true);
  expect(replacement.packet.kind).toBe('full');
  check = () => {
    check = () => 'allowed';
    app.prepare().acknowledge();
    return null;
  };
  expect(replacement.current()).toBe(false);
  expect(app.prepare(true).packet.kind).toBe('delta');
  app.dispose();
});

it('a registered mark ID cannot silently grant a frame or a facet grid with the same name', () => {
  for (const summary of [{ kind: 'frame' }, { kind: 'scatter', facets: { panels: [] } }]) {
    const data = { revision: 3, omittedCharts: 0, charts: [{ ...chart, ...summary }] };
    const assistant = createVizDashboardAssistant({ read: () => data, forTurn: () => data },
      { charts: [chart], revision: () => 'same' });
    expect(() => assistant.prepare()).toThrow('unavailable');
    assistant.dispose();
  }
});
