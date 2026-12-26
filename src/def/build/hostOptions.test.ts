/** WHAT A PAGE BRINGS BESIDE THE DEFINITION is judged all at once, so that one build says all that is wrong with it. */
import { expect, it } from 'vitest';
import type { BuildDashboardOptions } from './contract.js';
import { judgeHostOptions } from './hostOptions.js';

const def = { data: { sales: { rows: [] } }, actors: {} };

it('says nothing where nothing is wrong', () => {
  expect(judgeHostOptions(def, {})).toEqual([]);
});

it('says everything that is wrong: the providers, then the engines, then the calculations', () => {
  const wrong = { analyses: ['formula'], availableEngines: [], providers: { stops: {} } } as unknown as BuildDashboardOptions;
  expect(judgeHostOptions(def, wrong).map((problem) => problem.split(' ')[0])).toEqual(['providers["stops"]', 'availableEngines', 'options.analyses[0]']);
});
