/** WHICH CALCULATIONS A PAGE MAY BRING ALONG (`./calculations.ts`): the library's own, and nothing else. */
import { describe, expect, it } from 'vitest';
import { buildDashboard, buildDashboardAsync } from '../buildDashboard.js';
import { openSession } from '../openSession.js';
import type { DashboardDef } from '../types.js';
import { CALCULATIONS, judgeCalculations, type Calculation } from './calculations.js';
import { BUILTIN_ANALYSES } from './names.js';

const { formula, rank } = CALCULATIONS;
const refusalOf = (at: number): string =>
  `options.analyses[${at}] is not a calculation of the library — import it by name from "vizfootprint/calculations", of the same copy of the library, and hand it in as it is. One of your own goes into the definition, under analyses`;

describe('the calculations of the library', () => {
  it('are one for each name, and nobody can change one', () => {
    expect(Object.entries(CALCULATIONS)).toEqual(BUILTIN_ANALYSES.map((builtin) => [builtin, { builtin }]));
    expect(Object.values(CALCULATIONS).every(Object.isFrozen)).toBe(true);
  });

  it('may be brought: none, one, one twice, or all', () => {
    for (const analyses of [undefined, [], [formula], [formula, formula], Object.values(CALCULATIONS)]) expect(judgeCalculations(analyses)).toEqual([]);
  });
});

describe('something else is refused in words', () => {
  it.each([['a calculation by itself', formula], ['a name', 'formula'], ['null', null], ['an object', { formula }]])('in place of the list: %s', (_, analyses) => {
    expect(judgeCalculations(analyses)).toEqual(['options.analyses must be a list of calculations from "vizfootprint/calculations"']);
  });

  it.each([
    ['a name', 'formula'], ['a record', { builtin: 'formula', name: 'earned', expression: 'price * units' }], ['a copy', { ...formula }], ['nothing', undefined],
    ['a kind that the page wrote', { builtin: 'mine', make: () => undefined }],
  ])('in the list: %s', (_, one) => {
    expect(judgeCalculations([formula, one, rank])).toEqual([refusalOf(1)]);
  });

  it('each one by its place, and a hole is one', () => {
    // eslint-disable-next-line no-sparse-arrays -- the hole is what is asked about
    expect(judgeCalculations(['formula', , formula])).toEqual([refusalOf(0), refusalOf(1)]);
  });

  it('whatever the list says of itself', () => {
    const list = Object.assign(['formula'], { entries: () => [][Symbol.iterator]() });
    expect(judgeCalculations(list)).toEqual([refusalOf(0)]);
  });

  it('without a look into it', () => {
    const asked: string[] = [];
    const traps = new Proxy({}, { get: (_, trap) => { asked.push(String(trap)); return undefined; } });
    expect(judgeCalculations([new Proxy(formula, traps)])).toEqual([refusalOf(0)]);
    expect(asked).toEqual([]);
  });
});

describe('every door that builds a dashboard', () => {
  const def: DashboardDef = { data: { sales: { rows: [{ price: 2 }] } }, defaultTable: 'sales', actors: {} };
  const wrong = { analyses: ['formula' as unknown as Calculation] };

  it('takes the list', async () => {
    const analyses = [formula];
    expect([buildDashboard(def, { analyses }).revision, (await buildDashboardAsync(def, { analyses })).revision]).toEqual(Array(2).fill(buildDashboard(def).revision));
    expect(openSession(def, { build: { analyses } }).ok).toBe(true);
  });

  it('refuses a wrong one before anything is built', async () => {
    expect(() => buildDashboard(def, wrong)).toThrow(refusalOf(0));
    await expect(buildDashboardAsync(def, wrong)).rejects.toThrow(refusalOf(0));
    expect(openSession(def, { build: wrong })).toEqual({ ok: false, refusals: [refusalOf(0)] });
  });
});
