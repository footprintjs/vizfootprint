/** AN AGENT IS OFFERED A RECORD OF ITS OWN FOR THE CALCULATIONS THAT THE PAGE BROUGHT, AND FOR NO OTHERS. */
import { describe, expect, it } from 'vitest';
import { allCalculations, correlation, derive, formula, keyedColumn, type Calculation } from '../../calculations/index.js';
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
    expect(offered(menuOf(allCalculations)).def).toContain('a builtin record { builtin, … } (for example { builtin: "keyedColumn"');
  });

  it('names those that the page brought, and shows how one is written only where it can be used', () => {
    const some = offered(menuOf([derive, formula, correlation]));
    expect(some.def).toContain('a builtin record { builtin, … }, where builtin is derive, formula, or correlation (for example { builtin: "derive", name, column, receipt? }). Judged by');
    expect(some.description).not.toContain('keyedColumn');
    expect(offered(menuOf([formula])).def).toContain('a builtin record { builtin, … }, where builtin is formula. Judged by');
    expect(offered(menuOf([keyedColumn])).description).toContain('a keyedColumn answers how your values met the rows');
  });

  it('takes no record where the page brought none, and still runs what is declared', () => {
    const none = offered(menuOf());
    expect([none.def, none.analysisId]).toEqual([undefined, 'A declared analysis id.']);
    expect(none.description).toMatch(/^Run a DECLARED analysis by id .+ their readiness\. An analysis no agent declared runs as declared/);
  });
});
