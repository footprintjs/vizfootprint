/** WHAT A BUILD IS JUDGED ON BEFORE A TABLE IS BUILT (`./admit.ts`), and in which order. */
import { describe, expect, it } from 'vitest';
import { movingMean } from '../builtin/brought/kinds.coverage.helpers.js';
import { BUILT_IN_KINDS } from '../builtinAnalyses.js';
import type { DashboardDef } from '../types.js';
import { DashboardDefError } from '../validate.js';
import { admit } from './admit.js';

const DEF: DashboardDef = { data: { data: { rows: [{ minutes: 1 }] } }, actors: {} };
const MEAN = { builtin: 'movingMean', column: 'minutes', name: 'calm', window: 2 } as never;
const problemsOf = (...args: Parameters<typeof admit>): readonly string[] => {
  try {
    admit(...args);
    return [];
  } catch (error) {
    if (error instanceof DashboardDefError) return error.problems;
    throw error;
  }
};
const NO_KIND = 'options.analyses[0] must be a kind of calculation, an object with builtin, lands, takes, reads, make';
const UNKNOWN = 'analyses["calm"].builtin "movingMean" is not a builtin analysis — one of groupBy | correlation | regression | clustering | formula | layout | bringOver | derive | aggregate | rank | keyedColumn | rollup';

describe('admit', () => {
  it('hands out the kinds that a record may name on this dashboard', () => {
    expect(admit(DEF, {})).toBe(BUILT_IN_KINDS);
    expect(admit(DEF, { analyses: [movingMean] as never }).named('movingMean')).toMatchObject({ builtin: 'movingMean', takes: movingMean.takes });
  });

  it('refuses the first of the three that is wrong, with all of its sentences: what the page brings, the definition, its providers and engines', () => {
    const wrong = { ...DEF, analyses: { calm: MEAN } };
    const providers = { nowhere: {} } as never;
    expect(problemsOf(wrong, { analyses: [null, null] as never, providers })).toEqual([NO_KIND, NO_KIND.replace('[0]', '[1]')]);
    expect(problemsOf(wrong, { providers })).toEqual([UNKNOWN]);
    expect(problemsOf(wrong, { analyses: [movingMean] as never, providers })).toEqual([expect.stringContaining('nowhere')]);
    expect(problemsOf(wrong, { analyses: [movingMean] as never })).toEqual([]);
  });
});
