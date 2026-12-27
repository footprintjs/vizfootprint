/**
 * Case | Today | After
 * Ordinary port | Nine tools | Same nine descriptors and same overview
 * Catalog enabled | Unknown tool | Built-in kinds and their encoding and renderer options
 * The picture kind | Not listed | `image`, no channel, `picture` required and `heldVersion` optional
 * One kind | Unknown tool | Its supported settings only, independent of dashboard rows
 * Unknown kind or argument | Unknown tool | Refusal, no session change
 * Safe custom namespace with history | No catalog name | Same catalog through the mapped name
 * Bar and histogram group | Not listed | `group`, optional and discrete, so an agent or proposer can see it
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, vizAsTools, vizToolDescriptors, vizToolNames } from '../index.js';
import { channelsOf, chartKindsOf, CHART_REQUIREMENTS } from '../../encoding/requirements.js';
import { makeDashboardDef } from '../../session/dashboard.fixture.js';
import { allCalculations } from '../../calculations/index.js';

const session = () => buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession();
const tool = 'viz.chart_kinds';

describe('agent discovery of built-in charts', () => {
  it('keeps the ordinary menu, overview and cursor when discovery is enabled', async () => {
    const live = session();
    const ordinary = vizAsTools(live);
    const enabled = vizAsTools(live, { chartKinds: true });
    const cursor = live.cursor();
    expect(ordinary.tools()).toHaveLength(9);
    expect(enabled.tools()).toEqual([...ordinary.tools(), expect.objectContaining({ name: tool })]);
    expect(await ordinary.call(tool)).toMatchObject({ ok: false, reason: 'UNKNOWN_TOOL' });
    expect(await enabled.call('viz.whats_here')).toEqual(await ordinary.call('viz.whats_here'));
    const answer = await enabled.call(tool, {});
    const charts = answer['charts'] as { kind: string; channels: unknown; rendererOptions: object }[];
    expect(charts.map(chart => chart.kind)).toEqual(chartKindsOf());
    for (const chart of charts) {
      expect(chart.channels).toEqual(CHART_REQUIREMENTS[chart.kind]);
      expect(chart.rendererOptions).toBeDefined();
    }
    expect(live.cursor()).toEqual(cursor);
  });

  it('distinguishes a supported setting from an unavailable one and gives callers detached answers', async () => {
    const port = vizAsTools(session(), { chartKinds: true });
    const read = async (kind: string) => (await port.call(tool, { kind }))['charts'] as {
      kind: string; channels: { channel: string }[]; zeroGuideAxes: string[]; intervalBrushScales: string[];
      rendererOptions: Record<string, string>;
    }[];
    const [line] = await read('line');
    expect(line!.zeroGuideAxes).toEqual(['y']);
    expect(line!.intervalBrushScales).toEqual(['quantitative', 'temporal']);
    expect(line!.rendererOptions).toEqual({ colorOf: 'optional', dots: 'optional', legend: 'optional', selectSeries: 'optional', endLabels: 'optional', nearby: 'optional', idField: 'optional', warningPlacement: 'optional' });
    line!.channels[0]!.channel = 'changed';
    line!.rendererOptions['colorOf'] = 'changed';
    expect((await read('line'))[0]).toMatchObject({ channels: [{ channel: 'x' }, { channel: 'y' }, { channel: 'color' }], rendererOptions: { colorOf: 'optional', legend: 'optional' } });
    const [table] = await read('table');
    expect(table).toMatchObject({ channels: [], zeroGuideAxes: [], intervalBrushScales: [], rendererOptions: { columns: 'required', idField: 'optional', labels: 'optional' } });
    expect(table!.rendererOptions).not.toHaveProperty('colorOf');
    expect((await read('map'))[0]!.rendererOptions['geo']).toBe('required');
    // a picture binds no channel and names its renderer's two options
    expect((await read('image'))[0]).toEqual({ kind: 'image', channels: [], zeroGuideAxes: [], intervalBrushScales: [], rendererOptions: { picture: 'required', heldVersion: 'optional' } });
    expect((await read('point'))[0]).toEqual({ ...(await read('scatter'))[0], kind: 'point' });
  });

  it.each(['bar', 'histogram'])('lists group as an optional discrete channel of a %s, never proposed', async (kind) => {
    const port = vizAsTools(session(), { chartKinds: true });
    const [chart] = (await port.call(tool, { kind }))['charts'] as { channels: { channel: string }[] }[];
    expect(chart!.channels).toContainEqual({ channel: 'group', scale: 'discrete', optional: true });
    expect(channelsOf(kind)).not.toContain('group');
  });

  it('refuses an unknown kind, an invalid type and an unlisted argument', async () => {
    const port = vizAsTools(session(), { chartKinds: true });
    for (const args of [{ kind: 'constructor' }, { kind: 3 }, { kind: null }, { unsupported: true }]) {
      expect(await port.call(tool, args)).toMatchObject({ ok: false, reason: 'PAYLOAD_INVALID' });
    }
  });

  it('uses the advertised safe name with history enabled and leaves its grant alone', async () => {
    const namespace = 'sales/west';
    const options = { namespace, names: 'api-safe' as const, chartKinds: true };
    const port = vizAsTools(session(), { ...options, selectionHistory: () => undefined });
    expect(port.tools()).toEqual(vizToolDescriptors({ ...options, selectionHistory: true }));
    const names = vizToolNames({ ...options, style: 'api-safe', selectionHistory: true });
    const wire = names.encode(namespace + '.chart_kinds');
    expect(names.decode(wire)).toBe(namespace + '.chart_kinds');
    expect(await port.call(wire, { kind: 'histogram' })).toMatchObject({ charts: [{ kind: 'histogram', rendererOptions: { recordRef: 'optional', highlightCountField: 'optional', highlightColor: 'optional' }, zeroGuideAxes: [] }] });
  });
});
