// @vitest-environment node
import { expect, it, vi } from 'vitest';
import {
  createVizDashboardAssistant, createVizScreenTools, measuredInstructions, vizScreenInstructions, vizScreenToolsMenu,
  type ScreenSelection,
} from './index.js';

const chart = { viewId: 'teams', field: 'group', title: 'Members', unit: 'people' };
const selected = { viewId: 'teams', label: 'Blue', rowCount: 53 };
const previous = { viewId: 'teams', label: 'Orange' };

function fixture() {
  const host = { selection: { ...selected } as ScreenSelection | null, scope: 'private' };
  let data = { revision: 1, dataVersion: 1, charts: [chart], omittedCharts: 0 };
  const dashboard = { read: () => data, forTurn: () => data };
  const flags = { investigation: 'compare', pointBeforeAnswer: true, onePointPerMessage: true } as const;
  const assistant = createVizDashboardAssistant(dashboard, {
    charts: [chart], ...flags, focus: () => host.selection, revision: () => 'picture', scope: () => host.scope,
  });
  return { host, flags, assistant, change: (patch: Partial<typeof data>) => { data = { ...data, ...patch }; } };
}

it('keeps an authorized 53-row selection distinct from the last delivered subject across follow-ups', async () => {
  const { host, assistant, flags, change } = fixture();
  const first = assistant.prepare();
  expect(first.packet.focus).toEqual({ selection: selected, lastDelivered: null });
  expect(first.system).toBe(vizScreenInstructions({ ...flags, focus: true }));
  expect(first.system).toContain('focus.selection first');
  expect(first.system).toContain('use point_at_mark before naming');
  expect(first.system).toContain('one screen tool call per message');
  expect(first.system).not.toContain('indicate both');
  const answer = { ...previous, private: 'do not expose' };
  first.acknowledge(answer);
  answer.label = 'rewritten';
  change({ revision: 2 });
  const following = await assistant.prepareWithMeasurements(true);
  expect(following.system).toBe(measuredInstructions({ ...flags, focus: true }));
  expect(following.packet.focus).toEqual({ selection: selected, lastDelivered: previous });
  expect(Object.isFrozen(following.packet.focus!.selection)).toBe(true);
  expect(JSON.stringify(following.packet)).not.toMatch(/private|rewritten/);
  following.acknowledge();
  host.selection = null;
  expect(following.current()).toBe(false);
  const next = assistant.prepare(true);
  expect(next.packet.focus).toEqual({ selection: null, lastDelivered: previous });
  next.acknowledge(null);
  expect(assistant.prepare(true).packet.focus?.lastDelivered).toBeNull();
  assistant.dispose();
});

it.each(['compaction', 'dataset', 'scope', 'unmounted', 'stale ack'] as const)('drops an old subject on %s', reason => {
  const { host, assistant, change } = fixture();
  host.selection = null;
  const first = assistant.prepare();
  if (reason === 'stale ack') change({ revision: 3 });
  first.acknowledge(previous);
  if (reason === 'dataset') change({ dataVersion: 3 });
  if (reason === 'scope') host.scope = 'other';
  if (reason === 'unmounted') change({ charts: [] });
  expect(assistant.prepare(reason !== 'compaction').packet.focus?.lastDelivered).toBeNull();
});

it('rejects overlong, unknown, malformed and accessor-driven subjects without guessing a visible chart', () => {
  const { assistant, host } = fixture();
  const first = assistant.prepare();
  expect(() => first.acknowledge({ ...previous, label: 'x'.repeat(161) })).toThrow('unavailable');
  expect(() => first.acknowledge({ ...previous, viewId: 'unknown' })).toThrow('unavailable');
  const get = vi.fn(() => 'private');
  host.selection = Object.defineProperty({ ...selected }, 'label', { get });
  expect(first.current()).toBe(false);
  expect(get).not.toHaveBeenCalled();
  for (const rowCount of [-1, 0.5, NaN, '3' as unknown as number]) {
    host.selection = { ...selected, rowCount };
    expect(() => assistant.prepare()).toThrow('unavailable');
  }
  host.selection = { ...selected, rowCount: 0 };
  const empty = assistant.prepare();
  expect(empty.packet.focus?.selection?.rowCount).toEqual(0);
  host.selection = selected;
  expect(empty.current()).toBe(false);
  const renamed = assistant.prepare();
  host.selection = { ...selected, label: 'Green' };
  expect(renamed.current()).toBe(false);
});

it('keeps default wording independent of optional capabilities and offers the same fresh tool schemas on a server', () => {
  const plain = vizScreenInstructions();
  expect(plain).toContain('indicate both');
  expect(plain).not.toContain('focus.selection');
  expect(vizScreenInstructions({ onePointPerMessage: true })).not.toContain('indicate both');
  expect(vizScreenInstructions({ investigation: 'constructor' as 'trend' })).toBe(plain);
  const read = vi.fn();
  expect(measuredInstructions(Object.defineProperty({}, 'pointBeforeAnswer', { get: read }))).toBe(measuredInstructions());
  expect(read).not.toHaveBeenCalled();
  for (const pages of [true, false]) {
    const port = createVizScreenTools({ charts: [chart], revision: () => 'r', pages });
    expect(vizScreenToolsMenu({ pages })).toEqual(port.tools());
    port.dispose();
  }
  expect(vizScreenToolsMenu()).toEqual(vizScreenToolsMenu({ pages: false }));
  const properties = vizScreenToolsMenu({ pages: true })[0]!.inputSchema.properties as { chart: { pattern: string } };
  properties.chart.pattern = 'rewritten';
  expect(JSON.stringify(vizScreenToolsMenu({ pages: true }))).not.toContain('rewritten');
});
