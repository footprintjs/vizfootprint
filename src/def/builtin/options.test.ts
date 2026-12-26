/** WHAT AN OPTION MAY BE (`./options.ts`): any data, for one, which only a kind that a page brings can ask for. */
import { describe, expect, it } from 'vitest';
import type { OptionsTaken } from './spec.js';
import { judgeOptions } from './options.js';

const judged = (takes: Partial<OptionsTaken>, record: object): string[] => {
  const problems: string[] = [];
  judgeOptions({ builtin: 'own', takes: { required: {}, optional: {}, ...takes } }, { builtin: 'own', ...record }, 'record', problems);
  return problems;
};

describe('an option that is any data', () => {
  const round: Record<string, unknown> = {};
  round['self'] = round;

  it('is what a log can carry and give back', () => {
    for (const data of [0, '', false, null, [], { deep: [{ er: 1.5 }] }]) expect(judged({ required: { data: 'json' } }, { data })).toEqual([]);
  });

  it.each([['a function', () => 1], ['a number that JSON has no word for', Number.NaN], ['a date', new Date(0)], ['one that holds itself', round], ['one that is not there', undefined]])('is refused in words: %s', (_, data) => {
    expect(judged({ required: { data: 'json' } }, { data })).toEqual(['record.data must be JSON data (the "own" analysis needs it)']);
  });

  it('may be left out where it is not needed', () => {
    expect([judged({ optional: { data: 'json' } }, {}), judged({ optional: { data: 'json' } }, { data: () => 1 })]).toEqual([[], ['record.data, if present, must be JSON data']]);
  });
});

describe('the options of a kind', () => {
  it('have an id beside them, whether the kind lists it or not', () => {
    expect([judged({}, { id: 'mine' }), judged({}, { id: '' })]).toEqual([[], ['record.id, if present, must be a non-empty string']]);
  });

  it('are none that every object has', () => {
    expect(judged({}, { toString: 'x' })).toEqual(['record.toString is not an option of the "own" analysis — it takes id']);
  });

  it('are judged by the kind too, after their types', () => {
    const judge = (_: Record<string, unknown>, where: string, problems: string[]) => { problems.push(`${where} is odd`); };
    expect(judged({ required: { more: 'string' }, judge }, {})).toEqual(['record.more must be a non-empty string (the "own" analysis needs it)', 'record is odd']);
  });
});
