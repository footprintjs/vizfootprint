/** AN AGENT IS OFFERED A RECORD OF ITS OWN FOR THE CALCULATIONS THAT THE PAGE BROUGHT, AND FOR NO OTHERS. */
import { describe, expect, it } from 'vitest';
import { allCalculations, correlation, derive, formula, keyedColumn, type Calculation } from '../../calculations/index.js';
import { kindNamed } from '../../def/builtin/kinds/index.js';
import { buildDashboard } from '../../def/index.js';
import { vizAsTools, vizToolDescriptors, type VizTool } from '../index.js';

const offered = (tools: readonly VizTool[]) => {
  const { description, inputSchema } = tools.find(({ name }) => name === 'viz.declare_analysis')!;
  const { def, analysisId } = inputSchema['properties'] as { def?: { description: string }; analysisId: { description: string } };
  return { description, def: def?.description, analysisId: analysisId.description };
};
const menuOf = (analyses?: readonly Calculation[]) =>
  vizAsTools(buildDashboard({ data: { sales: { rows: [] } }, actors: {} }, { analyses }).createSession()).tools();

describe('declare_analysis', () => {
  it('is what the menu without a dashboard says, on a page that brought all twelve', () => {
    expect(menuOf(allCalculations)).toEqual(vizToolDescriptors());
    expect(offered(menuOf(allCalculations)).def).toContain('a builtin record { builtin, … } (for example { builtin: "formula", name: "ratio"');
  });

  it('names those that the page brought, and shows how one is written only where it can be used', () => {
    const some = offered(menuOf([derive, formula, correlation]));
    expect(some.def).toContain('a builtin record { builtin, … }, where builtin is derive, formula, or correlation (for example '
      + '{ builtin: "formula", name: "ratio", expression: "a / b * 100" }, or { builtin: "derive", name, column, receipt? }). A malformed record lands nothing.');
    expect(some.description).not.toContain('keyedColumn');
    expect(offered(menuOf([correlation])).def).toContain('a builtin record { builtin, … }, where builtin is correlation. A malformed record lands nothing.');
    expect(offered(menuOf([keyedColumn])).description).toContain('a keyedColumn answers how your values met the rows');
  });

  it('shows a formula that lands as it is written, on a table with the two columns', async () => {
    const [, written] = /for example (\{ builtin: "formula".*? \})/.exec(offered(menuOf([formula])).def!)!;
    const def = JSON.parse(written!.replace(/(\w+):/g, '"$1":')) as Record<string, unknown>;
    const session = buildDashboard({ data: { sales: { rows: [{ a: 1, b: 4 }, { a: 3, b: 2 }] } }, actors: {} }, { analyses: [formula] }).createSession();
    const port = vizAsTools(session);
    expect(await port.call('viz.declare_analysis', { analysisId: 'ratio', def })).toMatchObject({ ok: true });
    expect(await port.call('viz.whats_here', { of: ['columns'] })).toMatchObject({ columns: { sales: expect.arrayContaining([expect.objectContaining({ field: 'ratio', type: 'number' })]) } });
  });

  it('shows an example with every option that its calculation needs', () => {
    const { def } = offered(menuOf(allCalculations));
    for (const builtin of ['formula', 'keyedColumn', 'derive', 'rollup'] as const) {
      const example = new RegExp(`\\{ builtin: "${builtin}", .*? \\}(?=[ ,)])`).exec(def!)![0];
      const named = [...example.matchAll(/\b\w+\b/g)].map(([word]) => word);
      expect(named, builtin).toEqual(expect.arrayContaining(Object.keys(kindNamed(builtin)!.takes.required)));
    }
  });

  it('is short enough, with the calculations of an ordinary page, for a list that shows a form of 1,000 letters', () => {
    const tool = menuOf([formula, derive, keyedColumn]).find(({ name }) => name === 'viz.declare_analysis')!;
    expect(JSON.stringify(tool.inputSchema).length).toBeLessThan(1_000);
  });

  it('takes no record where the page brought none, and still runs what is declared', () => {
    const none = offered(menuOf());
    expect([none.def, none.analysisId]).toEqual([undefined, 'A declared analysis id.']);
    expect(none.description).toMatch(/^Run a DECLARED analysis by id .+ their readiness\. An analysis no agent declared runs as declared/);
  });
});
