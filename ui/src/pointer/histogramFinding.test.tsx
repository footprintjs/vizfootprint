// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { createDashboardContext, DashboardContextProvider } from '../chartContext/index.js';
import { VizHistogram } from '../charts/VizHistogram.js';
import { checkFindingArgs, screenFindingHandoff } from '../screen/index.js';
import { createVizDashboardAssistant } from './screenAssistant.js';
import { advance, cleanups } from './screenGesture.test.helpers.js';

it('binds the model decision to the current numeric interval on the mounted dashboard', async () => {
  const scope = { histograms: true };
  const onShown = vi.fn(), onEmit = vi.fn();
  const chart = { viewId: 'groups', field: 'size', title: 'Sizes', unit: 'groups', binned: true };
  const context = createDashboardContext();
  const assistant = createVizDashboardAssistant(context, {
    charts: [chart], revision: () => '1', onShown, pointBeforeAnswer: true, glide: false,
  });
  cleanups.push(assistant.dispose);
  const data = [{ x0: 1, x1: 4, count: 81 }, { x0: 4, x1: 7, count: 2 }, { x0: 7, x1: 10, count: 0 }];
  const { container } = render(<DashboardContextProvider context={context}>
    <VizHistogram viewId="groups" field="size" data={data} screen={assistant.marks('groups')} onEmit={onEmit} />
  </DashboardContextProvider>);
  container.querySelectorAll('svg, .vzf-hist-hit').forEach(node => {
    node.getBoundingClientRect = () => new DOMRect(0, 0, 80, 100);
  });
  document.elementFromPoint = () => container.querySelectorAll('.vzf-hist-hit')[1]!;
  const turn = await assistant.prepareWithMeasurements();
  const read = turn.measurements;
  if (!read.ok || read.kind !== 'full') throw Error('Missing measurements');
  const args = { subject: 'largest_value', chart: 'c1' };
  expect(checkFindingArgs(args, scope)).toEqual({ ok: true });
  expect(await turn.finding(read.snapshot, args)).toMatchObject({ ok: false, key: 'subject' });
  expect(await turn.finding('old', args, scope)).toMatchObject({ ok: false, reason: 'refresh_context' });
  expect(await turn.finding(read.snapshot, { subject: 'most_frequent', chart: 'c1' }, { ...scope, textOnly: true }))
    .toMatchObject({ display: 'not_attempted', facts: { values: [{ label: '1–4', measure: 81 }] } });
  const pending = turn.finding(read.snapshot, args, scope);
  await advance(1500);
  const result = await pending;
  expect(result).toMatchObject({ display: 'shown', facts: { values: [{ label: '4–7', measure: 2 }] } });
  expect(screenFindingHandoff(result)).toContain('analysis tools');
  expect(onShown).toHaveBeenCalledTimes(1);
  expect(onEmit).not.toHaveBeenCalled();
});
