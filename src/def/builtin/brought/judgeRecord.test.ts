/** THE JUDGE THAT A PAGE WROTE FOR ITS KIND: it is asked like one of the library's, and nothing it does can change a record or end a validation. */
import { describe, expect, it } from 'vitest';
import type { OptionsTaken } from '../spec.js';
import { judgeBroughtRecord } from './judgeRecord.js';

const judged = (takes: Partial<OptionsTaken>, record: object): string[] => {
  const problems: string[] = [];
  judgeBroughtRecord({ builtin: 'own', takes: { required: {}, optional: {}, ...takes } }, { builtin: 'own', ...record }, 'record', problems);
  return problems;
};
const CANNOT = 'record could not be judged: the kind "own" could not answer `judge`: ';

describe('a kind that a page brought judges its records', () => {
  it('by the types of their options alone, where it has no judge', () => {
    expect([judged({ required: { more: 'string' } }, { more: 'x' }), judged({ required: { more: 'string' } }, {})]).toEqual([[], ['record.more must be a non-empty string (the "own" analysis needs it)']]);
  });

  it('by its judge too, and what that throws is a sentence', () => {
    const judge = (record: Record<string, unknown>, where: string, problems: string[]) => {
      if (record['more'] === 'odd') problems.push(`${where}.more is odd`);
      if (record['more'] === 'worse') throw new Error('no such thing');
    };
    const takes: Partial<OptionsTaken> = { optional: { more: 'string' }, judge };
    expect(['fine', 'odd', 'worse'].map((more) => judged(takes, { more }))).toEqual([[], ['record.more is odd'], [`${CANNOT}Error: no such thing`]]);
  });

  it('by a judge that asks what else its kind takes', () => {
    const takes = { required: { more: 'string' } as const, judge(this: OptionsTaken, _: object, where: string, problems: string[]) { problems.push(`${where} needs ${Object.keys(this.required).join()}`); } };
    expect(judged(takes, { more: 'x' })).toEqual(['record needs more']);
  });

  it.each([
    ['an option', (record: Record<string, unknown>) => { record['name'] = 'wide'; }],
    ['a list in it', (record: Record<string, unknown>) => { (record['list'] as number[]).sort(); }],
    ['an object in a list', (record: Record<string, unknown>) => { (record['deep'] as { at: number }[])[0]!.at = 2; }],
  ])('and leaves them as they were: a judge that would change %s is told so', (_, judge) => {
    const record = { name: ' wide ', list: [3, 1, 2], deep: [{ at: 1 }] };
    expect(judged({ required: { name: 'string', list: 'json', deep: 'json' }, judge }, record)).toEqual([expect.stringContaining(`${CANNOT}TypeError: `)]);
    expect(record).toEqual({ name: ' wide ', list: [3, 1, 2], deep: [{ at: 1 }] });
    expect([record, record.list, record.deep[0]].some(Object.isFrozen)).toBe(false);
  });

  it('and writes in a list of its own: it cannot take back what others found, and what it found before it threw is kept', () => {
    const judge = (_: object, where: string, problems: string[]) => { problems.length = 0; problems.push(`${where} is odd`); throw new Error('and more'); };
    expect(judged({ required: { more: 'string' }, judge }, {})).toEqual(['record.more must be a non-empty string (the "own" analysis needs it)', 'record is odd', `${CANNOT}Error: and more`]);
  });

  it('at once: a judge that answers later is refused, and what it says then is not lost on anybody', async () => {
    const LATER = `${CANNOT}it answers later, with a promise, and it is asked at once`;
    expect([judged({ judge: async () => {} }, {}), judged({ judge: () => Promise.reject(new Error('later')) }, {})]).toEqual([[LATER], [LATER]]);
    await new Promise((resolve) => { setTimeout(resolve, 0); }); // a rejection that nobody took would end the run here
  });
});
