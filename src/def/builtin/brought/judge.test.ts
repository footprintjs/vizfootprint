/** WHAT A PAGE HANDS IN IS LOOKED AT FIRST: one sentence for each thing that is wrong with it, and never a throw. */
import { describe, expect, it } from 'vitest';
import { judgeBrought } from './index.js';
import { BROUGHT, movingMean, perGroup } from './kinds.coverage.helpers.js';

const problemsOf = (analyses: unknown): string[] => {
  const problems: string[] = [];
  judgeBrought(analyses, problems);
  return problems;
};
const at = (part: string) => `options.analyses[0]${part}`;

describe('the kinds that a page hands in', () => {
  it('are taken as they are where each says what it has to', () => {
    expect([problemsOf([]), problemsOf(BROUGHT)]).toEqual([[], []]);
  });

  it('are a list', () => {
    for (const no of [null, movingMean, 'movingMean']) expect(problemsOf(no)).toEqual(['options.analyses must be a list of kinds of calculation']);
  });

  it.each([
    ['is no object', null, [`${at('')} must be a kind of calculation, an object with builtin, lands, takes, reads, make`]],
    ['has no name', { ...movingMean, builtin: '' }, [`${at('.builtin')} must be a name, the word that its records carry`]],
    ['lands on no channel', { ...perGroup, lands: 'rows' }, [`${at('.lands')} must be the channel of its answer, one of columns, geometry, scalar, table`]],
    ['does not say what it takes', { ...perGroup, takes: undefined }, [`${at('.takes')} must say which options its records have, as { required, optional }`]],
    ['leaves out a part of what it takes', { ...perGroup, takes: { required: {} } }, [`${at('.takes.optional')} must be an object, empty where there are none`]],
    ['has an option of a type that nobody knows', { ...perGroup, takes: { required: { by: 'text' }, optional: {} } }, [`${at('.takes.required.by')} must say what the option is, one of string, count, whole, side, columnType, algorithm, names, tree, node, groupBy, measures, pairs, receipt, json`]],
    ['has an option of a type that every object has', { ...perGroup, takes: { required: { by: 'toString' }, optional: {} } }, [expect.stringContaining('must say what the option is')]],
    ['cannot be made', { ...perGroup, make: undefined }, [`${at('.make')} must be a function`]],
    ['does not say what it reads', { ...perGroup, reads: ['id'] }, [`${at('.reads')} must be a function`]],
    ['lands columns and does not say which its records name', { ...movingMean, names: undefined }, [`${at('.names')} must be a function, as it lands columns: which of them does a record name?`]],
  ])('one that %s is refused', (_, kind, problems) => {
    expect(problemsOf([kind])).toEqual(problems);
  });

  it('says every problem at once, and two of one name are one too many', () => {
    expect(problemsOf([{}, movingMean, movingMean])).toEqual([
      `${at('.builtin')} must be a name, the word that its records carry`,
      `${at('.lands')} must be the channel of its answer, one of columns, geometry, scalar, table`,
      `${at('.takes')} must say which options its records have, as { required, optional }`,
      `${at('.reads')} must be a function`,
      `${at('.make')} must be a function`,
      'options.analyses[2].builtin "movingMean" is there twice: one name has one kind',
    ]);
  });
});
