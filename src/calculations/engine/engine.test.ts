/** ONE ENGINE FOR A PAGE, and where it comes from. Every test here opens a new page, with nothing loaded. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ROWS = [{ x: 1, y: 2 }, { x: 2, y: 3 }, { x: 3, y: 5 }];
const TOO_EARLY = 'vizfootprint: the calculation engine is not here yet. It loads when the first calculation runs. To build a chart before that, make the calculation with a function of "vizfootprint/calculations"';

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
    const { correlationAnalysis } = await import('../statistics/builtins.js');
    const made = correlationAnalysis({ x: 'x', y: 'y' });
    expect(() => made.def.build()).toThrow(TOO_EARLY);
    expect((await made.run(ROWS)).result.ok).toBe(true);
    expect(made.def.build().root.id).toBe('load');
  });

  it.each([
    ['the functions of vizfootprint/calculations', () => import('../making/readyMade.js')],
    ['buildBuiltinAnalysis', () => import('../build.js')],
  ])('is there where the file of %s is loaded: it hands the engine over', async (_whose, load) => {
    const { engineHere } = await import('./index.js');
    expect(engineHere()).toBe(false);
    await load();
    expect(engineHere()).toBe(true);
  });
});
