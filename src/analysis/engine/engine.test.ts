/** ONE ENGINE FOR A PAGE, and where it comes from. Every test here opens a new page, with nothing loaded. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as analysis from '../index.js';
import type * as def from '../../def/index.js';

const ROWS = [{ x: 1, y: 2 }, { x: 2, y: 3 }, { x: 3, y: 5 }];
const TOO_EARLY = 'vizfootprint: the calculation engine is not here yet. It loads when the first calculation runs. To build a chart before that, make the calculation with a function of "vizfootprint/analysis"';

const source = { id: 'src', version: '1' };
const RANK = {
  schema: { source, table: 't', grain: 'one row', columns: [
    { name: 'id', type: 'string', role: 'identifier', meaning: 'the row' },
    { name: 'x', type: 'number', role: 'measure', meaning: 'a number' },
  ] },
  plan: { kind: 'rank', version: 1, ops: 1, source, selectionRef: 's', keys: ['id'], metric: 'x', direction: 'desc', limit: 1, missing: 'exclude', ties: 'keys-ascending' },
  operationId: 'o', resultRef: 'r',
} as const;

/** Every ready-made calculation, called the way an app calls it. */
const READY_MADE: Readonly<Record<string, (doors: typeof analysis & typeof def) => { readonly def: { build(): { readonly root: { readonly id: string } } } }>> = {
  bringOverAnalysis: (doors) => doors.bringOverAnalysis(),
  clusteringAnalysis: (doors) => doors.clusteringAnalysis({ column: 'x', k: 2 }),
  correlationAnalysis: (doors) => doors.correlationAnalysis({ x: 'x', y: 'y' }),
  formulaAnalysis: (doors) => doors.formulaAnalysis({ expression: 'x * 2', name: 'z' }),
  groupByAnalysis: (doors) => doors.groupByAnalysis({ by: 'x', measure: 'y' }),
  layoutAnalysis: (doors) => doors.layoutAnalysis(),
  rankAnalysis: (doors) => doors.rankAnalysis(RANK),
  regressionAnalysis: (doors) => doors.regressionAnalysis({ x: 'x', y: 'y' }),
  buildBuiltinAnalysis: (doors) => doors.buildBuiltinAnalysis({ builtin: 'correlation', x: 'x', y: 'y' }),
};

beforeEach(() => void vi.resetModules());
afterEach(() => void vi.doUnmock('./parts.js'));

describe('the engine loads on first need', () => {
  it('once, and the whole page shares it', async () => {
    const { engine, engineHere, loadEngine } = await import('./index.js');
    expect(engineHere()).toBe(false);
    const first = loadEngine();
    expect(loadEngine()).toBe(first);
    const parts = await first;
    expect(engineHere()).toBe(true);
    expect(engine()).toBe(parts);
  });

  it('says why nothing was calculated when it cannot be loaded, and asks again the next time', async () => {
    vi.doMock('./parts.js', () => { throw new Error('offline'); });
    const { engineHere, loadEngine } = await import('./index.js');
    const failed = await loadEngine().catch((error: unknown) => error as Error);
    expect((failed as Error).message).toMatch(/^vizfootprint: nothing was calculated, because the calculation engine could not be loaded \(Error: .+\)\. If asking again does not help, load the page again: a browser can remember a failed download$/s);
    expect((failed as Error).cause).toBeInstanceOf(Error);
    expect(engineHere()).toBe(false);
    vi.doUnmock('./parts.js');
    await loadEngine();
    expect(engineHere()).toBe(true);
  });

  it('is not loaded again where a file brought it along', async () => {
    const { engine, engineHere, loadEngine, provideEngine } = await import('./index.js');
    const parts = { ...(await import('./parts.js')) };
    provideEngine(parts);
    expect(engineHere()).toBe(true);
    expect(engine()).toBe(parts);
    expect(await loadEngine()).toBe(parts);
  });
});

describe('a chart that is asked for before the engine is here', () => {
  it('is refused in a sentence, for a calculation of the core, and is there after its first run', async () => {
    const { correlationAnalysis } = await import('../builtins.js');
    const made = correlationAnalysis({ x: 'x', y: 'y' });
    expect(() => made.def.build()).toThrow(TOO_EARLY);
    expect((await made.run(ROWS)).result.ok).toBe(true);
    expect(made.def.build().root.id).toBe('load');
  });

  it.each([
    ['the functions of vizfootprint/analysis', () => import('../readyMade.js')],
    ['buildBuiltinAnalysis', () => import('../../def/builtin/readyMade.js')],
  ])('is there where the file of %s is loaded: it hands the engine over', async (_whose, load) => {
    const { engineHere } = await import('./index.js');
    expect(engineHere()).toBe(false);
    await load();
    expect(engineHere()).toBe(true);
  });

  it.each(Object.entries(READY_MADE))('is there at once for %s as an app imports it', async (_name, make) => {
    const doors = { ...(await import('../index.js')), ...(await import('../../def/index.js')) };
    expect(make(doors).def.build().root.id).toEqual(expect.any(String));
  });
});
