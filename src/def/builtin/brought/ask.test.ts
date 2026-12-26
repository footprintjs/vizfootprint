/** A QUESTION TO THE PAGE'S OWN CODE is answered at once, or in a sentence that says who could not answer what. */
import { expect, it } from 'vitest';
import { ask } from './ask.js';

const said = (answer: () => unknown): string => {
  try {
    ask('calm', 'names', answer);
  } catch (error) {
    return (error as Error).message;
  }
  return 'answered';
};

it('hands on what it is told', () => {
  expect([ask('calm', 'names', () => 1), ask('calm', 'names', () => undefined)]).toEqual([1, undefined]);
});

it('says which question it was where the answer throws, whatever that is', () => {
  const why = new TypeError('no such list');
  expect(said(() => { throw why; })).toBe('the kind "calm" could not answer `names`: TypeError: no such list');
  expect(said(() => { throw Object.create(null) as Error; })).toBe('the kind "calm" could not answer `names`: it threw something that has no text');
  expect(() => ask('calm', 'names', () => { throw why; })).toThrow(expect.objectContaining({ cause: why }) as Error);
});

it('waits for nobody, and an answer that fails later is not lost on anybody', async () => {
  const LATER = 'the kind "calm" could not answer `names`: it answers later, with a promise, and it is asked at once';
  expect([said(async () => 1), said(() => Promise.reject(new Error('later')))]).toEqual([LATER, LATER]);
  await new Promise((resolve) => { setTimeout(resolve, 0); }); // a rejection that nobody took would end the run here
});
