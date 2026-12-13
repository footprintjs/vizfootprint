// @vitest-environment node
import { expect, it } from 'vitest';
import { createDashboardContext } from '../chartContext/store.js';
import { createVizDashboardAssistant } from '../pointer/screenAssistant.js';
import {
  applyDashboardUpdate, CHART_DESCRIPTION_KEYS, measuredInstructions, recordWords, stepWords,
  vizScreenInstructions, vizScreenToolsMenu, type ChartDescription,
} from './index.js';

it('reconstructs the same descriptions after JSON delivery without a browser', () => {
  expect(typeof document).toBe('undefined');
  const chart: ChartDescription = {
    viewId: 'groups', kind: 'bar', channels: {}, selections: [], hovered: 0, partlyHovered: 0, marks: 2,
  };
  const initial = applyDashboardUpdate(undefined, JSON.parse(JSON.stringify({
    kind: 'full', charts: [chart], omittedCharts: 0, revision: 3, dataVersion: 'A',
  })));
  const change = {
    kind: 'delta', base: 3, revision: 4, changed: [{ index: 0, chart: { ...chart, marks: 1 } }],
  };
  const next = applyDashboardUpdate(initial, JSON.parse(JSON.stringify(change)));
  expect(initial?.charts[0]?.marks).toBe(2);
  expect(next?.charts[0]?.marks).toBe(1);
  expect(applyDashboardUpdate(next, JSON.parse(JSON.stringify(change)))).toBeUndefined();
  expect(CHART_DESCRIPTION_KEYS).toContain('facets');
  expect(CHART_DESCRIPTION_KEYS).not.toContain('hover');
  expect(Object.isFrozen(CHART_DESCRIPTION_KEYS)).toBe(true);
});

it.each([true, false])('matches the installed browser contract for paging %s', async pages => {
  const options = { investigation: 'compare', onePointPerMessage: true, pointBeforeAnswer: true } as const;
  const assistant = createVizDashboardAssistant(createDashboardContext(), {
    ...options, pages, revision: () => 'a', charts: [{ viewId: 'left', title: 'Sizes', unit: 'rows', field: 'group' }],
  });
  expect(assistant.prepare().system).toBe(vizScreenInstructions(options));
  const turn = await assistant.prepareWithMeasurements();
  expect(turn.system).toBe(measuredInstructions(options));
  expect(turn.tools).toEqual(vizScreenToolsMenu({ pages }));
  expect(stepWords({ looksAt: { viewId: 'left', field: 'score' } })).toEqual('pointing at the column "score"');
  expect(recordWords('select', 'left', 'group', 2)).toBe('group = 2');
  assistant.dispose();
});
