import { describe, expect, it } from 'vitest';
import { makeDashboardDef } from '../../session/dashboard.fixture.js';
import { buildDashboard, vizAsTools, type VizToolsOptions } from '../index.js';
import { vizAgentTools } from './index.js';

const session = buildDashboard(makeDashboardDef()).createSession();
const everything = { chartKinds: true, notes: true, gestures: ['step', 'clear_all', 'rows', 'open', 'hover'] } as const satisfies VizToolsOptions;
const systemOf = (options?: VizToolsOptions) => vizAgentTools(session, options).system;

describe('how to work', () => {
  it.each<[string, VizToolsOptions]>([
    ['as they come', {}], ['without a dot', { names: 'api-safe' }],
    ['of a page with two dashboards', { namespace: 'left.viz', names: 'api-safe', ...everything }],
  ])('names the tools by the names of the menu, and no other: %s', (_what, options) => {
    const names = vizAsTools(session, options).tools().map(({ name }) => name);
    const look = names.find((name) => name.endsWith('whats_here'))!;
    const said = systemOf(options).match(/\S*(?:whats_here|dispatch|rows\b(?= and)|hover)\S*/g)!;
    expect(said).toContain(look);
    for (const name of said) expect(names).toContain(name);
  });

  it('speaks of the tools that count rows only where they are', () => {
    expect(systemOf()).not.toMatch(/how many rows/);
    expect(systemOf({ gestures: ['rows', 'hover'] })).toContain('viz.rows and viz.hover only look, and say how many rows there are.');
    expect(systemOf({ gestures: ['hover'] })).toContain('viz.hover only looks, and says how many rows there are.');
  });
});

describe('the menu', () => {
  it('has the tools of vizAsTools, and says which ones only look', () => {
    const { tools } = vizAgentTools(session, everything);
    expect(tools.map(({ annotations, ...tool }) => tool)).toStrictEqual(vizAsTools(session, everything).tools());
    expect(tools.filter(({ annotations }) => annotations.readOnlyHint).map(({ name }) => name)).toStrictEqual(['viz.whats_here', 'viz.why', 'viz.compare', 'viz.chart_kinds', 'viz.rows', 'viz.hover']);
  });

  it('is refused for a paged path, which needs a door of the app itself', () => {
    expect(() => vizAgentTools(session, { pathEventPaging: true } as never)).toThrow('host-authorized delivery port');
  });
});
