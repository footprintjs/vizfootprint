import { expect, it, vi } from 'vitest';
import { createVizDashboardAssistant, SCREEN_FOCUS_LIMIT, type ScreenSelection } from './index.js';

const visitors = { viewId: 'visitors', field: 'country', title: 'Visits', unit: 'people' };
const north = { viewId: 'visitors', label: 'North' };

function setup(explicitScope = true) {
  const state = {
    grant: 'viewer' as string | null,
    selection: null as ScreenSelection | null,
    packet: { revision: 1, dataVersion: 'a' as string | undefined, charts: [visitors], omittedCharts: 0 },
  };
  const forTurn = vi.fn((base?: typeof state.packet) => ({ kind: base ? 'delta' : 'full', revision: state.packet.revision }));
  const app = createVizDashboardAssistant({ read: () => state.packet, forTurn }, {
    charts: [visitors], revision: () => String(state.packet.revision),
    ...(explicitScope && { scope: () => state.grant }),
    focus: () => state.selection, focusTables: ['countries', 'visitors'],
  });
  return { state, app, forTurn };
}

it('allows only a confirmed subject across explicit compaction, without passing a previous description to the reader', () => {
  const { app, state, forTurn } = setup();
  const first = app.prepare();
  first.acknowledge(north);
  state.packet = { ...state.packet, revision: 2 };
  const full = app.prepare(false, { keepDelivered: true });
  expect(forTurn).toHaveBeenLastCalledWith(undefined);
  expect(full.packet).toMatchObject({ kind: 'full', focus: { lastDelivered: north, selection: null } });
  full.acknowledge();
  expect(app.prepare(false).packet.focus?.lastDelivered).toBeNull();
  app.dispose();
});

it.each(['changed dataset', 'mutated dataset', 'unnamed dataset', 'absent grant', 'missing view',
  'revoked', 'changed viewer', 'forgotten', 'pending', 'cleared'] as const)('cannot keep a delivered subject after %s', reason => {
  const { state, app } = setup(reason !== 'absent grant');
  if (reason === 'unnamed dataset') state.packet.dataVersion = undefined;
  const first = app.prepare();
  if (reason !== 'pending') first.acknowledge(north);
  if (reason === 'changed dataset') state.packet = { ...state.packet, dataVersion: 'b' };
  if (reason === 'mutated dataset') state.packet.dataVersion = 'b';
  if (reason === 'missing view') state.packet = { ...state.packet, charts: [] };
  if (reason === 'revoked') {
    state.grant = null;
    expect(first.current()).toBe(false);
    state.grant = 'viewer';
  }
  if (reason === 'changed viewer') state.grant = 'other';
  if (reason === 'forgotten') app.reset();
  if (reason === 'cleared') first.acknowledge(null);
  expect(app.prepare(false, { keepDelivered: true }).packet.focus?.lastDelivered).toBeNull();
  app.dispose();
});

it('recognizes only public table aliases, even when a view uses the same address', () => {
  const { state, app } = setup();
  const pill = { source: 'table', viewId: 'countries', label: 'Europe', rowCount: 7 } as const;
  state.selection = { ...pill, rowIds: ['secret'] } as ScreenSelection;
  const first = app.prepare();
  expect(first.packet.focus?.selection).toEqual(pill);
  first.acknowledge(first.packet.focus!.selection);
  state.selection = { ...north, rowCount: 4 };
  expect(first.current()).toBe(false);
  const second = app.prepare(true);
  expect(second.packet.focus?.lastDelivered).toEqual({ source: 'table', viewId: 'countries', label: 'Europe' });
  state.selection = { ...state.selection, source: 'table' };
  expect(second.current()).toBe(false);
  state.selection = { ...pill, viewId: 'unrelated' };
  expect(() => app.prepare()).toThrow('unavailable');
  state.selection = { ...pill, source: 'unknown' } as unknown as ScreenSelection;
  expect(() => app.prepare()).toThrow('unavailable');
  const access = vi.fn(() => 'table');
  state.selection = Object.defineProperty({ ...pill }, 'source', { get: access });
  expect(() => app.prepare()).toThrow('unavailable');
  expect(access).not.toHaveBeenCalled();
  app.dispose();
});

it('exports the UTF-16 label limit and never truncates a pill to a different value', () => {
  const { state, app } = setup();
  const label = '🎨'.repeat(SCREEN_FOCUS_LIMIT / 2);
  expect(label.length).toBe(160);
  state.selection = { source: 'table', viewId: 'countries', label, rowCount: 3 };
  const turn = app.prepare();
  expect(turn.packet.focus?.selection?.label).toEqual(label);
  state.selection = { ...state.selection, label: label + 'x' };
  expect(turn.current()).toBe(false);
  expect(() => app.prepare()).toThrow('unavailable');
  app.dispose();
});
