/** WHAT AN OPTION MAY BE (`./options.ts`), for what only a kind that a page brings can ask: any data, and a judge of its own. */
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

  it('are judged by the kind too, and what it throws is a sentence', () => {
    const judge = (record: Record<string, unknown>, where: string, problems: string[]) => {
      if (record['more'] === 'odd') problems.push(`${where}.more is odd`);
      if (record['more'] === 'worse') throw new Error('no such thing');
    };
    const takes: Partial<OptionsTaken> = { optional: { more: 'string' }, judge };
    expect(['fine', 'odd', 'worse'].map((more) => judged(takes, { more }))).toEqual([[], ['record.more is odd'], ['record could not be judged by the "own" analysis: Error: no such thing']]);
  });

  it('are the same after they were judged: a judge that would change the record is told so', () => {
    const record = { more: ' wide ' };
    const judge = (given: Record<string, unknown>) => { given['more'] = 'wide'; };
    expect(judged({ optional: { more: 'string' }, judge }, record)).toEqual([expect.stringMatching(/^record could not be judged by the "own" analysis: TypeError: .*read only/)]);
    expect(record).toEqual({ more: ' wide ' });
  });

  it('are judged at once: a judge that answers later is refused, and what it says then is not lost on anybody', async () => {
    const LATER = 'record could not be judged by the "own" analysis: its judge answers later, with a promise, and a record is judged at once';
    expect([judged({ judge: async () => {} }, {}), judged({ judge: () => Promise.reject(new Error('later')) }, {})]).toEqual([[LATER], [LATER]]);
    await new Promise((resolve) => { setTimeout(resolve, 0); }); // a rejection that nobody took would end the run here
  });
});
