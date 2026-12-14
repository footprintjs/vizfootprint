// @vitest-environment node
import { expect, it } from 'vitest';
import { resolveFinding } from './screenFinding.js';
import { screenFindingInstructions as guide, screenFindingTool } from './screenMenu.js';

function measured(northOnly: boolean) {
  const snapshot = northOnly ? 'filtered' : 'all';
  const mark = (chart: string, label: string, measure: number, outline: 'none' | 'selected' = 'none') =>
    ({ chart, label, measure, mark: snapshot + label, outline });
  const picture = {
    ok: true as const, snapshot,
    charts: [
      { chart: 'c1', title: 'Sizes', unit: 'groups', omitted: 0, binned: true, xLabel: 'Members per group' },
      { chart: 'c2', title: 'Regions', unit: 'groups', omitted: 0 },
    ],
    marks: [
      mark('c1', '3–6', 37), mark('c1', '6–9', northOnly ? 13 : 275), mark('c1', '9–12', 3),
      mark('c2', 'North', 53, 'selected'), mark('c2', 'South', 262),
    ],
  };
  const focus = {
    selection: { viewId: 'sites', chart: 'c2', snapshot, label: 'North', rowCount: 53, mark: snapshot + 'North' },
    lastDelivered: { viewId: 'sites', chart: 'c2', snapshot, label: 'South', mark: snapshot + 'South' },
  };
  return (args: unknown) => resolveFinding(picture, focus, args);
}

it('separates the count leader, highest occupied interval and evidence for raw ties', () => {
  expect(guide).toMatch(/highest occupied.*tallest bars by count/);
  expect(guide).toContain('Never infer exact member values or ties from a bin');
  expect(guide).toMatch(/clarify.*largest/);
  expect(guide).toContain('leads by the binned quantity');
  expect(screenFindingTool().description).toMatch(/most frequent bins.*verified numeric bin order/);
  expect(screenFindingTool({ histograms: true }).description).toMatch(/largest_value.*highest occupied.*most_frequent/);
  const find = measured(true);
  expect(find({ subject: 'leaders', chart: 'c1' })).toMatchObject({
    ok: true, facts: { unit: 'groups', values: [{ label: '3–6', measure: 37 }] },
  });
  const high = find({ subject: 'mark', mark: 'filtered9–12' });
  // Both [9, 12, 12] and [9, 10, 12] could produce this same receipt.
  expect(high.ok && high.facts).toEqual({ unit: 'groups', values: [{ label: '9–12', measure: 3 }] });
});

it('distinguishes the selected subject from the prior answer and the scope of a linked chart', () => {
  expect(guide).toMatch(/explicit intent.*focus.selection first.*previous.*focus.lastDelivered.mark/);
  expect(guide).toMatch(/highlight cannot confirm a filter.*host confirms.*filtered read or state the gap/);
  for (const filtered of [false, true]) {
    const find = measured(filtered);
    expect(find({ subject: 'selection' })).toMatchObject({ ok: true, facts: { values: [{ label: 'North', measure: 53 }] } });
    expect(find({ subject: 'previous' })).toMatchObject({ ok: true, facts: { values: [{ label: 'South', measure: 262 }] } });
    expect(find({ subject: 'leaders', chart: 'c1' })).toMatchObject({
      ok: true, facts: { values: [filtered ? { label: '3–6', measure: 37 } : { label: '6–9', measure: 275 }] },
    });
  }
});

it('keeps the single decision compact and independent of optional action tools', () => {
  expect(guide.length).toBeLessThan(1300);
  expect(guide).toMatch(/never commands.*never selects or filters.*Never rank incomplete data.*only if shown/);
  expect(guide + screenFindingTool().description).not.toMatch(/add_chart|remove_chart|point_at_mark/);
});

it('distinguishes rank intent on the same snapshot and preserves the original menu', () => {
  const tool = screenFindingTool({ histograms: true });
  expect(tool.inputSchema.properties.subject.enum).toEqual(['selection', 'previous', 'largest_value', 'most_frequent', 'mark', 'text_only', 'clarify']);
  const chart = { chart: 'c1', title: 'Distribution', binned: true, unit: 'groups', omitted: 0 };
  const picture = {
    ok: true as const, snapshot: 'snap', charts: [chart],
    marks: [19, 19, 2, 0].map((measure, i) => ({ chart: 'c1', label: 'interval ' + i,
      outline: 'none' as const, measure, mark: 'm' + i })),
  };
  const bins = new Map([['c1', 'm2']]);
  const rank = (subject: string) => resolveFinding(picture, undefined, { subject, chart: 'c1' }, bins);
  const largest = { subject: 'largest_value', chart: 'c1' };
  expect(resolveFinding(picture, undefined, largest)).toMatchObject({ ok: false, key: 'subject' });
  expect(rank('leaders')).toMatchObject({ ok: false, key: 'subject' });
  expect(rank('largest_value')).toMatchObject({ ok: true, request: { subject: { mark: 'm2' } } });
  expect(rank('most_frequent')).toMatchObject({ ok: true, request: { subject: { mark: 'm0' }, peer: { mark: 'm1' } } });
  bins.clear();
  expect(rank('largest_value')).toMatchObject({ ok: false, reason: 'unavailable' });
  chart.binned = false;
  expect(rank('largest_value')).toMatchObject({ ok: true, facts: { firstMinusSecond: 0 } });
  expect(rank('most_frequent')).toMatchObject({ ok: false, reason: 'unsupported' });
  chart.binned = true;
  for (const row of picture.marks) row.measure = 0;
  expect(rank('most_frequent')).toMatchObject({ ok: false, reason: 'unavailable' });
  chart.omitted = 1;
  expect(rank('most_frequent')).toMatchObject({ ok: false, reason: 'incomplete' });
});
